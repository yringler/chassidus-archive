"""The classes of shaarhayichudresources.com as archive rows: ../data/ from what the site serves (../source.json, ../docs/ingest.md).

    python3 -I linked/scripts/package.py fetch shaarhayichud
    python3 -I shaarhayichud/scripts/build.py
    python3 -I shaarhayichud/scripts/test_build.py

The source has no field for a class's chapter: it is in the headings the class is under, read by `chapters` here and nowhere else, and
corrected by the source's own timings.
"""
import collections
import os
import re
import sys
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "linked", "scripts"))
import follow_tables          # noqa: E402
import package                # noqa: E402
import places                 # noqa: E402
import rows as R              # noqa: E402
sys.path.insert(0, HERE)
import text as T              # noqa: E402

PROJECT = "shaarhayichud"
SEFER, KUNTRES = f"work:{T.BOOK}", "work:kuntresim/inyana_shel_toras_hachassidus"
WALTERS, MARKEL = 30032, 30033          # unified: drives 32 and 33 (drive-sync/data/new_speakers.json)
SITE = "https://www.shaarhayichudresources.com"
# The source's series that are taken, by its permanent id. Not taken: `hidden` ones (75, the unedited copies of chapters 1 to 10), and 73, the
# unedited copies of 102. `round`: which of his two times through a chapter a class is from, on the chapters that have both.
SERIES = {
    "0": {"name": "Shaar HaYichud", "speaker": WALTERS, "work": SEFER, "round": ("full", 2, "Full series", "הסדרה המלאה")},
    "127": {"name": "Shaar HaYichud: Original Series", "speaker": WALTERS, "work": SEFER, "round": ("original", 1, "Original Series", "הסדרה המקורית")},
    "102": {"name": "On the Essence of Chassidus", "speaker": WALTERS, "work": KUNTRES},
    "37": {"name": "Shaar HaYichud (Advanced)", "speaker": MARKEL, "work": SEFER},
}
NOT_TAKEN = {"73": "the unedited copies of 102", "75": "hidden in the source"}
SIDS = {SEFER: {"rebbe:admur_haemtzai": "work_rebbe", SEFER: "source"}, KUNTRES: {"rebbe:rebbe": "work_rebbe", "work:kuntresim": "work_parent", KUNTRES: "source"}}
# A class that is on neither sefer, by hand. The class itself says at its beginning: a maamar of the Rebbe from Maamarim Melukat, said on a
# Tisha B'Av that was put off (5724).
MAAMAR = "Walters 2020 Edited/Maamar Keitz Sam LaChoshech.mp3"
OF_MAAMAR = {
    "rebbe": ["rebbe:rebbe"], "work": ["work:sefer_hamaamarim_melukat"], "section": ["sec:sefer_hamaamarim_melukat:v4"], "year": ["year:5724"],
    "genre": ["genre:maamar"], "piece": ["piece:rebbe:5724:קץ_שם_לחושך"],
}


def chapters(heading):
    """The chapters a heading names: "End Chapter 29 and 30" -> [29, 30]; "ch 06 07 and 08" -> [6, 7, 8]; none for a group of many
    ("Part 2: Chapters 1-4", "Chapters 34 to End")."""
    m = re.search(r"\bch(?:apters?)?\s+((?:\d+)(?:(?:\s+and\s+|\s+)(?:chapter\s+)?\d+)*)(?!\d)(\s*-|\s+to\b)?", heading, re.I)
    return [int(n) for n in re.findall(r"\d+", m[1])] if m and not m[2] else []


def several(ns):
    return f"Chapter {ns[0]}" if len(ns) == 1 else f"Chapters {', '.join(map(str, ns[:-1]))} and {ns[-1]}"


def title(headings, own):
    """(the class's name, its chapters), from the headings it is under in the source, outermost first, and its own title there, which is often
    only "Part 3". The nearest that names a chapter counts."""
    own = own.rstrip(".")
    on = chapters(own)
    if on:
        return (several(on) if re.match(r"ch\b", own, re.I) else own), on
    for h in reversed(headings):
        on = chapters(h)
        if on:
            return f"{h}, {own}", on
    near = [h for h in headings if not re.search(r"\bChapters?\b", h)]          # a group of chapters says nothing about a class that is on none
    return (f"{near[-1]}{', ' if re.match(r'Part ', own) else ': '}{own}" if near else own), []


def classes_of(node, path=()):
    for x in node["items"]:
        if x["type"] == "lecture":
            yield path, x
        else:
            yield from classes_of(x, (*path, x["title"]))


def urlize(s):
    """Hugo's, for the names the source has: its pages are made with it."""
    s = re.sub(r"[^\w\s./\\#+~@%-]", "", s).strip().lower()
    return urllib.parse.quote(re.sub(r"\s*-\s*|\s+", "-", s), safe="/.~+@%-_")


def page(series, path, class_id):
    """The class's place on the source's site (its layouts/partials/audio/lectures.html): the page of its part, at the class."""
    part = f"{urlize(path[0])}/" if path else ""
    return f"{SITE}/classes/{urlize(series)}/{part}#class-{urlize(class_id)}"


