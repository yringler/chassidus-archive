"""python3 annotations/scripts/test_rate_text.py      (no network, no model; writes only to a temporary folder)"""
import io
import json
import os
import sys
import tempfile
import unittest
from contextlib import redirect_stdout

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rate_text as RT               # noqa: E402
import transcript as T               # noqa: E402


class RateText(unittest.TestCase):
    """A Tanya of three short chapters."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = tmp.name
        RT.J.write(os.path.join(self.tmp, "manifest.json"), json.dumps({"texts": {"tanya": {"files": [{"file": "t.jsonl"}]}}}))
        rows = [{"work": "tanya/likkutei_amarim", "section": str(n), "p": p, "id": f"{n}.{p}", "text": f"וְהִנֵּה {n}"} for n in (1, 2, 3) for p in (1, 2)]
        RT.J.write(os.path.join(self.tmp, "t.jsonl"), "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows))
        self.texts = RT.Texts(self.tmp, self.tmp)

    def run_(self, command, work, *args):
        out = io.StringIO()
        with redirect_stdout(out):
            RT.main([command, "--work", os.path.join(self.tmp, work), "--books", "tanya", *args], self.texts)
        return out.getvalue()

    def answer(self, work, text):
        RT.J.write(os.path.join(self.tmp, work, "g000", "out.txt"), text)

    def test_a_run_and_a_second_reader(self):
        self.assertIn("3 texts", self.run_("prepare", "a"))
        page = T.read(os.path.join(self.tmp, "a", "g000", "p01.txt"))
        self.assertIn("=== 1 | Tanya | likkutei_amarim | 1\nוהנה 1\nוהנה 1\n", page)           # without points
        self.assertIn("### Ratings", T.read(os.path.join(self.tmp, "a", "rate.md")))
        self.assertIn("again", self.run_("finish", "a"))
        self.answer("a", "1 b1 c2 k3 e1\n2 b2 c2 k2 e3\n3 b1 c1 k1 e3\n")
        self.assertIn("'rated': 3", self.run_("finish", "a"))
        self.assertIn("'rated': 0", self.run_("finish", "a"))
        saved = T.read(self.texts.path("tanya"))
        first = json.loads(saved.splitlines()[0])
        self.assertEqual((first["sec"], first["background"], first["explained"], first["from"]), ("tanya/likkutei_amarim:1", 1, 1, "text"))
        self.assertIn("0 texts", self.run_("prepare", "b"))                     # nothing left
        self.assertIn("3 texts", self.run_("prepare", "c", "--again"))
        self.answer("c", "1 b1 c2 k1 e1\n2 b2 c1 k2 e3\n3 b1 c1 k1 e3\n")
        said = self.run_("compare", "c")
        self.assertIn("complexity 2, kabbalah 2, explained 3. Two levels apart: 1", said)
        self.run_("finish", "c")
        self.assertEqual(T.read(self.texts.path("tanya")), saved)               # the first reader's stay

    def test_pages_lose_nothing(self):
        rows = [{"head": "x", "text": "מלה " * 20000}, {"head": "y", "text": "א" * (RT.PAGE + 5)}]
        out = RT.pages(rows)
        self.assertTrue(all(0 < len(p) <= RT.PAGE for p in out))
        self.assertEqual("".join(out), "".join(f"=== {n} | {r['head']}\n{r['text']}\n\n" for n, r in enumerate(rows, 1)))

    def test_a_sample_is_the_same_each_time_and_in_order(self):
        rows = [{"key": str(n)} for n in range(50)]
        few = RT.sample(rows, 5)
        self.assertEqual((few, len(few)), (RT.sample(rows[::-1], 5)[::-1], 5))


if __name__ == "__main__":
    unittest.main()
