"""Take another version of the npm package: build the texts from it and move every place in them that is sure enough (carry.py).

    python3 texts/scripts/update.py                      # the newest version, which is then pinned in ../source.json
    python3 texts/scripts/update.py --version 0.2.0
    python3 texts/scripts/update.py --file FILE.tgz      # a package that was packed by hand; pins nothing

The old text is fetched too, by the version pinned until now: only Tanya's text is kept here.

Prints what changed. A reading under the threshold leaves visits-*.jsonl for held-*.jsonl, so no page shows it, until
`follow_build.py place --held` and `write --held` match those classes with the audio's transcript again.
"""
import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import books                    # noqa: E402
import build                    # noqa: E402
import build_maamarim           # noqa: E402
import carry                    # noqa: E402
import fetch                    # noqa: E402
import follow_build as F        # noqa: E402

NEW_LETTERS = 24                # as many as the shortest reading that is kept (follow_build.SHORT)


def texts():
    """Build the texts from the package in raw/ and read them."""
    build.main()
    build_maamarim.main()
    out = {n: b() for n, b in books.BOOKS.items()}
    for b in out.values():
        b.paras          # read now: the next version is written over the same files
    return out


def moved(old, new, folder):
    """Carry the places of one book into its new text, and save them. -> lines of the report"""
    c = carry.Carry(old.paras, new.paras)
    ids = {(f"{p['work']}:{p['section']}", p["p"]): p["id"] for p in old.paras}
    heads, rows, waiting = F.read(folder)
    rows, held = c.visits(rows, ids)
    held = waiting + held          # held back before, and not matched again since
    of = {}
    for v in rows:
        of.setdefault(v["qid"], []).append(v)
    out = []
    for h in heads:
        if h["status"] != "timed":
            out.append(h)
            continue
        vs, role = of.get(h["qid"], []), {c["sec"]: c["role"] for c in h["chapters"]}
        # What he does in a chapter doesn't change with its text; a place that moved to another chapter only reads from it.
        s = F.summary(vs, {v["sec"]: role.get(v["sec"], "turns_to") for v in vs})
        lost = not s["chapters"]
        out.append({**h, **s, **({"status": "none", "catalog_agrees": None} if lost else {})})
        if lost:
            of.pop(h["qid"], None)
    F.save(folder, new, out, [v for v in rows if v["qid"] in of], held)
    added = [x for x in c.changed if x.id not in c.old or sum(k for _, _, k in c.between(c.old[x.id], x)) + NEW_LETTERS <= len(x.letters)]
    where = {(x.sec, x.p) for x in added}
    again = sorted({v["qid"] for v in rows if (v["sec"], v["p"]) in where} | {h["qid"] for h in held})
    return [f"{new.name}: {len(c.changed)} lines new or changed, {len(set(c.old) - set(c.new))} gone, {len(held)} readings held back",
            *(f"  {x.sec} {x.p} ({x.id}): {'words added' if x in added else 'edited'}" for x in c.changed),
            *([f"  classes worth matching again (--qids): {','.join(again)}"] if again else [])]


def main(version="latest", file=None):
    if not file and fetch.published(version) == fetch.pinned()["version"]:
        return [f"{fetch.pinned()['version']} is already the version used here"]
    fetch.fetch()
    old = texts()
    for n, b in old.items():
        with open(os.path.join(books.DATA, b.folder, "manifest.json"), encoding="utf-8") as f:
            assert json.load(f)["text_id"] == b.text_id, f"{n}: the places are not in the text of the pinned version"
    was = fetch.pinned()["version"]
    report = [f"{was} -> {fetch.fetch(version, file)}"]
    now = texts()
    for n in build_maamarim.CUT:
        was_in, is_in = ({p["id"]: p["section"] for p in b[n].paras} for b in (old, now))
        gone = sorted(set(was_in.values()) - set(is_in.values()))
        other = sorted({f"{was_in[i]} -> {is_in[i]}" for i in was_in.keys() & is_in.keys() if was_in[i] != is_in[i]})
        if gone or other:
            raise SystemExit(f"{n}: the maamarim are cut at other places than before (gone: {gone}; lines that changed maamar: {other}). "
                             f"Read those openings, set the right ones in {n}_parts.py, undo texts/data and texts/source.json with git, and run again.")
    for n, new in now.items():
        folder = os.path.join(books.DATA, new.folder)
        same = new.text_id == old[n].text_id and [p["id"] for p in new.paras] == [p["id"] for p in old[n].paras]
        report += [f"{n}: the text has not changed"] if same else moved(old[n], new, folder)
    return report


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--version", default="latest")
    ap.add_argument("--file")
    a = ap.parse_args()
    print("\n".join(main(a.version, a.file)))
