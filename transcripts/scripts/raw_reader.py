"""The one place that knows what the transcription runner's files look like. If their format changes, change this file.

The runner (scripts/vast/records.py) writes one JSON file per recording, model and settings:

    <home>/recordings/<src>/<id>/<model>-<settings>.json        format 1, UTF-8, one segment a line

find(home) lists them, read(path) returns one as a Raw, or raises BadRaw with the reason. Read only.
"""
import json
import os
import re
from collections import namedtuple

SOURCES = {"rid": 1, "yt": 2, "cn": 3, "gu": 4, "ba": 5, "mg": 6, "zi": 7}   # the source codes of transcripts/data

# doc: the whole file as parsed, nothing dropped. limit_s: the run read only the first limit_s seconds, else None
Raw = namedtuple("Raw", "path qid src id model repo revision settings lang made audio limit_s speech_s segments doc")


class BadRaw(Exception):
    pass


def find(home):
    base = os.path.join(home, "recordings")
    out = []
    for d, _, names in os.walk(base):
        out += [os.path.join(d, n) for n in names if n.endswith(".json")]
    return sorted(out)


def read(path):
    try:
        with open(path, encoding="utf-8") as f:
            d = json.load(f)
    except (UnicodeDecodeError, ValueError) as e:
        raise BadRaw(f"does not parse ({type(e).__name__})") from None
    try:
        if d["format"] != 1:
            raise BadRaw(f"format {d['format']!r}, this reader knows 1")
        qid, m, st, au = d["qid"], d["model"], d["settings"], d["audio"]
        first = re.search(r"(?:^|-)first(\d+)s(?:-|$)", st["id"])
        raw = Raw(path, qid, d["src"], d["id"], m["name"], m["repo"], m["revision"], st["id"], d["language"], d["date"],
                  {k: au[k] for k in ("url", "bytes", "sha256", "duration_s")},
                  float(st.get("limit_s") or (first and first.group(1)) or 0) or None, d["speech_s"], d["segments"], d)
        words = sum(len(s[2].split()) for s in raw.segments)
    except (KeyError, TypeError, IndexError, AttributeError) as e:
        raise BadRaw(f"a field is missing or of the wrong kind ({type(e).__name__}: {e})") from None
    if raw.src not in SOURCES or type(raw.id) is not int or qid != f"{raw.src}:{raw.id}":
        raise BadRaw(f"bad recording id {qid!r}")
    if not (re.fullmatch(r"[a-z0-9-]+", raw.model) and re.fullmatch(r"[a-z0-9-]+", raw.settings)
            and re.fullmatch(r"[0-9a-f]{40}", raw.revision or "") and raw.repo):
        raise BadRaw("the model, its revision or the settings are not given in full")
    here = os.path.normpath(path).split(os.sep)[-3:]
    if here != [raw.src, str(raw.id), f"{raw.model}-{raw.settings}.json"]:
        raise BadRaw("the file's place does not agree with its contents")
    if d["words"] != words:
        raise BadRaw(f"says {d['words']} words and holds {words}")
    return raw
