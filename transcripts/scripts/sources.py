"""Read the committed data of the other projects into one list of transcription targets.

Read-only: nothing here writes outside transcripts/. One target per recording that has audio:

  qid       "rid:<rid>" (unified recordings: HM items and otzer files),
            "yt:<key>" (ytchassidus archive_ids), "cn:<key>" (chasidut archive_ids),
            "yk:<key>" (yoelchazara archive_ids: R' Yoel Kahn's chazaras),
            "gu:<key>" / "ba:<key>" / "mg:<key>" (gurari, baras, mgourarie audio/files, uploaded),
            "dr:<key>" (archive_ids of the copied Drives and channels, DRIVES below: one code, their keys never meet),
            "zi:<key>" (zichronos recordings that have their own audio: not installments, not same_as)
  src       hm | otzer | yt | cn | yk | dr | gu | ba | mg | zi
  url       audio URL: HM chassidus/data/catalog/items audio_url; otzer otzer/data/catalog/media url;
            yoelchazara archive_ids audio_url; channel, chasidut and the copied Drives <project>/data/r2 public_url; gurari, baras,
            mgourarie audio/files public_url (R2); zichronos recordings audio_url
  dur, bytes, ext
  lang, lang_method      spoken language as the data has it now (null when none)
  title, speaker_id, genre, work, section, parsha, cal, piece, piece_method, year, part_no
  niggun    lang_apply.is_niggun(genre): a song, with no spoken language to find (owner 2026-12-22); the
            language and transcript queues leave it out (queue_build.live)

Channel and chasidut rows that are copies of an archive recording (same_as_*) or have no
audio of their own are left out: the archive row they copy is the target. The exception is a row with a
`main_method`: it holds all of the other version and more, so it is the main row (owner, 2026-12-22) and a
target, and the rows inside it carry `copy_of`, its qid. A run that hears each recording once skips those.
"""
import glob
import json
import os
import sys
from functools import lru_cache

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lang_apply import is_niggun  # noqa: E402

DRIVES = ("mayonei", "heichalmonsey", "alperowitz", "klyne", "greenwald", "kaplan", "dalfin")     # drive-sync/scripts/source_fields.py
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))


def jsonl(pattern):
    for f in sorted(glob.glob(os.path.join(ROOT, pattern))):
        with open(f, encoding="utf-8") as fh:
            for line in fh:
                if line.strip():
                    yield json.loads(line)


def _ext(url):
    tail = (url or "").rsplit("/", 1)[-1].split("?")[0]
    return tail.rsplit(".", 1)[-1].lower() if "." in tail else "mp3"


def held_by_main(src, r):
    """The qids inside a channel or chasidut row that is the main row of its cluster ([] for any other row)."""
    if src == "dr":                 # the copied Drives keep these columns in one object
        r = r.get("same_as") or {}
        if not r.get("main_method"):
            return []
        s = r["src"]
        other = {"chasidut": "cn", "yt": "yt", "gurari": "gu", "baras": "ba", "zichronos": "zi", "yoelchazara": "yk"}
        return [f"{'dr' if s in DRIVES else other.get(s, 'rid')}:{r['id']}"]
    if not r.get("main_method"):
        return []
    code = {"chasidut": "cn", "yt": "yt"}
    if src == "yk":
        also = [(r["same_as_src"], i) for i in r["same_as_ids"]] + [tuple(x) for x in r.get("same_as_also") or []]
        return [f"{code.get(s, 'rid')}:{i}" for s, i in also]
    inside = "cn" if r.get("same_as_src") == "chasidut" else "rid"
    ids = r.get("same_as_ids") if src == "yt" else r.get("same_as_rids")
    return [f"{inside}:{i}" for i in ids or []]


def hm_gone(head):
    """True when HM's own file was missing (HTTP 404) at the HEAD capture (chassidus/data/hosting/media_head):
    lid-g03 found all 90 such files still 404, so they are not worth a fetch."""
    return bool(head) and head.get("status") == 404


