"""Rate how hard the printed texts themselves are, from their words and not from classes on them (../docs/runbook.md, "Ratings for texts").

    rate_text.py count                                       # how many texts there are, how long, how many are rated
    rate_text.py prepare --work DIR [--books tanya] [--sample 10]   # writes DIR/tasks.json: one line for each agent to start
    rate_text.py finish  --work DIR                          # checks what they wrote; saves it to ../../texts/data/ratings/
    rate_text.py prepare --work DIR --again --sample 8       # a second reader for texts already rated
    rate_text.py compare --work DIR                          # how often the two agree; saves nothing

The texts must be in place: texts/raw/README.md, and shaarhayichud/scripts/text.py. One line a text in <book>.jsonl. `text` there is
a hash of the words that were rated, so a later version of a text shows which ratings are of older words.
"""
import argparse
import collections
import hashlib
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
sys.path[:0] = [HERE, os.path.join(ROOT, "texts", "scripts")]
import books              # noqa: E402
import job as J           # noqa: E402
import rate               # noqa: E402
import transcript as T    # noqa: E402

NAMES = {"tanya": "Tanya", "torah_or": "Torah Or", "likkutei_torah": "Likkutei Torah", "derech_mitzvosecha": "Derech Mitzvosecha",
         "derech_chaim": "Derech Chaim", "shaar_hayichud_mitteler": "Shaar HaYichud (Mitteler Rebbe)"}       # Chassidus only
PAGE = 28000              # characters without points, so that one Read holds a page of Hebrew
GROUP = 110000            # characters for one agent
POINTS = re.compile("[\u0591-\u05bd\u05bf-\u05c7]")


class Texts:
    """The texts of a book, in its order, and where their ratings are."""

    def __init__(self, data=books.DATA, work=books.WORK):
        self.data, self.work = data, work

    def of(self, book):
        """[{key, head, text, hash}]"""
        info = T.read_json(os.path.join(self.data, "manifest.json"))["texts"][book]
        titles = {}
        if book == "tanya":
            rows = [r for x in info["files"] for r in books._lines(os.path.join(self.data, x["file"]))]
        else:
            path = os.path.join(self.work, f"{book}.jsonl")
            if not os.path.exists(path):
                sys.exit(f"The text of {book} is not here: see texts/raw/README.md")
            rows = books._lines(path)
            for f in [info["maamarim"]] if isinstance(info["maamarim"], str) else info["maamarim"]:
                titles.update({r["section"]: f"{r['part_en']} | {r['title_he']}" for r in books._lines(os.path.join(self.data, f))})
        chapters = collections.OrderedDict()
        for r in rows:
            chapters.setdefault((r["work"], r["section"]), []).append(r)
        return [{"key": f"{w}:{s}", "head": f"{NAMES[book]} | " + titles.get(s, f"{w.split('/')[-1]} | {s}"),
                 "text": "\n".join(POINTS.sub("", r["text"]) for r in x), "hash": books.text_id(x)} for (w, s), x in chapters.items()]

    def path(self, book):
        return os.path.join(self.data, "ratings", f"{book}.jsonl")

    def rated(self, book):
        p = self.path(book)
        return {r["sec"]: r for r in books._lines(p)} if os.path.exists(p) else {}


def sample(rows, n):
    """n of them, always the same, in the order of the book."""
    few = {r["key"] for r in sorted(rows, key=lambda r: hashlib.sha256(r["key"].encode()).hexdigest())[:n]}
    return [r for r in rows if r["key"] in few]


def groups(rows):
    out, size = [], 0
    for r in rows:
        if not out or size + len(r["text"]) > GROUP:
            out.append([])
            size = 0
        out[-1].append(r)
        size += len(r["text"])
    return out


def pages(rows):
    """The blocks as pages of at most PAGE characters. A long text goes on into the next page."""
    text, out = "", []
    for n, r in enumerate(rows, 1):
        text += f"=== {n} | {r['head']}\n{r['text']}\n\n"
    while text:
        cut = len(text) if len(text) <= PAGE else max(text.rfind(" ", 0, PAGE), text.rfind("\n", 0, PAGE)) + 1 or PAGE
        out.append(text[:cut])
        text = text[cut:]
    return out


