"""python3 annotations/scripts/test_annotations.py      (no network, no model; writes only to a temporary folder)"""
import collections
import copy
import gzip
import hashlib
import io
import gzip
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import check as C         # noqa: E402
import guide as G         # noqa: E402
import job as J           # noqa: E402
import names as N         # noqa: E402
import public as P        # noqa: E402
import results as R       # noqa: E402
import source_text as X   # noqa: E402
import transcript as T    # noqa: E402
import wanted as W        # noqa: E402
import pick               # noqa: E402

EN = "so {i} we learn that the soul number{i} comes down here in order to make a home and that is the reason{i} why"


def doc(minutes=20, lang="en", qid="yt:1234", lp=-0.1):
    n = int(minutes * 60 / 10)
    segs = [[i * 10.0, i * 10.0 + 10, EN.format(i=i), lp, 0.0, 1.5] for i in range(n)]
    return {"note": "x", "format": 1, "qid": qid, "src": qid.split(":")[0], "id": int(qid.split(":")[1]),
            "audio": {"url": "u", "bytes": 1, "sha256": "a" * 64, "duration_s": minutes * 60.0}, "language": lang,
            "speech_s": minutes * 60.0, "segments": segs, "coverage": {"from_s": 0, "to_s": minutes * 60.0, "partial": False}}


