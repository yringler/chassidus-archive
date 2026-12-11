#!/usr/bin/env python3
"""Compare our hand-made hemshech order (unified/data/vocab/hemshechim.json) with the
Kehot מפתח rows (data/hemshech_toc.json), through the hand-made crosswalk
data/vocab_crosswalk.json. Read-only: prints the counts and lists used in
docs/hemshech-toc.md. Fails if the crosswalk does not cover every entry of ours exactly
once, names a מפתח row that does not exist or uses one twice, or labels an occasion
'settled' for an entry we did not mark uncertain.

Usage: python3 -I hebrewbooks/scripts/compare.py
"""
import json
import os
import sys
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
PROJECT = os.path.dirname(HERE)
REPO = os.path.dirname(PROJECT)


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def longest_increasing(seq):
    """Indices of one longest strictly increasing subsequence of seq."""
    best = []  # best[i] = (length, prev) ending at i
    for i, x in enumerate(seq):
        cand = (1, None)
        for j in range(i):
            if seq[j] < x and best[j][0] + 1 > cand[0]:
                cand = (best[j][0] + 1, j)
        best.append(cand)
    if not best:
        return set()
    i = max(range(len(seq)), key=lambda k: best[k][0])
    out = set()
    while i is not None:
        out.add(i)
        i = best[i][1]
    return out


def main():
    vocab = load(os.path.join(REPO, "unified", "data", "vocab", "hemshechim.json"))
    toc = load(os.path.join(PROJECT, "data", "hemshech_toc.json"))["rows"]
    cw = load(os.path.join(PROJECT, "data", "vocab_crosswalk.json"))["rows"]
    errors = []
    for h in vocab["hemshechim"]:
        hem = h["key"]
        ours = h["maamarim"]
        rows = {r["no"]: r for r in toc if r["hemshech"] == hem}
        links = {c["key"]: c for c in cw if c["hemshech"] == hem}
        keys = [m["key"] for m in ours]
        if sorted(keys) != sorted(links):
            errors.append(f"{hem}: crosswalk keys differ: missing {set(keys) - set(links)}, extra {set(links) - set(keys)}")
            continue
        used = Counter(n for c in links.values() for n in c["toc_no"])
        for n, k in used.items():
            if n not in rows:
                errors.append(f"{hem}: toc_no {n} does not exist")
            if k > 1:
                errors.append(f"{hem}: toc_no {n} used {k} times")
        for m in ours:
            c = links[m["key"]]
            if c["when"] == "settled" and not m.get("uncertain"):
                errors.append(f"{hem} {m['key']}: 'settled' but not uncertain in hemshechim.json")
            if c["match"] == "none" and c["toc_no"] or c["match"] == "split" and len(c["toc_no"]) != 2:
                errors.append(f"{hem} {m['key']}: match {c['match']} with toc_no {c['toc_no']}")

        matched = [m for m in ours if links[m["key"]]["toc_no"]]
        firsts = [links[m["key"]]["toc_no"][0] for m in matched]
        keep = longest_increasing(firsts)
        moved = [m for i, m in enumerate(matched) if i not in keep]
        years = sorted({m["year"] for m in ours})
        in_years = [r for r in rows.values() if r["year"] in years]
        missing = [r for r in in_years if r["no"] not in used]
        print(f"## {hem}")
        print(f"ours: {len(ours)} entries ({sum(1 for m in ours if m.get('uncertain'))} uncertain), years {years}")
        print(f"מפתח: {len(rows)} rows in all, {len(in_years)} in our years")
        print("match:", dict(Counter(links[k]['match'] for k in keys)))
        print("when:", dict(Counter(links[k]['when'] for k in keys)))
        print(f"מפתח rows matched: {len(used)}; in our years but missing from ours: {len(missing)}")
        print("uncertain entries that the מפתח settles or fills:",
              sum(1 for m in ours if m.get("uncertain") and links[m["key"]]["when"] in ("settled", "filled")))
        print("out of order (not in the longest run that agrees with the מפתח):")
        for m in moved:
            print(f"  {keys.index(m['key']) + 1} {m['key']} -> מפתח {links[m['key']]['toc_no']}")
        print("differs / split / probable / none:")
        for m in ours:
            c = links[m["key"]]
            if c["match"] != "same" or c["when"] == "differs":
                print(f"  {keys.index(m['key']) + 1} {m['key']} {c['match']} {c['when']} {c['toc_no']}: {c.get('comment', '')}")
        print("missing from ours, by year:")
        for y in years:
            ms = [r for r in missing if r["year"] == y]
            print(f"  {y} ({len(ms)}): " + "; ".join(f"{r['no_he']}. {r['dibur']} ({r['said']})" for r in ms))
        later = [r for r in rows.values() if r["year"] not in years]
        if later:
            print(f"מפתח rows in years we don't list: {len(later)} ({min(r['year'] for r in later)}–{max(r['year'] for r in later)})")
        print()
    for e in errors:
        print("ERROR", e, file=sys.stderr)
    if errors:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
