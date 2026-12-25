"""The third test: one model writes a short key to the class (key.md), a cheap one writes the guide with it.

    python3 keys.py WORK OUT MODEL EFFORT [MOST_DOLLARS [key_short.md]]     # -> OUT/<id>/prompt.txt for hosted.py, OUT/<id>/key.json

The four Shaar HaYichud chapters are left out: without a key the cheap model made no serious mistake there.
"""
import concurrent.futures as cf
import json
import os
import sys

import build as B
import hosted as H

NOTE = """
A KEY TO THIS CLASS comes before the transcript. A careful reader made it from the same transcript and worked out the misheard words. Follow it wherever the transcript is garbled or seems to say something else: for names, sources, terms, and which way a point goes. It is not an outline to copy: write the guide from the transcript, with the teacher's steps, examples and stories. Leave out what the key says to leave out. Never mention the key.
"""


def main(work, out, model, effort, most="1", key="key.md"):
    kp = open(os.path.join(B.HERE, key), encoding="utf-8").read()

    def one(it):
        i = it["id"]
        p = open(f"{work}/{i}/prompt.txt", encoding="utf-8").read()
        rest = p[p.index("TRANSCRIPT. Each line is"):p.index("END OF THE TRANSCRIPT.")].strip()
        f = f"{out}/{i}/key.json"
        os.makedirs(f"{out}/{i}", exist_ok=True)
        try:
            if not os.path.exists(f):
                for _ in range(3):                  # a key that is empty or runs on: again
                    d = H.chat(model, kp.replace("{ABOUT}", it["about"]).replace("{REST}", rest), effort, float(most), start="THE ARGUMENT" if key == "key.md" else "THE KEY", cap=20000 if key == "key.md" else 2500)
                    if d["finish"] == "stop" and 80 < len(d["guide"].split()) < 6000:
                        break
                json.dump(d, open(f, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
            d = json.load(open(f, encoding="utf-8"))
            q = p.replace("\nTHE CLASS: ", NOTE + "\nTHE CLASS: ", 1).replace("TRANSCRIPT. Each line is", f"KEY\n\n{d['guide']}\n\nTRANSCRIPT. Each line is", 1)
            open(f"{out}/{i}/prompt.txt", "w", encoding="utf-8").write(q)
            print(i, d["in"], d["out"], d["finish"], d["provider"], len(d["guide"].split()), "words", d["cost"], flush=True)
        except Exception as e:  # noqa: BLE001
            print(i, "ERROR", str(e)[:250], flush=True)
    items = [x for x in json.load(open(os.path.join(B.HERE, "items.json"), encoding="utf-8"))["items"] if x["from"] != "shaar"]
    with cf.ThreadPoolExecutor(10) as ex:
        list(ex.map(one, items))
    print("spent $%.4f" % H.SPENT[0])


if __name__ == "__main__":
    main(*sys.argv[1:])