@lru_cache(maxsize=1)
def targets():
    out, copy_of = [], {}
    hm_items = {r["id"]: r for r in jsonl("chassidus/data/catalog/items/*.jsonl")}
    hm_head = {r["id"]: r for r in jsonl("chassidus/data/hosting/media_head/*.jsonl")}
    oz_media = {r["id"]: r for r in jsonl("otzer/data/catalog/media/*.jsonl")}
    for r in jsonl("unified/data/recordings/*.jsonl"):
        if r["src"] == "hm":
            it = hm_items.get(r["hm_item_id"]) or {}
            url = it.get("audio_url")
            head = hm_head.get(r["hm_item_id"]) or {}
            size = head.get("content_length") if head.get("status") == 200 else None
            gone = hm_gone(head)
        else:
            m = oz_media.get(r["otzer_media_id"]) or {}
            url = m.get("url")
            size = m.get("size_http") or None
            gone = False
        if not url:
            continue
        out.append({
            "qid": f"rid:{r['rid']}", "src": r["src"], "rid": r["rid"], "url": url,
            "dur": r["duration_s"], "bytes": size, "ext": _ext(url), "gone": gone,
            "lang": catalog(r, "spoken_lang")[0], "lang_method": catalog(r, "spoken_lang")[1], "site_lang": r["lang"],
            "title": r["title"], "speaker_id": r["speaker_id"], "genre": r["genre"] or [],
            "work": r["work"] or [], "section": r["section"] or [], "parsha": r["parsha"] or [],
            "cal": r["cal"] or [], "piece": [r["piece_sid"]] if r["piece_sid"] else [],
            "piece_method": r["piece_method"], "year": r["year"] or [], "series_id": r["series_id"],
            "part_no": r["part_no"],
        })
    yt_r2 = {r["key"]: r for r in jsonl("ytchassidus/data/r2/*.jsonl")}
    for r in jsonl("ytchassidus/data/archive_ids/*.jsonl"):
        held = held_by_main("yt", r)
        if r["audio_status"] != "ok" or r["key"] not in yt_r2 or (not held and (r.get("same_as_rid") or r.get("same_as_id"))):
            continue
        copy_of.update({q: f"yt:{r['key']}" for q in held})
        out.append(_side("yt", r, yt_r2[r["key"]]["public_url"], r.get("audio_bytes")))
    r2 = {r["key"]: r for r in jsonl("chasidut/data/r2/*.jsonl")}
    for r in jsonl("chasidut/data/archive_ids/*.jsonl"):
        x = r2.get(r["key"]) or {}
        held = held_by_main("cn", r)
        if r["audio_status"] != "ok" or x.get("status") != "ok" or (not held and (r.get("same_as_rid") or r.get("same_as_rids"))):
            continue
        copy_of.update({q: f"cn:{r['key']}" for q in held})
        out.append(_side("cn", r, x["public_url"], x.get("bytes")))
    for r in jsonl("yoelchazara/data/archive_ids/*.jsonl"):
        held = held_by_main("yk", r)
        if r["audio_status"] != "ok" or not r.get("audio_url") or (not held and r.get("same_as_id")):
            continue
        copy_of.update({q: f"yk:{r['key']}" for q in held})
        t = _side("yk", r, r["audio_url"], r.get("audio_bytes"))
        if not t["lang"]:  # this source's catalog column is empty where the language was set after it (owner_default: yi)
            t["lang"], t["lang_method"] = r.get("spoken_lang"), r.get("spoken_lang_method")
        out.append(t)
    for proj in DRIVES:
        at = {x["key"]: x for x in jsonl(f"{proj}/data/r2/*.jsonl")}      # where the file is in R2 (source_fields.py)
        for r in jsonl(f"{proj}/data/archive_ids/*.jsonl"):     # a tier-B same_as (partial, unclear) is a class of its own
            held = held_by_main("dr", r)
            copy_of.update({q: f"dr:{r['key']}" for q in held})
            out.append(_side("dr", r, at[r["key"]]["public_url"], r["audio_bytes"]))
    for proj, src in (("gurari", "gu"), ("baras", "ba"), ("mgourarie", "mg")):
        cat = {r["key"]: r for r in jsonl(f"{proj}/data/catalog/files/*.jsonl")}
        # mgourarie keeps the pre-audio language in catalog/language/ (its files/ rows are at the line cap)
        cat.update({k: dict(cat.get(k, {}), **v) for k, v in
                    ((r["key"], r) for r in jsonl(f"{proj}/data/catalog/language/*.jsonl"))})
        for a in jsonl(f"{proj}/data/audio/files/*.jsonl"):
            if a.get("status") != "uploaded" or not a.get("public_url"):
                continue
            c = cat.get(a["key"]) or {}
            lang, lmeth = catalog(c, "language")
            if lang and not lmeth:
                lmeth = "folder_name" if proj != "mgourarie" else "catalog"
            out.append(_bare(src, a["key"], a["public_url"], a.get("output_duration_s"), a.get("output_size_bytes"),
                             lang, lmeth if lang else None,
                             c.get("drive_path") or c.get("layout_path") or a.get("drive_path") or a.get("layout_path")))
    ztrace = {r["key"]: r for r in jsonl("zichronos/data/archive_ids/*.jsonl")}   # lang_catalog lives there
    ztr = lambda z: dict(z, **{k: v for k, v in ztrace.get(z["key"], {}).items() if k.startswith("lang_")})  # noqa: E731
    for z in jsonl("zichronos/data/recordings/*.jsonl"):
        # installments inside a full recording and same-as copies share another row's audio
        if z.get("in_n") or z.get("same_n") or not z.get("audio_url"):
            continue
        out.append(_bare("zi", z["key"], z["audio_url"], z.get("dur_sec"), z.get("audio_bytes"), *catalog(ztr(z), "lang"),
                         z.get("title")))
    for q in copy_of:                   # a longer version inside a longer one still: the longest is the target
        seen = {q}
        while copy_of[q] in copy_of and copy_of[q] not in seen:
            seen.add(copy_of[q])
            copy_of[q] = copy_of[copy_of[q]]
    for t in out:
        t["copy_of"] = copy_of.get(t["qid"])
        t["niggun"] = is_niggun(t["genre"])
    return out


