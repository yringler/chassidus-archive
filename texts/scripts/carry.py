"""Move places from one version of a text to the next, and say how sure each move is. No language model, no audio.

A reading is `[from second, to second, first character, last character]` of a line of the old text (../data/README.md). The
line is found again by its id, and the reading in it by its letters. Points, spaces and punctuation count for nothing.
`score` is the share of letters that the reading has in common in the two texts (0 to 1, 1 = every letter): what is lost
and what has come in between both lower it. A reading that scores too low in its own line is looked for in the other lines
that are new or changed: a line may have been cut in two, joined to another, or moved.
"""
import re
from difflib import SequenceMatcher

LEAST = 0.9          # a reading that scores less is held back (../docs/package.md, "The threshold")
CLEAR = 0.02         # two places that score within this of each other: neither is taken


class Line:
    """A paragraph with its letters and the character each stands at."""
    def __init__(self, para):
        self.id, self.sec, self.p, self.text = para["id"], f"{para['work']}:{para['section']}", para["p"], para["text"]
        found = [(m.start(), m.group()) for m in re.finditer("[א-תﬠ]", self.text)]
        self.at = [i for i, _ in found]
        self.letters = "".join("ע" if c == "ﬠ" else c for _, c in found)
        self.words = [m.span() for m in re.finditer(r"[^\s\u05be־]+", self.text)]          # as follow_build.spans

    def range(self, c0, c1):
        """The letters in characters c0..c1, as a range of `letters`."""
        inside = [n for n, i in enumerate(self.at) if c0 <= i < c1]
        return (inside[0], inside[-1] + 1) if inside else (0, 0)

    def chars(self, n0, n1):
        """The characters of the whole words that letters n0..n1 are in."""
        a, b = self.at[n0], self.at[n1 - 1]
        return next(w[0] for w in self.words if a < w[1]), next(w[1] for w in self.words if b < w[1])


def blocks(a, b):
    """[(start in a, start in b, length)] of what two strings of letters have in common, in order."""
    n = 0
    while n < min(len(a), len(b)) and a[n] == b[n]:
        n += 1
    m = 0
    while m < min(len(a), len(b)) - n and a[-1 - m] == b[-1 - m]:
        m += 1
    out = [(0, 0, n)] if n else []
    out += [(n + i, n + j, k) for i, j, k in SequenceMatcher(None, a[n:len(a) - m], b[n:len(b) - m], False).get_matching_blocks() if k]
    return out + ([(len(a) - m, len(b) - m, m)] if m else [])


def find(n0, n1, common):
    """Where letters n0..n1 are in the other string, by what the two have in common -> (score, from, to) or None."""
    parts = [(max(i, n0), j + max(i, n0) - i, min(i + k, n1) - max(i, n0)) for i, j, k in common if i < n1 and i + k > n0]
    best = None
    for x in range(len(parts)):          # a stray letter in common, far from the rest, must not stretch the place
        same = 0
        for y in range(x, len(parts)):
            same += parts[y][2]
            lo, hi = parts[x][1], parts[y][1] + parts[y][2]
            score = 2 * same / ((n1 - n0) + (hi - lo))
            if best is None or score > best[0]:
                best = (score, lo, hi)
    return best


class Carry:
    def __init__(self, old, new):
        """`old`, `new`: paragraphs (books.paragraphs), with ids."""
        self.old, self.new = {p["id"]: Line(p) for p in old}, {p["id"]: Line(p) for p in new}
        self.changed = [x for i, x in self.new.items() if i not in self.old or self.old[i].letters != x.letters]
        self.common = {}

    def between(self, a, b):
        if (a.id, b.id) not in self.common:
            self.common[a.id, b.id] = blocks(a.letters, b.letters)
        return self.common[a.id, b.id]

    def reading(self, line_id, c0, c1, least=LEAST):
        """-> (score, new line, c0, c1). A score under `least` is the best guess, not a place."""
        a = self.old[line_id]
        b = self.new.get(line_id)
        if b and b.text == a.text:
            return 1.0, b, c0, c1
        n0, n1 = a.range(c0, c1)
        if n0 == n1:
            return 0.0, None, 0, 0

        def at(line, hit):
            return (hit[0], line, *line.chars(hit[1], hit[2]))
        if b:
            hit = find(n0, n1, self.between(a, b))
            if hit and hit[0] >= least:
                return at(b, hit)
        else:
            hit = None
        found = [(hit, b)] if hit else []
        said = a.letters[n0:n1]
        for x in self.changed:          # a line that did not change had these words before too: they did not come from here
            if x is not b:
                i = x.letters.find(said)
                y = (1.0, i, i + len(said)) if i >= 0 else find(0, len(said), blocks(said, x.letters))
                if y:
                    found.append((y, x))
        found.sort(key=lambda f: -f[0][0])
        if not found:
            return 0.0, None, 0, 0
        if len(found) > 1 and found[0][0][0] - found[1][0][0] < CLEAR:
            return (0.0, *at(found[0][1], found[0][0])[1:])
        return at(found[0][1], found[0][0])

    def visits(self, rows, ids, least=LEAST):
        """Move the rows of visits-*.jsonl. `ids`: {(sec, p) in the old text: line id}. -> (rows in the new text, readings held back)"""
        out, held = [], []
        for v in rows:
            line, groups = ids[v["sec"], v["p"]], []
            for s, e, c0, c1 in v["reads"]:
                score, x, a, b = self.reading(line, c0, c1, least)
                if score < least:
                    held.append({"qid": v["qid"], "s": s, "e": e, "id": line, "sure": v["sure"], "score": round(score, 2)})
                    continue
                if not groups or groups[-1][0] is not x:
                    groups.append((x, [], []))
                groups[-1][1].append([s, e, a, b])
                groups[-1][2].append(score)
            for x, reads, scores in groups:
                r = {**v, "s": reads[0][0], "e": reads[-1][1], "sec": x.sec, "p": x.p, "reads": reads}
                kept = round(min(scores) * v.get("kept", 1), 2)
                if kept < 1:
                    r["kept"] = kept
                out.append(r)
        return out, held
