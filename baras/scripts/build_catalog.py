#!/usr/bin/env python3
"""Build the baras catalog from the raw Drive crawl.

Reads  raw/drive_tree.json  (crawl_drive.py) and raw/drive_sizes.json (probe_sizes.py); these captures are
not committed, see raw/README.md for how to recapture them.
Writes data/catalog/files/ and data/catalog/series/ (sharded JSONL + manifest.json, via
drive-sync/scripts/tables.py), data/catalog/folders.csv, and full CSV exports of files and series in
data/export/ (gitignored).

Also reads data/unified_map.json (hand-made) and, through drive-sync/scripts/unified_link.py (shared with
gurari), unified/'s vocabulary and normalization code, read-only, for the u_* columns.

Stdlib only. Deterministic: the output depends only on the two raw files and those committed inputs, so re-running
after a fresh crawl rebuilds everything. CSVs are UTF-8 with BOM; JSONL shards are UTF-8 without BOM.

The schema follows gurari/scripts/build_catalog.py so the two catalogs can be queried
together; only the taxonomy logic and a few columns (perek, part_suffix, hebrew_date)
are specific to this archive.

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

R2_AUDIO_PREFIX = "baras/audio/"
AUDIO_EXTS = {"mp3", "wav", "m4a", "aac", "ogg", "oga", "opus", "flac", "wma", "amr", "3gp", "mp4", "webm",
              "aif", "aiff", "m4b", "mpga", "wave"}
OTHER_EXTS = {"pdf", "doc", "docx", "txt", "rtf", "jpg", "jpeg", "png", "gif", "mov", "avi", "mkv", "zip"}
KNOWN_EXTS = AUDIO_EXTS | OTHER_EXTS
NON_AUDIO_EXTS = OTHER_EXTS
# Served Content-Types that agree with each extension. A generic type (octet-stream) is
# not a disagreement, just no information; it gets its own flag.
EXT_CTYPES = {
    "mp3": {"audio/mpeg", "audio/mp3"},
    "m4a": {"audio/mp4", "audio/x-m4a", "audio/m4a", "audio/aac"},
    "mp4": {"audio/mp4", "video/mp4"},
    "wav": {"audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave"},
    "amr": {"audio/amr", "audio/3gpp"},
    "pdf": {"application/pdf"},
}
GENERIC_CTYPES = {"", "application/octet-stream", "binary/octet-stream"}

CSV_FILES_COLS = [
    "drive_id", "drive_url", "drive_download_url", "drive_path", "folder_path", "filename", "ext",
    "drive_icon_type", "drive_modified_raw", "drive_modified", "size_bytes", "served_content_type",
    "collection", "language", "language_method", "language_catalog", "language_catalog_method", "language_held",
    "language_label", "audience", "track", "venue",
    "subject", "book", "series", "perek", "part_number", "part_suffix", "part_ref",
    "recorded_date", "hebrew_date", "taught_year", *DF.FILE_COLS, "title", *UL.U_COLS,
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
HEB_MONTHS = ["Tishrei", "Tishrey", "Cheshvan", "Marcheshvan", "Kislev", "Teves", "Tevet", "Shvat", "Shevat",
              "Adar", "Adar I", "Adar II", "Nissan", "Nisan", "Iyar", "Sivan", "Tammuz", "Tamuz", "Av",
              "Menachem Av", "Elul"]
HEB_DATE = re.compile(r"\b(\d{1,2}(?:st|nd|rd|th)?\s+(?:" + "|".join(sorted(HEB_MONTHS, key=len, reverse=True))
                      + r")(?:\s+57\d\d)?)\b", re.I)
HEB_YEAR = re.compile(r"\b(57\d\d)\b")
GEMATRIA = {"א": 1, "ב": 2, "ג": 3, "ד": 4, "ה": 5, "ו": 6, "ז": 7, "ח": 8, "ט": 9, "י": 10}

VTZ_EXPANDED = "Ve'ateh Tetzaveh"


# ---------------------------------------------------------------- helpers
def natural_key(s: str) -> tuple:
    return tuple((0, int(p), "") if p.isdigit() else (1, 0, p.casefold())
                 for p in re.split(r"(\d+)", s) if p != "")


def sanitize_segment(seg: str) -> str:
    seg = "".join(ch for ch in seg if unicodedata.category(ch) != "Cc")
    seg = seg.replace("\\", "-").replace("/", "-")
    return re.sub(r"\s+", " ", seg).strip()


def key_segment(seg: str) -> str:
    """R2 key segment: sanitize_segment plus trailing dots/spaces removed."""
    return sanitize_segment(seg).rstrip(". ")


def split_ext(filename: str) -> tuple[str, str]:
    """(stem, ext). ext is only a known media/doc extension; otherwise the whole name is the stem."""
    stem, dot, ext = filename.rpartition(".")
    if dot and stem and ext.lower() in KNOWN_EXTS:
        return stem, ext
    return filename, ""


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


def tidy(s: str) -> str:
    """Title text: underscores to spaces, whitespace collapsed, trailing dots/spaces dropped."""
    s = re.sub(r"\s+", " ", s.replace("_", " ")).strip()
    s = re.sub(r"(?:\s*\.)+$", "", s).strip()  # 'Yechida. .' -> 'Yechida'
    return s


COPY_SUFFIX = re.compile(r"\s*-\s*Copy(?:\s*\(\d+\))?$", re.I)
MIC = re.compile(r"^MIC-(\d{4})-(\d{2})-(\d{2})_(\d{2})h(\d{2})m(\d{2})s$")
VTZ_NAME = re.compile(r"^(\d+)([a-z]?)\s+VTZ\b\s*(.*)$")
RUNNING_NUM = re.compile(r"^(\d+)\)[\s_]*(.*)$")        # '039)_ch._18_(9)_EMUNA...'
SHIUR = re.compile(r"^(?:shiur|שיעור|שעור)\s*(\d+)\b\s*(.*)$", re.I)
CH_PEREK = re.compile(r"(?<![A-Za-z])ch\.?[\s_]*(\d+)(?!\d)", re.I)


def parse_name(stem: str) -> dict:
    """Pull part number, suffix, reference, recording date/time and a label out of a filename stem."""
    out = {"part": None, "suffix": "", "ref": "", "rec": "", "rec_time": "", "label": "", "copy": False,
           "kind": "", "ch": None}
    s = stem.strip()
    if COPY_SUFFIX.search(s):
        out["copy"] = True
        s = COPY_SUFFIX.sub("", s)
    m = MIC.match(s)
    if m:
        y, mo, d, hh, mm, _ = m.groups()
        out.update(rec=f"{y}-{mo}-{d}", rec_time=f"{hh}:{mm}", kind="mic")
        return out
    m = VTZ_NAME.match(s)
    if m:
        out.update(part=int(m.group(1)), suffix=m.group(2), ref=tidy(m.group(3)), kind="vtz")
        return out
    m = RUNNING_NUM.match(s)
    if m:
        rest = tidy(m.group(2))
        out.update(part=int(m.group(1)), ref=rest, label=rest, kind="running")
        c = CH_PEREK.search(m.group(2))
        if c:
            out["ch"] = int(c.group(1))
        return out
    m = SHIUR.match(s)
    if m:
        out.update(part=int(m.group(1)), ref=tidy(m.group(2)), kind="shiur", label=tidy(s))
        return out
    m = re.match(r"^(.*\S)\s+([א-ת])$", s)  # 'אידישע אמונה ומס'נ ג'
    if m and m.group(2) in GEMATRIA:
        out.update(part=GEMATRIA[m.group(2)], kind="hebrew_letter", label=tidy(s))
        return out
    out["label"] = tidy(s)
    return out


# ---------------------------------------------------------------- taxonomy
def classify(segs: list[str]) -> dict:
    """segs: folder path segments (collection first). Returns the derived taxonomy fields."""
    collection = segs[0] if segs else ""
    joined = "/".join(segs)
    leaf = segs[-1] if segs else ""
    inferred: list[str] = []
    language = audience = subject = book = perek = ""

    if collection == "Tanya":
        subject = "תניא"
        language = "en"
        inferred.append("language")
        if re.search(r"Likutei Amarim|Likkutei Amorim", joined, re.I):
            book = "לקוטי אמרים"
        elif re.search(r"Sha'?ar\s+HA?yich", joined, re.I):
            book = "שער היחוד והאמונה"
        m = re.fullmatch(r"Perek (\d+)", leaf)
        if m:
            perek = str(int(m.group(1)))
    elif collection == "Ve'ateh Tetzaveh":
        # The maamar ואתה תצוה, studied section by section ('VTZ 1-2', '6b', '11 brackets').
        subject, book, language = "מאמרים", "ואתה תצוה", "en"
        inferred += ["language", "subject", "book"]
    elif collection == "אמונה ומס'נ":
        subject = "שונות"  # thematic: faith and self-sacrifice; language set per file
        inferred.append("subject")
    elif re.search(r"farbreng", collection, re.I):
        subject = "התוועדות"
        if re.search(r"bochur", collection, re.I):
            audience = "ישיבה"
    elif not segs:  # loose files at the root: talks on life and parenting
        subject, language = "שונות", "en"
        inferred += ["language", "subject"]
    return {
        "collection": collection, "language": language, "language_label": "",
        "audience": audience, "track": "", "venue": "", "subject": subject, "book": book,
        "series": segs[-1] if len(segs) > 1 else collection,
        "perek": perek,
        "inferred": inferred,
    }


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
        stem, ext = split_ext(filename)
        ext_l = ext.lower()
        sz = sizes.get(it["id"], {})
        ctype = (sz.get("content_type") or "").split(";")[0].strip().lower()
        tax = classify(folder_segs)
        inferred = list(tax["inferred"])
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
        if not ext_l:
            flags.append("no_extension")
            notes.append(f"no file extension; served as {ctype or '?'}")
        if ext_l and ctype in GENERIC_CTYPES:
            flags.append("generic_content_type")
            notes.append(f"named .{ext_l} but served as {ctype or '?'} with Drive icon {icon or '?'}; "
                         "real codec to be sniffed")
        elif ext_l and ctype not in EXT_CTYPES.get(ext_l, {ctype}):
            flags.append("mislabeled_type")
            notes.append(f"named .{ext_l} but served as {ctype} with Drive icon {icon or '?'}; "
                         f"{sz.get('size')} bytes")
        elif is_audio_name and icon and not (icon.startswith("audio/") or icon in GENERIC_CTYPES):
            flags.append("mislabeled_type")
            notes.append(f"named .{ext_l} but Drive icon is {icon}")
        if not sz or sz.get("size") in (None, -1):
            flags.append("no_size")

        p = parse_name(stem)
        if p["copy"]:
            notes.append("filename ends '- Copy' (a Windows copy)")
        if p["part"] is None:
            flags.append("no_part_number")
        if not folder_segs:
            flags.append("root_file")

        language = tax["language"]
        if tax["collection"] == "אמונה ומס'נ":
            # Only a title written in English says anything about the class language.
            if re.search(r"[A-Za-z]{3,}", stem) and not re.search(r"[א-ת]", stem) and p["kind"] != "mic" \
                    and not stem.startswith("Voice "):
                language = "en"
                inferred.append("language")
        if not language:
            flags.append("no_language")

        subject, book, perek = tax["subject"], tax["book"], tax["perek"]
        if p["kind"] == "running" and p["ch"] is not None and tax["collection"] == "Ve'ateh Tetzaveh":
            # '039)_ch._18_(9)_EMUNA ...' : a Tanya chapter-18 series filed with the VTZ classes.
            subject, book, perek = "תניא", "לקוטי אמרים", str(p["ch"])
            inferred = [f for f in inferred if f not in ("subject", "book")] + ["subject", "book", "perek"]
            flags.append("possibly_misfiled")
            notes.append(f"named as Tanya ch. {p['ch']} (running no. {p['part']}), not a VTZ class")

        hebrew_date = ""
        m = HEB_DATE.search(stem)
        if m:
            hebrew_date = re.sub(r"\s+", " ", m.group(1))
        else:
            m = HEB_YEAR.search(stem)
            if m:
                hebrew_date = m.group(1)

        # ---- title
        series_disp = tax["series"]
        if book == "לקוטי אמרים" and perek:
            series_disp = f"Likutei Amarim Perek {perek}"
        if p["kind"] == "mic":
            label = f"Recording {p['rec']} {p['rec_time']}"
            title = f"{series_disp} - {label}"
        elif p["kind"] == "vtz":
            title = f"{VTZ_EXPANDED} {p['part']:02d}{p['suffix']}" + (f" - {p['ref']}" if p["ref"] else "")
        elif p["kind"] == "running" and book == "לקוטי אמרים":
            title = f"Tanya {p['ref']}"
        elif p["kind"] == "shiur" and len(folder_segs) > 1:
            title = f"{series_disp} - {p['label']}"
        elif re.fullmatch(r"(?:ch\s*\d+\w*|rabbi Baras|Voice)\b.*", p["label"], re.I):
            # Generic names: prefix the series so the title says what it is.
            title = f"{series_disp} - {p['label']}"
        else:
            title = p["label"]

        key_segs = [key_segment(s) for s in folder_segs] + [key_segment(stem)]
        assert all(key_segs), f"empty key segment for {filename!r}"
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
            "language": language,
            "language_label": tax["language_label"],
            "audience": tax["audience"],
            "track": tax["track"],
            "venue": tax["venue"],
            "subject": subject,
            "book": book,
            "series": tax["series"],
            "perek": perek,
            "part_number": p["part"],
            "part_suffix": p["suffix"],
            "part_ref": p["ref"],
            "recorded_date": p["rec"],
            "class_time": p["rec_time"],   # the recorder's clock; class_* set after overrides
            "hebrew_date": hebrew_date,
            "taught_year": int(y.group(0)) if (y := re.search(r"57\d\d", hebrew_date)) else None,
            "title": title,
            **{c: "" for c in UL.U_COLS},
            "_is_audio": is_audio,
            "_key_path": "/".join(key_segs),
            "_title_key": (("/".join(folder_segs)), title.casefold()),
            "inferred_fields": ";".join(dict.fromkeys(inferred)),
            "_flags": flags,
            "_notes": notes,
        })

    # ---- duplicate detection on raw content hints
    # Sizes are compared across the whole archive and across formats: extensionless files
    # have no ext to group by, and one pair sits in two different collections.
    by_size = defaultdict(list)
    for r in rows:
        if r["size_bytes"]:
            by_size[r["size_bytes"]].append(r)
    for group in by_size.values():
        if len(group) > 1:
            for r in group:
                others = [o for o in group if o is not r]
                r["_flags"].append("same_size_duplicate")
                r["_notes"].append("same size as " + ", ".join(
                    f"{o['drive_path']} [{o['drive_id'][:8]}]" for o in others))
    # Same title in one folder but a different format (x.mp3 beside x.m4a / x.WAV).
    by_title = defaultdict(list)
    for r in rows:
        by_title[r["_title_key"]].append(r)
    for group in by_title.values():
        if len(group) > 1 and len({r["ext"] for r in group}) > 1:
            for r in group:
                others = [o for o in group if o is not r]
                r["_flags"].append("likely_same_recording")
                r["_notes"].append("same title as " + ", ".join(
                    f"{o['drive_path']} [{o['drive_id'][:8]}]" for o in others))

    # ---- R2 keys
    # Only normalized audio is stored in R2; originals stay in Drive.
    def key(r: dict, suffix: str = "") -> str:
        return R2_AUDIO_PREFIX + f"{r['_key_path']}{suffix}.mp3" if r["_is_audio"] else ""

    for r in rows:
        r["r2_audio_key"] = key(r)
    aud_count = Counter(r["r2_audio_key"].casefold() for r in rows if r["r2_audio_key"])
    for r in rows:
        if r["r2_audio_key"] and aud_count[r["r2_audio_key"].casefold()] > 1:
            r["r2_audio_key"] = key(r, f" [{r['drive_id'][:8]}]")
            r["_flags"].append("duplicate_name")
    aud_keys = [r["r2_audio_key"] for r in rows if r["r2_audio_key"]]
    assert len(set(aud_keys)) == len(aud_keys), "r2_audio_key not unique"
    assert len({k.casefold() for k in aud_keys}) == len(aud_keys), "r2_audio_key not unique ignoring case"
    assert len({r["drive_id"] for r in rows}) == len(rows), "drive_id not unique"
    assert all(r["collection"] or not r["folder_path"] for r in rows), "file without collection"

    flag_order = ["duplicate_name", "same_size_duplicate", "likely_same_recording", "mislabeled_type",
                  "generic_content_type", "no_extension", "no_size", "possibly_misfiled", "root_file",
                  "no_part_number", "no_language"]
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
        # Part statistics count only files of the folder's own book, so the four Tanya
        # files filed among the VTZ classes do not show up as gaps or duplicates there.
        own = [r for r in rs if r["book"] == tax["book"]]
        parts = [r["part_number"] for r in own if r["part_number"] is not None]
        pc = Counter((r["part_number"], r["part_suffix"]) for r in own if r["part_number"] is not None)
        missing = sorted(set(range(1, max(parts) + 1)) - set(parts)) if parts else []
        dates = sorted(r["drive_modified"] for r in rs if r["drive_modified"])
        sflags = []
        if missing:
            sflags.append("part_gaps")
        if any(v > 1 for v in pc.values()):
            sflags.append("duplicate_parts")
        for f in ["duplicate_name", "same_size_duplicate", "likely_same_recording", "mislabeled_type",
                  "generic_content_type", "no_extension", "possibly_misfiled"]:
            if any(f in r["flags"].split(";") for r in rs):
                sflags.append(f)
        if parts and len(parts) < len(own):
            sflags.append("mixed_numbering")
        fid = folder_by_path[fpath]["id"] if fpath in folder_by_path else root_id
        series_rows.append({
            "folder_path": fpath,
            "folder_drive_id": fid,
            "folder_drive_url": "https://drive.google.com/drive/folders/" + fid,
            "collection": tax["collection"],
            "language": tax["language"],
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
            "duplicate_parts": ",".join(f"{n}{s}" for (n, s) in sorted(pc) if pc[(n, s)] > 1),
            "first_modified": dates[0] if dates else "",
            "last_modified": dates[-1] if dates else "",
            "flags": ";".join(sflags),
        })
    series_rows.sort(key=lambda r: (natural_key(r["folder_path"]), r["folder_path"]))

    # ---- folders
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

    # ---- the spoken language heard in the audio (transcripts/data/lang/, source `ba`), after the human decisions:
    # it wins over the guess, which is kept in language_catalog (transcripts/scripts/lang_apply.py); a language the
    # audio gave is no longer inferred
    print("language from the audio:", dict(LA.apply_drive_language(rows, "ba", lambda r: tables.hash_key(r["drive_id"]),
                                                                  "inferred")))
    for r in rows:
        if r["language_method"] in LA.AUDIO_METHODS:
            r["inferred_fields"] = ";".join(f for f in r["inferred_fields"].split(";") if f and f != "language")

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
