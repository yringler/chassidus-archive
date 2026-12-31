"""The Tanya classes of Emunas as archive rows: ../data/ from what Emunas serves online (../docs/ingest.md).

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
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "linked", "scripts"))
import follow_tables          # noqa: E402
import package                # noqa: E402
import places                 # noqa: E402
import rows as R              # noqa: E402

PROJECT = "emunas"
SPEAKER = 184                 # unified: Reb Moshe Wolfson, whom Heichal Menachem has too
WORK = "tanya/likkutei_amarim"
# The Emunas series that are taken (owner, 2026-12-28: its Tanya classes), and what a series is called beside other teachers' ones.
SERIES = {"tanya-en": ("Tanya (English)", "en"), "tanya-yi": ("תניא (אידיש)", "yi")}
# He taught the sefer in each language apart: `round` of his classes on a chapter that both series reach (id, order, English, Hebrew).
ROUNDS = {"tanya-en": ("english", 1, "In English", "באנגלית"), "tanya-yi": ("yiddish", 2, "In Yiddish", "ביידיש")}
PAGE = "https://library.emunas.com/{lang}/shiur/{id}/"
INTRO = "הקדמת_המלקט"          # the archive's section for the compiler's introduction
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
    """'י"ז וי"ח' -> [17, 18]; 'א-ב' -> [1, 2]; 'הקדמה' -> [0]; 'הקדמה וי"ח' -> [0, 18]."""
    out = []
    for word in re.split(r"[\s-]+", perek):
        if word == "הקדמה":
            out.append(0)
            continue
        letters = re.sub(r"[\"״”“׳']", "", word)
        if len(re.split(r"[\s-]+", perek)) > 1 and len(letters) > 1 and letters[0] == "ו":
            letters = letters[1:]          # "and"
        if not letters or any(c not in LETTERS for c in letters):
            raise ValueError(f"perek {perek!r}")
        out.append(sum(LETTERS[c] for c in letters))
    return out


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


def rounds_of(classes):
    """Rows of rounds/: which series a class is from, on the chapters that both series reach. Without them the two are parts of one shiur."""
    series = collections.defaultdict(set)
    for c in classes:
        for s in c["section"]:
            series[s].add(c["series"])
    out = []
    for c in classes:
        both = [s for s in c["section"] if len(series[s]) > 1]
        if both:
            k, (mark, n, en, he) = R.key(PROJECT, c["class_id"]), ROUNDS[c["series"]]
            out.append({"key": k, "qid": f"dr:{k}", "round": mark, "he": he, "en": en, "no": None, "ord": n, "year": None, "method": "source",
                        "run": f"{PROJECT}:{c['series']}", "about": both[0]})
    return sorted(out, key=lambda r: r["key"])


def starts_of(classes, starts):
    """Rows of starts/: from which second a class is on each of its chapters, where the source says so and has no times of its lines."""
    by_id, out = {c["class_id"]: c for c in classes}, []
    for x in starts:
        c = by_id.get(x["id"])
        at = [{"sid": f"sec:{sec(y['chapter'])}", "s": y["t"]} for y in x["chapters"]]
        if not c or any(a["sid"] not in c["section"] or not 0 <= a["s"] < c["duration_s"] for a in at):
            print(f"::warning::{PROJECT}: the places where the chapters of {x['id']} begin don't fit the class, and are left out")
            continue
        k = R.key(PROJECT, x["id"])
        out.append({"key": k, "qid": f"dr:{k}", "starts": sorted(at, key=lambda a: a["s"]), "method": "source"})
    return sorted(out, key=lambda r: r["key"])


def build(read=lambda path: package.read(PROJECT, path)):
    """(classes for rows.write, series, follow classes, follow visits, the text's id, rows of starts/)."""
    catalog, timings = read("v1/catalog.json"), read("v1/tanya-timings.json")
    if catalog is None:
        raise SystemExit("not fetched: python3 -I linked/scripts/package.py fetch emunas")
    with open(os.path.join(HERE, "..", "data", "chapters_hand.json"), encoding="utf-8") as f:
        hand = json.load(f)["classes"]
    found = series_of(catalog)
    if set(found) != set(SERIES):
        raise SystemExit(f"the source has the series {sorted(found)}, not {sorted(SERIES)}")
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
            on, how = places.sections(given, collections.Counter(r["chapter"] for r in readings))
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
            stays = places.visits(readings, lines)
            if stays:
                c, v = places.follow(f"dr:{R.key(PROJECT, x['id'])}", classes[-1], x["audioUrl"], stays)
                f_classes.append(c)
                f_visits += v
    series = [{"series_id": s, "name": n, "lang": lang, "work": f"work:{WORK}", "sids": ["rebbe:admur_hazaken", "work:tanya", f"work:{WORK}"]} for s, (n, lang) in SERIES.items()]
    return classes, series, f_classes, f_visits, text_id, starts_of(classes, timings.get("starts", []))


def main():
    classes, series, f_classes, f_visits, text_id, starts = build()
    R.write(PROJECT, classes, series)
    rounds = rounds_of(classes)
    R.shards.write_shards(os.path.join(R.ROOT, PROJECT, "data", "rounds"), rounds, "key", built_by=f"{PROJECT}/scripts/build.py")
    at = os.path.join(R.ROOT, PROJECT, "data", "starts")
    shutil.rmtree(at, ignore_errors=True)
    if starts:
        R.shards.write_shards(at, starts, "key", built_by=f"{PROJECT}/scripts/build.py")
    follow_tables.write(PROJECT, "tanya", text_id, f_classes, f_visits)
    hours = sum(c["duration_s"] for c in classes) / 3600
    how = collections.Counter(c["subject_methods"][c["section"][0]] for c in classes)
    print(f"{len(classes)} classes, {hours:.1f} hours; chapters from {dict(how)}; {len(rounds)} in rounds; {len(starts)} say where their chapters begin; {len(f_classes)} classes follow the text, {len(f_visits)} stays")


if __name__ == "__main__":
    main()
