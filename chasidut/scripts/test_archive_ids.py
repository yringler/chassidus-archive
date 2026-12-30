"""Tests of the archive ingest rules (archive_rules.py) and of the committed archive data (archive_ids.py).

    python3 -I chasidut/scripts/test_archive_ids.py
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
MONO = os.path.dirname(PROJ)
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(MONO, 'otzer', 'scripts'))
import archive_ids as A  # noqa: E402
import archive_rules as AR  # noqa: E402
import shards  # noqa: E402

FAILS = []


def eq(got, want, what):
    if got != want:
        FAILS.append(f'{what}: got {got!r}, want {want!r}')


def test_bare_year():
    eq(AR.bare_year('תשי'), 5710, 'bare_year תשי')
    eq(AR.bare_year('תשכו'), 5726, 'bare_year תשכו')
    eq(AR.bare_year('התשעט'), 5779, 'bare_year with ה')
    eq(AR.bare_year('תרצו'), 5696, 'bare_year תרצו')
    eq(AR.bare_year('תורה'), None, 'bare_year: a word, not canonical')
    eq(AR.bare_year('תש'), None, 'bare_year: too short')
    # a year that ends a parsha's name is skipped; the last year wins in subcategory names
    eq(AR.bare_years('פרשת כי תשא'), [], 'bare_years כי תשא')
    # both are years; subcategory_sids takes the last ('תקעו … תשמז': the maamar's year is the later one)
    eq([y for _, y in AR.bare_years('תקעו תשמז')], [5576, 5747], 'bare_years: every year, in order')


def test_chelek_part():
    eq(AR.chelek_part('אגרת הקודש סימן טו חלק ד'), 4, 'chelek last part')
    eq(AR.chelek_part('חלק ב שנת תשעח'), 2, 'chelek before a year')
    eq(AR.chelek_part('לקוטי שיחות חלק כז'), None, 'chelek after שיחות is a volume')
    eq(AR.chelek_part('תניא פרק ג'), None, 'no chelek')


def test_dash_part():
    eq(AR.dash_part('הלכות תפלה – יג'), ('הלכות תפלה', 13), 'dash_part en dash, Hebrew numeral')
    eq(AR.dash_part('גנזים באנגלית -18'), ('גנזים באנגלית', 18), 'dash_part digits, no space')
    eq(AR.dash_part('לט מלאכות - קוצר - ד'), ('לט מלאכות - קוצר', 4), 'dash_part: the last dash only')
    eq(AR.dash_part('לט מלאכות - קוצר'), (None, None), 'dash_part: a word, not a number')
    eq(AR.dash_part('לט מלאכות - דש'), (None, None), 'dash_part: a word that spells 304')
    eq(AR.dash_part('הלכות שבת - יה'), (None, None), 'dash_part: not canonical (טו/טז rule)')
    eq(AR.dash_part('הלכות נטילת ידים לסעודה - ה נטילת ידים'), (None, None), 'dash_part: not at the end')
    eq(AR.dash_part('שיעור - תשפ'), (None, None), 'dash_part: a year is over 199')
    # a run needs two titles with distinct numbers: Lag BaOmer twice is not a run
    eq(AR.dash_runs(['ספירת העומר - לג', 'ספירת העומר - לג']), {}, 'dash_runs: one number twice')
    eq(AR.dash_runs(['הלכות ציצית - א', 'הלכות ציצית - ב', 'משהו - ג']), {'הלכות ציצית': {1, 2}}, 'dash_runs: a run')
    eq(AR.dash_runs(['a - 1', 'a - 2'], min_rows=3), {}, 'dash_runs: min_rows')


def test_gregorian_date():
    # 2019-05-30 was a Thursday; uploaded the next week
    eq(AR.gregorian_date('Thursday 05 30 2019', '2019-06-03'), ('2019-05-30', 'desc_gregorian_weekday'), 'greg weekday')
    eq(AR.gregorian_date('2013 07 08 monday', '2013-07-20'), ('2013-07-08', 'desc_gregorian_weekday'), 'greg y-m-d')
    # both readings fall in the window (05-06 and 06-05): ambiguous without a weekday
    eq(AR.gregorian_date('05 06 2020', '2020-06-10'), (None, None), 'greg ambiguous')
    # one reading only: 13 cannot be a month
    eq(AR.gregorian_date('06 13 2020', '2020-06-20'), ('2020-06-13', 'desc_gregorian'), 'greg one reading')
    eq(AR.gregorian_date('06 13 2020', '2021-06-20'), (None, None), 'greg outside the window')
    eq(AR.gregorian_date('', '2020-01-01'), (None, None), 'greg empty')


def test_hebrew_date():
    eq(AR.hebrew_date('שנת תשעט', '2019-03-01'), (5779, None, None), 'hebrew year')
    eq(AR.hebrew_date('אגרת הקודש סימן י חלק ג תשעה', '2015-02-01'), (5775, 'bare', None), 'bare last word')
    eq(AR.hebrew_date('שנת תשעט', '2010-01-01'), (None, None, None), 'year after the upload')
    eq(AR.hebrew_date('שנת תשלה', '2019-01-01'), (None, None, None), 'year before 5753 is the text, not the class')
    y, m, d = AR.hebrew_of(__import__('datetime').date(2019, 3, 1))
    eq((y, m, d), (5779, 13, 24), 'hebrew_of 2019-03-01 is 24 Adar I 5779 (unified month 13 in a leap year)')


def test_quality_and_language():
    eq(AR.quality({'title_he': 'נמחק', 'duration_s': 50, 'mp3_status': 200}, 'ok'), ['deleted', 'stub'], 'quality')
    eq(AR.quality({'title_he': 'x', 'duration_s': 900, 'mp3_status': 404, 'mp4_status': 404}, None), ['no_audio'],
       'quality no audio before upload')
    eq(AR.quality({'title_he': 'x', 'duration_s': 900}, 'lost'), ['no_audio'], 'quality lost')
    eq(AR.language_word('הרב יואל כהן אידיש שנת תשפ'), 'yi', 'language yi')
    eq(AR.language_word('in English'), 'en', 'language en')
    eq(AR.language_word('אידיש באנגלית'), None, 'language two')


def test_subcategory_sids():
    u = AR.unified()
    subject_rows = shards.read_shards(os.path.join(MONO, 'unified', 'data', 'subjects'))
    known = {r['sid'] for r in subject_rows}
    sections = AR.section_index(subject_rows)
    got = AR.subcategory_sids('פרק ג', {'sids': ['work:tanya/likkutei_amarim'], 'work': 'tanya/likkutei_amarim'},
                              known, sections)
    eq('sec:tanya/likkutei_amarim:3' in got, True, f'tanya chapter 3 section in {got}')
    got = AR.subcategory_sids('שמות', {'sids': ['work:torah_or'], 'work': 'torah_or'}, known, sections)
    eq(any(s.startswith('sec:sefer_shemos') for s in got), False, f'שמות under Torah Or is the parsha, not the sefer: {got}')
    del u


def test_committed_data():
    rows = shards.read_shards(os.path.join(PROJ, 'data', 'archive_ids'))
    items = shards.read_shards(os.path.join(PROJ, 'data', 'items'))
    eq(len(rows), len(items), 'one archive_ids row per item')
    known = {r['sid'] for r in shards.read_shards(os.path.join(MONO, 'unified', 'data', 'subjects'))}
    known |= {p['sid'] for p in shards.read_shards(os.path.join(PROJ, 'data', 'pieces'))}    # archive_place.py's pieces
    bad = [(r['key'], s) for r in rows for f in ('rebbe', 'work', 'section', 'parsha', 'cal', 'year', 'genre', 'topics',
                                                  'persons', 'piece') for s in r[f] if s not in known]
    eq(bad[:3], [], "every sid is a unified subject or one of data/pieces")
    for r in rows:
        for s in r['subject_methods']:
            if not any(s in r[f] for f in ('rebbe', 'work', 'section', 'parsha', 'cal', 'year', 'genre', 'topics',
                                            'persons', 'piece')):
                FAILS.append(f'{r["key"]}: subject_methods names {s}, not in a facet')
                break
        if r['audio_url_method'] and not (r['audio_status'] == 'ok' and r['audio_url_method'] == 'r2_upload'):
            FAILS.append(f'{r["key"]}: an audio URL method that is not an ok R2 upload')
        if r['same_as_tier'] and r['same_as_rid'] is None:
            FAILS.append(f'{r["key"]}: same_as_tier without same_as_rid')
        if r['part_no'] is not None and r['part_no_method'] not in ('title_chelek', 'title_dash_run'):
            FAILS.append(f'{r["key"]}: part_no without its method')
        if bool(r['area']) != bool(r['area_method']):
            FAILS.append(f'{r["key"]}: area without its method, or a method without an area')
        if r['date_method'] and not (r['recorded_date'] or r['taught_year']):
            FAILS.append(f'{r["key"]}: date_method without a date')
    # the R2 URL lives only in data/r2 (its public_url); archive_ids says which rows have one (r2_upload)
    r2 = {e['key']: e for e in shards.read_shards(os.path.join(PROJ, 'data', 'r2'))}
    for r in rows:
        if r['audio_url_method'] == 'r2_upload' and not (r2.get(r['key'], {}).get('status') == 'ok'
                                                         and r2[r['key']].get('public_url', '').startswith('https://')):
            FAILS.append(f'{r["key"]}: r2_upload without an ok data/r2 public_url')
            break
    # a pass's English name ends with its own year (a stale loop variable once named 64 of 67 passes a year off)
    for r in rows:
        if r['pass_name_en'] and not r['pass_name_en'].split(' (')[0].endswith(str(r['pass_year'])):
            FAILS.append(f'{r["key"]}: pass_name_en {r["pass_name_en"]!r} does not name pass_year {r["pass_year"]}')
            break
    series = shards.read_shards(os.path.join(PROJ, 'data', 'series'))
    eq(max(s['members'] for s in series) <= 400, True, 'no series over 400 rows')
    with open(os.path.join(PROJ, 'data', 'archive_map.json'), encoding='utf-8') as f:
        amap = json.load(f)
    unknown = [s for c in amap['categories'].values() for s in c['sids'] if s not in known]
    unknown += [s for c in amap['subcategories'].values() for s in c['sids'] if s not in known]
    unknown += [s for c in amap.get('items', {}).values() for s in c['sids'] if s not in known]
    eq(unknown, [], 'archive_map sids are unified subjects')
    # areas: every row of a category with areas that has a subcategory names one; series of a numbered run are in part order
    cat_areas = {c: set(e['areas']) for c, e in amap['categories'].items() if e.get('areas')}
    by_key = {it['key']: it for it in items}
    sub_cat = {s['sub_id']: s['categories'][0] for s in shards.read_shards(os.path.join(PROJ, 'data', 'subcategories'))}
    miss = [r['key'] for r in rows if by_key[r['key']]['subcategory_ids']
            and sub_cat.get(by_key[r['key']]['subcategory_ids'][0]) in cat_areas
            and r['area'] not in cat_areas[sub_cat[by_key[r['key']]['subcategory_ids'][0]]]]
    eq(miss[:3], [], 'every row in a subcategory of a category with areas has an area')
    for s in series:
        if s['name_method'] == 'title_numbered_run':
            mem = sorted((r for r in rows if r['series_key'] == s['series_key']), key=lambda r: r['series_pos'])
            eq(s['sub_id'], None, f'run series {s["name"]} has no subcategory')
            if s['order_method'] == 'title_part':
                eq([r['part_no'] for r in mem], sorted(r['part_no'] for r in mem), f'run series {s["name"]} in part order')
    # R' Sholom Ber Levin's Genazim in English: one series of 34 in part order (title_numbered_run)
    gen = [s for s in series if s['name_method'] == 'title_numbered_run' and s['speaker_id'] == 74]
    eq([(s['sub_name'], s['members'], s['order_method']) for s in gen], [('גנזים באנגלית', 34, 'title_part')], 'Genazim run series')


# ---- added 2026-12-18 for R' Chaim Shalom Deitsch's site (docs/archive-ingest.md "Passes, Tehillim, Hayom Yom days")

def test_title_days():
    eq(AR.title_days('היום יום - ג אדר'), [('adar', 3)], 'title_days one day')
    eq(AR.title_days('היום יום ח וט תמוז'), [('tamuz', 8), ('tamuz', 9)], 'title_days two days with ו')
    eq(AR.title_days('היום כט אלול א וב תשרי'), [('elul', 29), ('tishrei', 1), ('tishrei', 2)], 'title_days across months')
    eq(AR.title_days('היום יום יב אדר ב תשעא'), [('adar', 12)], 'title_days Adar II and a year')
    eq(AR.title_days('היום יום א ב אדר א'), [('adar1', 1), ('adar1', 2)], 'title_days Adar I')
    eq(AR.title_days('היום יום חי ויט אלול'), [('elul', 18), ('elul', 19)], 'title_days חי is 18')
    eq(AR.title_days('היום יום א טבט'), [], 'title_days: a misspelt month gives nothing')
    eq(AR.title_days('היום יום כא וכב'), [], 'title_days: days with no month')
    eq(AR.title_days('סיפור על אבי הרב'), [], 'title_days: no date')
    eq(AR.title_days('היום יום'), [], 'title_days: the stem alone')


def test_quality_short_ok():
    it = {'title_he': 'היום יום - ג אדר', 'duration_s': 83, 'mp3_status': 200, 'mp4_status': 200}
    eq(AR.quality(it, 'ok'), ['stub'], 'quality: under 2 minutes is a stub')
    eq(AR.quality(it, 'ok', short_ok=True), [], 'quality: not in a short_ok category')


def test_passes():
    import datetime
    d0 = datetime.date(2012, 1, 1)

    def seq(ranks, start=0, step=1):
        return [(f'k{start + i}', r, d0 + datetime.timedelta(days=(start + i) * step)) for i, r in enumerate(ranks)]
    # two passes through a 10-section work: the drop from 10 to 1 starts the second
    s = seq([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) + seq([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], start=10)
    got, holds = AR.passes(s, 10)
    eq(([len(p) for p in got], holds), ([10, 10], True), 'passes: a restart')
    # one class far behind (a re-upload) inside a pass is in no pass, and starts none
    s = seq([5, 6, 7, 8, 1, 8, 9, 9, 10, 10])
    got, holds = AR.passes(s, 10)
    eq(([len(p) for p in got], 'k4' in got[0]), ([9], False), 'passes: one row out of order')
    # a restart hidden in the median (ends on 8, 4, 4, restarts on 1, 2): the months between passes split it
    s = seq([1, 2, 3, 4, 6, 8, 4, 4]) + seq([1, 2, 4, 4, 4, 7, 8], start=300)
    got, holds = AR.passes(s, 9)
    eq([len(p) for p in got], [8, 7], 'passes: a gap of months starts a pass')
    # a work taught in pieces, out of order, does not hold
    s = seq([9, 2, 7, 1, 8, 3, 10, 2, 6, 1, 9, 4])
    eq(AR.passes(s, 10)[1], False, 'passes: the rule does not hold out of order')


def test_tehillim_sections():
    subj = {r['sid']: r for r in shards.read_shards(os.path.join(MONO, 'unified', 'data', 'subjects'))}
    eq(sum(1 for k in range(1, 151) if f'sec:tehillim:{k}' in subj), 150, 'unified has Tehillim 1-150')
    eq(subj['sec:tehillim:23']['parent_sid'], 'sec:tehillim:sefer_1', 'Tehillim 23 is in the first book')
    eq(subj['sec:tehillim:119']['parent_sid'], 'sec:tehillim:sefer_5', 'Tehillim 119 is in the fifth book')
    eq((subj['sec:tehillim:sefer_2']['level'], subj['sec:tehillim:sefer_2']['parent_sid']), ('book', 'work:tehillim'),
       'Tehillim book 2 is a book under the work')


def test_committed_deitsch_fields():
    rows = shards.read_shards(os.path.join(PROJ, 'data', 'archive_ids'))
    items = {it['key']: it for it in shards.read_shards(os.path.join(PROJ, 'data', 'items'))}
    d = [r for r in rows if r['unified_speaker_id'] == 58]
    cat = {r['key']: (items[r['key']]['categories'] or [''])[0] for r in d}
    tanya = [r for r in d if 'work:tanya' in r['work']]
    share = sum(1 for r in tanya if r['pass_key']) / len(tanya)
    eq(share >= 0.9, True, f'Deitsch Tanya rows with a pass ({share:.1%})')
    la = sorted({r['pass_year'] for r in d if r['pass_key'].startswith('tanya/likkutei_amarim:58:')})
    eq([y for y in range(5770, 5783) if y not in la], [], 'a Likkutei Amarim pass in every year 5770-5782')
    teh = [r for r in d if cat[r['key']] == 'תהילים עם רשי']
    eq(sum(1 for r in teh if any(s.startswith('sec:tehillim:') for s in r['section'])) >= 946, True, 'Tehillim chapters')
    hy = [r for r in d if cat[r['key']] == 'היום יום']
    eq(sum(1 for r in hy if 'stub' in r['quality']), 0, 'no Hayom Yom reading is a stub')
    eq(sum(1 for r in hy if any(len(s) == 9 for s in r['cal'])) >= 370, True, 'Hayom Yom readings with a day')
    fb = [r for r in d if 'genre:farbrengen' in r['genre'] and r['event_key'] and r['taught_year'] and r['cal']]
    eq(all(r['event_method'] in ('occasion_year', 'occasion_year_part_split')
           and r['event_key'].split('.')[0].endswith(f':{r["taught_year"]}') for r in fb), True,
       'farbrengen events are occasion and year')


def test_committed_events():
    rows = shards.read_shards(os.path.join(PROJ, 'data', 'archive_ids'))
    ev = {}
    for r in rows:
        if r['event_key']:
            ev.setdefault(r['event_key'], []).append(r)
    rep = [k for k, rs in ev.items() if len([r['part_no'] for r in rs if r['part_no']]) != len({r['part_no'] for r in rs if r['part_no']})]
    eq(rep, [], 'no event repeats a part number (a repeat starts the next evening)')
    nosp = [r for r in rows if r['event_key'] and not r['unified_speaker_id'] and not r['speaker_title']]
    eq(all(r['event_method'] in ('occasion_year_upload_day', 'occasion_year_part_split', 'occasion_upload_day',
                                 'occasion_upload_day_part_split')
           and r['event_key'].split('.')[0].endswith(':' + (r['date_ceiling'] or '')) for r in nosp), True,
       'an event with no speaker is keyed by its upload day too')
    eq(len({r['event_key'] for r in rows if r['event_key'].startswith('58:cal:06-14:5771')}), 2,
       "R' Deitsch's Purim 5771 is two evenings")


def test_committed_farbrengen_year():
    rows = shards.read_shards(os.path.join(PROJ, 'data', 'archive_ids'))
    fb = [r for r in rows if 'genre:farbrengen' in r['genre']]
    added = [r for r in fb if any(m == 'farbrengen_class_year' for m in r['subject_methods'].values())]
    eq(len(added) >= 850, True, f'farbrengens given their class year as the year facet ({len(added)})')
    eq(all(r['year'] == [f'year:{r["taught_year"]}'] and r['subject_methods'][r['year'][0]] == 'farbrengen_class_year'
           for r in added), True, 'farbrengen_class_year is year:<taught_year>, the only year sid')
    eq(sum(1 for r in fb if r['taught_year'] and not r['year']), 0, 'every dated farbrengen has a year')
    eq(sum(1 for r in rows if 'genre:farbrengen' not in r['genre']
           and 'farbrengen_class_year' in r['subject_methods'].values()), 0, 'only farbrengens get the class year')


def test_dibur_words():
    eq(AR.dibur_words('תורה אור פרשת נח דה ויאמר ה חלק ג הרב מנדל וועכטר שנת תשפ'), ['ויאמר', 'ה'], 'dibur: stops at חלק')
    eq(AR.dibur_words('מגילת אסתר דה חייב אינש'), ['חייב', 'אינש'], 'dibur after דה')
    eq(AR.dibur_words('אני לדודי', marked=False), ['אני', 'לדודי'], 'dibur of a subcategory name')
    eq(AR.dibur_words('תורה אור פרשת נח'), [], 'no ד"ה, no dibur')
    eq(AR.dibur_words('מאמרים לראש השנה תשג דה יום טוב של רה חלק א'), ['יום', 'טוב', 'של', 'ראש', 'השנה'],
       'dibur: רה written out as unified labels have it')
    eq(AR.words_agree(['חייב', 'איניש'], ['חייב', 'אינש', 'לבסומי']), 2, 'words agree by spelling skeleton')
    eq(AR.words_agree(['ויאמר'], ['ויאמר', 'ה']), 0, 'one word agrees only with a one-word dibur')


def test_ls_title():
    eq(AR.ls_title('לקוטי שיחות פרשת ויקהל חלק טז שיחה ב שנת תשעו'), (16, 2, None), 'ls: volume and sicha')
    eq(AR.ls_title('לקוטי שיחות פרשת ויצא חלק טו שיחה ג הרב יואל כהן חלק ב'), (15, 3, 2), 'ls: second חלק is the part')
    eq(AR.ls_title('תורה אור פרשת נח'), (None, None, None), 'ls: not Likkutei Sichos')


def test_years_in_words():
    eq(AR.shnas_year('המשך תרסו דה ושבתה הארץ חלק א שנת תשעג', '2017-05-01'), 5773, 'שנת: no 2-year window')
    eq(AR.shnas_year('חלק א שנת תשפ', '2015-01-01'), None, 'שנת: not after the upload')
    eq(AR.short_year('שע', '2011-01-01'), 5770, 'short year: שע')
    eq(AR.short_year('ג תמוז סט', '2009-07-07'), 5769, 'short year: last word')
    eq(AR.short_year('התוועדות ו תשרי הרב מייזליש עה', '2016-01-01'), None, 'short year: ע"ה after a name is no year')
    eq(AR.short_year('שפ', '2015-01-01'), None, 'short year: not after the upload')


def test_title_speaker():
    eq(AR.title_speaker('התוועדות י שבט עם הרב \u202bר מיכל וישצקי\u202c חלק א תשעב'), ['מיכל וישצקי'], 'speaker after הרב ר')
    eq(AR.title_speaker('התוועדות ו תשרי חלק ג שנת תשעד הרב מייזליש עה'), ['מייזליש'], 'speaker stops at ע"ה')
    eq(AR.title_speaker('התוועדות הכנה לג תמוז הרב אלטיין והרב גורביץ חלק א'), ['אלטיין', 'גורביץ'], 'two speakers')
    eq(AR.title_speaker('התוועדות יג תשרי חלק ג'), [], 'no speaker')
    eq(AR.title_speaker('התוועדות ראש חודש כסלו הרב מנחם מנדל גרונר חלק א'), ['מנחם מנדל גרונר'], 'מנחם is a first name')
    eq(AR.title_speaker('התוועדות ר"ח מנחם אב הרב גורביץ'), ['גורביץ'], 'מנחם אב is the month')
    eq(AR.title_speaker('התוועדות ראש חודש כסלו הרב גרונר ישיבת תומכי תמימים'), ['גרונר'], 'stops at a word after the name')
    eq(AR.title_speaker('ליקוטי תורה ושאבתם מים הרב ווכטר יא'), ['ווכטר'], 'stops at a part numeral')
    eq(AR.title_speaker('הלכות חנוכה הגהח ר נפתלי צבי שי ווייס שנת תשפא'), ['נפתלי צבי ווייס'], "skips שי' inside a name")
    eq(AR.title_speaker('סיכום התניא הרב אפרים אפרים דמיחובסקי'), ['אפרים דמיחובסקי'], 'a word typed twice')
    eq(AR.title_speaker('התוועדות עם הרב מיכאל-אהרן זליגסון שנת תשעו'), ['מיכאל אהרן זליגסון'], 'a hyphenated first name')
    eq(AR.title_speaker('שיעור יומי מהרב מנדל ווכטר א חשון'), ['מנדל ווכטר'], "'מהרב'")
    sp = AR.title_speaker_spans
    eq(sp('לקוטי שיחות חלק יג בהעלותך ב הרב זושא וואלף שנת תשפ'), [('זושא וואלף', True)], 'credited at the end')
    eq(sp('הרב ישראל צבי גליצינשטיין - כינוס צאתכם לשלום שנת תשפ'), [('ישראל צבי גליצינשטיין', True)], 'before a dash')
    eq(sp('מה עשה ר יוחנן גורדון ברכבת לפנות בוקר'), [('יוחנן גורדון', False)], 'a name the class is about')
    eq(sp('מה עשה הרב יוסף ווינברג שהחדר של הרבי היה נעולה - הרב יוסף פלטיאל שנת תשפ'),
       [('יוסף ווינברג', False), ('יוסף פלטיאל', True)], 'the subject, then the speaker')


SPEAKERS = [{'speaker_id': i, 'name_he': n} for i, n in [
    (58, "ר' חיים שלום דייטש"), (47, "ר' נתן גורארי'"), (126, "ר' מרדכי גורארי'"), (120, "ר' יצחק גאלדבערג"),
    (44, "ר' יעקב משה וואלבערג"), (98, "ר' מיכאל זעליגסאן"), (124, "ר' שלום בער גראנער"), (82, "ר' מענדל וועכטר"),
    (1557, 'הרב הערשל ווייס'), (177, "ר' בערעל ווייס"), (34, "ר' יקותיאל פרקש"), (85, "ר' אשר פרקש"),
    (80, "ר' יעקב לנדא"), (142, "ר' חיים יצחק אייזיק לנדא"), (127, "ר' יוסף יצחק גורעוויטש"), (191, "ר' שמואל גורעוויטש"),
    (114, "ר' שלום פעלדמאן"), (18, "ר' יקותיאל פלדמן"), (77, "ר' אלימלך (מיילך) צוויבל"), (40, "ר' זלמן גופין"),
    (87, 'הרבי')]] + [{'speaker_id': 205, 'name_he': 'מראות קודש', 'is_person': False}]


def test_speaker_names():
    eq(AR.name_fold('גאלדבערג'), AR.name_fold('גולדברג'), 'Yiddish and Hebrew spelling: one skeleton')
    eq(AR.name_fold('גורעוויטש'), AR.name_fold('גורביץ'), '-ovitch')
    eq(AR.first_fold('שלמה') != AR.first_fold('שלום'), True, 'שלמה is not שלום')
    eq(AR.name_words('הרה"ת ר\' אשר לעמיל הכהן שליט"א'), ['אשר', 'לעמיל', 'כהן'], 'titles out, הכהן a surname')
    eq(AR.first_names_fit(['משה'], ['יעקב', 'משה']), 'sub', 'a first name left out')
    eq(AR.first_names_fit(['שלום', 'חיים'], ['חיים', 'שלום']), 'sub', 'order aside')
    eq(AR.first_names_fit(['מיכאל', 'אהרן'], ['מיכאל']), 'super', 'a first name added')
    eq(AR.first_names_fit(['צבי'], ['הערשל']), None, 'no short form without alias')
    eq(AR.first_names_fit(['צבי'], ['הרשל'], alias=True), 'sub', 'צבי / הערשל')
    corpus = ['לייבל גרונר', 'מנחם מנדל גרונר', 'שלום חיים דייטש', 'נדל ווכטר']
    M = AR.SpeakerNames(SPEAKERS, corpus)
    m = lambda n: M.match(n)[:2]  # noqa: E731
    eq(m('יצחק גולדברג'), (120, 'title_name_normalised'), 'another spelling of the surname')
    eq(m('גולדבערג'), (120, 'title_surname_unique'), 'a unique surname in another spelling')
    eq(m('משה וולבערג'), (44, 'title_name_normalised'), 'a first name left out, another spelling')
    eq(m('משה וואלבערג'), (44, 'title_speaker_name'), 'the end of the name, as spelt (the rule before 2026-12-18)')
    eq(m('זליגסון'), (98, 'title_surname_unique'), 'זליגסון is Seligson')
    eq(m('מנדל ווכטר'), (82, 'title_name_normalised'), 'מנדל / מענדל')
    eq(m('ווכטר'), (82, 'title_surname_unique'), 'a typo in the corpus (NAME_HAND) does not count against him')
    eq(m('צבי ווייס'), (1557, 'title_first_name_alias'), 'צבי / הערשל')
    eq(m('מיילך צוויבל'), (77, 'title_speaker_name'), 'the nickname in brackets')
    eq(m('יוסף יצחק גורביץ'), (127, 'title_name_normalised'), 'גורביץ / גורעוויטש')
    eq(m('דיישט'), (58, 'title_name_hand'), 'a typo in the hand map')
    eq(m('זלמן פרקש'), (85, 'title_name_hand'), 'owner: זלמן פרקש is 85')
    eq(m('שניאור זלמן גופין'), (40, 'title_name_normalised'), 'the speaker list gives the short first name')
    eq(m('דייטש'), (58, 'title_speaker_surname'), 'שלום חיים דייטש agrees')
    eq(AR.SpeakerNames(SPEAKERS, corpus + ['יוסף אליהו דייטש']).match('דייטש')[3], 'surname_elsewhere',
       'another Deitsch in the corpus (archive_ids passes only names in speaker position)')
    # a guest (guest_speakers) never takes a bare surname, from its teacher or alone; his full name is his
    more = SPEAKERS + [{'speaker_id': 10172, 'name_he': 'הרב מאיר דייטש', 'method': 'source_teacher', 'source_ids': ['ytchassidus:172']},
                       {'speaker_id': 10023, 'name_he': 'הרב יוסף חיים קנטור', 'method': 'source_teacher', 'source_ids': ['ytchassidus:23']},
                       {'speaker_id': 30023, 'name_he': 'הרב מתתיהו קאנטאר', 'method': 'source_teacher', 'source_ids': ['drives:23']},
                       {'speaker_id': 30025, 'name_he': 'הרב עזריעל מאנדל', 'method': 'source_teacher', 'source_ids': ['drives:25']}]
    guests = AR.guest_speakers(more, [{'new_speaker': 172, 'items': 1}, {'new_speaker': 23, 'items': 40}])
    eq(guests, {10172, 30023, 30025}, 'guests: one video, or the Drives only')
    G = AR.SpeakerNames(more, corpus, guests)
    eq([G.match(n)[0] for n in ('דייטש', 'מאיר דייטש', 'קנטור', 'מתתיהו קאנטאר', 'מאנדל')], [58, 10172, 10023, 30023, None],
       'a surname is never a guest')
    eq(AR.SpeakerNames(more, corpus).match('דייטש')[0], None, 'without the guests rule he would lose it')
    # never a guess
    eq(M.match('גורארי')[3], 'several', 'a surname two speakers share')
    eq(M.match('גורביץ')[2:], ([127, 191], 'several'), 'גורביץ: 127 and 191')
    eq(M.match('גרונר')[2:], ([124], 'surname_elsewhere'), 'texts give גרונר with two other first names')
    eq(M.match('לייבל גרונר')[2:], ([124], 'first_name_differs'), 'Leibel Groner is not Sholom Ber Groner')
    eq(M.match('יעקב אייזיק לנדא')[2:], ([80], 'first_name_longer'), 'a first name added where four are Landaus')
    eq(M.match('נפתלי צבי ווייס')[:2], (1557, 'title_name_hand'), 'נפתלי צבי ווייס: the hand map (2026-12-21, the channel\'s teacher merged into 1557)')
    eq(M.match('שמואל צבי ווייס')[2:], ([1557], 'first_name_longer'), 'a first name added, two Weisses')
    eq(M.match('שלמה פלדמן')[2:], ([18, 114], 'first_name_differs'), 'שלמה is not שלום')
    eq(M.match('מרדכי פרקש')[2:], ([34, 85], 'first_name_differs'), 'two Farkashes, neither מרדכי')
    eq(M.match('מייזליש')[2:], ([], 'none'), 'no archive speaker')
    eq(M.match('ראות קודש')[0], None, 'not a person')
    g = AR.group_names({'גדליה אוברלנדער': 3, 'גדלי אבערלאנדער': 2, 'גדליה אובערלנדר': 2, 'מיכל וישצקי': 4,
                        'מיכל ווישצקי': 1, 'קנטור': 2, 'יוסף חיים קנטור': 2, 'גורביץ': 6, 'מנחם מנדל גרונר': 2,
                        'מנחם מענדל גרונר': 3, 'לייבל גרונר': 3, 'גרונר': 1}, M)
    eq({g['גדלי אבערלאנדער'], g['גדליה אובערלנדר']}, {'גדליה אוברלנדער'}, 'one person, three spellings')
    eq(g['מיכל ווישצקי'], 'מיכל וישצקי', 'the spelling most rows give')
    eq(g['קנטור'], 'יוסף חיים קנטור', 'a bare surname joins the one full name')
    eq(g['גורביץ'], 'גורביץ', 'a bare surname two archive speakers have stays')
    eq(g['מנחם מנדל גרונר'], 'מנחם מענדל גרונר', 'מנדל / מענדל')
    eq((g['לייבל גרונר'], g['גרונר']), ('לייבל גרונר', 'גרונר'), 'two Groners: the bare surname joins neither')


def test_archive_ids_helpers():
    import archive_ids as A
    eq(A.deepest_work(['work:tanya', 'work:tanya/likkutei_amarim', 'sec:x']), 'work:tanya/likkutei_amarim', 'deepest work')
    eq(A.deepest_work(['work:a', 'work:b']), '', 'two works: none')
    amap = {'categories': {'ת': {'shape': 'section'}}, 'series_shapes': {'5:82': {'shape': 'course'}, '7': {'shape': 'recurring'}}}
    eq(A.shape_of(amap, 'ת', 5, '82'), {'shape': 'course', 'shape_method': 'subcategory_map'}, 'shape: subcategory and speaker')
    eq(A.shape_of(amap, 'ת', 5, '58'), {'shape': 'section', 'shape_method': 'category_map'}, 'shape: the category')
    eq(A.shape_of(amap, 'ת', 7, '58'), {'shape': 'recurring', 'shape_method': 'subcategory_map'}, 'shape: subcategory')
    stats = {}
    import collections
    stats = collections.Counter()
    mem = [{'spoken_lang': 'yi', 'spoken_lang_method': 'x'} for _ in range(5)] + [{'spoken_lang': None, 'spoken_lang_method': ''}]
    eq(A.series_lang(mem, stats), {'lang': 'yi', 'lang_method': 'rows_majority'}, 'series language')
    eq((mem[-1]['spoken_lang'], mem[-1]['spoken_lang_method']), ('yi', 'series_majority'), 'a row takes its series language')
    base = {'pass_key': '', 'unified_speaker_id': 59, 'genre': [], 'piece': [], 'section': [], 'event_key': '',
            'work': [], 'year': []}
    eq(A.course_key_of(dict(base, piece=['piece:x:0:a']), {}), ('p:piece:x:0:a', 'piece'), 'course: piece')
    eq(A.course_key_of(dict(base, section=['sec:derech_mitzvosecha:x']), {}), ('c:sec:derech_mitzvosecha:x', 'section'),
       'course: Derech Mitzvosecha section')
    eq(A.course_key_of(dict(base, work=['work:hadranim'], year=['year:5735']), {}), ('w:work:hadranim:year:5735', 'work_year'),
       'course: work and year')
    eq(A.course_key_of(dict(base, pass_key='w:58:5772', piece=['piece:x:0:a']), {}), ('', ''), 'a pass is its own course')
    m = A.speaker_matcher([{'speaker_id': 1, 'name_he': "ר' חיים שלום דייטש"}, {'speaker_id': 2, 'name_he': "ר' נתן גורארי'"},
                           {'speaker_id': 3, 'name_he': "ר' מרדכי גורארי'"}])
    eq(m('דייטש'), (1, 'title_speaker_surname'), 'speaker by a unique surname')
    eq(m('גורארי'), (None, ''), 'a surname two speakers share: none')
    eq(m('נתן גורארי'), (2, 'title_speaker_name'), 'speaker by name')
    eq(m('נתן גוררי'), (2, 'title_name_normalised'), 'speaker by name in another spelling')


def test_placer_match():
    import archive_place as P
    pl = P.Placer.__new__(P.Placer)
    pl.nth, pl.split, pl.want = {}, set(), None
    c = [('piece:lt:0:אני_לדודי', ['אני', 'לדודי'], 's'), ('piece:lt:0:אני_לדודי_א', ['אני', 'לדודי'], 's'),
         ('piece:lt:0:אני_לדודי_ב', ['אני', 'לדודי'], 's')]
    eq(pl._match(['אני', 'לדודי'], c)[0], 'piece:lt:0:אני_לדודי', 'a tie goes to the piece with no part suffix')
    eq(pl._match(['אני', 'לדודי'], c[1:]), P.AMBIGUOUS, 'parts only: ambiguous, neither placed nor minted')
    eq(pl._match(['שבת', 'שבתון'], c), None, 'no match')


def test_placer_numbered():
    """2026-12-22: two maamarim of one section with one opening: the title's number decides."""
    import archive_place as P
    for t, n in (('פרשת מסעי ד"ה אלה מסעי (ג) הרב לימא', 3), ('דה אלה מסעי בני ישראל מאמר ב חלק א', 2),
                 ("צו את בני ישראל (הב')", 2), ('אני לדודי השני', 2), ('דה אלה מסעי חלק ב', None), ('שיעור ג', None)):
        eq(P.title_ordinal(t), n, f'the maamar number in {t}')
    pl = P.Placer.__new__(P.Placer)
    m, y = ['אלה', 'מסעי'], ['ששת', 'ימים']
    c = [('piece:lt:0:אלה_מסעי_א', m, 's'), ('piece:lt:0:אלה_מסעי_ב', m, 's'), ('piece:lt:0:אלה_מסעי_ג', m, 's')]
    pl.nth, pl.split, pl.want = {x[0]: i + 1 for i, x in enumerate(c)}, {c[1][0]}, 2
    eq(pl._match(m, c)[0], c[1][0], 'the title says (ב)')
    pl.want = None
    eq(pl._match(m, c), P.AMBIGUOUS, 'no number, two not split off by hand: ambiguous')
    eq(pl._match(m, c[:2])[0], c[0][0], 'no number: the piece the other was split off from')
    d = [('piece:lt:0:ששת_ימים_א', y, 's'), ('piece:lt:0:ששת_ימים_תאכל', y + ['תאכל'], 's'),
         ('piece:lt:0:ששת_ימים_השלישי', y + ['השלישי'], 's')]
    pl.nth, pl.split = {d[0][0]: 1, d[2][0]: 3}, set()
    eq(pl._match(y, d), P.AMBIGUOUS, 'ששת ימים names none of them')
    rows = {r['key']: r for r in shards.read_shards(os.path.join(PROJ, 'data', 'archive_ids'))}
    for k in (10990, 10997, 10998, 11007, 11012):          # 11008 reads another maamar (test_refiled)
        eq(rows[k]['piece'], ['piece:likkutei_torah:0:אלה_מסעי_ב'], f'item {k}: מאמר ב')
    eq(rows[9904]['piece'], ['piece:likkutei_torah:0:ויקרא_משה'], 'item 9904: the Ki Savo maamar (item_map)')