def result(lo=0, hi=1200, card=True):
    """A right answer for doc(): the outline in 300 s sections, a story near the start, a citation near the end."""
    sect = lambda s, e: {"s": s, "e": e, "kind": "explanation", "title_en": "A home below", "title_he": "דירה בתחתונים",
                         "gist_en": "The soul comes down to make a home.", "gist_he": "הנשמה יורדת לעשות דירה", "ideas": ["soul"], "on_words": None, "depth": 1,
                         "stands_alone": True}  # noqa: E731
    late = int(hi // 10 - 2)
    core = {"recording": {"kind": "class", "setting": "class", "speakers": "one", "teacher_heard": None, "teacher_quote": None,
                          "occasion_heard": None, "occasion_quote": None, "part_heard": None, "continues": None, "sessions": [], "ends_midway": None},
            "card": {"title_en": "t", "title_he": "כ", "line_en": "l", "line_he": "ש", "summary_en": "s", "summary_he": "ס",
                     "questions": [], "translates": None, "assumes_en": None, "assumes_he": None} if card else None,
            "covers": [], "outline": [sect(s, min(s + 300, hi)) for s in range(int(lo), int(hi), 300)],
            "quality": {"score": 5, "garbled": [], "insufficient": False},
            "ratings": {"background": 2, "complexity": 1, "kabbalah": 1, "explained": 3}}
    first = int(lo // 10 + 1)
    items = {"moments": [{"kind": "story", "s": first * 10, "e": first * 10 + 30, "quote": f"soul number{first} comes down", "title_en": "a",
                          "title_he": "א", "gist_en": "g", "gist_he": "ג", "teaches_en": None, "teaches_he": None, "ideas": [], "persons": [], "whose": ["teacher"], "adds_en": None, "adds_he": None,
                          "stands_alone": True, "hedged": False, "prompted": False, "extent": "full", "basis": "not_said",
                          "heard_from": None, "place": None, "when": None}],
             "citations": [{"s": late * 10, "quote": f"the soul number{late} comes", "heard": "h", "guess": None, "role": "quoted", "conf": "low"}],
             "mentions": [], "terms_heard": [], "flags": []}
    return core, items


class PublicBuild(unittest.TestCase):
    """What leaves the private repository. Names and texts are invented."""
    FLAG = {"s": 100, "e": 130, "level": "hold", "touches": ["moments", "outline"], "public_title_en": None, "public_title_he": None,
            "public_text_en": None, "public_text_he": None}

    def show(self, change=lambda core, items: None, rebbe=False, allowed=frozenset({"plony"})):
        core, items = result()
        change(core, items)
        return P.show(core, items, allowed, rebbe, collections.Counter())

    def test_only_listed_fields_come_out(self):
        card, outline, moments = self.show()
        self.assertEqual(set(outline[0]), {"s", "e", "kind", "title_en", "title_he", "gist_en", "gist_he"})
        self.assertFalse({"quote", "persons", "whose", "heard_from", "ideas"} & set(moments[0]))
        self.assertEqual(set(card), {"title_en", "title_he", "line_en", "line_he", "summary_en", "summary_he", "questions"})

    def test_a_held_stretch_loses_its_moment_and_its_section_text(self):
        def change(core, items):
            items["flags"] = [{**self.FLAG, "s": 15, "e": 25}]
        _, outline, moments = self.show(change)
        self.assertEqual(moments, [])
        self.assertEqual((outline[0]["title_en"], outline[0]["gist_en"]), ("Explanation", None))
        self.assertEqual(outline[1]["title_en"], "A home below")

    def test_a_trim_shows_its_public_text_and_a_note_changes_nothing(self):
        trim = {**self.FLAG, "s": 15, "e": 25, "level": "trim", "public_title_en": "pt", "public_title_he": "פ", "public_text_en": "px", "public_text_he": "פפ"}
        moments = self.show(lambda c, i: i.update(flags=[trim]))[2]
        self.assertEqual((moments[0]["title_en"], moments[0]["gist_en"]), ("pt", "px"))
        moments = self.show(lambda c, i: i.update(flags=[{**trim, "level": "note"}]))[2]
        self.assertEqual(moments[0]["title_en"], "a")

    def test_a_flag_on_the_card_takes_the_card(self):
        self.assertIsNone(self.show(lambda c, i: i.update(flags=[{**self.FLAG, "touches": ["card"]}]))[0])

    def test_a_name_on_no_list_holds_the_text(self):
        def name(who):
            return lambda c, i: i["moments"][0].update(persons=[who], gist_en=f"Reb {who} said it.")
        self.assertEqual(self.show(name("Almony"))[2], [])
        self.assertEqual(len(self.show(name("Plony"))[2]), 1)
        self.assertEqual(self.show(lambda c, i: i["moments"][0].update(gist_en="Mr. Almony said it."))[2], [])      # not listed under persons
        self.assertEqual(self.show(lambda c, i: c["outline"][0].update(gist_he="סיפור על ר' אלמוני"))[1][0]["title_en"], "Explanation")

    def test_the_rebbes_voice_and_a_private_table_are_maps(self):
        for args in ({"rebbe": True}, {"change": lambda c, i: c["recording"].update(setting="private_farbrengen")}):
            card, outline, moments = self.show(**args)
            self.assertIsNone(card)
            self.assertEqual(moments, [])
            self.assertEqual({o["title_en"] for o in outline}, {"Explanation"})

    def test_an_unreadable_one_gives_nothing(self):
        self.assertEqual(self.show(lambda c, i: c["quality"].update(insufficient=True)), (None, [], []))

    def test_an_unapproved_language_is_taken_out(self):
        self.assertEqual(P.keep({"s": 1, "title_en": "a", "title_he": "א", "questions": [{"q_en": "b", "q_he": "ב"}]}, ["en"]),
                         {"s": 1, "title_en": "a", "questions": [{"q_en": "b"}]})

    def test_only_what_the_owner_switched_on_is_approved(self):
        """Hebrew and English since 2026-12-23. A language goes in config/release.json on the owner's word: change this test with it."""
        r = P.config("release")
        self.assertEqual((r["approved"], r["recordings"]), ({"he": ["en", "he"], "yi": [], "en": ["en", "he"]}, {}))

    def test_a_poor_transcript_is_marked(self):
        core = lambda grade, score: {"made": {"grade": grade}, "quality": {"score": score}}
        self.assertEqual([P.rough(core(*x)) for x in (("A", 3), ("B", 2), ("C", 4))], [False, True, True])

    def test_a_file_a_table_and_the_same_rows_give_the_same_bytes(self):
        with tempfile.TemporaryDirectory() as d:
            t = {("cards", "yt"): [{"qid": "yt:1", "title_he": "נר"}], ("cards", "rid"): [{"qid": "rid:1"}, {"qid": "rid:2"}]}
            files = P.write(d, t)
            self.assertEqual([(f["file"], f["rows"]) for f in files], [("cards-rid.jsonl.gz", 2), ("cards-yt.jsonl.gz", 1)])
            self.assertEqual(files, P.write(d, t))
            with gzip.open(os.path.join(d, "cards-yt.jsonl.gz"), "rt", encoding="utf-8") as f:
                self.assertEqual(json.loads(f.read()), {"qid": "yt:1", "title_he": "נר"})

    def test_a_passage_takes_the_parts_that_start_on_it_and_show_their_text(self):
        row = lambda s, title: {"s": s, "kind": "explanation", "title_en": title}  # noqa: E731
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(os.path.join(d, "config", "passages"))
            with open(os.path.join(d, "config", "passages", "aa.json"), "w", encoding="utf-8") as f:
                json.dump({"piece": "aa", "passages": [{"id": x, "title_en": x, "title_he": x} for x in ("lamp", "oil", "none")],
                           "places": {"yt:1": [[0, None], [10, "lamp"], [30, "oil"]], "yt:2": [[0, "none"]]}}, f)
            shown = {"yt:1": [row(0, "a"), row(10, "b"), row(20, "Explanation"), row(25, "c"), row(30, "d")]}
            self.assertEqual([(r["id"], r["at"]) for r in P.passages(d, shown)], [("lamp", [["yt:1", 10], ["yt:1", 25]]), ("oil", [["yt:1", 30]])])

    def test_without_the_private_list_fewer_names_pass(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertNotIn("plony", N.load(d))
            os.makedirs(os.path.join(d, "config"))
            with open(os.path.join(d, "config", "names.json"), "w", encoding="utf-8") as f:
                json.dump({"names": ["Reb Plony"], "as_misheard": [], "roles": [], "not_names": []}, f)
            self.assertIn("plony", N.load(d))


class SourceText(unittest.TestCase):
    def test_a_class_that_reads_a_chapter_gets_it_and_others_get_none(self):
        words = T.norm(X.page([("tanya/likkutei_amarim", "36")]))[2:]
        said = [[i * 6.0, i * 6.0 + 60, "דאס מיינט אז " + " ".join(words[i:i + 6]) + " און דער אויבערשטער וויל", 0] for i in range(0, 240, 6)]
        self.assertEqual(X.chapters(said), [("tanya/likkutei_amarim", "36")])
        self.assertEqual(X.chapters([[0, 9, "אמר רבי אלעזר בן עזריה הרי אני כבן שבעים שנה", 0]] * 40), [])
        self.assertEqual(X.chapters(doc()["segments"]), [])
        scattered = []                          # a few words of many chapters, as a class on another sefer has
        for n in range(1, 41):
            w = T.norm(X.page([("tanya/likkutei_amarim", str(n))]))[40:52]
            scattered += [[n * 14.0 + i, n * 14.0 + i + 1, " ".join(w[i:i + 2]), 0] for i in range(0, 12, 2)]
        self.assertEqual(X.chapters(scattered), [])

    def test_phrases_that_several_chapters_have_do_not_give_a_chapter(self):
        """A class on Torah Or repeats what Tanya says in many places; that is not reading a chapter of it."""
        words = [X.key(w) for w in T.norm(X.page([("tanya/shaar_hayichud", "7")]))[2:]]
        common = [r for r in dict.fromkeys(zip(words, words[1:], words[2:])) if X.owners().get(r, 0) > 1][:60]
        self.assertGreater(len(common), 20)
        said = [[i * 8.0, i * 8.0 + 8, " ".join(r) + " קקקקק", 0] for i, r in enumerate(common)]
        self.assertGreater(X.scores(said)[0][0], X.LEAST)
        self.assertEqual(X.chapters(said), [])


class Transcripts(unittest.TestCase):
    def test_words_are_compared_without_points_or_marks(self):
        self.assertEqual(T.norm('ל"ח, כָּל don\'t'), ["לח", "כל", "dont"])

    def test_copied_words_are_found_at_the_nearest_time(self):
        w = T.Words([[0, 10, "one two three", 0], [100, 110, "zero one two three", 0]])
        self.assertEqual(w.find("one two three"), [0.0, 102.5])
        self.assertEqual(w.nearest("One, two three", 90), 102.5)
        self.assertIsNone(w.nearest("two one", 0))

    def test_grades(self):
        self.assertEqual(T.grade(doc())[0], "A")
        self.assertEqual(T.grade(doc(lp=-0.2))[0], "B")
        self.assertEqual(T.grade(doc(lp=-0.4))[0], "C")
        self.assertEqual(T.grade(doc(), "yi")[0], "D")
        loops = doc()
        for s in loops["segments"][:80]:
            s[2] = "again and again and again and again and again and again"
        self.assertEqual(T.grade(loops)[0], "D")

    def test_yiddish_starts_at_c_and_other_speech_under_the_yiddish_model_is_d(self):
        d = doc(lang="yi", lp=-0.1)
        for s in d["segments"]:
            s[2] = "איז דאס נישט אויף דער וועלט און זיי האט געווען א גרויסע זאך " + s[2][:12]
        self.assertEqual(T.grade(d)[0], "C")
        for s in d["segments"]:
            s[2] = "הנשמה יורדת למטה כדי לעשות דירה בעולם הזה התחתון וזה תכלית הכוונה " + str(s[0])
        self.assertEqual(T.grade(d)[0], "D")

    def test_pages_fit_one_read_and_lose_nothing(self):
        segs = [[i, i + 1, "שלום עולם " * 20, 0] for i in range(400)]
        p = T.pages(segs)
        self.assertGreater(len(p), 1)
        self.assertEqual(sum(x.count("\n") for x in p), 400)
        self.assertTrue(all(T.tokens(x) < T.PAGE_TOKENS * 1.1 for x in p))

    def test_long_recordings_are_cut_with_an_overlap(self):
        self.assertEqual(len(T.windows(90 * 60)), 1)
        w = T.windows(3 * 3600)
        self.assertEqual(len(w), 3)
        self.assertEqual([b[0] for b in w[1:]], [a[2] for a in w[:-1]])
        self.assertTrue(all(a[1] == a[2] + 120 for a in w[:-1]))


class Checker(unittest.TestCase):
    def errors(self, change=None, d=None, **kw):
        core, items = result()
        if change:
            change(core, items)
        return "\n".join(C.check(d or doc(), core, items, **kw)[0])

    def test_a_right_answer_passes(self):
        self.assertEqual(self.errors(), "")

    def test_what_it_refuses(self):
        cases = {
            "not in the transcript": lambda c, i: i["moments"][0].update(quote="words never said here"),
            "the quote is at": lambda c, i: i["moments"][0].update(s=400, e=420),
            "copy 3 to 8": lambda c, i: i["moments"][0].update(quote="soul"),
            "nothing was copied from the last part": lambda c, i: i.update(citations=[]),
            "leaves 300-600 out": lambda c, i: c["outline"].pop(1),
            "before the last one ends": lambda c, i: c["outline"][1].update(s=200),
            "outline stops": lambda c, i: c["outline"].pop(),
            "archive id": lambda c, i: i["citations"][0].update(guess="piece:rebbe:5711:x"),
            "is missing": lambda c, i: i["moments"][0].pop("basis"),
            "unknown field": lambda c, i: c["card"].update(level="x"),
            "trim needs public_text": lambda c, i: i["flags"].append(
                {"s": 1, "e": 9, "category": "crude", "level": "trim", "reason": "r", "touches": ["outline"],
                 "public_title_en": "a", "public_title_he": "ב", "public_text_en": None, "public_text_he": None}),
            "card is null": lambda c, i: c.update(card=None),
            "should be true/false": lambda c, i: c["outline"][0].update(stands_alone="yes"),
            "is not a stretch": lambda c, i: i["moments"][0].update(e=5),
            "teacher_heard needs": lambda c, i: c["recording"].update(teacher_heard="Reb Yoel"),
        }
        for want, change in cases.items():
            with self.subTest(want):
                self.assertIn(want, self.errors(change))

    def test_code_puts_small_slips_right(self):
        core, items = result()
        items["citations"][0].update(conf="med", guess=" ")
        items["moments"][0]["quote"] = "soul number1 comes down here in order to make a home"
        C.tidy(core, items)
        self.assertEqual(items["moments"][0]["quote"], "soul number1 comes down here in order to")
        self.assertEqual((items["citations"][0]["conf"], items["citations"][0]["guess"]), ("medium", None))
        self.assertEqual(C.check(doc(), core, items)[0], [])

    def test_words_quoted_from_a_garbled_last_line_show_it_was_read(self):
        core, items = result()
        items["citations"] = []
        self.assertIn("nothing was copied", "\n".join(C.check(doc(), core, items)[0]))
        core["quality"]["garbled"] = [{"s": 1180, "e": 1180, "note": '"the soul number118" is unclear'}]
        self.assertEqual(C.check(doc(), core, items)[0], [])

    def test_a_recording_that_ends_in_song_has_nothing_to_copy_there(self):
        d = doc()
        d["segments"] = d["segments"][:90] + [[i * 100.0, i * 100.0 + 5, "ya ba bam", -0.1, 0, 1] for i in range(9, 12)]
        core, items = result()
        items["citations"][0].update(s=880, quote="the soul number88 comes")
        core["outline"] = core["outline"][:3] + [dict(core["outline"][3], kind="niggun")]
        self.assertEqual(C.check(d, core, items)[0], [])
        core["outline"][3]["kind"] = "lchaim"       # nor do l'chaims called across the room
        self.assertEqual(C.check(d, core, items)[0], [])
        self.assertTrue(any("last part" in e for e in C.check(doc(), core, items)[0]))
        core["outline"][3]["kind"] = "explanation"
        self.assertTrue(any("last part" in e for e in C.check(d, core, items)[0]))
        core["outline"][3]["kind"] = "niggun"       # calling speech a niggun does not hide that it was not read
        self.assertTrue(any("last part" in e for e in C.check(doc(), core, items)[0]))

    def test_talk_after_the_class_has_nothing_to_copy(self):
        core, items = result()
        items["citations"][0].update(s=880, quote="the soul number88 comes")
        self.assertTrue(any("last part" in e for e in C.check(doc(), core, items)[0]))
        core["outline"][3]["kind"] = "logistics"
        self.assertTrue(any("last part" in e for e in C.check(doc(), core, items)[0]))
        items["flags"] = [{"s": 900, "e": 1200, "category": "private", "level": "trim", "reason": "r", "touches": [], "public_title_en": "t",
                           "public_title_he": "כ", "public_text_en": "t", "public_text_he": "כ"}]
        self.assertEqual(C.check(doc(), core, items)[0], [])
        core["outline"][3]["kind"] = "dedication"           # a wish for a private person at the end: its words are a name
        self.assertEqual(C.check(doc(), core, items)[0], [])
        items["citations"][0].update(s=500, quote="the soul number50 comes")        # the class itself was not read to its end
        self.assertTrue(any("last part" in e for e in C.check(doc(), core, items)[0]))

    def test_an_unreadable_ending_has_nothing_to_copy(self):
        core, items = result()
        items["citations"][0].update(s=880, quote="the soul number88 comes")
        core["quality"]["garbled"] = [{"s": 900, "e": 1000, "note": "n"}]           # the text goes on after it
        self.assertTrue(any("last part" in e for e in C.check(doc(), core, items)[0]))
        core["quality"]["garbled"] = [{"s": 900, "e": 1200, "note": "n"}]
        self.assertEqual(C.check(doc(), core, items)[0], [])
        items["citations"][0].update(s=500, quote="the soul number50 comes")        # the rest was not read to its end
        self.assertTrue(any("last part" in e for e in C.check(doc(), core, items)[0]))

    def test_a_long_unreadable_ending_is_excused_only_when_it_is_nearly_empty(self):
        d = doc()
        d["segments"] = d["segments"][:30] + [[i * 100.0, i * 100.0 + 5, "thanks thanks please", -0.1, 0, 1] for i in range(3, 12)]
        core, items = result()
        items["moments"] = []
        items["citations"][0].update(s=280, quote="the soul number28 comes")
        self.assertTrue(any("last part" in e for e in C.check(d, core, items)[0]))
        core["quality"]["garbled"] = [{"s": 300, "e": 1105, "note": "n"}]
        self.assertFalse(any("last part" in e for e in C.check(d, core, items)[0]))
        self.assertTrue(any("last part" in e for e in C.check(doc(), core, items)[0]))      # fifteen minutes of real speech

    def test_two_unreadable_stretches_in_a_row_are_one_ending(self):
        core, items = result()
        items["citations"][0].update(s=680, quote="the soul number68 comes")
        core["quality"]["garbled"] = [{"s": 700, "e": 900, "note": "n"}, {"s": 910, "e": 1200, "note": "n"}]
        self.assertFalse(any("last part" in e for e in C.check(doc(), core, items)[0]))
        core["quality"]["garbled"][0]["e"] = 800                # readable lines between them
        self.assertTrue(any("last part" in e for e in C.check(doc(), core, items)[0]))

    def test_an_unreadable_last_line_counts_from_its_rounded_time(self):
        d = doc()
        d["segments"] = d["segments"][:90] + [[1181.58, 1182.44, "ya", -0.1, 0, 1]]
        core, items = result()
        items["citations"][0].update(s=880, quote="the soul number88 comes")
        core["quality"]["garbled"] = [{"s": 1182, "e": 1184, "note": "n"}]                  # the page shows 1182
        self.assertFalse(any("last part" in e for e in C.check(d, core, items)[0]))

    def test_the_place_of_a_section_is_optional_and_must_be_said_in_it(self):
        core, items = result()                          # a result of v1.0 has no such field
        self.assertEqual(C.check(doc(), core, items)[0], [])
        core["outline"][1]["place_heard"] = "soul number40"
        core["outline"][2]["place_heard"] = "soul number40"             # said in the section before
        core["outline"][3]["place_heard"] = "chapter 27"                # not said at all
        err, warn, _ = C.check(doc(), core, items)
        self.assertEqual(err, [])
        self.assertEqual([o.get("place_heard") for o in core["outline"]], [None, "soul number40", None, None])
        self.assertEqual(sum("place_heard" in w for w in warn), 2)
        core["outline"][0]["place_heard"] = 27
        self.assertTrue(any("place_heard" in e for e in C.check(doc(), core, items)[0]))

    def test_ratings_are_asked_from_v1_2_on(self):
        core, items = result()
        self.assertEqual(C.check(doc(), core, items)[0], [])
        self.assertEqual(C.unrated(core, "v1.2-daily"), [])
        for bad in (0, 4, "2", None, True):
            core["ratings"]["explained"] = bad
            self.assertTrue(any("ratings.explained" in e for e in C.check(doc(), core, items)[0]), bad)
        core["ratings"] = None
        self.assertEqual(len(C.unrated(core, "v1.2-daily")), 1)
        del core["ratings"]
        self.assertEqual(C.check(doc(), core, items)[0], [])            # a result of v1.1
        self.assertEqual([len(C.unrated(core, v)) for v in ("v1.1-text", "v1.2-text", "v1.10-text", "v2.0-text")], [0, 1, 1, 1])
        core["quality"]["insufficient"] = True
        self.assertEqual(C.unrated(core, "v1.2-text"), [])

    def test_the_ratings_of_a_long_recording_are_the_mean_of_its_parts(self):
        def part(lo, owned, n):
            core, items = result(lo, owned)
            core["ratings"] = n and dict.fromkeys(("background", "complexity", "kabbalah", "explained"), n)
            return lo, owned, core, items
        self.assertEqual(R.join([part(0, 3000, 1), part(3000, 6000, 2)])[0]["ratings"]["kabbalah"], 2)     # 1.5
        self.assertEqual(R.join([part(0, 3000, 1), part(3000, 6000, 1), part(6000, 9000, 2)])[0]["ratings"]["kabbalah"], 1)
        self.assertEqual(R.join([part(0, 3000, None), part(3000, 6000, 3)])[0]["ratings"]["kabbalah"], 3)
        self.assertIsNone(R.join([part(0, 3000, None)])[0]["ratings"])
        old = part(0, 3000, None)
        del old[2]["ratings"]
        self.assertNotIn("ratings", R.join([old])[0])

    def test_a_done_row_stays_done_when_only_the_minor_version_changes(self):
        row = {"qid": "yt:1", "content_id": "a" * 16}
        self.assertEqual(J.job_key(row, "v1.0", "opus"), J.job_key(row, "v1.1", "opus"))
        self.assertNotEqual(J.job_key(row, "v1.0", "opus"), J.job_key(row, "v2.0", "opus"))

    def test_a_gap_without_speech_is_no_gap(self):
        def late(core, items):
            core["outline"][1]["s"] = 450
        self.assertIn("leaves 300-450 out", self.errors(late))
        d = doc()
        d["segments"] = [s for s in d["segments"] if not 300 <= s[0] < 450]
        self.assertEqual(self.errors(late, d), "")

    def test_a_window_may_begin_in_the_middle_of_a_line(self):
        core, items = result(600, 1800, card=False)
        core["outline"][0]["s"] = 600
        core["card"] = result()[0]["card"]
        self.assertEqual(C.check(doc(30), core, items, 604.0, 1800.0, True)[0], [])
        self.assertEqual(core["outline"][0]["s"], 604.0)
        self.assertIsNone(core["card"])
        core["recording"]["sessions"] = [600, 900]
        self.assertEqual(C.check(doc(30), core, items, 604.0, 1800.0, True)[0], [])
        self.assertEqual(core["recording"]["sessions"], [604.0, 900])
        core["recording"]["sessions"] = [500]
        self.assertIn("500 is outside", "\n".join(C.check(doc(30), core, items, 604.0, 1800.0, True)[0]))

    def test_a_flag_on_one_line_is_a_stretch(self):
        core, items = result()
        items["flags"] = [{"s": 300, "e": 300, "category": next(iter(C.KINDS["category"])), "level": "note", "reason": "r", "touches": [],
                           "public_title_en": None, "public_title_he": None, "public_text_en": None, "public_text_he": None}]
        self.assertEqual(C.check(doc(), core, items)[0], [])
        self.assertEqual((items["flags"][0]["s"], items["flags"][0]["e"]), (299, 305))

    def test_a_quote_of_two_words_is_completed(self):
        core, items = result()
        items["moments"][0]["quote"] = "soul number1"
        self.assertEqual(C.check(doc(), core, items)[0], [])
        self.assertEqual(items["moments"][0]["quote"], "soul number1 comes")

    def test_every_shown_text_is_in_both_languages(self):
        core, items = result()
        items["moments"][0]["teaches_en"] = "a lesson"
        core["outline"][0]["gist_he"] = "English"
        err = "\n".join(C.check(doc(), core, items)[0])
        self.assertIn("teaches_he is null", err)
        self.assertIn("gist_he is not in Hebrew", err)

    def test_a_letter_copied_wrong_is_put_back(self):
        core, items = result()
        items["moments"][0]["quote"] = "suol number1 come down"
        self.assertEqual(C.check(doc(), core, items)[0], [])
        self.assertEqual(items["moments"][0]["quote"], "soul number1 comes down")
        items["moments"][0]["quote"] = "something else he never said"
        self.assertIn("not in the transcript", "\n".join(C.check(doc(), core, items)[0]))

    def test_words_said_once_settle_the_time(self):
        core, items = result()
        items["moments"][0].update(s=150, e=170)                 # the words are at 13
        err, _, fix = C.check(doc(), core, items)
        self.assertEqual(err, [])
        self.assertAlmostEqual(fix["moments[0].s"], 13, delta=2)
        items["moments"][0].update(s=0, e=1200, quote="soul number50 comes")
        err, _, fix = C.check(doc(), core, items)
        self.assertEqual((err, "moments[0].s" in fix, round(fix["moments[0].quote_s"])), ([], False, 503))
        core["outline"][-1]["e"] = 1230
        self.assertEqual(C.check(doc(), core, items)[0], [])
        self.assertEqual(core["outline"][-1]["e"], 1200)

    def test_short_recordings(self):
        d = doc(3)
        core, items = result(0, 180)
        self.assertIn("no outline", "\n".join(C.check(d, core, items)[0]))
        core["outline"] = []
        self.assertIn("summaries null", "\n".join(C.check(d, core, items)[0]))
        core["card"].update(summary_en=None, summary_he=None)
        self.assertEqual(C.check(d, core, items)[0], [])

    def test_times_are_moved_to_the_copied_words(self):
        core, items = result()
        items["moments"][0]["s"] = 0
        items["moments"][0]["e"] = 5
        self.assertAlmostEqual(C.check(doc(), core, items)[2]["moments[0].s"], 13, delta=2)
        core["covers"] = [{"s": 0, "e": 1200, "work_heard": "w", "place_heard": None, "guess": None, "mode": "reads",
                           "first_words": None, "last_words": "the soul number60 comes"}]
        self.assertAlmostEqual(C.check(doc(), core, items)[2]["covers[0].e"], 612, delta=4)


class Results(unittest.TestCase):
    def test_nothing_is_overwritten_and_current_is_chosen_by_rule(self):
        with tempfile.TemporaryDirectory() as repo:
            def put(name, **m):
                v = name.split(".", 1)[1].rsplit(".", 1)
                made = {"instructions": v[0], "model": v[1], "grade": "B", "language": "en", "date": "2027-01-01", **m}
                R.save(repo, "yt:7", name, {"made": made}, {"made": made})
            a, b, c = "a" * 16 + ".v1.0-text.opus", "b" * 16 + ".v1.2-text.opus", "c" * 16 + ".v2.0-text.opus"
            put(a)
            self.assertTrue(os.path.isdir(os.path.join(repo, "results", "yt", "07", "7")))
            with self.assertRaises(FileExistsError):
                put(a, grade="A")
            put(b, date="2027-02-01")
            self.assertEqual(R.current(repo, "yt:7"), b)          # same major, same grade: the newest
            put("d" * 16 + ".v1.1-text.opus", grade="A")
            self.assertEqual(R.current(repo, "yt:7")[0], "d")     # a better transcript
            put(c, grade="C")
            self.assertEqual(R.current(repo, "yt:7"), c)          # newer instructions
            self.assertEqual(R.current(repo, "yt:7", {"yt:7": a}), a)   # a person approved
            put("e" * 16 + ".v3.0-text.opus.w00")
            self.assertEqual(R.current(repo, "yt:7"), c)          # a part is never the whole


class Wanted(unittest.TestCase):
    def test_which_transcript(self):
        f = lambda q, lang, made, **k: dict({"qid": q, "lang": lang, "made": made, "partial": False, "uploaded": "x"}, **k)  # noqa: E731
        files = [f("yt:1", "yi", "1"), f("yt:1", "he", "2"), f("yt:2", "en", "1"), f("yt:2", "en", "3"),
                 f("yt:3", "en", "1", partial=True), f("yt:4", "en", "1", uploaded=None)]
        got, why = W.choose(files, {"yt:1": "yi", "yt:2": "en"})
        self.assertEqual({q: (r["lang"], r["made"]) for q, r in got.items()}, {"yt:1": ("yi", "1"), "yt:2": ("en", "3")})
        self.assertEqual(sum(why.values()), 3)

    def test_batches(self):
        rows = [{"dur": 600, "variant": "daily"}] * 7 + [{"dur": 3600, "variant": "text"}] * 60
        b = W.batches(rows, 3)
        self.assertEqual(list(b)[0], "b00003")
        jobs = [j for x in b.values() for j in x]
        self.assertEqual(sum(map(len, jobs)), 67)
        self.assertEqual([len(j) for j in jobs[:3]], [6, 1, 1])

    def test_a_picked_part_is_broad(self):
        def rec(key, teacher, work=(), genre=(), part=None, hours=1):
            t = {"speaker_id": teacher, "src": "cn", "series_id": f"s{teacher}", "work": list(work), "genre": list(genre), "part_no": part}
            return t, {"qid": f"cn:{key}", "dur": hours * 3600, "variant": "text", "content_id": "x", "version": "v1", "value": 1}
        tanya, torah_or = ["work:tanya/likkutei_amarim", "work:tanya"], ["work:torah_or"]
        some = [rec(k, 1, tanya, part=9 - k) for k in range(1, 9)] + [rec(20, 2, tanya), rec(30, 3, torah_or), rec(40, 4, genre=["genre:farbrengen"])]
        by, rows = {r["qid"]: t for t, r in some}, [r for _, r in some]
        got = [r["qid"] for r in pick.pick(rows, by, [], 5)]
        self.assertEqual(set(got[:4]) - {"cn:8"}, {"cn:20", "cn:30", "cn:40"})          # four teachers first, then more of one
        self.assertEqual(got[4], "cn:7")                                                # and of a series its first parts
        self.assertNotEqual(pick.pick(rows, by, [dict(rows[9], dur=900 * 3600)], 1)[0]["qid"], "cn:30")     # Torah Or was read a lot
        shares = pick.deal([r for _, r in some], 3)
        self.assertEqual(sorted(len(s) for s in shares), [3, 4, 4])
        self.assertEqual(sum(len(job) for b in pick.cut([dict(r, dur=10 * 3600) for r in rows]) for job in b), len(rows))
        self.assertEqual(len(pick.cut([dict(r, dur=10 * 3600) for r in rows])), 4)      # 30 h, 30 h, 30 h, 20 h

    def test_extra_series_go_to_the_later_list(self):
        rules = T.read_json(W.LATER)["teachers"]
        t = {"speaker_id": 58, "series_id": "sub:640:58", "work": ["work:tanya/shaar_hayichud"], "genre": []}
        self.assertTrue(W.later(t, rules))
        for change in ({"series_id": 1005623}, {"speaker_id": 40}, {"work": ["work:torah_or"]}, {"work": ["work:tanya_x"]},
                       {"genre": ["genre:farbrengen"]}, {"genre": ["genre:daily"]}):
            self.assertFalse(W.later({**t, **change}, rules), change)
        self.assertTrue(W.later({**t, "speaker_id": 8, "series_id": 715}, rules))
        self.assertFalse(W.later({**t, "speaker_id": 8, "series_id": 717}, rules))


def chapter(e=300):
    audio = lambda s, e: [{"qid": "rid:7", "s": s, "e": e, "role": "main"}]  # noqa: E731
    pair = lambda *fs: {f"{f}_{x}": {"en": "A home below", "he": "דירה בתחתונים"}[x] for f in fs for x in ("en", "he")}  # noqa: E731
    block = {"block_id": "b1", "kind": "mashal", "whose": ["teacher"], "audio": audio(0, e), **pair("title", "text"),
             **{f"{f}_{x}": None for f in ("question", "source") for x in ("en", "he")}}
    sec = {"section_id": "s1", "on_text": True, "audio": audio(0, e), "blocks": [block], **pair("title", "summary", "in_maamar")}
    return {"n": 1, "text_links": [], "covers": [{"qid": "rid:7", "s": 0, "e": 300}], "questions": [{"section_id": "s1", **pair("q")}], "terms": [], "sections": [sec], "omitted": [],
            "flags_handled": [], **pair("title", "line", "overview")}


class Guide(unittest.TestCase):
    segs = {"rid:7": doc(minutes=5)["segments"]}
    flag = {"s": 100, "e": 120, "level": "trim", "category": "politics"}

    def errors(self, ch, flags=()):
        return G.check(G.fill(ch, self.segs), self.segs, {"rid:7": list(flags)})[0]

    def test_a_right_chapter_passes(self):
        self.assertEqual(self.errors(chapter()), [])

    def test_times_run_to_the_end_of_the_last_line(self):
        a = G.snap({"qid": "rid:7", "s": 21, "e": 50, "role": "main"}, self.segs["rid:7"])
        self.assertEqual((a["s"], a["e"]), (20.0, 60.0))
        self.assertTrue(a["quote"].startswith("so 2 we learn"))

    def test_filling_again_changes_nothing(self):
        a = G.snap({"qid": "rid:7", "s": 21, "e": 39, "role": "main"}, self.segs["rid:7"])
        self.assertEqual(G.snap(a, self.segs["rid:7"]), a)

    def test_only_the_part_covered_must_be_accounted_for(self):
        ch = dict(chapter(e=100), covers=[{"qid": "rid:7", "s": 0, "e": 120}])
        self.assertEqual(self.errors(ch), [])

    def test_class_left_out_must_be_named(self):
        ch = chapter(e=100)
        self.assertIn("omitted does not name it", self.errors(ch)[0])
        ch["omitted"] = [{"qid": "rid:7", "s": 110, "e": 300, "reason": "logistics"}]
        self.assertEqual(self.errors(ch), [])

    def test_flags(self):
        self.assertIn("flags_handled", self.errors(chapter(), [self.flag])[0])
        self.assertIn("on hold", self.errors(chapter(), [dict(self.flag, level="hold")])[0])
        self.assertEqual(self.errors(dict(chapter(), flags_handled=[{"qid": "rid:7", "s": 100, "e": 120}]), [self.flag]), [])

    def test_both_languages_and_ids(self):
        ch = chapter()
        ch["sections"][0]["blocks"][0].update(text_he=None, block_id="s1")
        e = self.errors(ch)
        self.assertTrue(any("one language" in x for x in e) and any("used twice" in x for x in e))

    def test_a_place_that_is_not_clear_is_named(self):
        ch = chapter()
        b = ch["sections"][0]["blocks"][0]
        b.update(kind="explanation", text_en=None, text_he=None)
        self.assertIn("no text", self.errors(ch)[0])
        b["audio"][0]["role"] = "unclear"
        self.assertEqual(self.errors(ch), [])
        page = G.preview(ch, [{"qid": "rid:7", "n": 1, "audio_url": "https://a/x.mp3"}])
        self.assertIn("The transcript wasn't clear enough here.", page)
        self.assertNotIn("None", page)
        b.update(text_en="So he said.", text_he="כך אמר.")
        self.assertIn("rests only on", self.errors(ch)[0])

    def test_published_fields_only(self):
        ch = dict(G.fill(chapter(), self.segs), class_seconds=300, notes=["private"], made={}, omitted=[{"note": "private"}])
        ch["sections"][0].update(ord=1, opening_words_method="private")
        ch["sections"][0]["blocks"][0].update(ord=1, begins_class="private")
        out = G.shown(ch)
        self.assertFalse({"notes", "made", "omitted", "flags_handled", "covers"} & set(out))
        self.assertNotIn("private", json.dumps(out))
        self.assertNotIn("quote", json.dumps(out))
        self.assertIn(("b1", "A home below"), list(G.texts(out)))

    def test_preview_escapes(self):
        ch = chapter()
        ch["sections"][0]["blocks"][0]["text_en"] = "<script>x</script> *bittul*"
        page = G.preview(ch, [{"qid": "rid:7", "n": 1, "audio_url": "https://a/x.mp3"}])
        self.assertIn("&lt;script&gt;x&lt;/script&gt; <i>bittul</i>", page)
        self.assertIn("https://a/x.mp3#t=0,300", page)

    def test_preview_of_a_whole_guide(self):
        two = chapter()
        two.update(n=2, terms=[{"term_id": "bittul", "term_en": "bittul", "term_he": "ביטול", "gloss_en": "yielding", "gloss_he": "התבטלות"}])
        two["sections"][0]["blocks"][0]["block_id"] = "b2"
        guide = {"title_en": "G", "title_he": "ג", "line_en": "l", "line_he": "ש", "overview_en": "o", "overview_he": "ס", "text_links": []}
        page = G.preview([chapter(), two], (), guide)
        for x in ('id="en-front"', 'href="#en-ch2"', 'href="#he-b2"', "yielding", 'id="he-ch1"'):
            self.assertIn(x, page)


class PublicGuides(unittest.TestCase):
    """public.py copies the guides that are switched on, and says what stops one."""
    off = {"sources": [], "speakers": [], "recordings": []}

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        folder = os.path.join(self.tmp.name, "guides", "g1")
        os.makedirs(folder)
        with open(os.path.join(folder, "guide.json"), "w") as f:
            json.dump({"guide_id": "g1", "teacher_id": 5, "classes": [{"qid": "rid:7"}]}, f)

    def test_a_guide_that_is_missing_stops_the_build(self):
        self.assertEqual(P.guides(self.tmp.name, self.tmp.name, [], self.off), ([], []))
        self.assertIn("not in the private repository", P.guides(self.tmp.name, self.tmp.name, ["g2"], self.off)[1][0])

    def test_one_that_is_switched_off_is_left_out(self):
        for off in ({"speakers": [5]}, {"recordings": ["rid:7"]}, {"sources": ["rid"]}):
            self.assertEqual(P.guides(self.tmp.name, self.tmp.name, ["g1"], {**self.off, **off}), ([], []))

    def test_one_that_is_not_released_is_not_copied(self):
        self.assertIn("release.json", G.publish(os.path.join(self.tmp.name, "guides", "g1"), self.tmp.name)[0])


class WholeRun(unittest.TestCase):
    """prepare, an agent's files, finish, push: a short class, a two-part one, a bad answer, a rough transcript."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.repo, self.work = (os.path.join(self.tmp.name, x) for x in ("repo", "work"))
        os.makedirs(self.repo)

    def row(self, d, **k):
        data = json.dumps(d).encode()
        p = os.path.join(self.tmp.name, d["qid"].replace(":", "-") + ".json.gz")
        with open(p, "wb") as f:
            f.write(gzip.compress(data))
        return dict({"qid": d["qid"], "content_id": hashlib.sha256(data).hexdigest()[:16], "path": p, "variant": "text",
                     "dur": d["audio"]["duration_s"], "lang": d["language"]}, **k)

    def run_job(self, *a):
        out = io.StringIO()
        with redirect_stdout(out):
            J.main([*a, "--repo", self.repo, "--work", self.work, "--session", "s1", "--model", "opus"])
        return out.getvalue()

    def answer(self, folder, core, items, done=True):
        for n, x in (("core", core), ("items", items)):
            with open(os.path.join(self.work, "jobs", folder, n + ".json"), "w", encoding="utf-8") as f:
                json.dump(x, f, ensure_ascii=False)
        if done:
            open(os.path.join(self.work, "jobs", folder, "done.txt"), "w").close()

    def test_run(self):
        rough = doc(qid="yt:3")
        for s in rough["segments"]:
            s[2] = "la"
        rows = os.path.join(self.tmp.name, "rows.json")
        with open(rows, "w") as f:
            json.dump([[self.row(doc())], [self.row(doc(120, qid="yt:2"))], [self.row(rough)], [self.row(doc(qid="yt:4"))]], f)
        listed = [dict(self.row(doc(qid=q)), version="v1") for q in ("yt:9000001", "yt:9000002")]
        for part, name, some in (("batches", "b00001", listed), ("later", "l00001", listed[1:]), ("picked", "p00001", listed[:1])):
            os.makedirs(os.path.join(self.repo, "wanted", part))
            with open(os.path.join(self.repo, "wanted", part, name + ".json"), "w") as f:
                json.dump([some], f)
        for batch, want in (("b00001", ["yt-9000001"]), ("l00001", ["yt-9000002"]), ("p00001", ["yt-9000001"])):       # what is on the later list waits there
            self.run_job("prepare", "--batch", batch)
            self.assertEqual([os.path.basename(x) for t in T.read_json(os.path.join(self.work, "tasks.json")) for x in t["folders"]], want)
            shutil.rmtree(self.work)
        self.run_job("prepare", "--rows", rows)
        tasks = T.read_json(os.path.join(self.work, "tasks.json"))
        self.assertEqual(len(tasks), 4)                                         # yt:1234, yt:2 in two parts, yt:4
        self.assertIn("card is null", tasks[1]["prompt"])
        self.answer("yt-1234", *result(), done=False)
        self.assertEqual(eval(self.run_job("finish").splitlines()[0]), {"not written yet": 4})     # files without done.txt wait
        self.answer("yt-1234", *result())
        self.answer("yt-2-w00", *result(0, 3720, card=False))
        self.answer("yt-2-w01", *result(3600, 7200, card=False))
        bad = copy.deepcopy(result())
        bad[1]["moments"][0]["quote"] = "never said by anyone"
        self.answer("yt-4", *bad)
        self.assertIn("'to correct': 1", self.run_job("finish"))
        self.assertIn("never said", T.read(os.path.join(self.work, "jobs", "yt-4", "errors.txt")))
        again = T.read_json(os.path.join(self.work, "again.json"))
        self.assertEqual(len(again), 2)                                         # the correction, and the long one's card
        with open(os.path.join(again[1]["folders"][0], "card.json"), "w", encoding="utf-8") as f:
            json.dump(result()[0]["card"], f)
        self.assertNotIn("'failed'", self.run_job("finish"))                    # the same wrong files are not a second try
        self.assertEqual(len(T.read_json(os.path.join(self.work, "again.json"))), 1)
        self.answer("yt-4", *bad)
        self.assertIn("'failed': 1", self.run_job("finish"))
        st = {r["qid"]: r["status"] for r in R.statuses(self.repo).values()}
        self.assertEqual(st, {"yt:1234": "done", "yt:2": "done", "yt:3": "skipped", "yt:4": "failed"})
        core, items = R.load(self.repo, "yt:2", R.current(self.repo, "yt:2"))
        self.assertEqual((core["outline"][0]["s"], core["outline"][-1]["e"]), (0, 7200))
        self.assertTrue(all(a["e"] <= b["s"] for a, b in zip(core["outline"], core["outline"][1:])))
        self.assertEqual(len(items["moments"]), 2)
        self.assertIsNotNone(core["card"])
        self.assertIn("0 agents to start", self.run_job("prepare", "--rows", rows))   # nothing is done twice

    def test_an_hour_without_speech_needs_no_agent(self):
        d = doc(180, qid="yt:9")
        d["segments"] = [x for x in d["segments"] if not 3590 <= x[0] < 7330]
        d["speech_s"] = 7060.0
        rows = os.path.join(self.tmp.name, "rows.json")
        with open(rows, "w", encoding="utf-8") as f:
            json.dump([[self.row(d)]], f)
        self.assertIn("2 agents to start", self.run_job("prepare", "--rows", rows))
        tasks = T.read_json(os.path.join(self.work, "tasks.json"))
        self.assertEqual(["goes on" in t["prompt"] for t in tasks], [True, False])
        self.answer("yt-9-w00", *result(0, 3600, card=False))
        core, items = result(7200, 10800, card=False)
        core["outline"][0]["s"] = 7330
        items["moments"][0].update(s=7400, e=7430, quote="soul number740 comes down")
        self.answer("yt-9-w02", core, items)
        self.assertIn("'cards to write': 1", self.run_job("finish"))
        again = T.read_json(os.path.join(self.work, "again.json"))
        with open(os.path.join(again[0]["folders"][0], "card.json"), "w", encoding="utf-8") as f:
            json.dump(result()[0]["card"], f)
        self.assertIn("'saved': 1", self.run_job("finish"))
        self.assertEqual(R.load(self.repo, "yt:9", R.current(self.repo, "yt:9"))[0]["quality"]["score"], 5)

    def test_two_sessions_push(self):
        g = lambda *a, cwd=None: subprocess.run(["git", *a], cwd=cwd, check=True, capture_output=True)  # noqa: E731
        bare = os.path.join(self.tmp.name, "bare.git")
        g("init", "-q", "--bare", "-b", "main", bare)
        clones = [os.path.join(self.tmp.name, f"c{i}") for i in (0, 1)]
        for i, c in enumerate(clones):
            g("clone", "-q", bare, c)
            for k, v in (("user.email", "t@example.com"), ("user.name", "t"), ("commit.gpgsign", "false")):
                g("config", k, v, cwd=c)
            if i == 0:
                open(os.path.join(c, "README.md"), "w").close()
                g("checkout", "-q", "-B", "main", cwd=c)
                g("add", ".", cwd=c)
                g("commit", "-q", "-m", "start", cwd=c)
                g("push", "-q", "origin", "main", cwd=c)
        g("config", "--unset-all", "remote.origin.fetch", cwd=clones[1])       # as a shallow clone of an empty repository
        g("update-ref", "-d", "refs/remotes/origin/main", cwd=clones[1])
        for i, c in enumerate(clones):
            R.save(c, f"yt:{i}", "a" * 16 + ".v1.0-text.opus", {"made": {}}, {"made": {}})
            R.record(c, f"s{i}", {"job": str(i), "status": "done", "at": "1"})
        for i, c in enumerate(clones):
            with redirect_stdout(io.StringIO()):
                J.main(["push", "--repo", c, "--session", f"s{i}"])
        names = subprocess.run(["git", "ls-tree", "-r", "--name-only", "main"], cwd=bare, capture_output=True, text=True).stdout
        self.assertEqual(names.count("core.json"), 2)


if __name__ == "__main__":
    unittest.main()
