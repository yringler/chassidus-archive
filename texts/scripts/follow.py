"""Where in the printed text a class is, second by second, from the transcript's own word times.

No model is used. Both the text and the transcript are turned into strings of consonants, so that a word heard as two
words, or spelled as it sounds, can still match ("מחשפטא שבי מעך" is "מחשבתו שבמוחו"). Then:

1. `hits`: every stretch where the class says a run of the text (local alignment, with gaps: a teacher reads three
   words, translates them, and reads the next three).
2. `chain`: the best set of hits that do not overlap in time. Going on from where the class was is cheap, going back a
   little is cheap, jumping elsewhere is dear, so a verse quoted in passing does not move the place.
3. `rows`: paragraphs with times.

The scores are log-likelihood ratios (nats). A letter of a word that everybody says all day is worth less than a letter
of a rare one (`Background`). How the costs were chosen and what comes out: ../docs/follow.md.
"""
import collections
import math
import re
import unicodedata

import numpy as np

try:
    from numba import njit as fast      # pip install numba: a class takes a second instead of an hour; the answer is the same
except ImportError:
    def fast(f):
        return f

HEB = re.compile(r"[\u05d0-\u05ea]")
FINAL = str.maketrans("ךםןףץ", "כמנפצ")
DROP = {"he": "וי", "yi": "אהועי"}       # letters that the spelling adds or leaves out at will
LETTERS = "אבגדהוזחטיכלמנסעפצקרשת"
STEP, GAP_TEXT, OPEN, EXTEND = -0.25, 2.4, 3.0, 0.12     # nats: a letter follows; one is left out; a pause; each letter in it
WORST = -2.5
SKIP, PAUSED, LONGER = np.float32(GAP_TEXT), np.float32(OPEN), np.float32(EXTEND)
TWO, ZERO, NONE = np.float32(2 * GAP_TEXT), np.float32(0), np.float32(-1e6)
ENOUGH = np.float32(16)          # an alignment that has lost this much since its best has ended: a pause of about 30 words


def letters(word, lang):
    """The consonants that count: no points, no final forms, none of the letters in DROP."""
    word = "".join(c for c in unicodedata.normalize("NFKD", word) if HEB.match(c)).translate(FINAL)
    short = "".join(c for c in word if c not in DROP[lang])
    return short


class Background:
    """What a letter and a word prove. `heard[printed][said]` counts, from classes placed beyond doubt, how each printed
    letter came out in the transcripts; `often` is how often each letter is said at all; `counts` how often each word is.
    A pair of letters is worth log(chance when it is being read / chance otherwise), and a word's letters together are
    worth no more than the word itself, so "של" proves nothing. Made by follow_build.py learn."""

    def __init__(self, heard, often, counts, total):
        self.counts, self.total = counts, total
        often = np.array(often, float) + 1e-4
        often /= often.sum()
        heard = np.array(heard, float).T                               # [said, printed]
        p = (heard + 20 * often[:, None]) / (heard.sum(0) + 20)
        self.score = np.maximum(np.log(p / often[:, None]) + STEP, WORST).astype(np.float32)

    def worth(self, short):
        """Of 1: what each letter of this word is worth."""
        rare = -math.log((self.counts.get(short, 0) + 1) / self.total)
        return min(1.0, rare / max(0.1, sum(self.score[LETTERS.index(c), LETTERS.index(c)] for c in short)))


class Text:
    """Some chapters as one string of letters; `owner[k]` is the number of the word that letter k belongs to."""

    def __init__(self, paragraphs, lang, background):
        self.score = background.score
        self.words, codes, owner, worth = [], [], [], []       # words: (paragraph index, word number in it)
        self.paragraphs = paragraphs
        for i, p in enumerate(paragraphs):
            for n, w in enumerate(p["text"].replace("\u05be", " ").replace("־", " ").split()):
                s = letters(w, lang)
                for c in s:
                    codes.append(LETTERS.index(c))
                    owner.append(len(self.words))
                    worth.append(background.worth(s))
                self.words.append((i, n))
        self.codes = np.array(codes, np.int16)
        self.owner = np.array(owner, np.int32)
        self.worth = np.array(worth, np.float32)


