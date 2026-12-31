"""The public build (../docs/format.md section 5): copies an allowed list of fields from the private results into tables the
sites read, after the switches, the flags and the names have been applied. Nothing is copied that is not named here.

    python3 annotations/scripts/public.py                      writes ../data/public/: only what config/release.json allows
    python3 annotations/scripts/public.py --preview <folder>   the same filter for every language, approved or not, for
                                                               looking at pages; never inside a repository

Tables, one file a source (../data/README.md): cards (one row a recording), summaries, questions, outline (one a section),
moments (one a moment), ratings (one a recording that has them); and passages-all, the passages of a maamar with the sections that are on each, from the private
config/passages/. Beside them guides/, the study guides config/release.json names (guide.py). They are not in git: the sites' workflow makes them for each build from the private repository
(../docs/runbook.md), so a text that is taken back is gone at the next deploy. In that workflow nothing this script prints may
reach the log, which is public: the counts tell how much is held, and an error may quote a text.
"""
import argparse
import collections
import glob
import gzip
import json
import os
import re
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import guide as G         # noqa: E402
import names as N         # noqa: E402
import rate               # noqa: E402
import results as R       # noqa: E402
import transcript as T    # noqa: E402  (also puts transcripts/scripts on the path)
import sources            # noqa: E402

CONFIG = os.path.join(HERE, "..", "config")
OUT = os.path.normpath(os.path.join(HERE, "..", "data", "public"))
REBBE = 87                       # unified speaker "The Rebbe": his own farbrengens get a map only
LINE = 2000                      # characters a line
WHOLE = 0.5                      # a flag's public text stands for a section when the flag covers this much of it

KIND = {"intro": ("Introduction", "פתיחה"), "dedication": ("Dedication", "הקדשה"), "logistics": ("Announcements", "הודעות"),
        "reading": ("Reading the text", "קריאה בפנים"), "explanation": ("Explanation", "ביאור"), "discussion": ("Discussion", "דיון"),
        "story": ("A story", "סיפור"), "questions": ("Questions", "שאלות"), "recap": ("Review", "חזרה"), "sicha": ("Sicha", "שיחה"),
        "maamar": ("Maamar", "מאמר"), "niggun": ("Niggun", "ניגון"), "lchaim": ("L'chaim", "לחיים"), "unclear": ("Unclear", "לא ברור")}
# "הרב" is not here: in a mashal it is the teacher, and the next word is a verb. Every row's English side is checked with it.
EN_NAME = re.compile(r"\b(?:Reb|Rabbi|Rav|Rebbetzin|Mr|Mrs|Dr|Harav|R')\.? ((?:[A-Z][\w'’]*[ -]?)+)")
HE_NAME = re.compile(r"(?<![\u05d0-\u05ea])[ולבכשמ]?(?:ר['׳]|מר|גב['׳]|ד[\"״]ר) ([\u05d0-\u05ea\"״'׳]+(?: [\u05d0-\u05ea\"״'׳]+){0,2})")


def config(name):
    return T.read_json(os.path.join(CONFIG, name + ".json"))


def over(a, b):
    return max(0, min(a["e"], b["e"]) - max(a["s"], b["s"]))


def hit(flag, row):
    """The flag's stretch and the row's overlap, or the shorter one is a point inside the other."""
    return over(flag, row) > 0 or row["s"] <= flag["s"] <= row["e"]


class Names:
    """Finds names in public text that are not on the approved lists."""

    def __init__(self, items, allowed):
        self.allowed = allowed
        guess = {m["heard"]: m["guess"] for m in items["mentions"] if m["type"] in ("person", "teacher")}
        heard = {n for m in items["moments"] for n in m["persons"]} | set(guess)
        self.private = {n for n in heard if not N.public(n, allowed, guess.get(n))}
        self.keys = {k for n in self.private for k in (N.key(n), N.key(guess.get(n) or "")) if k}

    def held(self, *texts):
        for text in filter(None, texts):
            words = f" {' '.join(T.norm(text))} "
            if any(f" {k} " in words for k in self.keys):
                return True
            for m in EN_NAME.finditer(text):
                if N.key(re.sub(r"['’]s\b", "", m[1])) not in self.allowed:
                    return True
            for m in HE_NAME.finditer(text):
                w = N.key(m[1]).split()
                if not any(" ".join(w[:n]) in self.allowed for n in range(1, len(w) + 1)):
                    return True
        return False


def pair(row, field):
    return {f"{field}_en": row.get(f"{field}_en"), f"{field}_he": row.get(f"{field}_he")}


def both(row, *fields):
    return [row.get(f"{f}_{x}") for f in fields for x in ("en", "he")]


def neutral(o):
    return {"title_en": KIND[o["kind"]][0], "title_he": KIND[o["kind"]][1], "gist_en": None, "gist_he": None}


