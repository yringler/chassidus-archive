"""Make the list of results we want, in fixed batches (../docs/format.md section 7).

    python3 annotations/scripts/wanted.py --instructions v1 --langs he,en [--write]

Reads the list of transcripts (transcripts/data/files/) and the catalogs. A recording is wanted once for each major
version of the instructions and each transcript text. Rows already in a batch keep it, so batches that sessions are
working on never change; new rows make new batches. Without --write it only counts.

The unread recordings of a teacher's extra series (../config/later.json) go to wanted/later/ instead, in batches named
l00001 and on. Those already in a batch stay in its file, and job.py prepare leaves them out of it.
"""
import argparse
import collections
import glob
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import results            # noqa: E402
import transcript as T    # noqa: E402  (also puts transcripts/scripts on the path)
import sources            # noqa: E402

BATCH_HOURS = 25
SHORT, PACK_HOURS = 20 * 60, 1.0
LATER = os.path.join(HERE, "..", "config", "later.json")


def variant(t):
    """Which instructions: by what the catalog says the recording is, and its length."""
    g = set(t["genre"])
    if (t["dur"] or 0) < 5 * 60 or ("genre:daily" in g and (t["dur"] or 0) < SHORT):
        return "daily"
    if g & {"genre:farbrengen", "genre:story"} or t["src"] == "zi":
        return "farbrengen"
    return "text"


def copies():
    """qid -> the recording it is a copy of (tier A clusters)."""
    out = {}
    for c in sources.jsonl("unified/data/clusters/*.jsonl"):
        if c["tier"] == "A":
            out.update({f"rid:{r}": f"rid:{c['canonical_rid']}" for r in c["member_rids"] if r != c["canonical_rid"]})
    return out


def teachers():
    """piece -> how many teachers have a recording on it (not the Rebbe's own voice)."""
    out = collections.defaultdict(set)
    for t in sources.targets():
        if t["speaker_id"] and "genre:rebbe_voice" not in t["genre"]:
            for p in t["piece"]:
                out[p].add(t["speaker_id"])
    return {p: len(s) for p, s in out.items()}


def value(t, lang, crowd):
    """The order of the big run (../docs/plan.md section 8): 1 first."""
    g = set(t["genre"])
    shared = any(crowd.get(p, 0) >= 3 for p in t["piece"])
    if lang == "yi":
        return 4 if shared else 5
    if "genre:story" in g or t["src"] == "zi" or (lang == "en" and "genre:daily" in g):
        return 1
    return 2 if shared or "work:tanya/likkutei_amarim" in t["work"] else 3


def skip(t, copy_of, have):
    if t["qid"] in copy_of and copy_of[t["qid"]] in have:
        return "copy"
    if "genre:rebbe_voice" in t["genre"]:
        return "rebbe"          # his own voice: a separate track
    if "genre:niggun" in t["genre"]:
        return "music"
    return None


def later(t, teachers):
    """Is this a class on a work its teacher taught in several series, outside the ones that are read first?"""
    return any(t["speaker_id"] == r["speaker_id"] and t["series_id"] not in r["keep"]
               and any(w == r["work"] or w.startswith(r["work"] + "/") for w in t["work"])
               and not set(t["genre"]) & {"genre:farbrengen", "genre:story", "genre:daily"} for r in teachers)


def choose(files, langs):
    """The transcript to read for each recording: full, uploaded, by its own language's model; the newest of those.
    A Hebrew-model transcript of a Yiddish class is a companion for code and is never chosen."""
    out, why = {}, collections.Counter()
    for f in files:
        if f["partial"]:
            why["partial"] += 1
        elif not f["uploaded"]:
            why["not uploaded"] += 1
        elif langs.get(f["qid"]) and langs[f["qid"]] != f["lang"]:
            why["another language's model"] += 1
        elif f["qid"] not in out or f["made"] > out[f["qid"]]["made"]:
            out[f["qid"]] = f
    return out, why


