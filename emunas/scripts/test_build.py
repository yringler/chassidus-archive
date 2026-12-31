"""python3 -I emunas/scripts/test_build.py      (no network, no package)"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build        # noqa: E402


class Chapters(unittest.TestCase):
    def test_what_the_source_writes(self):
        for perek, want in (("א", [1]), ("י״ז וי״ח", [17, 18]), ('ט"ו', [15]), ("א-ב", [1, 2]), ("ו", [6]), ("ה ו", [5, 6]), ("הקדמה", [0]), ('הקדמה וי"ח', [0, 18]), ("ל״ב", [32])):
            self.assertEqual(build.chapters(perek), want, perek)

    def test_what_it_does_not_know_is_an_error(self):
        with self.assertRaises(ValueError):
            build.chapters("פרק חדש")


class Starts(unittest.TestCase):
    def test_where_each_chapter_begins(self):
        c = {"class_id": "a", "section": [f"sec:{build.sec(n)}" for n in (0, 18)], "duration_s": 1704}
        good = {"id": "a", "chapters": [{"chapter": 0, "t": 306.16}, {"chapter": 18, "t": 632.24}]}
        [r] = build.starts_of([c], [good])
        self.assertEqual(r["starts"], [{"sid": f"sec:{build.sec(0)}", "s": 306.16}, {"sid": f"sec:{build.sec(18)}", "s": 632.24}])
        self.assertEqual(r["qid"], f"dr:{build.R.key('emunas', 'a')}")

    def test_what_does_not_fit_the_class_is_left_out(self):
        c = {"class_id": "a", "section": [f"sec:{build.sec(1)}"], "duration_s": 60}
        for x in ({"id": "b", "chapters": []}, {"id": "a", "chapters": [{"chapter": 2, "t": 1}]}, {"id": "a", "chapters": [{"chapter": 1, "t": 61}]}):
            self.assertEqual(build.starts_of([c], [x]), [])


class Rounds(unittest.TestCase):
    def test_the_two_languages_are_two_shiurim_where_both_reach_a_chapter(self):
        def c(i, series, *chapters):
            return {"class_id": i, "series": series, "section": [f"sec:{build.sec(n)}" for n in chapters]}
        rows = build.rounds_of([c("e1", "tanya-en", 1), c("e2", "tanya-en", 2, 3), c("y1", "tanya-yi", 1), c("y3", "tanya-yi", 3), c("y9", "tanya-yi", 9)])
        got = {r["key"]: (r["round"], r["about"]) for r in rows}
        one, three = f"sec:{build.sec(1)}", f"sec:{build.sec(3)}"
        self.assertEqual(got, {build.R.key("emunas", i): v for i, v in (("e1", ("english", one)), ("y1", ("yiddish", one)), ("e2", ("english", three)), ("y3", ("yiddish", three)))})


if __name__ == "__main__":
    unittest.main()
