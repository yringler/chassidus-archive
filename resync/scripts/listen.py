"""New classes and their transcripts: which to transcribe, and what the transcripts say of them (../docs/listen.md).

    python -P resync/scripts/listen.py queue QUEUE.jsonl              # what has no transcript yet, Hebrew and English
    (transcripts/scripts/kaggle_full.py push and collect, then transcripts/scripts/store.py pack and upload)
    python -P resync/scripts/listen.py read QUEUE.jsonl OUT.jsonl     # the sefer, day, parsha, teacher and copies
    python -P resync/scripts/listen.py measure N OUT.jsonl            # the sefer rule on N classes whose sefer is known

`read` files nothing. It writes what each class's own words say beside what the catalog says, with a `why` for every line that
someone should decide on. No language model is used: every part is a rule that another project has and tests:

  sefer     texts/scripts/follow_build.py: the printed words the class reads, second by second. Every sefer is tried and the
            catalog's answer is not given to it, so it can fill a gap and also disagree
  opening   transcripts/scripts/rule_*.py: the day, parsha, teacher, maamar and Likkutei Sichos volume said in the first 2 minutes
  copies    transcripts/scripts/vast/same_talk.py, against the recordings that could be the same (`candidates`)
"""
import argparse
import collections
import concurrent.futures
import json
import os
import random
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path[:0] = [os.path.join(ROOT, *p) for p in (("transcripts", "scripts", "vast"), ("transcripts", "scripts"), ("texts", "scripts"),
                                               ("annotations", "scripts"))]
import bulk_queue             # noqa: E402
import same_talk              # noqa: E402
import sources                # noqa: E402

LANGS = ("he", "en")          # the owner, 2026-12-23 and 2026-12-30: no new Yiddish transcripts
NO_TEXT = os.path.join(HERE, "..", "data", "no_text.json")
CACHE = os.path.join(os.path.expanduser("~"), ".same-talk")
SCORE, READS, AHEAD = 80, 30, 2         # a sefer is named from a reading this sure, this many seconds in all, and this many times the next sefer's
NEAR_S, PIECE_S, MOST = 180, 1200, 200       # candidates for a copy: how near in length, and how many
TITLE = re.compile(r"[\u05d0-\u05eaA-Za-z]{2,}")


# ---------------------------------------------------------------- queue
def settled():
    return sources.jsonl("transcripts/data/settled_language.jsonl")


def queue():
    """The rows to transcribe. One whose language is not known is heard by the Hebrew model alone: it settles whether the class is
    in Hebrew (transcripts/docs/language.md "Settled", step Words), and a Yiddish class is not transcribed in Yiddish."""
    with open(NO_TEXT, encoding="utf-8") as f:
        skip = json.load(f)["recordings"]
    fixed = {r["qid"]: r["spoken_lang"] for r in settled() if r.get("replace")}      # `missing` still has the detectors' label of these
    out = []
    for r in bulk_queue.missing(LANGS):
        lang = fixed.get(r["qid"], r["lang"])
        if r["qid"] in skip or lang and (lang not in LANGS or lang in r["had"]):
            continue
        models = [lang or "he"]
        out.append({**{k: r[k] for k in ("qid", "url", "ext", "dur", "bytes")}, "models": models})
    return out


# ---------------------------------------------------------------- the sefer
_books = {}


def sefer(doc, lang):
    """[{book, sec, s, score}] of each sefer read from surely, most seconds first. `sec` is the chapter most is read from."""
    import books
    import follow_build as F
    if lang not in F.F.DROP:
        return []
    out = []
    for name, cls in books.BOOKS.items():
        if (name, lang) not in _books:
            b = cls()
            try:
                _books[name, lang] = F.Book(b, lang) if b.chapters() else None
            except FileNotFoundError:
                raise SystemExit(f"the text of {name} is not here: run `npm run fetch:texts` in sites/ first")
        m = _books[name, lang]
        if not m:
            continue
        texts = {(f"{x['work']}:{x['section']}", x["p"]): x["text"] for ps in m.chapters.values() for x in ps}
        long, best = collections.Counter(), collections.Counter()
        for v in F.moves(F.lasting(m.place(doc, []), texts), lang, m.sure):
            if v["sure"]:
                long[v["sec"]] += F.seconds([v])
                best[v["sec"]] = max(best[v["sec"]], v["score"])
        if long:
            sec = max(long, key=lambda k: (long[k], k))
            out.append({"book": name, "sec": sec, "s": round(sum(long.values())), "sec_s": round(long[sec]), "score": round(max(best.values()))})
    return sorted(out, key=lambda x: (-x["s"], x["book"]))


