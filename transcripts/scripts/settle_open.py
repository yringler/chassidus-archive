"""The language of the recordings nothing else gave one: transcripts/data/settled_language.jsonl.

    python -P transcripts/scripts/settle_open.py            # needs the network (reads the transcripts in R2)
    python -P transcripts/scripts/settle_open.py --check    # measure the rules on recordings with a known language

Owner, 2026-12-30: every class has a language; only a niggun has none. lang_apply.py leaves a recording open where the
source, the audio detectors and the two-model rule (vast/settle_lang.py) all say nothing. This takes each open one in turn
(first that answers; docs/language.md "Settled"):

  hand       data/settled_hand.json: excerpts read one by one                                     method transcript_excerpts
             (a row there with `replace` corrects a label the detectors gave; `method` where it is not a reading)
  song       a farbrengen's track whose title says it is singing (SONG)                           none_niggun
  words      the words and confidence of its full transcripts (from_words)                        transcript_words
  copy       the recording it is a copy of has a language                                        same_recording
  estimate   the detectors' votes, weighed against the language of the rest of its series, else
             of its teacher's other recordings (estimate)                                         audio_and_teacher
             the same with no votes                                                               teacher_language

The first three are readings of the recording. The last three are ESTIMATES (lang_apply.ESTIMATES): any reading replaces
them, and the transcription queue still counts those recordings as open. A row stays here only while it is open, so run
this after new transcripts or a new source; what it cannot answer it lists (and the sites' verify fails on, if they can be played)."""
import collections
import concurrent.futures
import gzip
import json
import math
import os
import re
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "vast")]
import lang_apply  # noqa: E402
import rule_lang as RL  # noqa: E402
import settle_lang as SL  # noqa: E402
import sources  # noqa: E402

DATA = os.path.join(sources.ROOT, "transcripts", "data")
CACHE = os.path.join(sources.ROOT, "transcripts", "raw", "settle")
HOST = "https://chassidus.torahlearningtools.com/"
LANGS = ("he", "yi", "en")
SONG = re.compile("ניגון|ניגונ|נייגון|ריקודים|ברכת המזון")
# Yiddish words as the Hebrew model spells them when it hears Yiddish
YI_IN_HE = (RL.YI_WORDS - {"די", "מיר", "צו", "אן", "דו", "אים", "ער"}) | {
    "דוס", "דס", "אוז", "פונדר", "זוגט", "זוגן", "הוט", "הובן", "קיין", "אונזן", "ניסט", "דעמולט", "עפעס", "וועלן", "גייט",
    "מאכט", "יידן", "אידן", "זענען", "האבן", "וועלט", "איין", "ווי", "וויל", "גיט", "אליין", "אלע", "דורך", "דא", "ווערט", "און"}


# ---- the words of a full transcript

def features(doc):
    """What from_words reads: words, rates per 100 of spoken Hebrew, Yiddish and English words, the share of 30 s chunks that
    are spoken Hebrew, the mean log-prob, the chunks of 8 words or more."""
    text = " ".join(s[2] for s in doc["segments"])
    lp = [s[3] for s in doc["segments"] if s[3] is not None]
    ch = [c for c in SL.chunks(doc) if len(c["text"].split()) >= 8]
    return {"he": SL.rate(text, SL.HE_SPOKEN)[0], "yi": SL.rate(text, YI_IN_HE)[0], "en": RL.fw_rates(text)[1]["en"],
            "share": sum(SL.rate(c["text"], SL.HE_SPOKEN)[0] >= 12 for c in ch) / max(1, len(ch)),
            "lp": sum(lp) / len(lp) if lp else -9.0, "chunks": len(ch)}


def from_words(f):
    """{model language: features} -> (language, confidence) or None. The Hebrew model writes fluent spoken Hebrew, and is sure
    of it, only when it hears Hebrew; on Yiddish it is unsure and its text has few everyday Hebrew words."""
    h, y = f.get("he"), f.get("yi")
    if y and y["en"] >= 15 and h and h["en"] >= 8:
        return "en", "medium"
    if h and h["chunks"] >= 6 and h["en"] < 5 and not (y and y["lp"] > h["lp"] + 0.02):
        if h["lp"] >= -0.30 and h["he"] >= 12 and h["share"] >= 0.5 and h["yi"] <= 0.3:
            return "he", "high"
        if h["lp"] >= -0.45 and h["he"] >= 15.5 and h["share"] >= 0.65 and h["yi"] <= 0.1:
            return "he", "medium"
    if y and y["chunks"] >= 6 and y["yi"] >= 20 and y["en"] < 5 and (not h or y["lp"] >= h["lp"] + 0.04):
        return "yi", "high" if h else "medium"
    if h and not y and h["chunks"] >= 6 and h["lp"] <= -0.33 and h["yi"] >= 0.8 and h["en"] < 5:
        return "yi", "medium"        # heard by the Hebrew model alone: unsure, with Yiddish words among its Hebrew
    return None


