"""Check what is saved in the private repository, as its own workflow does (../docs/runbook.md, "Checks").

    python3 annotations/scripts/check_repo.py [--repo <private repository>]

job.py checks a result against its transcript before it saves it. This checks, without transcripts, what can go wrong
afterwards or by another road: a file that does not read, has the wrong form or lies in the wrong place, a result with one
half missing, a status line that names no result, and a saved result that was changed or deleted. The last needs the
whole history of commits; the contents of old files are not needed.

What it prints quotes the results, so it is run only where the private repository is.
"""
import argparse
import glob
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import check as C         # noqa: E402
import results as R       # noqa: E402
import transcript as T    # noqa: E402

STATUS = {"done": ("name",), "skipped": ("reason",), "failed": ("reason",)}
RATING = {"qid": C.S, "result": C.S, "ratings": C.CORE["ratings"][1][1], "from": ("notes",), "instructions": C.S, "model": C.S, "date": C.S}
SHOWN = 100          # errors printed; the count is always whole


def files(repo, pattern):
    """The files that match, as paths inside the repository."""
    return sorted(os.path.relpath(p, repo).replace(os.sep, "/") for p in glob.glob(os.path.join(repo, pattern), recursive=True)
                  if os.path.isfile(p))


def read(repo, path, err):
    """The JSON of a file, or None and an error."""
    try:
        return T.read_json(os.path.join(repo, path))
    except ValueError as e:
        err.append(f"{path}: does not read as JSON: {e}")


def lines(repo, path, err):
    """(line number, row) for each line of a .jsonl file that reads as an object."""
    for i, line in enumerate(T.read(os.path.join(repo, path)).splitlines(), 1):
        try:
            row = json.loads(line)
        except ValueError as e:
            err.append(f"{path}:{i}: does not read as JSON: {e}")
            continue
        if isinstance(row, dict):
            yield i, row
        else:
            err.append(f"{path}:{i}: must be an object")


def saved(repo, err):
    """Check every file in results/. -> {(qid, result name)} of those that have both halves."""
    halves = {}
    for path in files(repo, "results/**/*"):
        folder, name = os.path.split(path)
        m, parts = R.NAME.fullmatch(name), folder.split("/")
        qid = f"{parts[1]}:{parts[3]}" if len(parts) == 4 else None
        if not m or not qid or R.folder("", qid) != folder:
            err.append(f"{path}: not a result's name, or not in its folder")
            continue
        stem = name.rsplit(".", 2)[0]
        halves.setdefault((qid, stem), {})[m["part"]] = None
        doc = read(repo, path, err)
        if doc is None:
            continue
        made = doc.pop("made", None) if isinstance(doc, dict) else None
        if not isinstance(made, dict):
            err.append(f"{path}: made is missing")
            continue
        halves[qid, stem][m["part"]] = made, doc
        for field, want in (("qid", qid), ("transcript_content_id", m["content"]), ("instructions", m["instructions"]), ("model", m["model"])):
            if made.get(field) != want:
                err.append(f"{path}: made.{field} is {made.get(field)!r}; its place says {want!r}")
    whole = set()
    for (qid, stem), have in halves.items():
        where = f"{R.folder('', qid)}/{stem}"
        if set(have) != {"core", "items"}:
            err.append(f"{where}: only its {', '.join(have)} file is there")
            continue
        whole.add((qid, stem))
        if None in have.values():
            continue
        (made, core), (made_items, items) = have["core"], have["items"]
        if made != made_items:
            err.append(f"{where}: made differs between its two files")
        err += [f"{where}: {x}" for x in C.shape(core, items) or [*C.unrated(core, stem.split(".", 1)[1]), *C.twins(core, "core"), *C.twins(items, "items")]]
    return whole


def statuses(repo, whole, err):
    for path in files(repo, "status/*.jsonl"):
        for i, r in lines(repo, path, err):
            missing = [k for k in ("job", "qid", "status", "at", *STATUS.get(r.get("status"), ())) if not r.get(k)]
            if missing or r["status"] not in STATUS:
                err.append(f"{path}:{i}: " + (f"{', '.join(missing)} missing" if missing else f"status {r['status']!r}"))
            elif r["status"] == "done" and (r["qid"], r["name"]) not in whole:
                err.append(f"{path}:{i}: {r['qid']} is done, but {r['name']} is not in results/")


def others(repo, whole, err):
    """What people and other scripts write: it reads, is in both languages, and names results that exist."""
    for path in files(repo, "overrides/**/*.jsonl"):
        for i, r in lines(repo, path, err):
            if path == "overrides/approved.jsonl" and (r.get("qid"), r.get("result")) not in whole:
                err.append(f"{path}:{i}: no result {r.get('result')} of {r.get('qid')}")
    for path in files(repo, "ratings/*.jsonl"):
        for i, r in lines(repo, path, err):
            wrong = []
            C.fits(r, RATING, "row", wrong)
            err += [f"{path}:{i}: {x}" for x in wrong]
            if not wrong and (r["qid"], r["result"]) not in whole:
                err.append(f"{path}:{i}: no result {r['result']} of {r['qid']}")
    for path in files(repo, "problems/*.jsonl"):
        err += [f"{path}:{i}: qid, kind or todo missing" for i, r in lines(repo, path, err) if not all(r.get(k) for k in ("qid", "kind", "todo"))]
    for part in ("overrides", "wanted", "config", "notes", "guides"):
        for path in files(repo, f"{part}/**/*.json"):
            doc = read(repo, path, err)
            if part in ("notes", "guides"):
                err += [f"{path}: {x}" for x in C.twins(doc)]


def git(repo, *args):
    return subprocess.run(["git", "-C", repo, "-c", "core.quotePath=false", *args], capture_output=True, text=True, check=True).stdout


def changed(repo):
    """Errors for results that are no longer as they were first committed. One that is put back is right again."""
    if git(repo, "rev-parse", "--is-shallow-repository").strip() == "true":
        return ["the clone is shallow, so changes to saved results cannot be seen: git fetch --unshallow"]
    first = {}
    log = git(repo, "log", "--reverse", "--topo-order", "--format=", "--raw", "--no-abbrev", "--no-renames", "--diff-filter=A", "HEAD", "--", "results")
    for line in log.splitlines():
        facts, path = line.split("\t", 1)
        first.setdefault(path, facts.split()[3])
    now = {}
    for line in git(repo, "ls-tree", "-r", "HEAD", "--", "results").splitlines():
        facts, path = line.split("\t", 1)
        now[path] = facts.split()[2]
    return [f"{path}: " + ("changed after it was saved" if path in now else "deleted") + "; a new result is a new file"
            for path, blob in first.items() if now.get(path) != blob and not path.endswith("/.gitkeep")]


def check(repo):
    err = []
    whole = saved(repo, err)
    statuses(repo, whole, err)
    others(repo, whole, err)
    return err + changed(repo), len(whole)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--repo", help="the private repository (default: beside this one, or $ANNOTATIONS_REPO)")
    err, n = check(R.home(ap.parse_args(argv).repo))
    for x in err[:SHOWN]:
        print("ERROR", x)
    if len(err) > SHOWN:
        print(f"… and {len(err) - SHOWN} more")
    print(f"{n} results, {len(err)} errors")
    return 1 if err else 0


if __name__ == "__main__":
    sys.exit(main())
