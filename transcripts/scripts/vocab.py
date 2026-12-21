"""Read-only vocabularies from unified/data for the transcript rules.

parshas()   [{sid, id, he, en, aliases}] from unified/data/subjects (facet parsha)
calendar()  unified/data/vocab/calendar.json (months, named days, English letter names)
pieces()    unified/data/pieces rows
ext()       unified/data/ext_maamarim rows
speakers()  unified/data/speakers rows
"""
import glob
import json
import os
from functools import lru_cache

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))


def _jsonl(pat):
    out = []
    for f in sorted(glob.glob(os.path.join(ROOT, pat))):
        with open(f, encoding="utf-8") as fh:
            out += [json.loads(x) for x in fh if x.strip()]
    return out


@lru_cache(maxsize=1)
def parshas():
    out = []
    for s in _jsonl("unified/data/subjects/*.jsonl"):
        if s["facet"] == "parsha":
            out.append({"sid": s["sid"], "id": s["sid"].split(":", 1)[1], "he": s["label_he"],
                        "en": s["label_en"], "aliases": s.get("aliases") or [], "ord": s.get("ord")})
    return out


@lru_cache(maxsize=1)
def calendar():
    with open(os.path.join(ROOT, "unified/data/vocab/calendar.json"), encoding="utf-8") as f:
        return json.load(f)


@lru_cache(maxsize=1)
def pieces():
    return _jsonl("unified/data/pieces/*.jsonl")


@lru_cache(maxsize=1)
def ext():
    return _jsonl("unified/data/ext_maamarim/*.jsonl")


@lru_cache(maxsize=1)
def speakers():
    return _jsonl("unified/data/speakers/*.jsonl")
