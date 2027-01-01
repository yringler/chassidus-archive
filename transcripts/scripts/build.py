"""Build transcripts/data/ from the collected kernel outputs (raw/out/) and the committed data.

    python -P transcripts/scripts/build.py
    python -P transcripts/scripts/build.py --verdicts    # only data/lang/ again, from the committed verdicts
    python -P transcripts/scripts/build.py --add RUN     # only RUN's rows into the committed data/lang/, where the
                                                         # older runs' outputs (raw/out/) are not at hand

Writes
  data/lang/             one row per recording with a language reading (pass 1), key `key`
  data/lang_summary.json counts: by source, language, method, confidence; agreement with the
                         language the data already has, by its method
  data/openings/         one row per recording with an opening transcript (pass 2), the first
                         words and the facts derived from them, key `key`
  data/summary.json      counts of this build

`key` = source code x 10^13 + the source's own id (code 1: unified rid, HM and otzer; 2: ytchassidus
archive_ids key; 3: chasidut archive_ids key; 4 gurari, 5 baras, 6 mgourarie, 7 zichronos: their
audio/files or recordings key; 8 yoelchazara archive_ids key). The bake-off run counts like any other: its rows are real readings.
"""
import collections
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import outputs  # noqa: E402
import rule_day  # noqa: E402
import lang_apply  # noqa: E402
import rule_lang  # noqa: E402
import rule_ls  # noqa: E402
import rule_parsha  # noqa: E402
import rule_piece  # noqa: E402
import rule_speaker  # noqa: E402
import sources  # noqa: E402

sys.path.insert(0, os.path.join(sources.ROOT, "unified", "scripts"))
import shards  # noqa: E402  (unified's shard writer, used read-only)

PROJ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(PROJ, "data")
SRC_CODE = {"rid": 1, "yt": 2, "cn": 3, "gu": 4, "ba": 5, "mg": 6, "zi": 7, "yk": 8, "dr": 9}
OPENING_CHARS = 200
LID_WHISPER = {"cpu": "small", "gpu": "large-v3-turbo"}


def key_of(qid):
    src, i = qid.split(":", 1)
    return SRC_CODE[src] * 10 ** 13 + int(i)


def runs_meta():
    """run -> lane, from raw/kaggle/runs.jsonl (which Whisper model read the LID windows: LID_WHISPER)."""
    p = os.path.join(PROJ, "raw", "kaggle", "runs.jsonl")
    out = {}
    if os.path.exists(p):
        for line in open(p, encoding="utf-8"):
            r = json.loads(line)
            if r.get("event") == "push" and r.get("code") == 0:
                # the CPU lane uses whisper-small unless the push named another model (a retry on CPU, run.py --set)
                model = (r.get("config") or {}).get("lid_whisper_model")
                out[r["run"]] = "gpu" if model == "en-turbo" else r["lane"]
    return out


def compact_windows(rec, wins):
    out = []
    for c, w in zip(rec.get("lid") or [], wins):
        e = (c.get("ecapa") or {}).get("top") or [[None, None]]
        h = (c.get("whisper") or {}).get("top") or [[None, None]]
        out.append([w[0], w[1], w[2], e[0][0], e[0][1], h[0][0], h[0][1]])
    return out


def held_verdicts():
    """{qid: verdict} of what full transcripts by both models settled (scripts/vast/settle_lang.py's rule): the held
    rows (data/held_language.jsonl), over the bulk runs' two-model recordings the rule settles
    (data/pair_language.jsonl)."""
    def read(name):
        p = os.path.join(PROJ, "data", name)
        if not os.path.exists(p):
            return []
        with open(p, encoding="utf-8") as f:
            return [r for r in map(json.loads, f) if r.get("qid")]

    pairs = {r["qid"]: {"spoken_lang": r["spoken_lang"], "spoken_lang_method": "transcript_he_yi",
                         "spoken_lang_conf": r["conf"]}
             for r in read("pair_language.jsonl")}
    return {**pairs, **{r["qid"]: r for r in read("held_language.jsonl")}}


