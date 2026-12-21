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
  mitzva_section(title, sections)    the Derech Mitzvosecha mitzva a title names after מצות / מצוה (`title_mitzva`)
  work_alias(title)                  works a title names in words unified's classifier does not know (`title_work_alias`)
  story_words(text)                  memories of a person (זכרונות, Memories) as genre:story (`title_genre_word`)
  name_less_speaker(title, ...)      a playlist title without the segment that names its teacher
                                     (`playlist_title_less_speaker`)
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


PARSHA_LEAD = re.compile(r'^(?:parsh[ao]s|parshat|parashat|parsha|insights|on)$', re.I)
PARSHA_NAMED = re.compile(r'^(?:parsh[ao]s|parshat|parashat|parsha)$', re.I)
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


def ls_volume_sicha(title, parsha_names=()):
    """(volume, sicha number) of a Likkutei Sichos class, either None. Hebrew: chasidut's ls_title (the first 'חלק n'
    after the alias is the volume, 'שיחה n' the sicha), kept only when the volume is plainly one: a sicha number is
    given, a second 'חלק' follows (the class's part), or at most LS_WORDS_BEFORE_VOL words stand between the alias
    and the volume ('לקוטי שיחות פרשת אחרי חלק ג'); 'ליקוטי שיחות שבועות בנושא הקשר בין משה רבינו ... חלק ב'' is the
    class's part 2, not volume 2. English: 'Chelek 14', 'Vol 10', 'Likkutei Sichos 16 …' (also the channel's typo
    'check 10') is the volume, 'Sicha 1' or the row's parsha followed by a number ('Nitzavim 2', "Va'eira 2": one of
    `parsha_names` by its consonant skeleton, en_skel) the sicha. Method `ls_title`."""
    u = CR.unified()
    vol, num, part = CR.ls_title(title)
    if vol:
        t = u.N.unify_quotes(u.N.strip_marks(title or '')).replace('"', '').replace("'", '')
        m = CR.LS_ALIAS.search(u.N.unify_quotes(title or '')) or CR.LS_ALIAS.search(t)
        rest = t[m.start():] if m else t
        a = CR.LS_ALIAS.match(rest)
        c = CR.LS_CHELEK.search(rest)
        between = len(rest[a.end() if a else 0:c.start()].split()) if c else 99
        if num or part or between <= LS_WORDS_BEFORE_VOL:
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


MITZVA_WORD = re.compile(r'(?<![א-ת])(?:מצות|מצוות|מצוה|מצווה)\s+(?=(.+))')
MITZVA_STOP = re.compile(r'\s+(?:חלק|פרק|שיעור|הרב|ר\'|שנת|בנושא)(?![א-ת])|\s*[-\u2013,|(]')


def mitzva_section(title, dm_sections):
    """The Derech Mitzvosecha section (one mitzva) a title names after מצות / מצוות / מצוה ('דרך מצוותיך מצות זכירת
    ומחיית עמלק חלק א' -> the section labelled 'זכירת ומחיית עמלק'): the words up to the class's part, a separator or
    the teacher, compared by unified's spelling skeleton (norm.label_skel) with each section's label less its 'מצות'
    (`dm_sections`: {label key: sid}, CR.section_index for the work); the label must open with those words, or they
    with the label, and only one section may fit. -> sid or None. Method `title_mitzva`."""
    u = CR.unified()
    t = u.N.unify_quotes(u.N.strip_marks(title or ''))
    for m in MITZVA_WORD.finditer(t):
        phrase = MITZVA_STOP.split(m.group(1))[0]
        ws = [u.N.label_skel(w) for w in u.N.norm(phrase).split()]
        if not ws:
            continue
        fit = set()
        for key, sid in dm_sections.items():
            ks = [u.N.label_skel(w) for w in key.split()]
            k = min(len(ks), len(ws))
            if k and ks[:k] == ws[:k] and (k >= 2 or len(ks) == 1 or len(ws) == 1 and len(ks[0]) >= 3):
                fit.add(sid)
        if len(fit) == 1:
            return fit.pop()
    return None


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
    out = re.sub(r'\s+([,|])', r'\1', out)
    out = re.sub(r'\s{2,}', ' ', out).strip(' ,|-\u2013\u2014')
    if not out or out == t.strip() or matches(out, variants)[1]:
        return ''       # nothing cut, nothing left, or another teacher still named ('היום יום - הרב לייבל אלטיין - …')
    return out
