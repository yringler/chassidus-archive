"""Write the Kaggle work lists (queues) from committed data: ids, audio URLs and the clip plan only.

    python -P transcripts/scripts/queue_build.py bakeoff            # pass 0
    python -P transcripts/scripts/queue_build.py lid  [--batch N]   # pass 1
    python -P transcripts/scripts/queue_build.py open [--batch N]   # pass 2
    python -P transcripts/scripts/queue_build.py full [--batch N]   # pass 3

Each writes transcripts/raw/kaggle/dataset/queue-<run>.jsonl (the folder that goes up as the
private dataset) and transcripts/raw/queues/<run>.meta.json (why each row is in it). A row
already answered in transcripts/raw/out/ for the same task is left out, so rerunning a
command continues where the last run stopped.
"""
import argparse
import collections
import glob
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))
import sources  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
DATASET = os.path.join(PROJ, "raw", "kaggle", "dataset")
QMETA = os.path.join(PROJ, "raw", "queues")
OUT = os.path.join(PROJ, "raw", "out")

KNOWN_PIECE = {"dibur_year", "hemshech", "chabadorg_toc_parsha", "chabadorg_title_year", "cl_opening_year",
               "hm_label", "ls_sicha", "title", "chabadorg_translit_year"}
STATED_LANG = {"otzer_lang", "hm_library_en", "otzer_match"}
# Sites that need a language first (transcripts-models.md pass 1 order), by unified speaker id
# where known; the rest of the channel and chasidut follow, then HM and otzer.


def qrow(t, tasks, route=None, models=None, why=None, open_s=None):
    r = {"qid": t["qid"], "url": t["url"], "dur": t["dur"], "bytes": t["bytes"], "ext": t["ext"],
         "tasks": tasks, "route": route}
    if models:
        r["models"] = models
    if open_s:
        r["open_s"] = open_s
    if why:
        r["why"] = why
    return r


def done_tasks():
    """qid -> set of tasks with an answer (no error) in any collected output."""
    d = collections.defaultdict(set)
    for f in glob.glob(os.path.join(OUT, "*", "*.jsonl")):
        with open(f, encoding="utf-8") as fh:
            for line in fh:
                try:
                    o = json.loads(line)
                except ValueError:
                    continue
                if o.get("err"):
                    continue
                if o.get("lid"):
                    d[o["qid"]].add("lid")
                for a in o.get("asr") or []:
                    d[o["qid"]].add("full" if a.get("start", 0) == 0 and a.get("full") else "open")
                    if a.get("len", 0) > 600:
                        d[o["qid"]].add("full")
    return d


