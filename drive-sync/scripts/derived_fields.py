"""Derived catalog columns of the Drive teacher catalogs (gurari, baras): facts the sites need that the Drive gives
only as text in a file or folder name. Shared by gurari/scripts/build_catalog.py and baras/scripts/build_catalog.py,
which call file_fields() and series_fields() after the overrides, so a corrected source column is what is parsed.

The rule (owner's, AGENTS.md "Data first"): sites read fields, never parse text. Each derivation here is the one
place its rule lives; each writes a *_method column naming its source, so a reader of the data can tell a value
read off a name from one that was not set. Documented in gurari/data/README.md and baras/data/README.md
("Derived columns"); tested by drive-sync/tests/test_derived_fields.py.

files (one row per Drive file):
  class_date        ISO date the class was given: `recorded_date` (a recorder's timestamp in the file name),
                    else the Gregorian day of a full `hebrew_date` ('11 Nissan 5782' -> 2022-04-12); "" otherwise
  class_time        'HH:MM' the recorder's timestamp gives (the recorder's local clock); "" otherwise
  class_date_method 'file_name' (recorder timestamp) | 'hebrew_date' (converted from hebrew_date) | ""
series (one row per folder that holds files):
  series_name       the folder's own name (`series`) with a leading sort number 'N. ' dropped
  series_no         that sort number ('5. ביום השמיני תרס"ו' -> 5); null when the name has none
  series_no_method  'folder_name' when series_no is set, else ""
  book_dibur        `book` without a trailing Hebrew year ('באתי לגני תשי"א' -> 'באתי לגני'); `book` when it has none
  book_year         that year as an integer (5711); null when `book` does not end in one
  book_year_he      the year as written in `book` ('תשי"א'); "" when none
  book_year_method  'book_name' when book_year is set, else ""
  series_has_book   true when series_name contains `book` (quotes and spaces unified, a leading ד"ה dropped from the
                    book): the folder name already says the work; null when there is no book
  series_is_book    true when series_name, a leading ד"ה dropped, is the book itself; null when there is no book
Stdlib only. Pure functions; no I/O.
"""
from __future__ import annotations

import re
from datetime import date

# ---------------------------------------------------------------- Hebrew calendar
# Fixed-day arithmetic (Reingold & Dershowitz, "Calendrical Calculations"): R.D. 1 = 1 January 1 (proleptic
# Gregorian), which is Python's date ordinal. Months are numbered from Nisan (1) to Adar (12) and Adar II (13);
# the year starts at Tishrei (7).
HEBREW_EPOCH = -1373427   # R.D. of 1 Tishrei AM 1


def _leap(y: int) -> bool:
    return (7 * y + 1) % 19 < 7


def _elapsed(y: int) -> int:
    months = (235 * y - 234) // 19
    parts = 12084 + 13753 * months
    day = 29 * months + parts // 25920
    return day + 1 if (3 * (day + 1)) % 7 < 3 else day


def _new_year(y: int) -> int:
    ny0, ny1, ny2 = _elapsed(y - 1), _elapsed(y), _elapsed(y + 1)
    corr = 2 if ny2 - ny1 == 356 else 1 if ny1 - ny0 == 382 else 0
    return HEBREW_EPOCH + ny1 + corr


def _month_days(m: int, y: int) -> int:
    length = _new_year(y + 1) - _new_year(y)
    if m in (2, 4, 6, 10, 13) or (m == 12 and not _leap(y)):
        return 29
    if m == 8 and length not in (355, 385):     # Cheshvan is long only in a complete year
        return 29
    if m == 9 and length in (353, 383):         # Kislev is short in a deficient year
        return 29
    return 30


def hebrew_to_gregorian(y: int, m: int, d: int) -> date | None:
    """Hebrew year, month (Nisan = 1 … Adar II = 13) and day -> the Gregorian date; None if there is no such day."""
    last = 13 if _leap(y) else 12
    if not (1 <= m <= last) or not (1 <= d <= _month_days(m, y)):
        return None
    rd = _new_year(y) + d - 1
    if m < 7:
        rd += sum(_month_days(k, y) for k in range(7, last + 1)) + sum(_month_days(k, y) for k in range(1, m))
    else:
        rd += sum(_month_days(k, y) for k in range(7, m))
    return date.fromordinal(rd)


