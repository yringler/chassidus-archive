#!/usr/bin/env python3
"""Walk the public Google Drive folder tree via embeddedfolderview (no auth).

Writes <project>/raw/drive_tree.json: a flat list of every folder and file with id, parent,
path, name, kind (folder/file), mime icon type, and Drive's "last modified" text.
Every page is validated (a real listing; every entry parsed; an empty folder shows the empty
marker). A page that still fails after retries fails the whole crawl, so "complete": true in the
output means every folder was listed.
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
# A real listing page has this container; an empty folder has it with nothing inside.
CONTAINER = re.compile(r'<div id="flip-contents" class="flip-contents[^"]*">.*<div class="flip-entries">', re.S)
EMPTY = re.compile(r'<div class="flip-entries">\s*</div>')
ENTRY_START = re.compile(r'<div class="flip-entry" id="entry-')


RKEY = re.compile(r"[?&]resourcekey=([\w-]+)")


class CrawlError(Exception):
    """A folder page was not a folder listing we can trust (throttle, consent page, markup change)."""


def fetch(fid: str, tries: int = 5, rkey: str | None = None) -> str:
    url = f"https://drive.google.com/embeddedfolderview?id={fid}" + (f"&resourcekey={rkey}" if rkey else "")
    for i in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                return r.read().decode("utf-8")
        except Exception as e:  # noqa: BLE001
            if i == tries - 1:
                raise
            time.sleep(2 ** i)
    raise RuntimeError("unreachable")


def parse_listing(page: str, fid: str = "?") -> list[tuple]:
    """Entries of one embeddedfolderview page. Raises CrawlError unless the page is a listing whose
    every entry parsed, or a recognisable empty folder: a page that merely fails to match must never
    look like an empty folder, or a whole subtree would silently vanish from the crawl."""
    if not CONTAINER.search(page):
        raise CrawlError(f"folder {fid}: page is not a Drive folder listing ({len(page)} bytes)")
    found = ENTRY.findall(page)
    starts = len(ENTRY_START.findall(page))
    if starts != len(found):
        raise CrawlError(f"folder {fid}: {starts} entries on the page but {len(found)} parsed (markup changed?)")
    if not found and not EMPTY.search(page):
        raise CrawlError(f"folder {fid}: no entries parsed and the page is not an empty-folder listing")
    return found


def folder_title(fid: str, rkey: str | None = None) -> str:
    """The folder's own name, from its page's <title> ('' if there is none)."""
    m = re.search(r"<title>([^<]*)</title>", fetch(fid, rkey=rkey))
    return html.unescape(m.group(1)).strip() if m else ""


def list_folder(fid: str, tries: int = 4, rkey: str | None = None) -> list[dict]:
    for i in range(tries):
        try:
            entries = parse_listing(fetch(fid, rkey=rkey) if rkey else fetch(fid), fid)
            break
        except CrawlError:
            if i == tries - 1:
                raise  # the whole crawl fails: a partial tree must never be written
            time.sleep(5 * 2 ** i)
    out = []
    for eid, href, visual, name, mod in entries:
        is_folder = "/folders/" in href
        m = ICON.search(visual)
        icon = "folder" if is_folder else (m.group(1) if m else "")
        out.append({"id": eid, "name": html.unescape(name), "kind": "folder" if is_folder else "file",
                    "icon_type": html.unescape(icon), "drive_modified": mod})
        k = RKEY.search(html.unescape(href))
        if k:   # an old link: the item opens only with its own key
            out[-1]["resource_key"] = k.group(1)
    return out


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(description="Crawl a public Drive folder tree into <project>/raw/drive_tree.json")
    project.add_project_arg(ap)
    ap.add_argument("--root", help="Drive folder id (default: drive_root_id from sync.json)")
    ap.add_argument("--allow-missing", action="store_true", help="drive_local only: the owner did remove many files")
    a = ap.parse_args(argv)
    pdir = project.project_dir(a.project)
    cfg = project.load_config(pdir)
    if cfg.get("drive_local"):          # not public: read through Drive for desktop, sizes included
        import local_drive
        try:
            d, f = local_drive.crawl(pdir, cfg, a.allow_missing)
        except OSError as e:
            raise SystemExit(str(e))
        print(f"folders={d} files={f} (mounted drive)", file=sys.stderr)
        return
    roots = [{"id": a.root, "label": "", "resource_key": None}] if a.root else project.roots(project.load_config(pdir), pdir)
    root = roots[0]["id"]
    OUT = pdir / "raw" / "drive_tree.json"
    items: list[dict] = [{"id": r["id"], "name": r["label"], "kind": "folder", "parent": None, "path": r["label"],
                          "depth": 0, **({"resource_key": r["resource_key"]} if r["resource_key"] else {})} for r in roots]
    titles = [{"id": r["id"], "title": folder_title(r["id"], rkey=r["resource_key"])} for r in roots]
    frontier = list(items)
    with ThreadPoolExecutor(8) as ex:
        while frontier:
            results = list(ex.map(lambda f: (f, list_folder(f["id"], rkey=f.get("resource_key"))), frontier))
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
    # Every folder was listed and validated (parse_listing raises otherwise), so the crawl is complete:
    # consumers (sync --prune) rely on that.
    OUT.write_text(json.dumps({"root": root, **({"roots": [r["id"] for r in roots]} if len(roots) > 1 else {}), "root_titles": titles, "complete": True, "crawled_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                               "items": items}, ensure_ascii=False, indent=1), encoding="utf-8")
    files = [i for i in items if i["kind"] == "file"]
    print(f"folders={len(items) - len(files)} files={len(files)} -> {OUT}", file=sys.stderr)


if __name__ == "__main__":
    main()