def batches(rows, start, letter="b"):
    """Pack rows (sorted) into jobs of about an hour, and jobs into batches of BATCH_HOURS."""
    out, batch, hours, pack = [], [], 0.0, []

    def flush():
        nonlocal pack
        if pack:
            batch.append(pack)
            pack = []

    for r in rows:
        h = r["dur"] / 3600
        if r["dur"] >= SHORT:
            flush()
            batch.append([r])
        else:
            if pack and (pack[0]["variant"] != r["variant"] or sum(x["dur"] for x in pack) / 3600 + h > PACK_HOURS):
                flush()
            pack.append(r)
        hours += h
        if hours >= BATCH_HOURS:
            flush()
            out.append(batch)
            batch, hours = [], 0.0
    flush()
    if batch:
        out.append(batch)
    return {f"{letter}{start + i:05d}": b for i, b in enumerate(out)}


def key(qid, content, version):
    return f"{qid}|{content}|{version}"


def listed(repo, part):
    """The rows of the batches in wanted/<part>/: key -> (batch, row)."""
    return {key(r["qid"], r["content_id"], r["version"]): (os.path.basename(p)[:-5], r)
            for p in sorted(glob.glob(os.path.join(repo, "wanted", part, "*.json"))) for job in T.read_json(p) for r in job}


def write(repo, part, new):
    folder = os.path.join(repo, "wanted", part)
    os.makedirs(folder, exist_ok=True)
    for b, jobs in new.items():
        with open(os.path.join(folder, f"{b}.json"), "w", encoding="utf-8", newline="\n") as fh:
            fh.write("[\n" + ",\n".join(json.dumps(j, ensure_ascii=False) for j in jobs) + "\n]\n")
    print("written:", folder)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--repo")
    ap.add_argument("--instructions", required=True, help="major version, e.g. v1")
    ap.add_argument("--langs", required=True, help="languages that passed the test, e.g. he,en")
    ap.add_argument("--write", action="store_true")
    a = ap.parse_args(argv)
    repo, ok = results.home(a.repo), set(a.langs.split(","))
    files = list(sources.jsonl("transcripts/data/files/*/*.jsonl"))
    chosen, why = choose(files, T.spoken_langs())
    by, copy_of, crowd = sources.by_qid(), copies(), teachers()
    old, aside, teachers_later = listed(repo, "batches"), listed(repo, "later"), T.read_json(LATER)["teachers"]
    # done, skipped or failed: whichever model read it, the recording is not waiting any more
    ended = {k.rsplit("|", 1)[0] for k in results.statuses(repo)}
    rows = []
    put_off = [r for k, (_, r) in old.items() if k not in aside and k not in ended and r["qid"] in by and later(by[r["qid"]], teachers_later)]
    for qid, f in chosen.items():
        t = by.get(qid)
        reason = "not in the catalogs" if not t else skip(t, copy_of, chosen) or (None if f["lang"] in ok else "language not passed")
        if not reason and key(qid, f["content_id"], a.instructions) in old:
            reason = "already in a batch"
        if not reason and key(qid, f["content_id"], a.instructions) in aside:
            reason = "on the later list"
        if reason:
            why[reason] += 1
            continue
        (put_off if later(t, teachers_later) else rows).append({"qid": qid, "content_id": f["content_id"], "r2_key": f["r2_key"], "sha256": f["sha256"],
                                                                "lang": f["lang"], "dur": round(f["audio_s"]), "variant": variant(t),
                                                                "version": a.instructions, "value": value(t, f["lang"], crowd)})
    # same maamar or chapter together, so a subject is finished before the next one starts
    unit = lambda r: (by[r["qid"]]["piece"] or by[r["qid"]]["section"] or by[r["qid"]]["work"] or [""])[0]  # noqa: E731
    print(f"{len(files)} transcript files. Left out: {dict(why)}")
    for part, letter, some, have in (("batches", "b", rows, old), ("later", "l", put_off, aside)):
        some.sort(key=lambda r: (r["value"], unit(r), r["variant"], int(r["qid"].split(":")[1])))
        new = batches(some, max((int(b[1:]) for b, _ in have.values()), default=0) + 1, letter)
        print(f"{part}: {len(some)} new recordings, {sum(r['dur'] for r in some) / 3600:.0f} h, in {len(new)} new batches; by value: "
              f"{dict(sorted(collections.Counter(r['value'] for r in some).items()))}")
        if a.write and new:
            write(repo, part, new)
    return 0


if __name__ == "__main__":
    sys.exit(main())
