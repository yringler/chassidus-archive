"""Choose the 60 test recordings, 20 in each language (../docs/plan.md section 4) -> ../data/test_set.json.

The choice is fixed: within each kind, recordings are ordered by a hash of their id, and a teacher is used once per
language while others are left. Copies, the Rebbe's own voice and niggunim are out. Only recordings whose language the
audio pass settled with high confidence, or the catalog states, so a wrong language does not spoil the test.
"""
import hashlib
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import transcript as T    # noqa: E402  (also puts transcripts/scripts on the path)
import sources            # noqa: E402
import wanted             # noqa: E402

OLD = 5770          # Hebrew year (2009-10). Dated recordings before 5750 are nearly all the Rebbe's own voice
#        kind               how many, instructions, minutes from-to, recorded before OLD
KINDS = (("old_tape",       3, "text", (15, 60), True),
         ("text",           6, "text", (15, 60), False),
         ("text_long",      1, "text", (76, 150), False),
         ("farbrengen",     5, "farbrengen", (15, 60), False),
         ("farbrengen_long", 1, "farbrengen", (76, 150), False),
         ("daily",          3, "daily", (5, 20), False),
         ("very_short",     1, "daily", (1, 5), False))


def pool():
    dates = {r["rid"]: r.get("taught_year") for r in sources.jsonl("unified/data/recording_dates/*.jsonl")}
    sure = {r["qid"]: r["spoken_lang"] for r in sources.jsonl("transcripts/data/lang/*.jsonl")
            if r["spoken_lang_conf"] == "high" and not r["mixed"] and r["applied_lang"] == r["spoken_lang"]}
    copy_of = wanted.copies()
    for t in sources.targets():
        lang = sure.get(t["qid"]) or (t["lang"] if t["src"] == "hm" and t["lang"] != "he" else None)   # its 4 "Hebrew" rows: rid:2413 is Yiddish
        if lang and t["dur"] and t["qid"] not in copy_of and wanted.skip(t, {}, {}) is None:
            year = dates.get(t.get("rid"))
            yield dict(t, lang=lang, taught=year, who=t["speaker_id"] or t["src"])


def main():
    rows = sorted(pool(), key=lambda t: hashlib.sha256(("test1" + t["qid"]).encode()).hexdigest())
    out, short = [], []
    for lang in ("he", "yi", "en"):
        used, taken = {}, set()
        for kind, n, variant, (lo, hi), old in KINDS:
            for _ in range(n):
                fit = [t for t in rows if t["lang"] == lang and t["qid"] not in taken and lo * 60 <= t["dur"] < hi * 60
                       and wanted.variant(t) == variant and (not old or (t["taught"] or 9999) < OLD)]
                if not fit:
                    short.append((lang, kind))
                    fit = [t for t in rows if t["lang"] == lang and t["qid"] not in taken and 900 <= t["dur"] < 3600
                           and wanted.variant(t) == "text"]
                t = min(fit, key=lambda x: used.get(x["who"], 0))      # the least used teacher, then the hash order
                used[t["who"]] = used.get(t["who"], 0) + 1
                taken.add(t["qid"])
                out.append({"qid": t["qid"], "lang": lang, "kind": kind, "variant": wanted.variant(t), "dur_s": round(t["dur"]),
                            "speaker_id": t["speaker_id"], "taught_year": t["taught"], "url": t["url"]})
    path = os.path.join(HERE, "..", "data", "test_set.json")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False) for r in out) + "\n]\n")
    print(len(out), "recordings,", round(sum(r["dur_s"] for r in out) / 3600, 1), "h. No match, replaced by a text class:", short)


if __name__ == "__main__":
    main()
