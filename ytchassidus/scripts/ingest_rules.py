"""The rules behind ytchassidus's archive columns (data/archive_ids/, data/series/), in one place.

The channel's own taxonomy is its playlists (524 of them, holding 11,656 of the 12,792 videos), so subjects, series and
part order come from them first; titles and descriptions only fill what the playlists leave empty. The text rules that
video.chasidut.net already has (the same publisher, the same title conventions until about 2021) are reused, read-only,
from chasidut/scripts/archive_rules.py (`CR`): unified's classifier and calendar, part numbers, dates, language words,
Hayom Yom days, passes. Every field derived here carries its method (data/README.md "archive_ids"); findings and counts:
docs/archive-ingest.md. Tests: python3 -I ytchassidus/scripts/test_archive_ids.py.

  CR                                 chasidut/scripts/archive_rules.py, loaded read-only
  segments(title)                    a playlist title cut at its separators (' - ', ',', '|'), each part classified alone
  playlist_sids(title, ...)          the subject ids a playlist title gives (method `playlist_rule`)
  playlist_class_year(title)         a year later than 5752 in a playlist title: the class year of its videos
  genre_words(text)                  genre / topic sids a title's own words state (התוועדות, הלכות, מאמר, סיפורי)
  playlist_lang(title)               a language a playlist title names (English, Yiddish, אידיש, …)
  youtube_lang(yt_language, title)   the spoken language from YouTube's own guess, only where it was measured right
  shape_rule(sids, has_speaker)      what a playlist is when the hand map does not say (course, section, occasion, …)
  language_word(text)                chasidut's language words, without 'Yiddishkeit' (Judaism, not the language)
  hayom_yom_days(title)              the days a Hayom Yom title names before its teacher's name and year

Data gaps closed 2026-12-21 (docs/archive-ingest.md "Data gaps the mini-sites found"):
  part_word(title)                   'Part 2', 'Class Three', 'Lecture 4', '#3', 'שיעור ב': a class's part number
                                     where the title has no 'חלק n' (`title_part_word`)
  reupload_year(text, added)         a class year after 5752 in digits or quoted Hebrew letters that ended more than
                                     2 years before the upload (an older class uploaded later; `*_year_reupload`)
  title_day_windows(title)           the calendar days and holidays a title names in English or Hebrew, read by unified's
                                     classifier on each run of 1-4 words (`title_day_window`)
  bare_parsha(title)                 a parsha named by itself ('Torah insights Vayetzei', 'Noach, Dor Haflaga') in a
                                     playlist the map marks `title_parsha` (`title_parsha_bare`)
  ls_volume_sicha(title, parsha)     a Likkutei Sichos class's volume and sicha, in Hebrew (chasidut's ls_title) or
                                     English ('Chelek 14, Nitzavim 2', 'Vol 15 Sicha 1') (`ls_title`)
  en_dibur(title)                    the Hebrew opening words of a maamar an English title names ('Basi Legani',
                                     'Veata Tetzaveh'), from EN_DIBUR (`dibur_title_en`)
  work_alias(title)                  works a title names in words unified's classifier does not know (`title_work_alias`)
  story_words(text)                  memories of a person (זכרונות, Memories) as genre:story (`title_genre_word`)
  chazara_title(title)               a chozer's review of the Rebbe's farbrengen, by the title's own word for itself
                                     (`title_chazara`): Chazara in English, or a Hebrew title that opens with it
  name_less_speaker(title, ...)      a playlist title without the segment that names its teacher
                                     (`playlist_title_less_speaker`)

Data gaps closed 2026-12-22 (docs/archive-ingest.md "Data gaps of the mini-site replan"):
  course_key(r, series, stems)       the row's course: chasidut's key rule (archive_ids.course_key_of), then the series
                                     and the numbered run (`course_method` series_section, series_work, series, stem)
  part_stem(title)                   what a numbered class is part of: the title before its part number
  title_work_wins(own, title_works)  the work a title names over its playlist's (`title_work_over_playlist`)
  sefer_year(title)                  the year right after 'ספר המאמרים' / 'המשך' (`title_sefer_year`)
  hadran(title, year)                the Rebbe's hadran on the Rambam or Shas (`title_hadran`)
  he_parsha(title, bare)             a parsha a title names in Hebrew after 'פרשת', or alone in a weekly-parsha playlist
                                     (`title_parsha_word`, `title_parsha_bare`)
  TitleSpeakers                      the archive speaker a title or description names in a spelling rules.py lacks
                                     (`speaker_method` title_name_*)
  hayom_yom_apart(r, target)         a probable match that cannot be: a Hayom Yom class against another work or day
"""
from __future__ import annotations

import datetime
import importlib.util
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
MONO = os.path.dirname(os.path.dirname(HERE))
CHASIDUT_SCRIPTS = os.path.join(MONO, 'chasidut', 'scripts')


def _load_chasidut(name, alias):
    """chasidut/scripts/<name>.py as module `alias` (no bytecode written into chasidut/)."""
    if alias in sys.modules:
        return sys.modules[alias]
    if CHASIDUT_SCRIPTS not in sys.path:
        sys.path.append(CHASIDUT_SCRIPTS)
    old = sys.dont_write_bytecode
    sys.dont_write_bytecode = True
    try:
        spec = importlib.util.spec_from_file_location(alias, os.path.join(CHASIDUT_SCRIPTS, f'{name}.py'))
        mod = importlib.util.module_from_spec(spec)
        sys.modules[alias] = mod
        spec.loader.exec_module(mod)
        return mod
    finally:
        sys.dont_write_bytecode = old


CR = _load_chasidut('archive_rules', 'archive_rules')     # chasidut's archive_ids imports it under this name too
load_own_rules = CR.ytchassidus_rules                      # ytchassidus/scripts/rules.py by path (the name rule)
LATE_YEAR = CR.LATE_YEAR

SEP = re.compile(r'\s+[-\u2013\u2014|]\s+|\s*[,|]\s*|\s+-(?=\S)|(?<=\S)-\s+')
FARBRENGEN = re.compile(r'(?<![א-ת])(התוועדות|התועדות|התוועדויות|ההתוועדות)(?![א-ת])|farbrengen', re.I)
HALACHA = re.compile(r'(?<![א-ת])(הלכות|הלכה|בהלכה)(?![א-ת])|\bhalacha\b|\bhalachos\b', re.I)
# a maamar: the word with a prefix letter ('במאמר', 'המאמר'), and the channel's English spellings (Maamar, Ma'amar,
# Mamer, Maamer, Mamar, Mamorim, Maamarim; 2026-12-21: 'Ma’amar' and 'Mamer' were missed before)
MAAMAR = re.compile(r'(?<![א-ת])[בהלו]?(מאמר|מאמרי|מאמרים)(?![א-ת])'
                    r"|\bma[\'\u2019]?a?m[ae]r(?:im)?\b|\bma[\'\u2019]?a?morim\b", re.I)
STORY = re.compile(r'(?<![א-ת])(סיפור|סיפורי|סיפורים)(?![א-ת])|\bstor(y|ies)\b', re.I)
# memories of a person, told by the speaker (2026-12-21, reb-noson.md gap 6): a story by its own word
# Basi LeGani as the channel spells it: Basi / Bosi, Legani / Ligani / Lgani / L'Gani (2026-12-21: Bosi, Ligani)
BASI = re.compile(r'באתי לגני|\b[bv][ao]si\s*l[\'\u2019]?\s*[ei]?\s*gani\b', re.I)
PLAYLIST_LANG = (('en', re.compile(r'\benglish\b|(?<![א-ת])(אנגלית|באנגלית)(?![א-ת])', re.I)),
                 ('yi', re.compile(r'\byiddish\b|(?<![א-ת])(אידיש|ביידיש|באידיש|יידיש)(?![א-ת])', re.I)),
                 ('he', re.compile(r'\bhebrew\b|(?<![א-ת])(עברית|בעברית)(?![א-ת])', re.I)))
HEBREW_LETTER = re.compile('[א-ת]')
SHAPES = ('course', 'section', 'topic', 'occasion', 'recurring', 'collection')


def segments(title):
    """The parts of a playlist title between its separators: 'פרשת השבוע - הרב יואל כהן' -> ['פרשת השבוע',
    'הרב יואל כהן']. A speaker's name is its own part and classifies as nothing."""
    return [s.strip() for s in SEP.split(title or '') if s and s.strip()]


def playlist_sids(title, known, sections, piece_alias=None):
    """Subject ids a playlist title gives: each part of the title (segments) by chasidut's subcategory rule
    (CR.subcategory_sids with no category: a day, holiday, month, work or year of a text) and unified's title
    classifier (CR.title_sids: work, numbered section, parsha, days), then the genre and topic words (genre_words). A
    year after 5752 is the class's, not the text's (playlist_class_year), and is left out here. A Rebbe's maamar with
    its year (5711-5752: 'באתי לגני תשכ"ד', 'Basi LeGani 5725') is placed by unified's piece rule. Only sids in `known`."""
    out = []

    def add(s):
        if s in known and s not in out:
            out.append(s)
    for seg in segments(title) or [title or '']:
        for s in CR.subcategory_sids(seg, {}, known, sections, piece_alias):
            add(s)
        for s in CR.title_sids(seg):
            add(s)
    years = [s for s in out if s.startswith('year:')]
    if (MAAMAR.search(title or '') or BASI.search(title or '')) and len(years) == 1 and 5711 <= int(years[0][5:]) <= 5752:
        for seg in segments(title) or [title]:
            for s in CR.subcategory_sids(seg, {'piece_owner': 'rebbe'}, known, sections, piece_alias):
                if s.startswith('piece:'):
                    add(s)
    for s in genre_words(title):
        add(s)
    return out


