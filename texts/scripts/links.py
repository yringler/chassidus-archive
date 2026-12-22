"""Build data/links.jsonl: where each chapter of Tanya is on chabad.org, chabadlibrary.org and Sefaria. Ids, no text.

    python3 -I texts/scripts/links.py

A chapter is joined by its place in the table of contents, and only if the heading there names the same number.
"""
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
RAW, DATA = (os.path.normpath(os.path.join(HERE, "..", d)) for d in ("raw", "data"))
NODES = os.path.normpath(os.path.join(HERE, "..", "..", "chabadorg", "data", "nodes"))
HASHALEM = 3819651                  # chabad.org's plain text of part I; its "Lessons in Tanya" (6237) has all five parts
INTRO = "חינוך_קטן"
# part: chapters, its id in Lessons in Tanya, its id on chabadlibrary, its name on Sefaria
PARTS = {
    "tanya/likkutei_amarim": (53, 6239, 3401310001, "Tanya, Part I; Likkutei Amarim"),
    "tanya/shaar_hayichud": (12, 6240, 3401310002, "Tanya, Part II; Shaar HaYichud VehaEmunah"),
    "tanya/igeres_hateshuva": (12, 7877, 3401310003, "Tanya, Part III; Iggeret HaTeshuvah"),
    "tanya/igeres_hakodesh": (32, 7878, 3401310004, "Tanya, Part IV; Iggeret HaKodesh"),
    "tanya/kuntres_acharon": (9, 7879, 3401310005, "Tanya, Part V; Kuntres Acharon"),
}
VALUE = {c: v for v, cs in ((1, "אבגדהוזחט"), (10, "יכלמנסעפצ")) for v, c in zip(range(v, v * 10, v), cs)}


def number(heading):
    """The number a heading ends with: 'פרק לו' -> 36. None when it names none."""
    m = re.fullmatch(r"(?:(?:פרק|אגרת)\s+)?([א-צ]{1,2})", " ".join(re.sub("<[^>]+>", "", heading).split()))
    return sum(VALUE[c] for c in m.group(1)) if m else None


def numbered(rows):
    """[(id, heading)] -> {number: id}"""
    out = {}
    for i, h in rows:
        n = number(h)
        if n:
            assert n not in out, (n, h)
            out[n] = i
    return out


def find(node, aid):
    if node.get("article-id") == aid:
        return node
    for v in node.values():
        for x in v if isinstance(v, list) else ():
            got = find(x, aid) if isinstance(x, dict) else None
            if got:
                return got


def kids(node):
    return next(v for v in node.values() if isinstance(v, list) and v and isinstance(v[0], dict))


def load(name):
    with open(os.path.join(RAW, "toc", name), encoding="utf-8") as f:
        return json.load(f)


def hashalem():
    rows = []
    for n in sorted(os.listdir(NODES)):
        if n.endswith(".jsonl"):
            with open(os.path.join(NODES, n), encoding="utf-8") as f:
                rows += [r for r in map(json.loads, f) if r["book_aid"] == HASHALEM and r["is_leaf"]]
    return numbered((r["aid"], r["title_he"]) for r in rows)


def main():
    book = load("chabadorg-6237.json")
    book = book[0] if isinstance(book, list) else book
    plain, out = hashalem(), []
    for work, (count, aid, cl, sef) in PARTS.items():
        co_rows = [(k["article-id"], k["hebrew-title"]) for k in kids(find(book, aid))]
        cl_rows = [(k["id"], k["heading"]) for k in load(f"chabadlibrary-{cl}.json")["content"]["data"]]
        lessons, library = numbered(co_rows), numbered(cl_rows)
        assert sorted(library) == list(range(1, count + 1)) == sorted(lessons), (work, len(lessons), len(library))
        todo = [(str(n), lessons[n], library[n], f"{sef}.{n}") for n in range(1, count + 1)]
        if work == "tanya/shaar_hayichud":
            intro = [i for i, h in co_rows if h == "הקדמה"] + [i for i, h in cl_rows if h == "חנוך לנער"]
            todo.insert(0, (INTRO, *intro, sef + ", The Education of the Child"))
        for section, les, lib, ref in todo:
            aid = plain[int(section)] if work == "tanya/likkutei_amarim" else les
            out.append({"sid": f"sec:{work}:{section}", "work": work, "section": section,
                        "text_url": f"https://www.chabad.org/{aid}", "text_src": "chabadorg",
                        "chabadorg_aid": aid, "chabadorg_book": HASHALEM if aid != les else 6237, "chabadorg_lessons_aid": les,
                        "chabadlibrary_id": lib, "chabadlibrary_url": f"https://chabadlibrary.org/books/{lib}",
                        "sefaria_ref": ref, "method": "toc_number"})
    with open(os.path.join(DATA, "links.jsonl"), "w", encoding="utf-8", newline="\n") as f:
        f.write("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in out))
    print(len(out), "chapters")


if __name__ == "__main__":
    main()
