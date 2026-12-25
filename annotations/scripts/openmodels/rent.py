"""Rent one computer for gen.py, follow it, bring the guides home from its log, destroy it (../../docs/open-models.md).

    python3 rent.py offers MIN_GB                       # what is for rent, with the whole price of a run
    python3 rent.py start OFFER HOURS DISK_GB COMMIT MODELS.json
    python3 rent.py poll INSTANCE OUT                   # save what has arrived; prints progress
    python3 rent.py destroy INSTANCE

The Vast key: as in ../../../transcripts/scripts/vast (TRANSCRIPTS_RUN, or ~/vast.env). It is never printed or sent to the computer,
which destroys itself after HOURS. At least KEEP dollars stay in the account.
"""
import base64
import gzip
import json
import os
import shlex
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "..", "transcripts", "scripts", "vast"))
import api  # noqa: E402
import plan  # noqa: E402

if os.environ.get("TRANSCRIPTS_RUN"):
    api.KEY = json.loads(base64.b64decode(os.environ["TRANSCRIPTS_RUN"]))["vast"] or api.BY_PROXY
KEEP, IMAGE = 1.0, "vastai/base-image:stock-ubuntu24.04-py312-2026-12-18"    # small, and the one the transcription runs use


def hourly(o, disk):
    return o["dph_total"]          # offers() asks with allocated_storage, so the disk is in it


def offers(gb, disk=230, net=170):
    r = []
    for o in api.offers(limit=1500, disk_gb=disk):
        have = o["gpu_ram"] * o["num_gpus"] / 1024
        if gb <= have < gb * 1.6 and o["reliability2"] > .97 and o["inet_down"] > 400 and o["cuda_max_good"] >= 12.8 \
                and (o.get("geolocation") or "")[-2:] not in ("CN", "RU", "IR") and o["disk_space"] > disk:
            r.append((round(o["dph_total"] * 1.8 + net * (o.get("inet_down_cost") or 0), 2), round(o["dph_total"], 3), o["id"], o["gpu_name"], o["num_gpus"],
                      int(o["inet_down"]), round((o.get("inet_down_cost") or 0) * 1000, 1), o["cuda_max_good"], o["geolocation"]))
    return sorted(r)[:12]


def start(offer, hours, disk, commit, models):
    b = api.balance()
    o = next((x for x in api.offers(limit=1500, disk_gb=int(disk)) if x["id"] == int(offer)), None)
    if not o:
        raise SystemExit("that offer is gone")
    worst = o["dph_total"] * float(hours) + 170 * (o.get("inet_down_cost") or 0)
    print(f"balance {b:.2f}, at worst {worst:.2f}, {o['gpu_name']} x{o['num_gpus']}")
    if int(disk) > 100 and b - worst < KEEP:
        raise SystemExit("not enough credit for that")
    m = shlex.quote(json.dumps(json.load(open(models))))
    setup = f"""
exec > /proc/1/fd/1 2>&1
echo "## start $(nvidia-smi --query-gpu=name,memory.total --format=csv,noheader | tr '\\n' ';')"
export HF_HUB_DISABLE_PROGRESS_BARS=1 HF_XET_HIGH_PERFORMANCE=1
mkdir -p /w && cd /w
python3 -m venv v && . v/bin/activate && pip install -q uv && uv pip install -q "vllm==0.35.0" "huggingface_hub[cli]" hf_xet && echo "## installed $(date +%s)" || echo "## FAILED install"
for f in build.py gen.py prompt.md revise.md items.json; do
  python3 -c "import urllib.request,sys; open('$f','wb').write(urllib.request.urlopen('https://raw.githubusercontent.com/yringler/chassidus-archive/{commit}/annotations/scripts/openmodels/$f').read())"
done
python3 build.py work | sed 's/^/## /'
nohup python3 gen.py work {m} &
"""
    body = {"client_id": "me", "image": IMAGE, "env": {}, "disk": int(disk), "label": "guides-test", "onstart": plan.onstart(int(float(hours) * 3600), setup),
            "runtype": "ssh_proxy", "python_utf8": True, "lang_utf8": True, "cancel_unavail": True, "force": False}
    print("instance", api.create(int(offer), body))


def log(iid):
    r = api.call("PUT", f"/v0/instances/request_logs/{int(iid)}/", {"tail": "20000"})
    for _ in range(12):
        time.sleep(3)
        try:
            return urllib.request.urlopen(r["result_url"], timeout=60).read().decode("utf-8", "replace")
        except OSError:
            pass
    return ""


def poll(iid, out):
    i = api.instance(iid)
    print("status", i and i.get("actual_status"), (i or {}).get("status_msg", "")[:150].strip(), "| balance", round(api.balance(), 2))
    parts = {}
    text = log(iid)
    for line in text.splitlines():
        if line.startswith("@@ "):
            n, item, kind, k, x = line[3:].split("|", 4)
            parts.setdefault((n, item, kind), {})[k] = x
    got = 0
    for (n, item, kind), p in parts.items():
        c = int(next(iter(p)).split("/")[1])
        if not (n + item + kind).replace("-", "").replace(".", "").isalnum() or len(p) < c:
            continue
        d = json.loads(gzip.decompress(base64.b64decode("".join(p[f"{j + 1}/{c}"] for j in range(c)))))
        os.makedirs(f"{out}/{n}", exist_ok=True)
        with open(f"{out}/{n}/{item}.{kind}.json", "w", encoding="utf-8") as h:
            json.dump(d, h, ensure_ascii=False, indent=1)
        got += 1
    print("files", got)
    print("\n".join([x[:300] for x in text.splitlines() if not x.startswith("@@ ")][-14:]))


if __name__ == "__main__":
    c, a = sys.argv[1], sys.argv[2:]
    if c == "offers":
        [print(*x) for x in offers(float(a[0]), *(int(x) for x in a[1:]))]
    else:
        print({"start": start, "poll": poll, "destroy": api.destroy}[c](*a) or "")
