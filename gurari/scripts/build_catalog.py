#!/usr/bin/env python3
"""Build the gurari catalog from the raw Drive crawl.

Reads  raw/drive_tree.json  (crawl_drive.py) and raw/drive_sizes.json (probe_sizes.py); these captures are
not committed, see raw/README.md for how to recapture them.
Writes data/catalog/files/ and data/catalog/series/ (sharded JSONL + manifest.json, via
drive-sync/scripts/tables.py), data/catalog/folders.csv, and full CSV exports of files and series in
data/export/ (gitignored).

Also reads data/unified_map.json (hand-made) and, through drive-sync/scripts/unified_link.py, unified/'s vocabulary and
normalization code (read-only) for the u_* columns; and the committed HM crosswalk (data/crosswalk/hm/, written
by scripts/hm_crosswalk.py, which itself reads this catalog) for chapters a file name does not give. The
crosswalk is optional: without it those chapters stay empty. Run order: this script, then hm_crosswalk.py;
a perek filled from the crosswalk is marked in inferred_fields.

Stdlib only. Deterministic: the output depends only on the raw files and those committed inputs, so re-running
after a fresh crawl rebuilds everything. CSVs are UTF-8 with BOM; JSONL shards are UTF-8 without BOM.

The r2_audio_key column is a contract read by the sync script; see
data/README.md and docs/catalog.md before changing how they are built.
"""
from __future__ import annotations

import csv
import json
import re
import unicodedata
from collections import Counter, defaultdict
from datetime import date, datetime
import sys
from pathlib import Path

# overrides.py is shared by every Drive project: <monorepo>/drive-sync/scripts/
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "drive-sync" / "scripts"))
import overrides  # noqa: E402
import tables  # noqa: E402
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "transcripts" / "scripts"))
import lang_apply as LA  # noqa: E402  (transcripts/scripts: the audio's spoken language, one rule for every build)

import unified_link as UL  # noqa: E402  (drive-sync/scripts: links to unified/'s vocabulary)
import derived_fields as DF  # noqa: E402  (drive-sync/scripts: class date, series number, maamar year)

ROOT = Path(__file__).resolve().parent.parent
RAW_TREE = ROOT / "raw" / "drive_tree.json"
RAW_SIZES = ROOT / "raw" / "drive_sizes.json"
OUT = ROOT / "data" / "catalog"
UNIFIED_MAP = ROOT / "data" / "unified_map.json"
CROSSWALK_HM = ROOT / "data" / "crosswalk" / "hm"

R2_AUDIO_PREFIX = "gurari/audio/"
AUDIO_EXTS = {"mp3", "wav", "m4a", "aac", "ogg", "oga", "opus", "flac", "wma", "amr", "3gp", "mp4", "webm", "aif", "aiff"}
NON_AUDIO_EXTS = {"pdf", "doc", "docx", "txt", "rtf", "jpg", "jpeg", "png", "gif", "mov", "avi", "mkv", "zip"}

# Bitrate ratio of 16-bit/44.1 kHz stereo PCM (1411.2 kbps) to a 128 kbps MP3.
# A WAV whose size is this multiple of an MP3 with the same part number is very likely
# the original of that MP3.
WAV_TO_MP3_128_RATIO = 1411.2 / 128
RATIO_TOLERANCE = 0.002  # observed pairs sit at 11.020-11.022; unrelated files at 10.9-11.1

LANG_TOKENS = [("אידיש", "yi"), ("אנגלית", "en"), ("עברית", "he"), ("לשון הקודש", "he")]
AUDIENCE_TOKENS = [('אנ"ש', 'אנ"ש'), ("ישיבה", "ישיבה")]
TRACK_TOKENS = ["עיון", "גירסא"]
# Venue folders: (token in collection name, venue label, audience implied by the venue).
VENUES = [("היכל מנחם מונסי", "היכל מנחם מונסי", "קהל"), ("נייאק", "נייאק", "")]
UNSORTED_TOKENS = ["לא מסודר", 'לא כ"כ מסודר']
BOOK_ALIASES = {'ונחה תשכ"ה': 'ונחה עליו תשכ"ה'}
GEMARA_NAMES = {"Bava Basra": "בבא בתרא"}

