"""The bulk run's queue: every recording of the archive once, routed by language, priority first.

    python -P transcripts/scripts/vast/bulk_queue.py stats              # hours, bytes, languages, by server
    python -P transcripts/scripts/vast/bulk_queue.py write OUT.jsonl [--first held,settle,priority,...] [--hours N]
                                                     [--not-host media.heichalapp.com]
    python -P transcripts/scripts/vast/bulk_queue.py named OUT.jsonl.gz --run r1    # a named bulk run's queue (controller.py)
    python -P transcripts/scripts/vast/bulk_queue.py split QUEUE.jsonl --machines 4   # QUEUE.1.jsonl ... and plan.1.json ...

Reads committed data only. A recording is counted once: tier-A cluster members other than the canonical one,
gurari files that are an HM row, chasidut and channel stubs, deleted items and copies are left out (the sites'
headline rule, sites/packages/data/src/build.ts), and so is a recording inside a longer version (`copy_of`): each is heard
once, in its longest version. The possible copies (tier B) are in: with them the hours are the archive's counted total. Copies of an archive recording never enter (../sources.py). Language: what the project applied (data/lang applied_lang), else the catalog's; a row with none
gets both the Hebrew and the Yiddish model ("he","yi").
"""
import argparse
import collections
import gzip
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)
import plan as P  # noqa: E402
import sources  # noqa: E402

# The recommended settings (docs/vast.md) and each server's request limit for the whole run, all machines together
BULK = {"name": "bulk", "procs": 1, "prep": 4, "repair": True, "align": True}
HOST_LIMIT = {"media.heichalapp.com": 1.0, "us-east-1.linodeobjects.com": 2.0, "otzerhachassidus.com": 0.5,
              "chassidus.torahlearningtools.com": 10.0, "anchor.fm": 1.0, "audio.zichronos.app": 1.0}

ORDER = ["held", "settle", "priority", "open_lang", "yi", "he", "en"]


def host(url):
    return re.sub(r"^https?://([^/]+)/.*", r"\1", url)


def not_counted():
    """qids of recordings that are another recording's copy, or that no total counts."""
    drop = set()
    canon = set()
    for c in sources.jsonl("unified/data/clusters/*.jsonl"):
        if c["tier"] == "A":
            canon.add(c["canonical_rid"])
            drop |= {f"rid:{m}" for m in c["member_rids"] if m != c["canonical_rid"]}
    drive = {r.get("drive_id"): r["key"] for r in sources.jsonl("gurari/data/catalog/files/*.jsonl")}
    for x in sources.jsonl("gurari/data/crosswalk/hm/*.jsonl"):
        if x.get("tier") == "A" and x.get("unified_rid") is not None and x.get("drive_id") in drive:
            drop.add(f"gu:{drive[x['drive_id']]}")
    for src, proj, bad in (("cn", "chasidut", {"stub", "deleted", "duplicate"}), ("yt", "ytchassidus", {"stub"})):
        for r in sources.jsonl(f"{proj}/data/archive_ids/*.jsonl"):
            if bad & set(r.get("quality") or []):
                drop.add(f"{src}:{r['key']}")
    return drop


def settle_qids():
    """Both sides of every event_parts.to_settle group."""
    out = set()
    for src, proj, letter in (("cn", "chasidut", "c"), ("yt", "ytchassidus", "y")):
        with open(os.path.join(sources.ROOT, proj, "data", "archive_ids.json"), encoding="utf-8") as f:
            for g in json.load(f)["event_parts"]["to_settle"]:
                for x in [*g["copies"], *g["targets"]]:
                    out.add(f"rid:{x}" if isinstance(x, int) or str(x).isdigit() else
                            f"{ {'c': 'cn', 'y': 'yt'}[x[0]]}:{int(x[2:], 36)}")
    return out


def maybe_copies():
    """Chasidut and channel rows that may be a copy of an archive recording (tier B): sources.targets() leaves them out, the
    archive's total counts them, and a transcript of both sides is what settles them."""
    r2 = {r["key"]: r for r in sources.jsonl("chasidut/data/r2/*.jsonl")}
    for src, proj in (("cn", "chasidut"), ("yt", "ytchassidus")):
        for r in sources.jsonl(f"{proj}/data/archive_ids/*.jsonl"):
            if r["audio_status"] != "ok" or r.get("same_as_tier") != "B" or r.get("main_method"):
                continue
            x = r2.get(r["key"]) or {}
            url, size = (x.get("public_url"), x.get("bytes")) if src == "cn" else (r.get("audio_url"), r.get("audio_bytes"))
            if url:
                yield sources._side(src, r, url, size)


def rows():
    drop, lang = not_counted(), {}
    for r in sources.jsonl("transcripts/data/lang/*.jsonl"):
        lang[r["qid"]] = r
    settle = settle_qids()
    rank = {f"rid:{r['rid']}": r["rank"] for r in sources.jsonl("unified/data/transcript_priority/*.jsonl")}
    out = []
    maybe = {t["qid"]: t for t in maybe_copies()}
    seen = {t["qid"] for t in sources.targets()}
    for t in [*sources.targets(), *(t for q, t in maybe.items() if q not in seen)]:
        if t["qid"] in drop or t.get("copy_of"):
            continue
        g = lang.get(t["qid"]) or {}
        lg = g.get("spoken_lang") or t["lang"]
        held = bool(g.get("held"))
        ms = ["he", "yi"] if held or lg not in ("he", "yi", "en") else [lg]
        pr = "held" if held else "settle" if t["qid"] in settle or t["qid"] in maybe else "priority" if t["qid"] in rank else \
            "open_lang" if len(ms) > 1 else ms[0]
        out.append({"qid": t["qid"], "url": t["url"], "ext": t["ext"], "dur": t["dur"], "bytes": t["bytes"], "models": ms,
                    "src": t["src"], "lang": lg, "why": pr, "rank": rank.get(t["qid"], 10 ** 6)})
    return out


