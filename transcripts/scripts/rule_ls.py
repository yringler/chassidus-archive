"""Likkutei Sichos volume and sicha from a recording's opening (method `asr_opening`).

Rule, on the first 400 words of the opening:
- volume: a volume word (חלק, חלעק, cheilek, chelek, volume, vol) followed within two words by a
  number 1-39 (digits, a Hebrew numeral, a number word, or letter names: "Lamed Beis" = 32),
  counted only when "שיחות", "sichos" or a sicha word is said within the 12 words before it, or the row is already a Likkutei Sichos row (ls_row=True);
- sicha: a sicha word (שיחה, השיחה, sicha, sichah) with a number 1-12 right after it, or an
  ordinal right before it ("the second sicha", "השיחה השניה" after);
- parsha or occasion: rule_parsha on the same text.
The piece sid is `piece:likkutei_sichos:0:v<volume>_<parsha id>[_<sicha>]` (the form in
unified/data/pieces) and is given only with a volume and a parsha; `piece_known` says whether
that sid exists in pieces/. Tests: test_rules.py.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import rule_parsha  # noqa: E402
import vocab  # noqa: E402
from textnorm import letter_run, num, skel, words  # noqa: E402

VOL_WORDS = {"חלק", "חלעק", "בחלק", "cheilek", "chelek", "chelk", "volume", "vol", "chalek", "cheleck"}
SICHA_WORDS = {"שיחה", "השיחה", "שיחא", "sicha", "sichah", "sicho"}
LS_MARK_HE = {skel("שיחות"), skel("שיחת")}
LS_MARK_EN = {"sichos", "sichot", "sichois", "sichoys"}
ORD_AFTER = {"הראשונה": 1, "השניה": 2, "השנייה": 2, "השלישית": 3, "הרביעית": 4, "החמישית": 5}


def _number(toks, j):
    v, n = letter_run(toks, j)
    if v:
        return v, n
    x = num(toks[j]) if j < len(toks) else None
    if x is not None:
        return x, 1
    return None, 0


def find(text, ls_row=False):
    toks = words(text)[:400]
    vol = sicha = None
    ev = []
    for i, t in enumerate(toks):
        if vol is None and t in VOL_WORDS:
            ctx = toks[max(0, i - 12):i]
            marked = ls_row or any(skel(c) in LS_MARK_HE or c in LS_MARK_EN or c in SICHA_WORDS for c in ctx)
            if marked:
                for j in (i + 1, i + 2):
                    v, n = _number(toks, j) if j < len(toks) else (None, 0)
                    if v and 1 <= v <= 39:
                        vol = v
                        ev.append(" ".join(toks[i:j + n]))
                        break
        if sicha is None and t in SICHA_WORDS:
            v, n = _number(toks, i + 1) if i + 1 < len(toks) else (None, 0)
            if v and 1 <= v <= 12:
                sicha = v
                ev.append(" ".join(toks[i:i + 1 + n]))
            elif i > 0 and num(toks[i - 1]) and 1 <= num(toks[i - 1]) <= 12 and not toks[i - 1].isdigit():
                sicha = num(toks[i - 1])
                ev.append(" ".join(toks[i - 1:i + 1]))
            elif i + 1 < len(toks) and toks[i + 1] in ORD_AFTER:
                sicha = ORD_AFTER[toks[i + 1]]
                ev.append(" ".join(toks[i:i + 2]))
    return vol, sicha, ev


def decide(text, ls_row=False):
    vol, sicha, ev = find(text, ls_row)
    if vol is None and sicha is None:
        return None
    p = rule_parsha.decide(text)
    parsha = p["parsha"][0] if p and p.get("parsha") else None
    sid = None
    if vol and parsha:
        sid = f"piece:likkutei_sichos:0:v{vol}_{parsha.split(':', 1)[1]}" + (f"_{sicha}" if sicha else "")
    known = {x["sid"] for x in vocab.pieces()} | {a for x in vocab.pieces() for a in x.get("alias_sids") or []}
    return {"ls_volume": vol, "ls_sicha": sicha, "parsha": parsha, "piece_sid": sid,
            "piece_known": bool(sid and sid in known), "evidence": "; ".join(ev + ([p["evidence"]] if p and p.get("evidence") else []))}
