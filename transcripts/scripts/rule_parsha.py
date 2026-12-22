"""The parsha a recording's opening names (method `asr_opening`).

Rule: a parsha name counts only right after a trigger word: Hebrew/Yiddish פרשת, בפרשת, לפרשת,
מפרשת, שבפרשת, ובפרשת, פרשה, הפרשה, סדרה, סדרת, דסדרה; English parsha, parshas, parshat,
parashat, parasha, portion, sedra, sedrah (optionally with "of"). The name is matched within
the next three words: Hebrew by the spelling skeleton of every word (textnorm.skel), English by
the lower-cased transliteration (label_en and aliases), with a similarity of at least 0.8 or
the same consonant skeleton (en_skel: "Emeir" = "Emor") of at least 2 letters.
Two names in a row are a double parsha (ויקהל פקודי) and both count.

Decision: the parsha mentioned most; `high` when it is the only one mentioned and at least
twice, or the only one in the first 40 words; `medium` when it is the only one; when several
are named, the leader must have at least twice the next one's mentions (`medium`), else no
answer. Bare names without a trigger never count: "בראשית", "שמות", "בא", "ראה" are ordinary
words. Tests: test_rules.py.
"""
import difflib
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import vocab  # noqa: E402
from textnorm import skel, words  # noqa: E402

TRIG_HE = {"פרשת", "בפרשת", "לפרשת", "מפרשת", "שבפרשת", "ובפרשת", "פרשה", "הפרשה", "בפרשה", "סדרה", "סדרת",
           "דסדרה", "פרשיות"}
TRIG_EN = {"parsha", "parshas", "parshat", "parashat", "parasha", "parashas", "portion", "sedra", "sedrah",
           "parsh", "parshah"}


def _forms():
    out = []
    for p in vocab.parshas():
        he = {p["he"]} | {a for a in p["aliases"] if any("\u05d0" <= c <= "\u05ea" for c in a)}
        en = {p["en"]} | {a for a in p["aliases"] if not any("\u05d0" <= c <= "\u05ea" for c in a)}
        for h in he:
            w = words(h)
            w = [x for x in w if x not in ("פרשת", "מוצש", "מוצ\"ש")]
            w = [x for x in w if not (len(x) == 1 and x in "אבגד")]
            if w:
                out.append(("he", tuple(skel(x) for x in w), p["sid"]))
        for e in en:
            w = words(e.replace("-", " "))
            w = [x for x in w if x not in ("parshas", "parsha")]
            if w:
                out.append(("en", tuple(w), p["sid"]))
    # longest first, so כי תצא wins over a one-word name
    out.sort(key=lambda f: -len(f[1]))
    return out


_FORMS = None


def forms():
    global _FORMS
    if _FORMS is None:
        _FORMS = _forms()
    return _FORMS


def en_skel(s):
    """English transliteration skeleton: consonants only, h and y and w dropped, doubled letters
    single ("Emeir" and "Emor" -> "mr"; "Vayakhel" -> "vkl")."""
    out = []
    for c in s.lower():
        if c.isalpha() and c not in "aeiouhyw":
            if not out or out[-1] != c:
                out.append(c)
    return "".join(out)


def _match_at(toks, j):
    """A parsha name starting at toks[j] -> (sid, n_tokens) or (None, 0)."""
    sk = [skel(t) for t in toks]
    for lang, f, sid in forms():
        n = len(f)
        if j + n > len(toks):
            continue
        if lang == "he":
            if tuple(sk[j:j + n]) == f and all(sk[j:j + n]):
                return sid, n
            # a prefix letter glued on (ופרשת is a trigger; the name itself may carry ב/ל/ו)
            if n == 1 and len(sk[j]) > 2 and sk[j][1:] == f[0] and toks[j][0] in "בלו":
                return sid, 1
        else:
            seg = " ".join(toks[j:j + n])
            target = " ".join(f)
            if difflib.SequenceMatcher(None, seg, target).ratio() >= 0.8 and len(target) >= 3:
                return sid, n
            es, et = en_skel(seg), en_skel(target)
            if len(et) >= 2 and es == et:
                return sid, n
    return None, 0


def find(text, max_words=400):
    """All trigger + parsha mentions in the text -> [(word_index, [sids], evidence)]."""
    toks = words(text)[:max_words]
    hits = []
    i = 0
    while i < len(toks):
        t = toks[i]
        if t in TRIG_HE or t in TRIG_EN:
            j = i + 1
            if j < len(toks) and toks[j] == "of":
                j += 1
            sids = []
            k = j
            while k < min(len(toks), j + 3) and len(sids) < 2:
                sid, n = _match_at(toks, k)
                if sid:
                    sids.append(sid)
                    k += n
                else:
                    if sids:
                        break
                    k += 1
            if sids:
                hits.append((i, sids, " ".join(toks[i:k])))
                i = k
                continue
        i += 1
    return hits


def decide(text):
    hits = find(text)
    if not hits:
        return None
    cnt = {}
    first = {}
    for i, sids, ev in hits:
        key = tuple(sids)
        cnt[key] = cnt.get(key, 0) + 1
        first.setdefault(key, (i, ev))
    ranked = sorted(cnt, key=lambda k: (-cnt[k], first[k][0]))
    top = ranked[0]
    if len(ranked) == 1:
        conf = "high" if cnt[top] >= 2 or first[top][0] < 40 else "medium"
    elif cnt[top] >= 2 * cnt[ranked[1]]:
        conf = "medium"
    else:
        return {"parsha": None, "candidates": [list(k) for k in ranked], "evidence": first[top][1]}
    return {"parsha": list(top), "conf": conf, "mentions": cnt[top], "evidence": first[top][1],
            "others": [list(k) for k in ranked[1:]]}
