"""Put data/lang/ and data/settled_language.jsonl on the committed tables of unified, chasidut and ytchassidus, without
a full build: only their language columns change.

    python -P transcripts/scripts/apply_committed.py

Each of these builds applies lang_apply.py at its end, so their next full build writes the same. This is for a language
round on its own: unified's build is long, and the others would also pick up whatever else changed since they last ran.
The copied Drives and yoelchazara have quick builds that change nothing else: run those instead (docs/apply.md)."""
import collections
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path[:0] = [HERE, os.path.join(ROOT, "unified", "scripts")]
import lang_apply  # noqa: E402
import shards  # noqa: E402

LANG = ("spoken_lang", "spoken_lang_method", "spoken_lang_catalog", "spoken_lang_catalog_method", "spoken_lang_held")


def path(*p):
    return os.path.join(ROOT, *p)


def small(p, change):
    with open(p, encoding="utf-8") as f:
        d = json.load(f)
    change(d)
    shards.write_small_json(p, d)


def table(folder, change):
    """Read a dataset, change it, write it as it was cut; everything but its language must be as before."""
    with open(os.path.join(folder, "manifest.json"), encoding="utf-8") as f:
        m = json.load(f)
    rows = list(shards.read_shards(folder))
    before = [{k: v for k, v in r.items() if k not in LANG + ("lang", "lang_method") or folder.endswith("recordings") and k == "lang"}
              for r in rows]
    old = [r.get("spoken_lang", r.get("lang")) for r in rows]
    change(rows)
    for r, b in zip(rows, before, strict=True):
        assert all(r[k] == v for k, v in b.items()), r
    shards.write_shards(folder, rows, m["key"], shard_rows=m["shard_rows"], built_by=m["built_by"])
    print(folder[len(ROOT) + 1:], collections.Counter((a, b) for a, r in zip(old, rows) if a != (b := r.get("spoken_lang", r.get("lang")))))
    return rows


def as_catalog(rows):
    for r in rows:
        r["spoken_lang"], r["spoken_lang_method"] = r["spoken_lang_catalog"], r["spoken_lang_catalog_method"]


def tally(rows, field, none="none"):
    return dict(sorted(collections.Counter(r[field] or none for r in rows).items()))


def unified():
    counts = {}

    def change(rows):
        as_catalog(rows)
        for src in ("hm", "otzer"):
            counts[src] = lang_apply.apply_rows([r for r in rows if r["src"] == src], src, id_field="rid", genres_of=lambda r: r["genre"])
    rows = table(path("unified", "data", "recordings"), change)

    def facts(d):
        f = {k: v for k, v in d["facts"].items() if not k.startswith("spoken_lang_audio_")}
        f.update({f"spoken_lang_audio_{s}_{k}": v for s, c in counts.items() for k, v in c.items()})
        d["facts"] = dict(sorted(f.items()))
        d["recordings_spoken_lang"] = tally([r for r in rows if r["spoken_lang"]], "spoken_lang")
    small(path("unified", "data", "summary.json"), facts)


def coverage(cov, rows):
    """The `lang` pairs of the channel's coverage table: ytchassidus/scripts/archive_ids.py summarize."""
    by = collections.defaultdict(list)
    for r in rows:
        if r["same_as_tier"] != "A" and r["audio_status"] == "ok":
            spk = r["unified_speaker_id"]
            by[str(spk) if spk is not None else "new" if r["new_speaker"] else "none"].append(r)

    def put(c, rs):
        assert c["rows"] == len(rs), (c["rows"], len(rs))
        has = [r for r in rs if r["spoken_lang"]]
        c["lang"] = [len(has), round(sum(r["duration_s"] or 0 for r in has) / 3600, 1)]
    put(cov["total"], [r for rs in by.values() for r in rs])
    for k, c in cov["by_speaker"].items():
        put(c, by.pop(k))
    put(cov["other_speakers"], [r for rs in by.values() for r in rs])


def side(project, src):
    count = collections.Counter()

    def change(rows):
        as_catalog(rows)
        count.update(lang_apply.apply_rows(rows, src, id_field="key", empty=""))
    rows = table(path(project, "data", "archive_ids"), change)
    by = collections.defaultdict(list)
    for r in rows:
        by[r["series_key"]].append(r["spoken_lang"])

    def of_rows(series):                    # chasidut/scripts/archive_ids.py rows_majority
        for s in series:
            mem = by.get(s["series_key"], [])
            top = collections.Counter(x for x in mem if x).most_common(1)
            ok = top and top[0][1] * 2 > len(mem)
            s["lang"], s["lang_method"] = (top[0][0], "rows_majority") if ok else (None, "")
    table(path(project, "data", "series"), of_rows)

    def summary(d):
        for k, v in (("spoken_lang_method_final", tally(rows, "spoken_lang_method")), ("spoken_lang", tally(rows, "spoken_lang")),
                     ("spoken_lang_audio", dict(sorted(count.items())))):
            if k in d:
                d[k] = v
        if "spoken_lang_method_final" not in d:             # the channel's build counts its methods after the audio only
            d["spoken_lang_method"] = tally(rows, "spoken_lang_method")
            coverage(d["coverage_new_recordings"], rows)
    small(path(project, "data", "archive_ids.json"), summary)


if __name__ == "__main__":
    unified()
    side("chasidut", "cn")
    side("ytchassidus", "yt")
