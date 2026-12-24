#!/usr/bin/env python3
"""Get each Drive file's byte size and served Content-Type without downloading it.

Requests byte 0 only (Range: bytes=0-0) from drive.usercontent.google.com, passing the
large-file confirmation (confirm=t) so big files return bytes, not the virus-scan page.
Reads <project>/raw/drive_tree.json, writes <project>/raw/drive_sizes.json
{id: {size, content_type, last_modified, status, ok}}. Usage: probe_sizes.py --project NAME
"""
import argparse, json, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

import project

URL = "https://drive.usercontent.google.com/download?id={}&export=download&confirm=t"


def rk_header(fid: str, rkey: str | None) -> dict:
    """The header Drive wants for an item of an old link that carries a resource key."""
    return {"X-Goog-Drive-Resource-Keys": f"{fid}/{rkey}"} if rkey else {}


def probe(fid: str, rkey: str | None = None) -> dict:
    """{size, content_type, last_modified, status, ok}. ok=False means "unknown", never "not audio":
    the request failed, or Drive answered with an HTML page (quota/virus-scan/sign-in) instead of the file."""
    err = ""
    for i in range(5):
        try:
            req = urllib.request.Request(URL.format(fid), headers={"Range": "bytes=0-0", **rk_header(fid, rkey)})
            with urllib.request.urlopen(req, timeout=60) as r:
                ctype = r.headers.get("Content-Type") or ""
                cr = r.headers.get("Content-Range", "")
                m = re.search(r"/(\d+)$", cr)
                if ctype.startswith("text/html") or not m:
                    # the file itself is never served as a full-body HTML page with a Range request;
                    # this is Drive's interstitial, and its length is not the file's size
                    raise ValueError(f"no Content-Range for the file (got {ctype or 'no type'}, status {r.status})")
                return {"size": int(m.group(1)), "content_type": ctype, "last_modified": r.headers.get("Last-Modified"),
                        "status": r.status, "ok": True}
        except Exception as e:  # noqa: BLE001
            err = str(e)
            time.sleep(2 ** i)
    return {"size": None, "content_type": None, "last_modified": None, "status": f"error: {err}", "ok": False}


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(description="Probe Drive file sizes into <project>/raw/drive_sizes.json")
    project.add_project_arg(ap)
    ROOT = project.project_dir(ap.parse_args(argv).project)
    if project.load_config(ROOT).get("drive_local"):
        return                          # local_drive.crawl wrote the sizes with the tree
    items = json.loads((ROOT / "raw/drive_tree.json").read_text(encoding="utf-8"))["items"]
    ids = [i["id"] for i in items if i["kind"] == "file"]
    keys = {i["id"]: i.get("resource_key") for i in items}
    with ThreadPoolExecutor(12) as ex:
        res = dict(zip(ids, ex.map(lambda i: probe(i, keys[i]) if keys[i] else probe(i), ids)))
    (ROOT / "raw/drive_sizes.json").write_text(json.dumps(res, indent=1), encoding="utf-8")
    bad = [k for k, v in res.items() if not v["ok"]]
    print(f"probed={len(res)} total_bytes={sum(v['size'] or 0 for v in res.values())} failed={len(bad)}", file=sys.stderr)
    for k in bad:
        print(f"WARNING: size probe failed for {k}: {res[k]['status']}", file=sys.stderr)


if __name__ == "__main__":
    main()
