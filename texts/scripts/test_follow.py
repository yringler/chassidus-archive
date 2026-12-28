"""python3 texts/scripts/test_follow.py      (no network, no transcripts; about 20 seconds without numba)"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import follow as F              # noqa: E402
import follow_build as B        # noqa: E402

PARAGRAPHS = [
    {"work": "w", "section": "1", "p": 1, "text": "וְהִנֵּה, הַצַּדִּיק מְשַׁבֵּר תַּאֲווֹתָיו וּמַכְנִיעַ חוֹמֶר גּוּפוֹ לִקְדוּשָּׁה עֶלְיוֹנָה."},
    {"work": "w", "section": "1", "p": 2, "text": "אַךְ הַבֵּינוֹנִי נִלְחָם תָּמִיד בְּהִרְהוּרֵי עֲבֵירָה, וּמַסִּיחַ דַּעְתּוֹ מֵהֶם בִּשְׁתֵּי יָדַיִם."},
]


def segment(start, *words, gap=0.5):
    """A transcript segment in the archive's shape, with the time of each word (hundredths of a second: start, length, sureness)."""
    times = [x for i in range(len(words)) for x in (round(i * gap * 100), round(gap * 80), 90)]
    return [start, start + gap * len(words), " ".join(words), None, None, None, None, times]


class Letters(unittest.TestCase):
    def test_points_final_forms_and_vowel_letters_do_not_count(self):
        self.assertEqual(F.letters("תַּאֲווֹתָיו", "he"), "תאת")
        self.assertEqual(F.letters("יָדַיִם", "he"), "דמ")
        self.assertEqual(F.letters("העליון", "yi"), "לנ")

    def test_nothing_hebrew_is_nothing(self):
        self.assertEqual(F.letters("chapter", "he"), "")

    def test_each_letter_gets_its_words_time(self):
        codes, times = F.spoken([segment(10, "אבג", "דכל")], "he")
        self.assertEqual(len(codes), 6)
        self.assertAlmostEqual(float(times[0]), 10)
        self.assertAlmostEqual(float(times[3]), 10.5, places=2)


