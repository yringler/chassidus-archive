"""When each recording was given: the class-date columns of `recordings` (gap 1 of the speaker mini-sites).

Not a stage. `recordings.run` calls `apply(ctx, rows)` once, after the title parses (one marked hook).
Findings, counts and examples: ../docs/class-dates.md. Tests: python3 -I scripts/test_dates.py.

Why a rule is needed: neither site has a field for when a class was given. `year` on recordings is the
year of the TEXT (the maamar's year, the sicha's date), not of the class. What the sources do have:
  - otzer: the upload time of each file (media.date); the ID3 date tags of some files
    (../otzer/data/catalog/media_dates/, O5 capture); and, for a few speakers, the class's Hebrew date
    or year written into the title and the file name ('הגה״ח הרב וועכטר שליט״א – ה' סיון תשפ״ה – …');
  - HM: no date field at all (the item record has none); the R2 Last-Modified of the audio file
    (hosting/media_head, a ceiling); and the file name, which for most speakers' series is
    '<text title>_<text year>_page_<n>_<speaker's name>_<CLASS YEAR>_<series code>_part_<n>'.

Columns (all on recordings):
  taught_year        Hebrew year the class was given (5778), or null
  recorded_date      ISO Gregorian date ('2024-06-12') when the source states the day, else null
  recorded_cal       the day as a calendar subject sid ('cal:10-03' = 3 Tammuz; Tishrei = 01, Adar I = 13), else null
  date_precision     'day' | 'hebrew_year' | null
  date_method        how taught_year / recorded_date were read (STATED dates only; never an upload time):
    hm_filename_date        HM file of the Rebbe's own talk (speaker REBBE_SPEAKERS) named by its Hebrew date:
                            '5739-12-06d Sicha 3' (Tishrei = 01, '06b' Adar II) or '12-14-5739_14_adar,_5739_1_krma'.
                            The recording is of that talk, so the talk's date is the recording's date
    hm_filename_farbrengen  HM file of a chassidim's farbrengen (series code 'his<n>', HM folder
                            'התוועדות חסידים' / 'התוועדויות'): the occasion's date or year starts the name
                            ('19_kislev_5756_01_…_his210', 'succos_5775_04_reb_yosef_yitzchok_ofen_his143')
    hm_filename_year        HM file name: a year 5700+ AFTER the speaker's name ('…_reb_yoel_kahn_5778_mr187-d').
                            A year before the name is the text's ('bachodesh_hashlishi_5729_page_299_…')
    title_date, title_year  the recording's title: a Hebrew date or year LATER THAN 5752 (see LATE_YEAR)
    filename_date, filename_year   the same in the file name (otzer URL, HM file name)
    id3_year                otzer: an ID3 `year` tag that is a Hebrew year later than 5752 (media_dates)
    cluster                 copied from a tier-A duplicate (the same audio) in the same cluster
  date_ceiling       ISO date (or 'YYYY') the recording existed by: the class was given ON OR BEFORE it.
                     An upper bound only, never the class date: the earliest of
  date_ceiling_method  otzer_upload (otzer media.date: when the file reached the site), id3_date / id3_year
                     (otzer ID3 TYER+TDAT: when the file was made or tagged, often a batch), hm_file_modified
                     (HM R2 Last-Modified: when the file was last written; 17,303 files share 3 June 2024, the
                     bulk upload), each over the row and its tier-A cluster

LATE_YEAR: a year later than 5752 cannot be the year of a text studied in these archives (the Rebbe's last
talks were in Adar I 5752; every other author is earlier), so a later year in a title or file name is the
year of the class (or of the speaker's farbrengen), wherever it stands. It must look like a year: a 4-digit
5xxx, or Hebrew letters with a quote mark, an ה' prefix, or right after 'שנת' or a month name ('תעשה' is
not 5775). Years up to 5752 are read only by position (hm_filename_*), never from a title.

Checks: a stated date later than the row's ceiling (its Hebrew year starting after the ceiling) is dropped
(counted in summary as `dates_rejected_after_ceiling`), with one day of grace: a Hebrew day begins at the
previous sunset, so an evening farbrengen 'of 24 Tevet' happens on the Gregorian day before. recorded_date
is the Gregorian date of the Hebrew day's daytime. Speaker SCHEDULE_SPEAKERS ('Sicha Yomi') is skipped:
its titles and file names are the day the daily sicha is scheduled for ('5787-03-25' is June 2027), not
when it was recorded.
"""
import collections
import datetime
import re
import urllib.parse