def test_committed_placement():
    rows = list(shards.read_shards(os.path.join(PROJ, 'data', 'archive_ids')))
    sv = [r for r in rows if 'work:hemshech_samach_vav' in r['work']]
    eq(sum(1 for r in sv if r['hemshech_maamar']) >= 88, True, 'Samach-Vav rows on a hemshech maamar')
    eq(all(r['piece_method'] for r in rows if r['piece']), True, 'every piece says how it was found')
    ls = [r for r in rows if 'work:likkutei_sichos' in r['work']]
    eq(sum(1 for r in ls if r['piece']) >= 170, True, 'Likkutei Sichos rows with a sicha')
    pieces = list(shards.read_shards(os.path.join(PROJ, 'data', 'pieces')))
    used = {s for r in rows for s in r['piece']}
    eq([p['sid'] for p in pieces if p['sid'] not in used], [], 'every minted piece is some row\'s')
    eq({p['method'] for p in pieces} <= {'dibur_title_new', 'ls_title', 'transcript'}, True, 'minted piece methods')
    hm = {r['key']: r for r in rows}
    eq(hm[13806]['cal'], ['cal:07-15'], 'c-ani is a Pesach talk (item_map drop)')
    eq(hm[9855]['work'], ['work:likkutei_torah'], 'c-7lr is Likkutei Torah')


