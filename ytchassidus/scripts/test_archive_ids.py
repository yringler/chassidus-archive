"""Tests of the channel's archive ingest rules (ingest_rules.py, archive_ids.py) and of the committed archive data.

    python3 -I ytchassidus/scripts/test_archive_ids.py
"""
import collections
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
MONO = os.path.dirname(PROJ)
sys.path.insert(0, HERE)
import shards  # noqa: E402
import ingest_rules as IR  # noqa: E402
import archive_ids as AI  # noqa: E402

FAILS = []
DATA = os.path.join(PROJ, 'data')


def eq(got, want, what):
    if got != want:
        FAILS.append(f'{what}: got {got!r}, want {want!r}')


def test_segments():
    eq(IR.segments('פרשת השבוע - הרב יואל כהן'), ['פרשת השבוע', 'הרב יואל כהן'], 'segments dash')
    eq(IR.segments('לקוטי אמרים תניא ,הרב זושא הורביץ'), ['לקוטי אמרים תניא', 'הרב זושא הורביץ'], 'segments comma')
    eq(IR.segments('Basi Legani 5724, Rabbi Yossi Paltiel'), ['Basi Legani 5724', 'Rabbi Yossi Paltiel'], 'segments en')


def test_playlist_sids():
    U = IR.CR.unified()
    subject_rows = shards.read_shards(os.path.join(MONO, 'unified', 'data', 'subjects'))
    known = {r['sid'] for r in subject_rows}
    sections = IR.CR.section_index(subject_rows)
    ps = lambda t: IR.playlist_sids(t, known, sections)  # noqa: E731
    eq(ps('התוועדות יט כסלו'), ['cal:03-19', 'genre:farbrengen'], 'a farbrengen day')
    eq(ps('לקוטי אמרים תניא, הרב חיים שלום דייטש'), ['work:tanya/likkutei_amarim'], 'a work and a teacher')
    eq(ps('הלכות פסח'), ['cal:07-15', 'topic:halacha'], 'halacha of a holiday')
    eq(ps('קטעים מיוחדים'), [], 'clips: nothing')
    eq('year:5666' in ps('המשך החודש תרס"ו , הרב שלמה קפלן'), True, 'a text year (before 5752) is a subject')
    eq(any(s.startswith('year:') for s in ps('התוועדות לתלמידי התמימים שנת תשפ"ו')), False, 'a class year is no subject')
    assert U


def test_class_year_and_words():
    eq(IR.playlist_class_year('התוועדות לתלמידי התמימים שנת תשפ"ו'), 5786, 'class year quoted')
    eq(IR.playlist_class_year('ירחי כלה שנת תשפ"ד'), 5784, 'class year')
    eq(IR.playlist_class_year('Mamerim on the Parsha 5733 - 5734, Rabbi Yossi Paltiel'), None, 'early years are the text\'s')
    eq(IR.playlist_class_year('Maamar Reishis Goyim Amaleik - Purim 5715 , Rabbi Jacobson, 5784'), 5784, 'digits')
    eq(IR.genre_words('Farbrengen 19 Kislev, Part One'), ['genre:farbrengen'], 'farbrengen en')
    eq(IR.genre_words('ל"ט מלאכות - הלכות שבת'), ['topic:halacha'], 'halacha')
    eq(IR.genre_words('סיפורי חסידים עם הרב אשר פרקש'), ['genre:story'], 'stories')
    eq(IR.playlist_lang('קונטרס ענינה של תורת החסידות , הרב שלמה קפלן English'), 'en', 'playlist English')
    eq(IR.playlist_lang('התוועדות ה טבת'), None, 'no language')


def test_language():
    eq(IR.language_word('Thought for the Week Yiddishkeit Reward Based or Lishmah?'), None, 'Yiddishkeit is no language')
    eq(IR.language_word('התוועדות ה טבת בית רבקה אידיש תשעד'), 'yi', 'אידיש')
    eq(IR.youtube_lang('de', 'התוועדות'), ('yi', 'youtube_de_nl'), 'de is Yiddish')
    eq(IR.youtube_lang('en', 'Parsha Insights'), ('en', 'youtube_en_latin_title'), 'en on a Latin title')
    eq(IR.youtube_lang('en', 'התוועדות יט כסלו'), (None, None), 'en on a Hebrew title: unknown')
    eq(IR.youtube_lang('iw', 'שיעור'), (None, None), 'iw splits between he and yi')


