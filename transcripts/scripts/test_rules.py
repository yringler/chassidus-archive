"""Tests for the transcript rules. Run: python -P transcripts/scripts/test_rules.py

The texts are real model outputs from the pass-0 bake-off (cut short) or minimal cases."""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import lang_apply  # noqa: E402
import rule_day  # noqa: E402
import rule_lang  # noqa: E402
import rule_ls  # noqa: E402
import rule_parsha  # noqa: E402
import rule_piece  # noqa: E402
import rule_speaker  # noqa: E402
import textnorm  # noqa: E402


def clip(t, e, w=None):
    c = {"t": t, "ecapa": {"p": e}}
    if w is not None:
        c["whisper"] = {"p": w}
    return c


def test_lang():
    # Hebrew: ECAPA's iw plus Whisper he
    he = [clip(0, {"iw": 0.99}, {"he": 0.98}), clip(1, {"iw": 0.98}, {"he": 0.99}), clip(2, {"iw": 0.66}, {"he": 0.85})]
    assert rule_lang.audio_lid(he)[:2] == ("he", "high")
    # English class full of Yiddish terms: ECAPA says yi, Whisper en 0.999 decides
    en = [clip(0, {"yi": 0.78, "en": 0.19}, {"en": 0.9995}), clip(1, {"en": 0.63, "yi": 0.35}, {"en": 0.9995}),
          clip(2, {"yi": 0.85}, {"en": 0.999})]
    assert rule_lang.audio_lid(en)[0] == "en"
    # Yiddish: ECAPA yi / lb, Whisper hears German or English below 0.9
    yi = [clip(0, {"lb": 0.51, "yi": 0.20}, {"de": 0.58, "en": 0.18}), clip(1, {"yi": 0.33, "iw": 0.19}, {"de": 0.49}),
          clip(2, {"yi": 0.96}, {"en": 0.43, "de": 0.34})]
    lang, conf, wins, mixed = rule_lang.audio_lid(yi)
    assert lang == "yi" and conf == "medium" and not mixed  # the second window does not vote
    # mixed windows: no label
    mx = [clip(0, {"iw": 0.99}, {"he": 0.95}), clip(1, {"yi": 0.99}, {"de": 0.6}), clip(2, {"yi": 0.97}, {"de": 0.5})]
    lang, conf, wins, mixed = rule_lang.audio_lid(mx)
    assert lang is None and mixed
    # one vote only: no label
    assert rule_lang.audio_lid([clip(0, {"yi": 0.99}), clip(1, {"yi": 0.3})])[0] is None
    # tie-break: he model more confident, few Yiddish words
    he_t = {"model": "he-turbo", "text": "זה " * 30 + "אנחנו לומדים היום את המאמר " * 5, "avg_logprob": -0.10}
    yi_t = {"model": "yi-turbo", "text": "דאס " * 5 + "ויש לו מילה " * 30, "avg_logprob": -0.30}
    assert rule_lang.asr_text([he_t, yi_t])[0] == "he"
    yi_t2 = {"model": "yi-turbo", "text": "דער רבי איז געווען אין " * 20, "avg_logprob": -0.10}
    he_t2 = {"model": "he-turbo", "text": "דמיימר זאת אומרת " * 30, "avg_logprob": -0.30}
    assert rule_lang.asr_text([he_t2, yi_t2])[0] == "yi"
    en_t = {"model": "yi-turbo", "text": "the Rebbe said that we are in the " * 10, "avg_logprob": -0.2}
    assert rule_lang.asr_text([he_t2, en_t])[0] == "en"
    # decide(): the large-v3 third vote
    v3 = lambda *ps: [{"t": i, "whisper": {"model": "large-v3", "p": p}} for i, p in enumerate(ps)]  # noqa: E731
    d = rule_lang.decide({"lid": he, "lid3": v3({"he": 0.9}, {"he": 0.8}, {"ar": 0.4}), "asr": []})
    assert (d["spoken_lang"], d["spoken_lang_method"]) == ("he", "audio_lid")
    # audio_lid says yi, large-v3 says he and the tie-break says he: the tie-break's he
    yi_lid = [clip(0, {"yi": 0.99}, {"en": 0.6}), clip(1, {"yi": 0.98}, {"en": 0.7}), clip(2, {"yi": 0.97}, {"en": 0.5})]
    d = rule_lang.decide({"lid": yi_lid, "lid3": v3({"he": 0.9}, {"he": 0.8}, {"he": 0.7}), "asr": [he_t, yi_t]})
    assert (d["spoken_lang"], d["spoken_lang_method"]) == ("he", "audio_tiebreak")
    # ... and with no tie-break: open
    d = rule_lang.decide({"lid": yi_lid, "lid3": v3({"he": 0.9}, {"he": 0.8}, {"he": 0.7}), "asr": []})
    assert d["spoken_lang"] is None
    # open windows, no tie-break: large-v3 alone
    d = rule_lang.decide({"lid": mx, "lid3": v3({"en": 0.9}, {"en": 0.8}, {"yi": 0.3}), "asr": []})
    assert (d["spoken_lang"], d["spoken_lang_method"], d["spoken_lang_conf"]) == ("en", "audio_lid_v3", "medium")
    # large-v3 says he, the tie-break is open but its Yiddish transcript is Yiddish: open
    yi_t3 = {"model": "yi-turbo", "text": "דער רבי איז געווען אין " * 20, "avg_logprob": -0.20}
    he_t3 = {"model": "he-turbo", "text": "דמיימר זאת אומרת " * 30, "avg_logprob": -0.19}
    d = rule_lang.decide({"lid": mx, "lid3": v3({"he": 0.9}, {"he": 0.8}), "asr": [he_t3, yi_t3]})
    assert d["spoken_lang"] is None
    # tie-break and large-v3 disagree: open
    d = rule_lang.decide({"lid": mx, "lid3": v3({"en": 0.9}, {"en": 0.8}), "asr": [he_t, yi_t]})
    assert d["spoken_lang"] is None


