#!/usr/bin/env python3
"""Crosswalk: which Telegram recordings (t.me/mgourarie) are already in the archive.

The archive side is Rabbi Gurari's Drive mirror (gurari/, unified speaker 73) and, through it and
directly, his chassidus.com (HM) items in unified/. Stdlib + ffmpeg (audio check) + curl (audio check).

Reads
  mgourarie/data/structure.json                  hand-made structure (series, part, perek) per message
  mgourarie/raw/source_probe.json                 container duration of every Telegram file (probe_source.py)
  mgourarie/raw/telegram_manifest.json           captions, dates, links
  gurari/data/catalog/files/, audio/files/, audio/header_survey/, crosswalk/hm/
  chassidus/data/ + unified/data/ via gurari/scripts/hm_crosswalk.py (imported read-only: load_inputs, build_pool)
  mgourarie/raw/audio_check.json                  cached audio-envelope comparisons (written by --audio)
Writes
  mgourarie/data/crosswalk/archive/              one row per catalogued Telegram message (sharded JSONL)
  mgourarie/data/crosswalk/summary.json           counts, chance runs, deltas

Method (mgourarie/docs/crosswalk.md):
 1. Candidates: gurari files whose duration (decoded by the gurari sync, else the header estimate) is within
    WINDOW_S of the Telegram file's container duration.
 2. Tier A (sequence): per Telegram series (structure order) x gurari folder (part order), the longest chain
    rising on both sides, each step at most MAX_GAP places; files in a chain of >= MIN_CHAIN are tier A.
 3. Tier B: outside every chain, exactly one candidate whose book agrees (same book, and for Tanya the same perek).
 4. Audio check (--audio): for every A/B pair, and for every unmatched message against gurari files of the
    same book within RECUT_S seconds, the loudness envelope (250 ms frames, dB) of a 4-minute window of the
    Telegram original is cross-correlated with the gurari MP3 served from R2 (an HTTP Range fetch of the
    matching stretch). corr >= AUDIO_SAME is the same recording; a pair found only this way is tier A with
    method audio_envelope (a re-cut copy); an A/B pair under AUDIO_DIFF is dropped.
 5. HM: a gurari match carries its gurari->HM crosswalk row (tier A/B there). Messages with no gurari match are
    also tried against the HM pool directly (hm_crosswalk windows, title agreement).
 6. Chance: steps 1-3 re-run with every Telegram duration shifted by +-45, +-60, +-90 s.

    py mgourarie/scripts/crosswalk.py [--audio] [--check]
"""
from __future__ import annotations

import argparse
import array
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from collections import Counter, defaultdict
from pathlib import Path

PROJ = Path(__file__).resolve().parents[1]
MONO = PROJ.parent
sys.path.insert(0, str(MONO / "drive-sync" / "scripts"))
sys.path.insert(0, str(MONO / "gurari" / "scripts"))
import tables  # noqa: E402
import hm_crosswalk as HX  # noqa: E402  (read-only use of gurari's HM loaders)
from structure import load_structure, norm_label, source_id  # noqa: E402

BUILT_BY = "mgourarie/scripts/crosswalk.py"
OUT = PROJ / "data" / "crosswalk"
WINDOW_S = 0.25
MIN_CHAIN = 3
MAX_GAP = 4
SHIFTS = (-90, -60, -45, 45, 60, 90)
OTHER_SPK_HM_S = 2.0     # another speaker's message vs that speaker's HM items: report a candidate this close
RECUT_S = 400.0          # audio search for re-cut copies: same book, durations this close (200 s missed #186, 2026-12-16)
AUDIO_SAME = 0.7
AUDIO_DIFF = 0.4
FRAME_S = 0.25
TG_WIN = (300.0, 240.0)  # start, length of the Telegram window (s)
LAG_EXACT = 15.0         # lag searched for duration matches (s)
LAG_RECUT = 400.0        # lag searched for re-cut copies (s); must cover RECUT_S (150 s missed #143: 160 s extra at the start)
MP3_BPS = 12000          # gurari outputs are 96 kbps CBR


# ---------------------------------------------------------------- inputs