CSV_FILES_COLS = [
    "drive_id", "drive_url", "drive_download_url", "drive_path", "folder_path", "filename", "ext",
    "drive_icon_type", "drive_modified_raw", "drive_modified", "size_bytes", "served_content_type",
    "collection", "language", "language_method", "language_catalog", "language_catalog_method", "language_held",
    "language_label", "audience", "track", "venue",
    "subject", "book", "series", "perek", "part_number", "part_ref", "recorded_date", "hebrew_date", "taught_year",
    *DF.FILE_COLS, "title", *UL.U_COLS,
    "r2_audio_key", "inferred_fields", "flags", "notes",
] + overrides.EXTRA_FILE_COLS
CSV_SERIES_COLS = [
    "folder_path", "folder_drive_id", "folder_drive_url", "collection", "language", "language_label", "audience",
    "track", "venue", "subject", "book", "series", "perek", *DF.SERIES_COLS, *UL.U_COLS, "file_count", "audio_count", "total_bytes",
    "numbered_count", "part_min", "part_max", "missing_parts", "duplicate_parts",
    "first_modified", "last_modified", "flags",
] + overrides.EXTRA_SERIES_COLS
CSV_FOLDER_COLS = [
    "drive_id", "path", "name", "depth", "drive_modified_raw", "drive_modified", "child_count",
    "subfolder_count", "file_count", "file_count_recursive", "bytes_recursive",
]
MONTHS = {m: i for i, m in enumerate(
    ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], 1)}


# ---------------------------------------------------------------- helpers
def natural_key(s: str) -> tuple:
    return tuple((0, int(p), "") if p.isdigit() else (1, 0, p.casefold())
                 for p in re.split(r"(\d+)", s) if p != "")


def sanitize_segment(seg: str) -> str:
    seg = "".join(ch for ch in seg if unicodedata.category(ch) != "Cc")
    seg = seg.replace("\\", "-").replace("/", "-")
    return re.sub(r"\s+", " ", seg).strip()


def parse_drive_date(text: str, crawl_day: date) -> str:
    """Drive's folder view shows M/D/YY for older items, 'Mon D' for this year, a time for today."""
    text = (text or "").strip()
    if not text:
        return ""
    m = re.fullmatch(r"(\d{1,2})/(\d{1,2})/(\d{2,4})", text)
    if m:
        mo, d, y = map(int, m.groups())
        y = y + 2000 if y < 100 else y
        return date(y, mo, d).isoformat()
    m = re.fullmatch(r"([A-Z][a-z]{2}) (\d{1,2})", text)
    if m and m.group(1) in MONTHS:
        mo, dd = MONTHS[m.group(1)], int(m.group(2))
        try:
            d = date(crawl_day.year, mo, dd)
        except ValueError:  # Feb 29 seen in a non-leap year: it was last year's... or the year before's
            d = date(crawl_day.year + 1, 1, 1)
        if d > crawl_day:  # 'Mon D' always means the last 12 months
            try:
                d = date(crawl_day.year - 1, mo, dd)
            except ValueError:
                raise ValueError(f"unrecognised Drive date: {text!r} (no such day in the last 12 months)") from None
        return d.isoformat()
    if re.fullmatch(r"\d{1,2}:\d{2}\s*[AP]M", text, re.I):
        return crawl_day.isoformat()
    raise ValueError(f"unrecognised Drive date: {text!r}")


def norm_quotes(s: str) -> str:
    return s.replace("''", '"').replace("״", '"').replace("׳", "'")


