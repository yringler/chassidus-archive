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
    bad = [(r['key'], s) for r in rows for f in ('rebbe', 'work', 'section', 'parsha', 'cal', 'year', 'genre', 'topics',
                                                  'persons', 'piece') for s in r[f] if s not in known]
    eq(bad[:3], [], 'every sid is a unified subject')
    for r in rows:
        for s in r['subject_methods']:
            if not any(s in r[f] for f in ('rebbe', 'work', 'section', 'parsha', 'cal', 'year', 'genre', 'topics',
                                            'persons', 'piece')):
                FAILS.append(f'{r["key"]}: subject_methods names {s}, not in a facet')
                break
        if r['audio_url'] and not (r['audio_status'] == 'ok' and r['audio_url_method'] == 'r2_upload'):
            FAILS.append(f'{r["key"]}: an audio URL that is not an ok R2 upload')
        if r['same_as_tier'] and r['same_as_rid'] is None:
            FAILS.append(f'{r["key"]}: same_as_tier without same_as_rid')
        if r['part_no'] is not None and r['part_no_method'] != 'title_chelek':
            FAILS.append(f'{r["key"]}: part_no without its method')
        if r['date_method'] and not (r['recorded_date'] or r['taught_year']):
            FAILS.append(f'{r["key"]}: date_method without a date')
    # the R2 URL comes only from data/r2 (its public_url), never from a key rule
    r2 = {e['key']: e for e in shards.read_shards(os.path.join(PROJ, 'data', 'r2'))}
    for r in rows:
        if r['audio_url'] and r2.get(r['key'], {}).get('public_url') != r['audio_url']:
            FAILS.append(f'{r["key"]}: audio_url is not data/r2 public_url')
            break
    series = shards.read_shards(os.path.join(PROJ, 'data', 'series'))
    eq(max(s['members'] for s in series) <= 400, True, 'no series over 400 rows')
    with open(os.path.join(PROJ, 'data', 'archive_map.json'), encoding='utf-8') as f:
        amap = json.load(f)
    unknown = [s for c in amap['categories'].values() for s in c['sids'] if s not in known]
    unknown += [s for c in amap['subcategories'].values() for s in c['sids'] if s not in known]
    eq(unknown, [], 'archive_map sids are unified subjects')


if __name__ == '__main__':
    for name, fn in sorted(globals().items()):
        if name.startswith('test_') and callable(fn):
            fn()
    for f in FAILS:
        print('FAIL', f)
    print(f'{"FAILED" if FAILS else "ok"}: {len(FAILS)} failures')
    sys.exit(1 if FAILS else 0)