def load_all():
    st = load_structure()
    probe = json.loads((PROJ / "raw" / "source_probe.json").read_text(encoding="utf-8"))
    files = tables.load(MONO / "gurari", "files")
    audio = {a["drive_id"]: a for a in tables.load(MONO / "gurari", "audio_files")}
    hs = tables.read_table(MONO / "gurari" / "data" / "audio" / "header_survey") or []
    est = {h["drive_id"]: h.get("est_duration_s") for h in hs if h.get("project", "gurari") == "gurari"}
    ghm = {r["drive_id"]: r for r in tables.read_table(MONO / "gurari" / "data" / "crosswalk" / "hm")}
    return st, probe, files, audio, est, ghm


def tg_rows(st, probe):
    """Catalogued messages (structure items, the skipped duplicate included) with their order inside the series."""
    out = []
    for it in st["items"]:
        p = probe[str(it["message_id"])]
        out.append({"it": it, "mid": it["message_id"], "dur": p["duration_s"], "series": st["series"][it["series_key"]],
                    "order": (it.get("perek") or 0, it.get("perek_part", ""), it.get("part_number") or 0,
                              it.get("part_suffix", ""), it["message_id"])})
    by = defaultdict(list)
    for r in out:
        by[r["it"]["series_key"]].append(r)
    for rs in by.values():
        for i, r in enumerate(sorted(rs, key=lambda r: r["order"])):
            r["rank"] = i
    return out


def gurari_rows(files, audio, est):
    out = []
    for f in files:
        if not f.get("r2_audio_key") or f.get("excluded") == "yes":
            continue
        a = audio.get(f["drive_id"], {})
        durs = [(float(v), s) for v, s in ((a.get("source_duration_s"), "decoded"), (est.get(f["drive_id"]), "header_estimate")) if v]
        if durs:
            out.append({"f": f, "durs": durs, "url": a.get("public_url") or ""})
    by = defaultdict(list)
    for g in out:
        by[g["f"]["folder_path"]].append(g)
    for gs in by.values():
        for i, g in enumerate(sorted(gs, key=lambda g: (g["f"]["part_number"] if g["f"]["part_number"] is not None else 10 ** 6,
                                                        tables.natural_key(g["f"]["drive_path"])))):
            g["rank"] = i
    return out


def book_agrees(t, g) -> bool:
    s, f = t["series"], g["f"]
    if not s["book"] or norm_label(s["book"]) != norm_label(f["book"] or ""):
        return False
    if t["it"].get("perek"):
        return str(t["it"]["perek"]) == str(f["perek"] or "")
    return True


# ---------------------------------------------------------------- duration + sequence

def candidates(tgs, gs, shift=0.0):
    cand = defaultdict(list)
    for t in tgs:
        if not t["dur"]:
            continue
        d = t["dur"] + shift
        for g in gs:
            hit = next(((v, s) for v, s in g["durs"] if abs(v - d) <= WINDOW_S), None)
            if hit:
                cand[t["mid"]].append((g, round(hit[0] - d, 3), hit[1]))
    return cand


def best_chain(pairs):
    old = HX.MAX_GAP
    HX.MAX_GAP = MAX_GAP
    try:
        return HX.best_chain(pairs)
    finally:
        HX.MAX_GAP = old


def match(tgs, gs, shift=0.0):
    cand = candidates(tgs, gs, shift)
    res = {}
    groups = defaultdict(list)          # (tg series, gurari folder) -> pairs
    tmap = {t["mid"]: t for t in tgs}
    for mid, cs in cand.items():
        t = tmap[mid]
        for g, delta, src in cs:
            groups[(t["it"]["series_key"], g["f"]["folder_path"])].append((t["rank"], g["rank"], abs(delta), (t, g, delta, src)))
    used_t, used_g = set(), set()
    for key in sorted(groups, key=lambda k: (-len(groups[k]), k)):
        pairs = [p for p in groups[key] if p[3][0]["mid"] not in used_t and p[3][1]["f"]["drive_id"] not in used_g]
        while True:
            ch = best_chain(pairs)
            if len(ch) < MIN_CHAIN:
                break
            for _, _, _, (t, g, delta, src) in ch:
                res[t["mid"]] = {"g": g, "delta": delta, "src": src, "tier": "A", "method": "seq_chain",
                                 "evidence": f"chain of {len(ch)}: {t['series']['name_en']} x {g['f']['folder_path']}"}
                used_t.add(t["mid"])
                used_g.add(g["f"]["drive_id"])
            pairs = [p for p in pairs if p[3][0]["mid"] not in used_t and p[3][1]["f"]["drive_id"] not in used_g]
    for mid, cs in cand.items():
        if mid in res:
            continue
        t = tmap[mid]
        agree = [(g, d, s) for g, d, s in cs if g["f"]["drive_id"] not in used_g and book_agrees(t, g)]
        if len(agree) == 1:
            g, d, s = agree[0]
            res[mid] = {"g": g, "delta": d, "src": s, "tier": "B", "method": "duration_book",
                        "evidence": f"only in-window candidate with the same book ({g['f']['book']}"
                                    + (f", perek {g['f']['perek']}" if t['it'].get('perek') else "") + f") of {len(cs)}"}
            used_g.add(g["f"]["drive_id"])
    return res, cand