def latin_year(text):
    """A Jewish year written in digits ('5725', 'Basi Legani 5723'), 5500-5799; else None."""
    m = re.search(r'(?<!\d)(5[5-7]\d\d)(?!\d)', text or '')
    return int(m.group(1)) if m else None


def playlist_class_year(title):
    """A Hebrew year later than 5752 in a playlist title ('התוועדות לתלמידי התמימים שנת תשפ"ו' -> 5786), quoted or bare,
    or in digits ('… 5784'); its videos were taught that year. A playlist that names two late years ('5733 - 5734' are
    not late) or a range gives none. None when there is none."""
    u = CR.unified()
    ys = {y for y in u.S.years_in(title or '') if y > LATE_YEAR}
    ys |= {y for _k, y in CR.bare_years(title or '') if y > LATE_YEAR}
    ly = latin_year(title)
    if ly and ly > LATE_YEAR:
        ys.add(ly)
    return ys.pop() if len(ys) == 1 else None


CHAZARA = re.compile(r"\bChazara\s+(?:by|on)\b|^\s*חזר[הת]\s+(?:מהתוועדות|הרב|החוזר)(?![א-ת])", re.I)


def chazara_title(title):
    """The title calls the video a chozer's review of the Rebbe's farbrengen: 'Chazara by R' YY Jacobson', 'חזרה מהתוועדות
    פרשת ויחי'. Not the word alone: 'תניא פרק כ' - חזרה' reviews a class, 'שהייה וחזרה' is halacha, and an interview about
    'חזרה מהתוועדות שבועות' does not open with it."""
    return bool(CHAZARA.search(title or ''))


def genre_words(text):
    """Genre and topic sids a title's words state: התוועדות / Farbrengen -> genre:farbrengen; הלכות / Halacha ->
    topic:halacha; מאמר / Maamarim / Ma'amar / Mamer, or Basi LeGani -> genre:maamar; סיפורי / Stories, זכרונות /
    Memories -> genre:story. A word, not a guess: 'סיפורי חסידים' is stories, 'הלכות שבת' is halacha."""
    out = []
    t = text or ''
    if FARBRENGEN.search(t):
        out.append('genre:farbrengen')
    if HALACHA.search(t):
        out.append('topic:halacha')
    if MAAMAR.search(t) or BASI.search(t):
        out.append('genre:maamar')
    if STORY.search(t) or CR.memory_words(t):
        out.append('genre:story')
    return out


def playlist_lang(title):
    """'en' / 'yi' / 'he' when a playlist title names exactly one language ('קונטרס ענינה של תורת החסידות, הרב שלמה
    קפלן English'); else None."""
    got = [lang for lang, rx in PLAYLIST_LANG if rx.search(title or '')]
    return got[0] if len(got) == 1 else None


def youtube_lang(yt_language, title):
    """The spoken language from YouTube's own guess (`yt_language`, the watch page's speech-recognition language), only
    where the channel's labelled videos show it right (docs/archive-ingest.md "Language"): 'de' or 'nl' is Yiddish
    (`youtube_de_nl`: 217 of 220 videos whose title or description names a language say Yiddish), and 'en' on a title
    with no Hebrew letter is English (`youtube_en_latin_title`: 44 of 45). 'en' on a Hebrew title is Yiddish as often as English,
    and 'iw' and 'ar' split between Hebrew and Yiddish: left empty. -> (lang, method) or (None, None)."""
    if yt_language in ('de', 'nl'):
        return 'yi', 'youtube_de_nl'
    if yt_language == 'en' and title and not HEBREW_LETTER.search(title):
        return 'en', 'youtube_en_latin_title'
    return None, None


def shape_rule(sids, has_speaker):
    """What a playlist is, from its subjects, when the hand map does not say: a farbrengen or a calendar day or month
    is an `occasion`; a section of a work is a `section`; one teacher's playlist on a work is a `course`; a topic is a
    `topic`; anything else is a `collection`."""
    if 'genre:farbrengen' in sids or any(s.startswith('cal:') for s in sids):
        return 'occasion'
    if any(s.startswith('sec:') for s in sids):
        return 'section'
    if has_speaker and any(s.startswith('work:') for s in sids):
        return 'course'
    if any(s.startswith(('topic:', 'parsha:')) for s in sids):
        return 'topic'
    if any(s.startswith('work:') for s in sids):
        return 'course'
    return 'collection'


YIDDISHKEIT = re.compile(r'yiddishkeit|yidishkeit', re.I)


def language_word(text):
    """CR.language_word ('yi' / 'en' / 'he' when the text names exactly one language) on the text without the word
    'Yiddishkeit': on this channel English titles say 'Yiddishkeit' (Judaism), which chasidut's pattern reads as
    'Yiddish' (9 of R' Yossi Paltiel's and R' Yaakov Winner's English classes came out Yiddish)."""
    return CR.language_word(YIDDISHKEIT.sub(' ', text or ''))


def hayom_yom_days(title):
    """[(month id, day)] a Hayom Yom title names (CR.title_days), read from the part of the title before its first
    separator once the 'היום יום' stem is gone: this channel writes 'היום יום כ"ב חשון, הרב לייבל אלטיין שנת תשפ"ב',
    and chasidut's rule stops at the teacher's name."""
    t = CR.TITLE_DAY_PREFIX.sub('', CR.unified().N.unify_quotes(title or ''))
    t = re.sub('(?<![א-ת])יו"ד(?![א-ת])', "י'", re.sub('י{3,}', 'יי', t))      # 'יו"ד כסלו' is 10 Kislev; 'איייר'
    segs = segments(t)
    return CR.title_days('היום יום ' + segs[0]) if segs else []


# ---------------------------------------------------------------- data gaps the mini-sites found (2026-12-21)

EN_NUMS = {'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10,
           'eleven': 11, 'twelve': 12, 'thirteen': 13, 'fourteen': 14, 'fifteen': 15, 'sixteen': 16, 'seventeen': 17,
           'eighteen': 18, 'nineteen': 19, 'twenty': 20}
PART_WORD = re.compile(r'\b(?:part|class|lecture|shiur|session|talk|lesson|episode)\s*(?:no\.?\s*)?#?\s*'
                       r'(\d{1,3}|[a-z]+)\b', re.I)
PART_HASH = re.compile(r'(?<![\w#])#\s*(\d{1,3})(?!\d)|(?<![\w#])(\d{1,3})\s*#(?![\w#])')
PART_SHIUR = re.compile(r'(?<![א-ת])שיעור\s+([א-ת]["\u05f4][א-ת]|[א-ת]{1,2})(?:[\'"\u05f3\u05f4]|(?![א-ת]))\s*(\S*)')


def part_word(title):
    """The part number a title states in words other than 'חלק n' (chelek_part comes first): 'Part 2', 'Part One',
    'Class #3', 'Class Three', 'Lecture 4', 'Talk two of Two', a bare '#2' or '2#', and Hebrew 'שיעור ב' (a numeral
    spelt canonically, not a date: 'שיעור ל"ג בעומר' is Lag BaOmer). The first one in the title, 1..199; else None:
    the series' own numbering comes first ('Farbrengen 10 Shvat #4 The Rebbe singing The Niggun צמאה part 2' is part 4;
    in the channel's 12,792 titles that is the only one whose words give two numbers). Method `title_part_word`."""
    u = CR.unified()
    t = title or ''
    hits = []
    for m in PART_WORD.finditer(t):
        tok = m.group(1).lower()
        n = int(tok) if tok.isdigit() else EN_NUMS.get(tok)
        if n:
            hits.append((m.start(), n))
    for m in PART_HASH.finditer(t):
        hits.append((m.start(), int(m.group(1) or m.group(2))))
    tu = u.N.unify_quotes(t)
    for m in PART_SHIUR.finditer(tu):
        tok, nxt = u.N.strip_quotes(m.group(1)), u.N.strip_quotes(m.group(2) or '')
        n = u.N.gem(tok)
        if not n or u.S.heb_num(n) != u.N.unfinal(tok):
            continue
        if nxt and u.c.classify(f'{tok} {nxt}')[0] in ('date', 'holiday'):
            continue
        hits.append((m.start(), n))
    hits = [(p, n) for p, n in hits if 1 <= n <= 199]
    return min(hits)[1] if hits else None


GREG_PAIR = re.compile(r'(?<!\d)(5[7-9]\d\d)\s*[/\-\u2013,]?\s*\(?\s*((?:19|20)\d\d)(?!\d)'
                       r'|(?<!\d)((?:19|20)\d\d)\s*[/\-\u2013,]\s*(5[7-9]\d\d)(?!\d)')
QUOTED = re.compile('["\u05f4\u201d]|\'\'')


