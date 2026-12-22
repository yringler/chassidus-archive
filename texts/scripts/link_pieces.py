"""Build data/links/pieces-*.jsonl: the maamarim and sichos that unified/data/pieces already links (`ext_refs`, joined by
unified/scripts/ext_sources.py; its rules are in unified/docs/external-sources.md), in the form of the other link files.

    python3 -I texts/scripts/link_pieces.py

Run it last: an id that another link file has is left out here, so each id has one row in the folder.
"""
import glob
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
PIECES = os.path.normpath(os.path.join(HERE, "..", "..", "unified", "data", "pieces"))
OUT = os.path.normpath(os.path.join(HERE, "..", "data", "links"))
BOOKS = {"melukat": 3139962, "toras_menachem": 2988329, "torah_or": 5899302, "likkutei_torah": 5899303,
         "likkutei_sichos": 6484400, "derech_mitzvosecha": 5878334}
WRONG = {"piece:torah_or:0:להבין_ביאור_הדברים"}        # ext_refs leads to Ki Sisa; its one recording is on Toldos
LIMIT = 240_000


def main():
    rows, done = [], set(WRONG)
    for p in glob.glob(os.path.join(OUT, "*.jsonl")):
        if not os.path.basename(p).startswith("pieces-"):
            with open(p, encoding="utf-8") as f:
                done.update(json.loads(line)["sid"] for line in f)
    for p in glob.glob(os.path.join(PIECES, "*.jsonl")):
        with open(p, encoding="utf-8") as f:
            for r in map(json.loads, f):
                refs = {}
                for x in r["ext_refs"] or ():
                    refs.setdefault(x["src"], x)            # the first of a site is the one ext_sources.py prefers
                co, cl = refs.get("chabadorg"), refs.get("chabadlibrary")
                if (co or cl) and r["sid"] not in done:
                    rows.append({"sid": r["sid"], "text_url": (co or cl)["url"], "text_src": (co or cl)["src"],
                                 "chabadorg_aid": int(co["ext_id"]) if co else None,
                                 "chabadorg_book": BOOKS.get(co["list"]) if co else None,
                                 "chabadlibrary_id": int(cl["ext_id"]) if cl else None,
                                 "chabadlibrary_url": cl["url"] if cl else None,
                                 "method": (co or cl)["method"], "conf": "sure", "note": None})
    lines = [json.dumps(r, ensure_ascii=False) + "\n" for r in sorted(rows, key=lambda r: r["sid"])]
    for p in glob.glob(os.path.join(OUT, "pieces-*.jsonl")):
        os.remove(p)
    n = 0
    while lines:
        n, size, take = n + 1, 0, 0
        while take < len(lines) and size + len(lines[take].encode()) <= LIMIT:
            size += len(lines[take].encode())
            take += 1
        with open(os.path.join(OUT, f"pieces-{n:02d}.jsonl"), "w", encoding="utf-8", newline="\n") as f:
            f.write("".join(lines[:take]))
        lines = lines[take:]
    print(len(rows), "pieces")


if __name__ == "__main__":
    main()
