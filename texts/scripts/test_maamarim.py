"""python3 texts/scripts/test_maamarim.py      (no network)"""
import json
import os
import sys
import types
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import books                     # noqa: E402
import build_maamarim as M       # noqa: E402
import package                   # noqa: E402
import rambam_parts              # noqa: E402
import derech_chaim_parts       # noqa: E402
import tehillim_parts            # noqa: E402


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


CUT = [b for b in books.BOOKS.values() if issubclass(b, books.Cut)]


class Text(unittest.TestCase):
    def test_the_places_are_in_the_version_of_the_text_that_the_manifest_names(self):
        def manifest(*path):
            with open(os.path.join(books.DATA, *path, "manifest.json"), encoding="utf-8") as f:
                return json.load(f)
        for b in CUT:
            self.assertEqual(manifest(b.folder)["text_id"], manifest()["texts"][b.name]["text_id"], b.name)

    @unittest.skipUnless(all(os.path.exists(os.path.join(books.WORK, f"{b.name}.jsonl")) for b in CUT), "the texts are not in the repository: build_maamarim.py makes them")
    def test_every_place_is_inside_its_paragraph(self):
        for b in (b() for b in CUT):
            folder = os.path.join(books.DATA, b.folder)
            with open(os.path.join(folder, "manifest.json"), encoding="utf-8") as f:
                man = json.load(f)
            self.assertEqual(man["text_id"], b.text_id)
            texts = {(f"{p['work']}:{p['section']}", p["p"]): p["text"] for p in b.paras}
            for x in man["files"]["visits"]:
                for v in books._lines(os.path.join(folder, x["file"])):
                    for r in v["reads"]:
                        self.assertTrue(0 <= r[2] < r[3] <= len(texts[v["sec"], v["p"]]), v["qid"])

    @unittest.skipUnless(os.path.exists(package.RAW), "the package is not here: fetch.py")
    def test_no_line_of_the_package_is_lost_or_twice(self):
        for name, (folder, _) in M.CUT.items():
            parts = package.book(folder).values() if folder else [package.part(*x)[1] for x in (tehillim_parts.VERSES, tehillim_parts.RASHI)]
            there = [x["id"] for part in parts for x in part]
            cut = [p["id"] for p in books.BOOKS[name]().paras]
            self.assertEqual(sorted(there), sorted(cut), name)


class Catalog(unittest.TestCase):
    def test_what_the_catalogs_say_and_what_else_is_tried(self):
        b = books.TorahOr()
        t = {"piece": ["piece:torah_or:0:בן_פורת"], "section": ["sec:torah_or:vayechi", "sec:torah_or:sefer_bereishis"]}
        self.assertTrue({"torah_or:vayechi/1", "torah_or:vayechi_hosafos/1"} <= b.wider(t))
        self.assertFalse(any("miketz" in k for k in b.wider(t)))
        self.assertEqual(b.catalog({"piece": ["piece:torah_or:0:תר_מצות_נר"], "section": ["sec:torah_or:miketz"]}), ["torah_or:miketz/4"])
        self.assertEqual(b.catalog({"piece": [], "section": ["sec:torah_or:miketz"]}), [])

    def test_likkutei_torah(self):
        b = books.LikkuteiTorah()
        self.assertTrue({"likkutei_torah:shir_hashirim/1", "likkutei_torah:shir_hashirim_hosafos/c1"} <= b.wider({"section": ["sec:likkutei_torah:shir_hashirim"]}))

    def test_a_mitzvah_is_a_section(self):
        b = books.DerechMitzvosecha()
        self.assertEqual(b.catalog({"piece": [], "section": ["sec:derech_mitzvosecha:ציצית"]}), ["derech_mitzvosecha:tzitzis"])
        self.assertEqual(len(b.catalog({"piece": [], "section": ["sec:derech_mitzvosecha:האמנת_אלקות"]})), 12)
        self.assertEqual(b.catalog({"piece": [], "section": []}), [])


    def test_the_rambam_by_chapter(self):
        b = books.Rambam()
        t = {"piece": [], "section": ["sec:rambam/zemanim:שבת", "sec:rambam/zemanim:שבת:3"]}
        self.assertEqual(b.catalog(t), ["rambam:zemanim/shabbos/3"])
        self.assertEqual(b.wider(t), {f"rambam:zemanim/shabbos/{n}" for n in range(1, 31)})
        self.assertEqual(b.wider({"section": ["sec:rambam:מסירת_תורה_שבעל_פה"]}), set())


