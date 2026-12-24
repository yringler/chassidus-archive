"""python3 texts/scripts/test_carry.py      (no network)"""
import io
import json
import os
import sys
import tarfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import books          # noqa: E402
import carry          # noqa: E402
import fetch          # noqa: E402
import package        # noqa: E402

A = "וְהִנֵּה, הַצַּדִּיק מְשַׁבֵּר תַּאֲווֹתָיו וּמַכְנִיעַ חוֹמֶר גּוּפוֹ לִקְדוּשָּׁה עֶלְיוֹנָה."
B = "אך הבינוני נלחם תמיד בהרהורי עבירה, ומסיח דעתו מהם בשתי ידים בכל עת ובכל שעה."
C = "ולכן נקראת התורה אור שנאמר עוטה אור כשלמה והנפש היא בחינת לבוש."


def para(id, p, text, section="1"):
    return {"work": "w", "section": section, "p": p, "id": id, "text": text}


class Carry(unittest.TestCase):
    OLD = [para("a", 1, A), para("b", 2, B), para("c", 3, C)]

    def go(self, new, line, words):
        text = next(p["text"] for p in self.OLD if p["id"] == line)
        c0 = text.index(words)
        score, x, a, b = carry.Carry(self.OLD, new).reading(line, c0, c0 + len(words))
        return score, x and x.id, x and x.text[a:b]

    def test_the_same_text_keeps_its_place(self):
        self.assertEqual(self.go(self.OLD, "b", "נלחם תמיד בהרהורי עבירה,"), (1, "b", "נלחם תמיד בהרהורי עבירה,"))

    def test_words_before_it_push_it_on(self):
        self.assertEqual(self.go([para("b", 2, "מילים חדשות " + B)], "b", "נלחם תמיד בהרהורי עבירה,"), (1, "b", "נלחם תמיד בהרהורי עבירה,"))

    def test_points_count_for_nothing(self):
        plain = "והנה, הצדיק משבר תאוותיו ומכניע חומר גופו לקדושה עליונה."
        self.assertEqual(self.go([para("a", 1, plain)], "a", A[A.index("מְשַׁבֵּר"):A.index(" לִקְדוּשָּׁה")]), (1, "a", "משבר תאוותיו ומכניע חומר גופו"))

    def test_a_changed_letter_costs_a_little(self):
        score, line, words = self.go([para("b", 2, B.replace("תמיד", "תמד"))], "b", "הבינוני נלחם תמיד בהרהורי עבירה,")
        self.assertTrue(carry.LEAST <= score < 1)
        self.assertEqual((line, words), ("b", "הבינוני נלחם תמד בהרהורי עבירה,"))

    def test_other_words_are_no_place(self):
        self.assertLess(self.go([para("b", 2, "דבר אחר לגמרי נכתב כאן ואין לו שייכות"), *self.OLD[::2]], "b", "נלחם תמיד בהרהורי עבירה,")[0], carry.LEAST)

    def test_the_part_that_was_cut_off_is_found_under_its_new_id(self):
        at = B.index("ומסיח")
        self.assertEqual(self.go([para("b", 2, B[:at].strip()), para("new", 3, B[at:])], "b", "ומסיח דעתו מהם בשתי ידים"), (1, "new", "ומסיח דעתו מהם בשתי ידים"))

    def test_words_that_stand_in_two_new_places_go_to_neither(self):
        self.assertEqual(self.go([para("x", 1, "ועוד " + B), para("y", 2, B + " סוף")], "b", "נלחם תמיד בהרהורי עבירה,")[0], 0)

    def test_visits_are_moved_and_what_is_not_sure_is_held(self):
        text = B
        at = text.index("נלחם")
        rows = [{"qid": "cn:1", "s": 1, "e": 9, "sec": "w:1", "p": 2, "sure": True, "score": 90, "reads": [[1, 4, at, at + 24]]},
                {"qid": "cn:1", "s": 20, "e": 29, "sec": "w:1", "p": 3, "sure": True, "score": 90, "reads": [[20, 29, 0, 30]]}]
        new = [para("b", 1, "מילים חדשות " + B, "2"), para("c", 2, "דבר אחר לגמרי", "2")]
        out, held = carry.Carry(self.OLD, new).visits(rows, {("w:1", 2): "b", ("w:1", 3): "c"})
        self.assertEqual([(v["sec"], v["p"], v["e"], v["reads"]) for v in out], [("w:2", 1, 4, [[1, 4, at + 12, at + 36]])])
        self.assertEqual([(h["qid"], h["s"], h["id"], h["sure"]) for h in held], [("cn:1", 20, "c", True)])


class Package(unittest.TestCase):
    def test_a_module_is_read_as_data(self):
        self.assertEqual(fetch.module('export default {"a":1};\r\n'), {"a": 1})
        self.assertEqual(fetch.contents('import { defineBook } from "./index.js";\nexport const x = defineBook({"parts":[]}, {\n});'), {"parts": []})

    def test_a_placeholder_is_refused(self):
        f = io.BytesIO()
        with tarfile.open(fileobj=f, mode="w:gz") as t:
            data = json.dumps({"version": "0.0.0-stage"}).encode()
            m = tarfile.TarInfo("package/package.json")
            m.size = len(data)
            t.addfile(m, io.BytesIO(data))
        with self.assertRaisesRegex(AssertionError, "placeholder"):
            fetch.unpack(f.getvalue(), None)

    def test_a_note_begins_a_line_after_its_heading(self):
        self.assertEqual(package.breaks("הגהה ולפי"), [5])
        self.assertEqual(package.breaks("הגהה"), [])
        self.assertEqual(package.breaks("והגהה זו"), [])


class Committed(unittest.TestCase):
    def test_tanya_s_places_are_in_the_text_beside_them(self):
        b = books.Tanya()
        folder = os.path.join(books.DATA, b.folder)
        with open(os.path.join(folder, "manifest.json"), encoding="utf-8") as f:
            man = json.load(f)
        self.assertEqual(man["text_id"], b.text_id)
        size = {(f"{p['work']}:{p['section']}", p["p"]): len(p["text"]) for p in b.paras}
        for x in man["files"]["visits"]:
            for v in books._lines(os.path.join(folder, x["file"])):
                self.assertTrue(all(0 <= r[2] < r[3] <= size[v["sec"], v["p"]] for r in v["reads"]), v["qid"])

    def test_only_the_text_of_tanya_is_committed(self):
        for b in ("torah_or", "likkutei_torah", "derech_mitzvosecha"):
            self.assertFalse([f for f in os.listdir(books.DATA) if f.startswith(f"{b}-") and f not in (f"{b}-maamarim.jsonl", f"{b}-pages.jsonl")])


if __name__ == "__main__":
    unittest.main()
