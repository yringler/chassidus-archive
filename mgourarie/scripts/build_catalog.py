#!/usr/bin/env python3
"""Build mgourarie/data/catalog/ from the Telegram capture, the hand-made structure and the crosswalk.

Reads
  raw/telegram_manifest.json, raw/source_probe.json   the capture (probe_source.py; not committed)
  data/structure.json                                  hand-made: series, part, perek per message; the owner's exclusions
  data/crosswalk/archive/                              which messages are already in the archive (crosswalk.py)
  data/unified_map.json                                labels -> unified sids (via drive-sync/scripts/unified_link.py)
  ../gurari/data/catalog/files/                        u_* and language of the matched gurari rows
  sync.json                                            artist, album format, R2 prefix, public base URL
Writes
  data/catalog/files/    one row per catalogued Telegram message (sharded JSONL, key = hash_key(source_id))
  data/catalog/series/   one row per series (key = hash_key(series_key))
  data/catalog/gurari_place/   one row per catalogued message: where it sits in gurari's Drive tree (key = hash_key(source_id))

Columns follow gurari/data/catalog/files where the meaning is the same (subject, book, series, perek,
part_number, part_suffix, part_ref, recorded_date, class_*, title, u_*, r2_audio_key, inferred_fields, flags,
notes, excluded); the Drive columns are replaced by Telegram ones (source_id, source_url, message_id, posted_at,
caption ...). Everything derived carries a *_method column. See data/README.md and docs/catalog.md.

    py mgourarie/scripts/build_catalog.py
"""
from __future__ import annotations

import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

PROJ = Path(__file__).resolve().parents[1]
MONO = PROJ.parent
sys.path.insert(0, str(MONO / "drive-sync" / "scripts"))
sys.path.insert(0, str(PROJ / "scripts"))
import tables  # noqa: E402
import project  # noqa: E402
import unified_link as UL  # noqa: E402
import derived_fields as DF  # noqa: E402
sys.path.insert(0, str(MONO / "transcripts" / "scripts"))
import lang_apply as LA  # noqa: E402  (the audio's spoken language, one rule for every build)
from structure import load_structure, source_id, HEMSHECH, TANYA  # noqa: E402

BUILT_BY = "mgourarie/scripts/build_catalog.py"
CHANNEL_TITLE = "Shiurim Bais Levi Yitzchock of Pomona"
AUDIO_EXT = {"m4a", "mp3", "wav", "ogg", "oga", "opus", "aac"}

LANG_COLS = ["source_id", "language", "language_method", "language_catalog", "language_catalog_method", "language_held"]
FILE_COLS = [
    "source_id", "source_url", "message_id", "posted_at", "date_ceiling", "caption", "caption_method",
    "original_name", "telegram_media_type", "ext", "size_bytes", "sha256", "source_codec", "source_duration_s",
    "category", "layout_path", "collection", "language", "language_method", "venue",
    "subject", "book", "series", "series_en", "perek", "part_number", "part_suffix", "part_ref", "part_method",
    "recorded_date", "recorded_date_method", "hebrew_date", "taught_year", *DF.FILE_COLS, "title",
    "artist", "unified_speaker_id", "speaker_method", *UL.U_COLS, "u_method",
    "in_archive", "same_as_gurari_drive_id", "same_as_hm_item_id", "same_as_unified_rid", "match_tier",
    "r2_audio_key", "inferred_fields", "flags", "notes", "excluded",
]
SERIES_COLS = [
    "series_key", "category", "layout_folder", "collection", "language", "subject", "book", "series", "series_en",
    *DF.SERIES_COLS, *UL.U_COLS, "file_count", "audio_count", "in_archive_count", "to_upload_count",
    "part_min", "part_max", "first_posted", "last_posted", "flags",
]
PLACE_COLS = ["source_id", "series_key", "gurari_folder_key", "gurari_folder_path", "gurari_part_number", "gurari_place_method"]
BIDI = re.compile("[‎‏‪-‮⁦-⁩]")


