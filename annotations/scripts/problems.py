"""List the transcripts that need another look: wrong language, unreadable, stopping early (../docs/runbook.md, "Transcripts
with problems").

    python3 annotations/scripts/problems.py [--repo <private repository>] [--write]

Reads what is already saved, and no transcript: status lines (skipped as grade D), the current result of each recording,
../../transcripts/data/lang_check.jsonl (unread ones judged from three excerpts), and what people and reading agents reported
by hand in overrides/problems.jsonl. Writes problems/transcripts.jsonl in the private repository, one line for each recording.
It is made again from nothing each time: correct it in overrides/problems.jsonl, never in the list. Without --write it counts.
"""
import argparse
import collections
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import results as R       # noqa: E402
import sources            # noqa: E402
import transcript as T    # noqa: E402

# The first that fits is the recording's kind; the others are in `also`.
KINDS = ("wrong_language", "unreadable", "ends_early", "part_language", "garbled")
HAND = (*KINDS, "listen", "fine")       # by hand also: someone should listen; nothing is wrong, leave it out
WHOLE, PART = 0.6, 0.2    # share of the recording in garbled stretches whose note names another language
GARBLED = 0.5             # share of the recording in garbled stretches of any sort
END = 0.7                 # the outline ends before this share of the audio
NAMED = {"yi": re.compile(r"\bYiddish\b", re.I), "other": re.compile(r"\b(Ukrainian|Russian)\b", re.I)}
SKIP = re.compile(r"(\w\w) model on a recording in (\w\w)")
MERGE = 30                # seconds between two stretches that are given as one


def seconds(spans):
    """-> (the stretches, close ones given as one; the seconds in them, without the gaps)"""
    out, n, last = [], 0, 0
    for s, e in sorted(spans):
        n += max(0, e - max(s, last))
        last = max(last, e)
        if out and s <= out[-1][1] + MERGE:
            out[-1][1] = max(out[-1][1], e)
        else:
            out.append([s, e])
    return out, n


def from_result(core, length):
    """{kind: facts} of one result."""
    q, out = core["quality"], {}
    if q["insufficient"] or q["score"] == 1:
        out["unreadable"] = {}
    if not length:
        return out
    for lang, name in NAMED.items():
        spans, n = seconds((g["s"], g["e"]) for g in q["garbled"] if name.search(g["note"] or ""))
        if lang != core["made"]["language"] and n >= PART * length:
            out["wrong_language" if n >= WHOLE * length else "part_language"] = {"seems": lang, **({} if n >= WHOLE * length else {"spans": spans})}
    if seconds((g["s"], g["e"]) for g in q["garbled"])[1] >= GARBLED * length:
        out["garbled"] = {}
    end = max((o["e"] for o in core["outline"]), default=0)
    if 0 < end < END * length:
        out["ends_early"] = {"text_ends": end}
    return out


def from_check(row):
    """{kind: facts} of a row of lang_check.jsonl."""
    told, v = row["told"], row["verdict"]
    if v in ("yi", "mix"):
        return {"wrong_language": {"seems": "yi"}}
    if v == "other":
        return {"wrong_language": {"seems": {"he": "en", "en": "he"}[told]}}
    return {"unreadable": {}} if v == "bad" else {}        # `part`, a little Yiddish in an English class, is not listed


def entry(qid, found, old, files, method, date, langs, score=None, grade=None):
    """One line of the list. `old`: the row of the transcript that was judged; `files`: every row of the recording."""
    kinds = [k for k in HAND if k in found]
    seems = next((found[k]["seems"] for k in kinds if found[k].get("seems")), None)
    newer = [f for f in files if not f.get("partial") and f["content_id"] != old["content_id"]
             and (f["lang"] == seems if seems in ("he", "yi", "en") else f["made"] > old["made"])]
    new = max(newer, key=lambda f: f["made"]) if newer else None
    todo = "read_again" if new else "listen" if kinds[0] == "listen" else "wait_yiddish" if (seems or langs.get(qid)) == "yi" else "transcribe"
    row = {"qid": qid, "kind": kinds[0], "also": kinds[1:], "todo": todo,
           "transcribed_as": old["lang"], "seems": seems, "archive_lang": langs.get(qid), "dur_s": round(old["audio_s"]),
           "score": score, "grade": grade, "method": method, "found": date[:10], "transcript": old["r2_key"], "new_transcript": new and new["r2_key"]}
    for k in kinds:
        row.update({x: y for x, y in found[k].items() if x in ("spans", "text_ends", "note")})
    return row


