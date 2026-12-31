"""The text and taxonomy rules behind chasidut's archive_ids columns (data/archive_ids/), in one place.

Every rule here derives a field from a source field that is text or the site's own taxonomy; the column next to
the field records the method (data/README.md "archive_ids"). Findings, counts and examples: docs/archive-ingest.md.
Tests: python3 -I chasidut/scripts/test_archive_ids.py.

  unified()                       unified's norm, subjects (Vocab, Classifier, extract_title, piece_sid) and dates
                                  modules, imported read-only (no bytecode written into unified/)
  subcategory_sids(name, cat, U)  the subject ids a subcategory name gives under its category's map entry
                                  (method `subcategory_rule`)
  title_sids(title, U)            unified's title classifier (subjects.extract_title) as sids (`title_classifier`)
  chelek_part(title)              the part number of a class: the last 'חלק <n>' of the title (`title_chelek`)
  dash_part(title)                a title's trailing '- <n>' and the stem before it ('הלכות תפלה – יג' -> 13); a part
                                  only inside a run (dash_runs; `title_dash_run`)
  dash_runs(titles, min_rows)     the stems that two or more titles share with distinct trailing numbers
  gregorian_date(desc, added)     a Gregorian date written in the description, checked by its weekday and the upload
                                  date (`desc_gregorian_weekday`, `desc_gregorian`)
  hebrew_date(text, added)        a Hebrew date or year later than 5752 in the title or description, by unified's
                                  dates.late_dates, checked against the upload date (`title_hebrew_date`, ...)
  quality(item, r2, short_ok)     stub / deleted / no_audio flags (no stub in a category marked short_ok)
  title_days(title)               the calendar days a title names after its stem ('היום יום ח וט תמוז' -> Tammuz 8, 9;
                                  `title_day`, in a category marked title_day)
  passes(seq, total)              which pass through a work each row is, from the order of its sections in class-date
                                  order: a new pass starts when the section drops (`section_restart`)
  language_word(text)             a language named in the title or description (`text_language_word`)
  title_speaker(text)             the names after 'הרב' / 'ר' in a title (`title_speaker`); title_speaker_spans also
                                  says whether each stands where the site credits the speaker
  SpeakerNames(speakers, corpus)  a title's name -> one archive speaker, by spelling skeleton, first names, short forms
                                  and a hand map (`title_name_normalised`, `title_surname_unique`, ...); never a guess
  group_names(counts, matcher)    the unmatched names that are one person's spellings -> one name to show
"""
from __future__ import annotations

import collections
import datetime
import importlib.util
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
MONO = os.path.dirname(os.path.dirname(HERE))
UNIFIED = os.path.join(MONO, 'unified')

STUB_SECONDS = 120          # a recording under 2 minutes is a stub (a test upload, a clip, a cut-off file)
DELETED = re.compile(r'נמחק')
LATE_YEAR = 5752            # unified dates.LATE_YEAR: a later year is a class year, never a text's


class _U:
    pass


_CACHE = {}


def _load(name):
    """Import unified/scripts/<name>.py read-only, with unified/scripts at the END of sys.path (chasidut's and
    otzer's own modules keep precedence) and no bytecode written into unified/."""
    d = os.path.join(UNIFIED, 'scripts')
    if d not in sys.path:
        sys.path.append(d)
    if name in sys.modules:
        return sys.modules[name]
    old = sys.dont_write_bytecode
    sys.dont_write_bytecode = True
    try:
        spec = importlib.util.spec_from_file_location(name, os.path.join(d, f'{name}.py'))
        mod = importlib.util.module_from_spec(spec)
        sys.modules[name] = mod
        spec.loader.exec_module(mod)
        return mod
    finally:
        sys.dont_write_bytecode = old


class _VocabCtx:
    def read_json(self, name, default=None):
        p = os.path.join(UNIFIED, 'data', name)
        if not os.path.exists(p):
            return default
        with open(p, encoding='utf-8') as f:
            return json.load(f)


def unified():
    """The unified helpers, loaded once: .N (norm), .S (subjects), .D (dates), .v (subjects.Vocab), .c (Classifier)."""
    if 'u' in _CACHE:
        return _CACHE['u']
    u = _U()
    u.N = _load('norm')
    u.S = _load('subjects')
    u.D = _load('dates')
    u.v = u.S.Vocab(_VocabCtx())
    u.c = u.S.Classifier(u.v, [])
    A = _load('authors')
    u.A, u.refile_methods = A.Authors(list(u.v.works.values()), list(u.v.rebbes.values())), A.refile_methods
    _CACHE['u'] = u
    return u


def file_under_author(sm):
    """Sefer HaMaamarim, Sefer HaSichos and the kuntresim under the Rebbe whose they are, on one row's {sid: method}
    (unified/scripts/authors.py). The maamar's Rebbe is its sid's owner."""
    u = unified()
    own = {s.split(':')[1] for s in sm if s.startswith('piece:')}
    return u.refile_methods(sm, u.A, own.pop() if len(own) == 1 else None)


# ---------------------------------------------------------------- subjects from the site's taxonomy