def test_refiled():
    """data/overrides/pieces.json: the maamar the transcript reads, over the one the site names, and what the site said."""
    eq(A.retitle('א ב ג', [['ב', 'ד']]), 'א ד ג', 'the words of the title that name the wrong maamar change')
    eq(A.retitle('א ב ג', None), '', 'no new title')
    for bad in ('א ג', 'ב ב'):
        try:
            A.retitle(bad, [['ב', 'ד']])
            eq(True, False, f'{bad}: the words must be in the title once')
        except ValueError:
            pass
    ov = A.read_piece_overrides()
    with open(os.path.join(PROJ, 'data', 'refiled.json'), encoding='utf-8') as f:
        done = {int(k): v for k, v in json.load(f)['items'].items()}
    eq(set(done), set(ov), 'refiled.json has every item of the overrides')
    rows = {r['key']: r for r in shards.read_shards(os.path.join(PROJ, 'data', 'archive_ids'))}
    items = {r['key']: r for r in shards.read_shards(os.path.join(PROJ, 'data', 'items'))}
    for k, d in done.items():
        if 'piece' in ov[k]:
            eq((rows[k]['piece'], rows[k]['piece_method']), ([ov[k]['piece']], 'transcript'), f'item {k}: its maamar')
            eq(d['piece_catalog'] != d['piece'], True, f'item {k}: the maamar the site named is kept')
        if 'section' in ov[k]:
            eq((rows[k]['section'], rows[k]['subject_methods'][ov[k]['section']]), ([ov[k]['section']], 'transcript'),
               f'item {k}: its section, and no other')
            eq(d['section_catalog'] != d['section'], True, f'item {k}: the section the site gave is kept')
        eq(d['source_title'], items[k]['title_he'], f'item {k}: the site\'s title is kept')
    eq((done[11112]['section_catalog'], done[5482]['section_catalog'], done[15044]['section_catalog']),
       ('sec:likkutei_torah:reeh', 'sec:derech_mitzvosecha:שורש_מצות_התפלה', ''), 'what the site gave, or nothing')
    eq({k for k, d in done.items() if d.get('piece_catalog') == ''}, {14810, 14812, 14814, 14815}, 'the site named no maamar')
    eq(rows[11113]['piece'], ['piece:likkutei_torah:0:ראה_אנכי_נותן'], 'part 5 of the series stays with ראה אנכי')
    eq(rows[13735]['piece'], ['piece:torah_or:0:ויושט_המלך'], 'part 2 of the series stays with ויושט המלך')
    new = [p for p in shards.read_shards(os.path.join(PROJ, 'data', 'pieces')) if p['method'] == 'transcript']
    eq([(p['sid'], p['chabadorg_aid'], p['items']) for p in new], [
        ('piece:torah_or:0:ביאור_הבאים_ישרש', 7440933, 1), ('piece:torah_or:0:להבין_שרשי_הדברים_קחו', 7440999, 5),
        ('piece:torah_or:0:להבין_בתוספת_ביאור', 7441006, 3), ('piece:torah_or:0:זכור_את_יום_א', 7440955, 2),
        ('piece:likkutei_torah:0:לבאר_ענין_המסעות', 7441146, 1)], 'maamarim no class was filed under')
    # 2026-12-28: a letter of Igeres Hakodesh under Likkutei Amarim: the section of the other sefer goes, and the sefer
    eq((rows[14140]['section'], rows[14140]['work'], done[14140]['section_catalog']),
       (['sec:tanya/likkutei_amarim:51'], ['work:tanya/likkutei_amarim', 'work:tanya'], 'sec:tanya/igeres_hateshuva:8'),
       'item 14140: another sefer')
    sm = {'sec:x:1': 'm', 'work:x': 'm', 'work:z': 'm'}
    row = A.refile(1, 'א', {'section': 'sec:y:2', 'replaces': 'sec:x:1', 'method': 'transcript'}, sm, {'sec:y:2'})
    eq((sm, row['section_catalog']), ({'work:z': 'm', 'sec:y:2': 'transcript'}, 'sec:x:1'), 'replaces')
    try:
        A.refile(1, 'א', {'section': 'sec:y:2', 'replaces': 'sec:x:3', 'method': 'transcript'}, {}, {'sec:y:2'})
        eq(True, False, 'the section replaced must be the item\'s')
    except ValueError:
        pass


