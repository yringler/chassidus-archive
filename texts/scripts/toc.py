"""Tables of contents (ids and headings, never text) of chabad.org and chabadlibrary.org, one request at a time.

    import toc
    toc.library(3400000000)      # a node of chabadlibrary.org: {"tree": [...], "type": "children", "data": [{"id", "heading"}]}
    toc.chabadorg(6237)          # a book of chabad.org Torah Texts, with all its nodes

An answer is kept in raw/toc/ and never asked for twice. A lock keeps scripts that run side by side to one request at a
time, 5.5 seconds apart. A chabadlibrary answer that holds a page of text is refused and not kept.
"""
import fcntl
import json
import os
import subprocess
import time

TOC = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "raw", "toc"))
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
WAIT = 5.5


def _get(name, url, ok):
    path = os.path.join(TOC, name + ".json")
    os.makedirs(TOC, exist_ok=True)
    with open(os.path.join(TOC, ".lock"), "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if not os.path.exists(path):
            for wait in (30, 60, 120, None):
                r = subprocess.run(["curl", "-sS", "-f", "--compressed", "-m", "60", "-A", UA, url], capture_output=True)
                time.sleep(WAIT)            # chabadlibrary answers in brotli whatever is asked; curl reads it
                if r.returncode == 0:
                    break
                if wait is None:
                    raise RuntimeError(f"{url}: {r.stderr.decode().strip()}")
                time.sleep(wait)
            ok(json.loads(r.stdout))
            with open(path, "wb") as f:
                f.write(r.stdout)
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def library(node):
    def ok(d):
        if d["content"]["type"] != "children":
            raise ValueError(f"chabadlibrary {node} is a {d['content']['type']}, not a table of contents: do not fetch it")
    return _get(f"chabadlibrary-{node}", f"https://chabadlibrary.org/books/api/main?path={node}", ok)["content"]


def chabadorg(book):
    return _get(f"chabadorg-{book}", f"https://www.chabad.org/api/v2/chabadorg/torahtexts/book-navigation/{book}", lambda d: d)
