"""Where results live in the private repository, which one is current, and how a long recording's parts are joined
(../docs/format.md section 7).

    results/<src>/<last two digits>/<id>/<content id>.<instructions>.<model>.core.json   and .items.json
                                         ....w01.core.json                               one part of a long recording
    status/<session>.jsonl               one line for every job finished, skipped or failed; a session writes only its own
    overrides/approved.jsonl             {"qid", "result": "<content id>.<instructions>.<model>"}: approved by a person

Nothing is overwritten: save() refuses a name that is taken by other text.
"""
import glob
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import transcript as T  # noqa: E402

NAME = re.compile(r"(?P<content>[0-9a-f]{16})\.(?P<instructions>v\d+\.\d+-[a-z]+)\.(?P<model>[a-z0-9-]+?)"
                  r"(?:\.w(?P<window>\d\d))?\.(?P<part>core|items)\.json")
MODEL_ORDER = {k: ["opus", "sonnet"] for k in ("he", "yi", "en")}      # the 45-recording test's preference


def home(argument=None):
    return os.path.abspath(argument or os.environ.get("ANNOTATIONS_REPO") or
                           os.path.join(os.path.dirname(__file__), "..", "..", "..", "chassidus-annotations"))


def folder(repo, qid):
    src, i = qid.split(":")
    return os.path.join(repo, "results", src, i[-2:].zfill(2), i)


def stem(content, instructions, model, window=None):
    return f"{content}.{instructions}.{model}" + (f".w{window:02d}" if window is not None else "")


def dump(obj):
    """One row of a list on each line, so a change shows up as a few lines in git."""
    out = []
    for k, v in obj.items():
        if isinstance(v, list) and v and isinstance(v[0], dict):
            text = "[\n" + ",\n".join(json.dumps(x, ensure_ascii=False) for x in v) + "\n]"
        else:
            text = json.dumps(v, ensure_ascii=False)
        out.append(f"{json.dumps(k)}: {text}")
    return "{\n" + ",\n".join(out) + "\n}\n"


def save(repo, qid, name, core, items):
    d = folder(repo, qid)
    os.makedirs(d, exist_ok=True)
    texts = [(os.path.join(d, f"{name}.{part}.json"), dump(obj)) for part, obj in (("core", core), ("items", items))]
    for p, text in texts:
        if os.path.exists(p) and T.read(p) != text:
            raise FileExistsError(p)
    for p, text in texts:
        with open(p, "w", encoding="utf-8", newline="\n") as f:
            f.write(text)


def load(repo, qid, name):
    out = []
    for part in ("core", "items"):
        out.append(T.read_json(os.path.join(folder(repo, qid), f"{name}.{part}.json")))
    return tuple(out)


def names(repo, qid, parts=False):
    """The result names of a recording; with parts, those of a long recording's windows instead."""
    have = {}
    for p in glob.glob(os.path.join(folder(repo, qid), "*.json")):
        m = NAME.fullmatch(os.path.basename(p))
        if m and bool(m["window"]) == parts:
            have.setdefault(os.path.basename(p).rsplit(".", 2)[0], set()).add(m["part"])
    return sorted(n for n, ps in have.items() if ps == {"core", "items"})


def approved(repo):
    p = os.path.join(repo, "overrides", "approved.jsonl")
    return {r["qid"]: r["result"] for r in map(json.loads, T.read(p).splitlines())} if os.path.exists(p) else {}


def major(instructions):
    return int(re.match(r"v(\d+)\.", instructions)[1])


def current(repo, qid, approvals=None):
    """The result to use: approved by a person; newest major instructions; better grade; the preferred model; newest."""
    have = names(repo, qid)
    if not have:
        return None
    pick = (approvals if approvals is not None else approved(repo)).get(qid)
    if pick in have:
        return pick
    made = {n: load(repo, qid, n)[0]["made"] for n in have}

    def rank(n):
        m = made[n]
        order = MODEL_ORDER.get(m["language"], [])
        return (-major(m["instructions"]), m["grade"], order.index(m["model"]) if m["model"] in order else len(order),
                [-ord(c) for c in m["date"]], n)
    return min(have, key=rank)


def ratings(parts):
    """The ratings of a long recording: the mean of its parts', each counted by its length. Null when no part has any."""
    rated = [(owned - lo, c["ratings"]) for lo, owned, c, _ in parts if c.get("ratings")]
    total = sum(n for n, _ in rated)
    return {k: int(sum(n * x[k] for n, x in rated) / total + 0.5) for k in rated[0][1]} if rated else None


def join(parts):
    """[(from, owned_to, core, items)] in order -> (core with card null, items). An item belongs to the window it starts in."""
    core = {"recording": dict(parts[0][2]["recording"]), "card": None, "covers": [], "outline": [],
            "quality": {"score": min([p[2]["quality"]["score"] for p in parts if not p[2]["quality"]["insufficient"]] or [1]), "garbled": [],
                        "insufficient": all(p[2]["quality"]["insufficient"] for p in parts)}}
    if any("ratings" in p[2] for p in parts):               # from v1.2
        core["ratings"] = ratings(parts)
    items = {"moments": [], "citations": [], "mentions": [], "terms_heard": [], "flags": []}
    for k in ("teacher", "occasion"):       # said once, in whichever part
        for p in parts:
            if p[2]["recording"][f"{k}_heard"]:
                core["recording"].update({f"{k}_{x}": p[2]["recording"][f"{k}_{x}"] for x in ("heard", "quote")})
                break
    core["recording"]["ends_midway"] = parts[-1][2]["recording"]["ends_midway"]
    core["recording"]["sessions"] = []
    for n, (lo, owned, c, i) in enumerate(parts):
        def mine(rows):
            return [r for r in rows if (n == 0 or r["s"] >= lo) and (n == len(parts) - 1 or r["s"] < owned)]
        core["recording"]["sessions"] += [r["s"] for r in mine([{"s": s} for s in c["recording"]["sessions"]])]
        core["covers"] += mine(c["covers"])
        core["outline"] += [dict(o) for o in mine(c["outline"])]
        core["quality"]["garbled"] += mine(c["quality"]["garbled"])
        for k in ("moments", "citations", "mentions", "flags"):
            items[k] += mine(i[k])
        items["terms_heard"] += [t for t in i["terms_heard"] if t not in items["terms_heard"]]
    for a, b in zip(core["outline"], core["outline"][1:]):
        a["e"] = min(a["e"], b["s"])
    items["terms_heard"] = items["terms_heard"][:10]
    return core, items


def record(repo, session, row):
    os.makedirs(os.path.join(repo, "status"), exist_ok=True)
    with open(os.path.join(repo, "status", f"{session}.jsonl"), "a", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps(row, ensure_ascii=False) + "\n")


def statuses(repo):
    """job key -> its last status row, over every session's file."""
    out = {}
    for p in sorted(glob.glob(os.path.join(repo, "status", "*.jsonl"))):
        for line in T.read(p).splitlines():
            r = json.loads(line)
            if r["job"] not in out or r["at"] >= out[r["job"]]["at"]:
                out[r["job"]] = r
    return out
