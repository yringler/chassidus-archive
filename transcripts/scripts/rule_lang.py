"""Spoken language of a recording from its LID clips and its opening transcripts.

One rule, two methods (the value of `spoken_lang_method`: `audio_lid`, `audio_tiebreak`):

audio_lid  The kernel's 3 windows of 30 s (at 15/50/85% of the file; the first runs used
           20/50/80%), each read by SpeechBrain VoxLingua107 ECAPA and by Whisper's
           detect_language. Both are folded to he / yi / en (ECAPA's Hebrew label is `iw`; German,
           Dutch, Luxembourgish and Afrikaans count as Yiddish: no recording here is in them, and
           both models hear Yiddish as them). clip_lang() gives each window a vote; the row is
           labelled when at least 2 windows vote and every vote is the same language. Windows
           that vote different languages set `mixed`.
audio_tiebreak  (function asr_text) The tie-break, used only when audio_lid leaves the row open: 60 s from the middle of
           the file (or the opening) transcribed by both the Hebrew and the Yiddish model;
           English function words in either transcript, the gap of their mean log-probabilities,
           and the Yiddish function-word rate of the Yiddish model's transcript (asr_text()).

Confidence: `high` (3 of 3 clips, or asr_text with both signals agreeing), `medium` (2 of 3).
The thresholds were set on the pass-0 calibration rows (docs/bakeoff.md).
Run `python -P transcripts/scripts/test_rule_lang.py` for the tests.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from textnorm import words  # noqa: E402

FOLD = {"iw": "he", "de": "yi", "nl": "yi", "lb": "yi", "af": "yi", "yi": "yi", "he": "he", "en": "en"}
CLIP_MIN = 0.5
TE, TH, TY = 0.9, 0.7, 0.6   # Whisper English, Whisper Hebrew, ECAPA Yiddish/Hebrew (clip_lang)
YI_WORDS = {"איז", "דאס", "נישט", "ניט", "מען", "אויף", "פון", "זיך", "וואס", "דער", "זיי", "האט", "געווען",
            "ווען", "מיט", "אויך", "נאך", "נאר", "ביי", "אונז", "מיר", "זייער", "וועט", "דארף", "קען", "דאך",
            "אזוי", "וויבאלד", "ווייל", "אבער", "וועלכער", "וועלכע", "זאגט", "זאג", "אן", "אים", "איר", "גאר",
            "זאך", "דעם", "ער", "דו", "עס", "געזאגט", "מענטש", "וועגן", "צו", "די"}
HE_WORDS = {"של", "זה", "הזה", "זאת", "הזאת", "אנחנו", "אתם", "גם", "אבל", "יותר", "כלומר", "בעצם", "שזה",
            "וזה", "שאנחנו", "אומר", "אומרת", "היא", "הוא", "צריך", "רוצה", "יודע", "בדיוק", "עכשיו", "כאן",
            "פה", "איך", "למה", "כמו", "אותו", "אותה", "שלו", "שלנו", "שהוא", "היום", "מאוד"}
EN_WORDS = {"the", "and", "is", "of", "that", "to", "a", "in", "it", "we", "he", "this", "you", "what"}
FW_MIN_WORDS = 40       # a transcript shorter than this says nothing
EN_RATE = 10.0          # English function words per 100 in the he or yi model's transcript
YI_RATE = 20.0          # Yiddish function words per 100 in the yi model's transcript
LP_HE, LP_YI = 0.05, 0.04   # mean log-prob gap (he model minus yi model) for he / for yi
LP_MARGIN = 0.05        # (bake-off table: the log-prob gap alone)


def fold_probs(p):
    out = {"he": 0.0, "yi": 0.0, "en": 0.0}
    for k, v in (p or {}).items():
        if k in FOLD:
            out[FOLD[k]] += v
    return out


def clip_vote(p, floor=CLIP_MIN):
    """One classifier alone (used by the bake-off tables)."""
    f = fold_probs(p)
    lang = max(f, key=f.get)
    return (lang, round(f[lang], 3)) if f[lang] >= floor else (None, round(f[lang], 3))


def clip_lang(c, te=TE, th=TH, ty=TY):
    """One window's language from both classifiers (calibrated on pass 0, docs/bakeoff.md):
    Whisper English >= te -> en; Whisper Hebrew >= th -> he; ECAPA Yiddish >= ty while Whisper
    Hebrew < 0.5 -> yi; ECAPA Hebrew >= ty while Whisper Hebrew >= 0.3 -> he; else no vote.
    Without a Whisper reading the ECAPA conditions stand alone. Returns (lang, confidence),
    the confidence being the probability that decided it."""
    e = fold_probs(c["ecapa"]["p"]) if "ecapa" in c else None
    w = fold_probs(c["whisper"]["p"]) if "whisper" in c else None
    if w and w["en"] >= te:
        return "en", round(w["en"], 3)
    if w and w["he"] >= th:
        return "he", round(w["he"], 3)
    if e:
        if e["yi"] >= ty and (w is None or w["he"] < 0.5):
            return "yi", round(e["yi"], 3)
        if e["he"] >= ty and (w is None or w["he"] >= 0.3):
            return "he", round(e["he"], 3)
    return None, None


def audio_lid(lid, **kw):
    """lid: the kernel's list of windows. Returns (lang, confidence, windows, mixed):
    lang when every window that votes votes the same and at least 2 vote; confidence `high` with
    3 votes, `medium` with 2; windows [[start_s, lang, p], ...]; mixed when 2 windows vote
    different languages."""
    wins = []
    for c in lid or []:
        lang, p = clip_lang(c, **kw)
        wins.append([c.get("t"), lang, p])
    votes = [w[1] for w in wins if w[1]]
    mixed = len(set(votes)) > 1
    if votes:
        best = max(set(votes), key=votes.count)
        if votes.count(best) >= 2 and not mixed:
            return best, ("high" if len(votes) >= 3 else "medium"), wins, False
    return None, None, wins, mixed


def fw_rates(text):
    w = words(text)
    if not w:
        return 0, {"yi": 0.0, "he": 0.0, "en": 0.0}
    n = len(w)
    return n, {"yi": 100.0 * sum(x in YI_WORDS for x in w) / n,
               "he": 100.0 * sum(x in HE_WORDS for x in w) / n,
               "en": 100.0 * sum(x in EN_WORDS for x in w) / n}


def asr_text(asr):
    """asr: the kernel's transcripts of one window by the Hebrew and the Yiddish model (and maybe
    the English one, which is not read: it writes English for any audio). Returns
    (lang, conf, evidence):
    - en when the Hebrew or the Yiddish model's transcript has at least EN_RATE English function
      words per 100 (both write English when they hear it);
    - else he when the Hebrew model is the more confident by at least LP_HE (mean log-prob,
      Hebrew minus Yiddish) and the Yiddish model's transcript has fewer than YI_RATE Yiddish
      function words per 100; yi when the Yiddish model is the more confident by at least LP_YI
      and its transcript has at least YI_RATE.
    Both transcripts need FW_MIN_WORDS words. conf `high` when the log-prob gap is at least 0.15,
    else `medium`."""
    ev = {}
    by = {a["model"]: a for a in asr or [] if a.get("text") is not None}
    h, y = by.get("he-turbo"), by.get("yi-turbo")
    if not h or not y:
        return None, None, ev
    nh, rh = fw_rates(h["text"])
    ny, ry = fw_rates(y["text"])
    ev.update({"words": [nh, ny], "en_rate": round(max(rh["en"], ry["en"]), 1), "yi_rate": round(ry["yi"], 1)})
    if min(nh, ny) < FW_MIN_WORDS or h.get("avg_logprob") is None or y.get("avg_logprob") is None:
        return None, None, ev
    gap = h["avg_logprob"] - y["avg_logprob"]
    ev["lp_he_minus_yi"] = round(gap, 3)
    if max(rh["en"], ry["en"]) >= EN_RATE:
        return "en", "medium", ev
    if gap >= LP_HE and ry["yi"] < YI_RATE:
        return "he", ("high" if gap >= 0.15 else "medium"), ev
    if gap <= -LP_YI and ry["yi"] >= YI_RATE:
        return "yi", ("high" if gap <= -0.15 else "medium"), ev
    return None, None, ev


V3_MIN = 0.5   # Whisper large-v3 alone: a window votes its top language (folded) at p >= 0.5


def v3_lid(lid3):
    """The third vote (from 2026-12-22, docs/language.md): Whisper large-v3's detect_language on
    the same windows. Labelled when at least 2 windows vote (p >= V3_MIN) and all votes agree.
    Returns (lang, conf, windows [[t, lang, p], ...])."""
    wins = []
    for c in lid3 or []:
        w = c.get("whisper")
        if not w:
            continue
        lang, p = clip_vote(w["p"], V3_MIN)
        wins.append([c.get("t"), lang, p])
    votes = [w[1] for w in wins if w[1]]
    if len(votes) >= 2 and len(set(votes)) == 1:
        return votes[0], ("high" if len(votes) >= 3 else "medium"), wins
    return None, None, wins


def decide(rec):
    """A merged output row -> {"spoken_lang", "spoken_lang_method", "spoken_lang_conf", "windows",
    "windows_v3", "mixed", "evidence"}.

    1. audio_lid (ECAPA + Whisper turbo/small windows) labels the row, unless Whisper large-v3
       (when it was run) labels it otherwise and the tie-break does not back audio_lid: then the
       tie-break's label if it equals large-v3's, else open.
    2. Otherwise the tie-break (asr_text on the he and yi transcripts), unless large-v3 labels
       the row otherwise (then open).
    3. Otherwise large-v3 alone (`audio_lid_v3`), except a Hebrew label when the tie-break's
       Yiddish transcript has >= YI_RATE Yiddish function words per 100.
    Rule chosen on the 409 rows of the cal2 run (docs/language.md)."""
    lang, conf, wins, mixed = audio_lid(rec.get("lid"))
    v3, v3conf, wins3 = v3_lid(rec.get("lid3"))
    tb, tbconf, ev = asr_text(rec.get("asr") or [])
    out = {"windows": wins, "windows_v3": wins3 or None, "mixed": mixed, "evidence": ev}

    def res(l, m, c):
        return {"spoken_lang": l, "spoken_lang_method": m, "spoken_lang_conf": c, **out}
    if lang:
        if v3 and v3 != lang and tb != lang:
            return res(tb, "audio_tiebreak", tbconf) if tb == v3 else res(None, None, None)
        return res(lang, "audio_lid", conf)
    if tb:
        return res(None, None, None) if (v3 and v3 != tb) else res(tb, "audio_tiebreak", tbconf)
    if v3:
        # large-v3 hears the Lashon Kodesh a Yiddish class quotes as Hebrew: not when the Yiddish
        # model's tie-break transcript is Yiddish by its function words
        if v3 == "he" and (ev.get("yi_rate") or 0) >= YI_RATE:
            return res(None, None, None)
        return res(v3, "audio_lid_v3", v3conf)
    return res(None, None, None)