import norm

REBBE_SPEAKERS = (87,)        # speakers whose recordings are the Rebbe's own talks ('The Rebbe', HM author 87)
LATE_YEAR = 5752              # years after this are class years wherever they stand (docstring)
MIN_CLASS_YEAR = 5700         # hm_filename_year: a year after the speaker's name, from here on
SCHEDULE_SPEAKERS = (215,)    # 'Sicha Yomi': titles and file names give the day the sicha is scheduled for
COLUMNS = ('taught_year', 'recorded_date', 'recorded_cal', 'date_precision', 'date_method',
           'date_ceiling', 'date_ceiling_method')

# ---------------------------------------------------------------- Hebrew calendar (Calendrical Calculations)
# Months are numbered as the cal: sids: 01 Tishrei .. 05 Shevat, 06 Adar (Adar II in a leap year), 13 Adar I,
# 07 Nisan .. 12 Elul.
EPOCH = -1373427              # R.D. (= date.toordinal()) of 1 Tishrei AM 1 (CC's hebrew-epoch)


def is_leap(y):
    return (7 * y + 1) % 19 < 7


def _elapsed(y):
    months = (235 * y - 234) // 19
    parts = 12084 + 13753 * months
    days = 29 * months + parts // 25920
    return days + 1 if (3 * (days + 1)) % 7 < 3 else days


def _correction(y):
    ny0, ny1, ny2 = _elapsed(y - 1), _elapsed(y), _elapsed(y + 1)
    if ny2 - ny1 == 356:
        return 2
    if ny1 - ny0 == 382:
        return 1
    return 0


def new_year(y):
    """R.D. of 1 Tishrei of Hebrew year y."""
    return EPOCH + _elapsed(y) + _correction(y)


def month_lengths(y):
    """[(cal month number, days)] in order from Tishrei."""
    n = new_year(y + 1) - new_year(y)
    ches = 30 if n % 10 == 5 else 29
    kis = 29 if n % 10 == 3 else 30
    adar = [(13, 30), (6, 29)] if is_leap(y) else [(6, 29)]
    return ([(1, 30), (2, ches), (3, kis), (4, 29), (5, 30)] + adar +
            [(7, 30), (8, 29), (9, 30), (10, 29), (11, 30), (12, 29)])


def to_gregorian(y, m, d):
    """Hebrew (year, cal month, day) -> datetime.date, or None if there is no such day."""
    if y < 3762 or d < 1:
        return None
    rd = new_year(y)
    for mm, n in month_lengths(y):
        if mm == m:
            return datetime.date.fromordinal(rd + d - 1) if d <= n else None
        rd += n
    return None


def hebrew_year_of(day):
    """The Hebrew year a Gregorian date falls in."""
    y = day.year + 3760
    return y + 1 if day.toordinal() >= new_year(y + 1) else y


# ---------------------------------------------------------------- month names
MONTHS_EN = {'tishrei': 1, 'tishri': 1, 'cheshvan': 2, 'marcheshvan': 2, 'mar_cheshvan': 2, 'kislev': 3,
             'tevet': 4, 'teves': 4, 'shevat': 5, 'shvat': 5, 'adar': 6, 'adar_ii': 6, 'adar_2': 6, 'adar_i': 13,
             'adar_1': 13, 'nisan': 7, 'nissan': 7, 'iyar': 8, 'iyyar': 8, 'sivan': 9, 'tamuz': 10, 'tammuz': 10,
             'av': 11, 'menachem_av': 11, 'elul': 12}
MONTHS_HE = {'תשרי': 1, 'חשון': 2, 'חשוון': 2, 'מרחשון': 2, 'מרחשוון': 2, 'כסלו': 3, 'כסליו': 3, 'טבת': 4,
             'שבט': 5, 'אדר': 6, 'ניסן': 7, 'אייר': 8, 'איר': 8, 'סיון': 9, 'סיוון': 9, 'תמוז': 10, 'אב': 11,
             'מנחם': 11, 'אלול': 12}


def cal_sid(m, d):
    return f'cal:{m:02d}-{d:02d}'


# ---------------------------------------------------------------- reading years and dates from text
_TOK = re.compile(r'[\s\-–—_,.()\[\]/:|]+')


def _he_tokens(s):
    s = norm.unify_quotes(norm.strip_marks(s or ''))
    s = re.sub(r'(?<=[א-ת])_(?=[א-ת]\b)', '"', s)     # x2mate-style 'תשפ_ד' / 'שליט_א' (quote made '_')
    return [t for t in _TOK.split(s) if t]


