"""python3 texts/scripts/test_maamarim.py      (no network)"""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import books                     # noqa: E402
import build_maamarim as M       # noqa: E402


class Likeness(unittest.TestCase):
    def test_an_abbreviation_in_the_contents_is_spelled_out_in_the_text(self):
        self.assertEqual(M.likeness('כי עמך מקר"ח', "כי עמך מקור חיים באורך נראה אור."), 1)
        self.assertEqual(M.likeness('קצת ביאור ע"ז', "קצת ביאור על זה"), 1)
        self.assertEqual(M.likeness('ביאור ע"פ כי אתה נרי', "ביאור על פסוק כי אתה נרי הנה בארוממך"), 1)

    def test_a_misprint_in_the_contents(self):
        self.assertGreater(M.likeness("ענין לך לך וילך למסעיר", "(ענין לך לך וילך למסעיו ממטה למעלה"), 0.9)

    def test_words_left_out_of_the_title(self):
        self.assertEqual(M.likeness("ויאמר גו' את מטך גו' יהי לתנין", "ויאמר ה' אל משה ואל אהרן לאמר כו' קח את מטך והשלך לפני פרעה יהי לתנין"), 1)

    def test_a_note_in_brackets_before_the_opening(self):
        self.assertEqual(M.likeness("צאינה וראינה", '(שה"ש ג) צאינה וראינה וגו\'.'), 1)

    def test_other_openings_are_not_alike(self):
        self.assertLess(M.likeness("רני ושמחי", "וזהו ענין החלום של שר המשקים"), M.LEAST)

    def test_a_word_that_only_begins_the_same_is_another_word(self):
        self.assertEqual(M.likeness("נר", "נרות דחנוכה"), 0)


class Place(unittest.TestCase):
    def test_same_titles_are_told_apart_by_their_order(self):
        starts = [(True, "ויהי מקץ שנתים ימים"), (False, "והנה יש ד יסודות"), (True, "ויהי מקץ שנתים ימים ופרעה חלם"), (True, 'ביאור על הנ"ל')]
        self.assertEqual([x[0] for x in M.place(["ויהי מקץ", "ויהי מקץ", 'ביאור על הנ"ל'], starts)], [0, 2, 3])

    def test_a_quotation_inside_a_maamar_loses_to_the_head_of_a_chapter(self):
        starts = [(True, "ענין אחר"), (False, "רני ושמחי בת ציון פירוש"), (True, "רני ושמחי בת ציון כי הנני בא")]
        self.assertEqual(M.place(["רני ושמחי"], starts)[0][0], 2)

    def test_an_entry_that_is_not_there_has_no_place(self):
        got = M.place(["ענין חנוכה", "מים רבים"], [(True, "ענין חנוכה. הנה קבעו")])
        self.assertEqual((got[0][0], got[1]), (0, None))


class Text(unittest.TestCase):
    def test_page_marks_leave_the_text_and_keep_their_place(self):
        text, pages = M.page_marks('<i data-overlay="Vilna Pages" data-value="ל,ג"></i> <b>ויהי מקץ</b> שנתים <i data-overlay="Vilna Pages" data-value="ל,ד"></i> ימים')
        self.assertEqual(text, "ויהי מקץ שנתים ימים")
        self.assertEqual(pages, [[0, "ל,ג"], [text.index("ימים"), "ל,ד"]])

    def test_the_places_are_in_the_version_of_the_text_that_the_manifest_names(self):
        def manifest(*path):
            with open(os.path.join(books.DATA, *path, "manifest.json"), encoding="utf-8") as f:
                return json.load(f)
        self.assertEqual(manifest(books.TorahOr.folder)["text_id"], manifest()["texts"]["torah_or"]["text_id"])

    @unittest.skipUnless(os.path.exists(os.path.join(books.WORK, "torah_or.jsonl")), "the text is not in the repository: build_maamarim.py makes it")
    def test_every_place_is_inside_its_paragraph(self):
        b = books.TorahOr()
        folder = os.path.join(books.DATA, b.folder)
        with open(os.path.join(folder, "manifest.json"), encoding="utf-8") as f:
            man = json.load(f)
        self.assertEqual(man["text_id"], b.text_id)
        texts = {(f"{p['work']}:{p['section']}", p["p"]): p["text"] for p in b.paras}
        for x in man["files"]["visits"]:
            for v in books._lines(os.path.join(folder, x["file"])):
                for r in v["reads"]:
                    self.assertTrue(0 <= r[2] < r[3] <= len(texts[v["sec"], v["p"]]), v["qid"])


class Catalog(unittest.TestCase):
    def test_what_the_catalogs_say_and_what_else_is_tried(self):
        b = books.TorahOr()
        t = {"piece": ["piece:torah_or:0:בן_פורת"], "section": ["sec:torah_or:vayechi", "sec:torah_or:sefer_bereishis"]}
        self.assertTrue({"torah_or:vayechi/1", "torah_or:vayechi_hosafos/1"} <= b.wider(t))
        self.assertFalse(any("miketz" in k for k in b.wider(t)))
        self.assertEqual(b.catalog({"piece": ["piece:torah_or:0:תר_מצות_נר"], "section": ["sec:torah_or:miketz"]}), ["torah_or:miketz/4"])
        self.assertEqual(b.catalog({"piece": [], "section": ["sec:torah_or:miketz"]}), [])


if __name__ == "__main__":
    unittest.main()
