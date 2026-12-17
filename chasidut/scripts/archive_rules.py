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
  gregorian_date(desc, added)     a Gregorian date written in the description, checked by its weekday and the upload
                                  date (`desc_gregorian_weekday`, `desc_gregorian`)
  hebrew_date(text, added)        a Hebrew date or year later than 5752 in the title or description, by unified's
                                  dates.late_dates, checked against the upload date (`title_hebrew_date`, ...)
  quality(item, r2)               stub / deleted / no_audio flags
  language_word(text)             a language named in the title or description (`text_language_word`)
"""
from __future__ import annotations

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
    _CACHE['u'] = u
    return u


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


def quality(item, r2_status):
    """[flags]: `deleted` (the title says נמחק), `stub` (0 < duration < 2 minutes), `no_audio` (the copy is lost or
    failed, or, before the upload's record, neither the mp3 nor the mp4 answered 200 at capture)."""
    out = []
    if DELETED.search(item.get('title_he') or ''):
        out.append('deleted')
    d = item.get('duration_s')
    if d and d < STUB_SECONDS:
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