def readings(read):
    """{class id: [{line, t, end, chapter}] in the order of the class}, from the source's alignments of its classes with the text."""
    out = collections.defaultdict(list)
    for n in range(1, T.CHAPTERS + 1):
        a = read(f"v1/alignments/chapters/chapter_{n:02d}.json")
        if a is None:
            raise SystemExit(f"no timings for chapter {n}")
        for line in a["lines"]:
            for r in line["refs"]:
                out[a["lectures"][r["lecture"]]["id"]].append({"line": line["lineId"], "t": round(r["startSeconds"], 1), "end": round(r["endSeconds"], 1), "chapter": n})
    return {k: sorted(v, key=lambda r: (r["t"], r["end"])) for k, v in out.items()}


def build(read=lambda path: package.read(PROJECT, path)):
    """(classes for rows.write, series, rounds, follow classes, follow visits, the text's id)."""
    catalog = read("v1/catalog.json")
    if catalog is None:
        raise SystemExit(f"not fetched: python3 -I linked/scripts/package.py fetch {PROJECT}")
    have = {s["id"]: s for s in catalog["series"]}
    gone = sorted(set(SERIES) - set(have))
    if gone:
        raise SystemExit(f"the source no longer has the series {gone}, and its ids are permanent")
    # The source is read as it is today, so a change there must not stop every deploy here: these are left out, and said.
    for i in sorted(set(have) - set(SERIES) - set(NOT_TAKEN)):
        if not have[i].get("hidden"):
            print(f"::warning::{PROJECT}: the series {i} ({have[i]['title']}) is new and left out: add it to SERIES or NOT_TAKEN in shaarhayichud/scripts/build.py")
    taken = {i: s for i, s in SERIES.items() if not have[i].get("hidden")}
    for i in sorted(set(SERIES) - set(taken)):
        print(f"::warning::{PROJECT}: the source hides the series {i} now, so it is left out")
    text = T.rows(read)
    size = collections.Counter(r["section"] for r in text)
    lines = {r["id"]: (f"{T.BOOK}:{r['section']}", r["p"], len(r["text"])) for r in text}
    times = readings(read)
    classes, rounds, f_classes, f_visits = [], [], [], []
    for sid, s in taken.items():
        for pos, (path, x) in enumerate(classes_of(have[sid]), 1):
            name, given = title(path, x["title"])
            row = {"class_id": x["id"], "url": x["url"], "page": page(have[sid]["title"], path, x["id"]), "series": sid, "title": name, "title_method": "series_and_title",
                   "unified_speaker_id": s["speaker"], "series_pos": pos, "spoken_lang": "en", "spoken_lang_method": "source", "duration_s": round(x["durationSeconds"]),
                   "audio_mime": x["mediaType"]}
            if x["id"] == MAAMAR:
                classes.append({**row, "title": "Maamar Keitz Sam LaChoshech, 5724", "title_method": "hand", "series": None, "series_pos": None, **OF_MAAMAR,
                                "subject_methods": {k: "hand" for v in OF_MAAMAR.values() for k in v}})
                continue
            got = times.get(x["id"], []) if s["work"] == SEFER else []
            on, how = places.sections(given, collections.Counter(r["chapter"] for r in got))
            fixed = SIDS[s["work"]]
            at = [f"sec:{s['work'].removeprefix('work:')}:{c}" for c in on]
            part = re.fullmatch(r"Part (\d+)", x["title"])
            classes.append({**row, "rebbe": [k for k in fixed if k.startswith("rebbe:")], "work": [k for k in fixed if k.startswith("work:")], "section": at,
                            "subject_methods": {**fixed, **{k: how for k in at}},
                            **({"part_no": int(part[1]), "part_no_method": "title_part_word"} if part else {})})
            stays = places.visits(got, lines)
            if stays:
                c, v = places.follow(f"dr:{R.key(PROJECT, x['id'])}", classes[-1], x["url"], stays)
                f_classes.append(c)
                f_visits += v
    twice = {c for r in classes if r["series"] == "127" for c in r["section"]}
    for r in classes:
        mark, both = SERIES.get(r["series"], {}).get("round"), [c for c in r["section"] if c in twice]
        if mark and both:
            k = R.key(PROJECT, r["class_id"])
            rounds.append({"key": k, "qid": f"dr:{k}", "round": mark[0], "he": mark[3], "en": mark[2], "no": None, "ord": mark[1], "year": None, "method": "source",
                           "run": f"{PROJECT}:{r['series']}", "about": both[0]})
    series = [{"series_id": i, "name": s["name"], "lang": "en", "work": s["work"], "sids": sorted(SIDS[s["work"]])} for i, s in taken.items()]
    assert len(size) == T.CHAPTERS
    return classes, series, rounds, f_classes, f_visits, T.books.text_id(text)


def main():
    classes, series, rounds, f_classes, f_visits, text_id = build()
    R.write(PROJECT, classes, series)
    R.shards.write_shards(os.path.join(R.ROOT, PROJECT, "data", "rounds"), sorted(rounds, key=lambda r: r["key"]), "key", built_by=f"{PROJECT}/scripts/build.py")
    follow_tables.write(PROJECT, T.BOOK, text_id, f_classes, f_visits)
    how = collections.Counter(c["subject_methods"][c["section"][0]] if c["section"] else "no chapter" for c in classes)
    print(f"{len(classes)} classes, {sum(c['duration_s'] for c in classes) / 3600:.1f} hours; chapters from {dict(how)}; {len(rounds)} in rounds; "
          f"{len(f_classes)} classes follow the text, {len(f_visits)} stays")


if __name__ == "__main__":
    main()
