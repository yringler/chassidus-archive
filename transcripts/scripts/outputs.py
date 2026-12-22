"""Read the collected kernel outputs (transcripts/raw/out/<run>/**/<run>.jsonl) into one record per row.

merged() -> {qid: {"qid", "runs": [...], "lid": [...clips...] (latest run whose windows were read
                   by ECAPA + Whisper turbo/small), "lid3": [...] (latest run whose windows were read by
                   Whisper large-v3: the third vote, from 2026-12-22), "lid_by_run": {run: [...]},
                   "asr": [...] (every opening and full transcript, newest first per model and kind)}}
Rows that only carry an error are kept under "errors".
"""
import glob
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), "raw", "out")


def files():
    fs = glob.glob(os.path.join(OUT, "*", "**", "*.jsonl"), recursive=True)
    return sorted(f for f in fs if not f.endswith(".log"))


def merged(skip_runs=()):
    recs = {}
    for f in files():
        run = os.path.relpath(f, OUT).split(os.sep)[0]
        if run in skip_runs:
            continue
        with open(f, encoding="utf-8") as fh:
            for line in fh:
                try:
                    o = json.loads(line)
                except ValueError:
                    continue
                r = recs.setdefault(o["qid"], {"qid": o["qid"], "runs": [], "lid": None, "lid3": None,
                                               "lid_by_run": {}, "asr": [], "errors": []})
                r["runs"].append(run)
                if o.get("err"):
                    r["errors"].append(o["err"])
                    continue
                if o.get("lid"):
                    r["lid_by_run"][run] = o["lid"]
                    if any((c.get("whisper") or {}).get("model") == "large-v3" for c in o["lid"]):
                        r["lid3"] = o["lid"]          # a third-vote run (cal2, third-*)
                    else:
                        r["lid"] = o["lid"]
                    if any("large-v3" in (c.get("wlid") or {}) for c in o["lid"]):
                        r["lid3"] = [dict(c, whisper=c["wlid"]["large-v3"]) for c in o["lid"]
                                     if "large-v3" in (c.get("wlid") or {})]
                for a in o.get("asr") or []:
                    a = dict(a)
                    a["run"] = run
                    a["kind"] = "full" if a.get("len", 0) > 300 else "open"
                    r["asr"].append(a)
    return recs


MAX_CR = 2.4  # a segment above this compression ratio is a runaway loop (bakeoff.md) and is not read


def opening(a, seconds=120):
    """The text of a transcript's first `seconds` from its start, without looping segments."""
    segs = a.get("segs") or []
    if not segs:
        return a.get("text") or ""
    t0 = a.get("start", 0) or 0
    return " ".join(s[5] for s in segs if s[0] - t0 < seconds and s[4] <= MAX_CR)
