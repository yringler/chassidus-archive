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
"""
from __future__ import annotations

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
LATE_YEAR = CR.LATE_YEAR

SEP = re.compile(r'\s+[-\u2013\u2014|]\s+|\s*[,|]\s*|\s+-(?=\S)|(?<=\S)-\s+')
FARBRENGEN = re.compile(r'(?<![א-ת])(התוועדות|התועדות|התוועדויות|ההתוועדות)(?![א-ת])|farbrengen', re.I)
HALACHA = re.compile(r'(?<![א-ת])(הלכות|הלכה|בהלכה)(?![א-ת])|\bhalacha\b|\bhalachos\b', re.I)
MAAMAR = re.compile(r'(?<![א-ת])(מאמר|מאמרי|מאמרים)(?![א-ת])|\bma?m[ae]rim\b|\bmaamar\b|\bmamer\b|\bmamorim\b', re.I)
STORY = re.compile(r'(?<![א-ת])(סיפור|סיפורי|סיפורים)(?![א-ת])|\bstor(y|ies)\b', re.I)
BASI = re.compile(r'באתי לגני|basi\s*l\'?\s*e?gani', re.I)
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
    topic:halacha; מאמר / Maamarim -> genre:maamar; סיפורי / Stories -> genre:story. A word, not a guess: 'סיפורי
    חסידים' is stories, 'הלכות שבת' is halacha."""
    out = []
    t = text or ''
    if FARBRENGEN.search(t):
        out.append('genre:farbrengen')
    if HALACHA.search(t):
        out.append('topic:halacha')
    if MAAMAR.search(t) or BASI.search(t):
        out.append('genre:maamar')
    if STORY.search(t):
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
