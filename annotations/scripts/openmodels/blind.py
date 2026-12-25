"""Blind packs for the judges: the same class by every writer, under letters, in a random order.

    python3 blind.py WORK OUT KEY name=folder ...     # folder/<id>.md, or folder/<id>.checked.json of hosted.py

Each pack holds transcript.txt and A.md, B.md ... without titles. Which letter is whom goes to KEY, outside the packs.
"""
import json
import os
import random
import re
import shutil
import sys


def text(folder, i):
    for f in folder.split(","):                  # the first that has a whole guide; a checked one that broke off: its draft
        for p in (f"{f}/{i}.md", f"{f}/{i}.checked.json", f"{f}/{i}.draft.json"):
            if os.path.exists(p):
                t = open(p, encoding="utf-8").read()
                t = json.loads(t)["guide"] if p.endswith(".json") else t
                if len(t.split()) >= 300:
                    return t
    return None


def main(work, out, key, *arms):
    arms, keys = [a.split("=", 1) for a in arms], {}
    rnd = random.SystemRandom()
    for i in sorted(os.listdir(work)):
        have = {}
        for n, f in arms:
            p = f"{work}/{i}/reference.md"
            t = (open(p, encoding="utf-8").read() if os.path.exists(p) else None) if f == "reference" else text(f, i)
            if t and len(t.split()) >= 300:
                t = re.sub(r"^\s*# .*\n+", "", t.strip()).replace("**", "").replace("*", "")
                have[n] = re.sub(r"[ \t]+\n", "\n", t).strip() + "\n"
            else:
                print("no guide:", i, n)
        names = list(have)
        rnd.shuffle(names)
        os.makedirs(f"{out}/{i}", exist_ok=True)
        shutil.copy(f"{work}/{i}/transcript.txt", f"{out}/{i}/transcript.txt")
        keys[i] = {}
        for letter, n in zip("ABCDEFGHIJ", names):
            keys[i][letter] = n
            with open(f"{out}/{i}/{letter}.md", "w", encoding="utf-8") as h:
                h.write(have[n])
    with open(key, "w", encoding="utf-8") as h:
        json.dump(keys, h, indent=1)


if __name__ == "__main__":
    main(*sys.argv[1:])