def clean(s: str) -> str:
    return " ".join(BIDI.sub("", s or "").replace("\n", " / ").split())


def recorded(it: dict) -> tuple[str, str, str]:
    """(date, HH:MM, method) from a recorder or messenger time stamp; the caption never gives one."""
    for text, how in ((it.get("audio_title"), "recorder_stamp_title"), (Path(it["original_name"]).stem, "recorder_stamp_file_name")):
        m = re.fullmatch(r"\s*(\d{2})(\d{2})(\d{2})_(\d{2})(\d{2})(?:_\d+)?\s*", text or "")
        if m and 1 <= int(m.group(2)) <= 12 and 1 <= int(m.group(3)) <= 31:
            return f"20{m.group(1)}-{m.group(2)}-{m.group(3)}", f"{m.group(4)}:{m.group(5)}", how
    m = re.fullmatch(r"AUDIO-(\d{4})-(\d{2})-(\d{2})-(\d{2})-(\d{2})-\d{2}", Path(it["original_name"]).stem)
    if m:
        return f"{m.group(1)}-{m.group(2)}-{m.group(3)}", f"{m.group(4)}:{m.group(5)}", "messenger_file_name"
    return "", "", ""


def title_of(it: dict, s: dict) -> str:
    ser = s["series"]
    if it["series_key"] in (TANYA,) or s["subject"] == "תניא":
        return f"{ser} - {it['part_ref']}"
    if it["part_number"] is None:
        return f"{ser} - {it['part_ref']}" if it["part_ref"] else ser
    t = f"{ser} - שיעור {it['part_number']}{it['part_suffix']}"
    return t + (f" ({it['part_ref']})" if it["part_ref"] else "")


def place_in_gurari(rows: list[dict], gfiles: dict[str, dict], gfolders: dict[str, int]) -> list[dict]:
    """One gurari_place row per message: where it sits in gurari's Drive tree (data/README.md#cataloggurari_place).

    `gurari_row`: the matched gurari file's folder and part number (the same recording).
    `series_siblings`: an unmatched message of a series whose matched messages all sit in one gurari folder:
    that folder. Its part number in gurari's numbering is the nearest matched sibling's gurari part number
    plus the difference of the two messages' own part numbers (the channel and the Drive number some series
    differently: Tanya 17 part B is the channel's 46 and gurari's 47); left empty when that number is
    already a gurari file of the folder, or the message has no part number.
    Empty for a series with no matched message: it has no gurari folder.
    """
    folder_parts: dict[str, set] = defaultdict(set)
    for g in gfiles.values():
        if g["part_number"] is not None:
            folder_parts[g["folder_path"]].add(g["part_number"])
    place = {}
    by_series = defaultdict(list)
    for r in rows:
        p = place[r["source_id"]] = {"source_id": r["source_id"], "series_key": r.pop("_series_key"),
                                     "gurari_folder_key": None, "gurari_folder_path": "", "gurari_part_number": None,
                                     "gurari_place_method": ""}
        g = gfiles.get(r["same_as_gurari_drive_id"] or "")
        if g:
            p.update(gurari_folder_path=g["folder_path"], gurari_part_number=g["part_number"], gurari_place_method="gurari_row")
        by_series[p["series_key"]].append((r, p))
    for rps in by_series.values():
        placed = [(r, p) for r, p in rps if p["gurari_place_method"] == "gurari_row"]
        folders = {p["gurari_folder_path"] for _, p in placed}
        if len(folders) != 1:
            continue
        folder = next(iter(folders))
        anchors = [(r["part_number"], p["gurari_part_number"]) for r, p in placed
                   if r["part_number"] is not None and p["gurari_part_number"] is not None]
        for r, p in rps:
            if p["gurari_place_method"] or r["excluded"]:
                continue
            p.update(gurari_folder_path=folder, gurari_place_method="series_siblings")
            if r["part_number"] is None or not anchors:
                continue
            own, theirs = min(anchors, key=lambda a: (abs(a[0] - r["part_number"]), a[0] > r["part_number"]))
            n = theirs + r["part_number"] - own
            if n not in folder_parts[folder]:
                p["gurari_part_number"] = n
    for p in place.values():
        p["gurari_folder_key"] = gfolders.get(p["gurari_folder_path"]) if p["gurari_folder_path"] else None
        assert not p["gurari_folder_path"] or p["gurari_folder_key"] is not None, p
    return [place[r["source_id"]] for r in rows]


