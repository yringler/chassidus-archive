"""Collect the measured speeds of every benchmark run into one table (docs/vast.md, plan.SPEED).

    python -P transcripts/scripts/vast/speeds.py [--json]
"""
import collections
import glob
import json
import os
import re
import sys

HOME = os.environ.get("VAST_HOME") or os.path.join(os.path.expanduser("~"), "vast-transcripts")


def rows():
    for d in sorted(glob.glob(os.path.join(HOME, "runs", "*"))):
        tp = os.path.join(d, "timing.json")
        if not os.path.exists(tp):
            continue
        with open(tp, encoding="utf-8") as f:
            t = json.load(f)
        for mp in sorted(glob.glob(os.path.join(d, "out", "*.meta.json"))):
            with open(mp, encoding="utf-8") as f:
                m = json.load(f)
            if not m.get("xrt") or m.get("errors"):
                continue
            c = m["cfg"]
            yield {"run": os.path.basename(d), "gpu": t["offer"]["gpu_name"], "cpu": t["offer"]["cpu_name"],
                   "hourly": round(t["hourly"], 3), "cfg": re.sub(r"\.\d+\.meta\.json$|\.meta\.json$", "", os.path.basename(mp)),
                   "models": sorted(m["audio_s"]), "xrt": m["xrt"], "gpu_util": m["gpu_util"], "vram": m["vram_mb"],
                   "cores": m["cpu_cores_used"], "procs": c["procs"], "prep": c.get("prep", 0), "batch": c["batch"],
                   "beam": c["beam"], "compute": c["compute"], "audio_h": round(sum(m["audio_s"].values()) / 3600, 1)}


def main():
    rs = list(rows())
    if "--json" in sys.argv:
        print(json.dumps(rs, indent=0))
        return
    g = collections.defaultdict(dict)
    for r in rs:
        name, _, lang = r["cfg"].rpartition("-")
        g[(r["run"], r["gpu"], r["cpu"], r["hourly"], name)][lang] = r
    for k, v in g.items():
        x = {lang: r["xrt"] for lang, r in v.items()}
        any_ = next(iter(v.values()))
        price = {lang: round(1000 * k[3] / s, 2) for lang, s in x.items()}
        print(" | ".join(str(y) for y in (*k, x, price, f"util {any_['gpu_util']}", f"vram {any_['vram']:.0f}", f"cores {any_['cores']}")))


if __name__ == "__main__":
    main()