def checked_verdicts():
    """{qid: verdict} from data/lang_check.jsonl: recordings whose Hebrew or English transcript reads as Yiddish (`yi`)
    or largely Yiddish (`mix`). Owner, 2026-12-23: file them all as Yiddish (the language taught is mostly Yiddish, even
    with much Hebrew in it)."""
    p = os.path.join(PROJ, "data", "lang_check.jsonl")
    if not os.path.exists(p):
        return {}
    with open(p, encoding="utf-8") as f:
        return {r["qid"]: {"spoken_lang": "yi", "spoken_lang_method": "transcript_read", "spoken_lang_conf": r["conf"]}
                for r in map(json.loads, f) if r["verdict"] in ("yi", "mix")}


def settled_verdicts(only_replace=False):
    """{qid: verdict} settle_open.py read from a transcript (data/settled_language.jsonl). Its estimates are not here: they
    are no reading of the recording, and lang_apply.py takes them only where nothing else speaks."""
    p = lang_apply.SETTLED_FILE
    if not os.path.exists(p):
        return {}
    with open(p, encoding="utf-8") as f:
        return {r["qid"]: {"spoken_lang": r["spoken_lang"], "spoken_lang_method": r["method"], "spoken_lang_conf": r["conf"]}
                for r in map(json.loads, f) if r["method"] in lang_apply.SETTLED - lang_apply.ESTIMATES
                and (r.get("replace") or not only_replace)}


def verdicts_all():
    """Both models' full transcripts over a read of one, over the rules for what was left; a correction by hand (`replace` in
    settled_hand.json) over them all, as in lang_apply.py."""
    return {**settled_verdicts(), **checked_verdicts(), **held_verdicts(), **settled_verdicts(only_replace=True)}


def transcript_cols(v):
    """The transcript's verdict on a row (null where none was made, or it left the language open)."""
    ok = bool(v and v.get("spoken_lang"))
    return {"transcript_lang": v["spoken_lang"] if ok else None,
            "transcript_lang_method": v["spoken_lang_method"] if ok else None,
            "transcript_lang_conf": v.get("spoken_lang_conf") if v else None}


def applied(d, cat, cmeth, tr=None, genres=None):
    audio = lang_apply.label_of({**d, **(tr or {})})
    lang, meth, held = lang_apply.decide(audio, cat, cmeth, lang_apply.is_niggun(genres))
    return {"applied_lang": lang, "applied_lang_method": meth,
            "override": bool(audio and cat and lang != cat and meth != lang_apply.NIGGUN_METHOD), "held": held}


def with_maybe_copies(by):
    """sources.by_qid() and the chasidut and channel rows that may be copies (tier B): targets() leaves them out, and the
    bulk runs transcribed them."""
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "vast"))
    import bulk_queue
    return {**{t["qid"]: t for t in bulk_queue.maybe_copies()}, **by}


def unread_rows(rows, by, verdicts):
    """A row for each verdict on a recording the audio detectors never read: the transcript's label alone."""
    have, out, by = {r["qid"] for r in rows}, [], with_maybe_copies(by)
    for q, v in verdicts.items():
        if q in have or q not in by:
            continue
        t, tr = by[q], transcript_cols(v)
        if not tr["transcript_lang"]:
            continue
        d = {"spoken_lang": None, "spoken_lang_method": None}
        out.append({
            "key": key_of(q), "qid": q, "src": t["src"],
            "src_id": t.get("rid") if t.get("rid") is not None else t.get("key"),
            **d, "spoken_lang_conf": None, "mixed": False, "windows": [], "windows_v3": [], "lid_models": None,
            "tiebreak": None, "spoken_lang_catalog": t["lang"], "spoken_lang_catalog_method": t["lang_method"],
            "agrees": None, **tr, **applied(d, t["lang"], t["lang_method"], tr, t.get("genre")), "run": None,
        })
    return out