def reupload_year(text, added):
    """A class year the text states, later than 5752, that hebrew_date leaves out because it ended more than 2 years
    before the upload: an older class uploaded later ('Rabbi Yossi Paltiel, 5766' uploaded in 2022; 'The Baal Shem Tov.
    Lecture 1, Rabbi Yossi Paltiel 5772/2011'). Only a year in digits or in Hebrew letters with a quote mark (תשס"ח),
    never a bare word ('תשעה' is also 'nine'); exactly one such year in the text; not starting after the upload day
    (+1 day); and where a Gregorian year stands next to it ('5772/2011', '2009 - 5769') the two must agree. Years up to
    5752 are a text's (a maamar's, a sicha's), never the class's. -> year or None."""
    if not text or not added:
        return None
    D = CR.unified().D
    up = datetime.date.fromisoformat(added)
    ys = set()
    for m in re.finditer(r'(?<!\d)(5[7-9]\d\d)(?!\d)', text):
        if int(m.group(1)) > LATE_YEAR:
            ys.add(int(m.group(1)))
    for tok in text.split():
        if QUOTED.search(tok):
            for y, _m, _d in D.late_dates(tok):
                ys.add(y)
    if len(ys) != 1:
        return None
    y = ys.pop()
    for m in GREG_PAIR.finditer(text):
        hy, gy = (m.group(1), m.group(2)) if m.group(1) else (m.group(4), m.group(3))
        if int(hy) == y and int(gy) not in (y - 3761, y - 3760):
            return None
    if datetime.date.fromordinal(D.new_year(y)) > up + datetime.timedelta(days=1):
        return None
    return y


# English and Hebrew spellings of days unified's classifier reads only in another form: the month after a prefix
# ('BiTeves', "B'Shvat": read both as 'BeTeves', unified's 'asara beteves', and as 'Teves'), 'Menachem Av',
# 'Marcheshvan', 'Chamisha Asar' (15: 'Tes Vov'), 'Chamisha' (5: 'Hey'); and Tzom Gedalia (3 Tishrei), which
# unified's calendar has no name for
MONTHS_EN = r'(tishrei|cheshvan|marcheshvan|kislev|teves|tevet|shvat|shevat|adar|nisan|nissan|iyar|sivan|tamuz|tammuz|elul)'
DAY_SPELLING = ((re.compile(r'\bmenachem\s+av\b', re.I), 'Av'),
                (re.compile(r'(?<![א-ת])מנחם\s+אב(?![א-ת])'), 'אב'),
                (re.compile(r'\bmar\s*cheshvan\b', re.I), 'Cheshvan'),
                (re.compile(r'\bchamisha\s+asar\b', re.I), 'Tes Vov'),
                (re.compile(r'\bchamisha\b', re.I), 'Hey'))
MONTH_PREFIX = re.compile(r'\bb(?:i|e|\'|\u2019)\s*' + MONTHS_EN + r'\b', re.I)
TZOM_GEDALIA = re.compile(r'(?<![א-ת])צום\s+גדלי[הא](?![א-ת])|\btzom\s+gedal(?:ia|iah|ya|yah)\b', re.I)
WINDOW_TOKEN = re.compile(r'[A-Za-z]+(?:[\'\u2019][A-Za-z]+)?|\d{1,2}|[א-ת]+(?:["\'\u05f3\u05f4][א-ת]+|["\'\u05f3\u05f4])?')
PARSHA_WORD = re.compile(r'^(?:parsh[ao]s|parshat|parashat|parsha|פרשת|לפרשת|בפרשת)$', re.I)


def _day_windows(text):
    u = CR.unified()
    toks = WINDOW_TOKEN.findall(text)
    out = []
    i = 0
    while i < len(toks):
        step = 1
        for n in (4, 3, 2, 1):
            if i + n > len(toks):
                continue
            w = ' '.join(toks[i:i + n])
            if n == 1 and (w.isdigit() or len(w) < 3):
                continue
            if (i and PARSHA_WORD.match(toks[i - 1])) or u.c.parsha_of(w):
                continue                    # 'פרשת שמיני', 'Parshas Pinchas': the parsha, not Shmini Atzeres
            kind, val = u.c.classify(w)
            got = []
            if kind == 'date':
                got = [u.v.cal_day(mo, d) for mo, d in val]
            elif kind == 'holiday':
                got = [u.v.day_sid(d) for d in val]
            got = [s for s in got if s]
            if got:
                out += [s for s in got if s not in out]
                step = n
                break
        i += step
    return out


def title_day_windows(title):
    """The calendar days and holidays a title names, in English or Hebrew, as cal sids: unified's classifier
    (subjects.Classifier.classify, which reads 'Yud Shvat', '22 Shevat', 'VOV TISHREI', 'Lag BaOmer', 'Pesach Sheini',
    'Chof Ches Sivan') on each run of 1-4 words, the longest first, after DAY_SPELLING; Tzom Gedalia is cal:01-03.
    A day of the month (`date`) or a named holiday only, never a month alone, never a run that is also a parsha's name
    or follows 'פרשת' / 'Parshas', and nothing after a ד"ה (the maamar's opening words: 'ד"ה יו"ט של ר"ה' names the
    maamar). [] when there is none. Method `title_day_window`; archive_ids uses it where nothing gave the row a day."""
    u = CR.unified()
    t = u.N.unify_quotes(title or '')
    m = CR.DIBUR_MARK.search(t)
    if m:
        t = t[:m.start()]
    for rx, rep in DAY_SPELLING:
        t = rx.sub(rep, t)
    out = []
    if TZOM_GEDALIA.search(t):
        out.append('cal:01-03')
        t = TZOM_GEDALIA.sub(' ', t)
    for text in (MONTH_PREFIX.sub(r'Be\1', t), MONTH_PREFIX.sub(r'\1', t)):
        for s in _day_windows(text):
            if s not in out:
                out.append(s)
    return out


PARSHA_LEAD = re.compile(r'^(?:parsh[aeo]s|parshat|parashat|parshah?|insights|on|week|ma?a?m[ae]r)$', re.I)
PARSHA_NAMED = re.compile(r'^(?:parsh[aeo]s|parshat|parashat|parshah?)$', re.I)
_PSKEL = {}


def en_skel(text):
    """An English transliteration's consonant skeleton, so the channel's spellings meet unified's ('Braishis' /
    'Bereishis', 'Bichukosai' / 'Bechukosai', 'Titzave' / 'Tetzaveh', 'Ki Sava' / 'Ki Savo'): lower case, letters
    only, sh ch kh tz ts as one sound each, t as s (ת is written both ways), vowels, y, w and a final h dropped."""
    s = re.sub(r'[^a-z]', '', (text or '').lower())
    s = s.replace('sh', 'S').replace('ch', 'X').replace('kh', 'X').replace('tz', 'Z').replace('ts', 'Z')
    s = s.replace('t', 's')
    s = re.sub(r'h$', '', s)
    return re.sub(r'[aeiouyw]', '', s)


def _parsha_skel():
    if not _PSKEL:
        u = CR.unified()
        owners = {}
        for pid, p in u.v.parsha.items():
            for name in [p['en']] + list(p.get('aliases') or []):
                if re.search('[a-z]', name.lower()):
                    owners.setdefault(en_skel(name), set()).add(pid)
        _PSKEL.update({k: next(iter(v)) for k, v in owners.items() if len(v) == 1 and len(k) >= 2})
    return _PSKEL


def bare_parsha(title, explicit=False):
    """[parsha id] a title names by the parsha's name in English where the channel puts it: at the start of the title
    ('Noach, Dor Hafluga', 'Vayechi Yaakov doesn't recognize …') or after 'Parshas', 'Parsha', 'insights', 'on'
    ('Torah insights Vayetzei', 'Insights On Parshas VAYEISHEV'). Read by unified's classifier on 1-2 words, else by
    the words' consonant skeleton (en_skel; of 3 sounds or more, or a word of 6 letters or more: 'Vayeitzei') against
    unified's English names and aliases of the parshiyos. Only one
    parsha, else []. archive_ids uses it in a playlist the hand map marks `title_parsha` (Parsha Insights), where every
    video is on a parsha (method `title_parsha_bare`); with `explicit`, only a name after 'Parshas' / 'Parsha'
    ('Parshas Nitzovim', 'Parshas Bichukosai'), on any row with no parsha (method `title_parsha_word`)."""
    u = CR.unified()
    toks = re.findall(r'[A-Za-z]+(?:[\'\u2019][A-Za-z]+)?', title or '')
    got = set()
    for i in range(len(toks)):
        if explicit and not (i and PARSHA_NAMED.match(toks[i - 1])):
            continue
        if i and not PARSHA_LEAD.match(toks[i - 1]):
            continue
        for n in (2, 1):
            if i + n > len(toks):
                continue
            w = ' '.join(toks[i:i + n])
            ps = u.c.parsha_of(w) or []
            if len(ps) != 1:
                sk = en_skel(w)
                k = _parsha_skel().get(sk) if len(sk) >= 3 or len(w) >= 6 else None
                ps = [k] if k else []
            if len(ps) == 1:
                got.add(ps[0])
                break
    return sorted(got) if len(got) == 1 else []


LS_VOL_EN = re.compile(r'\b(?:chelek|celek|cheilek|chek|check|vol(?:ume)?\.?)\s*#?\s*(\d{1,2})(?!\d)'
                       r'|\blikk?u?tei\s+sic?h(?:os|es|ot|ois)\s+(\d{1,2})(?!\d)', re.I)
LS_SICHA_EN = re.compile(r'\bsicha\s*#?\s*(\d{1,2})(?!\d)', re.I)
LS_WORDS_BEFORE_VOL = 3


LS_SHIUR = re.compile(r'^\s*,?\s*(?:שיעור)\s+[א-ת]{1,2}(?![א-ת])')