def test_parsha():
    assert rule_parsha.decide("We're learning the second sicha on Parshas Emeir in Chelek Lamed Beis")["parsha"] == ["parsha:emor"]
    assert rule_parsha.decide('לקוטי שיחות חלק ל"א פרשת שמות שיחה ג')["parsha"] == ["parsha:shemos"]
    assert rule_parsha.decide("בראשית ברא אלקים את השמים") is None   # no trigger, no parsha
    assert rule_parsha.decide("this week's portion of the week") is None
    r = rule_parsha.decide("פרשת נח ... פרשת לך לך ... פרשת נח")
    assert r["parsha"] == ["parsha:noach"] and r["conf"] == "medium"


def test_ls():
    r = rule_ls.decide("We're learning the second sicha on Parshas Emeir in Chelek Lamed Beis on page 134")
    assert (r["ls_volume"], r["ls_sicha"], r["piece_sid"]) == (32, 2, "piece:likkutei_sichos:0:v32_emor_2")
    r = rule_ls.decide('אנחנו לומדים בלקוטי שיחות חלק ל"א פרשת שמות שיחה ג')
    assert r["piece_sid"] == "piece:likkutei_sichos:0:v31_shemos_3" and r["piece_known"]
    assert rule_ls.decide("חלק מהעניין הוא") is None    # חלק with no number and no sichos


def test_day():
    r = rule_day.decide("Today is of course Thursday and it's the first day of Hanukkah. Chaf, Hay, Kislev.")
    assert r["cal"] == "cal:03-25"
    assert rule_day.decide('התוועדות י"ט כסלו')["cal"] == "cal:03-19"
    assert rule_day.decide("היום יט כסלו")["cal"] == "cal:03-19"
    assert rule_day.decide("ערב פסח")["cal"] == "cal:07-14"
    assert rule_day.decide("He spoke about Pesach and Purim") is None
    assert rule_day.decide("farbrengen of Yud Shvat")["cal"] == "cal:05-10"


def test_piece():
    t = "ויושת המלך לאסתר את שרביט הזהב, תקום אסתר ותעמוד לפני המלך. יש לנו במגילה פעמיים"
    assert rule_piece.decide(t, work=["work:torah_or"])["piece_sid"] == "piece:torah_or:0:ויושט_המלך"
    r = rule_piece.decide('אנחנו לומדים את המאמר ד"ה באתי לגני תשי"א')
    assert r["piece_sid"] == "piece:rebbe:5711:באתי_לגני" and r["how"] == "year_said"
    r = rule_piece.decide('אנחנו לומדים את המאמר ד"ה באתי לגני')
    assert r["piece_sid"] is None and r["why"] == "years"
    assert rule_piece.decide("אנחנו לומדים באתי לגני") is None   # short dibur, no trigger