def _he_year(tok, prev):
    """5xxx if `tok` is written as a Hebrew year (quote mark, ה' prefix, or after שנת / a month), else None."""
    t = tok
    pref = t.startswith("ה'") and len(t) > 2
    if pref:
        t = t[2:]
    quoted = '"' in t or "'" in t
    rr = norm.strip_quotes(t)
    if not rr or len(rr) > 5 or not re.fullmatch('[א-ת]+', rr) or not rr.startswith('ת'):
        return None
    if not (quoted or pref or prev in ('שנת', 'בשנת') or norm.strip_quotes(prev or '') in MONTHS_HE):
        return None
    v = norm.gem(rr)
    return 5000 + v if v and 500 <= v <= 799 else None


def _he_day(tok):
    v = norm.parse_num(tok, maxlen=3)
    return v if v and 1 <= v <= 30 else None


def late_dates(s):
    """Every Hebrew year > LATE_YEAR in a Hebrew string, as (year, cal month or None, day or None), in order.
    A day and month written right before the year ('ה' סיון תשפ"ה', 'כ"ה מנחם אב תשפ"ה', 'ד אדר א' תשפ"ד')
    come with it."""
    toks = _he_tokens(s)
    out = []
    for k, tok in enumerate(toks):
        prev = toks[k - 1] if k else None
        y = _he_year(tok, prev)
        if not y or y <= LATE_YEAR:
            continue
        m = d = None
        j = k - 1
        if j >= 0 and toks[j] == 'שנת':
            j -= 1
        if j >= 1 and norm.strip_quotes(toks[j]) in ('א', 'ב') and toks[j - 1] == 'אדר':
            m, j = (13 if norm.strip_quotes(toks[j]) == 'א' else 6), j - 2
        elif j >= 1 and toks[j] == 'אב' and toks[j - 1] == 'מנחם':
            m, j = 11, j - 2
        elif j >= 0 and norm.strip_quotes(toks[j]) in MONTHS_HE:
            m, j = MONTHS_HE[norm.strip_quotes(toks[j])], j - 1
        if m and j >= 0:
            d = _he_day(toks[j])
        if m and not d:
            m = None
        out.append((y, m, d))
    for mt in re.finditer(r'(?<!\d)(5[7-9]\d\d)(?!\d)', s or ''):
        y = int(mt.group(1))
        if y > LATE_YEAR and all(y != o[0] for o in out):
            out.append((y, None, None))
    return out


def _lat_tokens(name):
    return [t for t in re.split(r'[^a-z0-9]+', (name or '').lower()) if t]


def surname(name_en):
    """Last word of an HM author's English name, lower case ('Reb Yoel Kahn' -> 'kahn'); None if none."""
    t = _lat_tokens(name_en)
    return t[-1] if t and t[-1] not in ('rebbe', 'various', 'yomi') else None


def hm_rebbe_date(file_name, cal):
    """('5739-12-06d Sicha 3' | '12-14-5739_14_adar,_5739_1_krma', the row's cal sids) -> (y, m, d) or (y, None,
    None) or None. In the first form months count from Tishrei (01) and 06 is Adar; '06b' is Adar II; in a leap
    year a plain 06 or 13 is Adar I or Adar II, decided by the row's cal day (else the day is left out)."""
    f = file_name or ''
    mt = re.match(r'(5\d{3})-(\d\d)(b?)-(\d\d)', f)
    if mt:
        y, m, d = int(mt.group(1)), int(mt.group(2)), int(mt.group(4))
        if mt.group(3) == 'b':                # '5746-06b-14g': the second Adar (Adar II)
            m = 6 if m == 6 and is_leap(y) else None
        elif m in (6, 13) and is_leap(y):
            hit = [mm for mm in (6, 13) if cal_sid(mm, d) in (cal or [])]
            m = hit[0] if len(hit) == 1 else None
        elif m == 13:
            m = None
        return (y, m, d) if m and to_gregorian(y, m, d) else (y, None, None)
    mt = re.match(r'\d\d-\d\d-(5\d{3})_(\d{1,2})_([a-z_]+?),_(5\d{3})', f)
    if mt and mt.group(1) == mt.group(4):
        y, d, m = int(mt.group(1)), int(mt.group(2)), MONTHS_EN.get(mt.group(3))
        return (y, m, d) if m and to_gregorian(y, m, d) else (y, None, None)
    return None


