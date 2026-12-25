"""A Drive folder read through Google Drive for desktop, for a folder that is shared with one account and not public
(sync.json "drive_local": true). Only ever reads: nothing on the mounted drive is created, changed or deleted.

Where the folder is mounted belongs to the computer and is never committed. It comes from the environment variable
DRIVE_LOCAL_<NAME> (DRIVE_LOCAL_KAPLAN), or from drive-sync/work/local.json (gitignored): {"kaplan": "<path of the folder>"}.

Drive for desktop keeps each item's Drive id, and each file's MD5, in streams beside the file (`user.drive.id`,
`user.drive.md5`; seen on Windows, 2026-12-24). Reading them does not download the file. So ids, keys and rows are the same
as for a public Drive, a rename changes only `path`, and every copy is checked against Drive's own MD5.
Names are the ones Windows can show: a character it does not allow in a file name (such as ") is replaced by the drive.

crawl() is what crawl_drive.py and probe_sizes.py do for a public Drive: it writes raw/drive_tree.json and
raw/drive_sizes.json. A public Drive that also has a shortcut there can be read this way for one run (sync.py --mounted):
the ids are the same, so either route continues the other's work. It refuses to write anything when the drive is not mounted, the folder is another one, a folder
cannot be read, a file has no id, no file is there, or many known files are missing: a drive that is off must never
look like a folder its owner emptied.
"""
from __future__ import annotations

import hashlib
import json
import mimetypes
import os
import re
import threading
import time
from email.utils import formatdate
from pathlib import Path

import project
import tables

SETTINGS = Path(__file__).resolve().parents[1] / "work" / "local.json"
OWN = {"desktop.ini", ".ds_store", "icon\r"}      # made by the computer that shows the folder, not in the Drive
MAX_GONE = 0.1                                     # of the known files; more than this (and more than 5) stops the run
GOOGLE = re.compile(r"\.g(doc|sheet|slides|draw|form|map|site|link|script|table)$", re.I)
_index: dict[str, dict[str, Path]] = {}
_lock = threading.Lock()
_reading = threading.BoundedSemaphore(2)           # files read off the drive at once, whatever --jobs says: it is one person's account


class LocalDriveError(OSError):
    """The mounted folder cannot be trusted or a file cannot be read whole."""


def is_local(cfg: dict) -> bool:
    return cfg.get("drive_local") is True


def stream(path: Path, name: str) -> str | None:
    try:
        with open(f"{path}:user.drive.{name}", "rb") as f:
            return f.read(200).decode("ascii").strip() or None
    except (OSError, UnicodeDecodeError):
        return None


def folder(cfg: dict, root: str) -> Path:
    """Where Drive folder `root` is mounted, checked to be that folder. The setting is a path or, for a project with
    several drive_roots, {"<folder id>": path} (local.json only)."""
    name = cfg["name"]
    var = "DRIVE_LOCAL_" + re.sub(r"\W", "_", name).upper()
    p = os.environ.get(var)
    if not p and SETTINGS.exists():
        p = json.loads(SETTINGS.read_text(encoding="utf-8")).get(name)
    if isinstance(p, dict):
        p = p.get(root)
    if not p:
        raise LocalDriveError(f"{name}: say where its folder is mounted, in {var} or drive-sync/work/local.json")
    if os.name == "nt" and not str(p).startswith("\\\\"):
        p = "\\\\?\\" + os.path.abspath(p)      # else a path over 260 characters cannot be opened
    p = Path(p)
    if not p.is_dir():
        raise LocalDriveError(f"{name}: its folder is not there: is Google Drive running and signed in?")
    if stream(p, "id") != root:
        raise LocalDriveError(f"{name}: the folder there is not Drive folder {root}")
    return p