def strip_outer_parens(s: str) -> str:
    s = s.strip().lstrip("-").strip()
    if s.startswith("(") and s.endswith(")"):
        depth = 0
        for i, ch in enumerate(s):
            depth += ch == "("
            depth -= ch == ")"
            if depth == 0 and i < len(s) - 1:
                return s  # the first '(' closes before the end: not one outer pair
        return s[1:-1].strip()
    return s


PART_PATTERNS = [
    re.compile(r"^(?:shiur|שיעור|שעור)\s*(\d+)\b\s*(.*)$", re.I),
    re.compile(r"^(\d+)$"),
    re.compile(r"^.*?\bMG\s+(\d+)\b\s*(.*)$"),
]
SOUNDRECORD = re.compile(r"^SoundRecord-(\d{4})-(\d{2})-(\d{2})-(\d{2})-(\d{2})-(\d{2})$")


def parse_part(stem: str) -> tuple[int | None, str]:
    for pat in PART_PATTERNS:
        m = pat.match(stem.strip())
        if m:
            rest = m.group(2) if m.lastindex and m.lastindex >= 2 else ""
            return int(m.group(1)), strip_outer_parens(rest)
    return None, ""


# ---------------------------------------------------------------- taxonomy
def classify(segs: list[str]) -> dict:
    """segs: folder path segments (collection first). Returns the derived taxonomy fields."""
    collection = segs[0] if segs else ""
    nsegs = [norm_quotes(s) for s in segs]
    joined = "/".join(nsegs)
    inferred: list[str] = []

    # language: the collection name first, then deeper folders (e.g. '... . אנגלית')
    language = language_label = ""
    for seg in nsegs:
        for tok, code in LANG_TOKENS:
            if tok in seg:
                language, language_label = code, tok
                break
        if language:
            break

    coll_n = nsegs[0] if nsegs else ""
    audience = ""
    for tok, val in AUDIENCE_TOKENS:
        if tok in coll_n:
            audience = val
    track = next((t for t in TRACK_TOKENS if t in coll_n), "")
    venue = ""
    for tok, label, aud in VENUES:
        if tok in coll_n:
            venue = label
            audience = audience or aud
    if venue == "נייאק" and not audience:
        # The Nyack WAVs are the originals of the אידיש - ישיבה/המשך תרס"ו MP3s (see docs).
        audience = "ישיבה"
        inferred.append("audience")

    leaf = nsegs[-1] if nsegs else ""
    leaf_clean = re.sub(r"^\d+\.\s*", "", leaf)
    subject = book = ""
    if re.search(r"Likkutei Amorim|לקוטי אמרים|תניא - סיכום", joined):
        subject, book = "תניא", "לקוטי אמרים"
    elif re.search(r'לקוטי שיחות|לקו"ש', joined):
        subject = "לקוטי שיחות"
        m = re.search(r"חלק (\S+)", joined)
        book = f"לקוטי שיחות חלק {m.group(1)}" if m else "לקוטי שיחות"
    elif re.search(r"Igeres Hateshuva|אגרת התשובה", joined, re.I):
        subject, book = "תניא", "אגרת התשובה"
    elif "אגרת הקודש" in joined:
        subject, book = "תניא", "אגרת הקודש"
    elif "שער היחוד והאמונה" in joined:
        subject, book = "תניא", "שער היחוד והאמונה"
    elif coll_n == "גמרא":
        subject = "גמרא"
        book = GEMARA_NAMES.get(leaf, leaf) if len(nsegs) > 1 else ""
    elif "מועדים" in nsegs:
        subject = "מועדים"
    elif "דרך מצותיך" in joined:
        subject, book = "מאמרים", "דרך מצותיך"
    elif "תורה אור" in joined:
        subject, book = "מאמרים", "תורה אור"
    elif "לקוטי תורה" in joined:
        subject, book = "מאמרים", "לקוטי תורה"
    elif 'המשך תרס"ו' in joined or coll_n.startswith('תרס"ו'):
        subject, book = "מאמרים", 'המשך תרס"ו'
    elif coll_n == "שונות":
        subject = "שונות"
    elif len(nsegs) > 1 and leaf_clean.startswith("הדרן"):
        # 'הדרן על הרמב"ם תשמ"ו': a hadran (the Rebbe's siyum talk), not a maamar
        subject = "הדרנים"
        book = re.sub(r"\s*\([^()]*\)\s*$", "", leaf_clean).strip()
    elif len(nsegs) > 1:
        subject = "מאמרים"
        b = re.sub(r'^ד"ה\s+', "", leaf_clean)
        b = re.sub(r"\s*\([^()]*\)\s*$", "", b).strip()  # '(תשפ"ו)' = year re-taught
        book = BOOK_ALIASES.get(b, b)
        inferred.append("subject")
    # a Tanya chapter (סימן for אגרת הקודש) named by the folder: 'אגרת הקודש סימן כו', '... פרקים ד-ה'
    perek = UL.perek_str(UL.find_pereks(leaf)) if subject == "תניא" and len(nsegs) > 1 else ""
    # a re-teach year in brackets on any folder: '(תשפ"ו)', "(ה'תשפ\"ד)", '(תש"פ)'; the deepest one wins
    taught = next((y for y in (UL.bracket_year(sg) for sg in reversed(nsegs[1:])) if y), None)
    return {
        "collection": collection, "language": language, "language_label": language_label,
        "audience": audience, "track": track, "venue": venue, "subject": subject, "book": book,
        "series": segs[-1] if len(segs) > 1 else collection,
        "perek": perek, "taught_year": taught,
        "inferred": inferred,
        "unsorted": any(t in joined for t in UNSORTED_TOKENS),
    }


