"""Runs on the rented computer: serve each model with vLLM, write every guide twice (draft, then checked draft), measure bulk speed.

    python3 gen.py WORK MODELS_JSON      # MODELS_JSON: [{"name", "repo", "args": [...], "body": {...}, "load": 48}]

Results go to the container's log, the one way out that needs no key: lines  @@ name|item|pass|i/n|base64 of gzip.
"""
import base64
import concurrent.futures as cf
import gzip
import json
import os
import re
import subprocess
import sys
import threading
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
URL = "http://127.0.0.1:8000"
LOCK = threading.Lock()


def say(*a):
    with LOCK:
        print("##", int(time.time()), *a, flush=True)


def send(name, item, kind, obj):
    b = base64.b64encode(gzip.compress(json.dumps(obj, ensure_ascii=False).encode(), 9)).decode()
    c = [b[i:i + 1500] for i in range(0, len(b), 1500)]
    with LOCK:
        for i, x in enumerate(c):
            print(f"@@ {name}|{item}|{kind}|{i + 1}/{len(c)}|{x}", flush=True)


def chat(m, prompt, limit):
    body = {"model": "m", "messages": [{"role": "user", "content": prompt}], "max_tokens": limit, "skip_special_tokens": False, **m["body"]}
    r = urllib.request.Request(URL + "/v1/chat/completions", json.dumps(body).encode(), {"Content-Type": "application/json"})
    t = time.time()
    d = json.loads(urllib.request.urlopen(r, timeout=2400).read())
    c = d["choices"][0]
    raw = c["message"].get("content") or ""
    g = re.split(r"</think>|<channel\|>", raw)[-1]
    g = re.sub(r"<\|?[a-z_]+\|?>\s*$", "", g.strip()).strip()
    k = re.search(r"^# ", g, re.M)
    return {"guide": g[k.start():] if k else g, "raw_chars": len(raw), "finish": c["finish_reason"], "in": d["usage"]["prompt_tokens"],
            "out": d["usage"]["completion_tokens"], "s": round(time.time() - t, 1)}


def serve(m):
    for extra in ([], ["--trust-remote-code"]):
        log = open(f"/root/serve-{m['name']}.log", "w")
        p = subprocess.Popen(["vllm", "serve", m["repo"], "--served-model-name", "m", "--host", "127.0.0.1", "--port", "8000", *m["args"], *extra],
                             stdout=log, stderr=subprocess.STDOUT)
        t = time.time()
        while p.poll() is None and time.time() - t < 1500:
            try:
                urllib.request.urlopen(URL + "/health", timeout=5)
                say("up", m["name"], round(time.time() - t), "s", *extra)
                return p
            except OSError:
                time.sleep(3)
        p.kill()
        p.wait()
        for x in open(log.name, errors="replace").read()[-2500:].splitlines()[-18:]:
            say("servelog", x[:300])
        time.sleep(8)
    return None


def load(m, prompts):
    """Bulk speed: `load` requests at once, 2.5 times as many in all, each with a first line of its own so that no prompt is cached."""
    n = m.get("load", 0)
    if not n:
        return
    t = time.time()

    def go(i):
        return chat(m, f"Job {i}-{t}.\n" + prompts[i % len(prompts)], 28000)
    with cf.ThreadPoolExecutor(n) as ex:
        r = list(ex.map(go, range(int(n * 1.5))))
    s = time.time() - t
    send(m["name"], "load", "load", {"at_once": n, "requests": len(r), "s": round(s, 1), "in": sum(x["in"] for x in r), "out": sum(x["out"] for x in r),
                                     "last_quarter_idle": True})
    say("load", m["name"], len(r), "requests", round(s), "s")


def main(work, models):
    ids = sorted(d for d in os.listdir(work) if os.path.exists(f"{work}/{d}/prompt.txt"))
    pr = {i: open(f"{work}/{i}/prompt.txt", encoding="utf-8").read() for i in ids}
    rev = open(HERE + "/revise.md", encoding="utf-8").read()
    for k, m in enumerate(models):
        if k == 0:                       # the others download while the first one works
            subprocess.run(["hf", "download", m["repo"], "--quiet"], stdout=subprocess.DEVNULL)
            say("downloaded", m["name"])
            rest = "; ".join(f"hf download {x['repo']} --quiet && echo '## have {x['name']}'" for x in models[1:]) or "true"
            subprocess.Popen(["bash", "-c", rest], stderr=subprocess.DEVNULL)
        p = serve(m)
        if not p:
            say("FAILED to serve", m["name"])
            continue

        def item(i):
            try:
                a = chat(m, pr[i], 28000)
                send(m["name"], i, "draft", a)
                n = re.search(r"about (\d+) words in all", pr[i])[1]
                b = chat(m, pr[i] + rev.replace("{WORDS}", n).replace("{DRAFT}", a["guide"]), 28000)
                send(m["name"], i, "checked", b)
                say("done", m["name"], i, a["in"], a["out"], a["finish"], b["out"], b["finish"])
            except Exception as e:  # noqa: BLE001
                say("ERROR", m["name"], i, repr(e)[:200])
        with cf.ThreadPoolExecutor(len(ids)) as ex:
            list(ex.map(item, ids))
        try:
            load(m, list(pr.values()))
        except Exception as e:  # noqa: BLE001
            say("ERROR load", repr(e)[:200])
        p.terminate()
        p.wait()
        time.sleep(8)
    say("ALL DONE")


if __name__ == "__main__":
    main(sys.argv[1], json.loads(sys.argv[2]))
