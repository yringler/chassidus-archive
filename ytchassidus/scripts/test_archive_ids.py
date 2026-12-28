"""Tests of the channel's archive ingest rules (ingest_rules.py, archive_ids.py) and of the committed archive data.

    python3 -I ytchassidus/scripts/test_archive_ids.py
"""
import collections
import json
import os
import sys
from urllib.parse import quote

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


def test_chazara_title():
    for t in ("Chazara by R' YY Jacobson  Yisro 22 Shevat 5750", "Chazara on Shoftim 5751 by R' YY Jacobson", 'Sicha Parshas Shlach, Chof Ches Sivan 5749, Chazara  by Rabbi Moshe Wolberg',
              'חזרה מהתוועדות פרשת ויחי תשמ"ו, החוזר הרב יואל כהן ע"ה', 'חזרת החוזר הרב יואל כהן ע"ה  וירא'):
        eq(IR.chazara_title(t), True, t)
    for t in ("לקוטי אמרים תניא פרק כ' - חזרה, הרב הרב לימא וילהלם", 'חג השבועות בליבאוויטש , חזרה מהתוועדות שבועות של הרבי, ראיון עם נחמן שפירא',
              'סדר חזרת השיחות אצל התוועדוית של הרבי, ראיון', 'הלכות שבת שהייה וחזרה', 'חזרת המאמר באתי לגני'):
        eq(IR.chazara_title(t), False, t)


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
    r2 = {r['key']: (r['r2_key'], r['public_url']) for r in shards.read_shards(os.path.join(DATA, 'r2'))}
    items = shards.read_shards(os.path.join(DATA, 'items'))
    eq(len(rows), len(items), 'one row per video')
    eq(len(r2), sum(r['audio_status'] == 'ok' for r in rows), 'an R2 row per uploaded video')
    for r in rows:
        a = ap[r['key']]
        if a['state'] == 'skipped_copy':
            eq((r['same_as_src'], r['same_as_tier'], r['audio_status']), ('chasidut', 'A', 'copy'), f'{r["key"]} skipped copy')
        elif a['state'] == 'uploaded':
            eq(r['audio_url_method'], 'r2_upload', f'{r["key"]} audio')
            eq(r2[r['key']], (a['r2_key'], 'https://chassidus.torahlearningtools.com/' + quote(a['r2_key'], safe='/')), f'{r["key"]} url')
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


