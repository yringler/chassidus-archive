"""Which maamar a recording studies, from the opening words of its transcript (method `asr_opening`).

Candidates are the maamarim the archive knows: unified/data/pieces (kind maamar; the words of
`label_he` before any " - ") and unified/data/ext_maamarim (`opening_he`, its first 6 words),
narrowed to the row's own work when the data gives one (`work` sids; a candidate with no work
stays in). Each candidate phrase is cut to at most 6 words and needs at least 2 (a one-word
dibur, such as תקעו, needs a trigger: ד"ה, דבור המתחיל, דיבור המתחיל, מאמר, המאמר, דה,
Yiddish מיימער / מאמער, d"h, maamar, before it).

Score: the transcript's first 300 words, each word reduced to its spelling skeleton
(textnorm.skel); for every window of the phrase's length (and one word longer or shorter) the
difflib ratio of the joined skeletons; the best window is the candidate's score. A ד"ה
trigger in the 3 words before the window adds 0.05.

Decision:
- the best score must be at least MIN_SCORE, and the phrase's skeleton at least 6 letters, or 3
  with a trigger in the 3 words before the window (באתי לגני is 5);
- candidates whose phrase skeletons are the same (the same dibur said in several years) form
  one group. When the best group's runner-up from another group scores within MARGIN, no answer;
- within the group: one piece -> that piece (`high` at >= 0.92, else `medium`). Several (years):
  a Hebrew year said in the opening (textnorm.year) picks the one of that year; else the row's
  own year facet; else no piece, only `dibur` (the matched words) and the candidates.
Tests: test_rules.py.
"""
import difflib
import os
import re
import sys
from functools import lru_cache

sys.path.insert(0, os.path.dirname(__file__))
import vocab  # noqa: E402
from textnorm import skel, words, year  # noqa: E402

MIN_SCORE = 0.86
MARGIN = 0.04
TRIGGERS = {'ד"ה', "דה", "דבור", "דיבור", "מאמר", "המאמר", "מאמרים", 'd"h', "maamar", "dh", "dibur",
            "המתחיל", "בד\"ה", "מיימער", "מאמער", "מאמר'ל", "meimer", "maymer"}
EXT_WORK = {"melukat": "sefer_hamaamarim_melukat", "toras_menachem": "toras_menachem",
            "likkutei_torah": "likkutei_torah", "torah_or": "torah_or", "ayin_beis": "hemshech_ayin_beis",
            "samach_vav": "hemshech_samach_vav", "maamarei_admur_hazaken": "maamarei_admur_hazaken",
            "sefer_hamaamarim_rayatz": "sefer_hamaamarim", "kuntres_umaayan": "kuntres_umaayan",
            "toras_shmuel": "toras_shmuel"}


def _phrase(label):
    label = re.split(r"\s[-–]\s|…|\.\.\.|\(", label or "")[0]
    w = [x for x in words(label) if x not in ('ד"ה', "דה", "וגו", "כו", "גו")]
    return w[:6]


@lru_cache(maxsize=1)
def candidates():
    out = []
    for p in vocab.pieces():
        if p.get("kind") != "maamar":
            continue
        w = _phrase(p["label_he"])
        if w:
            out.append({"id": p["sid"], "piece_sid": p["sid"], "ext_key": None, "work": p.get("work"),
                        "rebbe": p.get("rebbe"), "year": p.get("year"), "words": w})
    for e in vocab.ext():
        if e.get("kind") != "maamar" or not e.get("opening_he"):
            continue
        w = _phrase(e["opening_he"])
        if w:
            out.append({"id": f"ext:{e['key']}", "piece_sid": e.get("piece_sid"), "ext_key": e["key"],
                        "work": e.get("book") or EXT_WORK.get(e["list"]), "rebbe": e.get("rebbe"),
                        "year": e.get("year"), "words": w})
    for c in out:
        c["skel"] = "".join(skel(x) for x in c["words"])
        c["skels"] = [skel(x) for x in c["words"]]
    return out


@lru_cache(maxsize=1)
def _index():
    idx = {}
    for i, c in enumerate(candidates()):
        for s in set(c["skels"]):
            if len(s) >= 2:
                idx.setdefault(s, set()).add(i)
    return idx


