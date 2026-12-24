"""Cut the text of Torah Or into maamarim (../docs/follow-torah-or.md). No language model.

    python3 -I texts/scripts/fetch.py torah_or && python3 -I texts/scripts/build_maamarim.py

Sefaria's text has numbered chapters and no list of maamarim. The text itself is not committed (owner, 2026-12-24): it goes to work/torah_or.jsonl, which git ignores. data/ gets where
each maamar is (torah_or-maamarim.jsonl) and where each page of the print begins (torah_or-pages.jsonl).

chabad.org's contents (../../chabadorg/data/nodes) has the
maamarim in order, and its ids are those our own pieces are linked to (data/links/early.jsonl). `place` finds where in
the text each entry begins, in order, and says how good each match is.
"""
import glob
import html
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import books          # noqa: E402
from torah_or_parts import PARTS, READ          # noqa: E402

RAW, DATA = (os.path.normpath(os.path.join(HERE, "..", d)) for d in ("raw", "data"))
NODES = os.path.normpath(os.path.join(HERE, "..", "..", "chabadorg", "data", "nodes"))
PIECES = os.path.normpath(os.path.join(HERE, "..", "..", "chasidut", "data", "pieces"))
SURE = 0.75                            # an entry is `sure` when this much of its title is there, at the head of one of Sefaria's chapters
START = 0.75                           # what beginning a chapter of Sefaria's is worth beside the words
LEAST = 0.6                            # less than this: the entry has no place, unless
HEAD = 0.25                            # it is at the head of a chapter: then its place in the order speaks for it too
FREE, PASSED = 4, 0.05                 # words of the text that may be passed over before each word of the title, and the cost of one


def page_marks(s):
    """(text without markup, [[character, page], ...]): Sefaria marks where each column of the Vilna print begins."""
    marks, out, at = [], [], 0
    s = s.replace("\u200f", "")
    for m in re.finditer(r'<i\b[^>]*data-value="([^"]*)"[^>]*>\s*(?:</i>)?', s):
        out.append(s[at:m.start()])
        out.append(f"\x01{len(marks)}\x02")
        marks.append(m.group(1))
        at = m.end()
    s = "".join(out) + s[at:]
    s = html.unescape(re.sub(r"<[^>]+>", "", re.sub(r"<br\s*/?>", "\n", s)))
    s = "\n".join(" ".join(x.split()) for x in s.split("\n")).strip()
    text, where = "", []
    for x in re.split(r"(\x01\d+\x02)", s):
        if x.startswith("\x01"):
            where.append([len(text), marks[int(x[1:-1])]])
            continue
        text += x.lstrip() if not text or text[-1].isspace() else x
    return text.rstrip(), where


def bare(w):
    """A word's letters, without those that spelling adds at will; the end of an abbreviation marked with a final form counts as the letter."""
    return re.sub("[^א-ת]|[וי]", "", w).translate(str.maketrans("ךםןףץ", "כמנפצ"))


def opens(short, words):
    """How many of `words` the abbreviation `short` stands for ("עפ" -> "על פסוק": 2), or 0."""
    if not short:
        return 0
    for n in range(len(short), 0, -1):
        if words and words[0].startswith(short[:n]):
            if n == len(short):
                return 1
            rest = opens(short[n:], words[1:])
            if rest:
                return 1 + rest
    return 0


def close(a, b):
    """1 for the same word, 0.8 when one letter differs (the contents has misprints: "למסעיר" for "למסעיו"), else 0. Whole letters."""
    if a == b or bare(a) == bare(b) != "":
        return 1.0
    if min(len(a), len(b)) < 3 or abs(len(a) - len(b)) > 1:
        return 0.0
    i = next((i for i, (x, y) in enumerate(zip(a, b)) if x != y), min(len(a), len(b)))
    return 0.8 if a[i + 1:] == b[i + 1:] or a[i:] == b[i + 1:] or a[i + 1:] == b[i:] else 0.0


def opening(title, words):
    """The likeness of a title to a text that begins with `words`."""
    title = [w for w in title.split() if bare(w)]
    named = [w for w in title if bare(w) != "ג"]                # "גו'" in a title: words are left out here
    got = at = missed = 0
    reach = FREE
    for w in title:
        if bare(w) == "ג":
            reach, missed = 12, missed - 12
            continue
        best = (0.0, 0, 0)
        for skip in range(min(reach, max(0, len(words) - at - 1)) + 1):
            here = words[at + skip:]
            n = opens(bare(w), [bare(x) for x in here]) if re.search("[\"'״׳]", w) else 1
            like = close(re.sub("[^א-ת]", "", w), re.sub("[^א-ת]", "", here[0])) if here else 0.0
            like, n = (like, 1) if like or n < 2 else (1.0, n)
            if like - PASSED * skip > best[0]:
                best = (like - PASSED * skip, skip, n)
        if best[0]:
            got += best[0] + PASSED * best[1]
            missed += best[1]
            at += best[1] + best[2]
        reach = FREE
    return max(0.0, (got - PASSED * max(0, missed)) / len(named)) if named else 0.0


def likeness(title, text):
    """0 to 1: how many of the title's words the paragraph opens with, in order. A few words may be passed over at a small
    cost. A note in brackets at the head of either ("(שה\"ש ג)") may be read or left out, whichever is more alike."""
    def ways(s):
        return {s, re.sub(r"^\s*\([^)]*\)", "", s)} - {""}
    return min(1.0, max(opening(t, [w for w in x.split()[:40] if bare(w)]) for t in ways(title) for x in ways(text) if x.strip() and t.strip()))


