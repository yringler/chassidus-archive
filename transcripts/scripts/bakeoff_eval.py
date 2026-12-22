"""Score the pass-0 bake-off: LID per method and threshold, ASR task accuracy per model, speed.

    python -P transcripts/scripts/bakeoff_eval.py [--run bakeoff]

Reads raw/out/<run>/ and raw/queues/<run>.meta.json; prints the tables docs/bakeoff.md quotes
and writes raw/bakeoff_eval.json. "Known" answers are the data's own: the stated spoken
language (otzer_lang, hm_library_en, otzer_match), piece_sid, parsha and cal of the row.
"""
import argparse
import collections
import glob
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import outputs  # noqa: E402
import rule_day  # noqa: E402
import rule_lang  # noqa: E402
import rule_ls  # noqa: E402
import rule_parsha  # noqa: E402
import rule_piece  # noqa: E402
import sources  # noqa: E402

PROJ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", default="bakeoff")
    a = ap.parse_args()
    meta = json.load(open(os.path.join(PROJ, "raw", "queues", f"{a.run}.meta.json"), encoding="utf-8"))
    why = meta["qids"]
    recs = {q: r for q, r in outputs.merged().items() if a.run in r["runs"]}
    by = sources.by_qid()
    res = {}

    # ---- LID
    lab = [(q, by[q]["lang"]) for q in why if (why[q].startswith("cal:") or why[q].startswith("bake:")) and q in recs]
    print("LID rows with a stated language:", len(lab), collections.Counter(l for _, l in lab))
    lid_tab = {}
    for name, key in (("ecapa", "ecapa"), ("whisper", "whisper")):
        for floor in (0.0, 0.5, 0.7, 0.9):
            ok = bad = none = 0
            conf = collections.Counter()
            for q, L in lab:
                for c in recs[q]["lid"] or []:
                    if key not in c:
                        continue
                    v, p = rule_lang.clip_vote(c[key]["p"], floor)
                    if v is None:
                        none += 1
                    elif v == L:
                        ok += 1
                    else:
                        bad += 1
                        conf[(L, v)] += 1
            lid_tab[f"{name}@{floor}"] = {"ok": ok, "bad": bad, "abstain": none, "confusions": {f"{k[0]}->{k[1]}": v for k, v in conf.most_common()}}
    res["lid_clips"] = lid_tab
    for k, v in lid_tab.items():
        print(" clip", k, v)
    # the combined clip rule (rule_lang.clip_lang) and the row rule (audio_lid), with variants
    for te, th, ty in ((0.9, 0.7, 0.6), (0.9, 0.9, 0.7), (0.8, 0.8, 0.7), (0.9, 0.8, 0.5)):
        per = collections.defaultdict(collections.Counter)
        clip_ok = collections.Counter()
        for q, L in lab:
            lang, conf, wins, mixed = rule_lang.audio_lid(recs[q]["lid"], te=te, th=th, ty=ty)
            per[L]["right" if lang == L else "none" if lang is None else "wrong"] += 1
            for w in wins:
                clip_ok["right" if w[1] == L else "none" if w[1] is None else "wrong"] += 1
        res[f"lid_rows@{te},{th},{ty}"] = {"rows": {k: dict(v) for k, v in per.items()}, "clips": dict(clip_ok)}
        print(" rows audio_lid", (te, th, ty), {k: dict(v) for k, v in per.items()}, "clips", dict(clip_ok))
    wrong_ex, unsure = [], []
    for q, L in lab:
        lang, conf, wins, mixed = rule_lang.audio_lid(recs[q]["lid"])
        if lang and lang != L:
            wrong_ex.append((q, L, lang, wins, by[q]["speaker_id"], by[q]["title"]))
        if not lang:
            unsure.append(q)
    res["lid_wrong"] = wrong_ex
    print(" wrong:", len(wrong_ex))
    for x in wrong_ex[:15]:
        print("   ", x)
    # the tie-break on the unsure rows that have he and yi openings (the 60 bake rows only)
    tb_unsure = collections.Counter()
    for q in unsure:
        if any(x["model"] == "yi-turbo" for x in recs[q]["asr"]):
            d = rule_lang.decide(recs[q])
            tb_unsure[(by[q]["lang"], d["spoken_lang"])] += 1
    res["unsure_then_asr_text"] = {f"{k[0]}->{k[1]}": v for k, v in tb_unsure.items()}
    print(" unsure rows then asr_text:", dict(tb_unsure))

    # ---- ASR: per model, tasks
    bake = [q for q in why if why[q].startswith("bake:") and q in recs]
    asr_tab = collections.defaultdict(lambda: collections.Counter())
    lp = []
    samples = []
    for q in bake:
        t = by[q]
        L = t["lang"]
        kind = why[q].split(":")[2]
        for x in recs[q]["asr"]:
            m = x["model"]
            text = x["text"]
            st = asr_tab[(L, m)]
            st["n"] += 1
            st["words"] += x["words"]
            if any(s[4] > 2.4 for s in x["segs"]):
                st["loops"] += 1
            if t["piece"] and kind == "piece":
                st["piece_n"] += 1
                if t["piece"][0].startswith("piece:likkutei_sichos"):
                    r = rule_ls.decide(text, ls_row=True)
                    if r and r.get("piece_sid") == t["piece"][0]:
                        st["piece_right"] += 1
                    elif r and r.get("piece_sid"):
                        st["piece_wrong"] += 1
                else:
                    r = rule_piece.decide(text, work=t["work"], row_year=(int(t["year"][0].split(":")[1]) if t["year"] else None))
                    if r and r.get("piece_sid") == t["piece"][0]:
                        st["piece_right"] += 1
                    elif r and r.get("piece_sid"):
                        st["piece_wrong"] += 1
                        st.setdefault("piece_wrong_ex", 0)
                    elif r and t["piece"][0] in (r.get("candidates") or []):
                        st["piece_dibur_only"] += 1
            if t["parsha"]:
                st["parsha_n"] += 1
                r = rule_parsha.decide(text)
                if r and r.get("parsha") and set(r["parsha"]) & set(t["parsha"]):
                    st["parsha_right"] += 1
                elif r and r.get("parsha"):
                    st["parsha_wrong"] += 1
            if t["cal"]:
                st["cal_n"] += 1
                r = rule_day.decide(text)
                if r and r.get("cal") in t["cal"]:
                    st["cal_right"] += 1
                elif r and r.get("cal"):
                    st["cal_wrong"] += 1
        by_m = {x["model"]: x for x in recs[q]["asr"]}
        if "he-turbo" in by_m and "yi-turbo" in by_m:
            lp.append((L, by_m["he-turbo"]["avg_logprob"], by_m["yi-turbo"]["avg_logprob"],
                       by_m.get("en-turbo", {}).get("avg_logprob")))
        if L == "yi":
            samples.append((q, t["title"], {m: by_m[m]["text"][:200] for m in ("yi-turbo", "he-turbo") if m in by_m}))
    res["asr"] = {f"{k[0]}|{k[1]}": dict(v) for k, v in asr_tab.items()}
    for k in sorted(asr_tab):
        print(" asr", k, dict(asr_tab[k]))
    # likelihood tie-break
    tb = collections.Counter()
    for L, h, y, e in lp:
        if L in ("he", "yi"):
            pick = "he" if h - y >= rule_lang.LP_MARGIN else "yi" if y - h >= rule_lang.LP_MARGIN else None
            tb[(L, pick)] += 1
        if L == "en" and e is not None:
            tb[("en", "en" if e > max(h, y) else "not_en")] += 1
    res["tiebreak"] = {f"{k[0]}->{k[1]}": v for k, v in tb.items()}
    print(" tie-break", dict(tb))
    # function words on bake rows
    fw = collections.Counter()
    for q in bake:
        L = by[q]["lang"]
        lang, conf, ev = rule_lang.asr_text(recs[q]["asr"])
        fw[(L, lang)] += 1
    res["asr_text"] = {f"{k[0]}->{k[1]}": v for k, v in fw.items()}
    print(" asr_text", dict(fw))
    # farbrengens
    fb = collections.Counter()
    for q in why:
        if why[q].startswith("farb") and q in recs:
            d = rule_lang.decide(recs[q])
            fb[(by[q]["lang"], d["spoken_lang"], d["spoken_lang_method"])] += 1
    res["farbrengen"] = {f"{k}": v for k, v in fb.items()}
    print(" farbrengen (data label, decided, method)", dict(fb))
    # speed
    speed = collections.defaultdict(lambda: [0.0, 0.0])
    for f in glob.glob(os.path.join(PROJ, "raw", "out", a.run, "**", "*.summary.json"), recursive=True):
        s = json.load(open(f, encoding="utf-8"))
        res["summary"] = {k: s[k] for k in ("elapsed_s", "rows", "done", "http")}
        for w in s["workers"]:
            for k, v in w["gpu_s"].items():
                speed[k][0] += v
                speed[k][1] += w["audio_s"][k]
    res["speed"] = {k: {"gpu_s": round(g, 1), "audio_s": round(au, 1), "rtf": round(au / g, 1) if g else None} for k, (g, au) in speed.items()}
    print(" speed", res["speed"], res.get("summary"))
    res["yi_samples"] = samples[:14]
    with open(os.path.join(PROJ, "raw", f"{a.run}_eval.json"), "w", encoding="utf-8") as f:
        json.dump(res, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
