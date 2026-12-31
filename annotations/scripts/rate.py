"""Rate finished recordings that have no ratings, from their saved notes and not their transcripts (../docs/runbook.md).

    rate.py prepare --count 1000 --work DIR        # writes DIR/tasks.json: one line for each agent to start
    rate.py finish  --work DIR --session r1        # checks what they wrote; saves it to ratings/ in the private repository

One line a recording in ratings/<session>-<number>.jsonl. `from` is "notes": rougher than the ratings inside a result of
v1.2 or later, which its reader gave from the transcript, and which come first when a recording has both.
"""
import argparse
import collections
import glob
import hashlib
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import job as J           # noqa: E402
import results as R       # noqa: E402
import transcript as T    # noqa: E402

FIELDS = ("background", "complexity", "kabbalah", "explained")
LINE = re.compile(r"(\d+) b([123]) c([123]) k([123]) e([123])")
MOMENTS = 10                # shown of a recording that has no outline
PAGE = 60000                # characters a page, so that one Read holds it


def rated(repo):
    """{(qid, result name): row} of every line in ratings/."""
    out = {}
    for p in sorted(glob.glob(os.path.join(repo, "ratings", "*.jsonl"))):
        for r in map(json.loads, T.read(p).splitlines()):
            out[r["qid"], r["result"]] = r
    return out


def of(qid, name, rows):
    """The ratings made from the notes of a result, or None."""
    return rows.get((qid, name), {}).get("ratings")


def first(text):
    """The first sentence. Trials with whole gists gave the same ratings for almost twice the reading (../docs/plan.md)."""
    return re.split(r"(?<=[.?!]) ", text, maxsplit=1)[0]


def block(n, core, items):
    """What a rater sees of one recording. English only: the Hebrew says the same."""
    c, rows = core["card"], core["outline"]
    ends = [x["e"] for x in rows + items["moments"] + core["covers"]] + [x["s"] for x in items["citations"] + items["mentions"]]
    out = [f"=== {n} | {max(ends or [0]) / 60:.0f} min | {core['recording']['kind']}", c["title_en"], c["line_en"]]
    out += [c["summary_en"]] if c["summary_en"] else []
    out.append(f"knows: {c['assumes_en'] or 'nothing named'}. Hebrew translated: {c['translates'] or 'no Hebrew text'}")
    kinds = collections.Counter(m["kind"] for m in items["moments"])
    out.append("moments: " + (", ".join(f"{v} {k}" for k, v in kinds.most_common()) or "none"))
    for o in rows:
        out.append(f"- {(o['e'] - o['s']) / 60:.0f} min d{o['depth']} {o['kind']}: {o['title_en']}. {first(o['gist_en'])}")
    if not rows:
        out += [f"- {m['kind']}: {m['title_en']}. {first(m['gist_en'])}" for m in items["moments"][:MOMENTS]]
    return "\n".join(" ".join(x.split()) for x in out) + "\n"


def unrated(repo):
    """(qid, name, core, items) of every current result with a card and no ratings, in an order that mixes sources and teachers."""
    have, approvals = rated(repo), R.approved(repo)
    qids = {":".join((p.split(os.sep)[-3], p.split(os.sep)[-1])) for p in glob.glob(os.path.join(repo, "results", "*", "*", "*"))}
    for qid in sorted(qids, key=lambda q: hashlib.sha256(q.encode()).hexdigest()):
        name = R.current(repo, qid, approvals)
        if name and (qid, name) not in have:
            core, items = R.load(repo, qid, name)
            if core["card"] and not core.get("ratings"):
                yield qid, name, core, items


def pages(blocks):
    out = [""]
    for b in blocks:
        if out[-1] and len(out[-1]) + len(b) > PAGE:
            out.append("")
        out[-1] += b + "\n"
    return out


def prepare(a):
    repo, work = R.home(a.repo), os.path.abspath(a.work)
    if os.path.exists(os.path.join(work, "tasks.json")):
        sys.exit(f"{work} holds a run already: finish it, or name another folder")
    rows = []
    for row in unrated(repo):
        if len(rows) == a.count:
            break
        if not a.only or row[0] in a.only:
            rows.append(row)
    common = T.read(os.path.join(J.INSTRUCTIONS, "common.md"))
    levels = common[common.index("### Ratings"):common.index("## items.json")]
    J.write(os.path.join(work, "rate.md"), T.read(os.path.join(J.INSTRUCTIONS, "rate_notes.md")) + "\n" + levels)
    tasks = []
    for i in range(0, len(rows), a.size):
        d, part = os.path.join(work, f"g{i // a.size:03d}"), rows[i:i + a.size]
        names = []
        for n, text in enumerate(pages([block(k, core, items) for k, (_, _, core, items) in enumerate(part, 1)]), 1):
            names.append(f"p{n:02d}.txt")
            J.write(os.path.join(d, names[-1]), text)
        J.write(os.path.join(d, "rows.json"), json.dumps([[q, name] for q, name, _, _ in part]))
        tasks.append({"folder": d, "start": f"Read {work}/rate.md in full, then {', '.join(f'{d}/{x}' for x in names)}. Write {d}/out.txt as rate.md "
                      f"says: {len(part)} lines, numbered 1 to {len(part)}. Use only Read and Write, and open no other file. Reply only: done."})
    J.write(os.path.join(work, "tasks.json"), json.dumps(tasks, indent=1))
    print(f"{len(rows)} recordings, {len(tasks)} agents to start: {work}/tasks.json")


def answers(text, n):
    """[ratings] in order, or None when a line is missing, doubled or not of the form."""
    found = [LINE.fullmatch(x.strip()) for x in text.splitlines() if x.strip()]
    if not all(found) or [int(m[1]) for m in found] != list(range(1, n + 1)):
        return None
    return [dict(zip(FIELDS, map(int, m.groups()[1:]))) for m in found]


def finish(a):
    repo, count = R.home(a.repo), collections.Counter()
    have = rated(repo)
    for t in T.read_json(os.path.join(a.work, "tasks.json")):
        d = t["folder"]
        rows, p = T.read_json(os.path.join(d, "rows.json")), os.path.join(d, "out.txt")
        got = answers(T.read(p), len(rows)) if os.path.exists(p) else None
        if not got:
            count["groups to start again"] += 1
            print("again:", t["start"])
            continue
        new = [{"qid": q, "result": name, "ratings": x, "from": "notes", "instructions": J.version(), "model": a.model, "date": J.now()}
               for (q, name), x in zip(rows, got) if (q, name) not in have]
        if new:
            n = len(glob.glob(os.path.join(repo, "ratings", f"{a.session}-*.jsonl"))) + 1
            J.write(os.path.join(repo, "ratings", f"{a.session}-{n:03d}.jsonl"), "".join(json.dumps(r) + "\n" for r in new))
        count["rated"] += len(new)
    print(dict(count))


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("command", choices=("prepare", "finish"))
    ap.add_argument("--repo", help="the private repository (default: beside this one, or $ANNOTATIONS_REPO)")
    ap.add_argument("--work", required=True)
    ap.add_argument("--count", type=int, default=1000)
    ap.add_argument("--size", type=int, default=50, help="recordings for one agent")
    ap.add_argument("--only", nargs="*", help="these recordings and no others (tests)")
    ap.add_argument("--model", default="opus")
    ap.add_argument("--session", default="local")
    a = ap.parse_args(argv)
    {"prepare": prepare, "finish": finish}[a.command](a)
    return 0


if __name__ == "__main__":
    sys.exit(main())
