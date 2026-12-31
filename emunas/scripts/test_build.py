"""python3 -I emunas/scripts/test_build.py      (no network, no package)"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build        # noqa: E402


class Chapters(unittest.TestCase):
    def test_what_the_source_writes(self):
        for perek, want in (("א", [1]), ("י״ז וי״ח", [17, 18]), ('ט"ו', [15]), ("א-ב", [1, 2]), ("ו", [6]), ("ה ו", [5, 6]), ("הקדמה", [0]), ("ל״ב", [32])):
            self.assertEqual(build.chapters(perek), want, perek)

    def test_what_it_does_not_know_is_an_error(self):
        with self.assertRaises(ValueError):
            build.chapters("פרק חדש")


if __name__ == "__main__":
    unittest.main()
