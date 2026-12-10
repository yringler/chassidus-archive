#!/usr/bin/env python3
"""Walk the public Google Drive folder tree via embeddedfolderview (no auth).

Writes <project>/raw/drive_tree.json: a flat list of every folder and file with id, parent,
path, name, kind (folder/file), mime icon type, and Drive's "last modified" text.
Stdlib only. Usage: crawl_drive.py --project NAME [--root FOLDER_ID]
(the root defaults to drive_root_id in the project's sync.json).
"""
import argparse, html, json, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import project

ENTRY = re.compile(
    r'<div class="flip-entry" id="entry-([\w-]+)".*?<a href="([^"]+)"(.*?)'
    r'<div class="flip-entry-title">([^<]*)</div>.*?'
    r'flip-entry-last-modified"><div>([^<]*)</div>', re.S)
ICON = re.compile(r'type/([^"]+)" alt=')


def fetch(fid: str, tries: int = 5) -> str:
    url = f"https://drive.google.com/embeddedfolderview?id={fid}"
    for i in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                return r.read().decode("utf-8")
        except Exception as e:  # noqa: BLE001
            if i == tries - 1:
                raise
            time.sleep(2 ** i)
    raise RuntimeError("unreachable")


def list_folder(fid: str) -> list[dict]:
    out = []
    for eid, href, visual, name, mod in ENTRY.findall(fetch(fid)):
        is_folder = "/folders/" in href
        m = ICON.search(visual)
        icon = "folder" if is_folder else (m.group(1) if m else "")
        out.append({"id": eid, "name": html.unescape(name), "kind": "folder" if is_folder else "file",
                    "icon_type": html.unescape(icon), "drive_modified": mod})
    return out


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(description="Crawl a public Drive folder tree into <project>/raw/drive_tree.json")
    project.add_project_arg(ap)
    ap.add_argument("--root", help="Drive folder id (default: drive_root_id from sync.json)")
    a = ap.parse_args(argv)
    pdir = project.project_dir(a.project)
    root = a.root or project.load_config(pdir)["drive_root_id"]
    OUT = pdir / "raw" / "drive_tree.json"
    items: list[dict] = [{"id": root, "name": "", "kind": "folder", "parent": None, "path": "", "depth": 0}]
    frontier = [items[0]]
    with ThreadPoolExecutor(8) as ex:
        while frontier:
            results = list(ex.map(lambda f: (f, list_folder(f["id"])), frontier))
            frontier = []
            for parent, children in results:
                parent["child_count"] = len(children)
                for c in children:
                    c["parent"] = parent["id"]
                    c["path"] = f'{parent["path"]}/{c["name"]}'.lstrip("/")
                    c["depth"] = parent["depth"] + 1
                    items.append(c)
                    if c["kind"] == "folder":
                        frontier.append(c)
            print(f"{len(items)} items, next level {len(frontier)} folders", file=sys.stderr)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"root": root, "crawled_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                               "items": items}, ensure_ascii=False, indent=1), encoding="utf-8")
    files = [i for i in items if i["kind"] == "file"]
    print(f"folders={len(items) - len(files)} files={len(files)} -> {OUT}", file=sys.stderr)


if __name__ == "__main__":
    main()
