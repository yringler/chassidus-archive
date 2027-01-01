"""Pick a broad part of the unread recordings, for a run that should touch many teachers and many seforim (../docs/runbook.md).

    python3 annotations/scripts/pick.py --hours 700 --shares 4 [--langs he,en] [--leave b00732,b00734] [--write]

It takes recordings one at a time. Each time it takes the one whose teacher, sefer, kind and series have had the fewest
hours: those picked so far, and a part of the hours that were read before (DONE). Inside a series it goes in order, so what
is read of a series is its beginning. So the list is broad from its start, and a run that stops early stays broad.

The picks are dealt to the shares one by one. Each share has batches of its own in wanted/picked/: share 1 of 4 reads
p00001, p00005 and so on, with `job.py prepare --batch p00001`. They stay in the normal batches too, where `prepare` leaves
out what is done. --list FILE gives out a JSON list of recordings (qids) instead, in its order, also from the later list: for
ones the owner asked for by name. Yiddish, the later list and what a picked batch already has are never picked otherwise. Without --write it counts.
"""
import argparse
import collections
import glob
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import results            # noqa: E402
import sources            # noqa: E402
import transcript as T    # noqa: E402
import wanted as W        # noqa: E402

# hours that weigh the same: 3 hours of one teacher count against a recording as much as 15 of one sefer or 120 of one kind
EVEN = {"teacher": 3, "sefer": 15, "kind": 120, "series": 3}
DONE = 0.1                # an hour read before counts as a tenth of an hour picked now
BARE, PLAIN = 3, "no sefer, class"      # recordings on no sefer that are farbrengens, stories and so on are counted by kind already: as a sefer they weigh a third
KINDS = ("farbrengen", "story", "sicha", "maamar", "ideas", "drasha", "chazara", "daily")


def marks(t):
    """What a recording counts under."""
    genre = {g.split(":")[1] for g in t["genre"]}
    kind = next((k for k in KINDS if k in genre), "class")
    works = {w.split("/")[0] for w in t["work"]}
    sefer = min(works) if works else f"no sefer, {kind}"
    teacher = t["speaker_id"] or (t["src"] if t["src"] in ("gu", "ba", "mg") else f"unnamed {t['series_id']}")
    return {"teacher": teacher, "sefer": sefer, "kind": kind, "series": (teacher, t["series_id"] or sefer)}


def cost(m, hours, have):
    return sum((have[d][v] + hours / 2) / EVEN[d] / (BARE if d == "sefer" and v.startswith("no sefer") and v != PLAIN else 1) for d, v in m.items())


def pick(rows, by, read, hours):
    """`rows` (unread) -> those to read, in order. `read`: rows read before."""
    have = {d: collections.Counter() for d in EVEN}

    def add(r, part=1.0):
        for d, v in marks(by[r["qid"]]).items():
            have[d][v] += part * r["dur"] / 3600

    for r in read:
        add(r, DONE)
    lines = collections.defaultdict(list)           # series -> its recordings in order: only the next one can be picked
    for r in rows:
        lines[marks(by[r["qid"]])["series"]].append(r)
    for l in lines.values():
        l.sort(key=lambda r: (by[r["qid"]].get("part_no") or 0, int(r["qid"].split(":")[1])), reverse=True)
    out, sofar = [], 0.0
    while lines and sofar < hours:
        s, l = min(lines.items(), key=lambda x: (cost(marks(by[x[1][-1]["qid"]]), x[1][-1]["dur"] / 3600, have), x[1][-1]["qid"]))
        r = l.pop()
        if not l:
            del lines[s]
        add(r)
        out.append(r)
        sofar += r["dur"] / 3600
    return out


def deal(rows, n):
    """Each recording in turn to the share with the fewest hours."""
    shares, hours = [[] for _ in range(n)], [0] * n
    for r in rows:
        i = hours.index(min(hours))
        shares[i].append(r)
        hours[i] += r["dur"]
    return shares


def cut(rows):
    """One share -> its batches of about BATCH_HOURS, each packed into jobs; inside a batch short ones of one kind go together."""
    groups, hours = [[]], 0.0
    for r in rows:
        if hours >= W.BATCH_HOURS:
            groups.append([])
            hours = 0.0
        groups[-1].append(r)
        hours += r["dur"] / 3600
    out = []
    for g in groups:
        g = sorted(g, key=lambda r: (r["dur"] < W.SHORT, r["variant"]))     # sorted() keeps the order of the picks otherwise
        out.append([job for b in W.batches(g, 1).values() for job in b])
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--repo")
    ap.add_argument("--hours", type=float, default=0)
    ap.add_argument("--list")
    ap.add_argument("--shares", type=int, default=4)
    ap.add_argument("--langs", default="he,en")
    ap.add_argument("--leave", default="", help="batches another session is working on")
    ap.add_argument("--write", action="store_true")
    a = ap.parse_args(argv)
    repo = results.home(a.repo)
    by, langs, leave = sources.by_qid(), set(a.langs.split(",")), set(a.leave.split(","))
    status = {k.rsplit("|", 1)[0]: v["status"] for k, v in results.statuses(repo).items()}
    listed, no = W.listed(repo, "batches"), {**W.listed(repo, "later"), **W.listed(repo, "picked")}
    read = [r for k, (_, r) in listed.items() if status.get(k) == "done" and r["qid"] in by]
    had = {r["qid"] for r in read}
    rows = [r for k, (b, r) in listed.items() if k not in no and k not in status and b not in leave and r["lang"] in langs
            and r["qid"] in by and by[r["qid"]].get("copy_of") not in had]
    if a.list:
        picked = W.listed(repo, "picked")
        at = {r["qid"]: r for k, (_, r) in {**listed, **W.listed(repo, "later")}.items() if k not in status and k not in picked and r["qid"] in by}
        chosen = [at[q] for q in dict.fromkeys(T.read_json(a.list)) if q in at]
    else:
        chosen = pick(rows, by, read, a.hours)
    print(f"{len(rows)} unread, {sum(r['dur'] for r in rows) / 3600:.0f} h. Picked {len(chosen)}, {sum(r['dur'] for r in chosen) / 3600:.0f} h")
    shares = [cut(s) for s in deal(chosen, a.shares)]
    names = [int(os.path.basename(p)[1:-5]) for p in glob.glob(os.path.join(repo, "wanted", "picked", "*.json"))]
    start = (max(names, default=0) + a.shares - 1) // a.shares * a.shares + 1        # a new run starts at share 1 again
    new = {f"p{start + i + k * a.shares:05d}": b for i, s in enumerate(shares) for k, b in enumerate(s)}
    for i, s in enumerate(shares):
        part = [r for b in s for job in b for r in job]
        m = [marks(by[r["qid"]]) for r in part]
        print(f"share {i + 1}: {len(part)} recordings, {sum(r['dur'] for r in part) / 3600:.0f} h, {len({x['teacher'] for x in m})} teachers, "
              f"{len({x['sefer'] for x in m if not x['sefer'].startswith('no sefer')})} seforim; batches {', '.join(f'p{start + i + k * a.shares:05d}' for k in range(len(s)))}")
    for d in ("kind", "sefer", "teacher"):
        h = collections.Counter()
        for r in chosen:
            h[marks(by[r["qid"]])[d]] += r["dur"] / 3600
        print(f"{d}: {len(h)}; most hours: " + ", ".join(f"{k} {v:.0f}" for k, v in h.most_common(12)))
    if a.write:
        W.write(repo, "picked", dict(sorted(new.items())))
    return 0


if __name__ == "__main__":
    sys.exit(main())
