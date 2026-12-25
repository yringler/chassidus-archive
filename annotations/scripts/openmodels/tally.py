"""Unmask the judges' verdicts.   python3 tally.py VERDICTS.json KEY.json"""
import collections
import json
import statistics as st
import sys

R, K = json.load(open(sys.argv[1])), json.load(open(sys.argv[2]))
R = R.get("result", R) if isinstance(R, dict) else R
rows, beat = collections.defaultdict(list), collections.defaultdict(collections.Counter)
for r in R:
    k, g = K[r["id"]], r["v"]
    place = {k[x]: i for i, t in enumerate(g["ranking"]) for x in t}
    assert set(place) == set(k.values()) == {k[x["letter"]] for x in g["guides"]}, r["id"]
    for x in g["guides"]:
        n = k[x["letter"]]
        better = sum(p < place[n] for p in place.values())
        rows[n].append({**x, "id": r["id"], "rank": 1 + better})
        if "ref" in place and n != "ref":
            beat[n]["win" if place[n] < place["ref"] else "tie" if place[n] == place["ref"] else "loss"] += 1
    print(r["id"].ljust(13), " > ".join("=".join(sorted(k[x] for x in t)) for t in g["ranking"]))
for sel, f in (("ALL", ""), ("shaar", "shaar"), ("emunas-en", "emunas-en"), ("emunas-yi", "emunas-yi"), ("archive-he", "archive-he")):
    print("\n" + sel)
    for n, x in sorted(rows.items(), key=lambda t: st.mean(y["rank"] for y in t[1])):
        x = [y for y in x if y["id"].startswith(f)]
        if x:
            m = lambda c: f"{st.mean(y[c] for y in x):4.1f}"  # noqa: E731
            u = collections.Counter(y["usable"] for y in x)
            print(f"{n:9} n{len(x):3} rank{m('rank')} serious{m('serious')} minor{m('minor')} missed{m('missed')} learn{m('learn')}  yes/notice/no {u['yes']}/{u['notice']}/{u['no']}",
                  dict(beat[n]) if sel == "ALL" else "")
