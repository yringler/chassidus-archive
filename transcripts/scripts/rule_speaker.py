"""The speaker an introduction names (method `asr_intro`).

Only an introduction counts, in the first 80 words: an intro phrase (שיעור / השיעור / מאמר /
התוועדות + מאת / מפי / של / עם / ע"י; "מוסר השיעור", "מגיד השיעור"; Yiddish "א שיעור פון",
"געזאגט דורך"; English "by", "with", "presented by", "class given by", "delivered by") followed
within 2 words by a title (הרב, הרה"ח, הרה"ג, ר', רבי, Rabbi, Reb, Rav) and a name. The name is
matched against unified/data/speakers name_he and name_en, by the skeleton of the surname (the
last word of the name, textnorm.skel for Hebrew, en_skel for English) and, when the speaker's
first name is given, the first name too. A name after a memorial word (לעילוי נשמת, לנשמת, נשמת,
ע"ה, ז"ל, in memory, dedicated, לזכות, refuah) is a dedication, not the speaker, and is skipped.

Answer only when exactly one speaker matches. Tests: test_rules.py.
"""
import os
import sys
from functools import lru_cache

sys.path.insert(0, os.path.dirname(__file__))
import vocab  # noqa: E402
from rule_parsha import en_skel  # noqa: E402
from textnorm import skel, words  # noqa: E402

INTRO = {"מאת", "מפי", "ע\"י", "עי", "פון", "by", "with", "דורך"}
INTRO_PRE = {"שיעור", "השיעור", "מאמר", "התוועדות", "shiur", "class", "lecture", "farbrengen", "presented",
             "given", "delivered", "מוסר", "מגיד", "מעביר"}
TITLES = {"הרב", "הרה\"ח", "הרה\"ג", "ר'", "רבי", "הרבי", "rabbi", "reb", "rav", "harav", "הגה\"ח", "הת'", "ר"}
MEMORIAL = {"נשמת", "לנשמת", "לעילוי", "ע\"ה", "ז\"ל", "memory", "dedicated", "לזכות", "refuah", "לרפואת", "נ\"ע",
            "ע\"ה", "זצ\"ל", "honor"}
STOP = {"ר'", "ר", "הרה\"ח", "הרה\"ג", "הגה\"ח", "הרבי", "harav", "רבי", "הרב", "reb", "rabbi", "rav", "the", "שליט\"א", "שי'", "הכהן", "הלוי"}


@lru_cache(maxsize=1)
def _names():
    out = []
    for s in vocab.speakers():
        if s.get("is_person") is False:
            continue
        for name, heb in ((s.get("name_he"), True), (s.get("name_en"), False)):
            w = [x for x in words(name or "") if x not in STOP and x.lower() not in STOP]
            if len(w) >= 2:
                f = skel(w[0]) if heb else en_skel(w[0])
                l = skel(w[-1]) if heb else en_skel(w[-1])
                if len(l) >= 2:
                    out.append((f, l, heb, s["speaker_id"], name))
    return out


def find(text, max_words=80):
    toks = words(text)[:max_words]
    hits = []
    for i, t in enumerate(toks):
        if t.lower() not in INTRO and t not in INTRO_PRE:
            continue
        if t in INTRO_PRE and not (i + 1 < len(toks) and toks[i + 1] in INTRO | {"השיעור"}):
            # מוסר השיעור הרב X: the title follows the phrase
            if t not in ("מוסר", "מגיד", "מעביר"):
                continue
        if any(m in toks[max(0, i - 4):i] for m in MEMORIAL):
            continue
        for j in range(i + 1, min(len(toks), i + 4)):
            if toks[j].lower() in TITLES:
                name = [x for x in toks[j + 1:j + 5] if x.lower() not in STOP][:3]
                if len(name) >= 2:
                    hits.append((i, name))
                break
    return hits


def decide(text):
    hits = find(text)
    if not hits:
        return None
    names = _names()
    found = {}
    for i, name in hits:
        heb = any("\u05d0" <= c <= "\u05ea" for c in name[0])
        sk = [skel(x) if heb else en_skel(x) for x in name]
        for f, l, h, sid, full in names:
            if h != heb:
                continue
            # surname among the 2nd-3rd words, first name the first word
            if l in sk[1:] and (not f or f == sk[0]):
                found.setdefault(sid, (full, " ".join(name)))
    if len(found) != 1:
        return {"speaker_id": None, "candidates": sorted(found), "evidence": [" ".join(n) for _, n in hits][:3]} if found else None
    sid, (full, ev) = next(iter(found.items()))
    return {"speaker_id": sid, "name": full, "evidence": ev}
