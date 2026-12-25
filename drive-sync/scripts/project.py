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

Optional, for a source copied as it is (mayonei, heichalmonsey, alperowitz, klyne); without them a project behaves as
gurari and baras always have:
  "audio_mode": "copy"      keep the source's bytes (default "normalize"); audio goes to <prefix>staging/<drive_id>.<ext>
  "drive_roots": [{"id": "...", "label": "...", "resource_key": "..."}]   instead of drive_root_id, for several Drive
                  folders. With more than one, every path starts with its root's label. resource_key (an old link's
                  `resourcekey=`) is optional; the crawl picks up the keys of subfolders and files by itself.
                  "about", "teacher" and "evidence" (who said so) are optional and only copied to data/source.json.
  "drive_local": true       the folder is shared with one account, not public: read it through Google Drive for desktop
                  (local_drive.py; where it is mounted is a setting of the computer, never committed)
  "drive_public": false     the sites do not link a row to its file on the Drive (default true)
  "youtube": {"channel": "https://www.youtube.com/@..."}   the channel of the same source (ytchassidus/scripts/yt_project.py)
                           "allow_list": true: download only videos with a committed `include` decision (audio_pass.py)

`--project` accepts a folder name under the monorepo root or a path to the folder.
"""
from __future__ import annotations

import json
import re
import string
from urllib.parse import quote
from pathlib import Path

MONOREPO = Path(__file__).resolve().parents[2]
REQUIRED = ("name", "r2_bucket", "r2_prefix", "artist", "album_format")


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
    if not cfg.get("youtube") or cfg.get("drive_roots") or cfg.get("drive_root_id"):   # a channel alone has no Drive
        roots(cfg, pdir)
    pre = cfg["r2_prefix"]
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*/", pre):
        raise SystemExit(f"{pdir}/sync.json: r2_prefix {pre!r} must be one plain path segment ending in '/'")
    base = cfg.get("public_base_url")
    if base is not None and not re.fullmatch(r"https://[^/\s?#]+/(?:[^\s?#]*/)?", base):
        raise SystemExit(f"{pdir}/sync.json: public_base_url {base!r} must be an https URL ending in '/'")
    if isinstance(cfg["album_format"], str):
        cfg["album_format"] = [cfg["album_format"]]
    return cfg


def roots(cfg: dict, pdir="") -> list[dict]:
    """The project's Drive folders: [{"id", "label", "resource_key"}]. One unlabelled root for `drive_root_id`."""
    rs = cfg.get("drive_roots") or ([{"id": cfg["drive_root_id"]}] if cfg.get("drive_root_id") else [])
    if not rs or not all(r.get("id") for r in rs):
        raise SystemExit(f"{pdir}/sync.json: missing drive_root_id (or drive_roots with an id each)")
    labels = [r.get("label") or "" for r in rs]
    if len(rs) > 1 and (len(set(labels)) != len(rs) or any(not x or "/" in x for x in labels)):
        raise SystemExit(f"{pdir}/sync.json: with several drive_roots each needs its own plain label")
    return [{"id": r["id"], "label": x if len(rs) > 1 else "", "resource_key": r.get("resource_key")}
            for r, x in zip(rs, labels)]


def audio_dir(cfg: dict) -> str:
    """Where the project's audio lives under its prefix: 'audio/', or 'staging/' in copy mode (INGESTING.md section 4)."""
    return "staging/" if cfg.get("audio_mode") == "copy" else "audio/"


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