def ls_volume_sicha(title, parsha_names=(), is_ls=False):
    """(volume, sicha number) of a Likkutei Sichos class, either None. Hebrew: chasidut's ls_title (the first 'חלק n'
    after the alias is the volume, 'שיחה n' the sicha), kept only when the volume is plainly one: a sicha number is
    given, a second 'חלק' follows (the class's part), or at most LS_WORDS_BEFORE_VOL words stand between the alias
    and the volume ('לקוטי שיחות פרשת אחרי חלק ג'); 'ליקוטי שיחות שבועות בנושא הקשר בין משה רבינו ... חלק ב'' is the
    class's part 2, not volume 2. English: 'Chelek 14', 'Vol 10', 'Likkutei Sichos 16 …' (also the channel's typo
    'check 10') is the volume, 'Sicha 1' or the row's parsha followed by a number ('Nitzavim 2', "Va'eira 2": one of
    `parsha_names` by its consonant skeleton, en_skel) the sicha. Since 2026-12-22 a 'חלק n' right before the class's own
    'שיעור m' is the volume ('… פורים חלק ז' שיעור א''), and with `is_ls` (a row its playlist files under Likkutei Sichos)
    a title that names no work is read the same way where it gives a second 'חלק', a sicha or a שיעור ('ח"י אלול … חלק
    כ"ד חלק א''). Method `ls_title`."""
    u = CR.unified()
    if is_ls and HEBREW_LETTER.search(title or '') and not CR.LS_ALIAS.search(u.N.unify_quotes(title)) \
            and not any(x.startswith('work:') for x in CR.title_sids(title)):
        t2 = 'לקוטי שיחות ' + title
        v2, n2, p2 = CR.ls_title(t2)
        t3 = u.N.unify_quotes(u.N.strip_marks(t2)).replace('"', '').replace("'", '')
        c2 = CR.LS_CHELEK.search(t3)
        if v2 and (n2 or p2 or LS_SHIUR.match(t3[c2.end():])):
            title = t2
    vol, num, part = CR.ls_title(title)
    if vol:
        t = u.N.unify_quotes(u.N.strip_marks(title or '')).replace('"', '').replace("'", '')
        m = CR.LS_ALIAS.search(u.N.unify_quotes(title or '')) or CR.LS_ALIAS.search(t)
        rest = t[m.start():] if m else t
        a = CR.LS_ALIAS.match(rest)
        c = CR.LS_CHELEK.search(rest)
        between = len(rest[a.end() if a else 0:c.start()].split()) if c else 99
        if num or part or between <= LS_WORDS_BEFORE_VOL or c and LS_SHIUR.match(rest[c.end():]):
            return vol, num
        return None, None
    m = LS_VOL_EN.search(title or '')
    if not m:
        return None, None
    vol = int(m.group(1) or m.group(2))
    if not 1 <= vol <= 39:
        return None, None
    s = LS_SICHA_EN.search(title or '')
    num = int(s.group(1)) if s else None
    if num is None and parsha_names:
        want = {en_skel(x) for x in parsha_names}
        toks = re.findall(r"[A-Za-z]+(?:['\u2019][A-Za-z]+)?|\d+|#", title or '')
        for i, tk in enumerate(toks):
            if not (tk.isdigit() and len(tk) == 1) or i == 0:
                continue
            j = i - 1 if toks[i - 1] != '#' else i - 2
            if j >= 0 and (en_skel(toks[j]) in want or j >= 1 and en_skel(toks[j - 1] + toks[j]) in want):
                num = int(tk)
                break
    return vol, (num if num and 1 <= num <= 9 else None)


# the Hebrew opening of a maamar an English title names, for maamar classes the channel titles in English. Each is
# checked against unified's pieces of the row's Rebbe and year (archive_place.Placer); one that names no piece places
# nothing. Add a spelling when a title is found that misses.
EN_DIBUR = (
    (re.compile(r'\b[bv][ao]si\s*l[\'\u2019]?\s*[ei]?\s*gani\b', re.I), 'באתי לגני'),
    (re.compile(r'\bv[e\']?\s*ata\s+t[ei]?tzaveh\b', re.I), 'ואתה תצוה'),
    (re.compile(r'\bki\s+tisa\b', re.I), 'כי תשא'),
    (re.compile(r'\bv[\'e]?\s*kib[ei]l\s+hayehudim\b', re.I), 'וקבל היהודים'),
    (re.compile(r'\bani\s+l[e\']?\s*dodi\b', re.I), 'אני לדודי'),
    (re.compile(r'\bkumi\s+ori\b', re.I), 'קומי אורי'),
    (re.compile(r'\bzeh?\s+hayom\b', re.I), 'זה היום'),
    (re.compile(r'\btiku\s+ba\s*chodesh\b', re.I), 'תקעו בחודש'),
    (re.compile(r'\bnasata\s+li\s*y[ie]rei[e]?cha\b', re.I), 'נתת ליראיך'),
    (re.compile(r'\bva\s*\'?\s*avaditem\b', re.I), 'ועבדתם את'),
    (re.compile(r'\breishis\s+goyim\b', re.I), 'ראשית גוים'),
    (re.compile(r'\bv[i\']?\s*at+a\s+yigdal\b', re.I), 'ועתה יגדל'),
    (re.compile(r'\bzachor\b', re.I), 'זכור את'),
)


def en_dibur(title):
    """The Hebrew opening words (EN_DIBUR) of the maamar an English title names ('Mamer Basi Ligani 5723' -> 'באתי
    לגני'), or ''. Method `dibur_title_en` where it places a row on an existing piece."""
    for rx, he in EN_DIBUR:
        if rx.search(title or ''):
            return he
    return ''


# a work named in words unified's title classifier does not read (2026-12-21, reb-noson.md gap 4): 'ספר של בינונים' is
# the name the Alter Rebbe gave Likkutei Amarim (Tanya part 1)
WORK_ALIASES = ((re.compile(r'(?<![א-ת])ספר\s+של\s+בינונים(?![א-ת])|\bsefer\s+shel\s+beinonim\b', re.I),
                 'work:tanya/likkutei_amarim', 'לקוטי אמרים'),
                (re.compile(r'(?<![א-ת])לקוטי\s+אומרים(?![א-ת])'), 'work:tanya/likkutei_amarim', 'לקוטי אמרים'))


def work_alias(title):
    """[(work sid, the title with the alias in the work's own name)] for each WORK_ALIASES name of a work in the title:
    'ספר של בינונים' (the Tanya's own name for Likkutei Amarim, its first part: 'ספר של בינונים פרק ז') and the
    spelling 'לקוטי אומרים'. The rewritten title lets the classifier read the chapter ('לקוטי אמרים פרק ז' -> sec
    tanya/likkutei_amarim:7). Method `title_work_alias`."""
    out = []
    for rx, w, name in WORK_ALIASES:
        if rx.search(title or ''):
            out.append((w, rx.sub(name, title)))
    return out


NAME_FILLER = {'הרב', 'ר', 'רבי', 'מהרב', 'עם', 'שליטא', 'שיחי', 'שי', 'הרהח', 'הגהח', 'rabbi', 'reb', 'r', 'rav',
               'harav', 'by', 'with', 'from'}


TITLE_WORDS = {'הרב', 'ר', 'מהרב', 'rabbi', 'reb', 'r', 'rav', 'harav', 'by'}


def name_less_speaker(title, person, variants, matches):
    """A playlist title without the words that name its teacher ('Basi Legani 5726, Rabbi Yossi Paltiel' -> 'Basi
    Legani 5726'; 'זכירת ומחיית עמלק בתורת החסידות, הרב יוסף קליין' -> 'זכירת ומחיית עמלק בתורת החסידות'). A run of
    up to 7 words is the teacher's name when the name rule (rules.matches, `variants`) finds the playlist's teacher
    `person` in it and nobody else, and every other word of the run is a title or honorific (NAME_FILLER); or when it
    is a title ('הרב', 'Rabbi', 'By') and one word that is the last word of one of that teacher's names in `variants`
    ('הרב פרקש', 'Rabbi Jacobson', 'Rabbi Kaplen' by its consonant skeleton). The runs are removed with the separator
    before them; a year stays. Returns '' when nothing was removed, nothing would be left, or the rest still names a
    teacher (a series of two teachers keeps both names). Method
    `playlist_title_less_speaker`."""
    norm, enorm = load_own_rules().norm, load_own_rules().enorm
    t = title or ''
    spans = [(m.start(), m.end()) for m in re.finditer(r'\S+', t)]
    sur_he = {k.split()[-1] for k, w in variants.items() if w == person and not re.search('[a-z]', k)}
    sur_en = {en_skel(k.split()[-1]) for k, w in variants.items() if w == person and re.search('[a-z]', k)}

    def pure(a, b):
        text = t[spans[a][0]:spans[b - 1][1]]
        if b - a == 2:
            w0, w1 = text.split()
            if norm(w0).strip() in TITLE_WORDS and norm(w1).strip() in sur_he or \
                    enorm(w0).strip() in TITLE_WORDS and len(en_skel(w1)) >= 3 and en_skel(w1) in sur_en:
                return True
        texts, ms = matches(text, variants)
        if not ms or {m[3] for m in ms} != {person}:
            return False
        for sc in ('he', 'en'):
            rest = texts[sc].split()
            for _sc, s0, e0, _w in ms:
                if _sc == sc:
                    for w in texts[sc][s0:e0].split():
                        if w in rest:
                            rest.remove(w)
            if any(w not in NAME_FILLER for w in rest):
                return False
        return True
    cut, i = [], 0
    while i < len(spans):
        best = None
        for j in range(min(len(spans), i + 7), i, -1):
            if pure(i, j):
                best = j
                break
        if best:
            cut.append((spans[i][0], spans[best - 1][1]))
            i = best
        else:
            i += 1
    if not cut:
        return ''
    out, last = '', 0
    for a, b in cut:
        out += t[last:a]
        last = b
    out += t[last:]
    out = re.sub(r'\s*([,|\-\u2013\u2014])\s*(?=[,|\-\u2013\u2014]|$)', '', out)
    out = re.sub(r'^\s*[,|\-\u2013\u2014]\s*', '', out)
    out = re.sub(r'\s{2,}', ' ', out).strip(' ,|-\u2013\u2014')
    if not out or out == t.strip() or matches(out, variants)[1]:
        return ''       # nothing cut, nothing left, or another teacher still named ('היום יום - הרב לייבל אלטיין - …')
    return out