def named(found):
    """The sefer the class is on, or None: read from surely, and far more than any other."""
    if not found or found[0]["score"] < SCORE or found[0]["s"] < READS:
        return None
    return None if len(found) > 1 and found[0]["s"] < AHEAD * found[1]["s"] else found[0]


# ---------------------------------------------------------------- the opening
def opening(doc, t):
    import outputs
    import rule_day
    import rule_ls
    import rule_parsha
    import rule_piece
    import rule_speaker
    text = " ".join(s[2] for s in doc["segments"] if s[0] < 120 and s[5] <= outputs.MAX_CR)
    rules = {"day": rule_day.decide(text), "parsha": rule_parsha.decide(text), "speaker": rule_speaker.decide(text),
             "ls": rule_ls.decide(text, "work:likkutei_sichos" in t["work"]), "piece": rule_piece.decide(text, work=t["work"])}
    return {k: v for k, v in rules.items() if v}


# ---------------------------------------------------------------- copies
def words(title):
    return set(TITLE.findall(title or ""))


def candidates(t, pool, have, sec=None):
    """The recordings `t` could be a copy of, likeliest first: the teacher's own of about its length, on its maamar or chapter or
    with its title; and any teacher's of its very length. A copy's length is often half a minute to a minute and a half off (a cut
    start, a trailer), and its title says nothing, so the teacher's own are all taken by nearness. Only those with a transcript by a model that also heard `t`."""
    mine, d, out = words(t["title"]), t["dur"] or 0, []
    at = set(t["section"]) | ({"sec:" + sec.split("/")[0]} if sec else set())
    for o in pool:
        if o["qid"] == t["qid"] or not have[t["qid"]].keys() & have.get(o["qid"], {}).keys():
            continue
        off = abs((o["dur"] or 0) - d)
        teacher = t["speaker_id"] is None or o["speaker_id"] is None or o["speaker_id"] == t["speaker_id"]
        his = words(o["title"])
        alike = len(mine & his) / max(1, len(mine | his))
        same_place = bool(set(t["piece"]) & set(o["piece"])) or bool(at & set(o["section"]))
        points = 3 * max(0, 1 - off / NEAR_S) + (2 if same_place else 0) + 3 * alike
        if off <= 2 or (teacher and (off <= NEAR_S or same_place and off <= PIECE_S or alike >= 0.6)):
            out.append((-points, off, o["qid"]))
    return [q for _, _, q in sorted(out)[:MOST]]


# ---------------------------------------------------------------- read
def choose(rows, lang):
    """The transcript to read of a recording's: its own language's, else the Hebrew model's."""
    return rows.get(lang) or rows.get("he") or next(iter(rows.values()))


def fetch(rows):
    """Every transcript once, before several processes read them."""
    os.makedirs(CACHE, exist_ok=True)
    with concurrent.futures.ThreadPoolExecutor(12) as ex:
        list(ex.map(lambda r: same_talk.read(r, CACHE), {r["sha256"]: r for r in rows}.values()))


def one(job):
    t, row, lang = job
    doc = same_talk.read(row, CACHE)
    found = sefer(doc, row["lang"])
    # another language's model writes words that were not said: enough to place a long reading, not one spoken phrase
    return t["qid"], found, opening(doc, t) if row["lang"] == lang else {}


def said(t, found, facts):
    """The lines somebody should look at: what the words say and the catalog lacks, or says otherwise."""
    out, s = [], named(found)
    if s:
        here = {w.split("/")[0] for w in t["work"]}
        if f"work:{s['book']}" not in here:
            out.append(("sefer_fills" if not here else "sefer_differs") + f": reads {s['book']} {s['sec']} for {s['s']} s; catalog {sorted(here) or 'none'}")
        elif s["sec_s"] >= READS and not {"sec:" + s["sec"], "sec:" + s["sec"].split("/")[0]} & set(t["section"]):
            out.append(f"chapter_{'differs' if t['section'] else 'fills'}: reads {s['sec']} for {s['sec_s']} s; catalog {t['section'] or 'none'}")
    for k, have, key in (("day", t["cal"], "cal"), ("parsha", t["parsha"], "parsha"), ("speaker", t["speaker_id"], "speaker_id"), ("piece", t["piece"], "piece_sid")):
        f = facts.get(k)
        if f and f.get(key) and (f.get("conf") or "high") == "high" and not have:
            out.append(f"{k}_fills: {json.dumps(f, ensure_ascii=False)[:200]}")
    return out


def targets():
    return {t["qid"]: t for t in sources.targets() if not t.get("gone") and not t["niggun"]}