def write(run, rows):
    os.makedirs(DATASET, exist_ok=True)
    os.makedirs(QMETA, exist_ok=True)
    with open(os.path.join(DATASET, f"queue-{run}.jsonl"), "w", encoding="utf-8", newline="\n") as f:
        for r in rows:
            r = {k: v for k, v in r.items() if k != "why"}
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    meta = {"run": run, "rows": len(rows),
            "why": collections.Counter(r.get("why", "") for r in rows),
            "tasks": collections.Counter("+".join(r["tasks"]) for r in rows),
            "audio_h": round(sum((r["dur"] or 0) for r in rows) / 3600, 1),
            "qids": {r["qid"]: r.get("why") for r in rows}}
    with open(os.path.join(QMETA, f"{run}.meta.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(meta, f, ensure_ascii=False, indent=0)
    print(run, {k: v for k, v in meta.items() if k != "qids"})


# ---------- pass 0 ----------

def bakeoff(seed=20261221):
    """60 two-minute clips with a stated language (20 he, 20 yi, 20 en) and a known answer
    (piece, parsha, day or section), at most 2 per speaker and first parts only; every clip run
    through every ASR model. Plus 300 LID-only rows with a stated language (100 per language,
    at most 6 per speaker), and 30 channel / chasidut farbrengens (LID + he and yi openings)."""
    rng = random.Random(seed)
    ts = [t for t in sources.targets() if t["src"] in ("hm", "otzer") and t["lang_method"] in STATED_LANG
          and (t["dur"] or 0) >= 300 and t["ext"] == "mp3" and (t["part_no"] in (None, 1))]
    rng.shuffle(ts)
    picked, rows = set(), []
    for lang in ("he", "yi", "en"):
        per_spk = collections.Counter()
        quota = [("piece", 8), ("parsha", 6), ("cal", 3), ("section", 3)]
        for kind, n in quota:
            got = 0
            for t in ts:
                if got >= n:
                    break
                if t["lang"] != lang or t["qid"] in picked or per_spk[t["speaker_id"]] >= 2:
                    continue
                ok = {"piece": bool(t["piece"]) and t["piece_method"] in KNOWN_PIECE,
                      "parsha": bool(t["parsha"]) and not t["piece"],
                      "cal": bool(t["cal"]) and not t["piece"] and not t["parsha"],
                      "section": bool(t["section"]) and not t["piece"] and not t["parsha"]}[kind]
                if not ok:
                    continue
                picked.add(t["qid"])
                per_spk[t["speaker_id"]] += 1
                got += 1
                models = ["he-turbo", "yi-turbo", "en-turbo"] + (["he-large"] if lang == "he" else [])
                rows.append(qrow(t, ["lid", "open"], models=models, why=f"bake:{lang}:{kind}"))
    for lang in ("he", "yi", "en"):
        per_spk = collections.Counter()
        got = 0
        for t in ts:
            if got >= 100:
                break
            if t["lang"] != lang or t["qid"] in picked or per_spk[t["speaker_id"]] >= 6:
                continue
            picked.add(t["qid"])
            per_spk[t["speaker_id"]] += 1
            got += 1
            rows.append(qrow(t, ["lid"], why=f"cal:{lang}"))
    fb = [t for t in sources.targets() if t["src"] in ("yt", "cn") and "genre:farbrengen" in t["genre"]
          and t["ext"] == "mp3" and (t["dur"] or 0) >= 600]
    rng.shuffle(fb)
    for t in fb[:30]:
        rows.append(qrow(t, ["lid", "open"], models=["he-turbo", "yi-turbo"], why=f"farb:{t['lang']}"))
    write("bakeoff", rows)


# ---------- pass 1 ----------

LID_ORDER_SPEAKERS = []  # filled from the mini-site speakers when known


def lid_rows(srcs=None, only_missing=False, exclude_runs=()):
    """Pass 1: every recording of the given sources (all when None), the ones with no language
    in the data first. A row with an LID answer in any collected output is left out; so is a row
    queued in one of exclude_runs (a run still going on the other lane)."""
    done = done_tasks()
    queued = set()
    for r in exclude_runs:
        mp = os.path.join(QMETA, f"{r}.meta.json")
        if os.path.exists(mp):
            queued |= set(json.load(open(mp, encoding="utf-8"))["qids"])
    ts = [t for t in sources.targets() if (srcs is None or t["src"] in srcs) and (not only_missing or not t["lang"])
          and "lid" not in done.get(t["qid"], ()) and t["qid"] not in queued]
    order = {"yt": 0, "cn": 1, "gu": 2, "ba": 3, "mg": 4, "zi": 5, "otzer": 6, "hm": 7}
    ts.sort(key=lambda t: (bool(t["lang"]), order[t["src"]], str(t["speaker_id"]), str(t["series_id"]), t["qid"]))
    return [qrow(t, ["lid"], why=f"lid:{t['src']}:{'has' if t['lang'] else 'none'}") for t in ts]


def tiebreak_rows():
    """Rows with LID windows that rule_lang leaves open and no transcript yet (the CPU lane's;
    the GPU lane does its own tie-break inline)."""
    import outputs
    import rule_lang
    by = sources.by_qid()
    rows = []
    for q, r in outputs.merged(skip_runs=("smoke",)).items():
        if q not in by or not r.get("lid") or r["asr"]:
            continue
        if rule_lang.decide(r)["spoken_lang"] is None:
            rows.append(qrow(by[q], ["tb"], why=f"tb:{by[q]['src']}"))
    rows.sort(key=lambda x: x["qid"])
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("what", choices=["bakeoff", "lid", "tiebreak", "open", "full"])
    ap.add_argument("--run")
    ap.add_argument("--limit", type=int)
    ap.add_argument("--srcs", help="comma-separated sources (hm,otzer,yt,cn,gu,ba,mg,zi)")
    ap.add_argument("--only-missing", action="store_true")
    ap.add_argument("--exclude-runs", default="", help="comma-separated runs whose queued rows to skip")
    a = ap.parse_args()
    if a.what == "bakeoff":
        bakeoff()
    elif a.what == "tiebreak":
        write(a.run or "tb", tiebreak_rows())
    elif a.what == "lid":
        rows = lid_rows(set(a.srcs.split(",")) if a.srcs else None, a.only_missing,
                        [x for x in a.exclude_runs.split(",") if x])
        if a.limit:
            rows = rows[: a.limit]
        write(a.run or "lid", rows)
    else:
        import gaps
        rows = gaps.open_rows() if a.what == "open" else gaps.full_rows()
        if a.limit:
            rows = rows[: a.limit]
        write(a.run or a.what, rows)


if __name__ == "__main__":
    main()