def spoken(segments, lang):
    """The transcript as letters, and the second at which each is said."""
    codes, times = [], []
    for s in segments:
        words = s[2].split()
        wt = s[7] if len(s) > 7 and s[7] and len(s[7]) == 3 * len(words) else None
        for i, w in enumerate(words):
            if wt:
                a = s[0] + wt[3 * i] / 100
                b = a + wt[3 * i + 1] / 100
            else:
                a = s[0] + (s[1] - s[0]) * i / len(words)
                b = s[0] + (s[1] - s[0]) * (i + 1) / len(words)
            x = letters(w, lang)
            for n, c in enumerate(x):
                codes.append(LETTERS.index(c))
                times.append(a + (b - a) * n / len(x))
    return np.array(codes, np.int16), np.array(times, np.float32)


@fast
def _align(codes, table, least):
    """The best end of each alignment worth `least` or more: rows of (score, i, j, where it began: i * m + j).
    D[j + 3] is the best alignment that ends with letter j of the text, I[j + 3] the best that pauses after it. Going down
    in j, the cells to the left are still those of the letter said before."""
    m = table.shape[1]
    D, I = np.full(m + 3, NONE), np.full(m + 3, NONE)
    dj, di = np.zeros(m + 3, np.int64), np.zeros(m + 3, np.int64)
    dt, it = np.zeros(m + 3, np.float32), np.zeros(m + 3, np.float32)      # the most that alignment was ever worth
    out, n = np.zeros((1024, 4)), 0
    at = {}                                        # where it began -> its row in `out`
    for i in range(len(codes)):
        row = table[codes[i]]
        for j in range(m - 1, -1, -1):
            k = j + 3
            best, start, top = ZERO, i * m + j, ZERO
            if D[k - 1] > best:
                best, start, top = D[k - 1], dj[k - 1], dt[k - 1]
            if I[k - 1] > best:
                best, start, top = I[k - 1], di[k - 1], it[k - 1]
            if D[k - 2] - SKIP > best:
                best, start, top = D[k - 2] - SKIP, dj[k - 2], dt[k - 2]
            if D[k - 3] - TWO > best:
                best, start, top = D[k - 3] - TWO, dj[k - 3], dt[k - 3]
            I[k] -= LONGER
            if D[k] - PAUSED > I[k]:
                I[k], di[k], it[k] = D[k] - PAUSED, dj[k], dt[k]
            if I[k] < it[k] - ENOUGH:
                I[k] = NONE
            best += row[j]
            if best <= ZERO or best < top - ENOUGH:
                D[k] = NONE
                continue
            D[k], dj[k], dt[k] = best, start, max(top, best)
            if D[k] >= least:
                if start not in at:
                    if n == len(out):
                        out = np.concatenate((out, np.zeros((n, 4))))
                    at[start] = n
                    n += 1
                r = at[start]
                if D[k] > out[r, 0]:
                    out[r, 0], out[r, 1], out[r, 2], out[r, 3] = D[k], i, j, start
    return out[:n]