def transcripts():
    """{qid: {model language: r2_key}} of the full transcripts in R2."""
    out = collections.defaultdict(dict)
    for r in sources.jsonl("transcripts/data/files/*/*.jsonl"):
        if not r["partial"] and r["uploaded"]:
            out[r["qid"]][r["lang"]] = r["r2_key"]
    return out


def read(key):
    path = os.path.join(CACHE, key.replace("/", "_"))
    if not os.path.exists(path):
        req = urllib.request.Request(HOST + key, headers={"User-Agent": "transcripts/settle_open"})
        with urllib.request.urlopen(req, timeout=60) as r:
            data = r.read()
        os.makedirs(CACHE, exist_ok=True)
        with open(path + ".part", "wb") as f:
            f.write(data)
        os.replace(path + ".part", path)
    with open(path, "rb") as f:
        data = f.read()
    return json.loads(gzip.decompress(data) if data[:2] == b"\x1f\x8b" else data)


def read_all(keys):
    with concurrent.futures.ThreadPoolExecutor(12) as ex:
        for _ in ex.map(read, keys):
            pass


# ---- the detectors' votes against the series and the teacher

# P(score | Hebrew) / P(score | Yiddish) on the 1,251 recordings the detectors left open and the two-model rule settled
RATIO = ((-1, 0.034), (0, 2.1), (1, 1.2), (2, 6.7), (99, 26.6))


def score(r):
    """The votes for Hebrew less those for Yiddish, of a data/lang/ row the detectors left open; with the tie-break's."""
    v = collections.Counter(w[1] for w in (r["windows"] or []) + (r["windows_v3"] or []) if w[1])
    s, t = v["he"] - v["yi"], r["tiebreak"] or {}
    if t.get("lp_he_minus_yi") is not None:
        s += max(-3, min(3, t["lp_he_minus_yi"] / 0.05))
        s += -1.5 if t["yi_rate"] >= RL.YI_RATE else 1.5 if t["yi_rate"] < 12 else 0
    return s, v["en"]


def estimate(prior, votes=None):
    """prior: Counter of the languages of the same series or teacher; votes: score() or None -> (language, probability)."""
    p = {k: math.log(prior[k] + 0.5) for k in LANGS}
    if votes:
        s, en = votes
        p["he"] += math.log(next(x for top, x in RATIO if round(s) <= top))
        p["en"] += math.log(18) if en >= 2 else math.log(0.3) if en == 0 else 0
    z = sum(math.exp(v) for v in p.values())
    best = max(LANGS, key=p.get)
    return best, math.exp(p[best]) / z


# ---- the recordings

def rows():
    """Every recording of the sources with a spoken-language field: {qid, lang, method, speaker, series, copy, title, genre}."""
    for r in sources.jsonl("unified/data/recordings/*.jsonl"):
        yield {"qid": f"rid:{r['rid']}", "lang": r["spoken_lang"], "method": r["spoken_lang_method"], "speaker": r["speaker_id"],
               "library": r["lang"] if r["src"] == "hm" else None, "series": r["series_id"], "copy": None, "title": r["title"] or "", "genre": r["genre"] or []}
    for src, proj in [("cn", "chasidut"), ("yt", "ytchassidus")] + [("dr", d) for d in sources.DRIVES]:
        for r in sources.jsonl(f"{proj}/data/archive_ids/*.jsonl"):
            same = r.get("same_as") if src == "dr" else r
            copy = None
            if not same or (same.get("tier") or same.get("same_as_tier")) != "A":
                same = None
            if same and same.get("same_as_rid"):
                copy = f"rid:{same['same_as_rid']}"
            elif src == "dr" and same:
                s = same["src"]
                other = {"chasidut": "cn", "yt": "yt", "gurari": "gu", "baras": "ba", "zichronos": "zi", "yoelchazara": "yk"}
                copy = f"{'dr' if s in sources.DRIVES else other.get(s, 'rid')}:{same['id']}"
            elif same and same.get("same_as_id"):
                copy = f"{'cn' if same.get('same_as_src') == 'chasidut' else 'rid'}:{same['same_as_id']}"
            yield {"qid": f"{src}:{r['key']}", "lang": r["spoken_lang"], "method": r["spoken_lang_method"],
                   "speaker": r["unified_speaker_id"], "series": f"{proj}|{r['series_key']}" if r["series_key"] else None,
                   "copy": copy, "title": r.get("title") or "", "genre": r["genre"] or []}


def is_open(r):
    """No reading, no source label: what this script answers (its own earlier answers are taken afresh)."""
    m = r["method"]
    if m == lang_apply.NIGGUN_METHOD:
        return not lang_apply.is_niggun(r["genre"])         # a song this script named
    return not r["lang"] or m in lang_apply.SETTLED