# ---------------------------------------------------------------- audio envelope

def _env_from_pcm(raw: bytes, rate=8000):
    a = array.array("h")
    a.frombytes(raw[: len(raw) // 2 * 2])
    n = int(rate * FRAME_S)
    out = []
    for i in range(0, len(a) - n + 1, n):
        s = sum(x * x for x in a[i:i + n]) / n
        out.append(10 * math.log10(s + 1.0))
    return out


def _decode(ffmpeg, path, demuxer=None, start=None, length=None):
    cmd = [ffmpeg, "-nostdin", "-v", "error", "-protocol_whitelist", "file"]
    if demuxer:
        cmd += ["-f", demuxer]
    cmd += ["-i", "file:" + str(Path(path).resolve())]
    # output-side seek: decodes from the start, but is exact even where a header lies (#214's WAV byte rate)
    if start is not None:
        cmd += ["-ss", f"{start:.3f}"]
    if length is not None:
        cmd += ["-t", f"{length:.3f}"]
    cmd += ["-map", "0:a:0", "-ac", "1", "-ar", "8000", "-f", "s16le", "-"]
    r = subprocess.run(cmd, capture_output=True, timeout=600)
    return _env_from_pcm(r.stdout)


def _corr(x, y):
    m = len(x)
    mx, my = sum(x) / m, sum(y) / m
    sxy = sum((a - mx) * (b - my) for a, b in zip(x, y))
    sx = math.sqrt(sum((a - mx) ** 2 for a in x))
    sy = math.sqrt(sum((b - my) ** 2 for b in y))
    return sxy / (sx * sy) if sx and sy else 0.0


def audio_compare(ffmpeg, curl, tg_path, url, lag_s, cache_dir):
    """Best envelope correlation of the Telegram window against the gurari MP3 around the same time."""
    start, length = TG_WIN
    te = _decode(ffmpeg, tg_path, start=start, length=length)
    lo = max(0.0, start - lag_s)
    hi = start + length + lag_s
    rng = f"{int(lo * MP3_BPS)}-{int(hi * MP3_BPS)}"
    frag = Path(cache_dir) / "frag.mp3"
    r = subprocess.run([curl, "-s", "-f", "-r", rng, "-o", str(frag), url], capture_output=True, timeout=600)
    if r.returncode != 0 or not frag.exists():
        return {"error": f"curl exit {r.returncode}"}
    ge = _decode(ffmpeg, frag, demuxer="mp3")
    if len(te) < 100 or len(ge) < len(te):
        return {"error": f"too little audio decoded ({len(te)} / {len(ge)} frames)"}
    off = lo                                       # approx. time of the fragment's first frame (tag is ~1 KB)
    best = (-2.0, 0.0)
    n = len(te)
    for k in range(0, max(0, len(ge) - n) + 1):
        c = _corr(te, ge[k:k + n])
        if c > best[0]:
            best = (c, off + k * FRAME_S - start)
    return {"corr": round(best[0], 3), "lag_s": round(best[1], 2), "bytes": frag.stat().st_size}


# ---------------------------------------------------------------- HM direct

def hm_direct(t, pool):
    out = []
    for h in pool:
        lo, hi = HX.WINDOWS[h["batch"]]
        if t["dur"] and lo <= h["dur"] - t["dur"] <= hi:
            words = HX.heb_tokens(t["series"]["book"])
            years = HX.heb_years(t["series"]["book"])
            agree = bool(words & h["tokens"]) and (not years or not h["years"] or bool(years & h["years"]))
            if t["it"].get("perek"):
                agree = bool(h["perek"]) and t["it"]["perek"] in h["perek"] and bool(HX.work_keys(t["series"]["book"]) & h["works"])
            out.append((h, agree))
    return out


# ---------------------------------------------------------------- build

def build(audio_mode=False):
    st, probe, files, audio, est, ghm = load_all()
    tgs_all = tg_rows(st, probe)
    # gurari is the archive of R' Gourarie's classes (his students'): only his messages are matched against it (and in the chance runs).
    # Another speaker's message (included by the owner's rule, see docs/catalog.md) is tried against HM only,
    # restricted to that speaker's recordings.
    tgs = [t for t in tgs_all if t["series"]["speaker"] == "gourarie"]
    gs = gurari_rows(files, audio, est)
    res, cand = match(tgs, gs)
    tmap = {t["mid"]: t for t in tgs}
    gmap = {g["f"]["drive_id"]: g for g in gs}

    # audio checks
    cache_p = PROJ / "raw" / "audio_check.json"
    cache = json.loads(cache_p.read_text(encoding="utf-8")) if cache_p.exists() else {}
    tgm = json.loads((PROJ / "raw" / "telegram_manifest.json").read_text(encoding="utf-8"))
    files_by_mid = {i["message_id"]: i["file"] for i in tgm["items"]}
    todo = []
    for mid, m in res.items():
        todo.append((mid, m["g"]["f"]["drive_id"], LAG_EXACT))
    for t in tgs:
        if t["mid"] in res or not t["dur"]:
            continue
        for g in gs:
            if book_agrees(t, g) and any(abs(v - t["dur"]) <= RECUT_S for v, _ in g["durs"]):
                todo.append((t["mid"], g["f"]["drive_id"], LAG_RECUT))
    if audio_mode:
        ffmpeg = shutil.which("ffmpeg") or "ffmpeg"
        curl = shutil.which("curl") or "curl"
        src = os.environ.get("MGOURARIE_SOURCE")
        if not src:
            sys.exit("--audio needs MGOURARIE_SOURCE=<telegram-downloads/mgourarie> (the media folder's parent)")
        with tempfile.TemporaryDirectory() as td:
            for mid, did, lag in todo:
                k = f"{mid}|{did}"
                if k in cache and "corr" in cache[k] and cache[k].get("lag_window_s") == lag:
                    continue
                g = gmap[did]
                r = audio_compare(ffmpeg, curl, Path(src) / files_by_mid[mid], g["url"], lag, td)
                r["lag_window_s"] = lag
                cache[k] = r
                print(f"audio #{mid} ~ {g['f']['drive_path']}: {r}", flush=True)
                with open(cache_p, "w", encoding="utf-8", newline="\n") as fh:
                    fh.write(json.dumps(cache, ensure_ascii=False, indent=1, sort_keys=True) + "\n")

    def ac(mid, did):
        return cache.get(f"{mid}|{did}") or {}

    # apply audio verdicts
    dropped = []
    for mid in list(res):
        a = ac(mid, res[mid]["g"]["f"]["drive_id"])
        res[mid]["audio"] = a
        if "corr" in a and a["corr"] < AUDIO_DIFF:
            dropped.append((mid, res.pop(mid)))
    recut = []
    used_g = {m["g"]["f"]["drive_id"] for m in res.values()}
    for t in tgs:
        if t["mid"] in res:
            continue
        best = None
        for mid, did, lag in todo:
            if mid != t["mid"] or did in used_g:
                continue
            a = ac(mid, did)
            if a.get("corr", -1) >= AUDIO_SAME and (best is None or a["corr"] > best[1]["corr"]):
                best = (did, a)
        if best:
            g = gmap[best[0]]
            d = min((v - t["dur"] for v, _ in g["durs"]), key=abs)
            res[t["mid"]] = {"g": g, "delta": round(d, 3), "src": g["durs"][0][1], "tier": "A", "method": "audio_envelope",
                             "evidence": f"same book; loudness envelope corr {best[1]['corr']} at lag {best[1]['lag_s']} s "
                                         f"(a different cut: durations differ by {d:+.1f} s)", "audio": best[1]}
            used_g.add(best[0])
            recut.append(t["mid"])

    # HM pool (read-only, gurari's loaders)
    _, _, _, items, cats, uploaded, recs, series, _ = HX.load_inputs()
    pool = HX.build_pool(items, cats, uploaded, recs)
    hm_only = {}
    other_spk = {}
    hm_noise = Counter()
    for t in tgs_all:
        if t["mid"] in res:
            continue
        if t["series"]["speaker"] != "gourarie":
            # gurari's HM pool holds only R' Gourarie's items: look at every HM item of this speaker instead
            spk = st["speakers"][t["series"]["speaker"]]["unified_speaker_id"]
            near = sorted(((abs(float(i["duration_s"]) - t["dur"]), i) for i in items
                          if str(i.get("author_id")) == str(spk) and i.get("duration_s") not in (None, "", "None")), key=lambda x: x[0])
            other_spk[t["mid"]] = (spk, len(near), near[0] if near else None)
            continue
        hits = hm_direct(t, pool)
        agree = [h for h, ok in hits if ok]
        hm_noise["candidates"] += len(hits)
        if len(agree) == 1:
            hm_only[t["mid"]] = agree[0]

    rows = []
    for t in sorted(tgs_all, key=lambda t: t["mid"]):
        it, mid = t["it"], t["mid"]
        m = res.get(mid)
        row = {"source_id": source_id(mid), "message_id": mid, "layout_path": it.get("_path", ""), "tg_duration_s": t["dur"],
               "match": "none", "gurari_drive_id": None, "gurari_drive_path": None, "gurari_duration_s": None,
               "gurari_duration_source": None, "delta_s": None, "audio_corr": None, "audio_lag_s": None,
               "hm_item_id": None, "hm_copy_item_ids": [], "hm_tier": None, "unified_rid": None, "unified_series_id": None,
               "unified_speaker_id": st["speakers"][t["series"]["speaker"]]["unified_speaker_id"], "tier": None, "method": None, "evidence": ""}
        if m:
            g = m["g"]
            gd = next((v for v, s in g["durs"] if s == m["src"]), g["durs"][0][0])
            a = m.get("audio") or {}
            row.update({"match": "gurari", "gurari_drive_id": g["f"]["drive_id"], "gurari_drive_path": g["f"]["drive_path"],
                        "gurari_duration_s": gd, "gurari_duration_source": m["src"], "delta_s": m["delta"],
                        "audio_corr": a.get("corr"), "audio_lag_s": a.get("lag_s"),
                        "tier": m["tier"], "method": m["method"], "evidence": m["evidence"]})
            h = ghm.get(g["f"]["drive_id"])
            if h:
                row.update({"hm_item_id": h["hm_item_id"], "hm_copy_item_ids": h["hm_copy_item_ids"], "hm_tier": h["tier"],
                            "unified_rid": h["unified_rid"], "unified_series_id": h["unified_series_id"]})
        elif mid in hm_only:
            h = hm_only[mid]
            row.update({"match": "hm", "hm_item_id": h["id"], "hm_tier": "B", "unified_rid": h["rec"]["rid"] if h["rec"] else None,
                        "unified_series_id": h["rec"]["series_id"] if h["rec"] else None, "tier": "B", "method": "hm_duration_title",
                        "evidence": f"only HM candidate in the {h['batch']} window whose title agrees: {h['title']}"})
        if mid in other_spk:
            # HM durations are whole seconds; with ~500 items a 1-2 s hit happens by chance about half the time,
            # so a lone near-duration item with another title is a candidate for a person (tier C), not a match
            spk, n, near = other_spk[mid]
            gap, h = (round(near[0], 1), near[1]) if near else (None, None)
            row["evidence"] = f"another speaker (unified {spk}): not matched against gurari; {n} HM items of the speaker"
            if h is not None and gap <= OTHER_SPK_HM_S and str(t["it"].get("not_hm_item")) != str(h["id"]):
                row.update({"match": "hm_candidate", "hm_item_id": int(h["id"]), "tier": "C", "method": "hm_duration_only",
                            "evidence": row["evidence"] + f"; the closest, HM {h['id']} '{h['title']}' ({h['duration_s']} s), "
                                        f"is {gap} s off, title unrelated: unconfirmed, audio not compared"})
            else:
                row["evidence"] += f"; none within {OTHER_SPK_HM_S:g} s (closest {gap} s)"
        if it.get("skip"):
            row.update({"match": "telegram", "tier": None, "method": "byte_identical", "evidence": it["skip"]})
        rows.append(row)

    # chance runs
    chance = {}
    for sh in SHIFTS:
        r2, _ = match(tgs, gs, sh)
        chance[str(sh)] = dict(Counter(m["tier"] for m in r2.values()))
    n_cand = Counter(len(cand.get(t["mid"], [])) for t in tgs)
    tiers = Counter(r["tier"] or ("dup" if r["match"] == "telegram" else "none") for r in rows)
    cats_ = Counter()
    for r, t in zip(rows, sorted(tgs_all, key=lambda t: t["mid"])):
        cats_[(t["series"]["category"], r["tier"] or ("dup" if r["match"] == "telegram" else "none"))] += 1
    summary = {
        "built_by": BUILT_BY, "window_s": WINDOW_S, "min_chain": MIN_CHAIN, "max_gap": MAX_GAP,
        "audio": {"same": AUDIO_SAME, "different": AUDIO_DIFF, "frame_s": FRAME_S, "tg_window": list(TG_WIN),
                  "pairs_checked": sum(1 for mid, did, _ in todo if "corr" in ac(mid, did)),
                  "pairs_planned": len(todo)},
        "messages": len(tgs_all), "messages_matched_against_gurari": len(tgs), "gurari_files_with_duration": len(gs),
        "tiers": dict(sorted(tiers.items())),
        "by_category": {f"{c}|{tr}": n for (c, tr), n in sorted(cats_.items())},
        "candidates_per_message": {str(k): v for k, v in sorted(n_cand.items())},
        "chance_by_shift": chance,
        "chance_mean": {tr: round(sum(c.get(tr, 0) for c in chance.values()) / len(chance), 2) for tr in ("A", "B")},
        "dropped_by_audio": [{"message_id": mid, "gurari_drive_path": m["g"]["f"]["drive_path"], "corr": (m.get("audio") or {}).get("corr")}
                             for mid, m in dropped],
        "recut_by_audio": recut,
        "with_hm": sum(1 for r in rows if r["hm_item_id"] and r["match"] != "hm_candidate"),
        "hm_candidates": [r["message_id"] for r in rows if r["match"] == "hm_candidate"],
        "hm_direct_candidates": hm_noise["candidates"],
        "delta_s": {"min": min(r["delta_s"] for r in rows if r["method"] in ("seq_chain", "duration_book")),
                    "max": max(r["delta_s"] for r in rows if r["method"] in ("seq_chain", "duration_book"))},
    }
    return rows, summary


def write(rows, summary, check=False):
    d = OUT / "archive"
    if check:
        with tempfile.TemporaryDirectory() as td:
            tables.write_table(Path(td) / "archive", rows, "source_id", BUILT_BY, shard_rows=200)
            a = {p.name: p.read_bytes() for p in (Path(td) / "archive").iterdir()}
        b = {p.name: p.read_bytes() for p in d.iterdir()} if d.exists() else {}
        s_old = (OUT / "summary.json").read_text(encoding="utf-8") if (OUT / "summary.json").exists() else ""
        ok = a == b and s_old == json.dumps(summary, ensure_ascii=False, indent=1) + "\n"
        print("check:", "identical" if ok else "DIFFERS")
        return ok
    tables.write_table(d, rows, "source_id", BUILT_BY, shard_rows=200)
    with open(OUT / "summary.json", "w", encoding="utf-8", newline="\n") as fh:
        fh.write(json.dumps(summary, ensure_ascii=False, indent=1) + "\n")
    return True


def main():
    ap = argparse.ArgumentParser(description="Telegram <-> archive crosswalk")
    ap.add_argument("--audio", action="store_true", help="run the audio checks not yet cached in raw/audio_check.json")
    ap.add_argument("--check", action="store_true", help="rebuild in memory and compare with the committed files")
    a = ap.parse_args()
    rows, summary = build(a.audio)
    ok = write(rows, summary, a.check)
    print(json.dumps({k: summary[k] for k in ("tiers", "chance_mean", "recut_by_audio", "dropped_by_audio", "with_hm")}, ensure_ascii=False))
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