def lang_rows(recs, by, lanes):
    rows = []
    verdicts = verdicts_all()
    for q, r in recs.items():
        if not r.get("lid") or q not in by:
            continue
        t = by[q]
        d = rule_lang.decide(r)
        lid_run = next((x for x, v in r["lid_by_run"].items() if v is r["lid"]), r["runs"][-1])
        ev = d["evidence"]
        data_lang = t["lang"]
        rows.append({
            "key": key_of(q), "qid": q, "src": t["src"],
            "src_id": t.get("rid") if t.get("rid") is not None else t.get("key"),
            "spoken_lang": d["spoken_lang"], "spoken_lang_method": d["spoken_lang_method"],
            "spoken_lang_conf": d["spoken_lang_conf"], "mixed": d["mixed"],
            "windows": compact_windows(r, d["windows"]),
            "windows_v3": d["windows_v3"],
            "lid_models": f"ecapa-voxlingua107+whisper-{LID_WHISPER.get(lanes.get(lid_run), 'large-v3-turbo')}"
                          + ("+whisper-large-v3" if r.get("lid3") else ""),
            "tiebreak": {k: ev[k] for k in ("lp_he_minus_yi", "yi_rate", "en_rate") if k in ev} or None,
            "spoken_lang_catalog": data_lang, "spoken_lang_catalog_method": t["lang_method"],
            "agrees": None if not (data_lang and d["spoken_lang"]) else data_lang == d["spoken_lang"],
            **(tr := transcript_cols(verdicts.get(q))),
            # owner 2026-12-21: audio wins; open rows keep the catalog's; lang_apply.py holds a source's own
            # Yiddish against audio Hebrew until a full transcript settles it (transcript_lang)
            **applied(d, data_lang, t["lang_method"], tr, t.get("genre")),
            "run": lid_run,
        })
    rows += unread_rows(rows, by, verdicts)
    rows.sort(key=lambda x: x["key"])
    return rows


def best_opening(r, lang):
    """The opening transcript to read: the routed language's model, else the most confident."""
    ops = [a for a in r["asr"] if a.get("start", 0) == 0]
    if not ops:
        return None
    want = f"{lang}-turbo" if lang else None
    for a in ops:
        if a["model"] == want:
            return a
    ops = [a for a in ops if a["model"] != "en-turbo"] or ops
    return max(ops, key=lambda a: a.get("avg_logprob") or -9)