def clean_label(name):
    """A subcategory name as the sidebar shows it, without the site's stray brackets and cut-off tails."""
    s = re.sub(r'\.\.\.$|…$', '', name or '')
    s = s.replace('\ufffd', '')
    s = re.sub(r'[()\[\]{}]', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()


def _sec_label_key(N, label):
    k = N.norm(label or '')
    k = re.sub(r'^(שער|מצות|מצוות|ד"ה|דה) ', '', k)
    return k


def section_index(subject_rows):
    """{work id: {normalized section label: sid}} for the sections directly under each work."""
    u = unified()
    out = {}
    for r in subject_rows:
        p = r.get('parent_sid') or ''
        if r['facet'] == 'section' and p.startswith('work:'):
            d = out.setdefault(p[5:], {})
            for lab in [r.get('label_he') or ''] + list(r.get('aliases') or []):
                if lab:
                    d.setdefault(_sec_label_key(u.N, lab), r['sid'])
    return out


MITZVA_WORD = re.compile(r'(?<![א-ת])(?:מצות|מצוות|מצוה|מצווה)\s+(?=(.+))')
MITZVA_STOP = re.compile(r'\s+(?:חלק|פרק|שיעור|הרב|ר\'|שנת|בנושא)(?![א-ת])|\s*[-\u2013,|(]')


def mitzva_section(title, dm_sections):
    """The Derech Mitzvosecha section (one mitzva) a title names after מצות / מצוות / מצוה ('דרך מצוותיך מצות זכירת
    ומחיית עמלק חלק א' -> the section labelled 'זכירת ומחיית עמלק'): the words up to the class's part, a separator or
    the teacher, compared by unified's spelling skeleton (norm.label_skel) with each section's label less its 'מצות'
    (`dm_sections`: {label key: sid}, section_index for the work); the label must open with those words, or they
    with the label, and only one section may fit. -> sid or None. Method `title_mitzva`."""
    u = unified()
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


def mitzva_of_title(title, sections, works):
    """The Derech Mitzvosecha section a title names, or None: by the word מצות (mitzva_section), else by one of the names
    unified's works.json `title_sections` lists for the work, which also has the English spellings ('Derech Mitzvosecha
    Ner Chanuka #6'). Names of two mitzvos: None, for a person to decide. `sections`: section_index; `works`: works.json by
    id. Method `title_mitzva`, in every source."""
    w = 'derech_mitzvosecha'
    s = mitzva_section(title, sections.get(w, {}))
    if s:
        return s
    N = unified().N
    t = ' ' + N.norm(title or '') + ' '
    fit = {slug for name, slug in (works[w].get('title_sections') or {}).items() if ' ' + N.norm(name) + ' ' in t}
    return f'sec:{w}:{fit.pop()}' if len(fit) == 1 else None


def subcategory_sids(name, cat, known, sections, piece_alias=None):
    """Sids a subcategory name gives under its category entry `cat` (archive_map.json): a numbered chapter or siman
    of the category's work, a section of the work with that label or parsha, a parsha (`parsha_facet`), a day,
    holiday or month, a work, a year, or a maamar of the Rebbe (`piece_owner`; an alias sid goes to unified's
    canonical piece through `piece_alias`). Only sids in `known`."""
    u = unified()
    c, v, N = u.c, u.v, u.N
    t = clean_label(name)
    t = re.sub(r'^(התוועדות|ההתתועדות|התוועדויות|מאמרי|מאמר|ימי|הלכות)\s+', '', t)
    out = []

    def add(s):
        if s in known and s not in out:
            out.append(s)
    w = cat.get('work')
    if w:
        sec = c.section_of(t)
        if sec and sec[0] == 'n':
            for n in sec[1]:
                add(f'sec:{w}:{n}')
        for x in c.parsha_of(t) or []:
            add(f'sec:{w}:{x}')
        if not out:
            lab = sections.get(w, {}).get(_sec_label_key(N, t))
            if lab:
                add(lab)
        if out:
            return out
    if cat.get('parsha_facet'):
        for x in c.parsha_of(t) or []:
            add(f'parsha:{x}')
        return out
    kind, val = c.classify(t)
    if kind == 'date':
        for mo, d in val:
            add(v.cal_day(mo, d))
    elif kind == 'holiday':
        for d in val:
            add(v.day_sid(d))
    elif kind == 'month':
        add(v.cal_month(val))
    elif kind == 'work':
        wid, y, _ = val
        add(f'work:{wid}')
        if y:
            add(f'year:{y}')
    elif kind in ('year', 'titled_with_year') and val <= LATE_YEAR:
        add(f'year:{val}')
    if not out:
        for s in u.S.extract_dates(v, c, t):
            add(s)
    toks = t.split()
    if truncated(name) and toks:
        toks = toks[:-1]           # the site cut the name mid-word: its last word is not a year
    by = [(k, y) for k, y in bare_years(' '.join(toks)) if y <= LATE_YEAR]
    quoted = [y for y in u.S.years_in(' '.join(toks)) if y <= LATE_YEAR]
    year, yk = (quoted[0], None) if quoted else (by[-1][1], by[-1][0]) if by else (None, None)
    if year and not any(s.startswith('year:') for s in out):
        add(f'year:{year}')
    if cat.get('piece_owner') and year:
        text = ' '.join(x for k, x in enumerate(toks) if k != yk)
        pid = u.S.piece_sid(cat['piece_owner'], year, text)
        add((piece_alias or {}).get(pid, pid))
    return out


def truncated(name):
    """The site cuts long subcategory names mid-character ('…תש\ufffd...'): their last word is incomplete."""
    return '\ufffd' in (name or '') or (name or '').rstrip().endswith(('...', '…'))


def bare_year(tok):
    """A Hebrew year written without quote marks, as this site writes them ('תשי', 'תשכו', 'התשעט', 'תרצו'):
    ת plus two or three letters in canonical numeral order (subjects.heb_num gives back the same letters), 5500-5799.
    'תורה' and 'תהיו' are not years (not canonical); 'תשעה' is 5775 (also the word 'nine': callers check context)."""
    u = unified()
    t = u.N.strip_quotes(u.N.unify_quotes(tok or ''))
    if t.startswith('ה') and len(t) > 2 and t[1] == 'ת':
        t = t[1:]
    if not re.fullmatch('ת[א-ת]{2,3}', t):     # 'תש' alone is a cut-off word more often than 5700
        return None
    v = u.N.gem(t)
    if not v or not 500 <= v <= 799 or u.S.heb_num(v) != u.N.unfinal(t):
        return None
    return 5000 + v


def bare_years(text):
    """[(token index, year)] of every bare_year token in text, except one that ends a parsha's name ('כי תשא')."""
    u = unified()
    toks = (text or '').split()
    out = []
    for k, x in enumerate(toks):
        y = bare_year(x)
        if y and not (k and u.c.parsha_of(toks[k - 1] + ' ' + x)):
            out.append((k, y))
    return out


def title_sids(title):
    """unified's title classifier (subjects.extract_title) as sids: work, numbered section of that work, parsha,
    calendar days, and the text's year (a year later than 5752 is the class's, never the text's: left out)."""
    u = unified()
    x = u.S.extract_title(u.v, u.c, title or '')
    out = []
    w = x.get('work')
    if w:
        out.append(f'work:{w}')
        sec = x.get('section')
        if sec and sec[0] != 'v':      # 'חלק N' in this site's titles is the class's part, not a volume
            out += [f'sec:{w}:{n}' for n in sec[1]]
    if x.get('parsha'):
        out.append(f'parsha:{x["parsha"]}')
    out += list(x.get('cal') or [])
    y = x.get('year')
    if y and y <= LATE_YEAR:
        out.append(f'year:{y}')
    return out


# ---------------------------------------------------------------- part, dates, quality, language

HEB_NUM = r'[א-ת]{1,3}|\d{1,3}'
CHELEK = re.compile(r'(?<![א-ת])חלק\s+(' + HEB_NUM + r')(?![א-ת\d])')
NOT_PART_BEFORE = re.compile(r'(שיחות|שיחה|שו"ת|לקו"ש)\s*$')


def chelek_part(title):
    """The part number of the class: the LAST 'חלק <n>' of the title, n 1..199, unless it follows שיחות (a Likkutei
    Sichos volume: 'לקוטי שיחות חלק כז'). 'אגרת הקודש סימן טו חלק ד' -> 4; 'חלק ב שנת תשעח' -> 2."""
    u = unified()
    t = u.N.unify_quotes(u.N.strip_marks(title or '')).replace('"', '').replace("'", '')
    best = None
    for m in CHELEK.finditer(t):
        if NOT_PART_BEFORE.search(t[:m.start()]):
            continue
        tok = m.group(1)
        n = int(tok) if tok.isdigit() else u.N.gem(tok)
        if n and 1 <= n <= 199:
            best = n
    return best


DASH_TAIL = re.compile(r'^(.*?\S)\s*[-\u2013\u2014]\s*(' + HEB_NUM + r')\s*$')


def dash_part(title):
    """(stem, n) when the title ends '<stem> - <n>' (a hyphen, en or em dash, spaces optional: 'גנזים באנגלית -18'),
    n a number 1..199 in digits or a canonical Hebrew numeral ('יג', 'טו'; not 'יה', not a word such as 'דש'), else
    (None, None). The stem is the title before the dash with quotes and marks removed and spaces collapsed. Alone this
    is not a part number: 'ספירת העומר - לג' is Lag BaOmer. dash_runs says which stems are a numbered run."""
    u = unified()
    t = u.N.unify_quotes(u.N.strip_marks(title or '')).replace('"', '').replace("'", '')
    m = DASH_TAIL.match(t.strip())
    if not m:
        return None, None
    tok = m.group(2)
    if tok.isdigit():
        n = int(tok)
    else:
        n = u.N.gem(tok)
        if not n or u.S.heb_num(n) != u.N.unfinal(tok):
            return None, None
    if not 1 <= n <= 199:
        return None, None
    stem = re.sub(r'\s+', ' ', m.group(1)).strip(' -\u2013\u2014')
    return (stem, n) if stem else (None, None)


def dash_runs(titles, min_rows=2):
    """{stem: {n, ...}} of the stems that at least `min_rows` of `titles` end in with a trailing number (dash_part), using
    at least two distinct numbers: one series' 'הלכות תפלה – א' ... 'הלכות תפלה – יט' is a run; two classes titled
    'ספירת העומר - לג' are not."""
    by = {}
    for t in titles:
        stem, n = dash_part(t)
        if stem:
            by.setdefault(stem, []).append(n)
    return {s: set(ns) for s, ns in by.items() if len(ns) >= min_rows and len(set(ns)) >= 2}


WEEKDAYS = {'monday': 0, 'mon': 0, 'tuesday': 1, 'tue': 1, 'tues': 1, 'wednesday': 2, 'wed': 2, 'wensday': 2,
            'wedensday': 2, 'wednsday': 2, 'thursday': 3, 'thu': 3, 'thurs': 3, 'friday': 4, 'fri': 4,
            'saturday': 5, 'sat': 5, 'motzei': 5, 'sunday': 6, 'sun': 6}
GREG = re.compile(r'(?<!\d)(\d{1,4})[\s\-./_]+(\d{1,2})[\s\-./_]+(\d{1,4})(?!\d)')
WINDOW_DAYS = 60            # a dated class is uploaded within this many days


def _date(y, m, d):
    try:
        return datetime.date(y, m, d)
    except ValueError:
        return None


def gregorian_date(desc, added):
    """(iso, method) for a Gregorian date in the description ('2013 07 08 wednesday', 'Thursday 05 30 2019',
    '09 16 2011 friday', 'Wed-07-07-2010.wmv'), else (None, None).

    The site's uploaders wrote day and month in either order, so both readings are tried. A reading is kept when it
    is a real date at most WINDOW_DAYS before the upload date `added` (and not after it). With a weekday word, the
    reading must also fall on that weekday (`desc_gregorian_weekday`); without one, exactly one reading may be left
    (`desc_gregorian`). Two-digit years are 20yy."""
    if not desc or not added:
        return None, None
    up = datetime.date.fromisoformat(added)
    low = desc.lower()
    wd = None
    for w in re.findall(r'[a-z]+', low):
        if w in WEEKDAYS:
            wd = WEEKDAYS[w]
            break
    for m in GREG.finditer(low):
        a, b, c = m.group(1), m.group(2), m.group(3)
        if len(a) == 4:
            y, p, q = int(a), int(b), int(c)
        elif len(c) in (2, 4):
            y, p, q = int(c) + (2000 if len(c) == 2 else 0), int(a), int(b)
        else:
            continue
        cands = {x for x in (_date(y, p, q), _date(y, q, p)) if x and 0 <= (up - x).days <= WINDOW_DAYS}
        if wd is not None:
            hit = sorted(x for x in cands if x.weekday() == wd)
            if len(hit) == 1:
                return hit[0].isoformat(), 'desc_gregorian_weekday'
            continue
        if len(cands) == 1:
            return next(iter(cands)).isoformat(), 'desc_gregorian'
    return None, None


def hebrew_of(day):
    """datetime.date -> (Hebrew year, cal month number, day) by unified's calendar (dates.py)."""
    D = unified().D
    y = D.hebrew_year_of(day)
    rd = D.new_year(y)
    off = day.toordinal() - rd
    for m, n in D.month_lengths(y):
        if off < n:
            return y, m, off + 1
        off -= n
    raise AssertionError(day)


def hebrew_date(text, added):
    """(year, month, day) of the first Hebrew year later than 5752 in `text` (dates.late_dates: 'א אייר שנת תשעז',
    'שנת תשעט'), with its day and month when written before it; else a bare year (bare_year) later than 5752 that
    is the text's LAST word ('אגרת הקודש סימן י חלק ג תשעה'), returned as (year, 'bare', None). Checked against the
    upload date: the day (or the year's first day) may not be after `added` + 1 day, and the year may not end more
    than 2 years before it. -> (None, None, None) when there is none or it fails the check."""
    if not text or not added:
        return None, None, None
    D = unified().D
    up = datetime.date.fromisoformat(added)
    for y, m, d in D.late_dates(text):
        start = datetime.date.fromordinal(D.new_year(y))
        end = datetime.date.fromordinal(D.new_year(y + 1) - 1)
        if start > up + datetime.timedelta(days=1) or (up - end).days > 730:
            continue
        if m and d:
            g = D.to_gregorian(y, m, d)
            if g and g <= up + datetime.timedelta(days=1) and (up - g).days <= 400:
                return y, m, d
            continue
        return y, None, None
    toks = (text or '').split()
    if toks:
        y = bare_year(toks[-1])
        if y and y > LATE_YEAR:
            start = datetime.date.fromordinal(D.new_year(y))
            end = datetime.date.fromordinal(D.new_year(y + 1) - 1)
            if start <= up + datetime.timedelta(days=1) and (up - end).days <= 730:
                return y, 'bare', None
    return None, None, None


SHNAS = re.compile(r'(?<![א-ת])שנת\s+(\S+)')


def shnas_year(text, added):
    """The class year a title states as 'שנת <year>' ('המשך תרסו דה ... חלק א שנת תשעג'), a year later than 5752 that
    does not start after the upload day (+1 day), with no lower bound: hebrew_date drops a year that ended more than 2
    years before the upload, but a title that says 'שנת' names the class year in words (method title_shnas_year).
    None when there is none."""
    if not text or not added:
        return None
    D = unified().D
    up = datetime.date.fromisoformat(added)
    for m in SHNAS.finditer(text):
        y = bare_year(m.group(1))
        if y and y > LATE_YEAR and datetime.date.fromordinal(D.new_year(y)) <= up + datetime.timedelta(days=1):
            return y
    return None


def quality(item, r2_status, short_ok=False):
    """[flags]: `deleted` (the title says נמחק), `stub` (0 < duration < 2 minutes, unless `short_ok`: the item's category
    is short by nature, archive_map.json `short_ok`, as a Hayom Yom reading of 1-5 minutes), `no_audio` (the copy is lost
    or failed, or, before the upload's record, neither the mp3 nor the mp4 answered 200 at capture)."""
    out = []
    if DELETED.search(item.get('title_he') or ''):
        out.append('deleted')
    d = item.get('duration_s')
    if d and d < STUB_SECONDS and not short_ok:
        out.append('stub')
    if r2_status in ('lost', 'failed') or (r2_status is None and item.get('mp3_status') != 200
                                           and item.get('mp4_status') != 200):
        out.append('no_audio')
    return out


LANG_WORDS = (('yi', re.compile(r'(?<![א-ת])(אידיש|ביידיש|באידיש|יידיש)(?![א-ת])|yiddish', re.I)),
              ('en', re.compile(r'(?<![א-ת])(אנגלית|באנגלית)(?![א-ת])|\benglish\b', re.I)),
              ('he', re.compile(r'(?<![א-ת])(בעברית|עברית)(?![א-ת])', re.I)))


def language_word(text):
    """'yi' / 'en' / 'he' when the text names exactly one spoken language ('הרב יואל כהן אידיש שנת תשפ'), else None."""
    got = [lang for lang, rx in LANG_WORDS if rx.search(text or '')]
    return got[0] if len(got) == 1 else None


# ---------------------------------------------------------------- days named in a title (Hayom Yom)

DAY_MAX = 30
TITLE_DAY_PREFIX = re.compile(r'^\s*(היום\s+יום|היו\s+יום|היום)\s*[-\u2013:]?\s*')


def title_days(title):
    """[(month id, day)] of the days a title names after a leading 'היום יום' (the stem is optional): day numerals, each
    with or without a ו ('ח וט', 'כט ול', 'כ כא כב וכג'), followed by a month of unified's calendar ('תמוז', 'אדר א',
    'אדר ב'); several groups may follow each other ('כט אלול א וב תשרי'). A year after them is ignored. A day is a
    gematria 1-30, spelled canonically or not ('חי' is 18). [] when anything else is in the way: a word that is no
    numeral or month ('סיפור על אבי הרב'), a misspelt month ('א טבט'), a day with no month ('כא וכב'), or no day.
    Used only in a category marked `title_day` (archive_map.json), where the title is a date by the site's convention."""
    u = unified()
    t = u.N.unify_quotes(u.N.strip_marks(title or '')).replace('"', '').replace("'", '')
    t = TITLE_DAY_PREFIX.sub('', t)
    toks = [x for x in re.split(r'[\s,\-\u2013]+', t) if x]
    while toks and bare_year(toks[-1]):
        toks.pop()
    out, pend, i = [], [], 0
    while i < len(toks):
        two = ' '.join(toks[i:i + 2])
        if i + 1 < len(toks) and two in u.v.month_alias and toks[i + 1] in ('א', 'ב'):
            mo, i = u.v.month_alias[two], i + 2
        elif toks[i] in u.v.month_alias:
            mo, i = u.v.month_alias[toks[i]], i + 1
        else:
            w = toks[i][1:] if toks[i].startswith('ו') and len(toks[i]) > 1 else toks[i]
            n = u.N.gem(w) if re.fullmatch('[א-ת]{1,2}', w) else None
            if not n or n > DAY_MAX:
                return []
            pend.append(n)
            i += 1
            continue
        if not pend:
            return []
        out += [(mo, d) for d in pend]
        pend = []
    return out if out and not pend else []


# ---------------------------------------------------------------- passes through a work

PASS_DROP = 0.3         # a restart: the section falls by more than this share of the work's sections
PASS_MIN_ROWS = 5       # a run of fewer rows is no pass (an out-of-order stretch)
PASS_MIN_COVER = 0.5    # the rule holds for a speaker's work when one pass covers this share of its sections ...
PASS_MIN_SHARE = 0.7    # ... and the passes hold this share of the rows with a section
PASS_GAP_DAYS = 120     # a break longer than this between two classes also starts a new pass


def passes(seq, total):
    """Split one speaker's rows of one work, in class-date order, into passes through the work.

    `seq`: [(key, rank, day)], rank the place of the row's section in the work's book order (1..total), day a
    datetime.date, in the order the classes were given. A new pass starts at a row whose rank is more than
    PASS_DROP x total below the median of the last three ranks of the current pass, when the median of the next
    2 x PASS_MIN_ROWS - 1 ranks (this one included) is also that far below; a stray high row does not move the median.
    A row that far below that starts no pass is out of order (a re-upload of an old class: 'פרק ח' uploaded between two
    classes on פרק לח) and is left out of every pass. A new pass also starts at a row more than PASS_GAP_DAYS after the
    one before: a yearly course pauses for months between passes, and a restart can hide inside the median (Kuntres
    Acharon ends on siman 4-8 and restarts on 1-2). A run of fewer than PASS_MIN_ROWS rows is no pass.
    -> ([[key, ...] per pass, in order], holds): `holds` says whether the rule describes this speaker's work at all:
    some pass covers PASS_MIN_COVER of its sections and the passes hold PASS_MIN_SHARE of the rows. Where it does not
    hold (a work taught in pieces, out of order, or once in part), the caller leaves the pass empty."""
    thr = max(2.0, PASS_DROP * total)
    look = 2 * PASS_MIN_ROWS - 1
    segs = [[]]
    for i, (k, r, d) in enumerate(seq):
        cur = segs[-1]
        if cur:
            last = sorted(x for _, x, _ in cur[-3:])
            level = last[len(last) // 2]
            ahead = sorted(x for _, x, _ in seq[i:i + look])
            if (d - cur[-1][2]).days > PASS_GAP_DAYS:
                segs.append([])
            elif level - r > thr:
                if level - ahead[len(ahead) // 2] <= thr:
                    continue            # out of order: in no pass
                segs.append([])
        segs[-1].append((k, r, d))
    good = [s for s in segs if len(s) >= PASS_MIN_ROWS]
    cover = max((len({r for _, r, _ in s}) / total for s in good), default=0)
    share = sum(len(s) for s in good) / len(seq) if seq else 0     # out-of-order rows count against it
    holds = bool(good) and cover >= PASS_MIN_COVER and share >= PASS_MIN_SHARE
    return [[k for k, _, _ in s] for s in good], holds


# ---------------------------------------------------------------- the maamar a title or subcategory names (2026-12-19)

DIBUR_MARK = re.compile(r'(?:^|\s)(?:ד"ה|ד\'\'ה|ד״ה|ד׳׳ה|דה|דיבור המתחיל)\s+')
# where a dibur stops: the class's part and year, the teacher, a page or chapter, a note after a dash or comma
DIBUR_STOP = {'חלק', 'פרק', 'אות', 'שנת', 'הרב', 'הר', 'ר', 'לכבוד', 'שיעור', 'סיכום', 'עמוד', 'עמ', 'דף', 'הוספות',
              'שמיעה', 'סיום', 'המשך', 'ביאור', 'בנושא', 'מאמר', 'התוועדות', 'כו', 'וכו', 'וכוליה', 'וגומר'}
DIBUR_MAX = 6


DIBUR_ABBR = {'רה': ['ראש', 'השנה'], 'יוט': ['יום', 'טוב'], 'שבק': ['שבת', 'קודש']}   # written out as unified's labels have them


def dibur_words(text, marked=True):
    """The opening words of the maamar a text names, normalized (unified norm.norm: no quote marks), at most DIBUR_MAX:
    with `marked`, the words after its first 'ד"ה' (also written דה, ד''ה, ד״ה); without, the text itself (a
    subcategory named for its maamar: 'אני לדודי'). They stop at the class's part, year, teacher, page or chapter
    ('חלק', 'שנת', 'הרב', 'פרק', a year, a number), a dash, comma or bracket: 'תורה אור פרשת נח דה ויאמר ה חלק ג הרב
    מנדל וועכטר שנת תשפ' -> ['ויאמר', 'ה']. [] when there is no mark (with `marked`) or no word."""
    u = unified()
    t = u.N.unify_quotes(u.N.strip_marks(text or ''))
    if marked:
        m = DIBUR_MARK.search(t)
        if not m:
            return []
        t = t[m.end():]
    t = re.split(r'\s[-\u2013\u2014]|[-\u2013\u2014]\s|[,(\[{]|\.\.\.|…|\ufffd', t)[0]
    out = []
    for w in t.split():
        n = u.N.norm(w)
        if not n:
            continue
        if n in DIBUR_STOP or n.isdigit() or re.search(r'\d', n) or (out and bare_year(w)) or u.S.years_in(w):
            break
        if not re.fullmatch('[א-ת]+', n):
            break
        out.extend(DIBUR_ABBR.get(n, [n]))
        if len(out) >= DIBUR_MAX:
            break
    return out[:DIBUR_MAX]


def words_agree(a, b, min_words=2):
    """Two dibur word lists name the same maamar: one opens the other, compared by unified's spelling skeleton
    (norm.label_skel: איניש/אינש, ויהי/ויהיה meet), over at least `min_words` words, or both are the same one word."""
    if not a or not b:
        return 0
    u = unified()
    k = min(len(a), len(b))
    if [u.N.label_skel(w) for w in a[:k]] != [u.N.label_skel(w) for w in b[:k]]:
        return 0
    return k if k >= min_words or len(a) == len(b) == k else 0


def word_variant(a, b):
    """Two words of a dibur are one word spelt two ways (2026-12-18, duplicate pieces): their spelling skeletons
    (norm.label_skel) are equal; or one is the other with a final ה ('תהי' / 'תהיה', the print's תהי'); or one is cut
    short ('תפד' / 'תפדה', 'נחש' / 'נחשת': the site cuts and mistypes titles), the shorter at least 3 letters; or they
    differ only in a final ה / ת (construct state: 'תורה' / 'תורת')."""
    u = unified()
    x, y = u.N.label_skel(a), u.N.label_skel(b)
    if x == y:
        return True
    s, lng = sorted((x, y), key=len)
    if len(s) >= 2 and lng == s + 'ה':
        return True
    if len(s) >= 3 and lng.startswith(s):
        return True
    return len(x) == len(y) >= 3 and x[:-1] == y[:-1] and {x[-1], y[-1]} == {'ה', 'ת'}


def words_variant(a, b, min_words=2):
    """words_agree with word_variant in place of skeleton equality: one dibur opens the other over at least
    `min_words` words, each pair of words a spelling variant. Used only after words_agree found nothing (methods
    `*_variant` in archive_place.py), so an exact reading always wins."""
    if not a or not b:
        return 0
    k = min(len(a), len(b))
    if k >= min_words and all(word_variant(a[i], b[i]) for i in range(k)):
        return k
    # two words typed as one ('ברוך שעשהניסים לחנוכה' / 'ברוך שעשה ניסים לחנוכה'): the skeletons with the spaces
    # taken out agree, one opening the other, the shorter at least `min_words` words of the other
    u = unified()
    x, y = (''.join(u.N.label_skel(w) for w in ws) for ws in (a, b))
    s, lng = sorted((x, y), key=len)
    if len(a) != len(b) and min(len(a), len(b)) >= min_words and lng.startswith(s):
        return min(len(a), len(b))
    return 0


LS_ALIAS = re.compile(r'(?:ליקוטי|לקוטי)\s+שיחות|לקו"ש|לקוש')
LS_CHELEK = re.compile(r'(?<![א-ת])חלק\s+([א-ת]{1,2}|\d{1,2})(?![א-ת\d])')
LS_SICHA = re.compile(r'(?<![א-ת])שיח[הת]\s+([א-ת]{1,2}|\d{1,2})(?![א-ת\d])')


def ls_title(title):
    """(volume, sicha number, part) of a Likkutei Sichos class title on chasidut.net, any of them None: the volume is
    the FIRST 'חלק <n>' (1-39) after the alias, wherever it stands ('לקוטי שיחות פרשת ויצא חלק טו שיחה ג', 'לקוטי
    שיחות חלק ו פרשת יתרו שיחה ב'); a second 'חלק <n>' after it is the class's part ('... שיחה ג הרב יואל כהן חלק ב');
    the sicha is 'שיחה <n>'. 'לקוטי שיחות פרשת ויקהל חלק טז שיחה ב שנת תשעו' -> (16, 2, None)."""
    u = unified()
    t = u.N.unify_quotes(u.N.strip_marks(title or '')).replace('"', '').replace("'", '')
    m = LS_ALIAS.search(u.N.unify_quotes(title or '')) or LS_ALIAS.search(t)
    if not m:
        return None, None, None

    def num(tok):
        return int(tok) if tok.isdigit() else u.N.gem(tok)
    rest = t[m.start():]
    cs = [num(x.group(1)) for x in LS_CHELEK.finditer(rest)]
    vol = cs[0] if cs and cs[0] and 1 <= cs[0] <= 39 else None
    part = cs[1] if vol and len(cs) > 1 and cs[1] and 1 <= cs[1] <= 199 else None
    s = LS_SICHA.search(rest)
    sicha = num(s.group(1)) if s else None
    return vol, (sicha if sicha and 1 <= sicha <= 20 else None), part


# ---------------------------------------------------------------- farbrengens: speaker and short year (2026-12-17)

SPEAKER_LEAD = re.compile(r'(?:^|\s)(?:עם\s+)?(?:מהרב|הרב|הר|ר)\s+')     # 'שיעור יומי מהרב מנדל ווכטר'
SPEAKER_STOP = {'חלק', 'שנת', 'שמיעה', 'שיחי', 'שליטא', 'עה', 'זל', 'נע', 'אידיש', 'עברית', 'לכבוד', 'בקשר', 'התוועדות',
                'עם', 'ראש', 'חודש', 'אב', 'תשרי', 'חשון', 'כסלו', 'טבת', 'שבט', 'אדר', 'ניסן', 'אייר', 'סיון',
                'תמוז', 'אלול', 'מוצאי', 'הכנה', 'ליל', 'יום', 'חג', 'פורים', 'חנוכה', 'סוכות', 'שבועות', 'פסח',
                # words seen after a name in this site's titles that are not part of it (2026-12-18): 'הרב גרונר ישיבת
                # תומכי תמימים', 'הרב כהן על פרשת', 'הרב דוד ווייטמן שליח', 'הרב שמואל קטן מספר' ...
                'ישיבת', 'על', 'בנושא', 'שליח', 'מספר', 'בתורת', 'לתלמידי', 'הנואמים', 'בהתוועדות', 'ברכבת', 'היכל',
                'בערב', 'הבאת', 'מפי', 'מאת', 'מנגן', 'בבית', 'ביום', 'בענין', 'בעניין', 'מייעני', 'מעייני', 'המזכיר',
                'שהחדר', 'שבעיר', 'שליט', 'בכינור'}
NAME_SKIP = {'שי'}              # 'נפתלי צבי שי ווייס': שי' (שיחי') inside a name, skipped
NUMERAL = re.compile('[יכלמנ]?[א-ט]|טו|טז')    # a part or chapter numeral after a name ('הרב ווכטר יא')
NAME_TAIL = {'שליטא', 'שיחי', 'שי', 'עה', 'זל', 'נע', 'שנת', 'אידיש', 'עברית', 'חלק', 'שיחה'}
NAME_SEP = ('-', '–', '—', '|', ',')


def title_speaker_spans(text):
    """[(name, at_end)] for each name a title or description gives after 'הרב' / 'ר' (title_speaker), with `at_end`:
    whether the name stands where this site credits a class's speaker, i.e. nothing but a year, a part, an honorific
    or a separator ('-', ',') follows it ('... הרב זושא וואלף שנת תשפ', 'הרב ישראל צבי גליצינשטיין - כינוס ...'),
    not inside a sentence about him ('מה עשה ר יוחנן גורדון ברכבת לפנות בוקר')."""
    u = unified()
    t = u.N.unify_quotes(u.N.strip_marks(text or '')).replace('\u202b', ' ').replace('\u202c', ' ')
    t = re.sub(r'(?<=[א-ת])-(?=[א-ת])', ' ', t)    # 'מיכאל-אהרן': one name
    t = re.sub(r'\s+ו(?=הרב\s)', ' ', t)        # 'והרב': a second speaker
    out = []
    for m in SPEAKER_LEAD.finditer(t):
        toks = t[m.end():].split()
        ws, i, sep = [], 0, False
        while i < len(toks):
            w = toks[i]
            n = u.N.norm(w)
            if n in ('ר', 'הרב'):
                if ws:
                    break                   # the next speaker
                i += 1
                continue                    # 'הרב ר מיכל'
            if n == 'מנחם' and i + 1 < len(toks) and u.N.norm(toks[i + 1]) == 'אב':
                break                       # מנחם אב, the month (מנחם is otherwise a first name: 'הרב מנחם מנדל גרונר')
            if ws and n in NAME_SKIP:
                i += 1
                continue
            if not n or not re.fullmatch('[א-ת]+', n) or n in SPEAKER_STOP or bare_year(w) or u.S.years_in(w) or \
                    (ws and NUMERAL.fullmatch(n)):
                break
            if not ws or ws[-1] != n:       # 'הרב אפרים אפרים דמיחובסקי'
                ws.append(n)
            i += 1
            if w.endswith(NAME_SEP):
                sep = True
                break
            if len(ws) == 3:
                break
        if not ws or (len(ws) == 1 and len(ws[0]) < 3):
            continue
        at_end = sep
        if not sep:
            at_end = True
            for w in toks[i:]:
                if w in NAME_SEP:
                    break
                n = u.N.norm(w)
                if n in ('ר', 'הרב'):
                    break                   # the next name
                if not n or n in NAME_TAIL or bare_year(w) or u.S.years_in(w) or NUMERAL.fullmatch(n) or \
                        re.fullmatch(r'[\d.\-/]+', n):
                    continue
                at_end = False
                break
        name = ' '.join(ws)
        if name not in [x for x, _ in out]:
            out.append((name, at_end))
    return out


def title_speaker(text):
    """([names], method) a farbrengen's title names as its speaker: 'הרב <one to three words>' or 'ר <words>' ('עם הרב
    ר מיכל וישצקי' -> 'מיכל וישצקי'), stopping at a part, year, day or note word (SPEAKER_STOP, a year, a number).
    Two names ('הרב אלטיין והרב גורביץ') come back as two; the caller keeps such a row speaker-less. Title-derived
    (method title_speaker): a name the archive's speaker list has no entry for, kept as text for review."""
    return [n for n, _ in title_speaker_spans(text)]


# ---------------------------------------------------------------- speaker names: one person, several spellings (2026-12-18)
#
# A name from a title (title_speaker) against unified's speakers, and the unmatched names against each other. Names
# are compared word by word on a spelling skeleton (name_fold): Yiddish and Hebrew spellings of one name agree
# ('גאלדבערג' / 'גולדברג', 'וועכטר' / 'ווכטר', 'גורעוויטש' / 'גורביץ'). A name is its surname (last word) and its
# first names; first names agree when one list is the other's subsequence ('משה' / 'יעקב משה', 'מיכאל אהרן' /
# 'מיכאל') or through a known short form (FIRST_NAME_ALIASES). Never a guess: a name that fits two speakers, or a bare
# surname that the texts also give with another first name, matches no one. Rule and counts: docs/archive-ingest.md
# "Speaker names: one person, several spellings".

NAME_DROP = {'ר', 'הרב', 'רב', 'רבי', 'הרהת', 'הרהח', 'הגהצ', 'הגהח', 'הרה', 'פרופ', 'שליטא', 'שיחי', 'הלוי', 'הכהן',
             'אדמור', 'מצאנז', 'זוועהיל', 'מטשערנאוויטש'}
# short forms and nicknames of a first name: each set is one name (spellings are folded by name_fold)
FIRST_NAME_ALIASES = [
    {'ליב', 'לייב', 'ליבל', 'לייבל', 'לייבעל', 'ליבעל'},
    {'צבי', 'הירש', 'הירשל', 'הערשל', 'הערש'},
    {'בער', 'בערל', 'בערעל', 'דובער', 'דוב', 'בערל'},
    {'אפרים', 'פישל', 'פישעל'},          # אפרים פישל: R' Fishel Demichovsky signs אפרים
    {'יוסף', 'יוסי', 'יוסל'},
    {'אלימלך', 'מיילך', 'מלך'},
    {'פנחס', 'פיניע', 'פניע', 'פיני'},
    {'זושא', 'זוסיא', 'זוסי'},
    {'שמריהו', 'שמערל', 'שמערעל'},
    {'אהרן', 'אהרון'},
    {'זאב', 'וועלוועל', 'וולוול'},
]
# names whose spelling no rule reaches (a typo, a letter swapped or lost), each checked on its rows: name -> speaker
NAME_HAND = {
    'דיישט': (58, 'דייטש with two letters swapped; his Likkutei Torah run'),
    'שלמה קלפן': (59, 'קפלן with two letters swapped'),
    'נתו גורארי': (47, 'נתן with the last letter mistyped'),
    'יוסף יצחק יעבסאהן': (23, 'יעקבסאהן with the ק lost'),
    'יוסף יצחק גייקובסון': (23, "ג'ייקובסון, the English-style spelling of יעקבסאהן (R' Yossi Jacobson)"),
    'אהרן דוד גאנץ': (32, 'גאנז spelt with ץ'),
    'שבתי סבלטיצקי': (45, 'סלבטיצקי with two letters swapped'),
    'אברהם ברוך פעווזנער': (55, 'פבזנר in Yiddish spelling, וו for ב'),
    'נדל ווכטר': (82, 'מנדל with the מ lost (c-7qq, under R\' Deitsch\'s list: in the texts, so a bare ווכטר is not taken from him)'),
    'יחקאל סופר': (28, 'יחזקאל with the ז lost'),
    'זלמן פרקש': (85, "owner, 2026-12-18: R' Asher Farkash (85; his rows are farbrengens at מעייני ישראל too)"),
    'אפרים פיקרסקי': (14, "owner, 2026-12-22: the older R' Ephraim Piekarski, of Crown Heights (HM 14 and otzer's own spelling "
                          "of him); his one item here, c-7mf, is HM 3565"),
    'נפתלי צבי ווייס': (1557, "2026-12-21: the @chassidus channel's teacher צבי ווייס / נפתלי צבי ווייס is merged into 1557 "
                              "הערשל ווייס (unified/scripts/source_speakers.py); his halacha classes, as the site's 'צבי ווייס'"),
    'מנדל פרלוב': (72, "Yehuda, 2026-12-30: R' Mendel Perlow (פערלאוו); one talk, c-8od"),
}


def name_fold(word):
    """A name word's spelling skeleton: no quote marks, final letters as plain ones, the -ovitch ending as Hebrew writes
    it ('וויטש' -> 'ביץ'), then every non-initial א ע ו י and a final ה dropped. 'גאלדבערג', 'גולדברג' -> 'גלדברג'."""
    u = unified()
    w = u.N.strip_quotes(word or '')
    w = re.sub('(?:וו?יטש|וו?יץ|ביטש)$', 'ביץ', w)
    w = u.N.unfinal(w)
    if len(w) > 2 and w.endswith('ה'):
        w = w[:-1]
    return w[:1] + re.sub('[אעוי]', '', w[1:])


def first_fold(word):
    """A first name's spelling, folded more gently than a surname's (name_fold would make שלמה and שלום one): no
    quote marks, final letters as plain ones, non-initial א and ע dropped, וו and יי as one letter, a final ה dropped.
    'מענדל' / 'מנדל', 'לייבל' / 'ליבל', 'גדליה' / 'גדלי'."""
    u = unified()
    w = u.N.unfinal(u.N.strip_quotes(word or ''))
    if len(w) > 2 and w.endswith('ה'):
        w = w[:-1]
    w = w[:1] + re.sub('[אע]', '', w[1:])
    return w.replace('וו', 'ו').replace('יי', 'י')


_ALIAS = {}


def _alias(word):
    if not _ALIAS:
        for i, group in enumerate(FIRST_NAME_ALIASES):
            for a in group:
                _ALIAS[first_fold(a)] = f'#{i}'
    return _ALIAS.get(word, word)


def name_words(name):
    """A name's words as title_speaker and the speaker list write them, without titles (NAME_DROP), the parenthesised
    nickname, and a word repeated. 'הכהן' / 'הלוי' as the last word is the surname ('אשר לעמיל הכהן' -> 'כהן')."""
    u = unified()
    t = u.N.unify_quotes(u.N.strip_marks(name or ''))
    t = re.sub(r'\([^)]*\)', ' ', t)
    ws = [w for w in u.N.norm(t).split() if re.fullmatch('[א-ת]+', w) and (w not in NAME_DROP or w in ('הכהן', 'הלוי'))]
    out = []
    for i, w in enumerate(ws):
        if w in ('הכהן', 'הלוי'):
            if i < len(ws) - 1:
                continue
            w = w[1:]
        if not out or out[-1] != w:
            out.append(w)
    return out


def first_names_fit(q, s, alias=False):
    """How a name's folded first names `q` sit with a speaker's `s`, as sets (order and repeats aside: 'שלום חיים' /
    'חיים שלום'): 'sub' when every one of q is in s (q may leave names out: 'משה' / 'יעקב משה', and an empty q),
    'super' when q adds names to all of s ('מיכאל אהרן' / 'מיכאל'), None when each has a name the other lacks.
    Through FIRST_NAME_ALIASES when `alias`."""
    if alias:
        q, s = [_alias(x) for x in q], [_alias(x) for x in s]
    qs, ss = set(q), set(s)
    return 'sub' if qs <= ss else 'super' if ss <= qs else None


def first_names_agree(a, b, alias=False):
    """Whether two lists of folded first names can be one person's (first_names_fit either way)."""
    return first_names_fit(a, b, alias) is not None


GUEST_MAX = 4       # videos


def guest_speakers(speakers, channel_teachers):
    """The speaker ids SpeakerNames takes for guests: source teachers (unified `method` source_teacher) known only from
    the teachers' Drives, or from at most GUEST_MAX videos of the @chassidus channel (`channel_teachers`, the rows of
    ytchassidus/data/new_speakers). Without this every guest added to the archive takes bare surnames away from the
    teacher they always meant (2026-12-30: 47 rows here)."""
    few = {f"ytchassidus:{r['new_speaker']}" for r in channel_teachers if (r['items'] or 0) <= GUEST_MAX}
    return {s['speaker_id'] for s in speakers if s.get('method') == 'source_teacher' and s.get('source_ids')
            and all(x in few or x.startswith('drives:') for x in s['source_ids'])}


class SpeakerNames:
    """Match a name from a title to one of unified's speakers (`speakers` rows: speaker_id, name_he, is_person).
    `corpus`: every name the texts give (title_speaker over all titles and descriptions), so that a bare surname
    matches only when no text gives that surname with another first name ('גרונר' with 'לייבל גרונר' and 'מנחם
    מנדל גרונר' about: none).
    `guests` (guest_speakers): speakers another source names once or twice. A surname alone never means one of them
    (`why` 'guest'), and a teacher of the archive keeps his: 'הרב דייטש' stays R' Chaim Shalom's though a Meir Deitsch once spoke elsewhere.

    match(name) -> (speaker_id or None, method, candidates, why):
      title_name_hand         NAME_HAND
      title_speaker_name      the name (two words or more) ends one speaker's name exactly (as before 2026-12-18)
      title_speaker_surname   one word that ends one speaker's name exactly, and only one's
      title_name_normalised   the surname's skeleton is one speaker's and the first names agree
      title_surname_unique    one word whose skeleton only one speaker's surname has
      title_first_name_alias  as title_name_normalised through a short form of a first name ('זלמן' / 'שניאור זלמן'
                              agree without it; 'הירשל' / 'צבי', 'פישל' / 'אפרים' need it)
    no match: method '' and `why` one of 'several' (two or more speakers fit: candidates), 'first_name_longer' (the
    text adds a first name to a speaker's and other speakers share the surname), 'first_name_differs' (the
    surname is a speaker's, the first name another: candidates), 'surname_elsewhere' (a bare surname the texts also
    give with another first name), 'none'."""

    def __init__(self, speakers, corpus=(), guests=()):
        self.guests = set(guests)
        self.exact, self.by_sur = [], collections.defaultdict(list)
        for s in speakers:
            if s.get('speaker_id') is None or not s.get('name_he') or s.get('is_person') is False:
                continue
            name = s['name_he']
            u = unified()
            name = u.N.unify_quotes(name)
            if "ר'" in name.split()[1:]:            # 'הגה"צ מצאנז זוועהיל ר' שאול יהודה פריזאנט': the name after ר'
                name = name.split("ר'", 1)[1]
            variants = [name]
            nick = re.search(r'(\S+)\s*\(([^)]*)\)', name)    # 'אלימלך (מיילך) צוויבל': also 'מיילך צוויבל'
            if nick:
                variants.append(name.replace(nick.group(0), nick.group(2)))
            for v in variants:
                ws = name_words(v)
                if not ws:
                    continue
                self.exact.append((s['speaker_id'], ws))
                f = [name_fold(w) for w in ws]
                self.by_sur[f[-1]].append((s['speaker_id'], [first_fold(w) for w in ws[:-1]]))
        self.corpus = collections.defaultdict(set)      # folded surname -> {names with a first name}
        for n in corpus:
            ws = name_words(n)
            if len(ws) >= 2:
                self.corpus[name_fold(ws[-1])].add(n)

    def _elsewhere(self, sur, sid):
        """The names the texts give with this surname and a first name that is not speaker `sid`'s (a name the rules
        give to `sid` anyway, such as a typo in NAME_HAND, aside)."""
        firsts = [fs for s, fs in self.by_sur[sur] if s == sid]
        out = []
        for c in sorted(self.corpus[sur]):
            cf = [first_fold(w) for w in name_words(c)[:-1]]
            if not any(first_names_agree(cf, fs, alias=True) for fs in firsts) and self.match(c)[0] != sid:
                out.append(c)
        return out

    def match(self, name):
        q = name_words(name)
        if name in NAME_HAND or ' '.join(q) in NAME_HAND:
            return NAME_HAND.get(name, NAME_HAND.get(' '.join(q)))[0], 'title_name_hand', [], ''
        if not q:
            return None, '', [], 'none'
        f = [name_fold(w) for w in q]
        cands = self.by_sur.get(f[-1], [])
        sids = sorted({s for s, _ in cands})
        sids = [s for s in sids if s not in self.guests] or sids
        exact = sorted({s for s, ws in self.exact if ws[-len(q):] == q})
        if len(q) >= 2 and len(exact) == 1:
            return exact[0], 'title_speaker_name', [], ''
        if len(q) == 1:
            exact = [s for s in exact if s in sids]
            if len(sids) != 1:
                return None, '', sids, 'several' if sids else 'none'
            if sids[0] in self.guests:
                return None, '', sids, 'guest'
            if self._elsewhere(f[-1], sids[0]):
                return None, '', sids, 'surname_elsewhere'
            return sids[0], 'title_speaker_surname' if exact == sids else 'title_surname_unique', [], ''
        # first names: the speaker's may hold more than the text's ('משה' of 'יעקב משה'); the text's may hold more than
        # the speaker's ('מיכאל אהרן' of 'מיכאל') only where one speaker has the surname: 'יעקב אייזיק לנדא' is not
        # 'יעקב לנדא' (80) while 141, 142 and 192 are Landaus too
        for alias, how in ((False, 'title_name_normalised'), (True, 'title_first_name_alias')):
            fit = {s: first_names_fit([first_fold(w) for w in q[:-1]], fs, alias) for s, fs in cands}
            sub = sorted({s for s, x in fit.items() if x == 'sub'})
            sup = sorted({s for s, x in fit.items() if x == 'super'} - set(sub))
            if len(sub) == 1 and not sup or not sub and len(sup) == 1 and len(sids) == 1:
                return (sub or sup)[0], how, [], ''
            if len(sub) > 1:
                return None, '', sub, 'several'
            if sup:
                return None, '', sorted(set(sub) | set(sup)), 'first_name_longer'
        return None, '', sids, 'first_name_differs' if sids else 'none'


def group_names(counts, matcher):
    """{name: the name to show} for names no speaker matched (`counts`: name -> rows), so that one person's spellings
    show as one: names whose surnames have one skeleton and whose first names agree (first_names_agree, with short
    forms) join, shown as the fullest spelling (most words, then most rows, then the first in Hebrew order); a bare
    surname joins only when its surname has one such group and no archive speaker ('גורביץ' stays: speakers 127 and 191
    have it). A name that would join two groups stays alone."""
    by_sur = collections.defaultdict(list)
    for n in counts:
        q = name_words(n)
        if q:
            by_sur[name_fold(q[-1])].append((n, [first_fold(w) for w in q[:-1]]))
    out = {}
    for sur, names in by_sur.items():
        full = sorted([x for x in names if x[1]], key=lambda x: (-len(x[1]), -counts[x[0]], x[0]))
        groups = []                                     # [[(name, firsts), ...]]
        for n, fs in full:
            fit = [g for g in groups if all(first_names_agree(fs, gf, alias=True) for _, gf in g)]
            if len(fit) == 1:
                fit[0].append((n, fs))
            elif not fit:
                groups.append([(n, fs)])
            else:
                out[n] = n                              # fits two people: alone
        reps = []
        for g in groups:
            rep = sorted(g, key=lambda x: (-len(x[1]), -counts[x[0]], x[0]))[0][0]
            reps.append(rep)
            for n, _ in g:
                out[n] = rep
        for n in (n for n, fs in names if not fs):
            out[n] = reps[0] if len(reps) == 1 and not matcher.by_sur.get(sur) else n
    return out


def short_year(text, added):
    """A class year written in two letters without the thousands and hundreds ('סט' 5769, 'עב' 5772) or with the
    hundreds but no ת ('שע' 5770, 'שסח' 5768), as farbrengen titles and descriptions on this site write it
    (method desc_short_year / title_short_year): the text's only word, the word after 'שנת', or the text's last word.
    Later than 5752 and not starting after the upload day (+1 day). None when there is none."""
    if not text or not added:
        return None
    u = unified()
    D = u.D
    toks = [u.N.strip_quotes(u.N.unify_quotes(w)) for w in text.split()]
    # the last word, unless it ends a name ('הרב מייזליש עה': ע"ה, not 5775)
    cands = [toks[-1]] if toks and not any(w in ('הרב', 'ר', 'הר') for w in toks[-4:-1]) else []
    cands += [toks[i + 1] for i, w in enumerate(toks[:-1]) if w == 'שנת']
    up = datetime.date.fromisoformat(added)
    for c in cands:
        y = None
        if re.fullmatch('ש[ס-צ][א-ט]?', c):
            y = bare_year('ת' + c)
        elif re.fullmatch('[סעפ][א-ט]?', c) and len(c) == 2:
            y = bare_year('תש' + c)
        if y and y > LATE_YEAR and datetime.date.fromordinal(D.new_year(y)) <= up + datetime.timedelta(days=1):
            return y
    return None


# ---- words a title states (2026-12-21; ytchassidus/docs/archive-ingest.md "Data gaps the mini-sites found")
MEMORY = re.compile(r'(?<![א-ת])(זכרונות|זיכרונות|זכרונותיו)(?![א-ת])|\bmemories\b|\breminiscences\b', re.I)
CLASS_ON = re.compile(r'(?<![א-ת])(?:שיעור|שיעורים)\s+ב(\S.*)')
_CLASS_ON_LABELS = []


LITURGY = re.compile(r'(?<![א-ת])[ו]?(?:מלכיות|מלכויות|מלכות)\s*,?\s*[ו]?(?:זכרונות|זיכרונות)(?![א-ת])'
                     r'|(?<![א-ת])[ו]?(?:זכרונות|זיכרונות)\s*,?\s*[ו]?(?:שופרות|ומלכיות)(?![א-ת])')


def memory_words(text):
    """['genre:story'] when the title says it is memories ('זכרונות מהרבי בחנוכה', 'Pesach memories'): a person's
    memories of the Rebbe are stories in the archive's genres; else []. Not Rosh Hashana's Malchiyos, Zichronos and
    Shofros ('ביאור על מלכיות זכרונות שופרות'), the blessings, which are no memories. Method `title_genre_word`."""
    t = LITURGY.sub(' ', text or '')
    return ['genre:story'] if MEMORY.search(t) else []


def class_on_topics(title):
    """The topic a title names as what a class is on, 'שיעור ב<topic>' ('שיעור בי"ג עיקרים בנושא …' -> topic
    yud_gimmel_ikkarim, 'שיעור באחדות השם', 'שיעור בהלכות שבת', 'שיעור במשיח וגאולה'), where the classifier misses the
    topic because of the prefix ב. A Hebrew label or alias of unified's topics vocabulary (topic_alias), in norm form,
    the longest that fits; [] when none. Only after 'שיעור': a prefixed label elsewhere is as often another word
    ('וסדר השתלשלות של הדידן נצח' is no Seder Hishtalshelus). Method `title_topic_class_on`."""
    u = unified()
    if not _CLASS_ON_LABELS:
        _CLASS_ON_LABELS.extend(sorted(((u.N.norm(k), v) for k, v in u.v.topic_alias.items()
                                        if re.search('[א-ת]', k) and u.N.norm(k)), key=lambda kv: -len(kv[0])))
    m = CLASS_ON.search(u.N.norm(title or ''))
    if not m:
        return []
    rest = m.group(1) + ' '
    for lab, tid in _CLASS_ON_LABELS:
        if rest.startswith(lab + ' '):
            return [f'topic:{tid}']
    return []


def ytchassidus_rules():
    """ytchassidus/scripts/rules.py, the channel's name rule (Hebrew and English spellings), as module
    `ytchassidus_rules`, loaded by path: this folder has a rules.py of its own."""
    if 'ytchassidus_rules' in sys.modules:
        return sys.modules['ytchassidus_rules']
    spec = importlib.util.spec_from_file_location('ytchassidus_rules',
                                                  os.path.join(MONO, 'ytchassidus', 'scripts', 'rules.py'))
    mod = importlib.util.module_from_spec(spec)
    sys.modules['ytchassidus_rules'] = mod
    spec.loader.exec_module(mod)
    return mod
