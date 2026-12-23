"""The Yiddish model test: choose the recordings, run them on Kaggle, score, make the listening sheet (docs/yi-ab.md).

    python -P transcripts/scripts/yi_ab/ab.py sample --emunas ../emunas   # data/yi_ab/sample.json (committed; fixed seed)
    python -P transcripts/scripts/yi_ab/ab.py push [--smoke]              # private dataset + private kernel, GPU T4 x2
    python -P transcripts/scripts/yi_ab/ab.py status | collect
    python -P transcripts/scripts/yi_ab/ab.py score --emunas ../emunas    # data/yi_ab/scores.json
    python -P transcripts/scripts/yi_ab/ab.py clips                       # the sheet's audio, cut on Kaggle's CPU
    python -P transcripts/scripts/yi_ab/ab.py sheet                       # raw/yi_ab/listen.html and its key

Kaggle's token is read by ../kg.py only. Transcripts stay in raw/yi_ab/ (not committed).
"""
import argparse
import collections
import glob
import html
import json
import os
import random
import re
import shutil
import subprocess
import sys
from urllib.parse import quote

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPTS = os.path.dirname(HERE)
PROJ = os.path.dirname(SCRIPTS)
sys.path[:0] = [SCRIPTS, os.path.join(SCRIPTS, "vast")]
DATA, RAW = os.path.join(PROJ, "data", "yi_ab"), os.path.join(PROJ, "raw", "yi_ab")
SAMPLE = os.path.join(DATA, "sample.json")
CONDS = ["turbo-batch", "large-batch", "turbo-seq", "large-seq"]
SOFER = ["y-sets-emunah-01-a-emunah-yiddish", "y-simchos-bar-mitzvah-03-bar-mitzva-toldos"]
SEED, START, SECONDS = 20261223, 300, 900


def load(p):
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def save(p, d):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
        f.write("\n")


def cmd_sample(a):
    import sources
    rnd, out, seen = random.Random(SEED), [], set()
    rows = [r for r in sources.targets() if r["lang"] == "yi" and 1500 <= (r["dur"] or 0) <= 5400 and not r["niggun"]
            and not r["copy_of"] and r["speaker_id"] and r["lang_method"] in ("otzer_lang", "text_language_word", "audio_check", "folder_name")
            and "heichalapp" not in r["url"]]     # not HM's server: the bulk run is reading it
    by = collections.defaultdict(list)
    for r in sorted(rows, key=lambda r: r["qid"]):
        by[r["src"]].append(r)
    for src, n in (("otzer", 4), ("cn", 2), ("yt", 2)):
        rnd.shuffle(by[src])
        for r in by[src]:
            if n and r["speaker_id"] not in seen:
                seen.add(r["speaker_id"])
                n -= 1
                out.append({"id": r["qid"].replace(":", "-"), "from": "archive", "title": r["title"], "speaker_id": r["speaker_id"],
                            "url": r["url"], "start": START, "seconds": SECONDS})
    em = []
    for p in sorted(glob.glob(os.path.join(a.emunas, "data", "transcripts", "y-*.json"))):
        d = load(p)
        if d["recordingId"] in SOFER or 1500 <= d["duration"] <= 5400:
            em.append((d["recordingId"], d["key"], d["duration"]))
    rnd.shuffle(em)
    series = set()
    for rid, key, dur in sorted(em, key=lambda x: x[0] not in SOFER):
        folder = "/".join(key.split("/")[:3])
        if rid in SOFER or (folder not in series and len(series) < 6):
            if rid not in SOFER:
                series.add(folder)
            out.append({"id": rid, "from": "emunas", "title": key.rsplit("/", 1)[-1], "sofer": rid in SOFER,
                        "url": "https://media.emunas.com/" + quote(key),
                        **({"start": 0, "seconds": int(dur)} if rid in SOFER else {"start": START, "seconds": SECONDS})})
    save(SAMPLE, {"seed": SEED, "recordings": out})
    for r in out:
        print(r["from"], r["id"], r.get("speaker_id"), r["title"], r["seconds"])
    print(round(sum(r["seconds"] for r in out) / 3600, 2), "hours")


def kg(*args):
    p = subprocess.run([sys.executable, "-P", os.path.join(SCRIPTS, "kg.py"), *args], capture_output=True, text=True)
    return p.returncode, (p.stdout + p.stderr).strip()


def user():
    """The account's name, asked once and kept in raw/yi_ab/."""
    p = os.path.join(RAW, "account.json")
    if not os.path.exists(p):
        out = kg("kernels", "list", "--mine")[1]
        m = re.search(r"^([\w-]+)/[\w-]+ ", out, re.M)
        if not m:
            raise SystemExit("Kaggle did not answer: " + out[-200:])
        save(p, {"user": m.group(1)})
    return load(p)["user"]


