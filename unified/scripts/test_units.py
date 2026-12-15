"""Tests of the team 4 rules (pipeline d1-12): units.title_part_chelek (on rec_facts.OZ_CHELEK) / text_fields.run_marker, units.py (classes,
primary class, runs), series_order.member_order, series.series_name_work, courses.py (course key, missing parts).

    python3 -I scripts/test_units.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import courses  # noqa: E402
import series  # noqa: E402
import series_order  # noqa: E402
import text_fields as tf  # noqa: E402
import units  # noqa: E402


def test_chelek():
    assert units.title_part_chelek("תניא פרק ז' – חלק א'") == ("תניא פרק ז'", 1, 'chelek')
    # team 3's OZ_CHELEK needs a dash before חלק: a bare trailing 'חלק ה׳' is not read (reported difference)
    assert units.title_part_chelek('מאמר הרבי הריי״צ תרצ״ב ד״ה דעו כי הוי׳ הוא אלקים חלק ה׳') == (None, None, None)
    # a short tag may follow the marker
    assert units.title_part_chelek('תניא פרק ב – חלק כ״ב – סיכום')[:2] == ('תניא פרק ב', 22)
    assert units.title_part_chelek('המשך תרס"ו ד"ה יו"ט של ר"ה – חלק י"א')[:2] == ('המשך תרס"ו ד"ה יו"ט של ר"ה', 11)
    assert units.title_part_chelek('X – חלק ט"ו')[1] == 15
    assert units.title_part_chelek('X – חלק 3')[1] == 3
    # a Likkutei Sichos volume, not a part
    assert units.title_part_chelek('כה תשרי – בעשרה מאמרות חלק א ליקוטי שיחות חלק ל') == (None, None, None)
    assert units.title_part_chelek('יוסף ובנימין שבחלקם') == (None, None, None)
    assert units.title_part_chelek('חלק א') == (None, None, None)
    assert tf.run_marker('זאת חוקת תשכ"ט מסלול אחרת - חלק א')
    assert not tf.run_marker('ד"ה כימי צאתך תשי"ב')


def _row(rid, title, shiur, spk=1, lang='אידיש'):
    stem, n, how = units.title_part_chelek(title)
    return {'rid': rid, 'title': title, 'otzer_shiur_id': shiur, 'speaker_id': spk, 'lang': lang,
            'title_stem': stem, 'title_part': n, 'title_part_method': how}


def test_chelek_runs():
    rows = [_row(1_000_012, "ד\"ה פתח אליהו – חלק ב'", 12), _row(1_000_010, "ד\"ה פתח אליהו – חלק א'", 10),
            _row(1_000_014, "ד\"ה פתח אליהו – חלק ג'", 14),
            _row(1_000_020, "ד\"ה אחר – חלק א'", 20),                       # alone: no run
            _row(1_000_030, "ד\"ה פתח אליהו – חלק ד'", 30, spk=2),          # another speaker
            _row(1_000_040, "ד\"ה פתח אליהו – חלק ה'", 40)]                 # in a multi-part shiur
    runs = units.chelek_runs(rows, lambda r: r['otzer_shiur_id'] != 40)
    assert list(runs) == [1_000_010]
    assert [r['rid'] for r in runs[1_000_010]] == [1_000_010, 1_000_012, 1_000_014]


def test_primary_hm():
    cats = {1: {'path_ids': [9, 1]}, 2: {'path_ids': [8, 2]}, 3: {'path_ids': [3]}}
    members = {1: [10, 11, 12], 2: [10, 11], 3: list(range(100))}
    it = {'id': 10, 'category_ids': [3, 1, 2]}
    assert units.primary_hm(it, members, cats) == (2, 'hm_primary')          # the fewest recordings
    assert units.primary_hm(it, members, cats, ser_cat=9) == (1, 'hm_primary')  # under its series
    assert units.primary_hm({'id': 10, 'category_ids': [1, 7]}, members, cats) == (1, 'hm_only')
    assert units.primary_hm({'id': 10, 'category_ids': [7]}, members, cats) == (None, None)
    m2 = {1: [10, 11], 2: [10, 11]}                                          # mirrors: the item's order
    assert units.primary_hm({'id': 10, 'category_ids': [2, 1]}, m2, cats)[0] == 2


def test_primary_one_per_class():
    # data gap 19: VeAta Tetzaveh 5741, two mirrored 'Series #1' categories (35234, 32259); each item lists them in
    # its own order, and item 5241's series is the other copy. Per item, 5241 went to 35234 and the rest to 32259
    cats = {35234: {'path_ids': [32641, 35234]}, 32259: {'path_ids': [32257, 32259]}, 34356: {'path_ids': [34356]}}
    items = {5238: {'id': 5238, 'category_ids': [54084, 32259, 35234, 34356]},
             5239: {'id': 5239, 'category_ids': [54084, 32259, 34356, 35234]},
             5240: {'id': 5240, 'category_ids': [32259, 34356, 35234, 54084]},
             5241: {'id': 5241, 'category_ids': [35234, 34356, 32259, 54084]}}
    members = {35234: [5238, 5239, 5240, 5241], 32259: [5238, 5239, 5240, 5241], 34356: [5238, 5239, 5240, 5241, 1, 2]}
    ser = {5238: 32259, 5239: 32259, 5240: 32259, 5241: 35234}
    old = {i: units.primary_hm(it, members, cats, ser[i])[0] for i, it in items.items()}
    assert old == {5238: 32259, 5239: 32259, 5240: 32259, 5241: 35234}
    rank = units.class_rank(members, {**items, 1: {'category_ids': [34356]}, 2: {'category_ids': [34356]}})
    under = units.class_under(members, cats, ser.get)
    assert under == {35234: False, 32259: True, 34356: False}
    new = {i: units.primary_hm(it, members, cats, ser[i], rank, under)[0] for i, it in items.items()}
    assert set(new.values()) == {32259}
    # no series: the listing rank decides, the same for every member (ofen 12539: 38045 first, its siblings 48233)
    m2 = {38045: [1, 2, 3], 48233: [1, 2, 3]}
    it2 = {1: {'id': 1, 'category_ids': [38045, 48233]}, 2: {'id': 2, 'category_ids': [48233, 38045]},
           3: {'id': 3, 'category_ids': [48233, 38045]}}
    r2 = units.class_rank(m2, it2)
    assert {units.primary_hm(it, m2, {}, None, r2, {38045: False, 48233: False})[0] for it in it2.values()} == {48233}


def test_runs_introduction():
    # data gap 23: otzer 1005819 (כל השונה, the introduction) and 1005823 (the maamar) are one run, not two
    def c(uid, title):
        return {'uid': uid, 'src': 'otzer', 'speaker_id': 77, 'lang': 'x', 'piece_sid': 'piece:p', 'title': title,
                'source_title': None, 'parts': 4, 'primary_parts': 4}
    cs = [c(1005819, 'המשך תרס"ו ד"ה כל השונה תרס"ז (הקדמה)'), c(1005823, 'המשך תרס"ו ד"ה כל השונה תרס"ז')]
    intro = lambda x: tf.intro_marker(x['title'])  # noqa: E731
    units.number_runs(cs, lambda x: None, lambda x: False, intro)
    assert [(x['run_no'], x['runs'], x['run_method']) for x in cs] == [(None, None, 'introduction'), (None, None, None)]
    cs.append(c(1005900, 'המשך תרס"ו ד"ה כל השונה תרס"ז'))
    units.number_runs(cs, lambda x: None, lambda x: False, intro)
    assert [(x['run_no'], x['runs'], x['run_method']) for x in cs] == [(None, None, 'introduction'), (1, 2, 'uid_order'),
                                                                       (2, 2, 'uid_order')]
    assert tf.intro_marker('תניא הקדמת המלקט') and tf.intro_marker('Introduction')
    assert not tf.intro_marker('ד"ה כימי צאתך') and not tf.intro_marker('המקדמת')


def test_runs():
    def c(uid, src, title, sn=None):
        return {'uid': uid, 'src': src, 'speaker_id': 7, 'lang': 'x', 'piece_sid': 'piece:p', 'title': title,
                'source_title': None, 'parts': 4, 'primary_parts': 4, '_sn': sn}
    cs = [c(5, 'otzer', 'ד"ה כימי צאתך מסלול אחרת'), c(9, 'otzer', 'ד"ה כימי צאתך'), c(3, 'hm', 'Series #2', 2),
          c(4, 'hm', 'Series #1', 1)]
    units.number_runs(cs, lambda x: x['_sn'], lambda x: x['src'] == 'otzer' and tf.run_marker(x['title']))
    got = {x['uid']: (x['run_no'], x['runs'], x['run_method']) for x in cs}
    assert got == {9: (1, 2, 'title_marker'), 5: (2, 2, 'title_marker'), 4: (1, 2, 'series_no'), 3: (2, 2, 'series_no')}
    lone = [c(1, 'hm', 'a')]
    units.number_runs(lone, lambda x: None, lambda x: False)
    assert lone[0]['run_no'] is None
    mirror = [c(1, 'hm', 'a'), dict(c(2, 'hm', 'a'), primary_parts=0)]     # a mirror category is no run
    units.number_runs(mirror, lambda x: None, lambda x: False)
    assert mirror[0]['run_no'] is None


def _bo():
    subjects = [
        {'sid': 'work:w', 'facet': 'work', 'label_he': 'w', 'label_en': None, 'parent_sid': None},
        {'sid': 'sec:w:1', 'facet': 'section', 'label_he': None, 'label_en': None, 'parent_sid': 'work:w'},
        {'sid': 'sec:w:2', 'facet': 'section', 'label_he': None, 'label_en': None, 'parent_sid': 'work:w'},
        {'sid': 'parsha:noach', 'facet': 'parsha', 'label_he': 'נח', 'label_en': None, 'parent_sid': None},
        {'sid': 'parsha:bereishis', 'facet': 'parsha', 'label_he': 'בראשית', 'label_en': None, 'parent_sid': None},
    ]
    return series_order.BookOrder(subjects, {'works': [{'id': 'w'}], 'parshiyos': [{'id': 'bereishis'}, {'id': 'noach'}]})


def _m(rid, cls, ord_, sec=(), parsha=(), part=None):
    return {'rid': rid, 'class_uid': cls, 'class_ord': ord_, 'section': list(sec), 'parsha': list(parsha),
            'part_no': part}


def test_member_order():
    bo = _bo()
    # two classes on one section must not interleave (the old order was section, then part_no)
    mem = [_m(1, 100, 1, ['sec:w:2']), _m(2, 200, 1, ['sec:w:2']), _m(3, 100, 2, ['sec:w:2']), _m(4, 200, 2, ['sec:w:2']),
           _m(5, 300, 1, ['sec:w:1'])]
    assert series_order.member_order(mem, bo) == ('section_class_part', [5, 1, 3, 2, 4])
    # parsha first: all part 1s then all part 2s was the bug
    mem = [_m(1, 10, 1, parsha=['parsha:noach']), _m(2, 10, 2, parsha=['parsha:noach']),
           _m(3, 20, 1, parsha=['parsha:bereishis']), _m(4, 20, 2, parsha=['parsha:bereishis'])]
    assert series_order.member_order(mem, bo) == ('parsha_class_part', [3, 4, 1, 2])
    # numbered sections (Sefer HaMaamarim years) win over parsha
    mem = [_m(1, 10, 1, ['sec:w:2'], ['parsha:bereishis']), _m(2, 20, 1, ['sec:w:1'], ['parsha:noach'])]
    assert series_order.member_order(mem, bo) == ('section_class_part', [2, 1])
    # data gap 20: hemshech maamarim (level `maamar`, in Subject.ord) order a series over its parshiyos
    hb = series_order.BookOrder([
        {'sid': 'work:h', 'facet': 'work', 'label_he': 'h', 'label_en': None, 'parent_sid': None, 'ord': 1},
        {'sid': 'sec:h:vayoleich', 'facet': 'section', 'label_he': 'ויולך', 'label_en': None, 'parent_sid': 'work:h',
         'ord': 11, 'level': 'maamar'},
        {'sid': 'sec:h:kadesh', 'facet': 'section', 'label_he': 'קדש', 'label_en': None, 'parent_sid': 'work:h',
         'ord': 42, 'level': 'maamar'},
        {'sid': 'parsha:shemos', 'facet': 'parsha', 'label_he': 'שמות', 'label_en': None, 'parent_sid': None, 'ord': 13},
        {'sid': 'parsha:beshalach', 'facet': 'parsha', 'label_he': 'בשלח', 'label_en': None, 'parent_sid': None, 'ord': 16},
    ], {'works': [{'id': 'h'}]})
    mem = [_m(1, 10, 1, ['sec:h:kadesh'], ['parsha:shemos']), _m(2, 20, 1, ['sec:h:vayoleich'], ['parsha:beshalach'])]
    assert series_order.member_order(mem, hb) == ('section_class_part', [2, 1])
    # a broad section (level `book`) does not place a row that has a finer one (Likkutei Torah Shir HaShirim)
    lb = series_order.BookOrder([
        {'sid': 'work:lt', 'facet': 'work', 'label_he': 'lt', 'label_en': None, 'parent_sid': None, 'ord': 1},
        {'sid': 'sec:lt:sefer_devarim', 'facet': 'section', 'label_he': 'ספר דברים', 'label_en': None,
         'parent_sid': 'work:lt', 'ord': 25, 'level': 'book'},
        {'sid': 'sec:lt:reeh', 'facet': 'section', 'label_he': 'ראה', 'label_en': None, 'parent_sid': 'work:lt',
         'ord': 29, 'level': 'parsha'},
        {'sid': 'sec:lt:shir_hashirim', 'facet': 'section', 'label_he': 'שיר השירים', 'label_en': None,
         'parent_sid': 'work:lt', 'ord': 44, 'level': 'parsha'},
    ], {'works': [{'id': 'lt'}]})
    mem = [_m(1, 10, 1, ['sec:lt:sefer_devarim', 'sec:lt:shir_hashirim']), _m(2, 20, 1, ['sec:lt:reeh'])]
    assert series_order.member_order(mem, lb) == ('section_class_part', [2, 1])
    # row 27: a mishna places its row, not the chapter it also carries (the chapter's key is a prefix of the
    # mishna's, so the plain minimum took the chapter and left the class order: two runs of Avos chapter 2)
    pa = series_order.BookOrder([
        {'sid': 'work:pa', 'facet': 'work', 'label_he': 'pa', 'label_en': None, 'parent_sid': None, 'ord': 1},
        {'sid': 'sec:pa:2', 'facet': 'section', 'label_he': 'פרק ב', 'label_en': None, 'parent_sid': 'work:pa',
         'ord': 3, 'level': 'chapter'},
        {'sid': 'sec:pa:2:1', 'facet': 'section', 'label_he': 'משנה א', 'label_en': None, 'parent_sid': 'sec:pa:2',
         'ord': 1, 'level': 'mishna'},
        {'sid': 'sec:pa:2:9', 'facet': 'section', 'label_he': 'משנה ט', 'label_en': None, 'parent_sid': 'sec:pa:2',
         'ord': 7, 'level': 'mishna'},
    ], {'works': [{'id': 'pa'}]})
    mem = [_m(10193, 51185, 1, ['sec:pa:2', 'sec:pa:2:9']), _m(47507, 51185, 16, ['sec:pa:2', 'sec:pa:2:9']),
           _m(47508, 51185, 12, ['sec:pa:2', 'sec:pa:2:1']), _m(5, 51185, 20, ['sec:pa:2'])]
    assert series_order.member_order(mem, pa) == ('section_class_part', [5, 47508, 10193, 47507])
    # no sections: class, then part; hemshech order first
    mem = [_m(1, 10, 1), _m(2, 20, 1), _m(3, 10, 2), _m(4, 20, 2), _m(5, None, None, part=1)]
    assert series_order.member_order(mem, bo) == ('class_part', [1, 3, 2, 4, 5])
    assert series_order.member_order(mem, bo, {2: 0, 4: 0})[1][:2] == [2, 4]


def test_series_name_work():
    path = [{'id': 1, 'label': 'אידיש', 'seg': 'structural'}, {'id': 2, 'label': 'תניא - לקוטי אמרים', 'seg': 'work'},
            {'id': 3, 'label': "ר' חיים שלום דייטש", 'seg': 'speaker'}, {'id': 4, 'label': 'Series #1', 'seg': 'series'}]
    assert series.series_name_work(path) == ('תניא - לקוטי אמרים / Series #1', 'hm_path_work')
    p2 = path[:2] + [{'id': 5, 'label': "ויאמר גו'", 'seg': 'piece'}, path[3]]
    assert series.series_name_work(p2) == ("ויאמר גו' / Series #1", 'hm_path')
    assert series.ser_id_class(29149, 85, True) == 391_490_085 and series.ser_id_class(30612, 58, False) == 30612


def test_courses():
    parent = {'work:a/b': 'work:a', 'work:a': None}
    ser = {7: {'section_scope': ['sec:x'], '_multi_piece': False}, 8: {'section_scope': None, '_multi_piece': False},
           9: {'section_scope': None, '_multi_piece': True}}
    base = {'genre': [], 'speaker_id': 1, 'piece_sid': None, 'series_id': None, 'work': [], 'year': [], 'title_stem': None}
    k = lambda **x: courses.course_key(dict(base, **x), ser, parent, lambda r: x.get('_u', []))  # noqa: E731
    assert k(genre=['genre:ideas'], piece_sid='piece:p') == (None, None)
    assert k(series_id=9, piece_sid='piece:p') == ('s:9', 'class')
    assert k(piece_sid='piece:p', series_id=7) == ('p:piece:p', 'piece')
    assert k(series_id=7) == ('c:sec:x', 'section')
    assert k(work=['work:a', 'work:a/b'], year=['year:5700']) == ('w:work:a/b:year:5700', 'work_year')
    assert k(work=['work:a'], series_id=8) == ('w:work:a:', 'work_year')
    assert k(series_id=8) == ('s:8', 'series')
    assert k(_u=[(5, 3), (4, 3), (6, 9)]) == ('u:6', 'unit')
    assert k(title_stem='X') == ('t:X', 'stem')
    assert k() == (None, None)
    mp = courses.missing_parts
    assert mp([{'title_part': 1, 'part_no': 1}, {'title_part': 4, 'part_no': 2}]) == [2, 3]
    assert mp([{'title_part': None, 'part_no': None}]) is None
    assert mp([{'title_part': None, 'part_no': 1}, {'title_part': None, 'part_no': 2}]) == []


def test_course_names():
    ks = courses.keyed_subject
    assert ks('piece', 'p:piece:rebbe:5711:באתי_לגני') == ('piece:rebbe:5711:באתי_לגני', None)
    assert ks('section', 'c:sec:x') == ('sec:x', None)
    assert ks('work_year', 'w:work:a/b:year:5700') == ('work:a/b', 'year:5700')
    assert ks('work_year', 'w:work:a:') == ('work:a', None)
    assert ks('unit', 'u:6') == (None, None) and ks('stem', 't:X') == (None, None)
    label = {'piece:p': 'באתי לגני', 'sec:x': 'מצות האמנת אלקות', 'work:a': 'דרך מצותיך', 'year:5784': 'תשפד', 'work:k': 'קונטרס'}
    label_en = {'piece:p': 'Basi LeGani', 'work:a': 'Derech Mitzvosecha', 'year:5784': '5784'}
    ser = {9: {'name': 'סדרה'}}
    classes = {6: {'title': 'שיעור'}}
    cn = lambda how, ck: courses.course_names(how, ck, label, label_en, ser, classes)  # noqa: E731
    assert cn('piece', 'p:piece:p') == ('באתי לגני', 'Basi LeGani', 'subject_label')
    assert cn('section', 'c:sec:x') == ('מצות האמנת אלקות', None, None)       # no English label: none made up
    assert cn('work_year', 'w:work:a:year:5784') == ('דרך מצותיך תשפד', 'Derech Mitzvosecha 5784', 'work_year_label')
    assert cn('work_year', 'w:work:a:') == ('דרך מצותיך', 'Derech Mitzvosecha', 'work_year_label')
    assert cn('work_year', 'w:work:k:year:5784') == ('קונטרס תשפד', None, None)  # the year alone is not a name
    assert cn('class', 's:9') == ('סדרה', None, None)
    assert cn('unit', 'u:6') == ('שיעור', None, None)
    assert cn('stem', 't:X') == ('X', None, None)


def test_row24_names_and_langs():
    # a teacher's category under a work is named by the work alone (hm_path_less_speaker)
    path = [{'id': 1, 'label': 'English Library', 'seg': 'structural'},
            {'id': 55124, 'label': 'Tanya - Likutei Amarim', 'seg': 'work'},
            {'id': 55898, 'label': 'Reb Yossi Jacobson', 'seg': 'speaker'}]
    assert series.series_name_work(path) == ('Tanya - Likutei Amarim', 'hm_path_less_speaker')
    # under a structural category the teacher's name is all there is (hm_path)
    assert series.series_name_work([path[0], path[2]]) == ('Reb Yossi Jacobson', 'hm_path')
    # course langs are codes: otzer's term mapped, HM's library kept
    lc = courses.lang_codes
    assert lc([{'lang': 'yi'}, {'lang': 'אידיש'}]) == ['yi']
    assert lc([{'lang': 'לשון הקודש'}, {'lang': 'en'}, {'lang': None}]) == ['en', 'he']
    assert lc([{'lang': None}]) is None


def test_class_series_per_class():
    # row 26: Pirkei Avos ch. 2 of speaker 88. Every item is in the class's six month copies (51178 Av, 51185 Nisan,
    # ...), listed in its own order; none is in a series. Per item (no rank) they split by listing order; per class
    # they are one class, so one class series.
    cats = {c: {'path_ids': [c]} for c in (51178, 51185, 51199)}
    items = {10195: {'id': 10195, 'category_ids': [51178, 51185, 51199]},
             47507: {'id': 47507, 'category_ids': [51185, 51199, 51178]},
             6880: {'id': 6880, 'category_ids': [51199, 51185, 51178]}}
    members = {c: sorted(items) for c in cats}
    old = {units.primary_hm(it, members, cats)[0] for it in items.values()}
    assert old == {51178, 51185, 51199}
    rank = units.class_rank(members, items)
    under = units.class_under(members, cats, lambda i: None)
    assert {units.primary_hm(it, members, cats, None, rank, under)[0] for it in items.values()} == {51185}


def test_class_primary_moves():
    # row 26: VeAta Tetzaveh 5741 (Reb Meilich). 32259 (by volume) and 35234 (by parsha) are two `Series #1` copies
    # holding the same four recordings; 5241 lists 35234 first, so its series was 35234. Its class is 32259.
    cats = {32259: {'path_ids': [32257, 32259]}, 35234: {'path_ids': [32641, 35234]},
            900: {'path_ids': [900]}, 901: {'path_ids': [901]}}
    hm_ser = {32259, 35234, 900}
    members = {32259: {5238, 5239, 5240, 5241}, 35234: {5238, 5239, 5240, 5241}, 900: {1, 2, 5241}}
    of = {5238: 32259, 5239: 32259, 5240: 32259, 5241: 35234, 1: 900, 2: 900}
    prim = {5238: 32259, 5239: 32259, 5240: 32259, 5241: 32259, 1: 901, 2: 901}
    moves = series.class_primary_moves(sorted(of), prim.get, cats, hm_ser, members, of)
    assert moves == {5241: (35234, 32259, 32259)}
    # not a mirror: a series holding recordings the main class's series does not (900 holds 1, 2) keeps them
    of2 = {**of, 5241: 900}
    assert series.class_primary_moves(sorted(of2), prim.get, cats, hm_ser, members, of2) == {}
    # a class under no series moves nothing (901)
    assert all(i not in moves for i in (1, 2))
    # the emptied copy is marked as a mirror of the series that holds its recordings
    of3 = {**of, 5241: 32259}
    marks = series.mirror_marks(hm_ser, members, of3, set(of3.values()))
    assert marks == {35234: (32259, 'members_equal')}
    # a smaller copy is `members_subset`; a series with recordings of its own is never marked
    m4 = {**members, 35234: {5238, 5239}}
    assert series.mirror_marks(hm_ser, m4, of3, set(of3.values())) == {35234: (32259, 'members_subset')}


def test_resolve_retired():
    # row 26: 51178 (Pirkei Avos ch. 2, Av copy) is no series any more; its recordings are in 51185 now
    e = [{'ser_id': 51178, 'since': '2026-12-14', 'rule': 'class_series_per_class', 'rids': [10195, 10196, 1]}]
    got = series.resolve_retired(e, {51185}, {10195: 51185, 10196: 51185}.get)
    assert got[0]['to'] == 51185 and got[0]['to_method'] == 'members_most' and got[0]['to_share'] == 0.667
    try:
        series.resolve_retired(e, {51178}, {}.get)
        raise AssertionError('a retired id that is a series again must fail')
    except AssertionError as x:
        assert 'again' in str(x)


if __name__ == '__main__':
    for name, fn in sorted(globals().items()):
        if name.startswith('test_'):
            fn()
    print('test_units: ok')