class Rambam(unittest.TestCase):
    def test_a_section_is_a_chapter_and_names_another_edition(self):
        part, text = "zemanim/shabbos", "hakdamah/mesiras_hatorah"
        parts = types.SimpleNamespace(PARTS={part: "S", text: "I"}, SIDS={part: "sec:s", text: "sec:i"}, NO_SID={"zemanim/shabbos/2"}, name=rambam_parts.name)
        line = lambda c, i: {"chapter": c, "id": i, "text": i}          # noqa: E731
        heads, rows, _ = M.rambam("rambam", parts, {"S": "משנה תורה, הלכות שבת", "I": "מסירת תורה"}, {"S": package.TORAT_EMET, "I": package.WIKISOURCE},
                                  {"S": [line(1, "a"), line(1, "b"), line(2, "c")], "I": [line(1, "d"), line(2, "e")]})
        self.assertEqual([(h["section"], h["title_he"], h["sids"], h["paras"], "edition" in h) for h in heads], [
            ("zemanim/shabbos/1", "הלכות שבת פרק א", ["sec:s:1"], 2, False), ("zemanim/shabbos/2", "הלכות שבת פרק ב", [], 1, False),
            (text, "מסירת תורה", ["sec:i"], 2, True)])
        self.assertEqual([(r["section"], r["p"], r["id"]) for r in rows][-2:], [(text, 1, "d"), (text, 2, "e")])


class Tehillim(unittest.TestCase):
    def test_rashi_stands_after_his_verse_and_the_verses_are_counted(self):
        line = lambda c, v, i: {"chapter": c, "verse": v, "id": i, "text": i}          # noqa: E731
        heads, rows, _ = M.tehillim("tehillim", tehillim_parts, [line(41, 1, "a"), line(41, 2, "b"), line(42, 1, "c")], [line(41, 1, "x"), line(41, 1, "y"), line(42, 1, "z")])
        self.assertEqual([(h["section"], h["title_he"], h["sids"], h["paras"], h["verses"]) for h in heads], [
            ("sefer_1/41", "תהילים פרק מא", ["sec:tehillim:41"], 4, [1, 4]), ("sefer_2/42", "תהילים פרק מב", ["sec:tehillim:42"], 2, [1])])
        self.assertEqual([(r["p"], r["id"], r["verse"], r.get("by")) for r in rows], [
            (1, "a", 1, None), (2, "x", 1, "rashi"), (3, "y", 1, "rashi"), (4, "b", 2, None), (1, "c", 1, None), (2, "z", 1, "rashi")])

    def test_a_verse_keeps_its_vowels_and_loses_its_trop(self):
        self.assertEqual(tehillim_parts.plain("אַ֥שְֽׁרֵי ׀ הָאִ֗ישׁ"), "אַשְֽׁרֵי הָאִישׁ")

    def test_the_catalog_by_chapter(self):
        self.assertEqual(books.Tehillim().catalog({"piece": [], "section": ["sec:tehillim:119", "sec:tehillim:sefer_5"]}), ["tehillim:sefer_5/119"])


class DerechChaim(unittest.TestCase):
    def test_the_introduction_and_each_chapter_by_its_number(self):
        line = lambda i, c=None, marks=(): {"id": i, "text": i, "marks": list(marks), **({"chapter": c} if c else {})}          # noqa: E731
        lines = {"Derech Chaim, Introduction": [line("a", marks=[(0, "ב,א")]), line("b")], "Derech Chaim, Shaar HaTeshuvah": [line("c", 1), line("d", 16)]}
        heads, rows, pages = M.derech_chaim("derech_chaim", derech_chaim_parts, lines)
        self.assertEqual([(h["section"], h["title_he"], h["sids"], h["paras"]) for h in heads], [
            ("hakdamah", "הקדמה", ["sec:derech_chaim:הקדמה"], 2), ("1", "פרק א", ["sec:derech_chaim:1"], 1), ("16", "פרק טז", ["sec:derech_chaim:16"], 1)])
        self.assertEqual([(r["section"], r["p"], r["id"]) for r in rows], [("hakdamah", 1, "a"), ("hakdamah", 2, "b"), ("1", 1, "c"), ("16", 1, "d")])
        self.assertEqual(pages, [{"section": "hakdamah", "p": 1, "at": 0, "page": "ב,א"}])

    def test_the_catalog_by_chapter_and_everything_for_a_class_without_one(self):
        b = books.DerechChaim()
        self.assertEqual(b.catalog({"piece": [], "section": ["sec:derech_chaim:הקדמה"]}), ["derech_chaim:hakdamah"])
        self.assertEqual(b.catalog({"piece": [], "section": []}), [])


class Parts(unittest.TestCase):
    def test_numbers_as_letters(self):
        self.assertEqual([M.gematria(n) for n in (1, 10, 15, 16, 21, 49, 100, 115, 119)], ["א", "י", "טו", "טז", "כא", "מט", "ק", "קטו", "קיט"])


if __name__ == "__main__":
    unittest.main()