def build(repo, files, checked, langs):
    """-> the rows, in order of kind and recording."""
    have, by = collections.defaultdict(list), {}
    for f in files:
        have[f["qid"]].append(f)
        by[f["content_id"]] = f
    out, read, approvals = {}, set(), R.approved(repo)
    done = collections.defaultdict(list)
    for r in R.statuses(repo).values():
        done[r["qid"]].append(r)
    for qid, rows in done.items():
        name = R.current(repo, qid, approvals)
        if name:
            core = T.read_json(os.path.join(R.folder(repo, qid), name + ".core.json"))
            old = by.get(core["made"]["transcript_content_id"])
            read.add(qid)
            found = old and from_result(core, old["audio_s"])
            if found:
                out[qid] = entry(qid, found, old, have[qid], "reading", core["made"]["date"], langs, core["quality"]["score"], core["made"]["grade"])
            continue
        skipped = [r for r in rows if r["status"] == "skipped"]
        if skipped:
            r = max(skipped, key=lambda r: r["at"])
            old = by.get(r["job"].split("|")[1])
            m = SKIP.search(r["facts"].get("why", ""))
            if old:
                out[qid] = entry(qid, {"wrong_language": {"seems": m[2]}} if m else {"unreadable": {}}, old, have[qid], "grade", r["at"], langs, grade="D")
    keys = {f["r2_key"]: f for f in files}
    for r in checked:       # only where nobody has read the recording, and no transcript in the right language is there yet
        found, old = from_check(r), keys.get(r["r2_key"])
        if found and old and r["qid"] not in read and r["qid"] not in out:
            row = entry(r["qid"], found, old, have[r["qid"]], "excerpts", "2026-12-23", langs)
            if row["todo"] != "read_again":
                out[r["qid"]] = row
    for r in by_hand(repo):
        qid = r["qid"]
        if r["kind"] == "fine" and not r.get("of"):
            out.pop(qid, None)
            continue
        old = next((f for f in have[qid] if f["r2_key"] == (r.get("transcript") or out.get(qid, {}).get("transcript"))), None) or \
            min((f for f in have[qid] if not f.get("partial")), key=lambda f: f["made"], default=None)
        if not old:
            print(f"{qid}: no transcript, left out", file=sys.stderr)
            continue
        was = out.get(qid, {})
        found = {k: {x: was[x] for x in ("spans", "text_ends") if x in was} for k in [was.get("kind"), *was.get("also", [])] if k}
        if was.get("seems"):
            found[was["kind"]]["seems"] = was["seems"]
        if r["kind"] == "fine":         # only one kind is settled; what else was found stays
            found.pop(r["of"], None)
            if found:
                out[qid] = entry(qid, found, old, have[qid], was["method"], was["found"], langs, was["score"], was["grade"])
            else:
                out.pop(qid, None)
            continue
        facts = {x: r[x] for x in ("seems", "spans", "text_ends", "note") if r.get(x) is not None}
        found = {r["kind"]: {**found.pop(r["kind"], {}), **facts}, **found}
        row = entry(qid, found, old, have[qid], "reported", r["at"], langs, was.get("score"), was.get("grade"))
        if r.get("seems"):
            row["seems"] = r["seems"]
        out[qid] = row
    return sorted(out.values(), key=lambda r: (HAND.index(r["kind"]), r["qid"].split(":")[0], int(r["qid"].split(":")[1])))


def by_hand(repo):
    p = os.path.join(repo, "overrides", "problems.jsonl")
    rows = [json.loads(x) for x in T.read(p).splitlines()] if os.path.exists(p) else []
    for r in rows:
        if r.get("kind") not in HAND or r.get("of", KINDS[0]) not in KINDS or not r.get("qid") or not r.get("at"):
            raise ValueError(f"overrides/problems.jsonl: needs qid, at, and a kind of {', '.join(HAND)}: {r}")
    return rows


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--repo")
    ap.add_argument("--write", action="store_true")
    a = ap.parse_args(argv)
    repo = R.home(a.repo)
    rows = build(repo, [f for f in sources.jsonl("transcripts/data/files/*/*.jsonl") if f.get("uploaded")],
                 sources.jsonl("transcripts/data/lang_check.jsonl"), T.spoken_langs())
    count, hours = collections.Counter(), collections.Counter()
    for r in rows:
        k = (r["kind"], r["method"], r["todo"])
        count[k] += 1
        hours[k] += r["dur_s"] / 3600
    for k in sorted(count, key=lambda k: (HAND.index(k[0]), k)):
        print(f"{k[0]:15} {k[1]:9} {k[2]:11} {count[k]:5} {hours[k]:7.1f} h")
    print(f"{len(rows)} recordings, {sum(hours.values()):.0f} h")
    if a.write:
        p = os.path.join(repo, "problems", "transcripts.jsonl")
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8", newline="\n") as f:
            f.writelines(json.dumps(r, ensure_ascii=False) + "\n" for r in rows)
        print("wrote", p)
    return 0


if __name__ == "__main__":
    sys.exit(main())
