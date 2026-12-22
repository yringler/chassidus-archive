"""Which language does the teacher speak: the evidence from full transcripts by the Hebrew AND the Yiddish model.

    python -P transcripts/scripts/vast/settle_lang.py QUEUE.jsonl [--write transcripts/data/held_language.jsonl]

QUEUE rows carry `why`: `held` (to settle) or `cal:he` / `cal:yi` (known classes, for the thresholds). Reads the kept
transcripts (records.py). Both models hear the same 30 s chunks, so each chunk is judged on its own:

  yi    the Yiddish model's text reads as Yiddish (YI_WORDS at least YI_MIN per 100 words) and the Yiddish model is
        not clearly the less confident (its log-prob at least the Hebrew model's - LP)
  he    the Hebrew model's text has the words of spoken Hebrew (HE_SPOKEN at least HE_MIN per 100) and the chunk is not yi
  text  neither: a passage read in Lashon Kodesh (no Yiddish function words, none of spoken Hebrew), or unclear

A class taught in Yiddish shows `yi` chunks through its whole length, with `text` between them; one taught in Hebrew shows
`he` and almost no `yi`. `decide` turns the shares into a verdict; docs/vast.md has the calibration.
"""
import argparse
import collections
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(HERE))
import records as R  # noqa: E402
from rule_lang import HE_WORDS, YI_WORDS  # noqa: E402

HOME = os.environ.get("VAST_HOME") or os.path.join(os.path.expanduser("~"), "vast-transcripts")
# Words of Hebrew as it is spoken in a class, which the read text (Rashi, Zohar, maamarim) does not use
HE_SPOKEN = (HE_WORDS - {"של", "הוא", "היא", "גם", "אומר", "כאן", "למה", "היום", "צריך"}) | {
    "אז", "יש", "לנו", "אני", "אנחנו", "משהו", "קצת", "ככה", "נכון", "עוד", "רק", "אפשר", "לא", "אוקיי", "רואים"}
YI_MIN, HE_MIN, LP = 14.0, 12.0, 0.02


def rate(text, vocab):
    w = re.findall(r"[^\W\d_]+", re.sub(r"[\"'׳״’]", "", text))
    return (100.0 * sum(x in vocab for x in w) / len(w) if w else 0.0), len(w)


def chunks(rec):
    """Phrases joined back into the 30 s chunks they came from: they share the chunk's confidences."""
    out = []
    for s in rec["segments"]:
        k = tuple(s[3:6])
        if out and out[-1]["k"] == k and s[1] - out[-1]["a"] < 200:
            out[-1]["b"], out[-1]["text"] = s[1], out[-1]["text"] + " " + s[2]
        else:
            out.append({"k": k, "a": s[0], "b": s[1], "text": s[2], "lp": s[3]})
    return out


def label(h, y):
    ry, ny = rate(y["text"], YI_WORDS)
    rh, nh = rate(h["text"], HE_SPOKEN)
    if min(ny, nh) < 8:
        return None, ry, rh
    if ry >= YI_MIN and y["lp"] >= h["lp"] - LP:
        return "yi", ry, rh
    if rh >= HE_MIN and h["lp"] > y["lp"]:
        return "he", ry, rh
    return "text", ry, rh


