"""The tables of a Drive project (catalog files/series, audio files) as sharded JSONL. Shared by every drive-sync script.

Storage is the monorepo's shard format: `shards.py` here is a verbatim copy of unified/scripts/shards.py
(= otzer/scripts/shards.py; keep it identical). A table is a folder with manifest.json plus
ids-<min>-<max>.jsonl shards, one record per line, sorted by the integer column `key`.

`key` = hash_key(<id column>): the first 10 hex digits of sha1(utf-8 id) as an int (40 bits), the same rule as
unified/scripts/ids.py hash_key. The id column (drive_id, or folder_drive_id for series) stays a column; a
collision or a repeated id makes the writer fail. Shards are in key order, which is not a useful order, so
load() re-sorts the rows into the table's natural order (by Drive path), the order the old single JSON files had.

    python3 drive-sync/scripts/tables.py verify --project P     # re-check every table of P (caps, hashes, keys)
    python3 drive-sync/scripts/tables.py export --project P     # full CSVs -> P/data/export/ (gitignored)
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import shards  # noqa: E402

KEY = "key"
EXPORT_DIR = "data/export"


def hash_key(s: str) -> int:
    """40-bit key: int(sha1(utf-8 s)[:10], 16). The rule of unified/scripts/ids.py hash_key."""
    assert isinstance(s, str) and s, f"hash_key: {s!r} is not a non-empty string"
    return int(hashlib.sha1(s.encode("utf-8")).hexdigest()[:10], 16)


def natural_key(s: str) -> tuple:
    """The path sort of the projects' build_catalog.py: 'Perek 9' before 'Perek 10'."""
    return tuple((0, int(p), "") if p.isdigit() else (1, 0, p.casefold())
                 for p in re.split(r"(\d+)", s) if p != "")


def _by_drive_path(r):
    return (natural_key(r["drive_path"] or ""), r["drive_path"] or "", r["drive_id"])


def _by_folder_path(r):
    return (natural_key(r["folder_path"] or ""), r["folder_path"] or "")


def _by_sync_path(r):            # the order sync.py always wrote audio/files in: plain sort of drive_path
    return r.get("drive_path") or r["drive_id"]


# name -> where it lives, its id column, rows per shard, its natural order, its CSV export
SPECS = {
    "files": {"dir": "data/catalog/files", "id": "drive_id", "shard_rows": 100, "order": _by_drive_path,
              "csv": "files.csv"},
    "series": {"dir": "data/catalog/series", "id": "folder_drive_id", "shard_rows": 200, "order": _by_folder_path,
               "csv": "series.csv"},
    "audio_files": {"dir": "data/audio/files", "id": "drive_id", "shard_rows": 100, "order": _by_sync_path,
                    "csv": "audio_files.csv"},
}


def write_table(d: Path, rows: list[dict], id_col: str, built_by: str, shard_rows: int = 200) -> dict | None:
    """Write rows as a sharded table in folder d, keyed by hash_key(row[id_col]).

    Columns are the union of the rows' keys in first-seen order (a missing value is null), after `key`.
    Nothing is written if a cap would break (shards.write_shards checks first). With no rows the table
    folder is removed and None returned: readers treat a missing table as empty."""
    d = Path(d)
    if not rows:
        if d.exists():
            shutil.rmtree(d)
        return None
    fields: list[str] = []
    for r in rows:
        fields += [k for k in r if k != KEY and k not in fields]
    seen: dict[int, str] = {}
    out = []
    for r in rows:
        ident = r[id_col]
        k = hash_key(ident)
        if k in seen:
            raise ValueError(f"{d}: {id_col} {ident!r} " + ("repeats" if seen[k] == ident
                             else f"collides with {seen[k]!r} (hash_key {k})"))
        seen[k] = ident
        out.append({KEY: k, **{f: r.get(f) for f in fields}})
    out.sort(key=lambda r: r[KEY])
    return shards.write_shards(str(d), out, KEY, shard_rows=shard_rows, built_by=built_by)


def read_table(d: Path, order=None) -> list[dict] | None:
    """All rows of the table in folder d (with `key`), in key order or sorted by `order`; None if absent."""
    d = Path(d)
    if not (d / "manifest.json").is_file():
        return None
    rows = shards.read_shards(str(d))
    return sorted(rows, key=order) if order else rows


def save(pdir: Path, name: str, rows: list[dict], built_by: str) -> dict | None:
    s = SPECS[name]
    return write_table(Path(pdir) / s["dir"], rows, s["id"], built_by, s["shard_rows"])


def load(pdir: Path, name: str, default=None) -> list[dict] | None:
    """A project table in its natural order (as the old single JSON file had it), or `default` if absent."""
    s = SPECS[name]
    rows = read_table(Path(pdir) / s["dir"], s["order"])
    return default if rows is None else rows


