"""Where a class is in a printed text, from the times a linked source gives its lines (../README.md). Pure functions over rows; no files.

A reading is {"line": permanent id of a line, "t": from second, "end": to second}. `lines` is {id: (section, p, length)}, the text as the sites
have it. What comes out are the tables of ../../texts/data/follow/ (../../texts/data/README.md).
"""
import collections

ENOUGH = 5                    # lines of a chapter a class must read before the timings say it is on it
GAP = 600                     # seconds: later than this, the same line is a new visit (texts/scripts/follow_build.py VISIT)


def sections(given, read):
    """The chapters a class is on, and how that is known. `given`: what the source says; `read`: {chapter: lines read}, {} with no timings.
    A source's list is a chapter off in places: a chapter it names and the class doesn't read gives way to those it does read."""
    on = {c for c, n in read.items() if n >= ENOUGH}
    kept = {c for c in given if c in read}
    if not read or (kept == set(given) and on <= kept):
        return sorted(given), "source"
    return sorted(on | kept) or sorted(given), "timings" if on | kept else "source"


def visits(readings, lines):
    """Readings of lines, in the order of the class, as stays on paragraphs: [{s, e, sec, p, reads}]. A line is timed, not words, so a
    reading marks the whole line."""
    out = []
    for r in readings:
        if r["line"] not in lines:
            raise ValueError(f"line {r['line']} is not in the text: move to the text's version with a newer package")
        at, p, size = lines[r["line"]]
        v = out[-1] if out else None
        if not v or (v["sec"], v["p"]) != (at, p) or r["t"] - v["e"] > GAP:
            v = {"s": r["t"], "e": r["end"], "sec": at, "p": p, "reads": []}
            out.append(v)
        v["e"] = max(v["e"], r["end"])
        v["reads"].append([r["t"], r["end"], 0, size])
    return out


def follow(qid, row, url, stays):
    """A class and its visits. `row`: its `section`, `spoken_lang` and `duration_s`."""
    chapters = collections.OrderedDict()
    for v in stays:
        c = chapters.setdefault(v["sec"], {"sec": v["sec"], "paras": set(), "s": v["s"], "read_s": 0})
        c["paras"].add(v["p"])
        c["read_s"] += sum(e - s for s, e, _, _ in v["reads"])
    on = {x.removeprefix("sec:") for x in row["section"]}
    out = [{"sec": c["sec"], "role": "main" if c["sec"] in on else "turns_to", "paras": len(c["paras"]), "p0": min(c["paras"]), "p1": max(c["paras"]),
            "s": c["s"], "read_s": round(c["read_s"])} for c in chapters.values()]
    known = {"qid": qid, "status": "timed", "lang": row["spoken_lang"], "by": "source", "audio_url": url, "audio_sha256": None, "audio_s": row["duration_s"],
             "first": stays[0]["s"], "read_s": sum(c["read_s"] for c in out), "visits": len(stays), "chapters": out}
    return known, [{"qid": qid, "s": v["s"], "e": v["e"], "sec": v["sec"], "p": v["p"], "sure": True, "reads": v["reads"]} for v in stays]