def cmd_push(a):
    import time
    u, d, k = user(), os.path.join(RAW, "dataset"), os.path.join(RAW, "kernel")
    for x in (d, k):
        os.makedirs(x, exist_ok=True)
    shutil.copy(SAMPLE, d)
    shutil.copy(os.path.join(SCRIPTS, "vast", "worker.py"), d)
    save(os.path.join(d, "dataset-metadata.json"), {"title": "yi-ab-input", "id": f"{u}/yi-ab-input", "licenses": [{"name": "other"}]})
    if not a.same_data:
        there = "ready" in kg("datasets", "status", f"{u}/yi-ab-input")[1].lower()
        code, out = kg("datasets", "version", "-p", d, "-m", "update") if there else kg("datasets", "create", "-p", d)
        print(out[-300:])
        if code:
            raise SystemExit("dataset failed")
        for _ in range(30):
            time.sleep(5)
            if "ready" in kg("datasets", "status", f"{u}/yi-ab-input")[1].lower():
                break
        else:
            raise SystemExit("dataset not ready")
    cfg = {"deadline_s": 900, "only": [SOFER[1], load(SAMPLE)["recordings"][0]["id"]], "seconds": 90} if a.smoke else {}
    if a.rest:
        cfg = {"deadline_s": 2400, "done": sorted("__".join(k) for k in results())}
    with open(os.path.join(HERE, "kernel.py"), encoding="utf-8") as f:
        src = f.read()
    mark = "CONFIG = None  # @@CONFIG@@"
    assert mark in src
    with open(os.path.join(k, "kernel.py"), "w", encoding="utf-8") as f:
        f.write(src.replace(mark, "CONFIG = " + repr(cfg)))
    save(os.path.join(k, "kernel-metadata.json"), {
        "id": f"{u}/yi-ab", "title": "yi-ab", "code_file": "kernel.py", "language": "python", "kernel_type": "script",
        "is_private": True, "enable_gpu": True, "enable_tpu": False, "enable_internet": True, "dataset_sources": [f"{u}/yi-ab-input"],
        "competition_sources": [], "kernel_sources": [], "model_sources": []})
    code, out = kg("kernels", "push", "-p", k, "-t", "1200" if a.smoke else "3000" if a.rest else "5400", "--accelerator", "NvidiaTeslaT4")
    print(out[-400:])
    if code:
        raise SystemExit("push failed")


def cmd_status(a):
    print(kg("kernels", "status", f"{user()}/yi-ab")[1])


def cmd_collect(a):
    d = os.path.join(RAW, a.to)
    os.makedirs(d, exist_ok=True)
    print(kg("kernels", "output", f"{user()}/yi-ab", "-p", d, "-o", "-q")[1][-300:])
    print(len(glob.glob(os.path.join(d, "out", "*.json"))), "transcripts")


# ---------------------------------------------------------------- scoring

def results(name="run"):
    return {(d["cond"], d["id"]): d for d in map(load, glob.glob(os.path.join(RAW, name, "out", "*.json")))}


def vocabulary(emunas, skip):
    """Words correctly spelled in Yiddish and Lashon Kodesh, as compare.norm writes them: emunas's published Yiddish write-ups
    (edited text, not transcripts; those of the sampled shiurim left out) at least 3 times, and all of Tanya."""
    from compare import norm
    c = collections.Counter()

    def walk(x):
        if isinstance(x, dict):
            for k, v in x.items():
                if k in ("text", "heading", "title") and isinstance(v, str):
                    c.update(norm(v))
                else:
                    walk(v)
        elif isinstance(x, list):
            for v in x:
                walk(v)
    for p in glob.glob(os.path.join(emunas, "data", "derived", "shiurim", "yi-*", "writeup.json")):
        meta = os.path.join(os.path.dirname(p), "meta.json")
        with open(meta, encoding="utf-8") as f:
            m = f.read()
        if not any(f'"{s}"' in m for s in skip):
            walk(load(p).get("yi"))
    good = {w for w, n in c.items() if n >= 3}
    tanya = set()
    for p in glob.glob(os.path.join(os.path.dirname(PROJ), "texts", "data", "tanya-*.jsonl")):
        with open(p, encoding="utf-8") as f:
            for line in f:
                tanya.update(norm(line))
    return good, {w for w in tanya if re.fullmatch(r"[א-ת]{3,}", w)}


