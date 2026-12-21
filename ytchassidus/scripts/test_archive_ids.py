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


def test_gap_rules():
    """The rules of 2026-12-21 (docs/archive-ingest.md "Data gaps the mini-sites found"): right and wrong examples."""
    pw = IR.part_word
    eq(pw('Farbrengen Yud Shevat Part 1, Rabbi Yossi Paltiel - 5785'), 1, 'part n')
    eq(pw('10 Shvat  Farbrengen part Four, stories'), 4, 'part in words')
    eq(pw('Farbrengen 10 Shvat #3 The Rebbe singing'), 3, '#n')
    eq(pw('Farbrengen 10 Shvat #4 The Rebbe singing The Niggun צמאה part 2'), 4, 'the first number: the series own')
    eq(pw('Mamer For Yud Shevat D"H Basi Legani 5725, Class One Rabbi Yossi Paltiel'), 1, 'class one')
    eq(pw('קונטרס ענינה של תורת החסידות, הרב מאיר שלמה קפלן - שיעור ו\' שנת תשפ"ה'), 6, 'שיעור ו')
    eq(pw('שיעור ל"ג בעומר'), None, 'Lag BaOmer is no class 33')
    eq(pw('Basi Legani 5724, Rabbi Shmuel Lew'), None, 'no part word')
    ry = IR.reupload_year
    eq(ry('The Baal Shem Tov. His life and legacy. Lecture 3, Rabbi Yossi Paltiel 5772/2011', '2022-05-01'), 5772,
       'year with its Gregorian year')
    eq(ry('History, Stories, Of Rabbi Shimon Bar Yochaii, By Rabbi Yossi Paltiel, 5766', '2022-05-01'), 5766, 'old year')
    eq(ry('Rabbi Yossi Paltiel 5772/2019', '2022-05-01'), None, 'Hebrew and Gregorian years disagree')
    eq(ry('Rabbi Yossi Paltiel 5790', '2022-05-01'), None, 'a year after the upload')
    eq(ry('Basi Legani 5721 Rabbi Yossi Paltiel 5766', '2022-05-01'), 5766, 'a maamar year (up to 5752) is no class year')
    eq(ry('5766 and 5770', '2022-05-01'), None, 'two years: unclear')
    dw = IR.title_day_windows
    eq(dw('Farbrengen Chof Av Rabbi Yossi Paltiel, 5780'), ['cal:11-20'], 'Chof Av')
    eq(dw('Chamisha Asar BiShvat, Class Three, Rabbi Yossi Paltiel - 5781'), ['cal:05-15'], 'Chamisha Asar BiShvat')
    eq(dw('התוועדות מוצאי צום גדליה לתלמידי התמימים, הרב יוסף קליין שנת תשפ"ג'), ['cal:01-03'], 'Tzom Gedalia')
    eq(dw('תורה אור פרשת שמיני ד"ה'), [], 'a parsha is no day (Shmini is no Shmini Atzeres)')
    eq(dw('מאמר ד"ה יו"ט של ר"ה תרס"ו'), [], 'a dibur is no day')
    eq(IR.bare_parsha('Parshas Nitzovim; ViHisbarech Bilvavo'), ['nitzavim'], 'a spelling by its skeleton')
    eq(IR.bare_parsha('Torah insights Parshas Bichukosai the Sequences of 7'), ['bechukosai'], 'Bichukosai')
    eq(IR.bare_parsha('Noach, Dor Hafluga The story'), ['noach'], 'a parsha starting the title')
    eq(IR.bare_parsha('Levi His name, his place in the family'), [], 'no parsha named')
    eq(IR.bare_parsha('Torah insights Vayeitzei Reuvain His name', explicit=True), [], 'explicit: only after Parshas')
    eq(IR.bare_parsha('A Vort From the Rebbe Parshas Hazinu, Rabbi', explicit=True), ['haazinu'], 'explicit: Parshas')
    ls = IR.ls_volume_sicha
    eq(ls('לקוטי שיחות פרשת שמות חלק ו שיחה ב חלק ב הרב שלמה קפלן', []), (6, 2), 'volume and sicha')
    eq(ls('לקוטי שיחות פרשת בראשית חלק י חלק ב שנת תשע"ט', []), (10, None), 'the second חלק is the class part')
    eq(ls("Likkutei Sichos Chelek 11, Va'eira 2   Rabbi Fishel Oster, 5781", ['Vaera']), (11, 2), 'parsha n')
    eq(ls('Likkutei Sichos Parshas Vayigash check 10 Sicha 1, Rabbi', ['Vayigash']), (10, 1), 'the typo check')
    eq(IR.en_dibur('Mamer Basi Ligani 5723, Part 2 - Rabbi Berel Korf'), 'באתי לגני', 'English dibur')
    eq(IR.en_dibur('Farbrengen 10 Shvat Part 1'), '', 'no dibur')
    eq([w for w, _t in IR.work_alias('ספר של בינונים פרק ז הרב נתן גורארי')], ['work:tanya/likkutei_amarim'],
       'Sefer shel Beinonim')
    eq(IR.genre_words('זכרונות מהרבי בחנוכה'), ['genre:story'], 'memories are stories')
    eq(IR.genre_words('שיעור על ראש השנה ביאור על מלכיות זכרונות שופרות'), [], 'Zichronos of Rosh Hashana: no story')
    eq(IR.genre_words('שיעור כללי במאמר ד"ה חלצו תרנ"ט'), ['genre:maamar'], 'במאמר')
    eq(IR.CR.class_on_topics('שיעור בי"ג עיקרים בנושא שכר ועונש'), ['topic:yud_gimmel_ikkarim'], 'class on a topic')
    eq(IR.CR.class_on_topics('וסדר השתלשלות של הדידן נצח'), [], 'a prefixed label outside "שיעור ב"')
    YR = IR.load_own_rules()
    V = YR.speaker_variants(shards.read_shards(os.path.join(MONO, 'unified', 'data', 'speakers')))
    nls = lambda t, sid: IR.name_less_speaker(t, ('u', sid), V, YR.matches)  # noqa: E731
    eq(nls('Basi Legani 5726, Rabbi Yossi Paltiel', 42), 'Basi Legani 5726', 'name less speaker (en)')
    eq(nls('באתי לגני תשכ"ו , הרב יוסף קליין', 66), 'באתי לגני תשכ"ו', 'name less speaker (he)')
    eq(nls('Maamar B\'Yom Ashtei Asar 5731, Rabbi Yossi Paltiel', 66), '', 'another teacher: nothing cut')


if __name__ == '__main__':
    for name, f in sorted(globals().items()):
        if name.startswith('test_') and callable(f):
            f()
    if FAILS:
        print('\n'.join(FAILS))
        sys.exit(1)
    print('ok')
