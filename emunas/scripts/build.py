"""The Tanya classes of Emunas as archive rows: ../data/ from the package that ../source.json pins (../docs/ingest.md).

    python3 -I linked/scripts/package.py fetch emunas
    python3 -I emunas/scripts/build.py
    python3 -I emunas/scripts/test_build.py

No text is read here but the chapter the source itself gives (`perek`). What it doesn't say is in ../data/chapters_hand.json.
"""
import collections
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "linked", "scripts"))
import package                # noqa: E402
import rows as R              # noqa: E402
import shards                 # noqa: E402  (rows.py puts it on the path)

PROJECT = "emunas"
SPEAKER = 184                 # unified: Reb Moshe Wolfson, whom Heichal Menachem has too
WORK = "tanya/likkutei_amarim"
# The Emunas series that are taken (owner, 2026-12-28: its Tanya classes), and what a series is called beside other teachers' ones.
SERIES = {"tanya-en": ("Tanya (English)", "en"), "tanya-yi": ("תניא (אידיש)", "yi")}
PAGE = "https://library.emunas.com/{lang}/shiur/{id}/"
INTRO = "הקדמת_המלקט"          # the archive's section for the compiler's introduction
ENOUGH = 5                    # lines of a chapter a class must read before the timings say it is on it
GAP = 600                     # seconds: later than this, the same line is a new visit (texts/scripts/follow_build.py VISIT)
LETTERS = {c: n for n, c in enumerate("אבגדהוזחט", 1)} | {c: n * 10 for n, c in enumerate("יכל", 1)}


def series_of(catalog):
    """{series id: its classes, in order}."""
    out = {}

    def walk(group):
        for x in group.get("items", []):
            if "items" in x:
                if x["id"] in SERIES:
                    out[x["id"]] = x["items"]
                walk(x)
    for area in catalog["areas"]:
        walk(area)
    return out


def chapters(perek):
    """'י"ז וי"ח' -> [17, 18]; 'א-ב' -> [1, 2]; 'הקדמה' -> [0]."""
    if perek == "הקדמה":
        return [0]
    out = []
    for word in re.split(r"[\s-]+", perek):
        letters = re.sub(r"[\"״”“׳']", "", word)
        if len(re.split(r"[\s-]+", perek)) > 1 and len(letters) > 1 and letters[0] == "ו":
            letters = letters[1:]          # "and"
        if not letters or any(c not in LETTERS for c in letters):
            raise ValueError(f"perek {perek!r}")
        out.append(sum(LETTERS[c] for c in letters))
    return out


def sections(given, read):
    """The chapters a class is on, and how that is known. `given`: what the source says; `read`: {chapter: lines read}, {} with no timings.
    The source's list is a chapter off in places: a chapter it names and the class doesn't read gives way to those it does read."""
    on = {c for c, n in read.items() if n >= ENOUGH}
    kept = {c for c in given if c in read}
    if not read or (kept == set(given) and on <= kept):
        return sorted(given), "source"
    return sorted(on | kept), "timings"


def sec(chapter):
    return f"{WORK}:{chapter if chapter else INTRO}"


def text_lines():
    """{permanent id of a line of Tanya: (section, p, length)} and the id of the text they are in (texts/data)."""
    out = {}
    for f in sorted(glob.glob(os.path.join(ROOT, "texts", "data", "tanya-*.jsonl"))):
        with open(f, encoding="utf-8") as fh:
            for r in map(json.loads, fh):
                out[r["id"]] = (f"{r['work']}:{r['section']}", r["p"], len(r["text"]))
    with open(os.path.join(ROOT, "texts", "data", "manifest.json"), encoding="utf-8") as fh:
        return out, json.load(fh)["texts"]["tanya"]["text_id"]


def visits(readings, lines):
    """The source's readings of lines as stays on paragraphs: [{s, e, sec, p, reads}]. It times a line, not words, so a reading marks the whole line."""
    out = []
    for r in readings:
        if r["line"] not in lines:
            raise ValueError(f"line {r['line']} is not in texts/data: move to the text's version with a newer package")
        at, p, size = lines[r["line"]]
        v = out[-1] if out else None
        if not v or (v["sec"], v["p"]) != (at, p) or r["t"] - v["e"] > GAP:
            v = {"s": r["t"], "e": r["end"], "sec": at, "p": p, "reads": []}
            out.append(v)
        v["e"] = max(v["e"], r["end"])
        v["reads"].append([r["t"], r["end"], 0, size])
    return out