def matched(ref, hyp):
    """Indexes of the reference's words that a best alignment finds in the hypothesis."""
    import difflib
    return {i for b in difflib.SequenceMatcher(None, ref, hyp, autojunk=False).get_matching_blocks() for i in range(b.a, b.a + b.size)}


def left_out(seq, batch):
    """The sequential text's segments of which the batched text covers less than 30% of the time: what batching passed over."""
    n = int(max([s[1] for s in seq + batch], default=0) * 10) + 1
    cov = [0] * n
    for s in batch:
        lo, hi = int(s[0] * 10), int(s[1] * 10)
        cov[lo:hi] = [1] * (hi - lo)
    out = []
    for s in seq:
        lo, hi = int(s[0] * 10), max(int(s[1] * 10), int(s[0] * 10) + 1)
        if sum(cov[lo:hi]) < 0.3 * (hi - lo):
            out.append(s)
    return out


def cmd_score(a):
    from compare import edits, norm
    from worker import is_loop
    sample, res = load(SAMPLE)["recordings"], results()
    good, tanya = vocabulary(a.emunas, {r["id"] for r in sample if r["from"] == "emunas"})
    print("vocabulary", len(good), "+ Tanya", len(tanya))
    known = good | tanya
    full = [r for r in sample if all((c, r["id"]) in res for c in CONDS)]
    words = {k: norm(" ".join(s[2] for s in d["segs"])) for k, d in res.items()}
    rows = []
    for r in full:
        x = {"id": r["id"], "from": r["from"], "seconds": r["seconds"]}
        ref = None
        if r.get("sofer"):
            ref = norm(" ".join(s[2] for s in load(os.path.join(a.emunas, "data", "transcripts", r["id"] + ".json"))["segments"]))
            lk = {i for i, w in enumerate(ref) if w in tanya and w not in YIDDISH}
        for c in CONDS:
            w, segs = words[c, r["id"]], res[c, r["id"]]["segs"]
            chunks, cur, t = [], [], None
            for s in segs:
                if t is not None and s[1] - t > 30:
                    chunks.append(" ".join(cur))
                    cur, t = [], None
                t = s[0] if t is None else t
                cur.append(s[2])
            chunks.append(" ".join(cur))
            heb = [z for z in w if re.search("[א-ת]", z)]
            x[c] = {"words": len(w), "unknown": sum(z not in known for z in heb), "hebrew_letters": len(heb),
                    "loops": sum(is_loop(z) for z in chunks), "secs": res[c, r["id"]]["secs"]}
            if ref:
                ok = matched(ref, w)
                x[c].update(ref_words=len(ref), edits=edits(ref, w), lk=len(lk), lk_found=len(lk & ok))
        for p, q in (("turbo-batch", "large-batch"), ("turbo-seq", "large-seq"), ("turbo-batch", "large-seq"), ("large-batch", "large-seq")):
            x[f"{p} vs {q}"] = edits(words[q, r["id"]], words[p, r["id"]])
        for m in ("turbo", "large"):
            gap = left_out(*(res[f"{m}-{how}", r["id"]]["segs"] for how in ("seq", "batch")))
            w = [z for z in norm(" ".join(s[2] for s in gap)) if re.search("[א-ת]", z)]
            x[f"{m}: left out by batching"] = {"seconds": round(sum(s[1] - s[0] for s in gap)), "words": len(w), "unknown": sum(z not in known for z in w)}
        rows.append(x)
    summary = {}
    for grp in ("archive", "emunas", "all"):
        g = [x for x in rows if grp in (x["from"], "all")]
        if not g:
            continue
        hours = sum(x["seconds"] for x in g) / 3600
        summary[grp] = {"recordings": len(g), "hours": round(hours, 2)}
        for c in CONDS:
            t = collections.Counter()
            for x in g:
                t.update(x[c])
            summary[grp][c] = {"words_per_hour": round(t["words"] / hours), "unknown_words_pct": round(100 * t["unknown"] / t["hebrew_letters"], 1),
                               "loops_per_hour": round(t["loops"] / hours, 2), "x_real_time": round(hours * 3600 / t["secs"], 1),
                               **({"sofer_wer_pct": round(100 * t["edits"] / t["ref_words"], 1),
                                   "sofer_lashon_kodesh_found_pct": round(100 * t["lk_found"] / t["lk"], 1)} if t["ref_words"] else {})}
        for k in [k for k in g[0] if " vs " in k]:
            summary[grp][k + " (words that differ, %)"] = round(100 * sum(x[k] for x in g) / sum(x[k.split(" vs ")[1]]["words"] for x in g), 1)
        for m in ("turbo", "large"):
            t = collections.Counter()
            for x in g:
                t.update(x[f"{m}: left out by batching"])
            summary[grp][f"{m}: left out by batching"] = {"seconds_per_hour": round(t["seconds"] / hours), "words_per_hour": round(t["words"] / hours),
                                                          "unknown_words_pct": round(100 * t["unknown"] / t["words"], 1)}
        better = [sum(x["large-" + m]["unknown"] / x["large-" + m]["hebrew_letters"] < x["turbo-" + m]["unknown"] / x["turbo-" + m]["hebrew_letters"]
                      for x in g) for m in ("batch", "seq")]
        summary[grp]["large has fewer unknown words in (batch, seq)"] = better
    temps = [t for (c, _), d in res.items() if c == "large-seq" for t in {tuple(t) for t in d["temps"]}]
    windows = {}
    for t in temps:
        windows.setdefault(len(windows), t)
    summary["large-seq windows"] = {"n": len(temps), "decoded_at_temperature_above_0": sum(t[1] > 0 for t in temps),
                                    "kept_though_over_2.4": sum(t[2] > 2.4 for t in temps)}
    save(os.path.join(DATA, "scores.json"), {"summary": summary, "recordings": rows})
    print(json.dumps(summary, ensure_ascii=False, indent=1))