class Place(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.bg = B.background("he")
        cls.text = F.Text(PARAGRAPHS, "he", cls.bg)

    def read(self, *segments):
        codes, times = F.spoken(list(segments), "he")
        return F.readings(codes, times, self.text, F.chain(F.hits(codes, self.text)))

    TALK = segment(0, "אז", "מה", "הוא", "רוצה", "להגיד", "לנו", "כאן", "חברים")
    FIRST = segment(20, "הצדיק", "משבר", "תאוותיו", "ומכניע", "חומר", "גופו", "לקדושה", "עליונה")
    SECOND = segment(60, "הבינוני", "נלחם", "תמיד", "בהרהורי", "עבירה", "ומסיח", "דעתו", "מהם", "בשתי", "ידים")

    def test_a_reading_is_found_with_its_time_and_words(self):
        rows = self.read(self.TALK, self.FIRST)
        self.assertEqual([r["i"] for r in rows], [0])
        self.assertAlmostEqual(rows[0]["s"], 20, delta=1)
        self.assertEqual((rows[0]["w0"], rows[0]["w1"]), (1, 8))

    def test_it_goes_on_and_comes_back(self):
        again = [80, 84, self.FIRST[2], None, None, None, None, self.FIRST[7]]
        self.assertEqual([r["i"] for r in self.read(self.FIRST, self.SECOND, again)], [0, 1, 0])

    def test_words_spelled_as_they_sound_and_cut_elsewhere(self):
        rows = self.read(segment(20, "הצדיק", "משבר", "תאבוי", "סוב", "ומכני", "אחויים", "רגופו", "לקדושו", "עליונו"))
        self.assertEqual({r["i"] for r in rows}, {0})

    def test_talk_is_not_a_reading(self):
        self.assertEqual(self.read(self.TALK), [])


class Visits(unittest.TestCase):
    def visit(self, p, score, words=8, sec="w:1", s=0):
        return {"s": s, "e": s + 5, "sec": sec, "p": p, "score": score, "words": words, "reads": [[s, s + 5, 0, 40]]}

    def test_characters_are_those_of_the_printed_paragraph(self):
        text = PARAGRAPHS[0]["text"]
        v = B.visits([{"s": 1, "e": 3, "i": 0, "w0": 1, "w1": 2, "score": 50}], PARAGRAPHS)[0]
        self.assertEqual(text[v["reads"][0][2]:v["reads"][0][3]], "הַצַּדִּיק מְשַׁבֵּר")

    def test_a_weak_match_is_not_sure(self):
        self.assertEqual([v["sure"] for v in B.moves([self.visit(1, 90), self.visit(2, B.SURE["he"] - 1)], "he")], [True, False])

    def test_a_short_jump_needs_the_next_visit_to_agree(self):
        far = self.visit(9, 40, words=3)
        self.assertEqual([v["sure"] for v in B.moves([self.visit(1, 90), dict(far), self.visit(2, 90)], "he")], [True, False, True])
        self.assertEqual([v["sure"] for v in B.moves([self.visit(1, 90), dict(far), self.visit(10, 90)], "he")], [True, True, True])

    def test_readings_of_a_word_or_two_are_left_out(self):
        text = {("w:1", 1): PARAGRAPHS[0]["text"]}
        v = {**self.visit(1, 90), "reads": [[0, 1, 0, 9], [2, 9, 10, 80]]}
        self.assertEqual(B.lasting([v], text)[0]["reads"], [[2, 9, 10, 80]])
        self.assertEqual(B.lasting([{**v, "reads": [[0, 1, 0, 9]]}], text), [])


def at(sec, p, s, long, score=90):
    """A sure place: from second `s`, reading for `long` seconds."""
    return {"sec": sec, "p": p, "s": s, "e": s + long, "score": score, "sure": True, "reads": [[s, s + long, 0, 9]]}


class Roles(unittest.TestCase):
    """What a class does in a chapter: ../docs/follow-roles.md."""
    CHAPTERS = {"x:1": 10, "x:2": 10, "x:3": 10, "x:4": 10}

    def roles(self, *vs, catalog=("x:2",), ends=3000):
        return B.roles(list(vs), set(catalog), self.CHAPTERS, ends)

    def test_a_reference_to_an_earlier_chapter(self):
        """He opens chapter 1 for two minutes in the middle of a class on chapter 4 (cn:11555)."""
        self.assertEqual(self.roles(at("x:4", 1, 0, 60), at("x:1", 1, 75, 100), at("x:4", 2, 215, 60), catalog=["x:4"]),
                         {"x:4": "main", "x:1": "turns_to"})

    def test_goes_on_into_the_next(self):
        self.assertEqual(self.roles(at("x:2", 9, 0, 60), at("x:3", 1, 1200, 60)), {"x:2": "main", "x:3": "runs_on"})

    def test_finishes_the_one_before(self):
        self.assertEqual(self.roles(at("x:1", 10, 0, 60), at("x:2", 1, 600, 60)), {"x:1": "runs_on", "x:2": "main"})

    def test_a_line_of_the_next_at_the_end_is_not_a_class_on_it(self):
        self.assertEqual(self.roles(at("x:2", 9, 0, 60), at("x:3", 1, 2900, 20))["x:3"], "turns_to")

    def test_the_middle_of_the_next_is_a_reference(self):
        self.assertEqual(self.roles(at("x:2", 9, 0, 60), at("x:3", 7, 1200, 60))["x:3"], "turns_to")

    def test_reads_mostly_another_chapter(self):
        got = self.roles(at("x:2", 5, 0, 20), at("x:4", 5, 300, 200))
        self.assertEqual(got, {"x:2": "main", "x:4": "main"})

    def test_no_chapter_in_the_catalog(self):
        self.assertEqual(self.roles(at("x:3", 5, 0, 90), at("x:1", 5, 300, 20), catalog=[]), {"x:3": "main", "x:1": "turns_to"})

    def settle(self, *vs, catalog=("x:2",)):
        vs = list(vs)
        role = B.settle(vs, set(catalog), self.CHAPTERS, 3000)
        return role, [v["sec"] for v in vs if v["sure"]]

    def test_a_weak_match_elsewhere_is_no_place(self):
        """A verse that both chapters quote."""
        self.assertEqual(self.settle(at("x:2", 5, 0, 60), at("x:4", 5, 300, 8, score=45)), ({"x:2": "main"}, ["x:2"]))

    def test_its_own_chapter_and_the_next_need_less(self):
        self.assertEqual(self.settle(at("x:2", 9, 0, 60, score=30), at("x:3", 1, 600, 60, score=55))[1], ["x:2", "x:3"])


if __name__ == "__main__":
    unittest.main()
