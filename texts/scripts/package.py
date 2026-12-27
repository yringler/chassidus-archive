"""Read the books of the npm package that fetch.py unpacked into raw/package/."""
import json
import os
import re

RAW = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "raw", "package"))
KEHOT = {"title": "Kehot Publication Society", "he": "קה״ת", "license": "CC-BY-NC", "copyright": "© Kehot Publication Society"}
TORAT_EMET = {"title": "Torat Emet", "he": "תורת אמת", "license": "CC-BY-NC", "copyright": "Torat Emet, toratemetfreeware.com"}
WIKISOURCE = {"title": "Wikisource", "he": "ויקיטקסט", "license": "CC-BY-SA", "copyright": "Wikisource contributors"}
TANACH = {"title": "Tanach.us", "he": "Tanach.us", "license": "Public Domain", "copyright": "tanach.us"}
SEFARIA = {"title": "Sefaria Vocalized Edition", "he": "ספריא", "license": "CC0", "copyright": "sefaria.org"}
METSUDAH = {"title": "Metsudah Publications", "he": "Metsudah", "license": "CC-BY", "copyright": "Metsudah Publications"}
KEHOT_2012 = {"title": "Kehot Publication Society, 2012", "he": "קה״ת, תשע״ב", "license": "unknown", "copyright": "© Kehot Publication Society"}          # the package read it from a scan: ../docs/follow-derech-chaim.md
EDITIONS = {"derech-chaim": {"Kehot Publication Society, 2012": KEHOT_2012},
            "nach": {"Tanach with Ta'amei Hamikra": TANACH},
            "rashi-nach": {"Sefaria Vocalized Edition": SEFARIA, "The Book of Joshua, Metsudah Publications, 1997": METSUDAH,
                           "The Metsudah Tanach series, Lakewood, N.J": METSUDAH, "The Metsudah Tanach series, Lakewood, N.J ": METSUDAH,
                           "The Metsudah Five Megillot, Lakewood, N.J., 2001": METSUDAH},
            "rambam": {"Torat Emet 363": TORAT_EMET, "Torat Emet 370": TORAT_EMET, "Wikisource Mishneh Torah": WIKISOURCE}}
NOTE = "הגהה"


def version():
    with open(os.path.join(RAW, "version"), encoding="utf-8") as f:
        return f.read().strip()


def name():
    return f"seforim-offline@{version()}"


def breaks(text):
    """Where a line of print ends inside the text: after the heading הגהה of a note. The package has a space there. Derived
    from the text (../data/README.md, `breaks`)."""
    return [len(NOTE) + 1] if re.match(NOTE + r" \S", text) else []


def titles(name):
    """{Sefaria's reference: the part's name in Hebrew}"""
    with open(os.path.join(RAW, name, "index.json"), encoding="utf-8") as f:
        return {p["ref"]: p["title"]["he"] for p in json.load(f)["parts"]}


def edition(name, index, part):
    """The edition a part is from, as readers are told of it. Stops at any that is not expected, or has another license."""
    e = index["editions"][part["edition"]]
    known = EDITIONS.get(name, {KEHOT["title"]: KEHOT}).get(e["title"])
    assert known and known["license"] == e["license"], (part["ref"], e)
    return known


def editions(name):
    """{Sefaria's reference: its edition}"""
    with open(os.path.join(RAW, name, "index.json"), encoding="utf-8") as f:
        index = json.load(f)
    return {p["ref"]: edition(name, index, p) for p in index["parts"]}


def part(name, ref):
    """One part of a book of Tanach or of a commentary on it: (its edition, [{id, chapter, verse, text}])."""
    with open(os.path.join(RAW, name, "index.json"), encoding="utf-8") as f:
        index = json.load(f)
    info = next(p for p in index["parts"] if p["ref"] == ref)
    with open(os.path.join(RAW, name, info["id"] + ".json"), encoding="utf-8") as f:
        sections = json.load(f)["sections"]
    lines = [{"id": x["id"], "chapter": int(x["at"].split(":")[0]), "verse": int(x["at"].split(":")[1]), "text": x["text"]} for s in sections for x in s["lines"]]
    return edition(name, index, info), lines


def book(name):
    """{Sefaria's reference: [{id, chapter, p, text, marks}]} in the order of the book. `chapter` is 1 in a part without chapters."""
    with open(os.path.join(RAW, name, "index.json"), encoding="utf-8") as f:
        index = json.load(f)
    out = {}
    for part in index["parts"]:
        edition(name, index, part)
        with open(os.path.join(RAW, name, part["id"] + ".json"), encoding="utf-8") as f:
            sections = json.load(f)["sections"]
        lines = []
        for s in sections:
            for x in s["lines"]:
                at = [int(n) for n in x["at"].split(":")]
                assert len(at) <= 2, (part["ref"], x["at"])
                lines.append({"id": x["id"], "chapter": at[0] if len(at) == 2 else 1, "p": at[-1], "text": x["text"], "marks": x.get("marks", [])})
        out[part["ref"]] = lines
    return out