def _score(c, sk, toks):
    n = len(c["skels"])
    best, at = 0.0, None
    cs = set(c["skels"])
    anchors = [i for i, x in enumerate(sk) if x in cs and len(x) >= 2]
    starts = sorted({j for a in anchors for j in range(max(0, a - n), a + 1)})
    for L in {n - 1, n, n + 1}:
        if L < 1:
            continue
        for i in starts:
            win = "".join(sk[i:i + L])
            if not win or abs(len(win) - len(c["skel"])) > max(3, len(c["skel"]) // 3):
                continue
            r = difflib.SequenceMatcher(None, win, c["skel"], autojunk=False).ratio()
            if any(t in TRIGGERS for t in toks[max(0, i - 3):i]):
                r += 0.05
            if r > best:
                best, at = r, (i, L)
    return best, at


def decide(text, work=None, row_year=None, max_words=300):
    toks = words(text)[:max_words]
    sk = [skel(t) for t in toks]
    present = set(sk)
    idx = _index()
    cands = candidates()
    pool = set()
    for s in present:
        pool |= idx.get(s, set())
    works = {w.split(":", 1)[1] for w in (work or []) if w.startswith("work:")}
    scored = []
    for i in pool:
        c = cands[i]
        if works and c["work"] and c["work"] not in works and not any(c["work"].startswith(w) or w.startswith(c["work"]) for w in works):
            continue
        hits = sum(1 for s in c["skels"] if s in present and len(s) >= 2)
        if hits < min(2, len(c["skels"])) or hits < 0.5 * len(c["skels"]):
            continue
        if len(c["skels"]) == 1:
            # a one-word dibur needs a trigger right before it
            ok = any(sk[j] == c["skels"][0] and any(t in TRIGGERS for t in toks[max(0, j - 2):j]) for j in range(len(sk)))
            if not ok:
                continue
        s, at = _score(c, sk, toks)
        trig = at is not None and any(t in TRIGGERS for t in toks[max(0, at[0] - 3):at[0]])
        if len(c["skel"]) < 6 and not (trig and len(c["skel"]) >= 3):
            continue
        if s >= MIN_SCORE - MARGIN:
            scored.append((s, c, at))
    if not scored:
        return None
    scored.sort(key=lambda x: -x[0])
    best, c0, at = scored[0]
    if best < MIN_SCORE:
        return None
    group = [x for x in scored if x[1]["skel"] == c0["skel"]]
    rivals = [x for x in scored if x[1]["skel"] != c0["skel"]
              and not (x[1]["skel"].startswith(c0["skel"]) or c0["skel"].startswith(x[1]["skel"]))]
    ev = " ".join(toks[at[0]:at[0] + at[1]]) if at else ""
    out = {"dibur": " ".join(c0["words"]), "score": round(best, 3), "evidence": ev}
    if rivals and rivals[0][0] >= best - MARGIN:
        out.update({"piece_sid": None, "why": "rival", "candidates": sorted({x[1]["id"] for x in scored[:6]})})
        return out
    # the same dibur from several sources or years
    group += [x for x in scored if x not in group and (x[1]["skel"].startswith(c0["skel"]) or c0["skel"].startswith(x[1]["skel"]))
              and x[0] >= best - MARGIN]
    sids = {}
    for s, c, _ in group:
        key = c["piece_sid"] or c["id"]
        sids.setdefault(key, c)
    yrs = {c.get("year") for c in sids.values()}
    said, _ = year(toks)
    chosen = None
    if len(sids) == 1:
        chosen = next(iter(sids))
        how = "unique"
    else:
        for y, src in ((said, "year_said"), (row_year, "row_year")):
            if y:
                m = [k for k, c in sids.items() if c.get("year") == y]
                if len(m) == 1:
                    chosen, how = m[0], src
                    break
    if chosen is None:
        out.update({"piece_sid": None, "why": "years" if len(yrs) > 1 else "sources",
                    "candidates": sorted(sids)[:12], "year_said": said})
        return out
    c = sids[chosen]
    out.update({"piece_sid": c["piece_sid"], "ext_key": c["ext_key"], "how": how, "year_said": said,
                "conf": "high" if best >= 0.92 and how != "row_year" else "medium"})
    return out