# Month names as the file names spell them (lowercased) -> month number. Plain 'Adar' is month 12 in a common
# year; in a leap year it is ambiguous (Adar I or Adar II) and gives no date.
MONTHS = {
    "nissan": 1, "nisan": 1, "iyar": 2, "iyyar": 2, "sivan": 3, "tammuz": 4, "tamuz": 4, "av": 5, "elul": 6,
    "tishrei": 7, "tishri": 7, "cheshvan": 8, "heshvan": 8, "marcheshvan": 8, "kislev": 9, "teves": 10, "tevet": 10,
    "shevat": 11, "shvat": 11, "adar": 12, "adar i": 12, "adar 1": 12, "adar ii": 13, "adar 2": 13,
}
HEB_DATE_FULL = re.compile(r"^(\d{1,2})\s+(.+?)\s+(5\d{3})$")


def hebrew_date_iso(text: str) -> str:
    """'11 Nissan 5782' -> '2022-04-12'. "" unless the text is exactly day, month and year (a bare year '5779' or a
    day without a year '14 Kislev' names no single day)."""
    m = HEB_DATE_FULL.match((text or "").strip())
    if not m:
        return ""
    y, name = int(m.group(3)), re.sub(r"\s+", " ", m.group(2).lower())
    mo = MONTHS.get(name)
    if mo is None or (name == "adar" and _leap(y)) or (mo == 13 and not _leap(y)):
        return ""
    g = hebrew_to_gregorian(y, mo, int(m.group(1)))
    return g.isoformat() if g else ""


def file_fields(recorded_date: str, recorded_time: str, hebrew_date: str) -> dict:
    """class_date, class_time, class_date_method of one file (see the module doc)."""
    if recorded_date:
        return {"class_date": recorded_date, "class_time": recorded_time or "", "class_date_method": "file_name"}
    iso = hebrew_date_iso(hebrew_date)
    if iso:
        return {"class_date": iso, "class_time": "", "class_date_method": "hebrew_date"}
    return {"class_date": "", "class_time": "", "class_date_method": ""}


# ---------------------------------------------------------------- folder names
SERIES_NO = re.compile(r"^(\d+)\.\s")
GEMATRIA = {c: v for v, cs in (
    (1, "א"), (2, "ב"), (3, "ג"), (4, "ד"), (5, "ה"), (6, "ו"), (7, "ז"), (8, "ח"), (9, "ט"), (10, "י"),
    (20, "כך"), (30, "ל"), (40, "מם"), (50, "נן"), (60, "ס"), (70, "ע"), (80, "פף"), (90, "צץ"), (100, "ק"),
    (200, "ר"), (300, "ש"), (400, "ת")) for c in cs}
# A trailing year of the sixth millennium written with gershayim: 'תשי"א', 'תרס"ו', 'תש"מ' (always ת first: 5400+).
TRAILING_YEAR = re.compile(r'^(.*?)\s+(ת[א-ת]{0,3}"[א-ת])$')
DH = re.compile(r'^ד"ה\s*')


def norm(s: str) -> str:
    """Quotes and spaces unified, as the catalog writes them: '' and ״ -> ", runs of whitespace -> one space."""
    return re.sub(r"\s+", " ", (s or "").replace("''", '"').replace("״", '"')).strip()


def split_series(series: str) -> tuple[str, int | None]:
    """'5. ביום השמיני תרס"ו' -> ('ביום השמיני תרס"ו', 5). A name that is only the number keeps it."""
    raw = series or ""
    m = SERIES_NO.match(raw)
    name = re.sub(r"^\d+\.\s*", "", raw).strip() or raw
    return name, (int(m.group(1)) if m else None)


def split_book_year(book: str) -> tuple[str, int | None, str]:
    """'באתי לגני תשי"א' -> ('באתי לגני', 5711, 'תשי"א'); 'דרך מצותיך' -> ('דרך מצותיך', None, '')."""
    b = norm(book)
    m = TRAILING_YEAR.match(b)
    if not m:
        return b, None, ""
    yr = m.group(2)
    return DH.sub("", m.group(1)), 5000 + sum(GEMATRIA.get(c, 0) for c in yr), yr


def series_fields(series: str, book: str) -> dict:
    """series_name, series_no(_method), book_dibur, book_year(_he, _method), series_has_book, series_is_book."""
    name, no = split_series(series)
    dibur, year, year_he = split_book_year(book) if book else ("", None, "")
    has = is_ = None
    if book:
        b = DH.sub("", norm(book))
        has = b in norm(name)
        is_ = DH.sub("", norm(name)) == norm(book)
    return {
        "series_name": name, "series_no": no, "series_no_method": "folder_name" if no is not None else "",
        "book_dibur": dibur, "book_year": year, "book_year_he": year_he,
        "book_year_method": "book_name" if year is not None else "",
        "series_has_book": has, "series_is_book": is_,
    }


FILE_COLS = ["class_date", "class_time", "class_date_method"]
SERIES_COLS = ["series_name", "series_no", "series_no_method", "book_dibur", "book_year", "book_year_he",
               "book_year_method", "series_has_book", "series_is_book"]