def opening_rows(recs, by, langs):
    rows = []
    for q, r in recs.items():
        if q not in by:
            continue
        t = by[q]
        lang = t["lang"] or langs.get(q)
        a = best_opening(r, lang)
        if not a:
            continue
        text = outputs.opening(a)
        # every opening transcript is read by every rule; the routed model's first
        others = [x for x in r["asr"] if x is not a and x.get("start", 0) == 0 and x["model"] != "en-turbo"]
        texts = [outputs.opening(x) for x in [a] + others]
        # the day rule misfires on the Yiddish model's text (bakeoff.md): not read there
        day_texts = [outputs.opening(x) for x in [a] + others if x["model"] != "yi-turbo"]
        row = {"key": key_of(q), "qid": q, "src": t["src"],
               "src_id": t.get("rid") if t.get("rid") is not None else t.get("key"),
               "opening": text[:OPENING_CHARS], "opening_model": a["model"],
               "opening_logprob": a.get("avg_logprob"), "opening_words": a.get("words"),
               "full": any(x["kind"] == "full" for x in r["asr"])}
        is_ls = "work:likkutei_sichos" in t["work"]
        piece = ls = par = day = spk = None
        for tx in texts:
            if piece is None and not is_ls:
                year = None
                for y in t["year"]:
                    try:
                        year = int(y.split(":")[1])
                    except (ValueError, IndexError):
                        pass
                p = rule_piece.decide(tx, work=t["work"], row_year=year)
                if p and p.get("piece_sid"):
                    piece = p
            if ls is None and (is_ls or not t["work"]):
                x = rule_ls.decide(tx, ls_row=is_ls)
                if x and (x.get("ls_volume") or x.get("ls_sicha")):
                    ls = x
            if par is None:
                x = rule_parsha.decide(tx)
                if x and x.get("parsha"):
                    par = x
            if day is None and tx in day_texts:
                x = rule_day.decide(tx)
                if x and x.get("cal"):
                    if lang == "yi" and x.get("conf") == "high":
                        x["conf"] = "medium"
                    day = x
            if spk is None:
                x = rule_speaker.decide(tx)
                if x and x.get("speaker_id"):
                    spk = x
        if piece is None and not is_ls:
            p = rule_piece.decide(text, work=t["work"])
            if p:
                piece = p  # a dibur with no single piece: kept as evidence
        row.update({
            "piece_sid": piece.get("piece_sid") if piece else None,
            "piece_ext_key": piece.get("ext_key") if piece else None,
            "piece_method": "asr_opening" if piece and piece.get("piece_sid") else None,
            "piece_conf": piece.get("conf") if piece else None,
            "piece_dibur": piece.get("dibur") if piece else None,
            "piece_evidence": (piece.get("evidence") or "")[:80] if piece else None,
            "ls_volume": ls.get("ls_volume") if ls else None, "ls_sicha": ls.get("ls_sicha") if ls else None,
            "ls_piece_sid": ls.get("piece_sid") if ls else None,
            "ls_method": "asr_opening" if ls else None,
            "ls_evidence": (ls.get("evidence") or "")[:80] if ls else None,
            "parsha": par["parsha"] if par else None, "parsha_method": "asr_opening" if par else None,
            "parsha_conf": par.get("conf") if par else None,
            "parsha_evidence": (par.get("evidence") or "")[:60] if par else None,
            "cal": day["cal"] if day else None, "cal_method": "asr_opening" if day else None,
            "cal_conf": day.get("conf") if day else None,
            "cal_evidence": (day.get("evidence") or "")[:60] if day else None,
            "speaker_id": spk["speaker_id"] if spk else None, "speaker_method": "asr_intro" if spk else None,
            "speaker_evidence": (spk.get("evidence") or "")[:60] if spk else None,
            "data_piece": t["piece"][0] if t["piece"] else None, "data_parsha": t["parsha"] or None,
            "data_cal": t["cal"] or None, "data_speaker_id": t["speaker_id"],
        })
        rows.append(row)
    rows.sort(key=lambda x: x["key"])
    return rows


def lang_summary(rows):
    s = {"rows": len(rows), "by_src": {}, "agreement": {}, "methods": collections.Counter(),
         "confs": collections.Counter(), "mixed": sum(1 for r in rows if r["mixed"]),
         "override": sum(1 for r in rows if r["override"]), "held": sum(1 for r in rows if r["held"]),
         "niggun": sum(1 for r in rows if r["applied_lang_method"] == lang_apply.NIGGUN_METHOD)}
    for r in rows:
        b = s["by_src"].setdefault(r["src"], collections.Counter())
        b[r["spoken_lang"] or "undecided"] += 1
        s["methods"][r["spoken_lang_method"] or "none"] += 1
        s["confs"][r["spoken_lang_conf"] or "none"] += 1
        if r["spoken_lang_catalog"] and r["spoken_lang"]:
            a = s["agreement"].setdefault(f"{r['src']}|{r['spoken_lang_catalog_method']}", collections.Counter())
            a["agree" if r["agrees"] else f"{r['spoken_lang_catalog']}->{r['spoken_lang']}"] += 1
    s["by_src"] = {k: dict(v) for k, v in s["by_src"].items()}
    s["agreement"] = {k: dict(v) for k, v in sorted(s["agreement"].items())}
    s["methods"] = dict(s["methods"])
    s["confs"] = dict(s["confs"])
    return s