def main() -> None:
    cfg = json.loads((PROJ / "sync.json").read_text(encoding="utf-8"))
    st = load_structure()
    man = json.loads((PROJ / "raw" / "telegram_manifest.json").read_text(encoding="utf-8"))
    probe = json.loads((PROJ / "raw" / "source_probe.json").read_text(encoding="utf-8"))
    msgs = {i["message_id"]: i for i in man["items"]}
    unknown = sorted(set(msgs) - {it["message_id"] for it in st["items"]} - st["excluded"])
    if unknown:
        sys.exit(f"messages in the capture with no structure entry and not excluded: {unknown} (add them to data/structure.json)")
    xw = {r["message_id"]: r for r in tables.read_table(PROJ / "data" / "crosswalk" / "archive") or []}
    gfiles = {f["drive_id"]: f for f in tables.load(MONO / "gurari", "files")}
    gfolders = {f["folder_path"]: f["key"] for f in tables.read_table(MONO / "gurari" / "data" / "catalog" / "series")}

    rows = []
    for it in st["items"]:
        mid = it["message_id"]
        m, p, s = msgs[mid], probe[str(mid)], st["series"][it["series_key"]]
        spk = st["speakers"][s["speaker"]]
        ext = Path(m["original_name"]).suffix.lstrip(".").lower()
        cap = clean(m.get("caption"))
        cap_method = "caption"
        if not cap:
            cap, cap_method = clean(m.get("audio_title") or Path(m["original_name"]).stem.replace("_", " ")), \
                ("audio_title" if m.get("audio_title") else "file_name")
        rd, rt, rmeth = recorded(m)
        x = xw.get(mid) or {}
        flags, notes, inferred = [], [], []
        if it["note"]:
            notes.append(it["note"])
        g = gfiles.get(x.get("gurari_drive_id") or "")
        # language: the matched gurari row's, else the one every matched row of the series shares
        lang, lmeth = "", ""
        if g and g["language"]:
            lang, lmeth = g["language"], "gurari_row"
        row = {
            "source_id": source_id(mid), "source_url": m["link"], "message_id": mid, "posted_at": m["date"],
            "date_ceiling": m["date"][:10], "caption": cap, "caption_method": cap_method,
            "original_name": m["original_name"], "telegram_media_type": m.get("media_type") or "", "ext": ext,
            "size_bytes": p["size"], "sha256": p["sha256"], "source_codec": p["codec"] or "",
            "source_duration_s": p["duration_s"],
            "_series_key": it["series_key"], "category": s["category"], "layout_path": it["_path"], "collection": CHANNEL_TITLE,
            "language": lang, "language_method": lmeth, "venue": "",
            "subject": s["subject"], "book": s["book"], "series": s["series"], "series_en": s["name_en"],
            "perek": str(it["perek"]) if it["perek"] else "",
            "part_number": it["part_number"], "part_suffix": it["part_suffix"], "part_ref": it["part_ref"],
            "part_method": "structure" if (it["part_number"] is not None or it["part_ref"]) else "",
            "recorded_date": rd, "recorded_date_method": rmeth, "hebrew_date": "", "taught_year": None,
            "class_time": rt,
            "title": "", "artist": spk["artist"], "unified_speaker_id": spk["unified_speaker_id"],
            "speaker_method": spk["speaker_method"],
            **{c: "" for c in UL.U_COLS}, "u_method": "",
            "in_archive": "", "same_as_gurari_drive_id": x.get("gurari_drive_id") or "",
            "same_as_hm_item_id": x.get("hm_item_id") if x.get("match") != "hm_candidate" else None, "same_as_unified_rid": x.get("unified_rid"),
            "match_tier": x.get("tier") or "",
            "r2_audio_key": "", "excluded": "",
        }
        if it["series_key"] == TANYA:
            row["part_method"] = "structure_order"   # running number over perek/part, not the caption's shiur number
        row["title"] = title_of(it, s)
        if x.get("match") == "gurari":
            row["in_archive"] = "gurari"
        elif x.get("match") == "hm":
            row["in_archive"] = "hm"
        elif x.get("match") == "hm_candidate":
            flags.append("possible_hm_duplicate")
            notes.append(f"HM item {x['hm_item_id']} of the same speaker has nearly the same duration; not uploaded until "
                         "someone compares the audio (docs/crosswalk.md)")
        elif it["skip"]:
            row["in_archive"] = "telegram"
            row["excluded"] = "yes"
            flags.append("byte_identical_duplicate")
            notes.append(it["skip"])
        is_audio = ext in AUDIO_EXT and p.get("duration_s")
        if not is_audio:
            flags.append("not_audio")
            notes.append("shiur notes (.docx); kept in the catalog only: the archive uploads audio only")
        if not row["in_archive"] and is_audio and x.get("match") != "hm_candidate":
            row["r2_audio_key"] = cfg["r2_prefix"] + "audio/" + it["_path"] + ".mp3"
        if s["speaker"] != "gourarie":
            flags.append("other_speaker")
            notes.append(f"by {spk['artist']} (unified {spk['unified_speaker_id']}), not R' Gourarie; identified by "
                         f"{spk['speaker_method']} (data/structure.json speakers, docs/catalog.md)")
        if g:     # the same recording: take gurari's links so both rows facet alike
            for c in UL.U_COLS:
                row[c] = g[c]
            row["u_method"] = "gurari_row"
        if not m.get("caption"):
            flags.append("no_caption")
        if it["note"] and ("caption" in it["note"] or "file name says" in it["note"]):
            flags.append("caption_corrected")
        row["_flags"], row["_notes"], row["_inferred"] = flags, notes, inferred
        rows.append(row)

    # language from matched siblings of the same series
    by_series = defaultdict(list)
    for r in rows:
        by_series[r["series_en"]].append(r)
    for rs in by_series.values():
        langs = {r["language"] for r in rs if r["language_method"] == "gurari_row"}
        if len(langs) == 1:
            for r in rs:
                if not r["language"]:
                    r["language"], r["language_method"] = next(iter(langs)), "series_siblings"
                    r["_inferred"].append("language")
    # the spoken language heard in the audio (transcripts/data/lang/, source `mg`): it wins over the matched gurari row
    # and the siblings (transcripts/scripts/lang_apply.py). Their value is kept in catalog/language/, not in files/,
    # whose rows are at the 2,000-character cap
    print("language from the audio:", dict(LA.apply_rows(rows, "mg", field="language", empty="",
                                                         id_of=lambda r: tables.hash_key(r["source_id"]))))
    lang_rows = [{c: r[c] for c in LANG_COLS} for r in rows]
    place_rows = place_in_gurari(rows, gfiles, gfolders)
    # same duration twice (#17/#19): note it
    durs = defaultdict(list)
    for r in rows:
        if r["source_duration_s"] and not r["excluded"]:
            durs[r["source_duration_s"]].append(r)
    for rs in durs.values():
        if len(rs) > 1:
            for r in rs:
                r["_flags"].append("same_duration")
                r["_notes"].append("same duration as " + ", ".join(f"#{o['message_id']}" for o in rs if o is not r)
                                   + " (different audio by envelope; see docs/crosswalk.md)")

    # derived columns + unified links for the rows not linked through gurari
    lk = UL.Linker(PROJ / "data" / "unified_map.json")
    for r in rows:
        r.update(DF.file_fields(r["recorded_date"], r["class_time"], r["hebrew_date"]))
        if r["class_date_method"] == "file_name":   # say which stamp: recorder (title or name) or messenger name
            r["class_date_method"] = r["recorded_date_method"]
        if r["u_method"]:
            continue
        facets, inf = lk.facets({**r, "filename": r["layout_path"].rsplit("/", 1)[-1] + ".mp3"}, True)
        r.update(facets)
        r["u_method"] = "unified_map" if any(facets.values()) else ""
        r["_inferred"] += inf

    for r in rows:
        r["inferred_fields"] = ";".join(dict.fromkeys(r.pop("_inferred")))
        r["flags"] = ";".join(dict.fromkeys(r.pop("_flags")))
        r["notes"] = "; ".join(r.pop("_notes"))
    rows = [{c: r.get(c) for c in FILE_COLS} for r in rows]
    keys = [r["r2_audio_key"] for r in rows if r["r2_audio_key"]]
    assert len(keys) == len({k.casefold() for k in keys}), "duplicate R2 key"
    assert all(k.startswith(cfg["r2_prefix"] + "audio/") for k in keys)

    series_rows = []
    for k, s in sorted(st["series"].items(), key=lambda kv: kv[1]["folder"]):
        rs = [r for r in rows if r["series_en"] == s["name_en"]]
        parts = [r["part_number"] for r in rs if r["part_number"] is not None]
        sr = {"series_key": k, "category": s["category"], "layout_folder": s["folder"], "collection": CHANNEL_TITLE,
              "language": ";".join(sorted({r["language"] for r in rs if r["language"]})),
              "subject": s["subject"], "book": s["book"], "series": s["series"], "series_en": s["name_en"],
              **DF.series_fields(s["series"], s["book"])}
        facets, _ = lk.facets({"subject": s["subject"], "book": s["book"], "series": s["series"]}, False)
        sr.update(facets)
        sr.update({"file_count": len(rs), "audio_count": sum(1 for r in rs if r["r2_audio_key"]),
                   "in_archive_count": sum(1 for r in rs if r["in_archive"] in ("gurari", "hm")),
                   "to_upload_count": sum(1 for r in rs if r["r2_audio_key"]),
                   "part_min": min(parts) if parts else None, "part_max": max(parts) if parts else None,
                   "first_posted": min(r["posted_at"][:10] for r in rs), "last_posted": max(r["posted_at"][:10] for r in rs),
                   "flags": ";".join(sorted({f for r in rs for f in r["flags"].split(";") if f}))})
        series_rows.append(sr)

    tables.write_table(PROJ / "data" / "catalog" / "files", rows, "source_id", BUILT_BY, shard_rows=100)
    tables.write_table(PROJ / "data" / "catalog" / "series", series_rows, "series_key", BUILT_BY, shard_rows=200)
    tables.write_table(PROJ / "data" / "catalog" / "gurari_place", place_rows, "source_id", BUILT_BY, shard_rows=200)
    tables.write_table(PROJ / "data" / "catalog" / "language", lang_rows, "source_id", BUILT_BY, shard_rows=200)
    exp = PROJ / "data" / "export"
    tables.write_csv(exp / "files.csv", rows, FILE_COLS)
    tables.write_csv(exp / "series.csv", series_rows, SERIES_COLS)
    tables.write_csv(exp / "gurari_place.csv", place_rows, PLACE_COLS)
    print(f"files: {len(rows)}  series: {len(series_rows)}  to upload: {len(keys)}")
    print("gurari_place:", dict(Counter(r["gurari_place_method"] or "-" for r in place_rows)))
    print("in_archive:", dict(Counter(r["in_archive"] or "-" for r in rows)))
    print("flags:", dict(Counter(f for r in rows for f in r["flags"].split(";") if f)))
    for line in lk.report():
        print(line)


if __name__ == "__main__":
    main()
