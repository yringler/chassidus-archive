"""python3 -I shaarhayichud/scripts/test_build.py      (no network, no package)"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build         # noqa: E402
import text          # noqa: E402


class Headings(unittest.TestCase):
    def test_chapters(self):
        for heading, want in {
            "Chapter 3": [3], "Chapters 15 and 16": [15, 16], "End Chapter 29 and 30": [29, 30], "End Chapter 34 and Chapter 35": [34, 35],
            "Chapter 46 Part 2 to End": [46], "Reb Hillel on Chapter 3": [3], "ch 06 07 and 08": [6, 7, 8], "ch 15": [15],
            "Part 2: Chapters 1-4": [], "Part 8 Chapters 34 to End": [], "Chapters 1-10": [], "Introduction": [], "Part 3": [], "Second Addendum": [],
        }.items():
            self.assertEqual(build.chapters(heading), want, heading)

    def test_the_nearest_heading_names_the_class(self):
        self.assertEqual(build.title(["Chapters 1 and 2", "Chapter 2"], "Part 5"), ("Chapter 2, Part 5", [2]))
        self.assertEqual(build.title(["Chapters 1-10", "Chapter 10"], "Recap and extension"), ("Chapter 10, Recap and extension", [10]))
        self.assertEqual(build.title(["Part 1: Chapters 10-15", "Chapters 15 and 16"], "End Chapter 15 and Chapter 16"), ("End Chapter 15 and Chapter 16", [15, 16]))
        self.assertEqual(build.title(["On The Essence of Chassidus - Edited"], "ch 06 07 and 08"), ("Chapters 6, 7 and 8", [6, 7, 8]))

    def test_a_class_on_no_chapter(self):
        self.assertEqual(build.title(["Introduction"], "Part 1"), ("Introduction, Part 1", []))
        self.assertEqual(build.title(["Part 1: Chapters 10-15"], "Introduction"), ("Introduction", []))
        self.assertEqual(build.title(["First Addendum"], "Davening and Hisbonenus."), ("First Addendum: Davening and Hisbonenus", []))

    def test_its_page(self):
        self.assertEqual(build.page("Rabbi Markel Series (Advanced)", ("Part 8 Chapters 34 to End",), "233 Tape58-Side2 Ch54--.mp3"),
                         "https://www.shaarhayichudresources.com/classes/rabbi-markel-series-advanced/part-8-chapters-34-to-end/#class-233-tape58-side2-ch54--.mp3")


class Text(unittest.TestCase):
    def test_lines_in_order_out_of_the_headings(self):
        tree = [{"id": "a", "text": "1"}, {"label": "x", "children": [{"id": "b", "text": "2"}, {"children": [{"id": "c", "text": "3"}]}]}, {"id": "d", "text": "4"}]
        self.assertEqual([x["id"] for x in text.lines_of(tree)], ["a", "b", "c", "d"])

    def test_numbers(self):
        self.assertEqual([text.hebrew(n) for n in (1, 10, 15, 16, 21, 54)], ["א", "י", "טו", "טז", "כא", "נד"])


if __name__ == "__main__":
    unittest.main()