YIDDISH = set("איז און דער דאס די אין פון מען נאר אויך ווי האט האב זיי זיך מיר דאך יעדע אבער אזוי אלע אלץ ער זאל איך דעם דען וואס וועט ווען".split())


# ---------------------------------------------------------------- the listening sheet

def between(segs, a, b):
    return " ".join(s[2] for s in segs if a <= (s[0] + s[1]) / 2 < b)


def clips():
    """Two random half-minutes of each recording, turbo and large-v3 (both with the archive's settings) in a random order."""
    sample, res, rnd = load(SAMPLE)["recordings"], results(), random.Random(SEED + 1)
    items, key = [], {}
    for r in sample:
        if not all((c, r["id"]) in res for c in ("turbo-batch", "large-batch")):
            continue
        n = r["seconds"] // 30
        for k in sorted(rnd.sample(range(1, n - 1), min(2, n - 2))):
            t = {c: between(res[c, r["id"]]["segs"], k * 30, k * 30 + 30) for c in ("turbo-batch", "large-batch")}
            if min(len(x.split()) for x in t.values()) < 20:
                continue
            order = rnd.sample(list(t), 2)
            i = len(items) + 1
            key[i] = order
            items.append((i, r, r["start"] + k * 30, [t[c] for c in order]))
    return items, key


def cmd_clips(a):
    """Cut the sheet's audio on Kaggle (CPU, no GPU quota) into raw/yi_ab/clips/."""
    import time
    k, name = os.path.join(RAW, "clipkernel"), f"{user()}/yi-ab-clips"
    os.makedirs(k, exist_ok=True)
    with open(os.path.join(HERE, "clips.py"), encoding="utf-8") as f:
        src = f.read()
    mark = "CLIPS = []  # @@CLIPS@@"
    assert mark in src
    with open(os.path.join(k, "kernel.py"), "w", encoding="utf-8") as f:
        f.write(src.replace(mark, "CLIPS = " + repr([[i, r["url"], at] for i, r, at, _ in clips()[0]]) + "  #"))
    save(os.path.join(k, "kernel-metadata.json"), {
        "id": name, "title": "yi-ab-clips", "code_file": "kernel.py", "language": "python", "kernel_type": "script", "is_private": True,
        "enable_gpu": False, "enable_tpu": False, "enable_internet": True, "dataset_sources": [], "competition_sources": [],
        "kernel_sources": [], "model_sources": []})
    code, out = kg("kernels", "push", "-p", k, "-t", "1200")
    print(out[-300:])
    if code:
        raise SystemExit("push failed")
    while not re.search("COMPLETE|ERROR|CANCEL", kg("kernels", "status", name)[1]):
        time.sleep(60)
    print(kg("kernels", "output", name, "-p", os.path.join(RAW, "clips"), "-o", "-q")[1][-300:])


def cmd_sheet(a):
    """One page with its audio inside, so it plays anywhere."""
    import base64
    items, key = clips()
    snd = {}
    for i, *_ in items:
        with open(os.path.join(RAW, "clips", f"q{i}.mp3"), "rb") as f:
            snd[i] = "data:audio/mpeg;base64," + base64.b64encode(f.read()).decode()
    e = html.escape
    body = "".join(f"""<section id="q{i}"><h2>{i} <small>{e(r['title'] or '')}</small></h2>
<audio controls preload="metadata" src="{snd[i]}"></audio>
<div class="two">{''.join(f'<div><b>{n}</b><p dir="rtl" lang="yi">{e(x)}</p></div>' for n, x in zip('AB', texts))}</div>
<fieldset>{''.join(f'<label><input type="radio" name="q{i}" value="{v}"> {lab}</label>' for v, lab in (('A', 'A is better'), ('B', 'B is better'), ('=', 'Same')))}</fieldset></section>""" for i, r, at, texts in items)
    page = f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Yiddish transcripts: A or B?</title><meta name="claude:search" content="A blind listening test of two Yiddish speech-to-text models. Each half-minute clip has two texts, A and B; the listener picks the closer one and copies a line of answers.">