# ---------------------------------------------------------------- data gaps of the mini-site replan (2026-12-22)

# ---- course

# the class's own part marker: the last 'חלק n' (chasidut's chelek_part), else PART_WORD / PART_HASH / PART_SHIUR
STEM_TAIL = re.compile(r'[\s,|\-\u2013\u2014.:(#]+$')


def _part_head(title):
    """(the title with its quotes and marks gone, where its part marker starts there, the head as written) or None."""
    u = CR.unified()
    raw = u.N.unify_quotes(u.N.strip_marks(title or ''))
    keep = [i for i, c in enumerate(raw) if c not in '"\'\u2019']
    t = ''.join(raw[i] for i in keep)
    at = None
    for m in CR.CHELEK.finditer(t):
        if not CR.NOT_PART_BEFORE.search(t[:m.start()]):
            at = m.start()
    if at is None:
        at = min((m.start() for rx in (PART_WORD, PART_HASH, PART_SHIUR) for m in rx.finditer(t)), default=None)
    return None if at is None else (t[:at], STEM_TAIL.sub('', re.sub(r'\s+', ' ', raw[:keep[at]])).strip())


def part_name(title):
    """A numbered run's name: the title before the part marker, as written."""
    got = _part_head(title)
    return got[1] if got else ''


def part_stem(title):
    """What a numbered class is a part of: the title's words before its part marker ('לימוד התורה -  לא לבטל תורה חלק
    ג' שנת תש"פ' -> 'לימוד התורה לא לבטל תורה'; 'Kapital 121, Class Two By …' -> 'kapital 121'), quotes, marks and
    separators removed, lower case; '' when there is no marker or fewer than two words stand before it."""
    got = _part_head(title)
    if not got:
        return ''
    words = re.sub(r'[^\w\u05d0-\u05ea]+', ' ', STEM_TAIL.sub('', got[0])).lower().split()
    return ' '.join(words) if len(words) >= 2 else ''


def stem_runs(rows, titles):
    """{row key: (stem, run)}: the numbered runs of one speaker's titles, for the courses the subjects do not give. Rows
    of one speaker with one part_stem and a part number are a run when they carry two part numbers or more. In upload
    order a part number that comes again more than STEM_GAP_DAYS after its last class starts the next run (the course
    taught again), numbered from 1. `rows`: archive_ids rows; `titles`: {key: title}."""
    by = {}
    for r in rows:
        if r['part_no'] and r['unified_speaker_id'] is not None:
            st = part_stem(titles[r['key']])
            if st:
                by.setdefault((r['unified_speaker_id'], st), []).append(r)
    out = {}
    for (_spk, st), mem in by.items():
        runs, seen = [[]], {}
        for r in sorted(mem, key=lambda r: (r['date_ceiling'] or '', r['key'])):
            d = datetime.date.fromisoformat(r['date_ceiling'])
            last = seen.get(r['part_no'])
            if last and (d - last).days > STEM_GAP_DAYS:
                runs.append([])
                seen = {}
            runs[-1].append(r)
            seen[r['part_no']] = d
        for i, run in enumerate(runs, 1):
            if len({r['part_no'] for r in run}) >= 2:
                for r in run:
                    out[r['key']] = (st, i)
    return out


def ls_part(title, vol):
    """The class's part in a Likkutei Sichos title whose last 'חלק n' is the volume `vol`: another 'חלק n' of the title
    ('השגחת פרטית בתורת החסידות חלק א - לקוטי שיחות פרשת וישלח חלק ל' -> 1), else None ('לקוטי שיחות חלק ט"ז פרשת בשלח':
    the volume alone). The same number twice ('חלק ו\' פרשת יתרו שיחה ב\' חלק ו') is the volume and the part."""
    u = CR.unified()
    t = u.N.unify_quotes(u.N.strip_marks(title or '')).replace('"', '').replace("'", '')
    ns = [int(x) if x.isdigit() else u.N.gem(x) for x in CR.CHELEK.findall(t)]
    if ns.count(vol) > 1:
        return vol
    return next((n for n in ns if n and n != vol), None)


DAILY_LIFE = re.compile(r'חיי\s+היום\s+יום')            # 'בחיי היום יום': daily life, not the sefer Hayom Yom
OWN_YEAR_5710 = re.compile(r'(?<![א-ת])ה?שי"?ת(?![א-ת])')     # 'באתי לגני השי"ת': 5710, not a year the classifier reads


def maamar_words(title):
    """A title's words as unified's piece slugs write them: Hebrew letters only, no quotes or marks."""
    u = CR.unified()
    return re.findall('[א-ת]+', re.sub('["\'`]', '', u.N.unify_quotes(u.N.strip_marks(title or ''))))


def maamar_by_words(title, years, pieces):
    """The maamar whose opening words stand in the title of a class on a maamar of a known year, for a title with no ד"ה
    ('מאמר באתי לגני תשכ"ב', 'פדה בשלום תשל"ט') or with more words around them ('ד"ה וידבר וגו\' זאת חוקת התורה תשכ"ט'):
    `pieces` {year: [(sid, its opening words)]} are unified's, by the Rebbe and year in their sid. The first three words
    of the opening (all, when it has two) stand together in the title; exactly one piece of the row's years fits, else
    None. Not when the title gives another year (השי"ת)."""
    ws = maamar_words(title)
    if OWN_YEAR_5710.search(CR.unified().N.unify_quotes(title or '')) and years != [5710]:
        return None
    hit = {sid for y in years for sid, pw in pieces.get(y, ())
           if len(pw) >= 2 and any(ws[i:i + min(len(pw), 3)] == pw[:3] for i in range(len(ws)))}
    return hit.pop() if len(hit) == 1 else None


REBBE_YEAR_PIECE = re.compile(r'piece:(?:rebbe|rayatz|rashab|maharash|tzemach_tzedek|admur_haemtzai|admur_hazaken):(\d{4}):(.+)$')


def pieces_by_year(known):
    """{year: [(sid, opening words)]} of the pieces filed under a Rebbe and a year, for maamar_by_words."""
    out = {}
    for s in sorted(known):
        m = REBBE_YEAR_PIECE.match(s)
        if m:
            out.setdefault(int(m.group(1)), []).append((s, [w for w in m.group(2).split('_') if w]))
    return out


STEM_GAP_DAYS = 120
# sefarim of separate sichos and maamarim: a run of numbered classes on one is the course, and the rest are one course
# only in the teacher's own playlist (the channel's general 'לקוטי שיחות' playlist holds every teacher's)
ANTHOLOGIES = {f'work:{w}' for w in ('likkutei_sichos', 'sefer_hasichos', 'torah_or', 'likkutei_torah', 'or_hatorah',
                                     'sefer_hamaamarim', 'sefer_hamaamarim_melukat', 'toras_menachem',
                                     'sefer_hasichos_rayatz', 'sefer_hamaamarim_maharash', 'sefer_hamaamarim_rashab',
                                     'sefer_hamaamarim_rayatz', 'sefer_hamaamarim_rebbe')}
DAILY_WORKS = ('work:hayom_yom',)      # a daily class by date is no course: its days are its order


def course_key(r, series, stem, base):
    """(course_key, method) of a channel row, or ('', ''). A row of a pass is in the pass's course (`pass`, key
    `pass:<pass_key>`: chasidut's pass_course). Then chasidut's rule (`base`: archive_ids.course_key_of's answer: `piece`, `section`, `event`, `work_year`). Then, for a row it leaves, the
    channel's own taxonomy, by unified courses.py's keys:
      series_section  its playlist is on one section of a work (`shape` section): `c:<section>`
      series_work     its playlist is a course (`shape` course: one teacher's playlist on a sefer): the row's deepest
                      work, `w:<work>:`, the key unified gives a speaker's undated classes of a sefer, so it joins his
                      HM or otzer course on it
                      (for the ANTHOLOGIES, sefarim of separate sichos and maamarim, only after `stem` and only in the
                      teacher's own playlist)
      stem            it is in a numbered run of the speaker's titles (stem_runs): `t:<stem>`, with `|<run>` from the
                      second run on
      series          its playlist is a course but the row has no one work: `s:yt:<series_key>`
    No course for a daily class (DAILY_WORKS), a speaker-less row or genre:ideas."""
    if set(DAILY_WORKS) & set(r['work']):
        return '', ''
    if r['pass_key']:
        return f'pass:{r["pass_key"]}', 'pass'
    if base[0]:
        return base
    if r['unified_speaker_id'] is None or 'genre:ideas' in r['genre']:
        return '', ''
    shape = (series or {}).get('shape')
    if shape == 'section':
        secs = [s for s in series['sids'] if s.startswith('sec:')]
        if len(secs) == 1 and secs[0] in r['section']:
            return f'c:{secs[0]}', 'series_section'
    ws = [x for x in r['work'] if not any(o != x and o.startswith(x + '/') for o in r['work'])]
    run = (f't:{stem[0]}' + (f'|{stem[1]}' if stem[1] > 1 else ''), 'stem') if stem else None
    if shape == 'course' and len(ws) == 1:
        if ws[0] not in ANTHOLOGIES:
            return f'w:{ws[0]}:', 'series_work'
        if run or r['series_method'].startswith('playlist_own_speaker'):
            return run or (f'w:{ws[0]}:', 'series_work')
        return '', ''
    if run:
        return run
    if shape == 'course':
        return f's:yt:{r["series_key"]}', 'series'
    return '', ''


