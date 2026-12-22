"""Tests for the transcript rules. Run: python -P transcripts/scripts/test_rules.py

The texts are real model outputs from the pass-0 bake-off (cut short) or minimal cases."""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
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


if __name__ == "__main__":
    textnorm._tests()
    for name, f in list(globals().items()):
        if name.startswith("test_"):
            f()
            print(name, "ok")
