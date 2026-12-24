"""Read the books of the npm package that fetch.py unpacked into raw/package/."""
import json
import os
import re

RAW = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "raw", "package"))
EDITION, LICENSE = "Kehot Publication Society", "CC-BY-NC"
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


def book(name):
    """{Sefaria's reference: [{id, chapter, p, text, marks}]} in the order of the book. `chapter` is 1 in a part without chapters."""
    with open(os.path.join(RAW, name, "index.json"), encoding="utf-8") as f:
        index = json.load(f)
    out = {}
    for part in index["parts"]:
        e = index["editions"][part["edition"]]
        assert (e["title"], e["license"]) == (EDITION, LICENSE), (part["ref"], e)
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
