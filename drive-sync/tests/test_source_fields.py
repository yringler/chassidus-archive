"""Tests of source_fields: what a copied Drive's folders and file names say. Run: python3 -I drive-sync/tests/test_source_fields.py"""
import collections
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "scripts"))
import shards  # noqa: E402
import source_fields as F  # noqa: E402

PROJECTS = ("mayonei", "heichalmonsey", "alperowitz", "klyne", "greenwald", "kaplan", "dalfin")


def test_quotes():
    assert F.tidy("לקו''ת תשע”ט ר׳") == "לקו\"ת תשע\"ט ר'"


def test_without_top():
    r = {"drive_path": "A/b/c.mp3"}
    assert F.without_top(r, "A")["drive_path"] == "b/c.mp3" and r["drive_path"] == "A/b/c.mp3"
    assert F.without_top(r, None) == r and F.without_top({"drive_path": "A2/c.mp3"}, "A")["drive_path"] == "A2/c.mp3"


def test_parts():
    for name, want in {
        "לקוטי אמרים תניא פרק ל\"ה חלק א' הרב נפתלי ערלנגר": (1, "title_chelek"),
        "שיעור 7 - ד\"ה ויצא": (7, "title_part_word"),
        "התוועדות ט''ו אלול תש''פ - 3of7": (3, "title_part_word"),
        "Tanya - Igeres HaKodesh 03 [Siman 4 - Part 1] (4 Shevat 5784)": (3, "title_number"),   # the class, not its siman's part
        "58 PEREK 40": (58, "title_number"),                                                      # a chapter is no part
        "Igeres Hateshuvah Perek 6": (None, ""),
        "al ken r zusha (3)": (3, "title_number"),
    }.items():
        assert F.parts_of(name) == want, (name, F.parts_of(name))


def test_class_date():
    d = F.class_date
    assert d(["Kuntres HaTefila 08 (7 Av 5784)"], loose=False) == (5784, 11, 7, "file")
    assert d(["ציון במשפט (א מנחם-אב תשפו)"], loose=False)[:3] == (5786, 11, 1)
    assert d(["20", 'זלמן גופין י"ז סיון תשסה']) == (5765, 9, 17, "folder")
    # the day in the file's name, the year on its folder
    assert d(['התוועדות י"ט כסלו', 'תשפ"ד'])[:3] == (5784, 3, 19)
    # a text's own year is not the class's: the hemshech of 5666, the maamar of 5670
    assert d(["עמוד רנ 02", 'המשך החודש ס"ו'], loose=False)[0] is None
    assert d(['ד"ה בסוכות תשבו עת"ר חלק ד\''], loose=False)[0] is None
    # a class before the day, and a festival, give the year only
    assert d(['שיעור הכנה ליום כיפור תשפ"ו'])[:3] == (5786, None, None)
    assert d(['התוועדות שבועות תשס"ז'])[:3] == (5767, None, None)


def test_subject_text():
    assert "cal:10-03" in F.cal_text_sids("02 ג' תמוז") and "cal:10-02" not in F.cal_text_sids("02 ג' תמוז")
    assert F.cal_text_sids("התוועדות שמחת בית השואבה") == F.cal_text_sids("התוועדות סוכות")


def test_hemshech_names():
    assert F.hemshech_words("391 - Boker V'Yoda - Zos Chukas 5674.mp3") == "בוקר ויודע"      # the first one named
    assert F.hemshech_words("levushim 10") == ""


def test_bare():
    assert F.BARE.match("05") and F.BARE.match("Shiur 3 (160-1)") and F.BARE.match("חלק ג'")
    assert not F.BARE.match("הלכות טהרה") and not F.BARE.match("Nefesh HaSichlis 04")


def test_teachers():
    T = F.Teachers(json.loads((HERE.parent / "data/teachers.json").read_text(encoding="utf-8")))
    assert [n["id"] for n in T.find("תניא פרק ל''ב הרב זלמן גופין")] == [40]
    assert len(T.find("התוועדות ג' תמוז הרב שלמה זרחי והרב יקותיאל פלדמן")) == 2
    assert T.find("הכנה לפסח בביהמ''ד מעייני ישראל") == []


def test_teachers_by_project():
    T = F.Teachers(json.loads((HERE.parent / "data/teachers.json").read_text(encoding="utf-8")))
    # one name, two men: the channel of Monsey alone says which
    names = [n for n in json.loads((HERE.parent / "data/teachers.json").read_text(encoding="utf-8"))["names"] if n.get("projects")]
    assert names, "no name is held to a project"
    # what came before another man's speech is not his
    assert T.find("מלוה מלכה 06 (לפני נאום הרב גרינוואלד)") == []


def test_english_days():
    d = F.ED.english_days
    assert d("Yud Tes Kislev Farbrengen 2021") == ["cal:03-19"]
    assert d("24 Teves, 2025 Farbrengen, Montreal") == ["cal:04-24"]
    assert d("Lag Bomer Farbrengen 5780-2020") == ["cal:08-18"]
    assert d("Rosh Chodesh Adar 2023 Farbrengen") == ["cal:06-01"]
    assert d("Pre- Tishe b'Av Farbrengen") == ["cal:11-09"]
    assert d("Teshuva: How do you do it?") == [] and d("Tanya Kuntres Acharon 4b") == []