def catalog(r, field, method_field=None):
    """The catalog's (pre-audio) value of a language column: `<field>_catalog` once the project applies the audio
    (lang_apply.py), else the column itself."""
    method_field = method_field or f"{field}_method"
    if f"{field}_catalog" in r:
        return r[f"{field}_catalog"] or None, r.get(f"{field}_catalog_method") or None
    return r.get(field) or None, r.get(method_field) or None


def _bare(src, key, url, dur, size, lang, lang_method, title):
    return {"qid": f"{src}:{key}", "src": src, "key": key, "url": url, "dur": dur, "bytes": size,
            "ext": _ext(url), "lang": lang, "lang_method": lang_method, "site_lang": None, "title": title,
            "speaker_id": None, "genre": [], "work": [], "section": [], "parsha": [], "cal": [], "piece": [],
            "piece_method": None, "year": [], "series_id": None, "part_no": None}


def _side(src, r, url, size):
    return {
        "qid": f"{src}:{r['key']}", "src": src, "key": r["key"], "url": url,
        "dur": r["duration_s"], "bytes": size, "ext": _ext(url),
        "lang": catalog(r, "spoken_lang")[0], "lang_method": catalog(r, "spoken_lang")[1], "site_lang": None,
        "title": None, "speaker_id": r.get("unified_speaker_id"), "genre": r["genre"] or [],
        "work": r["work"] or [], "section": r["section"] or [], "parsha": r["parsha"] or [],
        "cal": r["cal"] or [], "piece": r["piece"] or [], "piece_method": r.get("piece_method") or None,
        "year": r["year"] or [], "series_id": r.get("series_key") or None,
        "part_no": r.get("part_no"),
    }


@lru_cache(maxsize=1)
def by_qid():
    return {t["qid"]: t for t in targets()}


if __name__ == "__main__":
    import collections
    ts = targets()
    print(len(ts), collections.Counter(t["src"] for t in ts))
    print(collections.Counter((t["src"], t["lang"]) for t in ts))
