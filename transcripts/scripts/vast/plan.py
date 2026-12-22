"""Pure logic of the rental runner (no network, no files): cost of an offer, the spending cap, the queue
and its resume, the ledger, and teardown that always happens. Tests: test_vast.py."""
import re
import time

HOURS_PER_MONTH = 730.0


# ---------- money ----------

def hourly(offer, disk_gb):
    """Dollars an hour while running: GPU price plus storage. `dph_base` is the GPU alone; storage is
    priced per GB-month."""
    return float(offer["dph_base"]) + float(offer.get("storage_cost") or 0) * disk_gb / HOURS_PER_MONTH


def net_cost(offer, down_gb, up_gb=0.1):
    return float(offer.get("inet_down_cost") or 0) * down_gb + float(offer.get("inet_up_cost") or 0) * up_gb


def worst_case(offer, disk_gb, hours, down_gb, up_gb=0.1):
    """The most a rental can cost: it runs to its hard time limit and downloads everything planned."""
    return hourly(offer, disk_gb) * hours + net_cost(offer, down_gb, up_gb)


def per_1000h(offer, xrt, disk_gb=30, gb_per_audio_h=0.03, overhead=0.0):
    """Dollars per 1,000 audio hours at `xrt` times real time, bandwidth included. `overhead` is the share
    of rented time with no transcription (start-up, tail)."""
    return hourly(offer, disk_gb) * 1000.0 / xrt / (1 - overhead) + net_cost(offer, 1000 * gb_per_audio_h, 0.2)


class CapExceeded(RuntimeError):
    pass


class Budget:
    """Refuses any rental whose worst case could take total spending past the cap.

    Spent = the larger of what the account balance shows and what the ledger adds up to (the balance lags
    behind by some minutes); instances still running count at their worst case."""
    def __init__(self, cap, start_balance, ledger=()):
        self.cap, self.start, self.ledger = float(cap), float(start_balance), list(ledger)

    def spent(self, balance_now=None):
        done = sum(r["cost"] for r in self.ledger if r.get("cost") is not None)
        seen = self.start - balance_now if balance_now is not None else 0.0
        return max(done, seen)

    def committed(self):
        return sum(r["worst"] for r in self.ledger if r.get("cost") is None)

    def left(self, balance_now=None):
        return self.cap - self.spent(balance_now) - self.committed()

    def check(self, worst, balance_now=None):
        left = self.left(balance_now)
        if worst > left + 1e-9:
            raise CapExceeded(f"this rental could cost ${worst:.3f}, only ${left:.3f} is left under the "
                              f"${self.cap:.2f} cap")
        if balance_now is not None and worst > balance_now:
            raise CapExceeded(f"this rental could cost ${worst:.3f}, the account holds ${balance_now:.3f}")


def ledger_state(events):
    """Fold the append-only ledger (open / close events) into one row per instance; cost is None while open."""
    rows = {}
    for e in events:
        r = rows.setdefault(e["id"], {"id": e["id"], "cost": None})
        r.update({k: v for k, v in e.items() if k != "event"})
    return sorted(rows.values(), key=lambda r: r.get("t_open", 0))


def instance_cost(row, t_close, down_gb=0.0, up_gb=0.0):
    """Estimated cost of a finished rental from its own clock (create to destroy)."""
    h = max(0.0, t_close - row["t_open"]) / 3600
    return round(row["hourly"] * h + row.get("down_cost", 0) * down_gb + row.get("up_cost", 0) * up_gb, 4)


# ---------- choosing an offer ----------

