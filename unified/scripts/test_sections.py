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


def test_file_subdivisions():
    fs = SE.file_subdivisions
    assert fs('02-09_pirkei_avos_chapter_2_mishna_9_reb_gershon_avtzon_5780_paga03') == (2, [9])
    assert fs('chapter_1,_mishna_6_--_rabbi_laibel_altein_--_pirkei_avos') == (1, [6])
    assert fs('chapter_5,_mishna_12_&_16_--_rabbi_sholom_charitonow_--_pirkei_avos') == (5, [12, 16])
    assert fs('05-08_pirkei_avos_chapter_5_mishna_8-9_reb_gershon_avtzon_5782_paga58') == (5, [8, 9])
    assert fs('01-pirkei_avos,_perek_2,_mishna_1_chelek_4_sicha_1_reb_yoel_kahn_lsa24') == (2, [1])
    assert fs('chapter_5_why_no_10_commandments_--_rabbi_sholom_charitonow_--_pirkei_avos') == (None, [])
    assert fs('00-00_pirkei_avos_introduction_reb_gershon_avtzon_5783_paga91') == (None, [])
    assert fs('x_chapter_2_mishna_9-3_y') == (None, []) and fs(None) == (None, [])


def test_title_subdivisions():
    ts = SE.title_subdivisions
    assert ts('Chapter 2 - Mishna 9') == (2, [9])
    assert ts('Chapter 5 - Mishna 8-9') == (5, [8, 9])
    assert ts('Mishnayos 3-4') == (None, [3, 4])
    assert ts('משנה ו- והוי דן את כל האדם לכף זכות') == (None, [6])          # `והוי` after the dash is a word
    assert ts('משנה יב, טז- מהר לשמוע, כל אהבה התלויה בדבר') == (None, [12, 16])
    assert ts('משנה יד וטו') == (None, [14, 15])
    assert ts("ביאור בפרקי אבות פרק א' משנה ט הוי מרבה לחקור העדים") == (1, [9])
    assert ts('פרק"א פרק ד\' משנה ו\'ביאור "כל המכבד את התורה"') == (4, [6])
    assert ts('פרק"א פ"ב מ"ג הוו זהירין ברשות') == (2, [3])
    assert ts('ביאור בפרקי אבות פ"ג מט"ו הכל צפוי וכו\'') == (3, [15])
    assert ts('פרק"א פ"ד מ"יא העושה מצוה אחת') == (4, [11])
    # declined: no number, a word that looks like a numeral, a backward range
    assert ts('בפרק"א פרק ד\' "הוי גולה למקום תורה"') == (None, [])
    assert ts('ביאור דיוק לשון המשנה עשרה שיושבים') == (None, [])
    assert ts('משנה זו') == (None, []) and ts('Pirkei Avos') == (None, []) and ts('Mishna 9-3') == (None, [])


def test_refine_mishnayos():
    pa = 'sec:pirkei_avos:'
    d = SE.refine(V, _facets(['work:pirkei_avos'], [pa + '2']), 'Chapter 2 - Mishna 9', (),
                  '02-09_pirkei_avos_chapter_2_mishna_9_reb_gershon_avtzon_5780_paga03')
    assert d['section'] == [pa + '2', pa + '2:9'] and d['section_method'] == {pa + '2:9': 'mishna_file'}
    # the file beats the title (`Pirkei Avos`); a range carries every mishna
    d = SE.refine(V, _facets(['work:pirkei_avos'], [pa + '5']), 'Chapter 5 - Mishna 8-9', (),
                  '05-08_pirkei_avos_chapter_5_mishna_8-9_reb_gershon_avtzon_5782_paga58')
    assert d['section'] == [pa + '5', pa + '5:8', pa + '5:9']
    # the title, and its chapter when the row has none
    d = SE.refine(V, _facets(['work:pirkei_avos']), 'פרק"א פ"ב מ"ג הוו זהירין ברשות', (), '02-02-5739_2_iyyar')
    assert d['section'] == [pa + '2', pa + '2:3']
    assert d['section_method'] == {pa + '2': 'mishna_title', pa + '2:3': 'mishna_title'}
    # declined: another chapter than the row's, no chapter, past the chapter's end, the Introduction
    for sec, title, why in (([pa + '3'], 'Chapter 2 - Mishna 9', 'chapter_conflict'),
                            ([], 'משנה ט', 'no_chapter'), ([pa + '1', pa + '2'], 'משנה ט', 'chapters'),
                            ([pa + '6'], 'Chapter 6 - Mishna 12', 'out_of_range')):
        d = SE.refine(V, _facets(['work:pirkei_avos'], sec), title)
        assert d['section'] == sorted(sec) and d['subsection_declined'] == {'pirkei_avos': why}, (title, why)
    d = SE.refine(V, _facets(['work:pirkei_avos'], [pa + 'הקדמה']), 'Introduction Mishna 1')
    assert d['section'] == [pa + 'הקדמה']
    # a work with no `subsections` gets none
    d = SE.refine(V, _facets(['work:tanya', 'work:tanya/likkutei_amarim'], ['sec:tanya/likkutei_amarim:2']),
                  'Chapter 2 - Mishna 9')
    assert d['section'] == ['sec:tanya/likkutei_amarim:2']


