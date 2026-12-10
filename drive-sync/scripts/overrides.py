"""Apply human decisions from data/overrides.json to the built catalog rows.

The catalog is rebuilt from a fresh Drive crawl on every sync, so anything a person
decides (a corrected book name, "skip this duplicate", "yes, this gap is real") must be
stored outside the generated tables and re-applied each time. That file is
data/overrides.json:

{
  "folders": {                      # keyed by folder_path; applies to every file in that folder
    "<folder_path>": {"set": {"book": "...", "language": "yi"}, "ack_flags": ["part_gaps"], "note": "why"}
  },
  "files": {                        # keyed by drive_id (stable across renames/moves in Drive)
    "<drive_id>": {"set": {"title": "..."}, "exclude": true, "ack_flags": ["same_size_duplicate"], "note": "why"}
  }
}

- "set": field -> value. File entries win over folder entries. Identity, Drive and R2 key
  fields cannot be overridden (the sync depends on them).
- "exclude": true keeps the row in the catalog but marks it excluded; sync does not upload it
  and removes it from R2 if it was uploaded before.
- "ack_flags": flags a person has reviewed. They stay in `flags` but are listed in
  `acked_flags` and drop out of the TODO.md review queue.
Entries whose drive_id / folder_path no longer exist are reported, never silently dropped.
"""
from __future__ import annotations

import json
from pathlib import Path

# key / drive_id / folder_drive_id are the tables' identity (key = hash_key of the id; drive-sync/scripts/tables.py)
PROTECTED = {"key", "folder_drive_id", "drive_id", "drive_url", "drive_download_url", "drive_path", "folder_path",
             "filename", "ext",
             "drive_icon_type", "drive_modified_raw", "drive_modified", "size_bytes", "served_content_type",
             "r2_audio_key", "flags", "acked_flags", "excluded", "overridden_fields", "override_note"}
EXTRA_FILE_COLS = ["excluded", "acked_flags", "overridden_fields", "override_note"]
EXTRA_SERIES_COLS = ["acked_flags", "overridden_fields", "override_note"]


def load(path: Path) -> dict:
    if not path.exists():
        return {"folders": {}, "files": {}}
    data = json.loads(path.read_text(encoding="utf-8"))
    data.setdefault("folders", {})
    data.setdefault("files", {})
    return data


def _apply(row: dict, entry: dict, overridden: list[str], acked: list[str], notes: list[str], where: str) -> None:
    for field, value in (entry.get("set") or {}).items():
        if field in PROTECTED:
            raise ValueError(f"overrides.json {where}: field {field!r} cannot be overridden")
        if field not in row:
            raise ValueError(f"overrides.json {where}: unknown field {field!r}")
        row[field] = value
        if field not in overridden:
            overridden.append(field)
    acked.extend(f for f in entry.get("ack_flags") or [] if f not in acked)
    if entry.get("note"):
        notes.append(entry["note"])


def apply(rows: list[dict], series_rows: list[dict], path: Path) -> list[str]:
    """Mutates rows/series_rows in place. Returns warnings about stale entries."""
    ov = load(path)
    folders, files = ov["folders"], ov["files"]
    warnings = []
    known_folders = {r["folder_path"] for r in rows} | {s["folder_path"] for s in series_rows}
    known_ids = {r["drive_id"] for r in rows}
    warnings += [f"overrides: folder no longer in Drive: {p}" for p in folders if p not in known_folders]
    warnings += [f"overrides: file no longer in Drive: {i}" for i in files if i not in known_ids]

    for r in rows:
        overridden, acked, notes = [], [], []
        excluded = False
        if r["folder_path"] in folders:
            e = folders[r["folder_path"]]
            _apply(r, e, overridden, acked, notes, f"folders[{r['folder_path']}]")
            excluded = bool(e.get("exclude", False))
        if r["drive_id"] in files:
            e = files[r["drive_id"]]
            _apply(r, e, overridden, acked, notes, f"files[{r['drive_id']}]")
            excluded = bool(e.get("exclude", excluded))
        r["excluded"] = "yes" if excluded else ""
        r["acked_flags"] = ";".join(acked)
        r["overridden_fields"] = ";".join(overridden)
        r["override_note"] = "; ".join(notes)

    for s in series_rows:
        overridden, acked, notes = [], [], []
        if s["folder_path"] in folders:
            e = folders[s["folder_path"]]
            # series rows share some columns with file rows; only apply the ones they have
            sub = {"set": {k: v for k, v in (e.get("set") or {}).items() if k in s},
                   "ack_flags": e.get("ack_flags"), "note": e.get("note")}
            _apply(s, sub, overridden, acked, notes, f"folders[{s['folder_path']}]")
        s["acked_flags"] = ";".join(acked)
        s["overridden_fields"] = ";".join(overridden)
        s["override_note"] = "; ".join(notes)
    return warnings
