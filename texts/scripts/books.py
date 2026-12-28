"""The printed texts that classes are matched with, and the only place that knows where a text comes from.

follow_build.py asks a book for four things: its chapters, which of them the catalogs give a class, where the result
goes, and `text_id`, a hash of the text itself. Character positions in data/follow*/ mean something only in the text
with that hash. The texts come from the npm package seforim-offline (package.py).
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
        return [{k: r[k] for k in ("work", "section", "p", "id", "text")} for r in self.rows()]

    @functools.cached_property
    def text_id(self):
        return text_id(self.paras)

    def chapters(self):
        """{(work, section): [paragraph]} in the order of the book."""
        out = collections.OrderedDict()
        for p in self.paras:
            out.setdefault((p["work"], p["section"]), []).append(p)
        return out

    @functools.cached_property
    def lengths(self):
        """{"work:section": how many paragraphs}, in the order of the book."""
        return {f"{w}:{s}": len(x) for (w, s), x in self.chapters().items()}

    def catalog(self, t):
        """The chapters the catalogs give this recording, as "work:section"."""
        return [s[4:] for s in t["section"]]

    def wider(self, t):
        """Chapters to try as well when nothing sure is found in those of `catalog`. None for Tanya."""
        return set()

    def has(self, t):
        return any(w.split("/")[0] == self.work for w in t["work"])


class Cut(Tanya):
    """A sefer that build_maamarim.py cuts into maamarim: its chapters are `<part>/<number in chabad.org's contents>`. The text is not in
    the repository (owner, 2026-12-24): build_maamarim.py writes it to work/, which git ignores."""

    def __init__(self, data=DATA):
        super().__init__(data)
        self.of, self.parts = {}, {}
        for m in self.sections():
            key = f"{self.name}:{m['section']}"
            self.parts.setdefault(m["section"].split("/")[0].removesuffix("_hosafos"), set()).add(key)
            for s in m["sids"]:
                self.of[s] = key

    def sections(self):
        """What build_maamarim.py wrote of its sections, in the order of the book. One file or several."""
        with open(os.path.join(self.data, "manifest.json"), encoding="utf-8") as f:
            files = json.load(f)["texts"][self.name]["maamarim"]
        return [r for x in ([files] if isinstance(files, str) else files) for r in _lines(os.path.join(self.data, x))]

    def rows(self):
        path = os.path.join(WORK, f"{self.name}.jsonl")
        if not os.path.exists(path):
            raise SystemExit(f"The text of {self.name} is not kept here: run fetch.py, then build_maamarim.py")
        return _lines(path)

    def catalog(self, t):
        """Its maamar, by its piece; without one, by a section that is a single maamar. A parsha alone says too little."""
        return sorted({self.of[s] for s in t["piece"] if s in self.of} or {self.of[s] for s in t["section"] if s in self.of})

    def wider(self, t):
        """All of its parsha, with the supplements: a class filed under the wrong maamar is mostly in the right parsha."""
        return {k for s in t["section"] for k in self.parts.get(s.split(":")[-1], ())}


class TorahOr(Cut):
    name, folder, work = "torah_or", "follow_torah_or", "work:torah_or"
    sure = {"he": 34, "yi": 30}          # ../docs/follow-torah-or.md: at 26, Yiddish had 1.5 false matches an hour


class LikkuteiTorah(Cut):
    name, folder, work = "likkutei_torah", "follow_likkutei_torah", "work:likkutei_torah"
    sure = TorahOr.sure


class DerechMitzvosecha(Cut):
    """Its chapters are the mitzvos, `<mitzvah>`, or `<part>/<chapter>` in the four long parts."""
    name, folder, work = "derech_mitzvosecha", "follow_derech_mitzvosecha", "work:derech_mitzvosecha"
    sure = TorahOr.sure

    def __init__(self, data=DATA):
        super().__init__(data)
        self.of = {}
        for m in self.sections():
            for s in m["sids"]:
                self.of.setdefault(s, set()).add(f"{self.name}:{m['section']}")

    def catalog(self, t):
        """The mitzvah of its section, with all its chapters."""
        return sorted({k for s in t["piece"] + t["section"] for k in self.of.get(s, ())})

    def wider(self, t):
        """All its chapters again: when they are many (Shoresh Mitzvas HaTefillah has 47), follow_build.py tries only the likeliest at first."""
        return set(self.catalog(t))


class Rambam(Cut):
    """Its sections are the chapters, `<book>/<halachos>/<n>`, and the texts of the introduction. A class is filed under its chapter."""
    name, folder, work = "rambam", "follow_rambam", "work:rambam"
    sure = TorahOr.sure

    def wider(self, t):
        """All the chapters of its halachos."""
        halachos = {self.of[s].rsplit("/", 1)[0] for s in t["section"] if s in self.of and not self.of[s].startswith("rambam:hakdamah/")}
        return {f"{w}:{s}" for w, s in self.chapters() if f"{w}:{s}".rsplit("/", 1)[0] in halachos}


class Tehillim(Cut):
    """Its sections are the chapters, `sefer_<1-5>/<n>`: the verses, each with Rashi's comments after it, as the classes read them."""
    name, folder, work = "tehillim", "follow_tehillim", "work:tehillim"
    sure = TorahOr.sure

    def wider(self, t):
        """None: a chapter has no part that a class filed wrongly would still be in. follow_build.py tries the likeliest chapters anyway."""
        return set()


class DerechChaim(Cut):
    """Its sections are the introduction, `hakdamah`, and the chapters, `<n>`. Most of its classes are filed under the sefer only."""
    name, folder, work = "derech_chaim", "follow_derech_chaim", "work:derech_chaim"
    sure = TorahOr.sure

    def wider(self, t):
        """All of it: it is short, and a class without a chapter can be anywhere in it."""
        return {f"{w}:{s}" for w, s in self.chapters()}


BOOKS = {b.name: b for b in (Tanya, TorahOr, LikkuteiTorah, DerechMitzvosecha, Rambam, Tehillim, DerechChaim)}