def write_lang(rows):
    shards.write_shards(os.path.join(DATA, "lang"), rows, "key", shard_rows=500, built_by="transcripts/scripts/build.py")
    ls = lang_summary(rows)
    shards.write_small_json(os.path.join(DATA, "lang_summary.json"), ls)
    return ls


def apply_verdicts():
    """`build.py --verdicts`: put the committed verdicts on the committed data/lang/, without the kernel outputs."""
    rows = shards.read_shards(os.path.join(DATA, "lang"))
    by, verdicts = sources.by_qid(), verdicts_all()
    n = 0
    for r in rows:
        v = verdicts.get(r["qid"])
        if v and (tr := transcript_cols(v))["transcript_lang"]:
            n += tr["transcript_lang"] != r["applied_lang"]
            r.update(tr)
            r.update(applied(r, r["spoken_lang_catalog"], r["spoken_lang_catalog_method"], tr,
                             (by.get(r["qid"]) or {}).get("genre")))
    added = unread_rows(rows, by, verdicts)
    n += len(added)
    rows = sorted(rows + added, key=lambda x: x["key"])
    write_lang(rows)
    missing = sorted(set(verdicts) - {r["qid"] for r in rows})
    print(n, "rows changed language;", len(missing), "verdicts have no row in data/lang/", missing[:20])


def add_run(run):
    """`build.py --add RUN`: one collected run's rows over the committed ones; every other row stays as it is."""
    recs = {q: r for q, r in outputs.merged(skip_runs=("smoke",)).items() if run in r["runs"]}
    new = {r["qid"]: r for r in lang_rows(recs, sources.by_qid(), runs_meta()) if r["qid"] in recs}
    old = shards.read_shards(os.path.join(DATA, "lang"))
    rows = sorted([r for r in old if r["qid"] not in new] + list(new.values()), key=lambda x: x["key"])
    write_lang(rows)
    p = os.path.join(DATA, "summary.json")
    with open(p, encoding="utf-8") as f:
        summ = json.load(f)
    summ.update(lang_rows=len(rows), lang_decided=sum(1 for r in rows if r["spoken_lang"]), runs=sorted({*summ["runs"], run}))
    shards.write_small_json(p, summ)
    print(run, len(new), "rows,", len(rows) - len(old), "of them new;", len(recs) - len(new), "read but no longer a source row")
    print(collections.Counter(r["spoken_lang"] or "undecided" for r in new.values()))


def main():
    if len(sys.argv) == 3 and sys.argv[1] == "--add":
        return add_run(sys.argv[2])
    if sys.argv[1:] == ["--verdicts"]:
        return apply_verdicts()
    recs = outputs.merged(skip_runs=("smoke",))
    by = sources.by_qid()
    lanes = runs_meta()
    lr = lang_rows(recs, by, lanes)
    ls = write_lang(lr)
    langs = {r["qid"]: r["spoken_lang"] for r in lr if r["spoken_lang"]}
    orows = opening_rows(recs, by, langs)
    if orows:
        shards.write_shards(os.path.join(DATA, "openings"), orows, "key", shard_rows=200,
                            built_by="transcripts/scripts/build.py")
    summ = {"lang_rows": len(lr), "lang_decided": sum(1 for r in lr if r["spoken_lang"]),
            "opening_rows": len(orows),
            "openings": {f: sum(1 for r in orows if r.get(f)) for f in ("piece_sid", "ls_volume", "ls_piece_sid", "parsha", "cal", "speaker_id")},
            "runs": sorted({x for r in recs.values() for x in r["runs"]})}
    shards.write_small_json(os.path.join(DATA, "summary.json"), summ)
    print(json.dumps(summ, ensure_ascii=False))
    print(json.dumps(ls, ensure_ascii=False)[:3000])


if __name__ == "__main__":
    main()