def usable(o, *, min_rel=0.98, min_cores=4, min_down=200, max_down_cost=0.01, min_cuda=12.4, min_hours=3, min_disk=30,
           min_vram_mb=9000):
    """Offers fit for the job: reliable, enough CPU cores for decoding, a fast and cheap line."""
    return (float(o.get("reliability2") or o.get("reliability") or 0) >= min_rel
            and float(o.get("cpu_cores_effective") or 0) >= min_cores
            and float(o.get("inet_down") or 0) >= min_down
            and float(o.get("inet_down_cost") or 0) <= max_down_cost
            and float(o.get("cuda_max_good") or 0) >= min_cuda
            and float(o.get("duration") or 0) >= min_hours * 3600
            and float(o.get("disk_space") or 0) >= min_disk
            and int(o.get("direct_port_count") or 0) >= 1
            and int(o.get("gpu_ram") or 0) >= min_vram_mb)


# Measured 2026-12-22 (docs/vast.md): x real time for he, yi, en; one GPU process, 4 CPU prep processes, fp16, batch 16, beam 5
SPEED = {"RTX 5090": (545, 461, 507), "RTX 5080": (367, 302, 330), "RTX 4090": (358, 307, 337), "RTX 5070 Ti": (296, 245, 264),
         "RTX 3090": (227, 185, 205), "RTX 5070": (175, 176, 198), "RTX 3080": (177, 155, 165), "RTX 5060 Ti": (149, 126, 135),
         "RTX A4000": (149, 117, 128), "RTX 4060 Ti": (130, 104, 115), "RTX 4060": (108, 87, 95), "RTX 3060": (90, 74, 80)}
MIX = (0.35, 0.50, 0.15)     # hours he / yi / en, HM's 8,473 unlabelled hours counted as Yiddish, the slower (docs/vast.md)


def blended(speeds, mix=MIX):
    """x real time over the mix: hours add up, so the mean is harmonic."""
    return 1.0 / sum(m / s for m, s in zip(mix, speeds))


def value(offer, disk_gb):
    """Expected dollars per 1,000 audio hours on this offer, bandwidth included; None for a GPU never measured."""
    s = SPEED.get(offer["gpu_name"])
    return per_1000h(offer, blended(s), disk_gb) if s else None


def too_dear(hourly_usd, audio_s, wall_s, limit, warm_s=300):
    """After `warm_s` of work: does this host cost more than `limit` dollars per 1,000 audio hours? Hosts with the same
    card differ by a third, so a bulk run measures each one and leaves the slow ones."""
    return bool(limit) and wall_s >= warm_s and hourly_usd * 1000.0 * wall_s / 3600 > limit * audio_s / 3600


# ---------- queue and resume ----------

def done_keys(rows):
    """(qid, model) pairs already transcribed: rows with text, not errors."""
    return {(r["qid"], r["model"]) for r in rows if "err" not in r and r.get("model")}


def pending(queue, done):
    """The queue rows still to do, each with only its missing models."""
    out = []
    for r in queue:
        ms = [m for m in r["models"] if (r["qid"], m) not in done]
        if ms:
            out.append({**r, "models": ms})
    return out


def shard(queue, weights):
    """Split a queue over machines in proportion to their speed (weights), by audio seconds, keeping the
    queue's order inside each shard (so priority rows come first everywhere)."""
    shards, load = [[] for _ in weights], [0.0] * len(weights)
    for r in queue:
        s = (r.get("dur") or 1800) * len(r["models"])
        i = min(range(len(weights)), key=lambda k: (load[k] + s) / weights[k])
        shards[i].append(r)
        load[i] += s
    return shards


def host_split(queue, hosts):
    """{host in `hosts`: its rows, None: the rest}: a rate-limited server goes to one machine only."""
    out = {None: []}
    for r in queue:
        h = re.sub(r"^https?://([^/]+)/.*", r"\1", r["url"])
        out.setdefault(h if h in hosts else None, []).append(r)
    return out


# ---------- teardown ----------