def prior_of(r, by):
    """(languages the recording is weighed against, what they are): its series, else its teacher, 3 recordings or more.
    A teacher with classes in both of HM's libraries is weighed by the library this one is filed in: R' Oster's classes in
    the Yiddish library are all Yiddish, though most of his recordings are English."""
    if r["series"] and by["series", r["series"]].total() >= 3:
        return by["series", r["series"]], "series"
    lib = r.get("library")
    if r["speaker"] is not None and lib and by["library", r["speaker"], lib].total() >= 3:
        return by["library", r["speaker"], lib], f"teacher in HM's {lib} library"
    return by["speaker", r["speaker"]] if r["speaker"] is not None else collections.Counter(), "teacher"


def settle(todo, all_rows, hand):
    lid = {r["qid"]: r for r in sources.jsonl("transcripts/data/lang/*.jsonl")}
    texts = transcripts()
    known = {r["qid"]: r["lang"] for r in all_rows if r["lang"] and not is_open(r)}
    by = collections.defaultdict(collections.Counter)
    for r in all_rows:
        if r["qid"] in known:
            by["series", r["series"]][r["lang"]] += 1
            by["speaker", r["speaker"]][r["lang"]] += 1
            by["library", r["speaker"], r.get("library")][r["lang"]] += 1
    read_all([k for r in todo if r["qid"] not in hand for k in texts.get(r["qid"], {}).values()])
    out, open_ = [], []
    for r in todo:
        q, ans = r["qid"], None
        if q in hand:
            h = hand[q]
            ans = (h["lang"], lang_apply.NIGGUN_METHOD if h["lang"] is None else h.get("method", "transcript_excerpts"), h["conf"],
                   h.get("note"))
        elif "genre:farbrengen" in r["genre"] and "genre:rebbe_voice" not in r["genre"] and SONG.search(r["title"]):
            ans = (None, lang_apply.NIGGUN_METHOD, "high", "title")
        if not ans and q in texts:
            w = from_words({k: features(read(v)) for k, v in texts[q].items()})
            ans = w and (w[0], "transcript_words", w[1], None)
        if not ans and r["copy"] in known:
            ans = (known[r["copy"]], "same_recording", "high", r["copy"])
        if not ans:
            votes = score(lid[q]) if q in lid and lid[q]["windows"] else None
            prior, why = prior_of(r, by)
            if prior or votes:
                lang, p = estimate(prior or collections.Counter(), votes)
                n = " ".join(f"{k}:{prior[k]}" for k in LANGS if prior and prior[k])
                ans = (lang, "audio_and_teacher" if votes else "teacher_language", "medium" if p >= 0.9 else "low", f"{why} {n}".strip())
        if ans:
            out.append({"qid": q, "spoken_lang": ans[0], "method": ans[1], "conf": ans[2], "note": ans[3],
                        **({"replace": True} if hand.get(q, {}).get("replace") else {})})
        else:
            open_.append(r)
    return out, open_


def check():
    """The rules against recordings settled another way; prints how often each agrees."""
    pairs = {r["qid"]: r["spoken_lang"] for r in sources.jsonl("transcripts/data/pair_language.jsonl")
             if r.get("qid") and r["spoken_lang"]}
    lid = {r["qid"]: r for r in sources.jsonl("transcripts/data/lang/*.jsonl")}
    all_rows = list(rows())
    by, at = collections.defaultdict(collections.Counter), {}
    for r in all_rows:
        at[r["qid"]] = r
        if r["lang"] and r["method"] not in lang_apply.ESTIMATES:
            by["series", r["series"]][r["lang"]] += 1
            by["speaker", r["speaker"]][r["lang"]] += 1
    for use in ("votes and teacher", "teacher alone"):
        got = collections.Counter()
        for q, true in pairs.items():
            r = at.get(q)
            if not r or not r["lang"] or q not in lid or not lid[q]["windows"]:
                continue
            prior = by["series", r["series"]] - collections.Counter([r["lang"]]) if r["series"] else collections.Counter()
            if sum(prior.values()) < 3:
                prior = by["speaker", r["speaker"]] - collections.Counter([r["lang"]])
            lang, p = estimate(prior, score(lid[q]) if use[0] == "v" else None)
            got["medium" if p >= 0.9 else "low", true, lang] += 1
        print(use, dict(sorted(got.items())))


def main():
    if sys.argv[1:] == ["--check"]:
        return check()
    with open(os.path.join(DATA, "settled_hand.json"), encoding="utf-8") as f:
        hand = {h["qid"]: h for h in json.load(f)["rows"]}
    all_rows = list(rows())
    out, open_ = settle([r for r in all_rows if is_open(r) or hand.get(r["qid"], {}).get("replace")], all_rows, hand)
    with open(os.path.join(DATA, "settled_language.jsonl"), "w", encoding="utf-8", newline="\n") as f:
        for r in sorted(out, key=lambda r: (r["qid"].split(":")[0], int(r["qid"].split(":")[1]))):
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(len(out), "settled:", dict(collections.Counter((r["method"], r["spoken_lang"], r["conf"]) for r in out)))
    print(len(open_), "still open:", [(r["qid"], r["title"][:40]) for r in open_])


if __name__ == "__main__":
    main()