def test_speaker():
    assert rule_speaker.decide("שיעור מאת הרב יואל כהן בתניא")["speaker_id"] == 8
    assert rule_speaker.decide("This class is given by Rabbi Yoel Kahn")["speaker_id"] == 8
    assert rule_speaker.decide("לעילוי נשמת הרב יואל כהן שיעור בתניא") is None


def test_lang_apply():
    D = lang_apply.decide
    # audio wins over a catalog tag and over a spreading rule
    assert D(("yi", "audio_lid"), "en", "speaker_majority") == ("yi", "audio_lid", False)
    assert D(("he", "audio_tiebreak"), "yi", "text_language_word") == ("he", "audio_tiebreak", False)
    assert D(("he", "audio_lid"), "he", "otzer_lang") == ("he", "audio_lid", False)
    assert D(("en", "audio_lid"), None, None) == ("en", "audio_lid", False)
    # an owner decision for the recording wins over audio
    assert D(("he", "audio_lid"), "yi", "owner_override") == ("yi", "owner_override", False)
    assert D(("he", "audio_lid"), "yi", "override") == ("yi", "override", False)
    # held: the source's own Yiddish against audio Hebrew
    assert D(("he", "audio_lid"), "yi", "otzer_lang") == ("yi", "otzer_lang", True)
    assert D(("he", "audio_lid_v3"), "yi", "otzer_match") == ("yi", "otzer_match", True)
    # a full transcript's verdict settles a held row either way
    assert D(("yi", "transcript_he_yi"), "yi", "otzer_lang") == ("yi", "transcript_he_yi", False)
    assert D(("he", "transcript_he_yi"), "yi", "otzer_lang") == ("he", "transcript_he_yi", False)
    L = lang_apply.label_of
    assert L({"spoken_lang": "he", "spoken_lang_method": "audio_lid", "transcript_lang": "yi",
              "transcript_lang_method": "transcript_he_yi"}) == ("yi", "transcript_he_yi")
    assert L({"spoken_lang": "he", "spoken_lang_method": "audio_lid", "transcript_lang": None}) == ("he", "audio_lid")
    assert L({"spoken_lang": None, "spoken_lang_method": None}) is None
    # ... but not the other way, and not a rule's Yiddish
    assert D(("yi", "audio_lid"), "he", "otzer_lang") == ("yi", "audio_lid", False)
    assert D(("he", "audio_lid"), "yi", "series_majority") == ("he", "audio_lid", False)
    # no audio label: the catalog stays
    assert D(None, "yi", "otzer_lang") == ("yi", "otzer_lang", False)
    # apply_rows keeps column order and inserts the catalog columns after the method
    lang_apply._cache["zz"] = {1: ("he", "audio_lid"), 2: ("he", "audio_lid"), 3: ("en", "audio_lid")}
    rows = [{"key": 1, "spoken_lang": "yi", "spoken_lang_method": "otzer_lang", "x": 1},
            {"key": 2, "spoken_lang": "yi", "spoken_lang_method": "speaker_majority", "x": 2},
            {"key": 4, "spoken_lang": None, "spoken_lang_method": "", "x": 4},
            {"key": 3, "spoken_lang": "en", "spoken_lang_method": "owner_override", "x": 3}]
    c = lang_apply.apply_rows(rows, "zz", empty="")
    assert list(rows[0]) == ["key", "spoken_lang", "spoken_lang_method", "spoken_lang_catalog",
                             "spoken_lang_catalog_method", "spoken_lang_held", "x"]
    assert (rows[0]["spoken_lang"], rows[0]["spoken_lang_held"]) == ("yi", True)
    assert (rows[1]["spoken_lang"], rows[1]["spoken_lang_method"], rows[1]["spoken_lang_catalog"]) == \
        ("he", "audio_lid", "yi")
    assert (rows[2]["spoken_lang"], rows[2]["spoken_lang_method"], rows[2]["spoken_lang_catalog_method"]) == \
        (None, "", "")
    assert rows[3]["spoken_lang_method"] == "owner_override"
    # the Drive catalogs: '' for none, a method column added after `language`
    lang_apply._cache["zd"] = {"a": ("yi", "audio_lid")}
    drows = [{"drive_id": "a", "language": "en", "language_label": "", "overridden_fields": ""},
             {"drive_id": "b", "language": "", "language_label": "", "overridden_fields": ""}]
    lang_apply.apply_drive_language(drows, "zd", lambda r: r["drive_id"], "folder_name")
    assert drows[0] == {"drive_id": "a", "language": "yi", "language_method": "audio_lid", "language_catalog": "en",
                        "language_catalog_method": "folder_name", "language_held": False, "language_label": "",
                        "overridden_fields": ""}
    assert (drows[1]["language"], drows[1]["language_method"], drows[1]["language_catalog"]) == ("", "", "")
    del lang_apply._cache["zd"]
    assert c == {"held": 1, "audio_override": 1, "open": 1, "owner": 1}
    del lang_apply._cache["zz"]