<style>:root{{color-scheme:light dark}}:root[data-theme=light]{{color-scheme:light}}:root[data-theme=dark]{{color-scheme:dark}}body{{font:16px/1.5 system-ui;max-width:900px;margin:auto;padding:16px 16px 110px}}section{{border-top:1px solid #8886;padding:12px 0}}h2{{font-size:18px;margin:0 0 8px}}small{{font-weight:400;opacity:.7}}audio{{width:100%}}.two{{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(280px,1fr))}}p{{font-size:19px;margin:4px 0}}fieldset{{border:0;padding:0;display:flex;flex-wrap:wrap;gap:8px}}label{{padding:10px 12px;border:1px solid #8886;border-radius:8px}}#bar{{position:fixed;inset:auto 0 0;padding:12px 16px;background:Canvas;border-top:1px solid #8886}}#o{{flex:1;min-width:0;font:16px monospace}}#r{{display:flex;gap:8px}}button{{font:inherit;padding:8px 16px;min-height:44px}}</style></head><body>
<h1>Which text is closer to what is said?</h1><p>Each clip is about 30 seconds. The order of A and B is random. The first and last words may be cut. You can stop at any point: press Copy at the bottom and paste the line to Claude.</p>
{body}<div id="bar"><span id="n">0 of {len(items)}</span><div id="r"><input id="o" readonly aria-label="Your answers, to copy" onclick="this.select()"><button id="c">Copy</button></div></div>
<script>const show=()=>{{const c=[...document.querySelectorAll('input[type=radio]:checked')];document.getElementById('n').textContent=c.length+' of {len(items)}';document.getElementById('o').value=c.map(x=>x.name.slice(1)+x.value).join(' ');try{{localStorage.yiab=document.getElementById('o').value}}catch(e){{}}}};
try{{for(const s of (localStorage.yiab||'').split(' ')){{const m=s.match(/^(\\d+)([AB=])$/);if(m){{const x=document.querySelector(`input[name=q${{m[1]}}][value="${{m[2]}}"]`);if(x)x.checked=true}}}}}}catch(e){{}}
document.addEventListener('change',show);show();
for(const p of document.querySelectorAll('audio'))p.addEventListener('play',()=>{{for(const q of document.querySelectorAll('audio'))if(q!==p)q.pause()}});
document.getElementById('c').addEventListener('click',async ev=>{{const o=document.getElementById('o');o.select();try{{await navigator.clipboard.writeText(o.value);ev.target.textContent='Copied'}}catch(e){{ev.target.textContent='Copy it by hand'}}setTimeout(()=>ev.target.textContent='Copy',2000)}});</script></body></html>"""
    with open(os.path.join(RAW, "listen.html"), "w", encoding="utf-8") as f:
        f.write(page.replace("\ufffd", "&#xFFFD;"))     # a broken character in a transcript: publishing refuses it bare
    save(os.path.join(RAW, "listen-key.json"), key)
    print(len(items), "clips")


def tally(answers, key):
    """'1A 2= 3B' against the key -> votes for each condition."""
    t = collections.Counter()
    for i, v in re.findall(r"(\d+)([AB=])", answers):
        t["same" if v == "=" else key[i]["AB".index(v)]] += 1
    return dict(t)


def cmd_votes(a):
    print(tally(a.answers, load(os.path.join(RAW, "listen-key.json"))))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=["sample", "push", "status", "collect", "score", "clips", "sheet", "votes"])
    ap.add_argument("--emunas", default=os.path.join(PROJ, "..", "..", "emunas"))
    ap.add_argument("--smoke", action="store_true")
    ap.add_argument("--rest", action="store_true", help="push: only what raw/yi_ab/run/ does not have yet")
    ap.add_argument("--same-data", action="store_true", help="push: the dataset is up already")
    ap.add_argument("--to", default="run")
    ap.add_argument("--answers", default="", help="votes: the line from the listening sheet")
    a = ap.parse_args()
    globals()["cmd_" + a.cmd](a)


if __name__ == "__main__":
    main()