class Rental:
    """with Rental(api, offer, body, on_open, on_close) as iid: ... destroys the instance on every way out,
    retrying until the API no longer lists it. `on_open(iid)` runs before anything else can fail and starts
    the independent watchdog; `on_close(iid, gone)` writes the ledger."""
    def __init__(self, api, offer, body, on_open, on_close, sleep=time.sleep, tries=8):
        self.api, self.offer, self.body = api, offer, body
        self.on_open, self.on_close, self.sleep, self.tries = on_open, on_close, sleep, tries
        self.iid = None

    def __enter__(self):
        self.iid = self.api.create(self.offer["id"], self.body)
        try:
            self.on_open(self.iid)
        except BaseException:
            self.close()
            raise
        return self.iid

    def close(self):
        gone = destroy_until_gone(self.api, self.iid, self.sleep, self.tries)
        self.on_close(self.iid, gone)
        return gone

    def __exit__(self, *exc):
        self.close()
        return False


def destroy_until_gone(api, iid, sleep=time.sleep, tries=8):
    for k in range(tries):
        try:
            api.destroy(iid)
        except Exception:  # noqa: BLE001  keep trying: a lost reply must not leave it running
            pass
        try:
            if iid not in [i["id"] for i in api.instances()]:
                return True
        except Exception:  # noqa: BLE001
            pass
        sleep(min(30, 2 ** k))
    return False


SELF_DESTROY = """\
cat > /root/limit.py <<'PY'
import os, time, urllib.request
t0 = float(open('/root/t0').read()); limit = {limit}
env = dict(os.environ)
try:
    env.update(x.split('=', 1) for x in open('/proc/1/environ').read().split('\\0') if '=' in x)
except OSError:
    pass
iid, key = env.get('CONTAINER_ID'), env.get('CONTAINER_API_KEY')
open('/root/limit.log', 'a').write('armed %s %s\\n' % (iid, bool(key)))
while time.time() - t0 < limit:
    time.sleep(5)
while True:
    try:
        r = urllib.request.Request('https://console.vast.ai/api/v0/instances/%s/' % iid, method='DELETE', data=b'{{}}',
            headers={{'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json', 'User-Agent': 'limit/1.0'}})
        open('/root/limit.log', 'a').write(urllib.request.urlopen(r, timeout=30).read().decode()[:200] + '\\n')
    except Exception as e:
        open('/root/limit.log', 'a').write(repr(e)[:200] + '\\n')
    time.sleep(20)
PY
[ -f /root/t0 ] || date +%s > /root/t0
nohup python3 /root/limit.py >/dev/null 2>&1 &
"""


def onstart(limit_s, setup):
    """The instance's start script: first the self-destroy timer (with the instance-scoped key Vast itself puts
    in every container, never ours), then the set-up. It survives a restart: the clock file is kept."""
    return "#!/bin/bash\n" + SELF_DESTROY.format(limit=int(limit_s)) + setup


# ---------- the bulk controller's arithmetic ----------

LAG_S = 900      # Vast's credit shows a charge some minutes late: count each live instance's last quarter of an hour twice


def committed(boxes, now):
    """The most the live instances can still cost: every one runs to its own time limit. `boxes`: dicts with hourly, t_limit,
    and `net` (dollars of planned traffic)."""
    return sum(b["hourly"] * (max(0.0, b["t_limit"] - now) + LAG_S) / 3600 + b.get("net", 0.0) for b in boxes)


def affordable_life(credit, keep, boxes, hourly, net, now, most_s, spent_left=float("inf")):
    """Seconds a new instance may live so that, with every live one at its worst case, the credit never goes under `keep` and
    the run never spends more than `spent_left` on top of what it already has."""
    free = min(credit - keep, spent_left) - committed(boxes, now) - net
    return max(0.0, min(most_s, free / hourly * 3600 - LAG_S)) if hourly > 0 else 0.0


def take_piece(pending, rows, hours, models=lambda i, rows: rows[i]["models"]):
    """The next indexes of the queue holding about `hours` of listening (audio x models); at least one."""
    out, s = [], 0.0
    while pending and (not out or s < hours * 3600):
        i = pending.pop(0)
        out.append(i)
        s += (rows[i].get("dur") or 1800) * len(models(i, rows))
    return out, s / 3600
