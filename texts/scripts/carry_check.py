"""How far carry.py can be trusted: change the text in ways whose right answer is known, and compare (../docs/package.md).

    python3 texts/scripts/carry_check.py [--lines 100] [--seed 1]

Every edit below is made to lines that classes read from, with the new place of each letter written down. A move is right
when it marks the letters that are left of the reading: at least 80% of the marked and of the right ones in common.
"""
import argparse
import collections
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import books          # noqa: E402
import build          # noqa: E402
import carry          # noqa: E402
import follow_build as F          # noqa: E402

LEVELS = (0, 0.7, 0.8, 0.85, 0.9, 0.95, 1)


def words(text):
    """[(word with the space after it, where it began)]"""
    out, at = [], 0
    for w in text.split(" "):
        out.append([(ch, at + i) for i, ch in enumerate(w + " ")])
        at += len(w) + 1
    return out


def fresh(rng, pool, n):
    """n words from elsewhere in the book: letters with no old place."""
    p = rng.choice(pool).split(" ")
    a = rng.randrange(max(1, len(p) - n))
    return [[(ch, None) for ch in w + " "] for w in p[a:a + n]]


def spelling(rng, ws, pool):
    """Letters ו and י come and go in a tenth of the words."""
    for w in ws:
        if rng.random() < .1 and len(w) > 3:
            if any(c in "וי" for c, _ in w[1:-2]):
                del w[next(i for i, (c, _) in enumerate(w) if i and c in "וי")]
            else:
                w.insert(2, (rng.choice("וי"), None))
    return [ws]


def few(rng, ws, pool):
    """One word in twenty replaced, left out, or added after."""
    out = []
    for w in ws:
        r = rng.random()
        if r > .05:
            out.append(w)
        if r <= .033:
            out += fresh(rng, pool, 1)
    return [out]


def many(rng, ws, pool):
    """One word in four replaced, left out, or added after."""
    out = []
    for w in ws:
        r = rng.random()
        if r > .25:
            out.append(w)
        if r <= .16:
            out += fresh(rng, pool, 1)
    return [out]


def clause(rng, ws, pool):
    """A clause of 5 to 15 words comes in, and one goes out."""
    a, b = rng.randrange(len(ws)), rng.randrange(len(ws))
    del ws[a:a + rng.randint(3, 10)]
    b = min(b, len(ws))
    return [ws[:b] + fresh(rng, pool, rng.randint(5, 15)) + ws[b:]]


def cut(rng, ws, pool):
    """The line becomes two lines."""
    a = rng.randrange(1, max(2, len(ws)))
    return [ws[:a], ws[a:]]


def rewritten(rng, ws, pool):
    """Other words altogether: every reading here is one to hold back."""
    return [fresh(rng, pool, len(ws)) + fresh(rng, pool, 5)]


def moved(rng, ws, pool):
    """The line stands elsewhere, under a new id, with one word in twenty changed."""
    return few(rng, ws, pool)


KINDS = (spelling, few, many, clause, cut, moved, rewritten)


def run(book, folder, kind, lines, seed):
    rng = random.Random(seed)
    _, visits, _ = F.read(folder)
    ids = {(f"{p['work']}:{p['section']}", p["p"]): p["id"] for p in book.paras}
    reads = collections.defaultdict(list)
    for v in visits:
        if v["sure"]:
            reads[ids[v["sec"], v["p"]]] += [r[2:] for r in v["reads"]]
    chosen = set(rng.sample(sorted(i for i in reads if len(book.by_id[i].split()) > 8), lines))
    pool = [p["text"] for p in book.paras if p["text"].count(" ") > 30 and p["id"] not in chosen]          # from a chosen line, the words might be a right answer
    new, where, late = [], {}, []
    for p in book.paras:
        if p["id"] not in chosen:
            new.append(p)
            continue
        pieces = [x for x in kind(rng, words(p["text"]), pool) if x]
        keeps = max(range(len(pieces)), key=lambda n: len(pieces[n])) if pieces else 0          # the package keeps the id for the larger piece
        for n, x in enumerate(pieces):
            chars = [c for w in x for c in w][:-1]
            row = {**p, "id": p["id"] if n == keeps and kind is not moved else f"{p['id']}+{n}", "p": p["p"] + n / 10, "text": "".join(c for c, _ in chars)}
            (late if kind is moved else new).append(row)
            for i, (_, was) in enumerate(chars):
                if was is not None:
                    where[p["id"], was] = (row["id"], i)
    c = carry.Carry(book.paras, new + late)
    got = []
    for line in sorted(chosen):
        text = book.by_id[line]
        for c0, c1 in rng.sample(reads[line], min(5, len(reads[line]))):
            right = {where[line, i] for i in range(c0, c1) if "א" <= text[i] <= "ת" and (line, i) in where}
            score, x, a, b = c.reading(line, c0, c1)
            marked = {(x.id, i) for i in range(a, b) if "א" <= x.text[i] <= "ת"} if x else set()
            both = len(right & marked)
            got.append((score, bool(both and both >= .8 * len(marked) and both >= .8 * len(right))))
    return got


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--lines", type=int, default=100, help="lines changed for each book and kind of edit")
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--kinds", default=",".join(k.__name__ for k in KINDS))
    a = ap.parse_args()
    total = []
    print("kind of edit | readings |", " | ".join(f"wrong / kept at {x}" for x in LEVELS))
    kinds = [k for k in KINDS if k.__name__ in a.kinds.split(",")]
    for kind in kinds:
        got = []
        for b in books.BOOKS.values():
            book = b()
            book.by_id = {p["id"]: p["text"] for p in book.paras}
            got += run(book, os.path.join(build.DATA, book.folder), kind, a.lines, a.seed)
        total += got
        for name, g in [(kind.__name__, got)] + ([("all", total)] if kind is kinds[-1] else []):
            print(name, "|", len(g), "|", " | ".join(f"{sum(s >= x and not ok for s, ok in g)} / {sum(s >= x for s, _ in g)}" for x in LEVELS))
