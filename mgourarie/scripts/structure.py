"""Shared helpers for the mgourarie scripts: the hand-made structure, the English key layout, ids.

`data/structure.json` (hand-made, ported from the owner's mapping.py on 2026-12-16) holds one entry per
Telegram message that belongs in the archive, plus the series and the owner's exclusion list.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

PROJ = Path(__file__).resolve().parents[1]
CHANNEL = "mgourarie"
HEMSHECH = "Hemshech 5666 (Samach Vov)"
TANYA = "Tanya In Depth"


def source_id(message_id: int) -> str:
    """Stable id of a Telegram message: `tg:mgourarie/<message_id>` (shard key = hash_key of it)."""
    return f"tg:{CHANNEL}/{int(message_id)}"


def norm_label(s: str) -> str:
    """Quotes unified the way gurari's catalog compares labels (`''` and ״ read as ", ׳ and ’ as ')."""
    s = (s or "").replace("''", '"').replace("״", '"').replace("׳", "'").replace("’", "'")
    s = re.sub(r'^ד"ה\s+', "", s.strip())
    return re.sub(r"\s+", " ", s)


def key_stem(item: dict, series: dict) -> str:
    """The owner's English layout (R2 key without prefix and `.mp3`), the rule of organize/mapping.py build()."""
    if item.get("path"):
        return item["path"]
    k = item["series_key"]
    if k == HEMSHECH:
        if item.get("part_number") is None:
            return f"{series['folder']}/{item['part_ref']}"
        lab = f"{item['part_number']:02d}{item.get('part_suffix', '')}"
        return f"{series['folder']}/{lab} - Shiur {lab.lstrip('0')}" + (f" ({item['part_ref']})" if item.get("part_ref") else "")
    if k == TANYA:
        return f"Tanya/Perek {item['perek']:02d}/Perek {item['perek']:02d} - Part {item['perek_part']}"
    if series["category"] == "Maamarim":
        n = item["part_number"]
        return f"{series['folder']}/{n:02d} - {series['name_en']} - Shiur {n}"
    raise ValueError(f"#{item['message_id']}: no path and no layout rule for series {k!r}")


def load_structure() -> dict:
    st = json.loads((PROJ / "data" / "structure.json").read_text(encoding="utf-8"))
    st["series"] = {s["key"]: s for s in st["series"]}
    excluded = {int(k) for k in st["excluded_message_ids"]}
    seen = set()
    for it in st["items"]:
        for f, dflt in (("part_number", None), ("part_suffix", ""), ("part_ref", ""), ("perek", None),
                        ("perek_part", ""), ("note", ""), ("skip", "")):
            it.setdefault(f, dflt)
        assert it["message_id"] not in excluded, f"#{it['message_id']} is both an item and excluded"
        assert it["message_id"] not in seen, f"#{it['message_id']} twice"
        seen.add(it["message_id"])
        it["_path"] = "" if it["skip"] else key_stem(it, st["series"][it["series_key"]])
    paths = [it["_path"] for it in st["items"] if it["_path"]]
    assert len(paths) == len({p.casefold() for p in paths}), "two items share a key"
    st["excluded"] = excluded
    return st