def test_words_variant():
    eq(AR.word_variant('תהי', 'תהיה'), True, 'a final ה added')
    eq(AR.word_variant('תורה', 'תורת'), True, 'final ה/ת')
    eq(AR.word_variant('תפד', 'תפדה'), True, 'a cut-off word')
    eq(AR.word_variant('מלחמה', 'למלחמה'), False, 'a prefix letter is no variant')
    eq(AR.word_variant('על', 'אל'), False, 'two different short words')
    eq(AR.words_variant(['למען', 'תהי', 'תורה', 'ה', 'בפיך'], ['למען', 'תהיה', 'תורת', 'ה']), 4, 'למען תהיה תורת')
    eq(AR.words_variant(['ציון', 'במשפט', 'תפד'], ['ציון', 'במשפט', 'תפדה']), 3, 'ציון במשפט תפד(ה)')
    eq(AR.words_variant(['ברוך', 'שעשהניסים', 'לחנוכה'], ['ברוך', 'שעשה', 'ניסים', 'לחנוכה']), 3,
       'two words typed as one (joined skeleton)')
    eq(AR.words_variant(['מי', 'מנה'], ['כימי', 'צאתך']), 0, 'different openings')


def test_placer_other_section():
    import archive_place as P
    pl = P.Placer.__new__(P.Placer)
    pl.U = AR.unified()
    pl.label = {'sec:likkutei_torah:nitzavim': 'נצבים', 'sec:likkutei_torah:emor': 'אמור',
                'sec:likkutei_torah:tazria': 'תזריע', 'sec:likkutei_torah:kedoshim': 'קדושים'}
    pl.sec_ord = {'sec:likkutei_torah:tazria': 20, 'sec:likkutei_torah:acharei': 22, 'sec:likkutei_torah:kedoshim': 23,
                  'sec:likkutei_torah:emor': 24, 'sec:likkutei_torah:nitzavim': 40, 'sec:likkutei_torah:rosh_hashana': 50}
    pl.parshiyos = {'tazria', 'acharei', 'kedoshim', 'emor', 'nitzavim'}
    pl.by_owner = {('likkutei_torah', 0): [
        ('piece:likkutei_torah:0:אתם_נצבים', ['אתם', 'נצבים'], 'sec:likkutei_torah:nitzavim'),
        ('piece:likkutei_torah:0:ונקדשתי', ['ונקדשתי', 'בתוך', 'בני'], 'sec:likkutei_torah:emor'),
        ('piece:likkutei_torah:0:שוש_אשיש', ['שוש', 'אשיש'], 'sec:likkutei_torah:nitzavim')]}
    hit = pl._other_section('likkutei_torah', 'sec:likkutei_torah:rosh_hashana', ['אתם', 'נצבים', 'היום'], 'אתם נצבים')
    eq(hit and hit[0], 'piece:likkutei_torah:0:אתם_נצבים', 'a holiday drush: the piece of another section')
    hit = pl._other_section('likkutei_torah', 'sec:likkutei_torah:kedoshim', ['ונקדשתי', 'בתוך', 'בני'], 'ונקדשתי')
    eq(hit and hit[2], 'sec:likkutei_torah:emor', 'a neighbouring parsha')
    eq(pl._other_section('likkutei_torah', 'sec:likkutei_torah:tazria', ['שוש', 'אשיש'], 'שוש אשיש'), None,
       'a far parsha the title does not name: left (minted)')


