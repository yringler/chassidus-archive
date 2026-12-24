"""The printed texts that classes are matched with, and the only place that knows where a text comes from.

follow_build.py asks a book for four things: its chapters, which of them the catalogs give a class, where the result
goes, and `text_id`, a hash of the text itself. Character positions in data/follow*/ mean something only in the text
with that hash. To take a text from another source, change where a book reads its
rows, not the matching.
"""
import collections
import functools
import hashlib
import json
import os

DATA, WORK = (os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", d)) for d in ("data", "work"))


def _lines(path):
    with open(path, encoding="utf-8") as f:
        return [json.loads(x) for x in f if x.strip()]


def text_id(paras):
    """16 hexadecimal digits that change when any word, or the division into paragraphs, changes."""
    h = hashlib.sha256()
    for p in paras:
        h.update(json.dumps([p["work"], p["section"], p["p"], p["text"]], ensure_ascii=False).encode())
    return h.hexdigest()[:16]


class Tanya:
    name, folder, work = "tanya", "follow", "work:tanya"
    sure = {"he": 34, "yi": 26}          # the score from which chance is ruled out, for each language (../docs/follow.md, "How sure")

    def __init__(self, data=DATA):
        self.data = data

    def rows(self):
        with open(os.path.join(self.data, "manifest.json"), encoding="utf-8") as f:
            files = json.load(f)["texts"][self.name]["files"]
        return [r for x in files for r in _lines(os.path.join(self.data, x["file"]))]

    @functools.cached_property
    def paras(self):
        return [{k: r[k] for k in ("work", "section", "p", "text")} for r in self.rows()]

    @functools.cached_property
    def text_id(self):
        return text_id(self.paras)

    def chapters(self):
        """{(work, section): [paragraph]} in the order of the book."""
        out = collections.OrderedDict()
        for p in self.paras:
            out.setdefault((p["work"], p["section"]), []).append(p)
        return out

    def catalog(self, t):
        """The chapters the catalogs give this recording, as "work:section"."""
        return [s[4:] for s in t["section"]]

    def wider(self, t):
        """Chapters to try as well when nothing sure is found in those of `catalog`. None for Tanya."""
        return set()

    def has(self, t):
        return any(w.split("/")[0] == self.work for w in t["work"])


class TorahOr(Tanya):
    """Its chapters are the maamarim, `<parsha>/<number in chabad.org's contents>` (build_maamarim.py). Its text is not in the
    repository (owner, 2026-12-24): build_maamarim.py writes it to work/, which git ignores."""
    name, folder, work = "torah_or", "follow_torah_or", "work:torah_or"
    sure = {"he": 34, "yi": 30}          # ../docs/follow-torah-or.md: at 26, Yiddish had 1.5 false matches an hour

    def __init__(self, data=DATA):
        super().__init__(data)
        self.of, self.parts = {}, {}
        for m in _lines(os.path.join(data, "torah_or-maamarim.jsonl")):
            self.parts.setdefault(m["section"].split("/")[0].removesuffix("_hosafos"), set()).add(f"torah_or:{m['section']}")
            for s in m["sids"]:
                self.of[s] = f"torah_or:{m['section']}"

    def rows(self):
        path = os.path.join(WORK, "torah_or.jsonl")
        if not os.path.exists(path):
            raise SystemExit("The text of Torah Or is not kept here: run fetch.py torah_or, then build_maamarim.py")
        return _lines(path)

    def catalog(self, t):
        """Its maamar, by its piece; without one, by a section that is a single maamar. A parsha alone says too little."""
        return sorted({self.of[s] for s in t["piece"] if s in self.of} or {self.of[s] for s in t["section"] if s in self.of})

    def wider(self, t):
        """All of its parsha, with the supplements: a class filed under the wrong maamar is mostly in the right parsha."""
        return {k for s in t["section"] for k in self.parts.get(s.split(":")[-1], ())}


BOOKS = {b.name: b for b in (Tanya, TorahOr)}
