#!/usr/bin/env python3
"""Get each Drive file's byte size and served Content-Type without downloading it.

Requests byte 0 only (Range: bytes=0-0) from drive.usercontent.google.com, passing the
large-file confirmation (confirm=t) so big files return bytes, not the virus-scan page.
Reads <project>/raw/drive_tree.json, writes <project>/raw/drive_sizes.json
{id: {size, content_type, status}}. Usage: probe_sizes.py --project NAME
"""
import argparse, json, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

import project

URL = "https://drive.usercontent.google.com/download?id={}&export=download&confirm=t"


def probe(fid: str) -> dict:
    for i in range(5):
        try:
            req = urllib.request.Request(URL.format(fid), headers={"Range": "bytes=0-0"})
            with urllib.request.urlopen(req, timeout=60) as r:
                cr = r.headers.get("Content-Range", "")
                m = re.search(r"/(\d+)$", cr)
                size = int(m.group(1)) if m else int(r.headers.get("Content-Length", -1))
                return {"size": size, "content_type": r.headers.get("Content-Type"), "status": r.status}
        except Exception as e:  # noqa: BLE001
            err = str(e)
            time.sleep(2 ** i)
    return {"size": None, "content_type": None, "status": f"error: {err}"}


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(description="Probe Drive file sizes into <project>/raw/drive_sizes.json")
    project.add_project_arg(ap)
    ROOT = project.project_dir(ap.parse_args(argv).project)
    items = json.loads((ROOT / "raw/drive_tree.json").read_text(encoding="utf-8"))["items"]
    ids = [i["id"] for i in items if i["kind"] == "file"]
    with ThreadPoolExecutor(12) as ex:
        res = dict(zip(ids, ex.map(probe, ids)))
    (ROOT / "raw/drive_sizes.json").write_text(json.dumps(res, indent=1), encoding="utf-8")
    bad = [k for k, v in res.items() if not v["size"] or v["size"] < 0]
    print(f"probed={len(res)} total_bytes={sum(v['size'] or 0 for v in res.values())} bad={len(bad)}", file=sys.stderr)


if __name__ == "__main__":
    main()