def test_replan_gaps():
    """The rules of 2026-12-22 (docs/archive-ingest.md "Data gaps of the mini-site replan"): right and wrong examples."""
    # course: the numbered run and the playlist
    eq(IR.part_stem("לימוד התורה -  לא לבטל תורה חלק ג' שנת תש\"פ"), 'לימוד התורה לא לבטל תורה', 'stem: he')
    eq(IR.part_stem('Kapital 121 ,  Class Four By Rabbi Yossi Paltiel, 5782'), 'kapital 121', 'stem: en')
    eq(IR.part_stem('Part 2, The Baal Shem Tov'), '', 'stem: nothing before the part')
    eq(IR.part_name('מאמר לפורים ד"ה ליהודים תשי"ב - חלק א\', הרב אשר פרקש'), 'מאמר לפורים ד"ה ליהודים תשי"ב', 'run name')
    row = lambda k, n, day, spk=1: {'key': k, 'part_no': n, 'date_ceiling': day, 'unified_speaker_id': spk}  # noqa: E731
    t = {1: 'הלכות יחוד חלק א', 2: 'הלכות יחוד חלק ב', 3: 'הלכות יחוד חלק א', 4: 'הלכות יחוד חלק ב', 5: 'הלכות יחוד חלק ב'}
    eq(IR.stem_runs([row(1, 1, '2024-01-01'), row(2, 2, '2024-01-08'), row(3, 1, '2025-01-01'), row(4, 2, '2025-01-08')], t),
       {1: ('הלכות יחוד', 1), 2: ('הלכות יחוד', 1), 3: ('הלכות יחוד', 2), 4: ('הלכות יחוד', 2)}, 'taught again a year later')
    eq(IR.stem_runs([row(2, 2, '2024-01-08'), row(5, 2, '2024-01-09')], t), {}, 'one part number is no run')
    base = {'pass_key': '', 'unified_speaker_id': 58, 'genre': [], 'work': ['work:tanya/likkutei_amarim', 'work:tanya'],
            'section': [], 'series_key': 'pl:1:58', 'series_method': 'playlist_own_speaker'}
    course = {'shape': 'course', 'sids': []}
    ck = lambda r, s, st=None, b=('', ''): IR.course_key(dict(base, **r), s, st, b)  # noqa: E731
    eq(ck({}, course), ('w:work:tanya/likkutei_amarim:', 'series_work'), 'course: a sefer')
    eq(ck({}, course, None, ('p:piece:x', 'piece')), ('p:piece:x', 'piece'), 'course: chasidut\'s rule first')
    eq(ck({'pass_key': 'yt:w:58:5784'}, course), ('pass:yt:w:58:5784', 'pass'), 'course: a pass')
    eq(ck({'work': ['work:hayom_yom']}, course, None, ('w:work:hayom_yom:year:5672', 'work_year')), ('', ''), 'no course: a daily class')
    eq(ck({'work': ['work:likkutei_sichos'], 'series_method': 'playlist_speaker'}, course), ('', ''),
       'no course: a loose sicha in the channel\'s general playlist')
    eq(ck({'work': ['work:likkutei_sichos']}, course, ('לקוטי שיחות יתרו', 1)), ('t:לקוטי שיחות יתרו', 'stem'), 'course: a sicha in parts')
    eq(ck({'work': []}, {'shape': 'recurring', 'sids': []}, ('יש לך', 2)), ('t:יש לך|2', 'stem'), 'course: the second run')
    eq(ck({'section': ['sec:tehillim:121'], 'work': ['work:tehillim']}, {'shape': 'section', 'sids': ['sec:tehillim:121']}),
       ('c:sec:tehillim:121', 'series_section'), 'course: a section')
    eq(ck({'unified_speaker_id': None}, course), ('', ''), 'no course: no speaker')
    # the sefer
    ww = IR.title_work_wins
    eq(ww({'tanya/likkutei_amarim'}, {'tanya/igeres_hakodesh'}, 'אגרת הקודש סימן י"ג חלק א\''), 'tanya/igeres_hakodesh', 'a part of the Tanya')
    eq(ww({'likkutei_sichos'}, {'sefer_hasichos'}, 'ספר השיחות פרשת שלח כ"ח סיון תשמ"ט'), 'sefer_hasichos', 'Sefer HaSichos')
    eq(ww({'hemshech_samach_vav'}, {'sefer_hamaamarim'}, 'ספר המאמרים המשך תרס"ו מאמר א\''), None, 'the hemshech stays')
    eq(ww({'hayom_yom'}, {'tanya/igeres_hateshuva'}, 'היום יום י"א תמוז'), None, 'Hayom Yom stays')
    eq(IR.sefer_year('ספר המאמרים עת"ר ד"ה לך אמר לבי חלק א\' הרב זלמן גופין שנת תשפ"ד'), 5670, 'the sefer\'s year')
    eq(IR.sefer_year('המשך ספר המאמרים תרנ"ט מאמר ד״ה יו״ט של ר״ה'), 5659, 'the sefer\'s year after המשך')
    eq(IR.sefer_year('מאמר שנת תשפ"ד'), None, 'the class year is not the sefer\'s')
    eq(IR.hadran('הדרן על הרמב"ם תשל"ה חלק א\'', [5735]), True, 'a hadran of the Rebbe')
    eq(IR.hadran('Hadran on Mesechta Eiruvin   Part 1 ,Rabbi YY Jacobson 5781', []), False, 'a speaker\'s own hadran')
    eq(IR.ls_volume_sicha('לקוטי שיחות פורים - פרשת צו חלק ז\' שיעור א\', הרב שמואל שור'), (7, None), 'volume before שיעור')
    eq(IR.ls_volume_sicha('ח"י אלול והבעש"ט חלק כ"ד חלק א\'', is_ls=True)[0], 24, 'volume with no alias')
    eq(IR.ls_volume_sicha('איך אפשר להגיע לדרגת בינוני חלק ב', is_ls=True)[0], None, 'a part is no volume')
    # the parsha
    eq(IR.he_parsha('שיעור מיוחד לפרשת וישב בנושא ביקש יעקב לישב בשלוה'), ['vayeshev'], 'לפרשת')
    eq(IR.he_parsha('חיזוי הבעיה |פרשת מטות מסעי הרב יחזקאל סופר'), ['matos', 'masei'], 'a double parsha')
    eq(IR.he_parsha('מאמר לפרשת פרה ד"ה זאת חוקת התורה'), [], 'Parshas Parah is no parsha of the week')
    eq(IR.he_parsha('שבת הגדול'), [], 'a named Shabbos')
    eq(IR.he_parsha('מאמר ד"ה ויהיו חיי שרה תשי"ב'), [], 'a bare name only in a weekly-parsha playlist')
    eq(IR.he_parsha('מאמר ד"ה ויהיו חיי שרה תשי"ב', bare=True), ['chayei_sarah'], 'a bare name')
    eq(IR.he_parsha('ס\'איז א הינדל צו א קאטשקע?', bare=True), [], 'צו, a common word')
    eq(IR.he_parsha('ויקם משה וילך, אהבת ישראל', bare=True), [], 'וילך, a common word')
    eq(IR.bare_parsha('Thought for the Week Tzav - The Gratitude Attitude'), ['tzav'], 'Thought for the Week')
    # Hayom Yom and an unclear match
    hy, day = ['work:hayom_yom'], ['cal:03', 'cal:03-18']
    eq(IR.hayom_yom_apart(hy, day, {'work': ['work:tanya'], 'cal': []}), True, 'another work')
    eq(IR.hayom_yom_apart(hy, day, {'work': hy, 'cal': ['cal:02-19']}), True, 'another day')
    eq(IR.hayom_yom_apart(hy, day, {'work': hy, 'cal': ['cal:03-18']}), False, 'the same day stays')
    eq(IR.hayom_yom_apart(hy, day, {'work': hy, 'cal': ['cal:03']}), False, 'no day: stays')
    eq(IR.hayom_yom_apart(['work:tanya'], day, {'work': [], 'cal': []}), False, 'not a Hayom Yom class')