def test_niggun_has_no_language():
    D, N = lang_apply.decide, lang_apply.is_niggun
    # a niggun: genre:niggun and no genre of speech (the Rebbe's voice singing is still a song)
    assert N(["genre:niggun"]) and N(["genre:niggun", "genre:rebbe_voice"])
    assert not N(["genre:niggun", "genre:sicha"]) and not N(["genre:niggun", "genre:drasha"])
    assert not N(["genre:sicha"]) and not N([]) and not N(None)
    # null, method none_niggun, whatever the audio or the catalog says (hm_library_en included) ...
    assert D(("yi", "audio_lid"), "en", "hm_library_en", True) == (None, "none_niggun", False)
    assert D(None, "en", "hm_library_en", True) == (None, "none_niggun", False)
    assert D(("he", "audio_lid"), "yi", "otzer_match", True) == (None, "none_niggun", False)    # not held
    assert D(("yi", "transcript_he_yi"), None, None, True) == (None, "none_niggun", False)
    # ... but an owner's decision for that recording still wins
    assert D(("he", "audio_lid"), "yi", "override", True) == ("yi", "override", False)
    assert D(None, "en", "owner_override", True) == ("en", "owner_override", False)
    # apply_rows: the catalog's value kept, a niggun counted apart from the open rows
    lang_apply._cache["zn"] = {1: ("yi", "audio_lid")}
    rows = [{"rid": 1, "genre": ["genre:niggun"], "spoken_lang": "en", "spoken_lang_method": "hm_library_en"},
            {"rid": 2, "genre": ["genre:niggun"], "spoken_lang": None, "spoken_lang_method": None},
            {"rid": 3, "genre": ["genre:niggun", "genre:drasha"], "spoken_lang": None, "spoken_lang_method": None},
            {"rid": 4, "genre": ["genre:niggun"], "spoken_lang": "he", "spoken_lang_method": "override"}]
    c = lang_apply.apply_rows(rows, "zn", id_field="rid", genres_of=lambda r: r["genre"])
    assert [(r["spoken_lang"], r["spoken_lang_method"]) for r in rows] == \
        [(None, "none_niggun"), (None, "none_niggun"), (None, None), ("he", "override")]
    assert (rows[0]["spoken_lang_catalog"], rows[0]["spoken_lang_catalog_method"]) == ("en", "hm_library_en")
    assert c == {"niggun": 2, "open": 1, "owner": 1}
    # without genres (a source with no genre column) nothing changes
    rows = [{"rid": 1, "spoken_lang": "en", "spoken_lang_method": "hm_library_en"}]
    assert lang_apply.apply_rows(rows, "zn", id_field="rid") == {"audio_override": 1}
    del lang_apply._cache["zn"]