def test_mishna_subjects():
    def row(sid, parent, n):
        return {'key': 1, 'sid': sid, 'facet': 'section', 'label_he': None, 'label_en': None, 'parent_sid': parent,
                'n': n, 'aliases': []}
    out = SE.finish_subjects(V, [row('sec:pirkei_avos:2', 'work:pirkei_avos', 2),
                                 row('sec:pirkei_avos:2:10', 'sec:pirkei_avos:2', 10),
                                 row('sec:pirkei_avos:2:9', 'sec:pirkei_avos:2', 9)])
    by = {r['sid']: r for r in out}
    assert by['sec:pirkei_avos:2']['level'] == 'chapter' and by['sec:pirkei_avos:2']['label_he'] == 'פרק ב'
    m = by['sec:pirkei_avos:2:9']
    assert (m['level'], m['label_he'], m['label_en'], m['label_method'], m['ord'], m['ord_method']) == \
        ('mishna', 'משנה ט', 'Mishna 9', 'number', 1, 'number')
    assert by['sec:pirkei_avos:2:10']['ord'] == 2


def test_title_names_likkutei_torah():
    assert SU.extract_title(V, None, "שיעור חדש! לקו''ת סוכות")['work'] == 'likkutei_torah'


def test_rid_sections_every_vocab_maamar():
    """Every maamar of hemshechim.json gets its section and position, placed recordings or not (2026-12-18)."""
    vocab = {'hemshechim': [{'key': 'sv', 'work': 'work:hemshech_samach_vav', 'maamarim': [
        {'key': 'a', 'he': 'א'}, {'key': 'vayishlach', 'he': 'וישלח יעקב'}, {'key': 'c', 'he': 'ג'}]}]}
    placed = {1: ('sv', 'hemshech_samach_vav', 'a', 'x', ''), 2: ('sv', 'hemshech_samach_vav', 'c', 'x', '')}
    adds, new = SE.rid_sections(placed, vocab, {}, {}, {}, lambda a, b: 0, lambda s: [])
    v = SE.hemshech_section('hemshech_samach_vav', 'vayishlach')
    assert new[v][0] == 'וישלח יעקב' and new[v][3] == 2, new.get(v)
    assert sorted(x[3] for x in new.values()) == [1, 2, 3]
    assert [s for s, _m in adds[1]] == [SE.hemshech_section('hemshech_samach_vav', 'a')]


def test_committed_sefer_labels():
    """Torah Or / Likkutei Torah sefer sections are labelled once 'Sefer Vayikra', not 'Sefer Sefer Vayikra'
    (2026-12-21: the chumash vocabulary's names carry the prefix already)."""
    import glob
    here = os.path.dirname(os.path.abspath(__file__))
    rows = []
    for f in glob.glob(os.path.join(here, '..', 'data', 'subjects', '*.jsonl')):
        with open(f, encoding='utf-8') as fh:
            rows += [json.loads(line) for line in fh if line.strip()]
    sefer = [r for r in rows if r['sid'].split(':')[-1].startswith('sefer_') and r['sid'].startswith('sec:')]
    assert sefer, 'no sefer sections'
    for r in sefer:
        assert not r['label_en'].startswith('Sefer Sefer') and not r['label_he'].startswith('ספר ספר'), r['sid']


