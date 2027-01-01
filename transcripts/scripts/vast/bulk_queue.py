"""The bulk run's queue: every recording of the archive once, routed by language, priority first.

    python -P transcripts/scripts/vast/bulk_queue.py stats              # hours, bytes, languages, by server
    python -P transcripts/scripts/vast/bulk_queue.py write OUT.jsonl [--first held,settle,priority,...] [--hours N]
                                                     [--not-host media.heichalapp.com]
    python -P transcripts/scripts/vast/bulk_queue.py named OUT.jsonl.gz --run r1    # a named bulk run's queue: r1, hm, yk, new or enhe (controller.py)
    python -P transcripts/scripts/vast/bulk_queue.py missing            # by source: recordings with no transcript in their language

Reads committed data only. A recording is counted once: tier-A cluster members other than the canonical one,
gurari files that are an HM row, chasidut and channel stubs, deleted items and copies are left out (the sites'
headline rule, sites/packages/data/src/build.ts), and so is a recording inside a longer version (`copy_of`): each is heard
once, in its longest version. Niggunim (songs: no spoken language, owner 2026-12-22) and files the source's HEAD capture
found gone are left out, as in the Kaggle queues (queue_build.live). The possible copies (tier B) are in: with them the hours are the archive's counted total. Copies of an archive recording never enter (../sources.py). Language: what the project applied (data/lang applied_lang), else the catalog's; a row with none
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
import sources  # noqa: E402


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
    for src, proj, bad in (("cn", "chasidut", {"stub", "deleted", "duplicate"}), ("yt", "ytchassidus", {"stub"}), ("yk", "yoelchazara", {"stub"})):
        for r in sources.jsonl(f"{proj}/data/archive_ids/*.jsonl"):
            if bad & set(r.get("quality") or []):
                drop.add(f"{src}:{r['key']}")
    return drop


def settle_qids():
    """Both sides of every event_parts.to_settle group, and the chazaras whose farbrengen is to be checked."""
    out = set()
    for src, proj, letter in (("cn", "chasidut", "c"), ("yt", "ytchassidus", "y")):
        with open(os.path.join(sources.ROOT, proj, "data", "archive_ids.json"), encoding="utf-8") as f:
            for g in json.load(f)["event_parts"]["to_settle"]:
                for x in [*g["copies"], *g["targets"]]:
                    out.add(f"rid:{x}" if isinstance(x, int) or str(x).isdigit() else
                            f"{ {'c': 'cn', 'y': 'yt'}[x[0]]}:{int(x[2:], 36)}")
    with open(os.path.join(sources.ROOT, "yoelchazara", "data", "archive_ids.json"), encoding="utf-8") as f:
        out |= {f"rid:{g['rid']}" for g in json.load(f)["farbrengens"]["to_settle"]}
    return out


def maybe_copies():
    """Chasidut and channel rows that may be a copy of an archive recording (tier B): sources.targets() leaves them out, the
    archive's total counts them, and a transcript of both sides is what settles them."""
    for src, proj in (("cn", "chasidut"), ("yt", "ytchassidus")):
        r2 = {r["key"]: r for r in sources.jsonl(f"{proj}/data/r2/*.jsonl")}
        for r in sources.jsonl(f"{proj}/data/archive_ids/*.jsonl"):
            if r["audio_status"] != "ok" or r.get("same_as_tier") != "B" or r.get("main_method"):
                continue
            x = r2.get(r["key"]) or {}
            if x.get("public_url"):
                yield sources._side(src, r, x["public_url"], x.get("bytes"))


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
        if t["qid"] in drop or t.get("copy_of") or t.get("niggun") or t.get("gone"):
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