def walk(top: Path, root_id: str, label: str = "") -> list[dict]:
    """Every folder and file below top, in crawl_drive.py's columns, plus `local` (the path) and `size`, `mtime`."""
    out = [{"id": root_id, "name": label, "kind": "folder", "parent": None, "path": label, "depth": 0, "local": top}]
    k = 0
    while k < len(out):
        d = out[k]
        k += 1
        if d["kind"] != "folder":
            continue
        with os.scandir(d["local"]) as it:          # an unreadable folder raises: never an empty one
            entries = sorted((e for e in it if e.name.lower() not in OWN), key=lambda e: e.name)
        d["child_count"] = len(entries)
        for e in entries:
            i = stream(Path(e.path), "id")
            if not i or not re.fullmatch(r"[\w-]{10,}", i):
                raise LocalDriveError(f"no Drive id for {d['path']}/{e.name}")
            st = e.stat()
            isdir = e.is_dir()
            g = GOOGLE.search(e.name)
            out.append({"id": i, "name": e.name, "kind": "folder" if isdir else "file", "parent": d["id"],
                        "path": f"{d['path']}/{e.name}".lstrip("/"), "depth": d["depth"] + 1, "local": Path(e.path),
                        "icon_type": "folder" if isdir else "application/vnd.google-apps." + g.group(1).lower() if g else "",
                        "drive_modified": time.strftime("%Y-%m-%d", time.gmtime(st.st_mtime)),
                        "size": st.st_size, "mtime": st.st_mtime})
    return out


def crawl(pdir: Path, cfg: dict, allow_missing: bool = False) -> tuple[int, int]:
    """Write raw/drive_tree.json and raw/drive_sizes.json from the mounted folder. (folders, files)"""
    roots = project.roots(cfg, pdir)
    tops = [(r["id"], r["label"], folder(cfg, r["id"])) for r in roots]
    items = []
    for i, label, top in tops:
        part = walk(top, i, label)
        if not any(x["kind"] == "file" for x in part):
            raise LocalDriveError(f"{cfg['name']}: the mounted folder {i} shows no file; nothing written")
        items += part
    files = [i for i in items if i["kind"] == "file"]
    known = {r["item_id"][6:] for r in tables.read_table(pdir / "data" / "items") or []
             if r["item_id"].startswith("drive:") and r["status"] == "live"}
    gone = known - {i["id"] for i in files}
    if len(gone) > max(5, MAX_GONE * len(known)) and not allow_missing:
        raise LocalDriveError(f"{cfg['name']}: {len(gone)} of {len(known)} known files are not in the mounted folder; nothing "
                              "written. If the owner did remove them: crawl_drive.py --allow-missing, then sync.py --no-crawl")
    guess = mimetypes.MimeTypes()
    sizes = {i["id"]: {"size": None, "content_type": None, "last_modified": None, "status": "google document", "ok": False}
             if i["icon_type"] else
             {"size": i["size"], "content_type": guess.guess_type("x" + Path(i["name"]).suffix.lower())[0],
              "last_modified": formatdate(int(i["mtime"]), usegmt=True), "status": "local", "ok": True} for i in files}
    drop = ("local", "size", "mtime")
    tree = {"root": roots[0]["id"], **({"roots": [r["id"] for r in roots]} if len(roots) > 1 else {}),
            "root_titles": [{"id": i, "title": top.name, "method": "mounted_folder_name"} for i, _, top in tops],
            "complete": True, "crawled_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "items": [{k: v for k, v in i.items() if k not in drop} for i in items]}
    (pdir / "raw").mkdir(parents=True, exist_ok=True)
    for name, obj in (("drive_sizes", sizes), ("drive_tree", tree)):
        (pdir / "raw" / f"{name}.json").write_text(json.dumps(obj, ensure_ascii=False, indent=1), encoding="utf-8")
    return len(items) - len(files), len(files)


def fetch(cfg: dict, fid: str, dest: Path, want_size: int) -> tuple[str, int]:
    """Copy one file off the mounted drive to dest. Checks its size and Drive's MD5. Returns (sha256, bytes)."""
    with _lock:
        key = cfg["name"]
        if key not in _index:
            _index[key] = {i["id"]: i["local"] for r in project.roots(cfg, cfg["name"])
                           for i in walk(folder(cfg, r["id"]), r["id"]) if i["kind"] == "file"}
    src = _index[key].get(fid)
    if src is None:
        raise LocalDriveError(f"file {fid} is not in the mounted folder")
    sha, md5, n = hashlib.sha256(), hashlib.md5(), 0
    with _reading, open(src, "rb") as r, open(dest, "wb") as w:
        for b in iter(lambda: r.read(1 << 20), b""):
            w.write(b)
            sha.update(b)
            md5.update(b)
            n += len(b)
    if n != want_size:
        raise LocalDriveError(f"read {n} bytes, catalog says {want_size}")
    want = stream(src, "md5")
    if want and want != md5.hexdigest():
        raise LocalDriveError("its MD5 is not the one Drive gives")
    return sha.hexdigest(), n