def evidence(he, yi):
    ys = chunks(yi)
    seq = []
    for h in chunks(he):
        y = max(ys, key=lambda c: min(c["b"], h["b"]) - max(c["a"], h["a"]), default=None)
        if y is None or min(y["b"], h["b"]) - max(y["a"], h["a"]) < 5:
            continue
        lab, ry, rh = label(h, y)
        if lab:
            seq.append({"t": h["a"], "lab": lab, "ry": ry, "rh": rh, "gap": h["lp"] - y["lp"], "he": h["text"], "yi": y["text"]})
    n = len(seq) or 1
    c = collections.Counter(s["lab"] for s in seq)
    third = max(1, len(seq) // 3)
    return {"chunks": len(seq), "yi": round(c["yi"] / n, 3), "he": round(c["he"] / n, 3), "text": round(c["text"] / n, 3),
            "yi_by_third": [round(sum(s["lab"] == "yi" for s in seq[i * third: (i + 1) * third]) / third, 2) for i in range(3)],
            "lp_he_minus_yi": round((he["avg_logprob"] or 0) - (yi["avg_logprob"] or 0), 3)}, seq


def decide(ev):
    """(verdict, confidence) from the shares."""
    a, b = ev["yi"], ev["he"]
    if ev["chunks"] < 6:
        return "unclear", "low"
    if a >= 0.25 and a >= 2 * b:
        return "yi", "high" if a >= 0.5 and min(ev["yi_by_third"]) > 0 else "medium"
    if b >= 0.25 and b >= 2 * a:
        return "he", "high" if b >= 0.5 and a <= 0.1 else "medium"
    return "unclear", "low"


def load(home, qid, sid):
    out = {}
    for m in ("he", "yi"):
        p = R.path(home, qid, m, sid)
        if not os.path.exists(p):
            return None
        out[m] = R.check(p)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("queue")
    ap.add_argument("--settings", default="fp16-beam5-b16-vad2-words-repair,fp16-beam5-b16-vad-words-repair",
                    help="settings ids, the best first: each recording is judged on the first it has")
    ap.add_argument("--write")
    ap.add_argument("--show", help="print one recording's chunks")
    a = ap.parse_args()
    with open(a.queue, encoding="utf-8") as f:
        q = [json.loads(x) for x in f if x.strip()]
    rows, tab = [], collections.Counter()
    for r in q:
        if a.show and r["qid"] != a.show:
            continue
        t = next((x for x in (load(HOME, r["qid"], sid) for sid in a.settings.split(",")) if x), None)
        if not t:
            print("no transcript", r["qid"])
            continue
        ev, seq = evidence(t["he"], t["yi"])
        v, conf = decide(ev)
        tab[(r["why"], v, conf)] += 1
        rows.append({"qid": r["qid"], "why": r["why"], "dur_s": r["dur"], "verdict": v, "conf": conf, **ev, "seq": seq})
        if a.show:
            for s in seq:
                print(f"{s['t']:7.0f} {s['lab']:5} yi {s['ry']:4.0f} he {s['rh']:4.0f} gap {s['gap']:+.2f}\n    Y {s['yi'][:150]}\n    H {s['he'][:150]}")
    for k, n in sorted(tab.items()):
        print(*k, n)
    if not a.show:
        for r in rows:
            print(r["why"], r["qid"], r["verdict"], r["conf"], "yi", r["yi"], "he", r["he"], "text", r["text"], r["yi_by_third"],
                  r["lp_he_minus_yi"], r["chunks"])
    if a.write:
        def quote(r):
            """The clearest Yiddish (or Hebrew) explanation heard, as evidence: its time and first words."""
            w = "yi" if r["verdict"] != "he" else "he"
            c = [s for s in r["seq"] if s["lab"] == w] or r["seq"]
            s = max(c, key=lambda s: s["ry"] if w == "yi" else s["rh"])
            return {"at_s": round(s["t"]), "model": w, "text": " ".join(s[w].split()[:22])}
        out = [{"key": 10 ** 13 + int(r["qid"].split(":")[1]), "qid": r["qid"], "spoken_lang": r["verdict"] if r["verdict"] != "unclear" else None,
                "spoken_lang_method": "transcript_he_yi", "spoken_lang_conf": r["conf"], "dur_s": round(r["dur_s"]), "chunks": r["chunks"],
                "share_yi": r["yi"], "share_he": r["he"], "share_text": r["text"], "share_yi_by_third": r["yi_by_third"],
                "lp_he_minus_yi": r["lp_he_minus_yi"], "quote": quote(r)} for r in sorted(rows, key=lambda r: r["qid"]) if r["why"] == "held"]
        with open(a.write, "w", encoding="utf-8", newline="\n") as f:
            f.writelines(json.dumps(r, ensure_ascii=False) + "\n" for r in out)


if __name__ == "__main__":
    main()