def crosswalk_pereks() -> dict[str, list[int]]:
    """drive_id -> chapters named by its tier A/B HM match ('פרק ח - #2', '... / תניא - אגרת התשובה / ... / פרק ח'),
    only where the HM category path names the same Tanya book. Empty if the crosswalk is not built yet."""
    rows = tables.read_table(CROSSWALK_HM) if (CROSSWALK_HM / "manifest.json").is_file() else None
    out = {}
    for x in rows or []:
        if x.get("tier") not in ("A", "B"):
            continue
        path = x.get("hm_category_path") or ""
        last = path.rsplit("/", 1)[-1]
        nums = UL.find_pereks(last) or UL.find_pereks(x.get("hm_title") or "")
        if nums:
            out[x["drive_id"]] = (nums, path)
    return out


def taught(stem: str, part_ref: str, folder_year: int | None) -> tuple[str, int | None]:
    """(hebrew_date, taught_year) from a file name: '23 Shevat 5782', '(9 Nissan 5782)', '(5779)'; else the
    folder's bracketed re-teach year. The maamar year in a book or series name is never a teaching date."""
    for text in (stem, part_ref):
        m = UL.HEB_DATE.search(text or "")
        if m:
            d = re.sub(r"\s+", " ", m.group(1))
            y = re.search(r"57\d\d", d)
            return d, int(y.group(0)) if y else folder_year
    y = UL.bracket_year(stem)
    if y:
        return (str(y) if re.search(r"\(57\d\d\)", stem) else ""), y
    return "", folder_year


