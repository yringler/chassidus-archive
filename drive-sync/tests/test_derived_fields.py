"""derived_fields.py: the derived columns of the gurari and baras catalogs, and that the committed catalogs carry them.

Run: python3 drive-sync/tests/test_derived_fields.py   (exit status = number of failed checks)
Offline, stdlib only. The committed tables are only read.
"""
import sys
from datetime import date, timedelta
from pathlib import Path

TESTS = Path(__file__).resolve().parent
REPO = TESTS.parents[1]
sys.path.insert(0, str(REPO / "drive-sync" / "scripts"))
import derived_fields as DF  # noqa: E402
import tables  # noqa: E402

fails = 0


def check(c, m):
    global fails
    print(("PASS " if c else "FAIL ") + m)
    fails += not c


def test_calendar():
    # Fixed points (a printed luach): Rosh Hashana, Pesach, both Adars of a leap year, the end of a long Cheshvan.
    known = {
        (5785, 7, 1): date(2024, 10, 3), (5786, 7, 1): date(2025, 9, 23), (5784, 1, 15): date(2024, 4, 23),
        (5782, 12, 7): date(2022, 2, 8), (5782, 13, 5): date(2022, 3, 8), (5782, 1, 11): date(2022, 4, 12),
        (5711, 11, 10): date(1951, 1, 17), (5752, 7, 1): date(1991, 9, 9), (5600, 7, 1): date(1839, 9, 9),
    }
    for (y, m, d), g in known.items():
        check(DF.hebrew_to_gregorian(y, m, d) == g, f"hebrew_to_gregorian({y}, {m}, {d}) == {g}")
    # Every day of 5700-5800 once, in order, with no gap: the month lengths add up.
    days = [DF.hebrew_to_gregorian(y, m, d) for y in range(5700, 5801)
            for m in (7, 8, 9, 10, 11, 12, 13, 1, 2, 3, 4, 5, 6) for d in range(1, 31)]
    days = [x for x in days if x]
    check(all(b - a == timedelta(days=1) for a, b in zip(days, days[1:])), "5700-5800: consecutive days, no gap")
    check(DF.hebrew_to_gregorian(5781, 13, 1) is None, "Adar II in a common year is no day")
    check(DF.hebrew_to_gregorian(5782, 2, 30) is None, "30 Iyar is no day")


def test_hebrew_date_iso():
    cases = {
        "11 Nissan 5782": "2022-04-12", "23 Shevat 5782": "2022-01-25", "7 Adar I 5782": "2022-02-08",
        "5 Adar II 5782": "2022-03-08", "26 Adar II 5782": "2022-03-29", "1 Adar 5781": "2021-02-13",
        "5779": "", "14 Kislev": "", "1 Adar 5782": "", "5 Adar II 5781": "", "": "", "3 Foo 5782": "",
    }
    for s, want in cases.items():
        check(DF.hebrew_date_iso(s) == want, f"hebrew_date_iso({s!r}) == {want!r}")


def test_file_fields():
    check(DF.file_fields("2009-10-14", "21:14", "") == {"class_date": "2009-10-14", "class_time": "21:14",
                                                         "class_date_method": "file_name"}, "recorder time stamp")
    check(DF.file_fields("", "", "9 Nissan 5782") == {"class_date": "2022-04-10", "class_time": "",
                                                      "class_date_method": "hebrew_date"}, "full Hebrew date")
    check(DF.file_fields("", "", "5779")["class_date_method"] == "", "a bare year gives no date")


def test_series_fields():
    f = DF.series_fields('5. ביום השמיני תרס"ו', 'המשך תרס"ו')
    check((f["series_name"], f["series_no"], f["series_no_method"]) == ('ביום השמיני תרס"ו', 5, "folder_name"),
          "series number and name")
    check(DF.split_series("12") == ("12", None), "a bare number is a name, not a sort number")
    check(DF.split_series("Shiur 3. x")[1] is None, "the number must lead")
    check(DF.split_book_year('באתי לגני תשי"א') == ("באתי לגני", 5711, 'תשי"א'), "dibur and year")
    check(DF.split_book_year('מרגלא בפומי\' דרבא תש"מ') == ("מרגלא בפומי' דרבא", 5740, 'תש"מ'), "two-letter year")
    check(DF.split_book_year('ויהי הענן תרע״ה')[1:] == (5675, 'תרע"ה'), "gershayim unified")
    check(DF.split_book_year('קטנתי תש"ך')[1] == 5720, "a final letter counts")
    check(DF.split_book_year("דרך מצותיך") == ("דרך מצותיך", None, ""), "no year")
    g = DF.series_fields('1. ד"ה יום טוב של ראש השנה תרס"ו', 'המשך תרס"ו')
    check((g["series_has_book"], g["series_is_book"]) == (False, False), "folder that does not name the book")
    h = DF.series_fields('ד"ה באתי לגני תשי"א', 'באתי לגני תשי"א')
    check((h["series_has_book"], h["series_is_book"], h["book_year_method"]) == (True, True, "book_name"),
          "folder that is the book")
    i = DF.series_fields("שיעורים", "")
    check((i["series_has_book"], i["series_is_book"], i["book_year"]) == (None, None, None), "no book")


def test_committed():
    for p in ("gurari", "baras"):
        files = tables.load(REPO / p, "files")
        series = tables.load(REPO / p, "series")
        check(all(set(DF.FILE_COLS) <= set(r) for r in files), f"{p} files carry {DF.FILE_COLS}")
        check(all(set(DF.SERIES_COLS) <= set(r) for r in series), f"{p} series carry {DF.SERIES_COLS}")
        check(all({k: r[k] for k in DF.FILE_COLS} == DF.file_fields(r["recorded_date"], r["class_time"], r["hebrew_date"])
                  for r in files), f"{p} files: class_* match the rule (rebuild the catalog after changing it)")
        check(all({k: r[k] for k in DF.SERIES_COLS} == DF.series_fields(r["series"], r["book"]) for r in series),
              f"{p} series: derived columns match the rule")
        check(all(r["class_date"] for r in files if r["recorded_date"]), f"{p}: every recorder file has a class_date")


if __name__ == "__main__":
    test_calendar()
    test_hebrew_date_iso()
    test_file_fields()
    test_series_fields()
    test_committed()
    print(f"FAILURES: {fails}")
    sys.exit(fails)
