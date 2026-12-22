"""Compare the language detectors on the cal2 run: Whisper large-v3, Whisper large-v3-turbo,
Whisper small, VoxLingua107 ECAPA, and the combined rules, per window and per row.

    python -P transcripts/scripts/cal2_eval.py

Known language: the source's stated one (see queue_build.cal2). Writes raw/cal2_eval.json.
"""
import collections
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import outputs  # noqa: E402
import rule_lang  # noqa: E402
import sources  # noqa: E402

PROJ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def det(c, name):
    if name == "ecapa":
        return (c.get("ecapa") or {}).get("p")
    if (c.get("whisper") or {}).get("model") == name:
        return c["whisper"]["p"]
    return ((c.get("wlid") or {}).get(name) or {}).get("p")


def main():
    meta = json.load(open(os.path.join(PROJ, "raw", "queues", "cal2.meta.json"), encoding="utf-8"))["qids"]
    recs = {q: r for q, r in outputs.merged().items() if "cal2" in r["runs"]}
    by = sources.by_qid()
    for q in recs:
        recs[q]["lid"] = recs[q]["lid_by_run"].get("cal2")
    lab = [(q, by[q]["lang"], meta[q].split(":")[1]) for q in meta if q in recs and recs[q]["lid"]]
    res = {"rows": len(lab), "by_group": dict(collections.Counter(f"{g}:{L}" for _, L, g in lab))}
    print("rows", len(lab), res["by_group"])
    for name in ("large-v3", "en-turbo", "small", "ecapa"):
        for floor in (0.0, 0.5, 0.7, 0.9):
            win = collections.Counter()
            rows = collections.Counter()
            conf = collections.Counter()
            grp = collections.defaultdict(collections.Counter)
            for q, L, g in lab:
                votes = []
                for c in recs[q]["lid"]:
                    p = det(c, name)
                    if p is None:
                        continue
                    v, pr = rule_lang.clip_vote(p, floor)
                    votes.append(v)
                    win["right" if v == L else "none" if v is None else "wrong"] += 1
                    if v and v != L:
                        conf[f"{L}->{v}"] += 1
                got = [v for v in votes if v]
                best = max(set(got), key=got.count) if got else None
                ok = best if best and got.count(best) >= 2 and len(set(got)) == 1 else None
                k = "right" if ok == L else "none" if ok is None else "wrong"
                rows[k] += 1
                grp[f"{g}:{L}"][k] += 1
            key = f"{name}@{floor}"
            res[key] = {"windows": dict(win), "rows": dict(rows), "confusions": dict(conf.most_common(6)),
                        "groups": {k: dict(v) for k, v in grp.items()}}
            print(f"{key:16s} windows {dict(win)} rows {dict(rows)} {dict(conf.most_common(4))}")
    # the combined rules with large-v3 as the Whisper vote
    for te, th, ty in ((0.9, 0.7, 0.6), (0.8, 0.6, 0.6), (0.7, 0.5, 0.6), (0.6, 0.5, 0.7)):
        rows = collections.Counter()
        grp = collections.defaultdict(collections.Counter)
        for q, L, g in lab:
            lang, cf, wins, mixed = rule_lang.audio_lid(recs[q]["lid"], te=te, th=th, ty=ty)
            k = "right" if lang == L else "none" if lang is None else "wrong"
            rows[k] += 1
            grp[f"{g}:{L}"][k] += 1
        res[f"combined@{te},{th},{ty}"] = {"rows": dict(rows), "groups": {k: dict(v) for k, v in grp.items()}}
        print("combined", (te, th, ty), dict(rows))
    with open(os.path.join(PROJ, "raw", "cal2_eval.json"), "w", encoding="utf-8") as f:
        json.dump(res, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
