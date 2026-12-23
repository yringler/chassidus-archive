"""Read one packed transcript (../../transcripts/docs/storage.md, "The file"): grade it, cut it into pages an agent can
read, and find copied words in it.

A transcript is {"qid", "audio", "language", "model", "coverage", "segments": [[start, end, text, avg_logprob, ...]], ...}.
Everything here is code over the file; no model is used.
"""
import difflib
import functools
import gzip
import hashlib
import json
import os
import re
import sys
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "transcripts", "scripts"))
import rule_lang  # noqa: E402
import store      # noqa: E402

# Draft thresholds, to be set per language by the test. log-prob: (10th percentile, median) of each model's own opening
# transcripts (158 rows, 2026-12-22): the three models' scales cannot be compared with each other.
LOGPROB = {"he": (-0.42, -0.25), "yi": (-0.38, -0.21), "en": (-0.25, -0.11)}
OK_SHARE = {"A": 0.9, "B": 0.7, "C": 0.5}       # share of the speech covered by text that does not loop
WPM = {"B": 60, "C": 25}                         # words a minute of speech, at least
CAPPED = {"yi": "C"}                             # until a person who understands it has listened and it passed
PAGE_TOKENS = 14000                              # estimated; one file read holds about 25,000
HEB = re.compile(r"[\u05d0-\u05ea]")


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def read_json(path):
    return json.loads(read(path))


def load(data):
    """bytes of a .json.gz or .json file -> (document, content_id). content_id is the list's: SHA-256 of the text."""
    if data[:2] == b"\x1f\x8b":
        data = gzip.decompress(data)
    return json.loads(data.decode("utf-8")), hashlib.sha256(data).hexdigest()[:16]


def norm(text):
    """Words only: no points, no punctuation, lower case. ל"ח and ל״ח become לח, don't becomes dont."""
    text = unicodedata.normalize("NFKD", text)
    text = "".join(c for c in text if not unicodedata.combining(c))
    text = re.sub(r"(?<=\w)[\"'׳״’‘”“`](?=\w)", "", text.lower())
    return re.findall(r"\w+", text)


class Words:
    """The transcript's words with a time for each, spread evenly over its segment. Used to find copied words."""

    def __init__(self, segments):
        self.words, self.times, self.said = [], [], []
        for s in segments:
            w = [(x, raw) for raw in s[2].split() for x in norm(raw)]
            for i, (x, raw) in enumerate(w):
                self.said.append(raw)
                self.words.append(x)
                self.times.append(s[0] + (s[1] - s[0]) * i / len(w))
        self.at = {}
        for i, x in enumerate(self.words):
            self.at.setdefault(x, []).append(i)

    def find(self, quote):
        """Every time (seconds) at which the copied words begin."""
        q = norm(quote or "")
        return [self.times[i] for i in self.at.get(q[0], ()) if self.words[i:i + len(q)] == q] if q else []

    def nearest(self, quote, s):
        hits = self.find(quote)
        return min(hits, key=lambda t: abs(t - s)) if hits else None

    def longer(self, quote, s, size=3):
        """The words found nearest to s, with the transcript's next words up to `size`, or None."""
        q = norm(quote or "")
        hits = [i for i in self.at.get(q[0], ()) if self.words[i:i + len(q)] == q and i + size <= len(self.words)] if q else []
        if not hits:
            return None
        i = min(hits, key=lambda i: abs(self.times[i] - s))
        return " ".join(self.words[i:i + size])

    def close(self, quote, s, reach=180, least=0.8):
        """Words copied with a letter wrong: the transcript's own words nearest to them in spelling, within `reach`
        seconds of s, or None. Only a clear match counts."""
        q = norm(quote or "")
        if len(q) < 3:
            return None
        best, text = (least, None), " ".join(q)
        for i in range(len(self.words) - len(q) + 1):
            if abs(self.times[i] - s) <= reach:
                m = difflib.SequenceMatcher(None, text, " ".join(self.words[i:i + len(q)]), autojunk=False)
                if m.real_quick_ratio() > best[0] and m.quick_ratio() > best[0] and m.ratio() > best[0]:
                    best = (m.ratio(), i)
        if best[1] is None:
            return None
        out = []
        for raw in self.said[best[1]:best[1] + len(q)]:
            if not out or raw is not out[-1]:       # one written word may hold two (hyphen)
                out.append(raw)
        return " ".join(out)