# ---- the sefer

# (the playlist's work, the work the title opens with): the title's wins. Beside these, two parts of one work (Tanya's
# Igeres HaKodesh in a Likkutei Amarim playlist)
TITLE_WINS = {('likkutei_sichos', 'sefer_hasichos'), ('likkutei_torah', 'torah_or'), ('torah_or', 'likkutei_torah')}


def title_work_wins(own, named, title):
    """The work id a title names that replaces its playlist's, or None. `own`: the playlists' work ids, `named`: the
    title's. One work each, different, and either two parts of one work ('אגרת הקודש סימן י"ג' in the playlist
    'לקוטי אמרים תניא') or a TITLE_WINS pair the title opens with ('ספר השיחות פרשת שלח' in 'לקוטי שיחות'). Any other
    pair keeps the playlist's (Hemshech Samach-Vav over 'ספר המאמרים המשך תרס"ו'; Hayom Yom over the custom it is on)."""
    own = [w for w in own if not any(o != w and o.startswith(w + '/') for o in own)]
    if len(own) != 1 or len(named) != 1:
        return None
    a, b = own[0], next(iter(named))
    if a == b:
        return None
    if '/' in a and '/' in b and a.rsplit('/', 1)[0] == b.rsplit('/', 1)[0]:
        return b
    if (a, b) in TITLE_WINS:
        head = CR.unified().N.norm(title or '').split()[:2]
        if CR.unified().c.work_of(' '.join(head)) and CR.unified().c.work_of(' '.join(head))[0] == b:
            return b
    return None


SEFER_YEAR = re.compile(r'ספר\s+המאמרים\s+(?:של\s+|שנת\s+)?(\S+)|(?<![א-ת])המשך\s+(?:ספר\s+המאמרים\s+)?(\S+)')


def sefer_year(title):
    """The year of the sefer a title names right after 'ספר המאמרים' or 'המשך' ('ספר המאמרים תרצ"ו ד"ה לך אמר לבי',
    'המשך רנ"ט'), 5500-5752; else None. The class's year ('שנת תשפ"ג') comes elsewhere in the title. Method
    `title_sefer_year`."""
    u = CR.unified()
    for m in SEFER_YEAR.finditer(u.N.unify_quotes(u.N.strip_marks(title or ''))):
        tok = (m.group(1) or m.group(2)).strip(' ,.-')
        ys = [y for y in u.S.years_in(tok) if y <= LATE_YEAR]
        if len(ys) == 1:
            return ys[0]
    return None


HADRAN = re.compile(r'(?<![א-ת])ה?הדרן\s+(?:על\s+(?:ה?רמב["\u05f4]?ם|ה?ש["\u05f4]?ס)|(?:ה?)תש\S+)'
                    r'|\bhadr[ae]n\s+(?:by\s+the\s+(?:lubavitcher\s+)?rebbe|on\s+the\s+rambam)', re.I)


def hadran(title, years):
    """Whether a title is a class on one of the Rebbe's hadranim (work:hadranim): 'הדרן על הרמב"ם' / 'על הש"ס' /
    'הדרן תשל"ה', or 'Hadran by the … Rebbe', and the hadran's year on the row (`years`, 5711-5752) or 'Rebbe' in the
    words. A speaker's own hadran on a tractate ('Hadran on Mesechta Eiruvin') is not. Method `title_hadran`."""
    m = HADRAN.search(CR.unified().N.unify_quotes(title or ''))
    return bool(m) and (any(5711 <= y <= LATE_YEAR for y in years) or 'rebbe' in m.group(0).lower())


# ---- the parsha, in Hebrew

HE_PARSHA_WORD = re.compile(r'(?<![א-ת])(?:[ולבהמש]?(?:פרשת|פרשה|פרשיות)|ש["\u05f4]פ|(שבת))\s+')
HE_TOKEN = re.compile('[א-ת]+')
# names of a parsha that are common words: read only after 'פרשת' / 'ש"פ'
COMMON_PARSHA = {'שמות', 'צו', 'נשא', 'שלח', 'דברים', 'במדבר', 'אמור', 'ראה', 'עקב', 'בא', 'תרומה', 'משפטים', 'שופטים',
                 'קדושים', 'תצא', 'תבוא', 'שמיני', 'פרה', 'ברכה', 'קרח', 'פנחס', 'חוקת', 'חקת', 'מסעי', 'מטות', 'יתרו',
                 'וילך'}
BEFORE_NAME = {'הרב', 'ר', 'רבי', 'מהרב', 'והרב'}


def _parsha_at(toks, i):
    """([parsha ids], words used) of the parsha named at toks[i:], the longest of 3, 2, 1 words; ([], 0)."""
    u = CR.unified()
    for n in (3, 2, 1):
        if i + n <= len(toks):
            ps = u.c.parsha_of(' '.join(toks[i:i + n]))
            if ps:
                return list(ps), n
    return [], 0


def he_parsha(title, bare=False):
    """[parsha id] the one parsha (or the one pair read together) a title names in Hebrew: after 'פרשת' (also 'לפרשת',
    'בפרשת'), 'ש"פ' or 'שבת' ('שיעור מיוחד לפרשת וישב בנושא …', 'שבת בשלח שבת שירה'), wherever it stands: unified's
    title classifier reads it only in its own forms. With `bare` (a row of a weekly-parsha playlist, archive_map
    `title_parsha`), else a parsha's name standing alone ('די גרויסקייט פון ויצא', 'ד"ה ויהיו חיי שרה תשי"ב'), never a name
    that is also a common word (COMMON_PARSHA) and never after 'הרב' / 'ר''. Two different parshiyos give none.
    Methods `title_parsha_word`, `title_parsha_bare`."""
    u = CR.unified()
    t = u.N.unify_quotes(u.N.strip_marks(title or ''))
    got = []
    for m in HE_PARSHA_WORD.finditer(t):
        toks = HE_TOKEN.findall(t[m.end():m.end() + 60].replace('"', '').replace("'", ''))
        if not toks or m.group(1) and toks[0] in COMMON_PARSHA:
            continue
        ps, _n = _parsha_at(toks, 0)
        if ps and ps not in got:
            got.append(ps)
    if not got and bare:
        toks = HE_TOKEN.findall(t.replace('"', '').replace("'", ''))
        i = 0
        while i < len(toks):
            ps, n = _parsha_at(toks, i)
            if ps and not (toks[i] in COMMON_PARSHA and (n == 1 or len(toks[i + 1]) == 1)) and not (i and toks[i - 1] in BEFORE_NAME):
                if ps not in got:
                    got.append(ps)
                i += n
            else:
                i += 1
    return got[0] if len(got) == 1 else []


# ---- the speaker