def test_near_upload():
    D = F.CR.unified().D
    near = lambda s, up: F.ED.near_upload(s, up, D.to_gregorian, D.hebrew_year_of)  # noqa: E731
    y, g = near("cal:03-19", "2021-11-24")            # 19 Kislev 5782 was 23 November 2021
    assert (y, g.isoformat()) == (5782, "2021-11-23")
    assert near("cal:03-19", "2022-03-01") is None    # put up months later: the video says no year
    assert near("cal:03-19", "2021-11-20") is None    # before the day


def test_committed():
    """Every copied file and video has one row and its place in r2/, with a known speaker or a name, known subjects, and a method beside each derived value."""
    root = HERE.parent.parent
    speakers = {r["speaker_id"] for r in shards.read_shards(str(root / "unified/data/speakers"))}
    known = {r["sid"] for r in shards.read_shards(str(root / "unified/data/subjects"))} | {r["sid"] for r in shards.read_shards(str(root / "unified/data/pieces"))}
    keys = collections.Counter()
    for p in PROJECTS:
        d = root / p / "data"
        rows = shards.read_shards(str(d / "archive_ids"))
        files = {r["key"] for r in F.table(d / "audio/files") if r["status"] == "uploaded"}
        items = {r["item_id"]: r["key"] for r in shards.read_shards(str(d / "items"))}
        files |= {items["yt:" + r["video_id"]] for r in F.table(d / "youtube/audio_pass") if r["state"] == "uploaded"}      # the channel's videos in R2
        files -= {k for k, r in F.settled(root / p).items() if r["outcome"] == "copy"}          # the transcripts found them to be copies
        assert {r["key"] for r in rows} == files and len(rows) == len(files), p
        at = {r["key"]: r for r in shards.read_shards(str(d / "r2"))}
        assert set(at) == files and all(x["public_url"].startswith("https://") and x["r2_key"].startswith(p + "/") for x in at.values()), p
        keys.update(r["key"] for r in rows)
        here = known | ({r["sid"] for r in shards.read_shards(str(d / "pieces"))} if (d / "pieces").exists() else set())
        series = {r["series_key"] for r in shards.read_shards(str(d / "series"))}
        for r in rows:
            assert r["unified_speaker_id"] is None or r["unified_speaker_id"] in speakers, r["key"]
            sids = [s for f in F.FACETS for s in r[f]]
            assert set(sids) == set(r["subject_methods"]) and set(sids) <= here, (p, r["key"], set(sids) - here)
            for v, m in (("unified_speaker_id", "speaker_method"), ("taught_year", "date_method"), ("part_no", "part_no_method"),
                         ("spoken_lang", "spoken_lang_method"), ("series_key", "series_method"), ("place", "place_method")):
                assert bool(r[v]) == bool(r[m]) or r[m] == "none_niggun", (p, r["key"], v)          # a niggun has no language
            assert not r["series_key"] or r["series_key"] in series
            assert not (r["recorded_date"] and r["date_ceiling"]) or r["recorded_date"] <= r["date_ceiling"]
    assert max(keys.values()) == 1, "a key in two projects"


def test_dalfin_runs():
    """Rabbi Dalfin's daily class: each run of one maamar is one series in the order given, and a Tanya title's chapter is a section."""
    d = HERE.parent.parent / "dalfin/data"
    rows = shards.read_shards(str(d / "archive_ids"))
    name = {s["series_key"]: s["name"] for s in shards.read_shards(str(d / "series"))}
    runs = collections.defaultdict(list)
    for r in rows:
        if r["series_method"] == "title_course":
            runs[name[r["series_key"]]].append(r)
    assert len(runs) >= 30 and sum(map(len, runs.values())) >= 300
    assert {n for n in runs if "מצה זו" in n} == {'ד"ה מצה זו תש"ד (2020)', 'ד"ה מצה זו תש"ד (2021)'}
    for n, rs in runs.items():
        rs.sort(key=lambda r: r["series_pos"])
        assert [r["date_ceiling"] for r in rs] == sorted(r["date_ceiling"] for r in rs), n
    by = {r["title"]: r for r in rows}
    r = next(r for t, r in by.items() if "Igeres HaKodesh 26c" in t)
    assert r["section"] == ["sec:tanya/igeres_hakodesh:26"] and r["subject_methods"]["sec:tanya/igeres_hakodesh:26"] == "title_chapter"