def place(titles, starts):
    """The best place of each title, in order. `starts`: [(does a chapter of the source begin here, text)].
    -> [(index in starts, likeness) or None]"""
    n = len(starts)
    best = [[0.0] * (n + 1) for _ in range(len(titles) + 1)]
    how = [[None] * (n + 1) for _ in range(len(titles) + 1)]
    for i, title in enumerate(titles, 1):
        for j in range(1, n + 1):
            like = likeness(title, starts[j - 1][1])
            options = [(best[i][j - 1], "text"), (best[i - 1][j], "title")]
            if like >= (HEAD if starts[j - 1][0] else LEAST):
                options.append((best[i - 1][j - 1] + like + START * starts[j - 1][0], like))
            best[i][j], how[i][j] = max(options, key=lambda o: o[0])
    out, i, j = [None] * len(titles), len(titles), n
    while i and j:
        h = how[i][j]
        if h == "text":
            j -= 1
        elif h == "title":
            i -= 1
        else:
            out[i - 1] = (j - 1, h)
            i, j = i - 1, j - 1
    return out


def contents(aid):
    rows = [r for f in glob.glob(os.path.join(NODES, "*.jsonl")) for r in map(json.loads, open(f, encoding="utf-8")) if r["parent_aid"] == aid]
    return sorted(rows, key=lambda r: r["ord"])


def parsha(section, aid):
    with open(os.path.join(RAW, "torah_or", section + ".json"), encoding="utf-8") as f:
        v = json.load(f)["versions"][0]
    assert v["license"] == "CC-BY-NC" and v["versionTitle"] == "Kehot Publication Society", (section, v["license"])
    chapters = [v["text"]] if isinstance(v["text"][0], str) else v["text"]         # a supplement of one maamar has no chapters
    flat = [(c, p, *page_marks(s)) for c, chapter in enumerate(chapters, 1) for p, s in enumerate(chapter, 1)]
    flat = [x for x in flat if x[2]]
    nodes = contents(aid)
    first = {c: i for i, (c, *_) in reversed(list(enumerate(flat)))}
    starts = [(first[c] == i, text) for i, (c, _, text, _) in enumerate(flat)]
    found = place([n["title_he"] for n in nodes], starts)
    for i, n in enumerate(nodes):
        if (section, n["ord"]) in READ:
            at = next(k for k, x in enumerate(flat) if x[:2] == READ[section, n["ord"]])
            found[i] = (at, likeness(n["title_he"], flat[at][2]))
    links = {}
    with open(os.path.join(DATA, "links", "early.jsonl"), encoding="utf-8") as f:
        for r in map(json.loads, f):
            if r.get("chabadorg_aid"):
                links.setdefault(r["chabadorg_aid"], []).append(r["sid"])
    for path in sorted(glob.glob(os.path.join(PIECES, "*.jsonl"))):          # a piece only chasidut.net's classes have
        with open(path, encoding="utf-8") as f:
            for r in map(json.loads, f):
                if r["chabadorg_aid"]:
                    links.setdefault(r["chabadorg_aid"], []).append(r["sid"])
    taken = {x[0] for x in found if x}
    for i, (head, text) in enumerate(starts):
        if head and i not in taken:
            print(f"{section}: Sefaria's chapter {flat[i][0]} begins no entry: {text[:60]}", file=sys.stderr)
    heads, rows, pages = [], [], []
    order = [(n, *x) for n, x in zip(nodes, found) if x]
    for n in (n for n, x in zip(nodes, found) if not x):
        print(f"{section}: no place for {n['title_he']}", file=sys.stderr)
    for k, (n, at, like) in enumerate(order):
        end = order[k + 1][1] if k + 1 < len(order) else len(flat)
        key = f"{section}/{n['ord']}"
        sure = like >= SURE and (starts[at][0] or len(starts[at][1]) < 60)
        heads.append({"work": "torah_or", "section": key, "title_he": n["title_he"], "chabadorg_aid": n["aid"], "sids": sorted(links.get(n["aid"], [])),
                      "sefaria_from": f"{flat[at][0]}:{flat[at][1]}", "sefaria_to": f"{flat[end - 1][0]}:{flat[end - 1][1]}", "paras": end - at,
                      "chars": sum(len(x[2]) for x in flat[at:end]), "opens": flat[at][2][:60], "likeness": round(like, 2),
                      "method": "read" if (section, n["ord"]) in READ else "toc_order+opening_words", "conf": "sure" if sure else "likely"})
        for p, (_, _, text, marks) in enumerate(flat[at:end], 1):
            rows.append({"work": "torah_or", "section": key, "p": p, "text": text})
            pages += [{"section": key, "p": p, "at": a, "page": page} for a, page in marks]
    return heads, rows, pages


def dump(folder, name, rows):
    with open(os.path.join(folder, name), "w", encoding="utf-8", newline="\n") as f:
        f.write("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows))


def main():
    heads, every, pages = [], [], []
    for section, (_, aid) in PARTS.items():
        for out, new in zip((heads, every, pages), parsha(section, aid)):
            out += new
    os.makedirs(books.WORK, exist_ok=True)
    dump(books.WORK, "torah_or.jsonl", every)
    dump(DATA, "torah_or-maamarim.jsonl", heads)
    dump(DATA, "torah_or-pages.jsonl", pages)
    path = os.path.join(DATA, "manifest.json")
    with open(path, encoding="utf-8") as f:
        man = json.load(f)
    man["texts"]["torah_or"] = {"committed": False, "rows": len(every), "text_id": books.TorahOr().text_id, "maamarim": "torah_or-maamarim.jsonl",
                                "pages": "torah_or-pages.jsonl", "source": "Sefaria", "version": "Kehot Publication Society",
                                "license": "CC-BY-NC", "copyright": "© Kehot Publication Society"}
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(man, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(len(every), "paragraphs,", len(heads), "maamarim,", len(pages), "pages")


if __name__ == "__main__":
    main()