def tokens(text):
    """Rough count for page sizes: Hebrew script costs about twice as much a letter."""
    h = len(HEB.findall(text))
    return int(h * 0.6 + (len(text) - h) * 0.3)


def function_word_rate(text):
    n, rates = rule_lang.fw_rates(text)
    return n, rates


def grade(doc, spoken_lang=None):
    """-> (grade, facts). spoken_lang is the archive's own value for the recording, when it has one."""
    segs, lang = doc["segments"], doc["language"]
    covered = sum(s[1] - s[0] for s in segs)
    loop = store.loop_seconds(segs)
    speech = max(doc.get("speech_s") or 0, covered, 1)
    ok = max(0.0, (covered - loop) / speech)
    words = sum(len(s[2].split()) for s in segs)
    wpm = words / (speech / 60)
    lp = sum((s[3] or 0) * (s[1] - s[0]) for s in segs) / max(covered, 1)
    n, rates = function_word_rate(" ".join(s[2] for s in segs))
    facts = {"ok": round(ok, 3), "wpm": round(wpm), "logprob": round(lp, 3), "yi_rate": round(rates["yi"], 1),
             "en_rate": round(rates["en"], 1)}
    if spoken_lang and spoken_lang != lang:
        return "D", dict(facts, why=f"{lang} model on a recording in {spoken_lang}")
    # The Yiddish model writes Yiddish function words when it hears Yiddish. Few of them: the audio is another language.
    if lang == "yi" and n >= 200 and rates["yi"] < rule_lang.YI_RATE / 2 and rates["en"] < 10:
        return "D", dict(facts, why="hardly any Yiddish function words")
    if ok < OK_SHARE["C"] or wpm < WPM["C"]:
        return "D", dict(facts, why="loops, silence or too few words")
    p10, p50 = LOGPROB.get(lang, (-0.42, -0.25))
    g = "C"
    if ok >= OK_SHARE["B"] and wpm >= WPM["B"] and lp >= p10:
        g = "A" if ok >= OK_SHARE["A"] and lp >= (p10 + p50) / 2 else "B"
    return max(g, CAPPED.get(lang, "A")), facts


def windows(duration, longest=90 * 60, size=60 * 60, overlap=120):
    """[(from, to, owned_to)]: one stretch up to `longest`, else about an hour each with an overlap at the end.
    An item belongs to the window whose [from, owned_to) holds its start."""
    if duration <= longest:
        return [(0.0, duration, duration)]
    n = max(2, round(duration / size))
    step = duration / n
    return [(round(i * step, 1), round(min(duration, (i + 1) * step + (overlap if i < n - 1 else 0)), 1),
             round((i + 1) * step, 1)) for i in range(n)]


def cut(segments, lo, hi):
    return [s for s in segments if s[1] > lo and s[0] < hi]


def pages(segments):
    """Text pages, one segment a line: [seconds] text."""
    out, page, size = [], [], 0
    for s in segments:
        line = f"[{s[0]:.0f}] {' '.join(s[2].split())}"
        t = tokens(line)
        if page and size + t > PAGE_TOKENS:
            out.append(page)
            page, size = [], 0
        page.append(line)
        size += t
    if page:
        out.append(page)
    return ["\n".join(p) + "\n" for p in out]


@functools.lru_cache(maxsize=1)
def spoken_langs():
    """qid -> the archive's spoken language, from the audio pass where it has run, else the catalog."""
    import sources
    out = {t["qid"]: t["lang"] for t in sources.targets() if t["lang"]}
    for r in sources.jsonl("transcripts/data/lang/*.jsonl"):
        if r.get("applied_lang"):
            out[r["qid"]] = r["applied_lang"]
    return out