def test_dalfin_series_names():
    """His two Igeres HaKodesh playlists are one series, by siman and his letter; the names his assistant corrected (2026-12-27)."""
    d = HERE.parent.parent / "dalfin/data"
    series = {s["name"]: s for s in shards.read_shards(str(d / "series"))}
    assert not [n for n in series if "Mitzvasecha" in n or n == "Sand mm"] and series["Reb Menachem Mendel Sand"]["members"] == 4
    ik = [n for n in series if "Igeres HaKodesh" in n]
    assert ik == ["Tanya - Igeres HaKodesh"]
    rows = sorted((r for r in shards.read_shards(str(d / "archive_ids")) if r["series_key"] == series[ik[0]]["series_key"]), key=lambda r: r["series_pos"])
    got = [m[1] for r in rows for m in [re.search(r"(?i)igeres hakodesh (\d+[a-z]?)(?![a-z])", r["title"])] if m]
    order = [(int(re.match(r"\d+", g)[0]), g[-1] if g[-1].isalpha() else "") for g in got]
    assert len(rows) >= 81 and order == sorted(order), got
    gone = json.loads((d / "series_retired.json").read_text(encoding="utf-8"))["retired"]
    keys = {s["key"] for s in series.values()}
    assert [g["to"] for g in gone] == [series[ik[0]]["key"]] and not keys & {g["key"] for g in gone}


def test_chapter_letter():
    m = {"perek_re": r"(?i)igeres hakodesh #?(\d{1,2})"}
    for title, want in {"Kindness - Igeres HaKodesh 10a - R": "a", "Igeres HaKodesh 29c- R": "c", "Igeres HaKodesh 16-RC": "", "Igeres HaKodesh 27 #1": ""}.items():
        assert F.chapter_letter(m, title) == want, title
    assert F.chapter_letter({}, "Igeres HaKodesh 10a") == ""


def test_told_order():
    """A playlist in the wrong order is put in the order he gave the classes; one in order, or in chapters, is left alone."""
    def rows(*x, how="folder_map"):
        return [{"part_no": n, "date_ceiling": d, "subject_methods": {"s": how}} for n, d in x]
    nums = lambda m: [r["part_no"] for r in m]  # noqa: E731
    back = rows((None, "2026-05-09"), (4, "2026-05-04"), (2, "2026-05-03"), (3, "2026-05-03"), (1, "2026-05-01"))
    assert nums(F.told_order(back)) == [1, 2, 3, 4, None]
    # nearly all numbered: the number, where a late upload has the wrong day
    assert nums(F.told_order(rows(*[(n, f"2026-05-{n:02}") for n in range(12, 1, -1)], (1, "2026-06-01")))) == list(range(1, 13))
    good = rows((1, "2026-05-09"), (2, "2026-05-01"), (None, "2026-04-01"))
    assert F.told_order(good) is good
    ch = rows((2, "2026-05-02"), (1, "2026-05-01"), how="title_chapter")
    assert F.told_order(ch) is ch


def test_dalfin_playlists():
    """His playlists that YouTube lists newest first, and the Tanya class of 2023, which it lists in no order."""
    d = HERE.parent.parent / "dalfin/data"
    name = {s["series_key"]: s["name"] for s in shards.read_shards(str(d / "series"))}
    got = collections.defaultdict(list)
    for r in sorted((r for r in shards.read_shards(str(d / "archive_ids")) if r["series_key"]), key=lambda r: r["series_pos"]):
        got[name[r["series_key"]]].append(r["part_no"])
    for n in ("Aron Dalfin", 'ד"ה ואתה תצוה תשמ"א', 'ד"ה ביום עשתי עשר יום תשל"א', 'ד"ה באתי לגני תשי"א'):
        p = [x for x in got[n] if x]
        assert len(p) >= 7 and p == sorted(p), n
    assert got["Tanya"][:12] == list(range(1, 13)) and got["Tanya"][39:41] == [38, 39]


def test_dalfin_by_hand():
    """by_hand.json: the Tanya chapters read from transcripts, which go through the book in the order of the days, and the talks grouped by hand."""
    d = HERE.parent.parent / "dalfin/data"
    hand = json.loads((d / "by_hand.json").read_text(encoding="utf-8"))
    rows = {r["video_id"]: r for r in shards.read_shards(str(d / "archive_ids"))}
    series = {s["series_key"]: s for s in shards.read_shards(str(d / "series"))}
    for v, sid in hand["sections"].items():
        r = rows[v]
        assert r["section"] == [sid] and r["subject_methods"][sid] == "transcript_read" and "work:" + sid[4:].split(":")[0] in r["work"], r["title"]
    tanya = sorted((r for r in rows.values() if r["series_key"] and series[r["series_key"]]["name"] == "Tanya"), key=lambda r: r["series_pos"])
    assert all(r["section"] for r in tanya)
    ch = [int(m[1]) for r in tanya for m in [re.fullmatch(r"sec:tanya/likkutei_amarim:(\d+)", r["section"][0])] if m]
    assert ch == sorted(ch) and ch[0] == 1 and ch[-1] == 53
    for g in hand["groups"]:
        assert 2 <= len(g["videos"]) <= 60, g["name"]
        got = {(series[rows[v]["series_key"]]["name"], rows[v]["series_method"]) for v in g["videos"]}
        assert got == {(g["name"], "hand_group")}
        days = [r["date_ceiling"] for r in sorted((rows[v] for v in g["videos"]), key=lambda r: r["series_pos"])]
        assert days == sorted(days), g["name"]


if __name__ == "__main__":
    for n, fn in list(globals().items()):
        if n.startswith("test_") and callable(fn):
            fn()
            print("ok", n)