def test_settled():
    """Rule 6: settle_open.py's answers fill what is open, replace only where marked, and name songs."""
    old = lang_apply._cache.get("_settled")
    lang_apply._cache["_settled"] = {"cn": {1: ("he", "transcript_words", False), 2: ("he", "teacher_language", False),
                                            3: ("he", "transcript_excerpts", True), 4: (None, "none_niggun", False),
                                            5: ("he", "teacher_language", True)}}
    try:
        rows = [{"key": k, "spoken_lang": lang, "spoken_lang_method": m} for k, lang, m in
                [(1, None, ""), (2, "yi", "text_language_word"), (3, None, ""), (4, None, ""), (5, "en", "owner_override"), (6, None, "")]]
        c = lang_apply.apply_rows(rows, "cn", empty="", labels={2: ("yi", "audio_lid"), 3: ("en", "audio_lid"), 4: ("en", "audio_lid")})
        assert [(r["spoken_lang"], r["spoken_lang_method"]) for r in rows] == \
            [("he", "transcript_words"), ("yi", "audio_lid"), ("he", "transcript_excerpts"), (None, "none_niggun"),
             ("en", "owner_override"), (None, "")]
        assert c == {"settled": 2, "audio_same": 1, "niggun": 1, "open": 2}, c
    finally:
        lang_apply._cache.pop("_settled")
        if old is not None:
            lang_apply._cache["_settled"] = old


def test_queue_skips_niggunim():
    import queue_build
    ts = [{"qid": "rid:1", "niggun": True}, {"qid": "rid:2", "niggun": False, "gone": False}]
    assert [t["qid"] for t in queue_build.live(ts)] == ["rid:2"]


def test_queue_skips_gone_files():
    import queue_build
    import sources
    assert sources.hm_gone({"status": 404}) and not sources.hm_gone({"status": 200}) and not sources.hm_gone({})
    ts = [{"qid": "rid:1", "gone": True}, {"qid": "rid:2", "gone": False}, {"qid": "yt:3"}]
    assert [t["qid"] for t in queue_build.live(ts)] == ["rid:2", "yt:3"]


def test_language_from_the_hebrew_model_alone():
    import settle_open
    f = {"he": 10, "yi": 1.1, "en": 0, "share": 0.3, "lp": -0.39, "chunks": 80}
    assert settle_open.from_words({"he": f}) == ("yi", "medium")
    assert settle_open.from_words({"he": {**f, "lp": -0.25}}) is None and settle_open.from_words({"he": {**f, "yi": 0.5}}) is None
    assert settle_open.from_words({"he": {**f, "en": 19}}) is None
    assert settle_open.from_words({"he": {**f, "he": 18, "yi": 0.05, "share": 0.8, "lp": -0.2}}) == ("he", "high")


def test_longer_version_is_the_target():
    import sources
    held = sources.held_by_main
    assert held("cn", {"main_method": "event_audio_longer", "same_as_rids": [1, 2]}) == ["rid:1", "rid:2"]
    assert held("yt", {"main_method": "event_audio_longer", "same_as_src": "chasidut", "same_as_ids": [5]}) == ["cn:5"]
    assert held("yt", {"main_method": "", "same_as_src": "hm", "same_as_ids": [5]}) == []
    assert held("yk", {"main_method": "event_audio_longer", "same_as_src": "hm", "same_as_ids": [5], "same_as_also": [["yt", 7]]}) == ["rid:5", "yt:7"]
    by = sources.by_qid()
    inside = {q: t["copy_of"] for q, t in by.items() if t["copy_of"]}
    assert inside and all(m in by and not by[m]["copy_of"] for m in inside.values())


def test_prior():
    # A teacher whose classes in HM's Yiddish library are all Yiddish, though most of his recordings are English
    import collections
    import settle_open
    by = collections.defaultdict(collections.Counter)
    by["speaker", 60].update(yi=324, en=465)
    by["library", 60, "yi"].update(yi=305)
    by["series", 7].update(yi=2)
    r = {"speaker": 60, "series": 7, "library": "yi"}
    prior, why = settle_open.prior_of(r, by)
    assert settle_open.estimate(prior)[0] == "yi" and why == "teacher in HM's yi library"
    assert settle_open.prior_of(dict(r, library=None), by)[1] == "teacher"
    by["series", 7].update(yi=1)
    assert settle_open.prior_of(r, by)[1] == "series"


if __name__ == "__main__":
    textnorm._tests()
    for name, f in list(globals().items()):
        if name.startswith("test_"):
            f()
            print(name, "ok")