# ---------------------------------------------------------------- build
def main() -> None:
    for raw in (RAW_TREE, RAW_SIZES):
        if not raw.exists():
            raise SystemExit(f"{raw}: missing. Raw captures are not committed; recapture them as raw/README.md says "
                             f"(python3 drive-sync/scripts/crawl_drive.py --project {ROOT.name}, then probe_sizes.py)")
    tree = json.loads(RAW_TREE.read_text(encoding="utf-8"))
    sizes = json.loads(RAW_SIZES.read_text(encoding="utf-8"))
    crawl_day = datetime.strptime(tree["crawled_at"][:10], "%Y-%m-%d").date()
    items = tree["items"]
    by_id = {it["id"]: it for it in items}
    root_id = tree["root"]

    def segments(it: dict) -> list[str]:
        segs = []
        while it["id"] != root_id:
            segs.append(sanitize_segment(it["name"]))
            it = by_id[it["parent"]]
        return segs[::-1]

    folders = [it for it in items if it["kind"] == "folder"]
    files = [it for it in items if it["kind"] == "file"]
    children = defaultdict(list)
    for it in items:
        if it.get("parent"):
            children[it["parent"]].append(it)

    # ---- files
    rows = []
    for it in files:
        segs = segments(it)
        folder_segs = segs[:-1]
        filename = it["name"]
        stem, dot, ext = filename.rpartition(".")
        if not dot:
            stem, ext = filename, ""
        ext_l = ext.lower()
        sz = sizes.get(it["id"], {})
        ctype = sz.get("content_type") or ""
        tax = classify(folder_segs)
        flags, notes = [], []
        icon = it.get("icon_type", "")

        is_audio_name = ext_l in AUDIO_EXTS
        is_audio_served = ctype.startswith("audio/")
        # A failed size probe (network, throttling, an HTML interstitial) says nothing about the file.
        # "Unknown" must not become "not audio": that would drop its R2 key and make the sync delete it.
        probe_unknown = (not sz or sz.get("ok") is False or sz.get("size") in (None, -1)
                         or not ctype or ctype.startswith("text/html"))
        is_audio = is_audio_name or is_audio_served or (probe_unknown and ext_l not in NON_AUDIO_EXTS)
        if probe_unknown:
            flags.append("probe_failed")
            notes.append(f"size/type probe failed ({sz.get('status') if sz else 'not probed'}); kept as audio until known")
        if is_audio_name and (not is_audio_served or not icon.startswith("audio/")):
            flags.append("mislabeled_type")
            notes.append(f"named .{ext_l} but served as {ctype or '?'} with Drive icon {icon or '?'}; "
                         f"{sz.get('size')} bytes")
        if not sz or sz.get("size") in (None, -1):
            flags.append("no_size")

        part, part_ref = parse_part(stem)
        perek = ""
        if tax["subject"] == "תניא":
            perek = UL.perek_str(UL.find_pereks(stem)) or tax["perek"]
        hebrew_date, taught_year = taught(stem, part_ref, tax["taught_year"])
        rec = ""
        m = SOUNDRECORD.match(stem)
        if m:
            rec = "-".join(m.groups()[:3])
        if part is None:
            flags.append("no_part_number")
        if tax["unsorted"]:
            flags.append("unsorted_folder")
        if re.search(r"missing", stem, re.I):
            flags.append("name_says_missing")
            notes.append(f"filename note: {part_ref or stem}")
        if not tax["language"]:
            flags.append("no_language")

        series_disp = re.sub(r"^\d+\.\s*", "", tax["series"])
        if part is not None:
            label = f"שיעור {part}" + (f" ({part_ref})" if part_ref else "")
        elif m:
            label = f"Recording {rec} {m.group(4)}:{m.group(5)}"
        else:
            label = re.sub(r"\s+", " ", stem.replace("_", " ")).strip()
        # A file directly in a collection folder has no series name worth repeating.
        title = label if len(folder_segs) <= 1 and part is None else f"{series_disp} - {label}"

        drive_path = "/".join(segs)
        rows.append({
            "drive_id": it["id"],
            "drive_url": f"https://drive.google.com/file/d/{it['id']}/view",
            "drive_download_url": f"https://drive.usercontent.google.com/download?id={it['id']}&export=download&confirm=t",
            "drive_path": drive_path,
            "folder_path": "/".join(folder_segs),
            "filename": filename,
            "ext": ext_l,
            "drive_icon_type": icon,
            "drive_modified_raw": it.get("drive_modified", ""),
            "drive_modified": parse_drive_date(it.get("drive_modified", ""), crawl_day),
            "size_bytes": sz.get("size"),
            "served_content_type": ctype,
            "collection": tax["collection"],
            "language": tax["language"],
            "language_label": tax["language_label"],
            "audience": tax["audience"],
            "track": tax["track"],
            "venue": tax["venue"],
            "subject": tax["subject"],
            "book": tax["book"],
            "series": tax["series"],
            "perek": perek,
            "part_number": part,
            "part_ref": part_ref,
            "recorded_date": rec,
            "class_time": f"{m.group(4)}:{m.group(5)}" if m else "",   # the recorder's clock; class_* set after overrides
            "hebrew_date": hebrew_date,
            "taught_year": taught_year,
            "title": title,
            **{c: "" for c in UL.U_COLS},
            "_is_audio": is_audio,
            "_stem_path": "/".join(folder_segs + [stem]) if dot else drive_path,
            "_ext": ext,
            "inferred_fields": ";".join(tax["inferred"]),
            "_inferred": list(tax["inferred"]),
            "_flags": flags,
            "_notes": notes,
        })

    # ---- duplicate detection on raw content hints
    by_size = defaultdict(list)
    for r in rows:
        if r["size_bytes"]:
            by_size[(r["size_bytes"], r["ext"])].append(r)
    for group in by_size.values():
        if len(group) > 1:
            for r in group:
                others = [o for o in group if o is not r]
                r["_flags"].append("same_size_duplicate")
                r["_notes"].append("same size as " + ", ".join(
                    f"{o['drive_path']} [{o['drive_id'][:8]}]" for o in others))
    # WAV originals of MP3s: same part number, size ratio of 1411.2/128 kbps.
    mp3s = [r for r in rows if r["ext"] == "mp3" and r["size_bytes"] and r["part_number"] is not None]
    for w in rows:
        if w["ext"] != "wav" or not w["size_bytes"] or w["part_number"] is None:
            continue
        cands = sorted(
            (abs(w["size_bytes"] / a["size_bytes"] / WAV_TO_MP3_128_RATIO - 1), a["drive_path"], i)
            for i, a in enumerate(mp3s) if a["part_number"] == w["part_number"])
        for dev, _, i in cands[:1]:
            a = mp3s[i]
            ratio = w["size_bytes"] / a["size_bytes"]
            if dev < RATIO_TOLERANCE:
                w["_flags"].append("likely_same_recording")
                a["_flags"].append("likely_same_recording")
                w["_notes"].append(f"likely the original of {a['drive_path']} (size ratio {ratio:.3f})")
                a["_notes"].append(f"likely a 128 kbps encode of {w['drive_path']} (size ratio {ratio:.3f})")

    # ---- R2 keys
    # Only normalized audio is stored in R2; originals stay in Drive.
    def key(r: dict, suffix: str = "") -> str:
        return R2_AUDIO_PREFIX + f"{r['_stem_path']}{suffix}.mp3" if r["_is_audio"] else ""

    for r in rows:
        r["r2_audio_key"] = key(r)
    aud_count = Counter(r["r2_audio_key"] for r in rows if r["r2_audio_key"])
    for r in rows:
        if r["r2_audio_key"] and aud_count[r["r2_audio_key"]] > 1:
            r["r2_audio_key"] = key(r, f" [{r['drive_id'][:8]}]")
            r["_flags"].append("duplicate_name")
    aud_keys = [r["r2_audio_key"] for r in rows if r["r2_audio_key"]]
    assert len(set(aud_keys)) == len(aud_keys), "r2_audio_key not unique"
    assert len({r["drive_id"] for r in rows}) == len(rows), "drive_id not unique"
    assert all(r["collection"] for r in rows), "file without collection"

    # ---- Tanya chapters the file name does not give, from the HM crosswalk (Monsey 'Shiur N', 'MG 17 - date')
    xw = crosswalk_pereks()
    for r in rows:
        if r["subject"] == "תניא" and not r["perek"] and r["drive_id"] in xw:
            nums, path = xw[r["drive_id"]]
            if r["book"] in path:
                r["perek"] = UL.perek_str(nums)
                r["_inferred"].append("perek")
        r["inferred_fields"] = ";".join(dict.fromkeys(r.pop("_inferred")))

    flag_order = ["duplicate_name", "same_size_duplicate", "likely_same_recording", "mislabeled_type",
                  "no_size", "unsorted_folder", "name_says_missing", "no_part_number", "no_language"]
    for r in rows:
        fl = sorted(set(r.pop("_flags")), key=lambda f: (flag_order.index(f) if f in flag_order else 99, f))
        r["flags"] = ";".join(fl)
        r["notes"] = "; ".join(r.pop("_notes"))
        for k in [k for k in r if k.startswith("_")]:
            del r[k]
    rows.sort(key=lambda r: (natural_key(r["drive_path"]), r["drive_path"], r["drive_id"]))

    # ---- series (folders that directly hold files)
    folder_by_path = {"/".join(segments(f)): f for f in folders if f["id"] != root_id}
    groups = defaultdict(list)
    for r in rows:
        groups[r["folder_path"]].append(r)
    series_rows = []
    for fpath, rs in groups.items():
        tax = classify(fpath.split("/") if fpath else [])
        parts = [r["part_number"] for r in rs if r["part_number"] is not None]
        pc = Counter(parts)
        missing = sorted(set(range(1, max(parts) + 1)) - set(parts)) if parts else []
        dates = sorted(r["drive_modified"] for r in rs if r["drive_modified"])
        sflags = []
        if tax["unsorted"]:
            sflags.append("unsorted_folder")
        if missing:
            sflags.append("part_gaps")
        if any(v > 1 for v in pc.values()):
            sflags.append("duplicate_parts")
        if any("duplicate_name" in r["flags"] for r in rs):
            sflags.append("duplicate_name")
        if any("same_size_duplicate" in r["flags"] for r in rs):
            sflags.append("same_size_duplicate")
        if any("likely_same_recording" in r["flags"] for r in rs):
            sflags.append("likely_same_recording")
        if any("mislabeled_type" in r["flags"] for r in rs):
            sflags.append("mislabeled_type")
        if parts and len(parts) < len(rs):
            sflags.append("mixed_numbering")
        series_rows.append({
            "folder_path": fpath,
            "folder_drive_id": folder_by_path[fpath]["id"] if fpath in folder_by_path else root_id,
            "folder_drive_url": "https://drive.google.com/drive/folders/"
                                + (folder_by_path[fpath]["id"] if fpath in folder_by_path else root_id),
            "collection": tax["collection"], "language": tax["language"],
            "language_label": tax["language_label"], "audience": tax["audience"],
            "track": tax["track"], "venue": tax["venue"], "subject": tax["subject"],
            "book": tax["book"], "series": tax["series"], "perek": tax["perek"],
            **{c: "" for c in UL.U_COLS},
            "file_count": len(rs),
            "audio_count": sum(1 for r in rs if r["r2_audio_key"]),
            "total_bytes": sum(r["size_bytes"] or 0 for r in rs),
            "numbered_count": len(parts),
            "part_min": min(parts) if parts else None,
            "part_max": max(parts) if parts else None,
            "missing_parts": ",".join(map(str, missing)),
            "duplicate_parts": ",".join(str(p) for p in sorted(pc) if pc[p] > 1),
            "first_modified": dates[0] if dates else "",
            "last_modified": dates[-1] if dates else "",
            "flags": ";".join(sflags),
        })
    series_rows.sort(key=lambda r: (natural_key(r["folder_path"]), r["folder_path"]))

    # ---- folders
    file_rows_by_folder = defaultdict(list)
    for r in rows:
        file_rows_by_folder[r["folder_path"]].append(r)
    folder_rows = []
    for f in folders:
        path = "/".join(segments(f)) if f["id"] != root_id else ""
        prefix = path + "/" if path else ""
        rec_files = [r for r in rows if path == "" or r["folder_path"] == path
                     or r["folder_path"].startswith(prefix)]
        kids = children[f["id"]]
        folder_rows.append({
            "drive_id": f["id"], "path": path, "name": f["name"], "depth": f["depth"],
            "drive_modified_raw": f.get("drive_modified", ""),
            "drive_modified": parse_drive_date(f.get("drive_modified", ""), crawl_day),
            "child_count": f.get("child_count"),
            "subfolder_count": sum(1 for k in kids if k["kind"] == "folder"),
            "file_count": sum(1 for k in kids if k["kind"] == "file"),
            "file_count_recursive": len(rec_files),
            "bytes_recursive": sum(r["size_bytes"] or 0 for r in rec_files),
        })
        if f.get("child_count") is not None and f["child_count"] != len(kids):
            print(f"warning: {path or '(root)'} reports {f['child_count']} children, crawl has {len(kids)}")
    folder_rows.sort(key=lambda r: (natural_key(r["path"]), r["path"]))

    # ---- human decisions (data/overrides.json), re-applied on every build
    for w in overrides.apply(rows, series_rows, ROOT / "data" / "overrides.json"):
        print("warning:", w)

    # ---- the spoken language heard in the audio (transcripts/data/lang/, source `gu`), after the human decisions:
    # it wins over the folder name, the folder's value kept in language_catalog (transcripts/scripts/lang_apply.py)
    print("language from the audio:", dict(LA.apply_drive_language(rows, "gu", lambda r: tables.hash_key(r["drive_id"]),
                                                                  "folder_name")))

    # ---- derived columns (drive-sync/scripts/derived_fields.py), after the overrides so a corrected source is parsed
    for r in rows:
        r.update(DF.file_fields(r["recorded_date"], r.get("class_time") or "", r["hebrew_date"]))
    for r in series_rows:
        r.update(DF.series_fields(r["series"], r["book"]))

    # ---- links to unified/ (after the overrides, so a corrected book maps; an overridden u_ column is kept)
    link_unified(rows, series_rows)

    # ---- write
    OUT.mkdir(parents=True, exist_ok=True)
    built_by = "scripts/build_catalog.py"
    tables.save(ROOT, "files", project_rows(rows, CSV_FILES_COLS), built_by)
    tables.save(ROOT, "series", project_rows(series_rows, CSV_SERIES_COLS), built_by)
    write_csv(OUT / "folders.csv", CSV_FOLDER_COLS, folder_rows)
    for old in ("files.json", "files.csv", "series.json", "series.csv"):   # pre-shard layout
        (OUT / old).unlink(missing_ok=True)
    tables.export(ROOT, ["files", "series"])
    tables.record_crawl(ROOT, tree)   # data/sync_state.json: the scrape point

    # ---- summary to stdout
    print(f"files: {len(rows)}  series: {len(series_rows)}  folders: {len(folder_rows)}")
    fc = Counter(f for r in rows for f in r["flags"].split(";") if f)
    print("flags:", dict(sorted(fc.items())))


def link_unified(rows: list[dict], series_rows: list[dict]) -> None:
    lk = UL.Linker(UNIFIED_MAP)
    for table, file_level in ((rows, True), (series_rows, False)):
        for r in table:
            kept = set((r.get("overridden_fields") or "").split(";"))
            facets, inferred = lk.facets(r, file_level)
            for c, v in facets.items():
                if c not in kept:
                    r[c] = v
            if file_level and inferred:
                r["inferred_fields"] = ";".join(dict.fromkeys(
                    [f for f in r["inferred_fields"].split(";") if f] + inferred))
    for line in lk.report():
        print(line)


def write_csv(path: Path, cols: list[str], rows: list[dict]) -> None:
    with path.open("w", encoding="utf-8-sig", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=cols, lineterminator="\n")
        w.writeheader()
        for r in rows:
            w.writerow({c: ("" if r.get(c) is None else r.get(c)) for c in cols})


def project_rows(rows: list[dict], cols: list[str]) -> list[dict]:
    return [{c: r.get(c) for c in cols} for r in rows]


if __name__ == "__main__":
    main()
