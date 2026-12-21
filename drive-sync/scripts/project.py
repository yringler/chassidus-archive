"""Find a Drive project folder and read its sync.json. Shared by every drive-sync script.

A project is a top-level folder of the monorepo (e.g. `gurari/`) holding:
  sync.json                  this file's config (below)
  scripts/build_catalog.py   the project's own taxonomy; reads raw/, writes data/catalog/
  raw/, data/, docs/, TODO.md

sync.json:
  {"name": "gurari",                       # = folder name
   "drive_root_id": "1hvk...",             # the public Drive folder to mirror
   "r2_bucket": "chassidus",
   "r2_prefix": "gurari/",                 # every key the sync writes or deletes starts with this
   "artist": "Rabbi Gurari",               # ID3 TPE1
   "album_format": ["{series_clean}", "{collection}"],  # ID3 TALB; see album()
   "public_base_url": "https://chassidus.torahlearningtools.com/",  # optional: public route to the bucket root
   "speaker": {"name_en": "...", "name_he": "...", "slug": "..."}}  # optional, not read here: how the sites name a
                                           # speaker with no unified row (baras); `slug` keeps his URL when the name changes

`--project` accepts a folder name under the monorepo root or a path to the folder.
"""
from __future__ import annotations

import json
import re
import string
from urllib.parse import quote
from pathlib import Path

MONOREPO = Path(__file__).resolve().parents[2]
REQUIRED = ("name", "drive_root_id", "r2_bucket", "r2_prefix", "artist", "album_format")


def project_dir(arg: str) -> Path:
    p = Path(arg)
    if not p.is_absolute() and not (p.parts and p.parts[0] in (".", "..")) and len(p.parts) == 1:
        p = MONOREPO / arg
    p = p.resolve()
    if not (p / "sync.json").is_file():
        raise SystemExit(f"{p}: no sync.json (not a drive-sync project)")
    return p


def load_config(pdir: Path) -> dict:
    cfg = json.loads((pdir / "sync.json").read_text(encoding="utf-8"))
    missing = [k for k in REQUIRED if not cfg.get(k)]
    if missing:
        raise SystemExit(f"{pdir}/sync.json: missing {', '.join(missing)}")
    pre = cfg["r2_prefix"]
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*/", pre):
        raise SystemExit(f"{pdir}/sync.json: r2_prefix {pre!r} must be one plain path segment ending in '/'")
    base = cfg.get("public_base_url")
    if base is not None and not re.fullmatch(r"https://[^/\s?#]+/(?:[^\s?#]*/)?", base):
        raise SystemExit(f"{pdir}/sync.json: public_base_url {base!r} must be an https URL ending in '/'")
    if isinstance(cfg["album_format"], str):
        cfg["album_format"] = [cfg["album_format"]]
    return cfg


def public_url(cfg: dict, r2_key: str | None) -> str:
    """Public URL of an R2 key: public_base_url + the key, percent-encoded per path segment
    ('/' kept; Hebrew, spaces, quotes and parentheses encoded). '' without a key or a base URL."""
    base = cfg.get("public_base_url")
    return base + quote(r2_key, safe="/") if base and r2_key else ""


def add_project_arg(ap) -> None:
    ap.add_argument("--project", required=True, help="project folder name (e.g. gurari) or path")


# ---------------------------------------------------------------- album tag
def _template_fields(t: str) -> list[str]:
    return [f for _, f, _, _ in string.Formatter().parse(t) if f]


def album(row: dict, formats: list[str]) -> str:
    """First template in `formats` whose fields are all non-empty in `row`, filled in.

    Templates use str.format syntax over catalog columns, plus `series_clean` (series with
    a leading "N. " removed) and `folder_title` (folder_path with "/" shown as " - ").
    A template with no fields is a literal fallback.
    """
    vals = {k: ("" if v is None else str(v)) for k, v in row.items()}
    vals["series_clean"] = re.sub(r"^\d+\.\s*", "", vals.get("series", ""))
    vals["folder_title"] = " - ".join(s for s in vals.get("folder_path", "").split("/") if s)
    for t in formats:
        fields = _template_fields(t)
        if all(vals.get(f, "").strip() for f in fields):
            return t.format_map(vals).strip()
    return ""
