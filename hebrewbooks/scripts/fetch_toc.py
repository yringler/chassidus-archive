#!/usr/bin/env python3
"""Fetch the table-of-contents (מפתח) pages and the offset anchor pages of a fixed
list of HebrewBooks volumes as single-page PDFs. Python stdlib only.

Text is read later by build.py with poppler's `pdftotext -bbox`
(Debian/Ubuntu: `apt-get install poppler-utils`).

Reads   hebrewbooks/data/volumes.json   (volumes, their toc_pages and anchors[].pdf_page)
Writes  hebrewbooks/raw/toc/<id>_<n>.pdf            (gitignored; see raw/README.md)
        hebrewbooks/raw/fetch.log                  (one line per request)

Usage:
  python3 -I hebrewbooks/scripts/fetch_toc.py              # every listed page not yet captured
  python3 -I hebrewbooks/scripts/fetch_toc.py --probe 58807 5   # one page, to find a volume's TOC
  python3 -I hebrewbooks/scripts/fetch_toc.py --dry-run

Rules (owner-approved small capture, 2026-12-11; see raw/README.md): only the
listed pages, one request at a time, at least 3 s apart, at most MAX_REQUESTS a
run, generic user agent, stop on any HTTP error.
"""
import datetime
import json
import os
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
PROJECT = os.path.dirname(HERE)
RAW = os.path.join(PROJECT, "raw", "toc")
LOG = os.path.join(PROJECT, "raw", "fetch.log")
VOLUMES = os.path.join(PROJECT, "data", "volumes.json")

URL = "https://beta.hebrewbooks.org/pagefeed/hebrewbooks_org_{id}_{n}.pdf"
USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
DELAY_S = 3.5
MAX_REQUESTS = 40

_last = [0.0]


def page_url(book_id, n):
    return URL.format(id=book_id, n=n)


def pdf_path(book_id, n):
    return os.path.join(RAW, f"{book_id}_{n}.pdf")


def fetch(book_id, n):
    url = page_url(book_id, n)
    wait = _last[0] + DELAY_S - time.time()
    if wait > 0:
        time.sleep(wait)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/pdf"})
    _last[0] = time.time()
    with urllib.request.urlopen(req, timeout=60) as r:
        body = r.read()
        status = r.status
        ctype = r.headers.get("Content-Type", "")
    os.makedirs(RAW, exist_ok=True)
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(f"{datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None).isoformat(timespec='seconds')}Z\t{status}\t{len(body)}\t{ctype}\t{url}\n")
    if not body.startswith(b"%PDF"):
        raise SystemExit(f"not a PDF ({ctype}, {len(body)} bytes): {url}; stopping")
    with open(pdf_path(book_id, n), "wb") as f:
        f.write(body)
    return len(body)


def wanted_pages():
    with open(VOLUMES, encoding="utf-8") as f:
        vols = json.load(f)["volumes"]
    for v in vols:
        for n in v["toc_pages"] + [a["pdf_page"] for a in v["anchors"]]:
            yield v["book_id"], n


def main(argv):
    if "--probe" in argv:
        i = argv.index("--probe")
        pages = [(int(argv[i + 1]), int(argv[i + 2]))]
        force = True
    else:
        pages = sorted(set(wanted_pages()))
        force = "--force" in argv
    todo = [(b, n) for b, n in pages if force or not os.path.exists(pdf_path(b, n))]
    if len(todo) > MAX_REQUESTS:
        raise SystemExit(f"{len(todo)} pages > MAX_REQUESTS {MAX_REQUESTS}; refusing")
    for b, n in todo:
        if "--dry-run" in argv:
            print("would fetch", page_url(b, n))
            continue
        size = fetch(b, n)
        print(f"{b} p{n}: {size} bytes")


if __name__ == "__main__":
    main(sys.argv[1:])
