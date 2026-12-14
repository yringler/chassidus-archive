"""Tests of team 5's title rules (data gaps 6, 7, 8, 11): sections.py, sichos.py and the pieces.py / subjects.py
changes they lean on. See docs/sections.md.
Run: python3 -I scripts/test_sections.py"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pieces as PI  # noqa: E402
import sections as SE  # noqa: E402
import sichos as SI  # noqa: E402
import subjects as SU  # noqa: E402


class _Ctx:
    """Just enough of build.Ctx for Vocab: read_json over data/."""
    def read_json(self, rel):
        p = os.path.join(HERE, '..', 'data', rel)
        if not os.path.exists(p):
            return None
        with open(p, encoding='utf-8') as f:
            return json.load(f)


V = SU.Vocab(_Ctx())


# ---------------------------------------------------------------- sections.py

def test_division_anywhere():
    assert SE.division_anywhere('הדרן על הרמב"ם - סעיף ה - #2', ['סעיף']) == [5]
    assert SE.division_anywhere('Hadran (Seif 12-13)', ['seif']) == [12, 13]
    assert SE.division_anywhere('קונטרס ענינה - סעיף יד וטו', ['סעיף']) == [14, 15]
    assert SE.division_anywhere('קונטרס העבודה פרק א - 6', ['פרק']) == [1]     # a digit ends the numbers
    assert SE.division_anywhere('קונטרס העבודה', ['פרק']) == []
    assert SE.division_anywhere('תניא סיכום על פרקים י"ב-י"ד', ['פרקים']) == [12, 13, 14]   # a range, whole
    assert SE.division_anywhere('בפרק"א פרק ד\' "הוי גולה למקום תורה"', ['פרק']) == [4]       # `הוי` is a word


def test_opening_before_year():
    assert SE.opening_before_year('זאת חוקת תשכ"ט מסלול אחרת') == 'זאת חוקת'
    assert SE.opening_before_year('תשכ"ט זאת חוקת') is None              # nothing before the year
    assert SE.opening_before_year('חוקת תשכ"ט') is None                  # one word is not an opening
    assert SE.opening_before_year('Shiur 3 תשכ"ט') is None               # Latin letters and digits


# ---------------------------------------------------------------- sichos.py

def test_volume_in():
    assert SI.volume_in('ליקוטי שיחות חלק ט"ז בא ב') == 16
    assert SI.volume_in('Likutei Sichos Chelek 27 Noach') == 27
    assert SI.volume_in('לקו"ש ויצא חלק כ שיחה ג') == 20
    assert SI.volume_in('לקו"ש ויצא - חלק ד\'') is None                   # the class's part, at the end


def test_number_in():
    assert SI.number_in('ליקוטי שיחות חלק ט״ו בראשית ב – חלק א\'', ('בראשית',)) == 2
    assert SI.number_in('לקוטי שיחות חלק כ\'\'ו פקודי -ב', ('פקודי',)) == 2
    assert SI.number_in('ליקוטי שיחות חלק כ״ח שיחה ג\' תמוז – חלק א\'') is None   # 3 Tammuz, not sicha 3
    assert SI.number_in('פרשת לך לך (א) - #1', ('לך לך',)) == 1
    assert SI.number_in('ליקוטי שיחות חלק ה\' פרשת ויגש ב\' - חלק ג\'', ('ויגש',)) == 2
    assert SI.number_in('Likkutei Sichos Sicha 2') == 2


def test_parse_sid_and_heb():
    assert SI.parse_sid('piece:likkutei_sichos:0:v20_noach_3') == (20, 'noach', 3)
    assert SI.parse_sid('piece:likkutei_sichos:0:v20_noach') == (20, 'noach', None)
    assert SI.heb(3) == "ג'" and SI.heb(16) == 'ט"ז' and SI.heb(20) == "כ'"


def test_en_skel():
    assert SI.en_skel('Bechukosei') == SI.en_skel('Bechukosai') == 'bchks'
    assert SI.en_skel("B'Haloshcha") == SI.en_skel('Behaaloscha') == 'bhlsc'
    assert SI.en_skel('Vayeitzei') == SI.en_skel('Vayetze')
    assert SI.en_skel('Noach') != SI.en_skel('Noah')                   # a known miss: the vocabulary carries Noah


# ---------------------------------------------------------------- subjects.py / pieces.py

def test_extract_title_month_after_range():
    # `חלק ב' – ח"י אלול` is volume 2 and a date, not volumes 2-18
    out = SU.extract_title(V, None, 'ספר המאמרים מלוקט חלק ב - ג תמוז')
    assert out['section'] == ('v', [2]) and out['cal'] == ['cal:10-02', 'cal:10-03']
    assert SU.extract_title(V, None, 'תורה אור פרק ב - ג')['section'] == ('n', [2, 3])


def test_identity_abbrev_and_trailing_number():
    I = PI.Identity({'likkutei_torah'}, set(), {})
    assert I.parts('piece:likkutei_torah:0:כי_תשמע_2')[2] == I.parts('piece:likkutei_torah:0:כי_תשמע')[2]
    assert I.parts('piece:rashab:5662:וירד_ה')[2] == I.parts('piece:rashab:5662:וירד_השם')[2]


def test_label_from_titles():
    assert PI.label_from_titles('piece:rayatz:5703:יוט_של_רה', ['ד"ה יו"ט של ר"ה תש"ג']) == 'יו"ט של ר"ה'
    assert PI.label_from_titles('piece:rayatz:5703:יוט_של_רה', ['שיעור ללא ד"ה']) is None


def test_file_divisions():
    fd = SE.file_divisions
    assert fd('01-kuntres_inyono_shel_toras_hachassidus_seif_1-3_reb_yoel_kahn_kuin01_part_1', ['seif']) == [1, 2, 3]
    assert fd('16-kuntres_inyono_shel_toras_hachassidus_seif_18-19,_21_reb_shmuel_shor_kuin08_part_16',
              ['seif']) == [18, 19, 21]
    assert fd('04-kuntres_inyono_shel_toras_hachassidus_seif_4_footnote_30_reb_moshe_gourarie_kuin08_part_4',
              ['seif']) == [4]
    assert fd('03-kuntres_inyono_shel_toras_hachassidus_seif_14-19-21_reb_yoel_kahn_kuin02_part_3', ['seif']) == []
    assert fd('x_seif_9-3_y', ['seif']) == [] and fd(None, ['seif']) == [] and fd('x_perek_1-3', ['seif']) == []


def _facets(work, section=()):
    return {'work': list(work), 'section': list(section), 'parsha': [], 'cal': [], 'cal_role': {}, 'year': [],
            'from_title': [], 'section_method': None}


def test_refine_file_range():
    w = 'work:kuntresim/inyana_shel_toras_hachassidus'
    sec = 'sec:kuntresim/inyana_shel_toras_hachassidus:'
    d = SE.refine(V, _facets([w], [sec + '1']), 'סעיף א - #1', (),
                  '01-kuntres_inyono_shel_toras_hachassidus_seif_1-3_reb_shlomo_kaplan_5781_kuin04_part_1')
    assert d['section'] == [sec + '1', sec + '2', sec + '3']
    assert d['section_method'] == {sec + '2': 'file_range', sec + '3': 'file_range'}
    # the title says 15 and the file 16: keep the title
    d = SE.refine(V, _facets([w], [sec + '15']), 'סעיף טו - #9', (),
                  '09-kuntres_inyono_shel_toras_hachassidus_seif_16_reb_shlomo_kaplan_5781_kuin04_part_9')
    assert d['section'] == [sec + '15'] and d['section_method'] is None


def test_refine_introductions():
    d = SE.refine(V, _facets(['work:tanya', 'work:tanya/likkutei_amarim']),
                  "Author's Forward: Discovering Your Personal Path to G-d")
    assert d['section'] == ['sec:tanya/likkutei_amarim:הקדמת_המלקט']
    d = SE.refine(V, _facets(['work:tanya', 'work:tanya/shaar_hayichud']), 'שער היחוד והאמונה (הקדמה)')
    assert d['section'] == ['sec:tanya/shaar_hayichud:חינוך_קטן']
    d = SE.refine(V, _facets(['work:pirkei_avos']), 'הקדמה לפרקי אבות')
    assert d['section'] == ['sec:pirkei_avos:הקדמה'] and d['section_method'] == {'sec:pirkei_avos:הקדמה': 'title'}


def test_title_names_likkutei_torah():
    assert SU.extract_title(V, None, "שיעור חדש! לקו''ת סוכות")['work'] == 'likkutei_torah'


if __name__ == '__main__':
    n = 0
    for name, fn in sorted(globals().items()):
        if name.startswith('test_') and callable(fn):
            fn()
            n += 1
    print(f'ok: {n} tests')