def sort_queue(rs, first=ORDER):
    pos = {w: i for i, w in enumerate(first)}
    return sorted(rs, key=lambda r: (pos.get(r["why"], len(first)), r["rank"], r["qid"]))


def split(rs, n):
    """[(rows, plan)] for n machines: the queue shared evenly by hours, in its order, and each server's limit divided."""
    plan = {"mode": "bulk", "fetch_threads": 6, "ahead": 16, "configs": [BULK],
            "host_rate": {h: round(v / n, 3) for h, v in HOST_LIMIT.items()}}
    return [(part, plan) for part in P.shard(rs, [1] * n)]


def stats(rs):
    h = lambda xs: round(sum(x["dur"] or 0 for x in xs) / 3600)  # noqa: E731
    gb = lambda xs: round(sum(x["bytes"] or 0 for x in xs) / 1e9)  # noqa: E731
    print(f"{len(rs)} recordings, {h(rs)} h, {gb(rs)} GB")
    for name, key in (("server", lambda r: host(r["url"])), ("source", lambda r: r["src"]), ("language", lambda r: r["lang"]),
                      ("source, language", lambda r: (r["src"], r["lang"])), ("why", lambda r: r["why"])):
        g = collections.defaultdict(list)
        for r in rs:
            g[key(r)].append(r)
        print(name)
        for k, v in sorted(g.items(), key=lambda kv: -h(kv[1])):
            print("  ", k, len(v), f"{h(v)} h", f"{gb(v)} GB")


def lines(rs):
    """The queue as the controller reads it: JSON lines."""
    return "".join(json.dumps({k: r[k] for k in ("qid", "url", "ext", "dur", "bytes", "models")}, ensure_ascii=False) + "\n"
                   for r in rs).encode()


def named(run):
    """The rows of a named bulk run: r1 is everything but HM, hm is HM."""
    hm = "media.heichalapp.com"
    if run not in ("r1", "hm"):
        raise SystemExit("the run is r1 (everything but HM) or hm")
    rs = [r for r in rows() if (host(r["url"]) == hm) == (run == "hm")]
    dark = sum(r["dur"] or 0 for r in rs if not r["lang"]) / max(1, sum(r["dur"] or 0 for r in rs))
    if dark > 0.15:
        raise SystemExit(f"{100 * dark:.0f}% of these hours have no language yet and would be transcribed twice. Build the language run "
                         "into transcripts/data/lang/ first (docs/runbook.md).")
    rs = sort_queue(rs)
    print(f"queue {run}: {len(rs):,} recordings, {sum(r['dur'] or 0 for r in rs) / 3600:,.0f} hours")
    return rs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["stats", "write", "split", "named"])
    ap.add_argument("--run", default="r1", help="named: r1 or hm")
    ap.add_argument("out", nargs="?")
    ap.add_argument("--machines", type=int, default=4)
    ap.add_argument("--first", help="comma list: only these reasons, in this order")
    ap.add_argument("--hours", type=float, help="stop after this many audio hours")
    ap.add_argument("--not-host", default="", help="comma list of servers to leave out")
    a = ap.parse_args()
    if a.cmd == "split":
        with open(a.out, encoding="utf-8") as f:
            rs = [json.loads(x) for x in f if x.strip()]
        for i, (part, plan) in enumerate(split(rs, a.machines), 1):
            q, p = re.sub(r"\.jsonl$", f".{i}.jsonl", a.out), os.path.join(os.path.dirname(a.out), f"plan.{i}.json")
            with open(q, "w", encoding="utf-8", newline="\n") as f:
                f.writelines(json.dumps(r, ensure_ascii=False) + "\n" for r in part)
            with open(p, "w", encoding="utf-8") as f:
                json.dump(plan, f, indent=1)
            print(q, len(part), "rows", round(sum(r["dur"] or 0 for r in part) / 3600, 1), "h")
        return
    if a.cmd == "named":
        with open(a.out, "wb") as f:
            f.write(gzip.compress(lines(named(a.run)), 9, mtime=0))
        return
    rs = rows()
    if a.cmd == "stats":
        return stats(rs)
    first = a.first.split(",") if a.first else ORDER
    skip = set(filter(None, a.not_host.split(",")))
    rs = sort_queue([r for r in rs if r["why"] in first and host(r["url"]) not in skip], first)
    n = s = 0
    with open(a.out, "w", encoding="utf-8", newline="\n") as f:
        for r in rs:
            if a.hours and s >= a.hours * 3600:
                break
            f.write(json.dumps({k: r[k] for k in ("qid", "url", "ext", "dur", "bytes", "models")}, ensure_ascii=False) + "\n")
            n, s = n + 1, s + (r["dur"] or 0)
    print(n, "rows", round(s / 3600, 1), "h")


if __name__ == "__main__":
    main()