def read(qids):
    ts, have = targets(), same_talk.transcripts()
    todo = [ts[q] for q in qids if q in ts and have.get(q)]
    jobs = [(t, choose(have[t["qid"]], t["lang"]), t["lang"]) for t in todo]
    fetch([j[1] for j in jobs])
    with concurrent.futures.ProcessPoolExecutor(os.cpu_count()) as ex:
        heard = {q: (s, o) for q, s, o in ex.map(one, jobs)}
        pairs = []
        for t in todo:
            s = named(heard[t["qid"]][0])
            pairs += [{"a": t["qid"], "b": q} for q in candidates(t, ts.values(), have, s and s["sec"])]
        fetch([have[q][x] for p in pairs for q in p.values() for x in have[p["a"]].keys() & have[p["b"]].keys()])
        res = list(ex.map(same_talk.one, [(p, have[p["a"]], have[p["b"]], CACHE) for p in pairs], chunksize=4))
    copies = collections.defaultdict(list)
    for r in res:
        if r["verdict"] in ("same", "inside", "longer", "overlap"):
            copies[r["a"]].append({k: r[k] for k in ("b", "verdict", "found_a", "found_b", "own_a_s", "own_b_s", "lang")})
    tried = collections.Counter(p["a"] for p in pairs)
    out = []
    for t in todo:
        found, facts = heard[t["qid"]]
        c = sorted(copies[t["qid"]], key=lambda r: (-r["found_a"] - r["found_b"], r["b"]))
        out.append({"qid": t["qid"], "title": t["title"], "speaker_id": t["speaker_id"], "read_by": choose(have[t["qid"]], t["lang"])["lang"],
                    "why": [f"copy_{x['verdict']}: {x['b']}" for x in c] + said(t, found, facts),
                    "catalog": {k: t[k] for k in ("work", "section", "piece", "parsha", "cal")}, "sefer": found[:3], "opening": facts, "copies": c, "compared": tried[t["qid"]]})
    lost = [q for q in qids if q not in {t["qid"] for t in todo}]
    return out, lost


def write(path, rows):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False, separators=(",", ":")) + "\n")


def measure(n, seed=1):
    """Classes in Hebrew that the catalogs file under one sefer: half of the ones follow.py has a text of, half of others."""
    import books
    ts, have = targets(), same_talk.transcripts()
    known = {f"work:{b}" for b in books.BOOKS}
    pool = [t for t in ts.values() if "he" in have.get(t["qid"], {}) and t["lang"] == "he" and (t["dur"] or 0) > 600 and len({w.split("/")[0] for w in t["work"]}) == 1]
    rnd, out = random.Random(seed), []
    groups = collections.defaultdict(list)
    for t in sorted(pool, key=lambda t: t["qid"]):
        w = t["work"][0].split("/")[0]
        groups[w if w in known else "other"].append(t)
    for w, g in sorted(groups.items()):
        out += rnd.sample(g, min(len(g), n // 2 if w == "other" else max(1, n // 2 // (len(groups) - 1))))
    fetch([have[t["qid"]]["he"] for t in out])
    with concurrent.futures.ProcessPoolExecutor(os.cpu_count()) as ex:
        got = {q: s for q, s, _ in ex.map(one, [(t, have[t["qid"]]["he"], "he") for t in out])}
    rows, tally = [], collections.Counter()
    for t in out:
        s, w = named(got[t["qid"]]), t["work"][0].split("/")[0]
        kind = "on a sefer with a text" if w in known else "on another"
        tally[kind, "none" if not s else "agrees" if "work:" + s["book"] == w else "differs"] += 1
        rows.append({"qid": t["qid"], "title": t["title"], "work": w, "sefer": got[t["qid"]][:3], "named": s and s["book"]})
    print(dict(tally))
    return rows


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["queue", "read", "measure"])
    ap.add_argument("what")
    ap.add_argument("out", nargs="?")
    a = ap.parse_args()
    if a.cmd == "queue":
        rows = queue()
        write(a.what, rows)
        h = sum((r["dur"] or 0) * len(r["models"]) for r in rows) / 3600
        print(f"{len(rows)} recordings, {h:.1f} hours to transcribe, about {h / 80 + 0.2:.1f} hours of Kaggle quota")
        return
    if a.cmd == "measure":
        return write(a.out, measure(int(a.what)))
    with open(a.what, encoding="utf-8") as f:
        qids = [json.loads(x)["qid"] for x in f]
    rows, lost = read(qids)
    write(a.out, rows)
    print(f"{len(rows)} read, {sum(bool(r['why']) for r in rows)} to look at, {sum(bool(r['copies']) for r in rows)} with a copy")
    for r in rows:
        for w in r["why"]:
            print(f"  {r['qid']}  {w}  | {(r['title'] or '')[:70]}")
    if lost:
        print("no transcript:", " ".join(lost))


if __name__ == "__main__":
    main()
