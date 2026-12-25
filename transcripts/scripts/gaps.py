"""Which recordings each pass works on, from committed data. Used by queue_build.py.

Pass 2 (`open_rows`, the first 2 minutes), in this order:
  1. unified/data/transcript_priority rows with need first_2min or first_2min_both, by rank,
     and for first_2min_both each of the row's refs (the other side of the pair);
  2. the channel's and chasidut's gap rows (new recordings only, with audio):
     maamar_no_piece   genre:maamar and no piece
     ls_no_sicha       work:likkutei_sichos and no piece
     no_parsha         a parsha-ordered work (Likkutei Sichos, Torah Or, Likkutei Torah, Chumash) and no parsha
     no_day            genre:farbrengen and no cal
     no_speaker        no unified speaker id
Pass 3 (`full_rows`): transcript_priority by rank (need full first), then every other
recording: the channel and chasidut, the Drive sources (gurari, baras, mgourarie) and zichronos, then HM
and otzer, longest-waiting sites first.

Both leave out what queue_build.live does: files gone from the host, and niggunim (no spoken language).

The route (which ASR model) is the spoken language: the data's own, else this project's pass-1
label (data/lang), else none (the kernel runs LID on the row and transcribes with every
language the LID points to).
"""
import collections
import glob
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import sources  # noqa: E402
from queue_build import done_tasks, live, live_targets, qrow  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
PARSHA_WORKS = {"work:likkutei_sichos", "work:torah_or", "work:likkutei_torah", "work:chumash"}


def pass1_lang():
    """qid -> spoken language from this project's committed pass-1 labels."""
    out = {}
    for f in glob.glob(os.path.join(PROJ, "data", "lang", "*.jsonl")):
        with open(f, encoding="utf-8") as fh:
            for line in fh:
                r = json.loads(line)
                if r.get("spoken_lang"):
                    out[r["qid"]] = r["spoken_lang"]
    return out


def priority():
    rows = []
    for f in glob.glob(os.path.join(sources.ROOT, "unified", "data", "transcript_priority", "*.jsonl")):
        with open(f, encoding="utf-8") as fh:
            rows += [json.loads(x) for x in fh if x.strip()]
    rows.sort(key=lambda r: (r["rank"], r["rid"]))
    return rows


def side_gaps(t):
    if t["src"] not in ("yt", "cn"):
        return []
    g = []
    if "genre:maamar" in t["genre"] and not t["piece"]:
        g.append("maamar_no_piece")
    if "work:likkutei_sichos" in t["work"] and not t["piece"]:
        g.append("ls_no_sicha")
    if set(t["work"]) & PARSHA_WORKS and not t["parsha"]:
        g.append("no_parsha")
    if "genre:farbrengen" in t["genre"] and not t["cal"]:
        g.append("no_day")
    if not t["speaker_id"]:
        g.append("no_speaker")
    return g


def _route(t, p1):
    return t["lang"] or p1.get(t["qid"])


def open_rows():
    by = sources.by_qid()
    p1 = pass1_lang()
    done = done_tasks()
    seen, rows = set(), []

    def add(t, why):
        if t is None or not live([t]) or t["qid"] in seen or "open" in done.get(t["qid"], ()):
            return
        seen.add(t["qid"])
        route = _route(t, p1)
        tasks = ["open"] if route else ["lid", "open"]
        rows.append(qrow(t, tasks, route=route, why=why))

    for p in priority():
        if p["need"] not in ("first_2min", "first_2min_both"):
            continue
        add(by.get(f"rid:{p['rid']}"), f"priority:{p['need']}")
        if p["need"] == "first_2min_both":
            for ref in p.get("refs") or []:
                add(by.get(f"rid:{ref}"), "priority:pair_ref")
    side = [t for t in live_targets() if side_gaps(t)]
    side.sort(key=lambda t: (t["src"] != "yt", t["qid"]))
    for t in side:
        add(t, "gap:" + "+".join(side_gaps(t)))
    return rows


def full_rows():
    by = sources.by_qid()
    p1 = pass1_lang()
    done = done_tasks()
    seen, rows = set(), []
    pr = priority()
    pr.sort(key=lambda r: (r["need"] != "full", r["rank"], r["rid"]))
    for p in pr:
        t = by.get(f"rid:{p['rid']}")
        if not t or not live([t]) or t["qid"] in seen or "full" in done.get(t["qid"], ()):
            continue
        seen.add(t["qid"])
        route = _route(t, p1)
        rows.append(qrow(t, ["full"] if route else ["lid", "full"], route=route, why=f"priority:{p['need']}"))
    order = {"yt": 0, "cn": 1, "gu": 2, "ba": 2, "mg": 2, "zi": 2, "yk": 2, "dr": 2, "hm": 3, "otzer": 4}
    rest = [t for t in live_targets() if t["qid"] not in seen and "full" not in done.get(t["qid"], ())]
    rest.sort(key=lambda t: (order[t["src"]], t["qid"]))
    for t in rest:
        route = _route(t, p1)
        rows.append(qrow(t, ["full"] if route else ["lid", "full"], route=route, why=f"archive:{t['src']}"))
    return rows


if __name__ == "__main__":
    o = open_rows()
    print("open", len(o), round(sum(r["dur"] or 0 for r in o) / 3600), collections.Counter(r["why"].split(":")[0] + ":" + (r["route"] or "?") for r in o))
    c = collections.Counter()
    for r in o:
        if r["why"].startswith("gap:"):
            for g in r["why"][4:].split("+"):
                c[(r["qid"].split(":")[0], g)] += 1
    print(c)
