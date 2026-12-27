"""The Jewish day an English title names: 'Yud Kislev 2022', 'Gimmel Tammuz Farbrengen', '24 Teves, 2025', 'Lag Bomer', "Tishe b'Av".

unified's title classifier reads Hebrew titles and exact English labels; an English sentence with a day inside it gives it nothing.
The month names, the letter names of numbers and the named days are unified's (unified/data/vocab/calendar.json), plus the spellings
below that Rabbi Dalfin's titles and the Drives' file names use. Used by source_fields.py (method `title_english_day`).

    english_days(title) -> [cal sid, ...] in the order the title names them, each once
    near_upload(sid, uploaded) -> the date of that day in the DAYS_AFTER days that end with the upload, else None
"""
from __future__ import annotations

import datetime
import json
import re
from pathlib import Path

CAL = json.loads((Path(__file__).resolve().parents[2] / "unified/data/vocab/calendar.json").read_text(encoding="utf-8"))
DAYS_AFTER = 14     # a farbrengen's video is put up within two weeks of its day; a later upload says nothing of the year

MONTHS = {a.lower(): m["num"] for m in CAL["months"] for a in [m["en"], *m["aliases"]] if re.fullmatch(r"[a-z0-9 ]+", a.lower())}
MONTHS.update({"tishrei": 1, "marcheshvan": 2, "tevet": 4, "menachem-av": 11, "menachem av": 11, "adar rishon": 13, "adar alef": 13,
               "adar sheni": 6, "adar beis": 6, "nissan": 7, "tamuz": 10, "tammuz": 10, "ellul": 12})
LETTERS = {**CAL["en_letters"], "gimmel": 3, "gimel": 3, "dalet": 4, "hei": 5, "vav": 6, "zayin": 7, "ches": 8, "beis": 2, "bais": 2, "bet": 2,
           "yud": 10, "yod": 10, "chof": 20, "chaf": 20, "kof": 20}
# the festivals in the spellings the titles use; a day of the month where the archive has one
NAMED = [(r"rosh ha-?shanah?", "cal:01-01"), (r"(?:y[ou]m kippur|yom kipur)", "cal:01-10"), (r"hoshana r[a]b+ah?", "cal:01-21"),
         (r"shmini atzeres", "cal:01-22"), (r"simchas torah", "cal:01-23"), (r"su[ck]+[ou]s", "cal:01-15"), (r"zos chanuk+ah?", "cal:04-02"),
         (r"chanuk+ah?", "cal:03-25"), (r"tu b['’]?i?e?[ -]?sh[e']?vat", "cal:05-15"), (r"purim katan", "cal:13-14"), (r"purim", "cal:06-14"),
         (r"ach[a]?ron sh?el pesach", "cal:07-22"), (r"shvii shel pesach", "cal:07-21"), (r"pesach sheini?", "cal:08-14"), (r"pesach", "cal:07-15"),
         (r"lag b['’]?[ao]?['’]?[ao]?mm?[eo]r", "cal:08-18"), (r"sh[a]?v[uo]+[ou]?s", "cal:09-06"), (r"tish[ae][h]? b['’]?e?['’]?av", "cal:11-09"),
         (r"tu b['’]?e?['’]?av", "cal:11-15"), (r"shabbos shuva", "cal:shabbos_shuva"), (r"shabbos nachamu", "cal:shabbos_nachamu")]

_M = "|".join(sorted(map(re.escape, MONTHS), key=len, reverse=True))
_L = "|".join(sorted(LETTERS, key=len, reverse=True))
_RX = re.compile(r"(?<![a-z0-9])(?:(?P<rc>rosh chodesh|r\"?ch) (?P<m0>" + _M + r")"
                 r"|(?P<n>\d{1,2})(?:st|nd|rd|th)?(?: of)? (?P<m1>" + _M + r")"
                 r"|(?P<l>(?:(?:" + _L + r")[ -]){1,2})(?P<m2>" + _M + r")"
                 r"|" + "|".join(f"(?P<d{i}>{rx})" for i, (rx, _s) in enumerate(NAMED)) + r")(?![a-z])", re.I)


def _letters(words):
    """'Yud Tes' 19, 'Chof Zayin' 27, 'Chai' 18; None for letters that make no number of a day ('Tes Yud')."""
    v = [LETTERS[w.lower()] for w in re.findall(r"[A-Za-z]+", words)]
    if any(a <= b for a, b in zip(v, v[1:])):
        return None
    return sum(v)


def english_days(title):
    out = []
    for m in _RX.finditer(title or ""):
        g = m.groupdict()
        if g["rc"]:
            s = f"cal:{MONTHS[g['m0'].lower()]:02d}-01"
        elif g["n"] or g["l"]:
            d, mo = (int(g["n"]), g["m1"]) if g["n"] else (_letters(g["l"]), g["m2"])
            if not d or not 1 <= d <= 30:
                continue
            s = f"cal:{MONTHS[mo.lower()]:02d}-{d:02d}"
        else:
            s = next(NAMED[i][1] for i in range(len(NAMED)) if g[f"d{i}"])
        if s not in out:
            out.append(s)
    return out


def near_upload(sid, uploaded, to_gregorian, hebrew_year):
    """(Hebrew year, date) of the day `sid` when it fell in the DAYS_AFTER days that end with the upload day, else None.
    `to_gregorian(y, m, d)` -> date and `hebrew_year(date)` -> its Hebrew year are unified's calendar."""
    m = re.fullmatch(r"cal:(\d\d)-(\d\d)", sid)
    if not m or not uploaded:
        return None
    up = datetime.date.fromisoformat(uploaded)
    y0 = hebrew_year(up)
    for y in (y0, y0 - 1):
        try:
            g = to_gregorian(y, int(m[1]), int(m[2]))
        except (ValueError, KeyError):
            continue
        if g and 0 <= (up - g).days <= DAYS_AFTER:
            return y, g
    return None