def section(o, flags, people, count):
    """One outline section as it may be shown: whole, with a flag's public version, or with only its kind and times."""
    out = {"s": o["s"], "e": o["e"], "kind": o["kind"], **pair(o, "title"), **pair(o, "gist")}
    mine = [f for f in flags if hit(f, o) and (f["level"] == "hold" or "outline" in f["touches"])]
    if mine:
        f = max(mine, key=lambda f: over(f, o))
        fills = len(mine) == 1 and over(f, o) >= WHOLE * (o["e"] - o["s"])
        out.update(neutral(o))
        if fills and f["public_title_en"] and f["public_title_he"]:
            out.update({"title_en": f["public_title_en"], "title_he": f["public_title_he"]})
            if f["level"] == "trim":
                out.update(gist_en=f["public_text_en"], gist_he=f["public_text_he"])
        count["sections " + f["level"]] += 1
    if people.held(*both(out, "title", "gist")):
        out.update(neutral(o))
        count["sections with a name"] += 1
    return out


def moment(m, flags, people, count):
    mine = [f for f in flags if hit(f, m) and (f["level"] == "hold" or "moments" in f["touches"])]
    if any(f["level"] == "hold" for f in mine) or len(mine) > 1:
        count["moments held"] += 1
        return None
    out = {"s": m["s"], "e": m["e"], "kind": m["kind"], **pair(m, "title"), **pair(m, "gist"), **pair(m, "teaches"), **pair(m, "answer"),
           "extent": m.get("extent"), "basis": m.get("basis"), "stands_alone": m["stands_alone"], "hedged": m["hedged"]}
    if mine:
        f = mine[0]
        if not (f["public_title_en"] and f["public_title_he"] and f["public_text_en"] and f["public_text_he"]):
            return None
        out.update(title_en=f["public_title_en"], title_he=f["public_title_he"], gist_en=f["public_text_en"], gist_he=f["public_text_he"],
                   teaches_en=None, teaches_he=None, answer_en=None, answer_he=None)
        count["moments trimmed"] += 1
    if any(n in people.private for n in m["persons"]) or people.held(*both(out, "title", "gist", "teaches", "answer")):
        count["moments with a name"] += 1
        return None
    return out


def card(core, flags, people, count):
    c = core["card"]
    if not c:
        return None
    if any("card" in f["touches"] for f in flags) or people.held(*both(c, "title", "line", "summary")):
        count["cards held"] += 1
        return None
    asks = [{"s": q["s"], **pair(q, "q")} for q in c["questions"]
            if not people.held(*both(q, "q")) and not any(f["s"] <= q["s"] <= f["e"] for f in flags)]
    return {**pair(c, "title"), **pair(c, "line"), **pair(c, "summary"), "questions": asks}


def show(core, items, allowed, rebbe, count):
    """(card or None, outline, moments) as they may be published."""
    if core["quality"]["insufficient"]:
        return None, [], []
    if rebbe or core["recording"]["setting"] == "private_farbrengen":
        # the Rebbe's own voice, or a table that was not public: times and kinds only
        return None, [{"s": o["s"], "e": o["e"], "kind": o["kind"], **neutral(o)} for o in core["outline"]], []
    flags = [f for f in items["flags"] if f["level"] != "note"]
    people = Names(items, allowed)
    return (card(core, flags, people, count), [section(o, flags, people, count) for o in core["outline"]],
            [x for x in (moment(m, flags, people, count) for m in items["moments"]) if x])


def rough(core):
    """The transcript is poor (grade C, or 2 or less of 5 from the reader): the notice on the page says so."""
    return core["made"]["grade"] == "C" or core["quality"]["score"] <= 2


def levels(qid, name, core, noted):
    """The row of the ratings table, in a list: from the result's own reader, else from its notes, else no row."""
    own = core.get("ratings")
    x = own or rate.of(qid, name, noted)
    return [{"qid": qid, **{k: x[k] for k in rate.FIELDS}, "from": "transcript" if own else "notes"}] if x else []


def keep(row, langs):
    """Without the written languages nobody has checked."""
    if isinstance(row, dict):
        return {k: keep(v, langs) for k, v in row.items() if k[-3:] not in ("_en", "_he") or k[-2:] in langs}
    return [keep(x, langs) for x in row] if isinstance(row, list) else row


def passages(repo, shown):
    """Rows of the passages table: each passage of config/passages/, with where its sections start in the recordings of
    `shown` ({qid: outline as published}). A section shown by its kind only is on no passage, and a passage nobody is on is left out."""
    for path in sorted(glob.glob(os.path.join(repo, "config", "passages", "*.json"))):
        p = T.read_json(path)
        at = {x["id"]: [] for x in p["passages"]}
        for qid, starts in sorted(p["places"].items(), key=lambda x: (x[0].split(":")[0], int(x[0].split(":")[1]))):
            for o in shown.get(qid, []):
                on = [place for s, place in starts if s <= o["s"]]
                if on and on[-1] and o["title_en"] != KIND[o["kind"]][0]:
                    at[on[-1]].append([qid, o["s"]])
        for x in p["passages"]:
            if at[x["id"]]:
                yield {"piece": p["piece"], "id": x["id"], **pair(x, "title"), "at": at[x["id"]]}