HONORIFIC = re.compile(r"(?<![א-ת])(?:שיחי(?:ה)?['\u05f3]?|שליט[\"\u05f4]?א|שי['\u05f3])(?![א-ת])")
LEAD_HE = re.compile(r'(?<![א-ת])(?:הרה[\"\u05f4]?[חגת]|הגה[\"\u05f4]?[חצ]|הרב\s+הראשי)(?![א-ת])\s*(?:והרה[\"\u05f4]?ח\s*)?')
LEAD_EN = re.compile(r"\b(?:(?:Rabbis?|Rabi|Rav|Reb|Harav|R\.?)\s+|R['\u2019]\s*|(By)\s+(?!R))((?:[A-Za-z][A-Za-z'\u2019.\-]*\s*){1,5})", re.I)
# a name after one of these words is what the title is about, not who speaks
SUBJECT_HE = re.compile(r'(?:(?<![א-ת])(?:של|על|אודות|לדמותו של|נשמת|מאחרי)\s+|לע["\u05f4]נ\s+)$')
# but a class, talk or farbrengen of his is his ('שיעור של הרב מנדל ווכטר', 'שיעור יומי מהרב מנדל ווכטר')
CREDIT_HE = re.compile(r'(?<![א-ת])(?:ה?שיעור|ה?התוועדות|נאום|דרשה|שיחה)(?:\s+(?:של|יומי|מיוחד|שבועי|מיוחד\s+מהספרן))?\s+$')
SUBJECT_EN = re.compile(r'\b(?:of|about|nishmas|for|on)\s+$', re.I)
EN_FIRST_ALIAS = [{'shulem', 'sholom', 'shalom', 'shlom'}, {'aharon', 'ahron', 'aaron', 'ahren', 'aron'}]
# spellings no rule reaches, each checked on its rows: name (Hebrew, or English in enorm form) -> speaker
SPEAKER_HAND = {
    'סימון גייקובסון': (10028, "ג'ייקובסון is the channel's own spelling of Jacobson (R' Yossi: rules.ALIASES)"),
    'משה קוטלרסקי': (10076, 'Kotlarsky; the channel elsewhere swaps two letters (קוטרלסקי, rules.NEW_SPEAKERS 76)'),
    'נחמן וילהלם': (10040, "R' Nachman Yosef (rules.NEW_SPEAKERS 40), who has the channel's other videos; נחמן דוד (173) is always "
                    'named in full'),
    'chaim yehuda krinaky': (10054, 'Krinsky with an a for the s; the channel writes חיים יהודה קרינסקי'),
    'yosef yitzhak jacobson': (23, "YY Jacobson's full name, as יוסף יצחק ג'ייקובסון (rules.ALIASES)"),
    'shlomo zarci': (86, 'Zarchi with the h lost'),
    'yosef chaim kanter': (10023, "Yosef Chaim Kantor (rules.NEW_SPEAKERS 23)"),
}
# several speakers by the title's own words, one of them perhaps with no title ('עם יוסף גרינבערג, הרב מאיר אשכנזי')
# one name, two archive speakers, and the owner's word on which one the channel means: (Hebrew first name and surname by
# archive_rules' folds, English by en_name_fold) -> speaker. Its own method (`title_name_owner`), so each can be reviewed.
OWNER_NAMES = (
    (('אפרים', 'פיקארסקי'), ('ephraim', 'piekarski'), 70, "2026-12-22: of the two R' Ephraim Piekarskis (14 Crown Heights, 70 "
     "Morristown) the channel's 25 videos to date that name one in the title are all the younger's, of Morristown"),
)
# single videos (video id): the speaker a person decided, or None for nobody, over every rule (`video_map`)
VIDEO_SPEAKERS = {
    'b98rtyQQMKs': (14, "owner, 2026-12-22: the older R' Ephraim Piekarski (Crown Heights); the same recording as HM 3565"),
    'Je2gPgf6kns': (59, "owner, 2026-12-22: R' Shlomo Kaplan, as its description says (the playlist rule gave Reb Yoel Kahn)"),
    'HpRExuBEgXg': (64, "2026-12-22: the title only quotes Reb Yoel Kahn; the description names R' Manis Friedman in Hebrew and "
                       'English'),
    'jiugkF4nTeQ': (None, "2026-12-22: the title names R' Peretz Mochkin meeting President Shazar, the description R' Berel "
                         'Lazar on another subject: one of the two is not of this video'),
    'kEp4vmzo0KQ': (82, "2026-12-22: 'סיפור הקשר של הסופר … עם הרב חנוך גליצנשטיין מהרב מנדל ווכטר': a story about one, told by the "
                         'other'),
    'bPy0S24EB68': (10051, "2026-12-22: 'סדר ניגונים וביאוריהם - ע\"י הרה\"ח ר' מ\"מ שי' איטצינגער בליווי תזמורת …': his, with two "
                           'musicians; the initials hide his name from the rules'),
    # 2026-12-30, titles whose other name is the subject, the translator or a song's composer
    'RJlCv4MMdbk': (58, "the title's R' Shlomo Chaim Kesselman is whose guidance it is; the description: excerpts from R' Chaim "
                        'Shalom Deitsch'),
    'Val-vm4ruQE': (None, "a panel; the description says it is Rabbi Klein's part, a name two people have"),
    'Xvy6Qli7guc': (23, "R' YY Jacobson on what the Rebbe told R' Adin Even-Yisrael"),
    '6Wc0qV6yIP4': (42, "a story about R' Yosef Wineberg, told by R' Yosef Paltiel"),
    'O5LC58BK8D4': (42, "R' Yossi Paltiel on Reb Yoel Kahn"),
    'GYqLYw3X1_I': (10052, "R' Chaim Dalfin on Reb Yoel Kahn"),
    '0MXPuW589CU': (10052, "R' Chaim Dalfin on Reb Yoel Kahn"),
    'iD5pAS-uWDY': (10052, "R' Chaim Dalfin on Reb Yoel Kahn"),
    'pR-0NZKaGUk': (10219, "an interview with R' Ben Tzion Korf about R' Pinye Korf"),
    'JRCNfVUR50M': (10247, "an interview with R' Sholom Ber Gurary about R' Moshe Gurary"),
    'q14jlTCgudU': (10247, "an interview with R' Sholom Ber Gurary about R' Moshe Gurary"),
    '1I5hUZFozU8': (10001, "R' Yaakov Winner's Thought for the Week, on words of Reb Yoel Kahn"),
    'mlGvpBxlLFg': (10266, "a conversation with R' Gershon Mendel Garelik; R' Moshe Meizlish only asks"),
    'fxet9DQO6ok': (10083, "'Rabbi Yossi & Mendel Groner': two brothers, one surname (VIDEO_CO)"),
    '6s0LSfkGaSA': (30018, "'האחים בערל והלל זלצמן': two brothers, one surname (VIDEO_CO)"),
    'fpMsEAhwj58': (74, "R' Shalom Ber Levine on R' Lipa Dubrawsky"),
    'mFmvT0rH6NY': (10170, "an interview with R' Aharon Dalfin about R' Chaim Serebryanski"),
    'pXoaer1B3ps': (None, "stories of R' Pinye Korf; nobody says who tells them"),
    'BG2VogGbriM': (None, "a farbrengen in memory of R' Moshe Kotlarsky, by many people"),
}
# the other speakers of a VIDEO_SPEAKERS video (`co_speakers`)
VIDEO_CO = {'fxet9DQO6ok': [10013], '6s0LSfkGaSA': [10101]}
MANY_SPEAKERS = re.compile(r'\bspeakers\b|הנואמים|נואמים|(?<![א-ת])עם\s+(?!ה?רב|ר\')[א-ת]+\s+[א-ת]+,\s*הרב', re.I)
EN_SKIP = {'the', 'rebbe', 'lubavitcher', 'chabad'}


def en_name_fold(word):
    """An English name word's sound: lower case, sh / sch, ch / kh, ph as one sound, c, q and ck as k, z and tz as one,
    doubled letters once, vowels, y, w and h dropped ('Gourarie', 'Gurary' -> 'gr'; 'Shorr', 'Shor' -> 'Sr'; 'Klyne',
    'Klein' -> 'kln')."""
    s = re.sub('[^a-z]', '', (word or '').lower())
    for i, grp in enumerate(EN_FIRST_ALIAS):
        if s in grp:
            return f'#{i}'
    for a, b in (('sch', 'S'), ('sh', 'S'), ('ch', 'X'), ('kh', 'X'), ('ph', 'f'), ('ck', 'k'), ('c', 'k'), ('q', 'k'),
                 ('tz', 'z')):
        s = s.replace(a, b)
    initials = s if len(s) == 2 and s[0] == s[1] else ''      # 'YY'
    s = re.sub('[aeiouywh]', '', s) or initials
    return re.sub(r'(.)\1+', r'\1', s)