def follow(qid, row, url, stays):
    """A class and its visits, as in texts/data/follow (texts/data/README.md)."""
    chapters_ = collections.OrderedDict()
    for v in stays:
        c = chapters_.setdefault(v["sec"], {"sec": v["sec"], "role": "turns_to", "paras": set(), "s": v["s"], "read_s": 0})
        c["paras"].add(v["p"])
        c["read_s"] += sum(e - s for s, e, _, _ in v["reads"])
    on = {x.removeprefix("sec:") for x in row["section"]}
    out = []
    for c in chapters_.values():
        ps = c.pop("paras")
        out.append({"sec": c["sec"], "role": "main" if c["sec"] in on else "turns_to", "paras": len(ps), "p0": min(ps), "p1": max(ps),
                    "s": c["s"], "read_s": round(c["read_s"])})
    known = {"qid": qid, "status": "timed", "lang": row["spoken_lang"], "by": "source", "audio_url": url, "audio_sha256": None, "audio_s": row["duration_s"],
             "first": stays[0]["s"], "read_s": sum(c["read_s"] for c in out), "visits": len(stays), "chapters": out}
    return known, [{"qid": qid, "s": v["s"], "e": v["e"], "sec": v["sec"], "p": v["p"], "sure": True, "reads": v["reads"]} for v in stays]


def build(read=lambda path: package.read(PROJECT, path)):
    """(classes for rows.write, series, follow classes, follow visits, the text's id)."""
    catalog, timings = read("v1/catalog.json"), read("v1/tanya-timings.json")
    if catalog is None:
        raise SystemExit("no package: python3 -I linked/scripts/package.py fetch emunas")
    with open(os.path.join(HERE, "..", "data", "chapters_hand.json"), encoding="utf-8") as f:
        hand = json.load(f)["classes"]
    found = series_of(catalog)
    if set(found) != set(SERIES):
        raise SystemExit(f"the package has the series {sorted(found)}, not {sorted(SERIES)}")
    times = {c["id"]: c["readings"] for c in timings["classes"]}
    lines, text_id = text_lines()
    classes, f_classes, f_visits = [], [], []
    for sid, items in found.items():
        name, lang = SERIES[sid]
        for pos, x in enumerate(items, 1):
            readings = times.get(x["id"], [])
            h = hand.get(x["id"], {})
            given = chapters(x["perek"]) if x.get("perek") else h.get("chapters")
            if given is None:
                raise SystemExit(f"{x['id']}: the source gives no chapter; add it to data/chapters_hand.json")
            on, how = sections(given, collections.Counter(r["chapter"] for r in readings))
            if how == "source" and not x.get("perek"):
                how = "hand"
            at = [f"sec:{sec(c)}" for c in on]
            fixed = {"work:tanya": "source", f"work:{WORK}": "source", "rebbe:admur_hazaken": "work_rebbe"}
            classes.append({
                "class_id": x["id"], "url": x["audioUrl"], "page": PAGE.format(lang=lang, id=x["shiurId"]), "series": sid,
                "title": h.get("title") or x["title"], "title_method": "hand" if h.get("title") else "source", "unified_speaker_id": SPEAKER,
                "rebbe": ["rebbe:admur_hazaken"], "work": ["work:tanya", f"work:{WORK}"], "section": at, "subject_methods": {**fixed, **{s: how for s in at}},
                "series_pos": pos, "spoken_lang": lang, "spoken_lang_method": "source", "duration_s": round(x["duration"]),
            })
            stays = visits(readings, lines)
            if stays:
                c, v = follow(f"dr:{R.key(PROJECT, x['id'])}", classes[-1], x["audioUrl"], stays)
                f_classes.append(c)
                f_visits += v
    series = [{"series_id": s, "name": n, "lang": lang, "work": f"work:{WORK}", "sids": ["rebbe:admur_hazaken", "work:tanya", f"work:{WORK}"]} for s, (n, lang) in SERIES.items()]
    return classes, series, f_classes, f_visits, text_id


def main():
    classes, series, f_classes, f_visits, text_id = build()
    data = os.path.join(HERE, "..", "data")
    R.write(PROJECT, classes, series)
    out = os.path.join(data, "follow")
    os.makedirs(out, exist_ok=True)
    for name, table in (("classes", f_classes), ("visits", f_visits)):
        with open(os.path.join(out, f"{name}-001.jsonl"), "w", encoding="utf-8", newline="\n") as f:
            f.writelines(shards.dumps_row(r) + "\n" for r in table)
    shards.write_small_json(os.path.join(out, "manifest.json"), {
        "version": "1", "text": "tanya", "text_id": text_id, "built_by": "emunas/scripts/build.py",
        "files": {n: [{"file": f"{n}-001.jsonl", "rows": len(t)}] for n, t in (("classes", f_classes), ("visits", f_visits))}})
    hours = sum(c["duration_s"] for c in classes) / 3600
    how = collections.Counter(c["subject_methods"][c["section"][0]] for c in classes)
    print(f"{len(classes)} classes, {hours:.1f} hours; chapters from {dict(how)}; {len(f_classes)} classes follow the text, {len(f_visits)} stays")


if __name__ == "__main__":
    main()