def prepare(a, texts):
    work = os.path.abspath(a.work)
    if os.path.exists(os.path.join(work, "tasks.json")):
        sys.exit(f"{work} holds a run already: finish it, or name another folder")
    rows = []
    for b in a.books:
        have = texts.rated(b)
        part = [{**r, "book": b} for r in texts.of(b) if (r["key"] in have) == a.again]
        rows += sample(part, a.sample) if a.sample else part
    common = T.read(os.path.join(J.INSTRUCTIONS, "common.md"))
    levels = common[common.index("### Ratings"):common.index("## items.json")]
    J.write(os.path.join(work, "rate.md"), T.read(os.path.join(J.INSTRUCTIONS, "rate_text.md")) + levels)
    tasks = []
    for i, part in enumerate(groups(rows)):
        d, names = os.path.join(work, f"g{i:03d}"), []
        for n, text in enumerate(pages(part), 1):
            names.append(f"p{n:02d}.txt")
            J.write(os.path.join(d, names[-1]), text)
        J.write(os.path.join(d, "rows.json"), json.dumps([{"book": r["book"], "sec": r["key"], "text": r["hash"]} for r in part]))
        tasks.append({"folder": d, "start": f"Read {work}/rate.md in full, then {', '.join(f'{d}/{x}' for x in names)}. Write {d}/out.txt as rate.md "
                      f"says: {len(part)} lines, numbered 1 to {len(part)}. Use only Read and Write, and open no other file. Reply only: done."})
    J.write(os.path.join(work, "tasks.json"), json.dumps(tasks, indent=1))
    print(f"{len(rows)} texts, {sum(len(r['text']) for r in rows):,} characters, {len(tasks)} agents to start: {work}/tasks.json")


def answered(work, count):
    """(row, ratings) of every group that is answered well; names the others."""
    for t in T.read_json(os.path.join(work, "tasks.json")):
        rows, p = T.read_json(os.path.join(t["folder"], "rows.json")), os.path.join(t["folder"], "out.txt")
        got = rate.answers(T.read(p), len(rows)) if os.path.exists(p) else None
        if got:
            yield from zip(rows, got)
        else:
            count["groups to start again"] += 1
            print("again:", t["start"])


def finish(a, texts):
    count, new = collections.Counter(), collections.defaultdict(dict)
    for r, x in answered(a.work, count):
        new[r["book"]][r["sec"]] = {"sec": r["sec"], **x, "from": "text", "text": r["text"], "instructions": J.version(), "model": a.model, "date": J.now()[:10]}
    for b, rows in new.items():
        have = texts.rated(b)
        count["rated"] += len(rows.keys() - have.keys())
        rows = {**rows, **have}                                    # a second reader never replaces the first
        order = [r["key"] for r in texts.of(b)]
        J.write(texts.path(b), "".join(json.dumps(rows[k], ensure_ascii=False) + "\n" for k in order if k in rows))
    print(dict(count))


def compare(a, texts):
    count, same, far, n = collections.Counter(), collections.Counter(), 0, 0
    have = {k: r for b in NAMES for k, r in texts.rated(b).items()}
    for r, x in answered(a.work, count):
        n += 1
        for f in rate.FIELDS:
            gap = abs(x[f] - have[r["sec"]][f])
            same[f] += gap == 0
            far += gap == 2
            if gap:
                print(f"{r['sec']} {f}: {have[r['sec']][f]}, then {x[f]}")
    print(f"{n} texts. The same number from both: " + ", ".join(f"{f} {same[f]}" for f in rate.FIELDS) + f". Two levels apart: {far}")


def count(a, texts):
    total = [0, 0, 0]
    for b in a.books:
        rows, have = texts.of(b), texts.rated(b)
        row = len(rows), sum(len(r["text"]) for r in rows), len(have)
        total = [x + y for x, y in zip(total, row)]
        print(f"{b}: {row[0]} texts, {row[1]:,} characters without points, {row[2]} rated")
    print(f"all: {total[0]} texts, {total[1]:,} characters, {total[2]} rated")


def main(argv=None, texts=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("command", choices=("count", "prepare", "finish", "compare"))
    ap.add_argument("--work")
    ap.add_argument("--books", nargs="+", choices=NAMES, default=list(NAMES))
    ap.add_argument("--sample", type=int, default=0, help="only this many from each book")
    ap.add_argument("--again", action="store_true", help="take texts already rated, for a second reader")
    ap.add_argument("--model", default="opus")
    a = ap.parse_args(argv)
    if a.command != "count" and not a.work:
        ap.error("--work is needed")
    {"count": count, "prepare": prepare, "finish": finish, "compare": compare}[a.command](a, texts or Texts())
    return 0


if __name__ == "__main__":
    sys.exit(main())