def test_hayom_yom_days():
    eq(IR.hayom_yom_days('היום יום כ"ב חשון, הרב לייבל אלטיין שנת תשפ"ב'), [('cheshvan', 22)], 'a day before the teacher')
    eq(IR.hayom_yom_days('היום יום - ג אדר - הרב יוסף כצמאן'), [('adar', 3)], 'a day between dashes')
    eq(IR.hayom_yom_days('היום יום ראש חודש כסלו, הרב'), [], 'no numeral: none')


def test_shape():
    eq(IR.shape_rule(['cal:03-19', 'genre:farbrengen'], False), 'occasion', 'farbrengen day')
    eq(IR.shape_rule(['work:tanya/likkutei_amarim'], True), 'course', 'a teacher on a work')
    eq(IR.shape_rule(['topic:halacha'], True), 'topic', 'a topic')
    eq(IR.shape_rule([], True), 'collection', 'nothing')


def test_same_as():
    copy = {'state': 'skipped_copy', 'verdict': 'same', 'same_as': ['hm', 48395, 0.949],
            'cands': [['chasidut', 7158, 'c', -1, 0.888, 0.911, [], []], ['hm', 48395, 'c', -14, 0.914, 0.949, [], []]]}
    eq(AI.same_as_of(copy), ('chasidut', 7158, 'audio_chasidut', 'A', 0.911), 'a skipped copy is the chasidut item')
    same = {'state': 'uploaded', 'verdict': 'same', 'same_as': ['otzer', 1011445, 0.982], 'cands': []}
    eq(AI.same_as_of(same), ('otzer', 1011445, 'audio_otzer', 'A', 0.982), 'same: tier A')
    unclear = {'state': 'uploaded', 'verdict': 'unclear', 'same_as': ['hm', 12103, 0.5], 'cands': []}
    eq(AI.same_as_of(unclear)[2:4], ('audio_hm_unclear', 'B'), 'unclear: tier B')
    diff = {'state': 'uploaded', 'verdict': 'different', 'same_as': ['hm', 1, 0.2], 'cands': []}
    eq(AI.same_as_of(diff), (None,) * 5, 'different: nothing')


def test_committed():
    """The committed tables agree with the audio pass and the shard rules."""
    rows = shards.read_shards(os.path.join(DATA, 'archive_ids'))
    ap = {r['n']: r for r in shards.read_shards(os.path.join(DATA, 'audio_pass'))}
    items = shards.read_shards(os.path.join(DATA, 'items'))
    eq(len(rows), len(items), 'one row per video')
    for r in rows:
        a = ap[r['key']]
        if a['state'] == 'skipped_copy':
            eq((r['same_as_src'], r['same_as_tier'], r['audio_status']), ('chasidut', 'A', 'copy'), f'{r["key"]} skipped copy')
        elif a['state'] == 'uploaded':
            eq(r['audio_url'], 'https://chassidus.torahlearningtools.com/' + a['r2_key'], f'{r["key"]} url')
        else:
            eq('no_audio' in r['quality'], True, f'{r["key"]} held back: no_audio')
        if r['same_as_tier'] == 'A' and r['same_as_src'] in ('hm', 'otzer'):
            eq(r['same_as_rid'], r['same_as_id'], f'{r["key"]} rid')
    series = shards.read_shards(os.path.join(DATA, 'series'))
    eq(max(s['members'] for s in series) <= AI.SERIES_MAX, True, 'no series past 400')
    pos = collections.defaultdict(list)
    for r in rows:
        if r['series_key']:
            pos[r['series_key']].append(r['series_pos'])
    eq(all(sorted(v) == list(range(1, len(v) + 1)) for v in pos.values()), True, 'series_pos 1..n in each series')
    eq(len({s['series_key'] for s in series}), len(pos), 'a series row per series')
    for d in ('archive_ids', 'series', 'archive_review'):
        eq(shards.verify(os.path.join(DATA, d)), [], f'{d} shards verify')


if __name__ == '__main__':
    for name, f in sorted(globals().items()):
        if name.startswith('test_') and callable(f):
            f()
    if FAILS:
        print('\n'.join(FAILS))
        sys.exit(1)
    print('ok')