def test_committed_merges():
    rows = list(shards.read_shards(os.path.join(PROJ, 'data', 'archive_ids')))
    pieces = {p['sid'] for p in shards.read_shards(os.path.join(PROJ, 'data', 'pieces'))}
    for gone in ('piece:likkutei_torah:0:קול_דודי_2', 'piece:likkutei_torah:0:ונקדשתי_בתוך_בני_2',
                 'piece:likkutei_torah:0:שוש_אשיש_3', 'piece:likkutei_torah:0:ציון_במשפט_תפד',
                 'piece:torah_or:0:למען_תהי_תורת', 'piece:likkutei_torah:0:אתם_נצבים_היום'):
        eq(gone in pieces, False, f'duplicate minted piece merged: {gone}')
    # minted Or HaTorah pieces are named by their most common wording (canonical_sids)
    eq('piece:or_hatorah:0:ובהגיע_תור_אסתר' in pieces, True, 'Or HaTorah piece by its usual wording')
    eq(any('וובהגיע' in p or 'שעשהניסים' in p for p in pieces), False, 'no piece named after a typo')
    by = {r['key']: r for r in rows}
    ors = [r for r in rows if r['series_key'] == 'sub:1000022:58']
    eq(sum(1 for r in ors if r['piece']) >= 140, True, 'Or HaTorah run c-aeesv992: rows with a piece')
    eq(sum(1 for r in ors if r['course']) >= 145, True, 'Or HaTorah run c-aeesv992: rows with a course')
    del by


