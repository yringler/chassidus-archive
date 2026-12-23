"""Which people a public text may name (../docs/format.md sections 4 and 5): historical and public people by name, private
people by role only. A name is public when it is in one of these lists; every other name holds the text that has it.

    unified/data/vocab/persons.json and rebbes.json    people recordings are about
    unified/data/speakers/                             the archive's own teachers
    config/names.json in the private repository        more names, and how transcripts mishear them. It was drafted from the
                                                       results, so it stays with them; without it more text is held, never less

    python3 annotations/scripts/names.py --repo <private repository> > names.txt     names not on a list, most frequent first
"""
import argparse
import collections
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import results as R       # noqa: E402
import transcript as T    # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
# Words before or after a name that do not tell one person from another.
TITLES = {"the", "reb", "rabbi", "rav", "rebbe", "rebbetzin", "r", "rn", "chossid", "chassid", "of", "hatzaddik", "tzaddik", "hakodesh", "holy",
          "ר", "רבי", "רב", "הרב", "רבינו", "רבנו", "הרבנית", "הרבי", "החסיד", "חסיד", "הצדיק", "הקדוש", "אדמור", "כק", "מרת", "זל", "עה", "ל"}


def key(name):
    """A name as its words, without titles, marks or anything in brackets."""
    words = T.norm(re.sub(r"\(.*?\)", " ", name).replace("-", " ").replace("־", " "))
    kept = [w for w in words if w not in TITLES]
    return " ".join(kept or words)


def load(repo, root=ROOT):
    names = set()
    for f in ("persons", "rebbes"):
        for p in T.read_json(os.path.join(root, "unified", "data", "vocab", f + ".json"))[f]:
            names.update(key(n) for n in [p["he"], p["en"], *p["aliases"]] if n)
    for f in sorted(glob.glob(os.path.join(root, "unified", "data", "speakers", "*.jsonl"))):
        for line in T.read(f).splitlines():
            r = json.loads(line)
            names.update(key(n) for n in (r["name_he"], r["name_en"]) if n)
    p = os.path.join(repo, "config", "names.json")
    if os.path.exists(p):
        more = T.read_json(p)
        names.update(key(n) for part in ("names", "as_misheard", "roles", "not_names") for n in more[part])
    return names - {""}


def public(name, allowed, guess=None):
    """A name as heard, or the reader's guess at who it is, is on a list."""
    return key(name) in allowed or bool(guess and key(guess) in allowed)


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--repo")
    a = a.parse_args()
    allowed, left = load(R.home(a.repo)), collections.Counter()
    for p in glob.glob(os.path.join(R.home(a.repo), "results", "*", "*", "*", "*.opus.items.json")):
        items = T.read_json(p)
        guess = {m["heard"]: m["guess"] for m in items["mentions"]}
        for m in items["moments"]:
            left.update(key(n) for n in m["persons"] if not public(n, allowed, guess.get(n)))
    for n, k in left.most_common():
        print(k, n, sep="\t")


if __name__ == "__main__":
    main()