def hits(codes, text, least=16.0):
    """[(score, i0, i1, j0, j1)]: letters i0..i1 of what is said are letters j0..j1 of the text."""
    m = len(text.codes)
    if not m or not len(codes):
        return []
    table = text.score[:, text.codes]              # one row of scores for each letter that can be said
    table = np.where(table > 0, table * text.worth, table).astype(np.float32)
    f = _align(codes.astype(np.int64), table, np.float32(least))
    if not len(f):
        return []
    out = [(float(s), int(st) // m, int(i), int(st) % m, int(j)) for s, i, j, st in f]
    out.sort(reverse=True)
    kept = []                                                      # leave out what is the same hit from a worse beginning
    taken = collections.defaultdict(list)
    for h in out:
        cells = {(x // 200, (h[3] + (h[4] - h[3]) * (x - h[1]) // max(1, h[2] - h[1])) // 200) for x in range(h[1], h[2] + 1, 40)}
        if any(h[1] <= k[2] and k[1] <= h[2] and h[3] <= k[4] and k[3] <= h[4] for q in cells for k in taken[q]):
            continue
        for q in cells:
            for a in (-1, 0, 1):
                for b in (-1, 0, 1):
                    taken[q[0] + a, q[1] + b].append(h)
        kept.append(h)
    return sorted(kept, key=lambda h: h[1])


NEAR, BACK, FAR = 18.0, 21.0, 30.0         # what it costs to go on, to go back, to be anywhere else
AHEAD, BEHIND = 220, 500                   # letters: about 60 words on, 140 words back


def cost(a, b):
    """From the end of hit a to the beginning of hit b."""
    d = b[3] - a[4]
    if -12 <= d <= AHEAD:
        return NEAR + max(0, d) / AHEAD * 3
    if -BEHIND <= d < 0:
        return BACK
    return FAR


def chain(hs):
    """The hits that hold together best, in order of time."""
    best, back = [], []
    for n, h in enumerate(hs):
        b, k = h[0] - FAR, None
        for m in range(n - 1, -1, -1):
            if hs[m][2] < h[1] and best[m] + h[0] - cost(hs[m], h) > b:
                b, k = best[m] + h[0] - cost(hs[m], h), m
        best.append(b)
        back.append(k)
    if not best or max(best) <= 0:
        return []
    n, out = max(range(len(best)), key=best.__getitem__), []
    while n is not None:
        out.append(hs[n])
        n = back[n]
    return out[::-1]


def path(codes, text, h):
    """The letters of one hit, paired: [(i, j), ...]. The same scores as `hits`, over this stretch alone, traced back."""
    _, i0, i1, j0, j1 = h
    a, tc, worth = codes[i0:i1 + 1], text.codes[j0:j1 + 1], text.worth[j0:j1 + 1]
    n, m = len(a), len(tc)
    table = text.score[:, tc]
    table = np.where(table > 0, table * worth, table)
    D, I = np.full(m + 3, -1e6), np.full(m + 3, -1e6)
    how, gap = np.zeros((n, m), np.int8), np.zeros((n, m), bool)       # gap: the pause is one letter longer than before
    for i in range(n):
        options = np.stack([D[2:-1], I[2:-1], D[1:-2] - GAP_TEXT, D[:-3] - 2 * GAP_TEXT])
        pick = options.argmax(0)
        best = options.max(0)
        if i == 0:
            best = np.where(np.arange(m) == 0, 0.0, -1e6)
        how[i] = pick
        opened, longer = D[3:] - OPEN, I[3:] - EXTEND
        gap[i] = longer >= opened
        I[3:] = np.maximum(opened, longer)
        D[3:] = best + table[a[i]]
    out, i, j = [], n - 1, m - 1
    while i >= 0 and j >= 0:
        out.append((i0 + i, j0 + j))
        if i == 0:
            break
        k = how[i, j]
        if k != 1:
            i, j = i - 1, j - (1, 0, 2, 3)[k]
            continue
        j -= 1                                    # out of a pause: back to the letter before it began
        i -= 1
        while i >= 0 and gap[i + 1, j]:
            i -= 1
    return out[::-1]


PAUSE = 6.0            # seconds: a longer pause inside a hit ends one reading and begins the next


def readings(codes, times, text, chained):
    """[{s, e, i, w0, w1, score}]: from s to e the class says words w0..w1 of paragraph number i."""
    out = []
    for h in chained:
        now = None
        for i, j in path(codes, text, h):
            para, word = text.words[text.owner[j]]
            t = float(times[i])
            if now and now["i"] == para and t - now["e"] <= PAUSE and word >= now["w0"]:
                now["e"], now["w1"] = t, max(word, now["w1"])
                now["n"] += 1
            else:
                now = {"s": t, "e": t, "i": para, "w0": word, "w1": word, "n": 1, "score": round(h[0])}
                out.append(now)
    return [r for r in out if r["n"] >= 4]


def seeds(codes, book, size=5):
    """{chapter: points}: which chapters have the most runs of `size` letters in common with the class, rare runs first.
    `book` is what `index` returns."""
    base = 22 ** np.arange(size)
    if len(codes) < size:
        return {}
    said = np.unique(np.convolve(codes.astype(np.int64), base[::-1], "valid").astype(np.int64))
    points = collections.Counter()
    for k in said.tolist():
        ks = book.get(k)
        if ks and len(ks) <= 12:
            for c in ks:
                points[c] += 1 / len(ks)
    return points


def index(chapters, size=5):
    """{run of letters: {chapters that have it}}, from {chapter: Text}."""
    base, out = 22 ** np.arange(size), collections.defaultdict(set)
    for c, t in chapters.items():
        for k in np.unique(np.convolve(t.codes.astype(np.int64), base[::-1], "valid").astype(np.int64)).tolist():
            out[k].add(c)
    return out