def test_refiled():
    """data/overrides/pieces.json: what the transcript reads, over what the title gives, and what the title gave."""
    ov = AI.CA.read_piece_overrides(DATA)
    with open(os.path.join(DATA, 'refiled.json'), encoding='utf-8') as f:
        done = {int(k): v for k, v in json.load(f)['items'].items()}
    eq(set(done), set(ov), 'refiled.json has every video of the overrides')
    rows = {r['key']: r for r in shards.read_shards(os.path.join(DATA, 'archive_ids'))}
    for k, d in ov.items():
        eq(rows[k]['piece'], [d['piece']] if 'piece' in d else [], f'video {k}: its maamar')
        if 'section' in d:
            eq((rows[k]['section'], rows[k]['subject_methods'][d['section']]), ([d['section']], 'transcript'), f'video {k}: its section')
    eq((done[7169]['piece_catalog'], done[7169]['section_catalog']),
       ('piece:likkutei_torah:0:קול_דודי', 'sec:likkutei_torah:shir_hashirim'), 'what the title gave is kept')
    eq(done[7169]['title'].startswith('לקוטי תורה פרשת בהר ד"ה כי תבואו אל הארץ חלק א'), True, 'its title')


def test_title_speakers():
    """Speakers named in a spelling rules.py does not read (ingest_rules.TitleSpeakers)."""
    sp = shards.read_shards(os.path.join(MONO, 'unified', 'data', 'speakers'))
    ts = IR.TitleSpeakers(sp, [], [('שיעור הרב פרקש', 85)] * 20)
    f = lambda t, d='': ts.find(t, d)[:2]  # noqa: E731
    eq(f('The Essence of Purim Rabbi Nossen Gurary 5779'), (47, 'title_name_en'), 'English spelling')
    eq(f('התוועדות כ"ח סיון הרב הירשל ראסקין שנת תשע"ט')[1], 'title_first_name_alias', 'a short first name')
    eq(f('שיעור מיוחד ע״י הרב לימא שיחי׳ וילהעלם שנת תשפ"א'), (13, 'title_name_normalised'), 'an honorific inside the name')
    eq(f('תורה אור פרשת לך לך דה אנכי מגן לך שנת תשע"ז', 'תורה אור פרשת לך לך הרב שלמה קפלן אידיש'), (59, 'desc_speaker_name'), 'the description')
    eq(f('חודש אלול עיר מקלט, הרב פרקש שנת תשפ"ד'), (85, 'title_surname_channel'), 'a surname the channel uses for one teacher')
    eq(f('ליקוטי תורה ד"ה והיה מדי חודש הרב הבר'), (None, ''), 'another bare surname')
    eq(f('התוועדות י"ט כסלו הרב לייבל אלטיין, הרב פישל אסטער'), (None, ''), 'two speakers')
    eq(f('Zicronos Of Reb Yoel Kahn, By Rabbi Leibel Shapiro 5781'), (12, 'title_name_en'), 'the subject is not the speaker')
    eq(f('התוועדות סיום השלושים של הרב פנחס קארף ע"ה שנת תשפ"א'), (None, ''), 'only the subject')
    eq(f('התוועדות כ"ד טבת, הרב אפרים פיקארסקי שנת תשפ"ב'), (70, 'title_name_owner'), 'two men of one name: the owner says whose the channel means')
    eq(f('פרשת בשלח שיעור של הרב לייבל אלטיין'), f('פרשת בשלח הרב לייבל אלטיין'), 'a class of his credits him')
    eq(f('Farbrengen 11 Nissan Rabbi Yosef Lew, 5780'), (None, ''), 'a name no speaker has')
    eq(f('פאנל שמיני עצרת, הרב נחום קפלן'), (None, ''), 'a panel')
    # does the video credit somebody else than its playlist's teacher (82 Wechter, 64 Friedman, 73 M.E. Gourarie)?
    o = ts.other_than
    eq(o('התוועדות יב תמוז עם הרה״ח ר׳ הלל זלצמן שנת תש״פ', 82), True, 'a full name no speaker has')
    eq(o('מאמר ד"ה ששת ימים\nהרב שלמה קפלן אידיש', 40), True, 'the description names a speaker')
    eq(o('איך לשמוח, הרב מענדל', 82), False, 'his own first name')
    eq(o("A Moment With R' Mendel Futerfas | Told by Rabbi Leibel Shapiro", 12), False, 'he tells it, another is the subject')
    eq(o('תניא הרב משה גןרארי', 73), False, 'his name misspelt')
    eq(o('שיעור בתניא פרק ה', 82), False, 'nobody named')


