"""The day (calendar `cal` sid) a recording's opening names (method `asr_opening`).

Rule, on the first 400 words:
- a date: a day number 1-30 followed by a month name, optionally with ב / לחודש / of between
  them. The number is digits, a Hebrew numeral (also two bare letters such as יט, which only
  count right before a month), a number word, or English / Hebrew letter names ("Yud Tes
  Kislev", "Chaf Hey Kislev"). Month names are unified/data/vocab/calendar.json `months` (he,
  en, aliases) plus a few spellings a speech model writes (כיסלב, כסליו, kislev). -> cal:<MM>-<DD>.
- a named day: a `days` entry of calendar.json (Hebrew label or alias of 2 words or more, or an
  English alias) -> cal:<date> when it has a fixed date, else cal:<id>. One-word Hebrew names
  (פורים, חנוכה, פסח, שבועות) count only after a day word (חג, יום, ערב, מוצאי, ליל, today, the
  farbrengen of) because classes mention festivals in passing. ערב / erev before a fixed-date
  day gives the day before (ערב פסח -> cal:07-14).
Decision: dates beat named days. The date (or named day) mentioned most; `high` when it is the
only one and said twice or in the first 60 words, `medium` when it is the only one or leads the
next by 2 to 1; otherwise no answer. Tests: test_rules.py.
"""
import difflib
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import vocab  # noqa: E402
from textnorm import GEM, letter_run, num, skel, unfinal, words  # noqa: E402

EXTRA_MONTHS = {"kislev": ["כיסלב", "כסליו", "כיסליו", "kislev", "kisleiv"], "teves": ["טבס", "teiveis", "tevet"],
                "shvat": ["shevat", "shvat"], "tamuz": ["tammuz", "tamuz"], "nisan": ["nissan", "ניסן"],
                "cheshvan": ["cheshvan", "marcheshvan", "מרחשוון", "חשוון"]}
DAY_WORDS = {"חג", "יום", "ערב", "מוצאי", "ליל", "today", "יומא", "טאג", "hayom", "היום", "of"}


def _months():
    out = []
    for m in vocab.calendar()["months"]:
        names = {m["he"], m["en"].lower(), *m["aliases"], *EXTRA_MONTHS.get(m["id"], [])}
        for n in names:
            w = words(n)
            if w:
                out.append((tuple(w), m["num"]))
    out.sort(key=lambda x: -len(x[0]))
    return out


def _days():
    out = []
    for d in vocab.calendar()["days"]:
        sid = f"cal:{d['date']}" if d.get("date") else f"cal:{d['id']}"
        for n in {d["he"], d["en"].lower(), *d["aliases"]}:
            w = words(n)
            if w:
                heb = any("\u05d0" <= c <= "\u05ea" for c in n)
                out.append((tuple(w), sid, heb))
    out.sort(key=lambda x: -len(x[0]))
    return out


_M = _D = None


def _month_at(toks, j):
    global _M
    _M = _M or _months()
    for f, mnum in _M:
        n = len(f)
        seg = toks[j:j + n]
        if len(seg) < n:
            continue
        if any("\u05d0" <= c <= "\u05ea" for c in f[0]):
            if [skel(x) for x in seg] == [skel(x) for x in f]:
                return mnum, n
        elif " ".join(seg) == " ".join(f) or (len(f[0]) >= 4 and difflib.SequenceMatcher(None, " ".join(seg), " ".join(f)).ratio() >= 0.85):
            return mnum, n
    return None, 0


def _bare_letters(t):
    """Two or three bare Hebrew letters read as a numeral (יט -> 19), only used before a month."""
    t = unfinal(t)
    if 1 <= len(t) <= 3 and all(c in GEM for c in t):
        vals = [GEM[c] for c in t]
        if all(a >= b for a, b in zip(vals, vals[1:])):
            return sum(vals)
    return None


def find(text):
    toks = words(text)[:400]
    dates, named = [], []
    i = -1
    while i + 1 < len(toks):
        i += 1
        # date: number then month
        v, n = letter_run(toks, i)
        if not v:
            x = num(toks[i])
            v, n = (x, 1) if x is not None else (_bare_letters(toks[i]), 1)
        if v and 1 <= v <= 30:
            j = i + n
            if j < len(toks) and toks[j] in ("ב", "לחודש", "of", "בחודש"):
                j += 1
            m, k = _month_at(toks, j) if j < len(toks) else (None, 0)
            if m:
                dates.append((i, f"cal:{m:02d}-{v:02d}", " ".join(toks[i:j + k])))
                i = j + k - 1
    global _D
    _D = _D or _days()
    for i in range(len(toks)):
        for f, sid, heb in _D:
            n = len(f)
            if tuple(toks[i:i + n]) == f or (heb and [skel(x) for x in toks[i:i + n]] == [skel(x) for x in f]):
                if heb and n == 1 and not (i > 0 and toks[i - 1] in DAY_WORDS):
                    continue
                if not heb and n == 1 and not (i > 0 and toks[i - 1] in DAY_WORDS):
                    continue
                if i > 0 and toks[i - 1] in ("ערב", "erev"):
                    # the eve: the day before a fixed date; a named day with no date is skipped
                    if not sid[4:6].isdigit() or sid.endswith("-01"):
                        break
                    sid = f"{sid[:-2]}{int(sid[-2:]) - 1:02d}"
                named.append((i, sid, " ".join(toks[max(0, i - 1):i + n])))
                break
    return dates, named


def _pick(hits, early):
    cnt, first = {}, {}
    for i, sid, ev in hits:
        cnt[sid] = cnt.get(sid, 0) + 1
        first.setdefault(sid, (i, ev))
    ranked = sorted(cnt, key=lambda s: (-cnt[s], first[s][0]))
    top = ranked[0]
    if len(ranked) == 1:
        conf = "high" if cnt[top] >= 2 or first[top][0] < early else "medium"
    elif cnt[top] >= 2 * cnt[ranked[1]]:
        conf = "medium"
    else:
        return {"cal": None, "candidates": ranked, "evidence": first[top][1]}
    return {"cal": top, "conf": conf, "mentions": cnt[top], "evidence": first[top][1], "others": ranked[1:]}


def decide(text):
    dates, named = find(text)
    if dates:
        r = _pick(dates, 60)
        r["kind"] = "date"
        return r
    if named:
        r = _pick(named, 60)
        r["kind"] = "named_day"
        return r
    return None