def test_committed_series_order():
    rows = list(shards.read_shards(os.path.join(PROJ, 'data', 'archive_ids')))
    b36 = lambda s: int(s[2:], 36)  # noqa: E731
    by = {r['key']: r for r in rows}
    for c in ('c-54d', 'c-54k', 'c-54w'):
        eq('sec:hemshech_samach_vav:vayishlach' in by[b36(c)]['section'], True, f'{c} is Samach-Vav וישלח יעקב')
    gop = sorted((r['series_pos'], r['key']) for r in rows if r['series_key'] == 'sub:1000285:40')
    pos = {k: p for p, k in gop}
    eq(all(52 <= pos[b36(c)] <= 54 for c in ('c-54d', 'c-54k', 'c-54w')), True, 'וישלח יעקב in hemshech order')
    yk = sorted((r['series_pos'], r['taught_year'], r['part_no']) for r in rows if r['series_key'] == 'sub:1000285:8')
    eq([(y, p) for _, y, p in yk], [(5773, n) for n in range(1, 7)] + [(5778, 1), (5778, 2)],
       'ושבתה: the 5773 run, then the 5778 run, each by part')


def test_committed_speaker_name():
    rows = list(shards.read_shards(os.path.join(PROJ, 'data', 'archive_ids')))
    named = [r for r in rows if r['speaker_name']]
    # 2026-12-21: most names became unified speakers (source teachers, unified/scripts/source_speakers.py); 43 rows left
    eq(len(named) >= 30, True, 'rows with an unmatched title speaker')
    eq(all(r['speaker_title_method'] == 'title_speaker' and r['unified_speaker_id'] is None for r in named), True,
       'speaker_name only where no archive speaker was matched')
    eq(all(r['speaker_name_method'] == ('title_speaker' if r['speaker_name'] == r['speaker_title'] else
                                        'title_name_grouped') for r in named), True,
       "speaker_name is the title's name, or its group's (title_name_grouped)")
    by = {}
    for r in rows:
        if r['speaker_title']:
            by.setdefault(r['speaker_title'], set()).add((r['unified_speaker_id'], r['speaker_name']))
    eq(by.get('זליגסון'), {(98, '')}, 'זליגסון is speaker 98')
    eq(by.get('זלמן פרקש'), {(85, '')}, 'זלמן פרקש is speaker 85 (owner)')
    eq(by.get('יצחק גולדבערג'), {(120, '')}, 'יצחק גולדבערג is speaker 120')
    eq(by.get('גורביץ'), {(None, 'גורביץ')}, 'גורביץ fits two speakers: a name only')
    # one person, two spellings: one speaker (a name only, as מיכל וישצקי, before he was a unified speaker)
    eq(by.get('מיכל ווישצקי'), {(10027, '')}, 'one person, two spellings: one speaker (10027 since 2026-12-21)')
    eq(by.get('מיכל וישצקי'), {(10027, '')}, 'the other spelling, the same speaker')
    eq(by.get('גורארי'), {(None, 'גורארי')}, 'a bare surname six speakers share: a name only')
    ev = {r['event_key'] for r in rows if r['speaker_name'] == 'גורארי' and r['event_key']}
    eq(all(k.startswith('t:גורארי:') for k in ev), True, 'events keyed on the name as shown')
    meth = {r['speaker_method'] for r in rows if r['speaker_title_method'] not in ('', 'title_speaker')}
    eq(meth <= {'title_speaker_name', 'title_speaker_surname', 'title_name_normalised', 'title_surname_unique',
                'title_first_name_alias', 'title_name_hand'}, True, 'a title speaker records its method')