def write(out, tables):
    """The tables as files, and the name, rows and bytes of each. The same rows give the same bytes."""
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(out)
    files = []
    for (table, src), rows in sorted(tables.items()):
        name = f"{table}-{src}.jsonl.gz"
        data = gzip.compress("".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) + "\n" for r in rows).encode("utf-8"), 9, mtime=0)
        with open(os.path.join(out, name), "wb") as f:
            f.write(data)
        files.append({"file": name, "rows": len(rows), "bytes": len(data)})
    return files


def build(repo, out, release, off, allowed, facts, preview=False):
    count, tables, approvals, shown = collections.Counter(), collections.defaultdict(list), R.approved(repo), {}
    noted = rate.rated(repo)
    qids = sorted((f"{p.split(os.sep)[-3]}:{p.split(os.sep)[-1]}" for p in glob.glob(os.path.join(repo, "results", "*", "*", "*"))),
                  key=lambda q: (q.split(":")[0], int(q.split(":")[1])))
    for qid in qids:
        src = qid.split(":")[0]
        who = facts.get(qid, {})
        if src in off["sources"] or qid in off["recordings"] or who.get("speaker_id") in off["speakers"]:
            count["switched off"] += 1
            continue
        name = R.current(repo, qid, approvals)
        if not name:
            continue
        core, items = R.load(repo, qid, name)
        lang = core["made"]["language"]
        langs = ["en", "he"] if preview else sorted(set(release["approved"].get(lang, [])) | set(release["recordings"].get(qid, [])))
        if not langs:
            count["language not approved"] += 1
            continue
        rebbe = who.get("speaker_id") == REBBE or "genre:rebbe_voice" in who.get("genre", [])
        c, outline, moments = show(core, items, allowed, rebbe, count)
        if not (c or outline or moments):
            continue
        count["recordings"] += 1
        shown[qid] = outline
        rows = [("cards", [{"qid": qid, "lang": lang, "langs": langs, "made": core["made"]["date"][:10], "map": rebbe, "rough": rough(core),
                            "sessions": core["recording"]["sessions"], "sections": len(outline), "moments": len(moments), **{k: v for k, v in (c or {"title_en": None, "title_he": None, "line_en": None, "line_he": None}).items()
                                                                            if k[:-3] in ("title", "line")}}]),
                ("summaries", [{"qid": qid, **pair(c, "summary")}] if c and c["summary_en"] else []),
                ("questions", [{"qid": qid, **q} for q in c["questions"]] if c else []),
                ("ratings", levels(qid, name, core, noted) if c else []),
                ("outline", [{"qid": qid, **o} for o in outline]), ("moments", [{"qid": qid, **m} for m in moments])]
        for table, rs in rows:
            for r in rs:
                r = keep(r, langs)
                if len(json.dumps(r, ensure_ascii=False)) > LINE:
                    raise ValueError(f"{table} {qid}: a row of over {LINE} characters")
                tables[table, src].append(r)
            count[table] += len(rs)
        count[f"recordings in {lang}"] += 1
    for r in passages(repo, shown):
        if len(json.dumps(r, ensure_ascii=False)) > LINE:
            raise ValueError(f"passages {r['piece']} {r['id']}: a row of over {LINE} characters")
        tables["passages", "all"].append(r)
        count["passages"] += 1
    return count, write(out, tables)


def guides(repo, out, names, off):
    """The study guides `names` as they may be published, in out/guides/: (written, what stops the others). One that is switched
    off in config/rights.json is left out and stops nothing, so that taking a guide back never holds up a build."""
    done, stops = [], []
    for gid in names:
        folder = os.path.join(repo, "guides", gid)
        if not os.path.exists(os.path.join(folder, "guide.json")):
            stops.append(f"{gid} is in config/release.json and not in the private repository")
        elif not G.switched_off(T.read_json(os.path.join(folder, "guide.json")), off):
            held = G.publish(folder, os.path.join(out, "guides"))
            stops += held
            done += [] if held else [gid]
    return done, stops


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--repo")
    a.add_argument("--preview", metavar="FOLDER")
    a = a.parse_args()
    out = OUT
    if a.preview:
        out = os.path.abspath(a.preview)
        d = out
        while d != os.path.dirname(d):
            if os.path.exists(os.path.join(d, ".git")):
                sys.exit(f"{out} is inside a repository: a preview holds text nobody has checked")
            d = os.path.dirname(d)
    repo = R.home(a.repo)
    release, off = config("release"), config("rights")["off"]
    count, files = build(repo, out, release, off, N.load(repo), sources.by_qid(), bool(a.preview))
    done, stops = guides(repo, out, release["guides"], off)
    for k, v in sorted(count.items()):
        print(f"{v:8d}  {k}")
    print(f"{sum(f['bytes'] for f in files):,} bytes in {len(files)} files")
    print(f"{len(done)} study guides")
    if stops:
        sys.exit("\n".join(stops))


if __name__ == "__main__":
    main()