def missing(langs=("he", "yi", "en")):
    """The rows with no full transcript by their own language's model, each with only the models it lacks: recordings never
    transcribed, and those whose language was corrected after they were (another language's model wrote them, and the readers
    of the transcripts pass such a file over: annotations/scripts/wanted.py `choose`). A row with no language is asked for in
    both he and yi whatever `langs` says: its transcripts are what settles the language."""
    have = collections.defaultdict(set)
    for f in sources.jsonl("transcripts/data/files/*/*.jsonl"):
        if not f["partial"] and f["uploaded"]:
            have[f["qid"]].add(f["lang"])
    applied = {r["qid"]: r.get("applied_lang") for r in sources.jsonl("transcripts/data/lang/*.jsonl")}
    out = []
    for r in rows():
        lg = applied.get(r["qid"]) or r["lang"]
        if lg:
            want = [lg] if lg in langs and lg not in have[r["qid"]] else []
        else:
            want = [] if have[r["qid"]] else ["he", "yi"]
        if want:
            out.append({**r, "lang": lg, "models": want, "had": sorted(have[r["qid"]])})
    return out


def english_in_hebrew():
    """The English classes that have their English transcript and none by the Hebrew model: each once, for that model. What it
    writes is only for finding the text that is read or quoted (texts/docs/follow-english.md), never shown and never the
    class's own transcript. Only classes whose language is settled as English (the applied one, else the catalog's): for any other the
    readers take the newest transcript of whatever language (annotations/scripts/wanted.py `choose`), and this one would
    take the English one's place."""
    have = collections.defaultdict(set)
    for f in sources.jsonl("transcripts/data/files/*/*.jsonl"):
        if not f["partial"] and f["uploaded"]:
            have[f["qid"]].add(f["lang"])
    applied = {r["qid"]: r.get("applied_lang") for r in sources.jsonl("transcripts/data/lang/*.jsonl")}
    settled = {t["qid"]: t["lang"] for t in sources.targets()}
    return [{**r, "lang": "en", "models": ["he"]} for r in rows()
            if (applied.get(r["qid"]) or settled.get(r["qid"])) == "en" and "en" in have[r["qid"]] and "he" not in have[r["qid"]]]


def named(run, langs=("he", "yi", "en")):
    """The rows of a named bulk run: r1 is everything but HM, hm is HM, yk is R' Yoel Kahn's chazaras (yoelchazara/, a source
    that came after r1 had begun; a queue of r1 built today holds them too), new is whatever has no transcript yet
    (`missing`), in `langs`; enhe is the English classes a second time, by the Hebrew model (`english_in_hebrew`)."""
    hm = "media.heichalapp.com"
    if run not in ("r1", "hm", "yk", "new", "enhe"):
        raise SystemExit("the run is r1 (everything but HM), hm, yk (yoelchazara), new (all that has no transcript yet) or enhe "
                         "(English classes by the Hebrew model)")
    if run == "new":
        rs = missing(langs)
    elif run == "enhe":
        rs = english_in_hebrew()
    elif run == "yk":
        rs = [r for r in rows() if r["src"] == "yk"]
    else:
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
    ap.add_argument("cmd", choices=["stats", "write", "named", "missing"])
    ap.add_argument("--run", default="r1", help="named: r1, hm, yk, new or enhe")
    ap.add_argument("--langs", default="he,yi,en", help="named --run new, missing: the languages wanted")
    ap.add_argument("out", nargs="?")
    ap.add_argument("--first", help="comma list: only these reasons, in this order")
    ap.add_argument("--hours", type=float, help="stop after this many audio hours")
    ap.add_argument("--not-host", default="", help="comma list of servers to leave out")
    a = ap.parse_args()
    if a.cmd == "named":
        with open(a.out, "wb") as f:
            f.write(gzip.compress(lines(named(a.run, tuple(a.langs.split(",")))), 9, mtime=0))
        return
    if a.cmd == "missing":
        rs = missing(tuple(a.langs.split(",")))
        stats(rs)
        old = [r for r in rs if r["had"]]
        print(f"of these, {len(old)} have a transcript by another language's model only")
        print(f"hours to transcribe, a row with two models twice: {sum((r['dur'] or 0) * len(r['models']) for r in rs) / 3600:,.0f}")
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