class TitleSpeakers:
    """The archive speaker a title (else a description) names in a spelling the channel's own rule (rules.py) does not
    know, for the videos it leaves with nobody. Hebrew names by chasidut's matcher (archive_rules.SpeakerNames: spelling
    skeletons, first names that agree, short forms), English ones by en_name_fold against the speakers' English names.

    find(text) -> (speaker_id or None, method, [names left unmatched], why). A speaker is given only when
      - the text credits exactly one person: every name after 'הרב' / 'Rabbi' counts, known or not, so an evening of two
        speakers has none; Hebrew and English names of one speaker are one person; a name the title is about
        ('השלושים של הרב יואל כהן', 'Shloshim Of Reb Yoel Kahn', 'סיפורים על הרב …') is left out when another name
        remains, and gives nobody when none does;
      - the name has a first name and a surname (a bare surname fits several people), and fits one speaker;
      - the text is no panel.
    `text2` (the description) is read when the text names nobody, or gives only a surname that the description's one
    speaker has.
    A bare Hebrew surname is matched only as the channel itself uses it (`title_surname_channel`): `credited`
    ([(title, speaker id)] of the videos a teacher's own playlist credits) gives the surname alone at least
    SURNAME_MIN times and always for one speaker ('הרב פרקש': 136 of 136 R' Asher Farkash, though the archive has two more
    Farkashes, whom the channel names in full).
    Methods: title_name_hand (SPEAKER_HAND too), title_speaker_name, title_name_normalised, title_first_name_alias (chasidut's), and
    title_name_en; with desc_ for title_ when the description gave it. `why`: none, several_names, several_speakers,
    unknown, surname_only, subject, panel."""

    SURNAME_MIN = 20

    def __init__(self, speakers, texts=(), credited=()):
        self.rules = load_own_rules()
        self.variants = self.rules.speaker_variants(speakers)
        corpus = {n for t in texts for n, end in CR.title_speaker_spans(self.clean(t)) if end}
        self.he = CR.SpeakerNames(speakers, corpus)
        self.folds, self.surs = {}, {}      # speaker -> the folds of his names' words, and of his surnames, both scripts
        for sid, ws in self.he.exact:
            self.surs.setdefault(sid, set()).add(CR.name_fold(ws[-1]))
            self.folds.setdefault(sid, set()).update(f for w in ws for f in (CR.name_fold(w), CR.first_fold(w)))
        self.en = {}
        names = [(s['speaker_id'], s['name_en']) for s in speakers if s.get('name_en') and s.get('is_person') is not False]
        names += [(sid, k) for k, sid in self.rules.ALIASES_EN.items()]
        for sid, name in names:
            ws = self.en_words(re.sub(r'\([^)]*\)', ' ', name))
            if len(ws) >= 2:
                self.folds.setdefault(sid, set()).update(map(en_name_fold, ws))
                self.surs.setdefault(sid, set()).add(en_name_fold(ws[-1]))
                self.en.setdefault(en_name_fold(ws[-1]), []).append((sid, [en_name_fold(w) for w in ws[:-1]]))

        use = {}
        for t, sid in credited:
            ns = [n for n, _ in CR.title_speaker_spans(self.clean(t))]
            if len(ns) == 1 and len(CR.name_words(ns[0])) == 1:
                use.setdefault(ns[0], []).append(sid)
        self.surnames = {n: v[0] for n, v in use.items() if len(v) >= self.SURNAME_MIN and len(set(v)) == 1}

    @staticmethod
    def clean(text):
        """Honorifics inside a name dropped ('לימא שיחי׳ וילהעלם'), 'הרה"ח' / 'הגה"ח' as 'הרב', a space after a comma."""
        t = CR.unified().N.unify_quotes(text or '')
        t = re.sub(r'([,|&])(?=\S)', r'\1 ', t)
        t = HONORIFIC.sub(' ', t)
        t = re.sub(r'(?<![א-ת])ע"י\s+(?=הר)', '', t)
        return re.sub(r'\s+', ' ', LEAD_HE.sub('הרב ', t)).strip()

    def en_words(self, text):
        ws = [re.sub('[^A-Za-z]', '', w) for w in re.split(r'[\s\-]+', text)]
        return [w for w in ws if w and w.lower() not in self.rules.EN_TITLES]

    def en_match(self, ws):
        """(speaker id or None, words used): the longest run of 2-4 words from the start whose last is one speaker's
        surname by sound and whose first names are all his."""
        for n in (4, 3, 2):
            if len(ws) < n:
                continue
            firsts, sur = [en_name_fold(w) for w in ws[:n - 1]], en_name_fold(ws[n - 1])
            if len(sur) < 2 or not all(firsts):
                continue
            fit = {sid for sid, fs in self.en.get(sur, []) if set(firsts) <= set(fs)}
            if len(fit) == 1:
                return fit.pop(), n
            if fit:
                return None, -n
        return None, 0

    def he_match(self, name):
        """archive_rules.SpeakerNames.match; a three-word name that fits nobody is read again without its last word, which
        may be the title's next word ('זלמן גופין חמשה עשר מנחם אב')."""
        if name in SPEAKER_HAND:
            return SPEAKER_HAND[name][0], 'title_name_hand', [], ''
        ws = CR.name_words(name)
        for (first, sur), _en, sid, _why in OWNER_NAMES:
            if len(ws) >= 2 and CR.name_fold(ws[-1]) == CR.name_fold(sur) and CR.first_fold(first) in map(CR.first_fold, ws[:-1]):
                return sid, 'title_name_owner', [], ''
        got = self.he.match(name)
        ws = name.split()
        if got[0] is None and got[3] == 'none' and len(ws) == 3:
            two = self.he.match(' '.join(ws[:2]))
            if two[0] is not None and two[1] in ('title_speaker_name', 'title_name_normalised'):
                return two
        return got

    def people(self, text):
        """[(name, speaker id or None, method, is the subject, why)] of every name the text gives."""
        t = self.clean(text)
        out = []
        for name, _end in CR.title_speaker_spans(t):
            at = t.find(name.split()[0])
            m = re.search(r'(?:מהרב|הרב|ר\')\s+(?:הרב\s+|ר\'\s+)*' + r'\s+'.join(map(re.escape, name.split()[:1])), t)
            at = m.start() if m else at
            subject = (bool(SUBJECT_HE.search(t[:at])) and not CREDIT_HE.search(t[:at])) or t[at:at + 1] == 'מ' and not CREDIT_HE.search(t[:at])
            if len(CR.name_words(name)) < 2:
                # a surname the channel's own aliases give to one man ('הרב דייטש': rules.ALIASES)
                own = self.variants.get(self.rules.norm('הרב ' + name))
                if own and own[0] == 'u':
                    out.append((name, own[1], 'title_surname_alias', subject, ''))
                    continue
            if len(CR.name_words(name)) < 2 and name in self.surnames:
                out.append((name, self.surnames[name], 'title_surname_channel', subject, ''))
                continue
            if len(CR.name_words(name)) < 2:
                out.append((name, None, '', subject, 'surname_only'))
                continue
            sid, how, _c, why = self.he_match(name)
            out.append((name, sid, how, subject, '' if sid is not None else 'several_speakers' if why == 'several' else 'unknown'))
        for m in LEAD_EN.finditer(t):
            ws = self.en_words(re.split(r'[,|(\[&]|\s-\s', m.group(2))[0])
            while ws and ws[0].lower() in EN_SKIP:
                ws = ws[1:]
            if not ws or not ws[0][:1].strip():
                continue
            subject = bool(SUBJECT_EN.search(t[:m.start()]))
            owned = next((sid for _he, (first, sur), sid, _why in OWNER_NAMES if len(ws) >= 2 and
                          (en_name_fold(ws[0]), en_name_fold(ws[1])) == (en_name_fold(first), en_name_fold(sur))), None)
            if owned:
                out.append((' '.join(ws[:2]), owned, 'title_name_owner', subject, ''))
                continue
            sid, n = self.en_match(ws)
            hand = next((k for k in SPEAKER_HAND if ' '.join(ws).lower().startswith(k)), None)
            if hand:
                out.append((hand, SPEAKER_HAND[hand][0], 'title_name_hand', subject, ''))
                continue
            if m.group(1) and sid is None:
                continue                    # 'By' with no title before the name counts only when it is a speaker's
            name = ' '.join(ws[:abs(n) or 3])
            if sid is None and len(ws) < 2:
                out.append((name, None, '', subject, 'surname_only'))
            else:
                out.append((name, sid, 'title_name_en' if sid is not None else '', subject,
                            '' if sid is not None else 'several_speakers' if n < 0 else 'unknown'))
        return out

    def find(self, text, text2=''):
        got = self.find_one(text)
        if got[0] is not None or got[3] not in ('none', 'surname_only', 'subject') or not (text2 or '').strip():
            return got
        two = self.find_one(text2)
        if two[1] == 'title_surname_channel':       # a description's bare surname: the channel uses it for others there
            two = (None, '', [], 'surname_only')    # ('הלכות חנוכה הרב פרקש' under a title that names R' Yekusiel)
        if got[3] == 'surname_only' and not self.same_surname(text, two[0]):
            return got
        return (two[0], two[1].replace('title_', 'desc_', 1), two[2], two[3]) if two[3] != 'none' else got

    def other_than(self, text, sid):
        """Whether the text (a video's title and description together) credits somebody else and never speaker `sid`: a
        name of another speaker, or a full name no speaker has that shares no word with his ('הרב הלל זלצמן' in a playlist
        of R' Mendel Wechter's). Not a bare or misspelt name ('הרב מענדל', 'הרב משה גןרארי'), and not when he is named too
        ('A Moment With R' Mendel Futerfas … Told by Rabbi Manis Friedman'). A playlist's teacher does not get such a
        video."""
        ps = [p for p in self.people(text or '') if not p[3]]
        his = self.folds.get(sid, set())
        other = False
        for name, who, _how, _sub, _why in ps:
            he = bool(HEBREW_LETTER.search(name))
            ws = [(CR.name_fold(w), CR.first_fold(w)) for w in CR.name_words(name)] if he else [(en_name_fold(w),) for w in name.split()]
            mine = any(f in his for w in ws for f in w)
            if who == sid or mine and (len(ws) == 1 or who is None and any(w[0] in self.surs.get(sid, ()) for w in ws)):
                return False
            if who is not None or len(ws) >= 2 and not mine:
                other = True
        return other

    def same_surname(self, text, sid):
        """Whether the one bare surname of the text is speaker `sid`'s."""
        if sid is None:
            return False
        for p in self.people(text):
            ws = CR.name_words(p[0])
            if ws and any(s == sid for s, _f in self.he.by_sur.get(CR.name_fold(ws[-1]), [])):
                return True
            if not ws and any(s == sid for s, _f in self.en.get(en_name_fold(p[0].split()[-1]), [])):
                return True
        return False

    def find_one(self, text):
        if self.rules.PANEL.search(text or '') or MANY_SPEAKERS.search(text or ''):
            return None, '', [], 'panel'
        ps = self.people(text)
        if not ps:
            return None, '', [], 'none'
        live = [p for p in ps if not p[3]]
        if not live:
            return None, '', [], 'subject'
        left = [p[0] for p in live if p[1] is None and p[4] != 'surname_only']
        ids = {p[1] for p in live if p[1] is not None}
        he, en = [[p for p in live if bool(HEBREW_LETTER.search(p[0])) is x] for x in (True, False)]
        if len(ids) == 1 and len(he) <= 1 and len(en) <= 1 and not re.search(r'&|\b(?:and|Rabbis)\b.*\b(?:Rabbi|Reb|R\')', text or ''):
            p = next(p for p in live if p[1] is not None)
            if all(q[1] is not None or q[4] == 'surname_only' for q in live if HEBREW_LETTER.search(q[0]) or not he):
                return p[1], p[2], [], ''
        if len(he) > 1 or len(en) > 1 or len(ids) > 1:
            return None, '', left, 'several_names'
        return None, '', left, live[0][4] or 'several_names'


# ---- probable copies

def hayom_yom_apart(works, cal, target):
    """Whether a Hayom Yom class (its `works`, its `cal`) cannot be the recording an unclear audio match points to:
    `target` ({'work', 'cal'}) is a class of something else, or a Hayom Yom class of other days. The class is one to a few
    minutes on its day's entry, so another work or another day is another class; the unclear score is the same voice or
    chance. Never when the target is a Hayom Yom class with no day, or one of the same day."""
    if 'work:hayom_yom' not in works or target is None:
        return False
    if 'work:hayom_yom' not in target['work']:
        return True
    a, b = ({c for c in x if re.fullmatch(r'cal:\d\d-\d\d', c)} for x in (cal, target['cal']))
    return bool(a and b and not a & b)