def test_title_over_list():
    """The owner, 2026-12-18: a title crediting one other speaker wins over the teacher list (14 rows)."""
    rows = {r['key']: r for r in shards.read_shards(os.path.join(PROJ, 'data', 'archive_ids'))}
    for k, sid in ((10792, 82), (10803, 82), (10963, 33), (10967, 33), (10436, 44), (12532, 82)):
        eq(rows[k]['unified_speaker_id'], sid, f'item {k}: the speaker its title credits')
    eq(rows[9037]['unified_speaker_id'], 58, 'two rabbis in a description move nothing')

def test_gap_rules_2026_12_21():
    """Memories are stories (not Rosh Hashana's Zichronos); 'שיעור ב<topic>'; an English name in the title."""
    eq(AR.memory_words('זכרונות מהרבי בחנוכה, הרב נתן גורארי שנת תשפא'), ['genre:story'], 'memories')
    eq(AR.memory_words('R Nossen Gourarie Memories From The Rebbe On Chanuka'), ['genre:story'], 'memories (en)')
    eq(AR.memory_words('שיעור לראש השנה בנושא זכרונות שופרות מלכיות'), [], 'the blessings are no memories')
    eq(AR.class_on_topics('שיעור ביג עיקרים בנושא שכר ועונש הרב נתו גורארי שנת תשעט'), ['topic:yud_gimmel_ikkarim'],
       'the 13 principles')
    eq(AR.class_on_topics('שיעור באחדות השם הרב זלמן גופין חלק א'), ['topic:achdus_hashem'], 'the longest label')
    eq(AR.class_on_topics('התוועדות בשבת'), [], 'only after שיעור')
    rows = {r['key']: r for r in shards.read_shards(os.path.join(PROJ, 'data', 'archive_ids'))}
    for k in (14519, 14567, 14574, 14576, 14594):     # c-b7b, c-b8n, c-b8u, c-b8w, c-b9e
        eq((rows[k]['unified_speaker_id'], rows[k]['speaker_method']), (66, 'text_name_en'), f'item {k}: Rabbi Yosef klyan')
    for k in (12377, 12406, 12573, 12721):            # c-9jt, c-9km, c-9p9, c-9td
        eq('topic:yud_gimmel_ikkarim' in rows[k]['topics'], True, f'item {k}: the 13 principles')
    eq(rows[4696]['genre'], [], 'item 4696: Malchiyos Zichronos Shofros is no story')


if __name__ == '__main__':
    for name, fn in sorted(globals().items()):
        if name.startswith('test_') and callable(fn):
            fn()
    for f in FAILS:
        print('FAIL', f)
    print(f'{"FAILED" if FAILS else "ok"}: {len(FAILS)} failures')
    sys.exit(1 if FAILS else 0)
