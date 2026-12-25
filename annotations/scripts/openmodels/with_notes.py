"""The second test: the same prompts with the notes a stronger model already made of the class put before the transcript.

    python3 with_notes.py WORK OUT            # the seven emunas classes; notes = the English of their extraction.json

The archive's own reading notes (outline and moments, ../../docs/format.md) hold the same things: sections, stories, points, sources.
"""
import json
import os
import re
import sys

import build as B

NOTE = """
NOTES ON THIS CLASS come before the transcript. A careful reader made them from the same transcript, and worked out many of the misheard words. Where the transcript is garbled, the notes tell you what was said: names, sources, terms, and which way a point goes. They are only an outline: write the guide from the transcript, with the teacher's steps, examples and stories, and do not copy the sentences of the notes. If a detail is garbled in the transcript and not in the notes, leave it out.
"""


def notes(it, sha):
    base = f"{B.RAW}whyredevprojects/emunas/{sha}/data/derived/shiurim/{it['shiur']}/"
    at = {}
    for m in re.finditer(r"^\[([^\]|]+):(\d+)\|([\d:]+)\]", B.get(base + "input.txt").decode(), re.M):
        t = 0
        for x in m[3].split(":"):
            t = t * 60 + int(x)
        at[int(m[2])] = t
    x = json.loads(B.get(base + "extraction.json"))

    def when(e):
        return B.clock(at[min(e["evidence"]["segs"])]) if (e.get("evidence") or {}).get("segs") else "?"
    r = ["Parts of the class:"]
    r += [f"[{B.clock(at[s['startSeg']])}] {s['title']['en']}. {s['summary']['en']}" for s in x["sections"] if s.get("summary")]
    r += ["", "Points:"] + [f"[{when(i)}] {i['text']['en']}" for i in x["insights"]]
    r += ["", "Stories:"] + [f"[{when(i)}] {i['title']['en']}: {i['retelling']['en']}" for i in x["stories"]]
    r += ["", "Questions:"] + [f"{i['question']['en']} Answer: {(i.get('answer') or {}).get('en') or 'not given'}" for i in x["questions"]]
    r += ["", "Sources he names or quotes:"] + [f"[{when(i)}] {i['work']}{', ' + i['ref'] if i.get('ref') else ''}" for i in x["sources"] if i.get("work")]
    return re.sub(r"[\u0590-\u05ff]+", "", "\n".join(r)).replace("()", "")


if __name__ == "__main__":
    work, out = sys.argv[1:]
    cfg = json.load(open(os.path.join(B.HERE, "items.json"), encoding="utf-8"))
    for it in cfg["items"]:
        if it["from"] == "emunas":
            n = notes(it, cfg["commits"]["emunas"])
            p = open(f"{work}/{it['id']}/prompt.txt", encoding="utf-8").read()
            p = p.replace("\nTHE CLASS: ", NOTE + "\nTHE CLASS: ", 1).replace("TRANSCRIPT. Each line is", f"NOTES\n\n{n}\n\nTRANSCRIPT. Each line is", 1)
            os.makedirs(f"{out}/{it['id']}", exist_ok=True)
            open(f"{out}/{it['id']}/prompt.txt", "w", encoding="utf-8").write(p)
            print(it["id"], len(n.split()), "words of notes")