def hm_farbrengen_date(file_name):
    """A 'his<n>' (chassidim's farbrengen) file name -> (y, m, d) / (y, None, None) of the occasion, or None.
    '19_kislev_5756_01_…_his210' gives the day; 'succos_5775_04_…_his143' the year (the first 5xxx)."""
    t = _lat_tokens(file_name)
    if not any(re.fullmatch(r'his\d+', x) for x in t):
        return None
    for k, x in enumerate(t):
        if re.fullmatch(r'5[4-9]\d\d', x):
            y = int(x)
            m = d = None
            if k >= 2 and t[k - 1] in ('i', 'ii', '1', '2') and t[k - 2] == 'adar':
                m, j = (13 if t[k - 1] in ('i', '1') else 6), k - 3
            elif k >= 1 and t[k - 1] in MONTHS_EN:
                m, j = MONTHS_EN[t[k - 1]], k - 2
            if m and j >= 0 and t[j].isdigit():
                d = int(t[j])
            return (y, m, d) if m and d and to_gregorian(y, m, d) else (y, None, None)
    return None


def hm_year_after_speaker(file_name, name_en):
    """The first year >= MIN_CLASS_YEAR after the last occurrence of the speaker's surname in the file name."""
    s = surname(name_en)
    t = _lat_tokens(file_name)
    if not s or s not in t:
        return None
    k = len(t) - 1 - t[::-1].index(s)
    for x in t[k + 1:]:
        if re.fullmatch(r'5\d{3}', x) and int(x) >= MIN_CLASS_YEAR:
            return int(x)
    return None


# ---------------------------------------------------------------- ceilings
def _ceil_key(s):
    return s if len(s) == 10 else s + '-12-31'


def _min_ceiling(cands):
    cands = [c for c in cands if c and c[0]]
    return min(cands, key=lambda c: (_ceil_key(c[0]), c[1])) if cands else (None, None)


def _hm_modified(lm):
    try:
        return datetime.datetime.strptime(lm, '%a, %d %b %Y %H:%M:%S %Z').date().isoformat()
    except (TypeError, ValueError):
        return None


# ---------------------------------------------------------------- the rule
def stated(row, *, file_name=None, author_name=None, url_name=None, id3=None):
    """(year, month, day, method) for one recording from its own fields, or None. Order: the HM file name
    rules by position, then a late date (day first) in the title, then in the file name, then ID3."""
    cands = []
    if row['speaker_id'] in SCHEDULE_SPEAKERS:
        return None
    if row['src'] == 'hm':
        if row['speaker_id'] in REBBE_SPEAKERS:
            r = hm_rebbe_date(file_name, row.get('cal'))
            if r:
                cands.append(r + ('hm_filename_date',))
        r = hm_farbrengen_date(file_name)
        if r:
            cands.append(r + ('hm_filename_farbrengen',))
        y = hm_year_after_speaker(file_name, author_name)
        if y:
            cands.append((y, None, None, 'hm_filename_year'))
    name = url_name if row['src'] == 'otzer' else file_name
    for src, s in (('title', row.get('title')), ('filename', name)):
        ds = late_dates(s)
        for y, m, d in ds:
            if m and d:
                cands.append((y, m, d, f'{src}_date'))
                break
        else:
            if ds:
                cands.append((ds[0][0], None, None, f'{src}_year'))
    if id3 and id3.get('id3_year_kind') == 'hebrew' and int(id3['id3_year']) > LATE_YEAR:
        cands.append((int(id3['id3_year']), None, None, 'id3_year'))
    if not cands:
        return None
    pos = [c for c in cands if c[3].startswith('hm_filename')]
    if pos:
        best = next((c for c in pos if c[1]), pos[0])
    else:
        best = next((c for c in cands if c[1]), cands[0])
    return best


def fill(row, st, ceiling):
    """Write the COLUMNS of one row from a stated (y, m, d, method) and a (ceiling, method). Returns False
    when the stated date is later than the ceiling (then no stated date is written)."""
    row.update({k: None for k in COLUMNS})       # the columns, in COLUMNS order
    row['date_ceiling'], row['date_ceiling_method'] = ceiling
    if not st:
        return True
    y, m, d, how = st
    g = to_gregorian(y, m, d) if m and d else None
    if ceiling[0]:
        top = datetime.date.fromisoformat(_ceil_key(ceiling[0]))
        # a Hebrew day starts the evening before its Gregorian date, so an evening event may predate it by one day
        if (g and g - datetime.timedelta(days=1) > top) or (not g and new_year(y) - 1 > top.toordinal()):
            return False
    row.update(taught_year=y, date_method=how, date_precision='day' if g else 'hebrew_year',
               recorded_date=g.isoformat() if g else None, recorded_cal=cal_sid(m, d) if g else None)
    return True