def test_text_rules_2026_12_22():
    eq(IR.ls_part('השגחת פרטית בתורת החסידות חלק ב - לקוטי שיחות פרשת וישלח חלק ל', 30), 2, 'the part before the volume')
    eq(IR.ls_part('לקוטי שיחות חלק ט"ז פרשת בשלח', 16), None, 'the volume alone')
    eq(IR.ls_part("לקוטי שיחות חלק ו' פרשת יתרו שיחה ב' חלק ו", 6), 6, 'the same number for both')
    pieces = {5722: [('p:22', ['באתי', 'לגני'])], 5721: [('p:21', ['באתי', 'לגני'])], 5739: [('p:39', ['פדה', 'בשלום', 'נפשי', 'מקרב'])],
              5729: [('p:29a', ['זאת', 'חוקת']), ('p:29b', ['בחודש', 'השלישי'])]}
    w = IR.maamar_by_words
    eq(w('מאמר באתי לגני תשכ״ב  חלק ב׳ הרב אשר פרקש', [5722], pieces), 'p:22', 'no ד"ה before it')
    eq(w('מאמר לפרשת פרה ד״ה וידבר וגו׳ זאת חוקת התורה תשכ״ט', [5729], pieces), 'p:29a', 'words before it')
    eq(w('מאמר פדה בשלום תשל"ט', [5739], pieces), None, 'three words of a longer opening, or nothing')
    eq(w('באתי לגני השי״ת סעיף י״ב', [5722], pieces), None, 'the title gives 5710')
    eq(w('באתי לגני', [5721, 5722], pieces), None, 'two years fit')
    eq([d for d in IR.hayom_yom_days('היום יום יו"ד שבט, הרב לייבל אלטיין שנת תשפ"ג')], IR.hayom_yom_days("היום יום י' שבט, הרב לייבל אלטיין"), 'yud written out')
    eq(bool(IR.hayom_yom_days('היום יום י"ז איייר, הרב לייבל אלטיין')), True, 'a yud too many')


if __name__ == '__main__':
    for name, f in sorted(globals().items()):
        if name.startswith('test_') and callable(f):
            f()
    if FAILS:
        print('\n'.join(FAILS))
        sys.exit(1)
    print('ok')
