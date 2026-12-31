"""Record what the transcripts say about the copies the audio check could only flag.

    python -I -X utf8 drive-sync/scripts/settle.py RESULT.jsonl      # from transcripts/scripts/vast/same_talk.py
    python -I -X utf8 drive-sync/scripts/settle.py RESULT.jsonl --add    # a few new pairs: the rows already there stay

Writes <project>/data/settled_pairs.jsonl for each copied source, one row per flagged file, which source_fields.py reads:

  copy       the whole file is in the other recording (same_talk `same` or `inside`, which allow under a minute of sound of its
             own), and the audio check measured no MAIN_S more in it either: a confirmed duplicate. source_fields.py gives it no row, as for a file the audio check held, and its R2
             object can be deleted once the sites are deployed (owner, 2026-12-26: a confirmed duplicate is deleted)
  longer     all of the other recording is in it, and at least MAIN_S more: it is the main recording (owner, 2026-12-22)
  different  no talk in common: the flag is lifted
  open       an overlap, an unclear result or no transcript: nothing changes, the audio check's flag stays

A copy of a copy names the recording that stays. Two files that are copies of each other: the one of the lower key stays.
A file is never a copy of a recording that is itself gone.
"""
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import shards  # noqa: E402
import tables  # noqa: E402

MONO = HERE.parents[1]
MAIN_S = 60                     # as in source_fields.py
ARCHIVE = {"cn": "chasidut", "yt": "ytchassidus", "gu": "gurari", "ba": "baras", "zi": "zichronos", "yk": "yoelchazara", "mg": "mgourarie"}
OTZER = 1_000_000               # rids from here up are otzer's


def outcome(r):
    v = r["verdict"]
    if v in ("same", "inside"):
        return "copy" if (r.get("extra_s") or 0) < MAIN_S else "open"       # the two checks disagree: nothing is deleted on that
    if v == "longer":
        return "longer"
    return "different" if v == "different" else "open"


def named(qid, files):
    """A qid as `same_as` writes it (hm:1, chasidut:2, mayonei/drive:ID)."""
    src, i = qid.split(":", 1)
    if src == "dr":
        return files[qid][1]
    if src == "rid":
        return f"{'otzer' if int(i) >= OTZER else 'hm'}:{i}"
    return f"{ARCHIVE[src]}:{i}"


def resolve(rows):
    """{a: (outcome, b)} with chains followed to a recording that stays. rows: {a: (outcome, b)}."""
    out = dict(rows)
    for a in sorted(rows):
        if rows[a][0] != "copy":
            continue
        seen, b = [a], rows[a][1]
        while b in rows and rows[b][0] == "copy" and b not in seen:
            seen.append(b)
            b = rows[b][1]
        if b in seen:           # a ring: its lowest key stays
            ring = seen[seen.index(b):]
            stay = min(ring, key=lambda q: int(q.split(":")[1]))
            if a == stay:
                out[a] = ("open", rows[a][1])
                continue
            b = stay
        out[a] = ("copy", b)
    return out


def copied_files():
    """qid -> (project, same_as form) of every file and video of a copied source."""
    out = {}
    for sj in sorted(MONO.glob("*/sync.json")):
        if json.loads(sj.read_text(encoding="utf-8")).get("audio_mode") != "copy":
            continue
        p = sj.parent
        for r in shards.read_shards(str(p / "data/audio/files")) if (p / "data/audio/files/manifest.json").exists() else []:
            out[f"dr:{r['key']}"] = (p.name, f"{p.name}/drive:{r['drive_id']}")
        for r in shards.read_shards(str(p / "data/youtube/audio_pass")) if (p / "data/youtube/audio_pass/manifest.json").exists() else []:
            out[f"dr:{tables.hash_key('yt:' + r['video_id'])}"] = (p.name, f"{p.name}/yt:{r['video_id']}")
    return out


def merged(old, new):
    """The rows already there with the new ones: a new row replaces that file's old one, and a copy of a file that is itself
    a copy names the recording that stays."""
    gone = {r["file"]: r["same_as"] for r in old if r["outcome"] == "copy"}
    here = {r["key"] for r in new}
    return [r for r in old if r["key"] not in here] + [
        {**r, "same_as": gone.get(r["same_as"], r["same_as"])} if gone.get(r["same_as"]) != r["file"] else r for r in new]


def main():
    add = "--add" in sys.argv
    res = {r["a"]: r for r in map(json.loads, Path(sys.argv[1]).read_text(encoding="utf-8").splitlines())}
    files = copied_files()
    ends = resolve({a: (outcome(r), r["b"]) for a, r in res.items()})
    out = defaultdict(list)
    for a, r in res.items():
        what, b = ends[a]
        proj, me = files[a]
        out[proj].append({"key": int(a.split(":")[1]), "file": me, "outcome": what, "same_as": named(b, files), "verdict": r["verdict"],
                          "compared_with": named(r["b"], files), "found_here": r.get("found_a"), "found_there": r.get("found_b"),
                          "only_here_s": r.get("own_a_s"), "only_there_s": r.get("own_b_s"), "transcript_lang": r.get("lang"), "method": "transcript_match"})
    was = {}
    for proj in {p for p, _ in files.values()} if add else ():
        p = MONO / proj / "data/settled_pairs.jsonl"
        was[proj] = [json.loads(x) for x in p.read_text(encoding="utf-8").splitlines()] if p.exists() else []
    everywhere = [r for rows in was.values() for r in rows]
    for proj, rows in out.items():
        if add:
            keys = {r["key"] for r in was[proj]} | {r["key"] for r in rows}
            rows = [r for r in merged(everywhere, rows) if r["key"] in keys]
        rows.sort(key=lambda x: x["key"])
        p = MONO / proj / "data/settled_pairs.jsonl"
        p.write_text("".join(json.dumps(x, ensure_ascii=False) + "\n" for x in rows), encoding="utf-8", newline="\n")
        print(proj, dict(Counter(x["outcome"] for x in rows)), p.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