def apply(ctx, rows):
    """Fill the class-date COLUMNS on every recordings row (see the module docstring)."""
    inp = ctx.inputs
    hm_items = inp.by_key('hm_items')
    authors = {a['id']: a for a in inp.hm_authors}
    head = {h['id']: h for h in inp.hm_media_head}
    media = inp.by_key('oz_media')
    id3 = inp.by_key('oz_media_dates') if inp.present('oz_media_dates') else {}
    own = {}
    for r in rows:
        if r['src'] == 'otzer':
            m = media[r['otzer_media_id']]
            c = [((m['date'] or '')[:10] or None, 'otzer_upload')]
            t = id3.get(r['otzer_media_id'])
            if t and t['id3_iso'] and not t['id3_after_upload']:
                c.append((t['id3_iso'], 'id3_date' if len(t['id3_iso']) == 10 else 'id3_year'))
            own[r['rid']] = c
        else:
            own[r['rid']] = [(_hm_modified((head.get(r['hm_item_id']) or {}).get('last_modified')),
                              'hm_file_modified')]
    # tier-A clusters are the same audio: they share the earliest ceiling and a stated date
    group = {}
    for c in ctx.rows('clusters'):
        if c['tier'] == 'A':
            for rid in c['member_rids']:
                group[rid] = c['member_rids']
    st_of, ceil_of = {}, {}
    for r in rows:
        if r['src'] == 'otzer':
            m = media[r['otzer_media_id']]
            st = stated(r, url_name=urllib.parse.unquote(m['url'].rsplit('/', 1)[-1]),
                        id3=id3.get(r['otzer_media_id']))
        else:
            it = hm_items[r['hm_item_id']]
            st = stated(r, file_name=it['file_name'],
                        author_name=(authors.get(it['author_id']) or {}).get('name_en'))
        st_of[r['rid']] = st
    for r in rows:
        ceil_of[r['rid']] = _min_ceiling([c for rid in group.get(r['rid'], [r['rid']]) for c in own.get(rid, [])])
    rejected = collections.Counter()
    ctx.state['dates.rejected'] = rej = []     # [(rid, (y, m, d, method), ceiling)]: stated dates after the ceiling
    for r in rows:
        st = st_of[r['rid']]
        if not st:
            for rid in group.get(r['rid'], []):
                o = st_of.get(rid)
                if o and o[3] != 'cluster':
                    st = o[:3] + ('cluster',)
                    break
        if not fill(r, st, ceil_of[r['rid']]):
            rejected[st[3]] += 1
            rej.append((r['rid'], st, ceil_of[r['rid']]))
            fill(r, None, ceil_of[r['rid']])
    meth = collections.Counter(r['date_method'] for r in rows if r['date_method'])
    for k, n in sorted(meth.items()):
        ctx.fact(f'dates_method_{k}', n)
    ctx.fact('dates_taught_year', sum(1 for r in rows if r['taught_year']))
    ctx.fact('dates_day', sum(1 for r in rows if r['date_precision'] == 'day'))
    ctx.fact('dates_rejected_after_ceiling', sum(rejected.values()))
    for k, n in sorted(collections.Counter(r['date_ceiling_method'] or 'none' for r in rows).items()):
        ctx.fact(f'dates_ceiling_{k}', n)
    ctx.log(f'class dates: {sum(meth.values())} stated ({dict(meth)}), rejected {dict(rejected)}')


def split(rows):
    """Take the COLUMNS off the recordings rows (`apply` set them) and return them as the rows of the dataset
    `recording_dates/` (key rid, sorted): one row per recording with a stated date or a ceiling. They are a
    side dataset, as `recording_facts/` is, because `recordings/` is at its shard and manifest size limits
    (the merge of 2026-12-14, pipeline d1-13; ../docs/class-dates.md)."""
    out = []
    for r in rows:
        v = {k: r.pop(k) for k in COLUMNS}
        if v['date_method'] or v['date_ceiling']:
            out.append({'rid': r['rid'], **v})
    out.sort(key=lambda x: x['rid'])
    return out
