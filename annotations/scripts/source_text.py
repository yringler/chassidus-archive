"""Find which chapters of Tanya a class reads, from the words said, and give their text (../../texts/data/).

A reading agent gets the chapter beside the transcript, so that a misheard word can be read against the printed one. The
chapter is found by code from the transcript alone, never from the archive's title: what the agent writes about the
text stays a second opinion on the catalog.

The rule: pairs of neighbouring Hebrew words, spelled without vav and yud (the transcript spells fully, Tanya does not
always). A pair counts by how few chapters have it, and once in ten minutes, however often it is said. A chapter's score
is that of its best ten minutes. A class on another sefer that uses the same ideas scores a little in many chapters, all
over the book, so the best chapter is compared with the best one that is not its neighbour. It is given from LEAST, if

- at least two runs of three words are in both the class and the chapter, and
- it is AHEAD times that other chapter; or NEAR times, with RUNS such runs; or it scores CLEAR.

A neighbour is given beside it from ALSO, if it has three tenths of the best one's score.
"""
import collections
import functools
import json
import math
import os
import re

import transcript as T

TEXTS = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "texts", "data"))
CLEAR, LEAST, AHEAD, NEAR, RUNS, ALSO, MOST = 40.0, 10.5, 1.5, 1.1, 6, 10.0, 4
STRETCH, REACH = 120, 5            # seconds; stretches in "ten minutes"


def key(w):
    return re.sub("[וי]", "", w) or w


def pairs(words):
    words = [key(w) for w in words if T.HEB.search(w)]
    return [(a, b) for a, b in zip(words, words[1:]) if len(a) + len(b) >= 5]


@functools.lru_cache(maxsize=1)
def tanya():
    """{(work, section): [paragraph, ...]} in the order of the book, and {pair: weight} with the chapters of each."""
    text, where = collections.OrderedDict(), collections.defaultdict(set)
    with open(os.path.join(TEXTS, "manifest.json"), encoding="utf-8") as f:
        files = json.load(f)["texts"]["tanya"]["files"]
    for x in files:
        with open(os.path.join(TEXTS, x["file"]), encoding="utf-8") as f:
            for line in f:
                r = json.loads(line)
                text.setdefault((r["work"], r["section"]), []).append(r["text"])
    for k, paras in text.items():
        for q in pairs(T.norm(" ".join(paras))):
            where[q].add(k)
    return text, where


def scores(segments):
    """[(score, chapter)], best first. The score is of the chapter's best ten minutes."""
    text, where = tanya()
    said = collections.defaultdict(lambda: collections.defaultdict(set))      # chapter -> stretch -> pairs
    for s in segments:
        for q in pairs(T.norm(s[2])):
            for k in where.get(q, ()):
                said[k][int(s[0] // STRETCH)].add(q)
    worth = {q: math.log(len(text) / len(ks)) ** 2 / 10 for q, ks in where.items()}
    out = []
    for k, c in said.items():
        out.append((round(max(sum(worth[q] for q in set().union(*(c.get(m, ()) for m in range(n, n + REACH))))
                              for n in list(c)), 1), k))
    return sorted(out, reverse=True)


def runs(words, n=3):
    words = [key(w) for w in words if T.HEB.search(w)]
    return {r for r in zip(*(words[i:] for i in range(n))) if sum(map(len, r)) >= 2.5 * n}


def neighbours(a, b):
    return a[0] == b[0] and a[1].isdigit() and b[1].isdigit() and abs(int(a[1]) - int(b[1])) <= 1


def chapters(segments):
    """The chapters to give, in the order of the book; [] when the class reads no chapter clearly."""
    s = scores(segments)
    if not s or s[0][0] < LEAST:
        return []
    top, best = s[0]
    other = max([x for x, k in s[1:] if not neighbours(best, k)] or [0])
    shared = len(runs(T.norm(" ".join(x[2] for x in segments))) & runs(T.norm(" ".join(tanya()[0][best]))))
    if shared < 2 or not (top >= CLEAR or top >= AHEAD * other or (top >= NEAR * other and shared >= RUNS)):
        return []
    keep = {best} | {k for x, k in s[1:MOST] if neighbours(best, k) and x >= max(ALSO, 0.3 * top)}
    return [k for k in tanya()[0] if k in keep]


def page(keys):
    """The text of these chapters without points: shorter, and spelled as the transcript is."""
    out = []
    for k in keys:
        out.append(f"## {k[0]}:{k[1]}")
        out += [re.sub(r"[\u0591-\u05bd\u05bf-\u05c7]", "", p).replace("\u05be", " ").replace("־", " ") for p in tanya()[0][k]]
    return "\n".join(out) + "\n"
