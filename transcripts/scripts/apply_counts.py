"""Count, per target project and field, what data/lang and data/openings would fill or contradict.

    python -P transcripts/scripts/apply_counts.py      # prints the tables of docs/apply.md

Nothing is written outside transcripts/: the main session wires the fields in.
"""
import collections
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import sources  # noqa: E402

sys.path.insert(0, os.path.join(sources.ROOT, "unified", "scripts"))
import shards  # noqa: E402

PROJ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TARGET = {
    "hm": ("unified", "data/recordings `spoken_lang`, `spoken_lang_method`"),
    "otzer": ("unified", "data/recordings `spoken_lang`, `spoken_lang_method`"),
    "yt": ("ytchassidus", "data/archive_ids `spoken_lang`, `spoken_lang_method`"),
    "cn": ("chasidut", "data/archive_ids `spoken_lang`, `spoken_lang_method`"),
    "yk": ("yoelchazara", "data/archive_ids `spoken_lang`, `spoken_lang_method`"),
    "gu": ("gurari", "data/catalog/files `language` (+ a method column)"),
    "ba": ("baras", "data/catalog/files `language` (+ a method column)"),
    "dr": ("drive-sync", "the copied Drives' data/archive_ids `spoken_lang`, `spoken_lang_method`"),
    "mg": ("mgourarie", "data/catalog/files `language` (+ a method column)"),
    "zi": ("zichronos", "data/recordings `lang`, `lang_method`"),
}


def lang_table():
    rows = shards.read_shards(os.path.join(PROJ, "data", "lang"))
    durs = {t["qid"]: (t["dur"] or 0) / 3600 for t in sources.targets()}
    t = collections.defaultdict(collections.Counter)
    h = collections.defaultdict(collections.Counter)
    dis = collections.defaultdict(collections.Counter)
    for r in rows:
        c = t[r["src"]]
        c["read"] += 1
        h[r["src"]]["read"] += durs.get(r["qid"], 0)
        if not r["spoken_lang"]:
            c["open"] += 1
            h[r["src"]]["open"] += durs.get(r["qid"], 0)
            continue
        c["labelled"] += 1
        h[r["src"]]["labelled"] += durs.get(r["qid"], 0)
        c[f"lang_{r['spoken_lang']}"] += 1
        if not r["spoken_lang_catalog"]:
            c[f"fill_{r['spoken_lang_conf']}"] += 1
        elif r["agrees"]:
            c["agree"] += 1
        else:
            c["disagree"] += 1
            h[r["src"]]["disagree"] += durs.get(r["qid"], 0)
            dis[r["src"]][f"{r['spoken_lang_catalog_method']}: {r['spoken_lang_catalog']}->{r['spoken_lang']}"] += 1
    return t, dis, h


def openings_table():
    p = os.path.join(PROJ, "data", "openings")
    if not os.path.exists(os.path.join(p, "manifest.json")):
        return {}
    rows = shards.read_shards(p)
    t = collections.defaultdict(collections.Counter)
    for r in rows:
        for f, d in (("piece_sid", "data_piece"), ("ls_piece_sid", "data_piece"), ("parsha", "data_parsha"),
                     ("cal", "data_cal"), ("speaker_id", "data_speaker_id")):
            v = r.get(f)
            if not v:
                continue
            have = r.get(d)
            if not have:
                t[(r["src"], f)]["fill"] += 1
            elif (v == have) or (isinstance(have, list) and (v in have or (isinstance(v, list) and set(v) & set(have)))):
                t[(r["src"], f)]["agree"] += 1
            else:
                t[(r["src"], f)]["differ"] += 1
    return t


def main():
    t, dis, h = lang_table()
    print("| Source | Recordings read (h) | Labelled (h) | he / yi / en | Open (h) | Audio overrides catalog (h) |")
    print("|---|---|---|---|---|---|")
    tot = collections.Counter()
    for src in TARGET:
        c = t.get(src)
        if not c:
            continue
        for k in ("read", "labelled", "open", "disagree", "lang_he", "lang_yi", "lang_en"):
            tot[k] += c[k]
        for k in ("read", "labelled", "open", "disagree"):
            tot["h_" + k] += h[src][k]
        print(f"| `{src}` | {c['read']:,} ({h[src]['read']:,.0f}) | {c['labelled']:,} ({h[src]['labelled']:,.0f}) | "
              f"{c['lang_he']:,} / {c['lang_yi']:,} / {c['lang_en']:,} | {c['open']:,} ({h[src]['open']:,.0f}) | "
              f"{c['disagree']:,} ({h[src]['disagree']:,.0f}) |")
    print(f"| **all** | {tot['read']:,} ({tot['h_read']:,.0f}) | {tot['labelled']:,} ({tot['h_labelled']:,.0f}) | "
          f"{tot['lang_he']:,} / {tot['lang_yi']:,} / {tot['lang_en']:,} | {tot['open']:,} ({tot['h_open']:,.0f}) | "
          f"{tot['disagree']:,} ({tot['h_disagree']:,.0f}) |")
    print()
    print("| Source | Fills | Rows read | Fill (no language yet): high / medium | Agree | Disagree | Left open |")
    print("|---|---|---|---|---|---|---|")
    for src in TARGET:
        c = t.get(src, {})
        if not c:
            continue
        proj, field = TARGET[src]
        print(f"| `{src}` | {proj}/{field} | {c['read']:,} | {c['fill_high']:,} / {c['fill_medium']:,} | "
              f"{c['agree']:,} | {c['disagree']:,} | {c['open']:,} |")
    print()
    for src, c in dis.items():
        print(src, dict(c.most_common(12)))
    o = openings_table()
    if o:
        print()
        print("| Source | Field | Fill | Agree | Differ |")
        print("|---|---|---|---|---|")
        for (src, f), c in sorted(o.items()):
            print(f"| `{src}` | `{f}` | {c['fill']} | {c['agree']} | {c['differ']} |")


if __name__ == "__main__":
    main()
