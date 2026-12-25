"""The same guides from a hosted model (openrouter.ai): draft, then checked draft.

    python3 hosted.py WORK OUT NAME MODEL EFFORT [MOST_DOLLARS [PASSES]]

The key is a network secret of the cloud environment (the proxy adds it), else OPENROUTER_API_KEY. What is there is not asked again.
"""
import concurrent.futures as cf
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
KEY = os.environ.get("OPENROUTER_API_KEY")
SPENT = [0.0]


def chat(model, prompt, effort, most, start="# ", cap=20000):
    if SPENT[0] > most:
        raise RuntimeError("spending limit")
    body = {"model": model, "messages": [{"role": "user", "content": prompt}], "max_tokens": cap, "reasoning": {"enabled": False} if effort == "none" else {"effort": effort}, "usage": {"include": True},
            "provider": {"sort": "price"}}
    for n in range(4):
        t = time.time()
        try:
            r = urllib.request.Request("https://openrouter.ai/api/v1/chat/completions", json.dumps(body).encode(),
                                       {"Content-Type": "application/json", **({"Authorization": "Bearer " + KEY} if KEY else {})})
            d = json.loads(urllib.request.urlopen(r, timeout=900).read())
            c, u = d["choices"][0], d["usage"]
            SPENT[0] += u.get("cost") or 0
            g = (c["message"].get("content") or "").strip()
            k = re.search("^" + re.escape(start) if start == "# " else re.escape(start), g, re.M)
            if not k and n < 1:             # it thought to the limit: one more try, no more
                continue
            return {"guide": g[k.start():] if k else g, "finish": c["finish_reason"], "in": u["prompt_tokens"], "out": u["completion_tokens"],
                    "thinking": (u.get("completion_tokens_details") or {}).get("reasoning_tokens"), "cost": u.get("cost"), "provider": d.get("provider"),
                    "s": round(time.time() - t, 1), "tries": n + 1}
        except urllib.error.HTTPError as e:
            msg = e.read().decode("utf-8", "replace")[:200]
            if e.code in (400, 401, 402, 403) or n == 3:
                raise RuntimeError(f"HTTP {e.code} {msg}") from None
        except (OSError, KeyError, ValueError):
            if n == 3:
                raise
        time.sleep(8 * (n + 1))


def main(work, out, name, model, effort, most="1", passes="2"):
    os.makedirs(f"{out}/{name}", exist_ok=True)
    rev = open(HERE + "/revise.md", encoding="utf-8").read()

    def step(i, kind, prompt):
        p = f"{out}/{name}/{i}.{kind}.json"
        if not os.path.exists(p):
            d = chat(model, prompt, effort, float(most))
            with open(p, "w", encoding="utf-8") as h:
                json.dump(d, h, ensure_ascii=False, indent=1)
        return json.load(open(p, encoding="utf-8"))

    def item(i):
        try:
            pr = open(f"{work}/{i}/prompt.txt", encoding="utf-8").read()
            a = step(i, "draft", pr)
            if passes == "1":
                return print(name, i, a["in"], a["out"], a["finish"], a["provider"], len(a["guide"].split()), "words", flush=True)
            n = re.search(r"about (\d+) words in all", pr)[1]
            b = step(i, "checked", pr + rev.replace("{WORDS}", n).replace("{DRAFT}", a["guide"]))
            print(name, i, a["in"], a["out"], a["finish"], a["provider"], "|", b["out"], b["finish"], len(b["guide"].split()), "of", n, flush=True)
        except Exception as e:  # noqa: BLE001
            print(name, i, "ERROR", str(e)[:250], flush=True)
    with cf.ThreadPoolExecutor(14) as ex:
        list(ex.map(item, sorted(os.listdir(work))))
    print(name, "spent $%.4f" % SPENT[0])


if __name__ == "__main__":
    main(*sys.argv[1:])