# ---------------------------------------------------------------- 2026-12-22: texts/docs/data-errors.md

def test_volume_abbreviated():
    assert SI.volume_in('לקו"ש ח"ח נשא א') == 8
    assert SI.volume_in('לקו"ש חכ"ט דברים') == 29
    assert SI.volume_in('לקו"ש ח"י אלול') is None                          # the 18th of Elul


def test_number_and_day():
    assert SI.number_in('ליקוטי שיחות חלק ד\' שיחה י"ב י"ג תמוז') is None   # a day, not sicha 12
    assert SU.extract_dates(V, None, 'ליקוטי שיחות י"ט – אלול א\'') == []    # volume 19, Elul: not 19 Elul
    assert SU.extract_dates(V, None, 'ח"י-אלול') == SU.extract_dates(V, None, 'ח"י אלול') != []


def test_tolt_file():
    assert SE.tolt_code('01-pekudei_eileh_pekudei_page_3_reb_x_lt56-t_part_1') == 'likkutei_torah'
    assert SE.tolt_code('01-noach_mayim_rabim_page_8_reb_x_to12_part_1') == 'torah_or'
    assert SE.tolt_code('01-tanya_perek_1') is None and SE.tolt_code(None) is None
    d = _facets(['work:torah_or'], ['sec:torah_or:pekudei', 'sec:torah_or:sefer_shemos'])
    SE.tolt_file(V, d, '01-pekudei_eileh_pekudei_page_3_reb_x_lt56-t_part_1')
    assert d['work'] == ['work:likkutei_torah'] and d['tolt_code'] == 'likkutei_torah'
    assert d['section'] == ['sec:likkutei_torah:pekudei', 'sec:likkutei_torah:sefer_shemos']
    # an override's section is not touched
    d = _facets(['work:torah_or'], ['sec:torah_or:pekudei'])
    d['fixed'] = ['section']
    SE.tolt_file(V, d, '01-pekudei_eileh_pekudei_page_3_reb_x_lt56-t_part_1')
    assert d['section'] == ['sec:torah_or:pekudei']


def test_drop_title_volume():
    v5, year = 'sec:sefer_hamaamarim_melukat:v5', 'sec:sefer_hamaamarim:rebbe:5725'
    d = _facets(['work:sefer_hamaamarim_melukat'], [v5, year])
    SE.drop_title_volume(d, True)
    assert d['section'] == [year] and d['work'] == ['work:sefer_hamaamarim_melukat']
    d = _facets(['work:sefer_hamaamarim_melukat'], ['sec:sefer_hamaamarim_melukat:v3'])
    SE.drop_title_volume(d, False)                                         # HM's folder: the four-volume edition
    assert d['section'] == ['sec:sefer_hamaamarim_melukat:v3']


def test_row_override():
    ok = {'key': 'hm_item:280', 'decision': {'parsha': ['parsha:tazria']}}
    assert SU.validate_row_override(ok) is None
    assert SU.validate_row_override({**ok, 'key': 'hm:280'}) and SU.validate_row_override({**ok, 'decision': {}})
    assert SU.validate_row_override({**ok, 'decision': {'parsha': ['cal:07-15']}})
    assert SU.validate_row_override({**ok, 'decision': {'sicha': {'volume': 7}}})
    d = _facets(['work:likkutei_torah'])
    assert SU.apply_row_override(d, ok['decision']) and d['parsha'] == ['parsha:tazria'] and d['fixed'] == ['parsha']
    assert not SU.apply_row_override(d, ok['decision'])                    # nothing left to change: a stale decision


def test_split_override():
    ok = {'key': 'piece:torah_or:0:מים_רבים_תולדות', 'decision': {'rids': [49124], 'label_he': 'מים רבים (תולדות)'}}
    assert PI.validate_override(None, 'pieces', ok) is None
    assert PI.validate_override(None, 'pieces', {**ok, 'decision': {'rid': [1]}})
    assert PI.validate_override(None, 'pieces', {**ok, 'decision': {'ext': 'chabadorg:1'}})


if __name__ == '__main__':
    n = 0
    for name, fn in sorted(globals().items()):
        if name.startswith('test_') and callable(fn):
            fn()
            n += 1
    print(f'ok: {n} tests')