CRAWL_WHAT = ("Drive crawl of every folder (raw/drive_tree.json) and a size probe of every file (raw/drive_sizes.json); "
              "data/catalog/ is built from it")


def record_crawl(pdir: Path, tree: dict) -> dict:
    """Add the crawl the catalog is built from (its `crawled_at`, written at the end of the crawl) to
    <project>/data/sync_state.json, the project's scrape point (shards.record_capture). Called by each Drive
    project's build_catalog.py, so every sync run, which re-crawls and rebuilds, records its crawl; a rebuild from
    the same crawl changes nothing."""
    pdir = Path(pdir)
    return shards.record_capture(
        str(pdir / "data" / "sync_state.json"),
        {"captured": tree["crawled_at"], "kind": "full", "what": CRAWL_WHAT,
         "source": "raw/drive_tree.json crawled_at (end of the crawl)"},
        **crawl_head(pdir.name, tree["root"]))


def crawl_head(name: str, root: str) -> dict:
    """The top keys of a Drive project's sync_state.json."""
    return dict(project=name, site=f"https://drive.google.com/drive/folders/{root}",
                resync=f"python3 drive-sync/scripts/sync.py --project {name}: re-crawls the whole Drive (a few "
                       "minutes), then downloads and uploads only what changed (drive-sync/docs/sync.md)",
                written_by=f"{name}/scripts/build_catalog.py through drive-sync/scripts/tables.py record_crawl; "
                           "captures before 2026-12-20 were added by hand from the evidence in their `source`")


def without_key(rows: list[dict]) -> list[dict]:
    return [{k: v for k, v in r.items() if k != KEY} for r in rows]


def as_json(rows: list[dict]) -> bytes:
    """One JSON file of the rows without `key`: the format of the R2 copies <prefix>catalog/files.json and
    series.json (the same bytes the committed files.json/series.json used to have)."""
    return (json.dumps(without_key(rows), ensure_ascii=False, indent=1) + "\n").encode("utf-8")


def _cell(v):
    if isinstance(v, list):
        return "; ".join(str(x) for x in v)
    if v is True:
        return "yes"
    if v is False:
        return "no"
    return "" if v is None else v


def write_csv(path: Path, rows: list[dict], fields: list[str]) -> None:
    """UTF-8 with BOM, LF; lists joined with '; ', booleans yes/no, null empty."""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    with tmp.open("w", encoding="utf-8-sig", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=fields, lineterminator="\n")
        w.writeheader()
        for r in rows:
            w.writerow({f: _cell(r.get(f)) for f in fields})
    tmp.replace(path)


def export(pdir: Path, names=tuple(SPECS)) -> list[Path]:
    """Write full CSVs of the project's tables to <pdir>/data/export/ (gitignored: over the data cap)."""
    out = []
    for name in names:
        s = SPECS[name]
        d = Path(pdir) / s["dir"]
        rows = load(pdir, name)
        if rows is None:
            continue
        fields = [f for f in shards.read_manifest(str(d))["fields"] if f != KEY]
        p = Path(pdir) / EXPORT_DIR / s["csv"]
        write_csv(p, rows, fields)
        out.append(p)
    return out


def table_dirs(pdir: Path) -> list[Path]:
    """Every sharded table under <pdir>/data/ (any folder holding a manifest.json)."""
    return sorted(p.parent for p in (Path(pdir) / "data").rglob("manifest.json"))


def main(argv=None) -> int:
    import project
    ap = argparse.ArgumentParser(description="Verify or export a Drive project's sharded tables")
    ap.add_argument("cmd", choices=["verify", "export"])
    project.add_project_arg(ap)
    a = ap.parse_args(argv)
    pdir = project.project_dir(a.project)
    if a.cmd == "export":
        for p in export(pdir):
            print(f"{p.relative_to(pdir)}")
        return 0
    bad = 0
    for d in table_dirs(pdir):
        errs = shards.verify(str(d))
        m = shards.read_manifest(str(d))
        k = m["key"]
        ident = next((s["id"] for s in SPECS.values() if (Path(pdir) / s["dir"]) == d), "drive_id")
        if k == KEY and ident in m["fields"]:
            errs += [f"{KEY} {r[KEY]} != hash_key({r[ident]!r})" for r in shards.read_shards(str(d))
                     if r[KEY] != hash_key(r[ident])][:5]
        rel = d.relative_to(pdir)
        if errs:
            bad = 1
            print(f"FAIL {rel}")
            for e in errs:
                print("  " + e)
        else:
            print(f"OK {rel}: {m['rows']} rows, {len(m['shards'])} shards, max shard "
                  f"{max(s['bytes'] for s in m['shards'])} bytes")
    return bad


if __name__ == "__main__":
    sys.exit(main())
