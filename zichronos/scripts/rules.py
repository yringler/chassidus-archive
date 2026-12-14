"""Every rule that derives a field from text, in one place. Tested by test_rules.py.

Three families (see docs/derived-fields.md for the rules, counts and known errors):

1. month_of / day_of: the month and day of the Hebrew year a recording belongs to, from its title.
   A faithful port of zichronos.app's own app.js rule (monthOf/dayOf), which is how the site's
   "Through the year" pages are arranged. Source fields `month`/`day` win where the feed has them.
2. parse_subject: the place in the year of a subject of Rabbi Seligson's index
   ("14 Kislev", "Yud Shevat 5710", "Year 5712 (1951–52)", "Chanukah", "770").
3. label_parts / years_in: part counts and Hebrew/Gregorian years named in a label or title
   ("5739, 50th anniversary, 2 parts").
"""
import re

# Month keys are the Intl hebrew-calendar keys app.js uses; names are the Rabbi's spellings (app.js MONTHS).
MONTH_KEYS = ['tishri', 'heshvan', 'kislev', 'tevet', 'shevat', 'adar', 'nisan', 'iyar', 'sivan', 'tamuz', 'av', 'elul']
MONTH_NAMES = {'tishri': 'Tishrei', 'heshvan': 'Cheshvan', 'kislev': 'Kislev', 'tevet': 'Teves', 'shevat': 'Shvat',
               'adar': 'Adar', 'nisan': 'Nissan', 'iyar': 'Iyar', 'sivan': 'Sivan', 'tamuz': 'Tammuz',
               'av': 'Menachem Av', 'elul': 'Elul'}
MONTH_ORDER = {k: i + 1 for i, k in enumerate(MONTH_KEYS)}   # 1 = Tishrei ... 12 = Elul (the site's order)
SLUG = {'tishri': 'tishrei', 'heshvan': 'cheshvan', 'kislev': 'kislev', 'tevet': 'teves', 'shevat': 'shvat',
        'adar': 'adar', 'nisan': 'nissan', 'iyar': 'iyar', 'sivan': 'sivan', 'tamuz': 'tammuz', 'av': 'av', 'elul': 'elul'}

# ---------------------------------------------------------------- 1. app.js monthOf / dayOf, ported
I = re.I
TITLE_MONTH = {   # app.js MONTHS[k][1]: what to look for in titles each month
    'tishri': re.compile(r'tishrei|rosh hashana|yom kippur|sukk?os|succos|simchas torah|shmini atzeres|shemini', I),
    'heshvan': re.compile(r'cheshvan|chesvan', I),
    'kislev': re.compile(r'kislev|chanuka', I),
    'tevet': re.compile(r'teves|tevet', I),
    'shevat': re.compile(r'shvat|shevat', I),
    'adar': re.compile(r'\badar|\bpurim', I),
    'nisan': re.compile(r'nissan|nisan|pesach(?! sheni| oritz)|haggada|\bmatz', I),
    'iyar': re.compile(r'iyy?ar|lag b|pesach sheni', I),
    'sivan': re.compile(r'sivan|shvuos|shavuos', I),
    'tamuz': re.compile(r'tamm?uz', I),
    'av': re.compile(r'\bav\b|tisha|three weeks|chazon', I),
    'elul': re.compile(r'elul|slichos', I),
}
MONTH_NAME_RE = {   # app.js MONTH_NAME
    'tishri': re.compile(r'tishrei', I), 'heshvan': re.compile(r'chesh?van', I), 'kislev': re.compile(r'kislev', I),
    'tevet': re.compile(r'teves|tevet', I), 'shevat': re.compile(r'shvat|shevat', I), 'adar': re.compile(r'adar', I),
    'nisan': re.compile(r'nissan|nisan', I), 'iyar': re.compile(r'iyy?ar', I), 'sivan': re.compile(r'sivan', I),
    'tamuz': re.compile(r'tamm?uz', I), 'av': re.compile(r'\bav\b', I), 'elul': re.compile(r'elul', I),
}
DAY_UNITS = {'alef': 1, 'aleph': 1, 'beis': 2, 'bais': 2, 'gimel': 3, 'gimmel': 3, 'dalet': 4, 'daled': 4, 'hei': 5,
             'hey': 5, 'heh': 5, 'vov': 6, 'vav': 6, 'zayin': 7, 'ches': 8, 'tes': 9}
DAY_TENS = {'yud': 10, 'chof': 20, 'chaf': 20, 'lamed': 30}
FEAST_DAY = {   # app.js FEAST_DAY; a day over 30 sorts after the month's days (Zos Chanuka)
    'tishri': [(r'rosh hashana|tashlich', 1), (r'tzom gedal', 3), (r'yom kippur', 10), (r'sukk?os|succos', 15),
               (r'hoshana rab', 21), (r'shmini atzeres|shemini', 22), (r'simchas torah', 23)],
    'kislev': [(r'zos chanuka', 32), (r'chanuka', 25)],
    'tevet': [(r'asara b|tenth of', 10)],
    'adar': [(r'shushan purim', 15), (r'purim', 14)],
    'nisan': [(r'acharon shel pesach', 22), (r'tahalucha|shvi+ shel pesach', 21), (r'second night of pesach', 16),
              (r'erev pesach', 14), (r'pesach|haggada|seder', 15), (r'matz', 14)],
    'iyar': [(r'pesach sheni', 14), (r'lag b', 18)],
    'sivan': [(r'shvuos|shavuos', 6)],
    'av': [(r'tisha', 9), (r'chazon', 8)],
    'elul': [(r'chai elul', 18), (r'slichos', 25)],
}
FEAST_DAY = {k: [(re.compile(p, I), d) for p, d in v] for k, v in FEAST_DAY.items()}
_NUM_BEFORE = re.compile(r'(?:^|[^\d])(\d{1,2})(?:st|nd|rd|th)?(?:\s*-\s*\d{1,2}(?:st|nd|rd|th)?)?(?:\s+day)?(?:\s+of)?[\s(]*$')


def month_of(title, src_month=None):
    """The month key a recording belongs to: source `month` if given, else the month named first in the title."""
    if src_month:
        return src_month
    best, at = None, None
    for k in MONTH_KEYS:
        m = TITLE_MONTH[k].search(title)
        if m and (at is None or m.start() < at):
            best, at = k, m.start()
    return best


def day_of(title, key, src_month=None, src_day=None):
    """app.js dayOf: the day of month `key` the title is about; 0 = the month as a whole, >30 = after its days."""
    if src_month == key and src_day:
        return src_day
    m = MONTH_NAME_RE[key].search(title)
    if m:
        before = re.sub(r'menachem\s*$', '', title[:m.start()].lower())
        num = _NUM_BEFORE.search(before)
        if num and 1 <= int(num.group(1)) <= 30:
            return int(num.group(1))
        words = [w for w in re.split(r"[^a-z']+", before) if w]
        i = len(words)
        while i > 0 and (words[i - 1] in DAY_UNITS or words[i - 1] in DAY_TENS or words[i - 1] in ('and', 'of', 'the', 'tu', 'chai')):
            i -= 1
        day = [w for w in words[i:] if w not in ('and', 'of', 'the')]
        if day:
            a = day[0]
            c = day[1] if len(day) > 1 else None
            if a == 'tu':
                return 15
            if a == 'chai':
                return 18
            if a == 'tes' and c in ('vov', 'vav'):
                return 15
            if a == 'tes' and c == 'zayin':
                return 16
            if a in DAY_TENS:
                return DAY_TENS[a] + (DAY_UNITS[c] if c in DAY_UNITS else 0)
            if a in DAY_UNITS:
                return DAY_UNITS[a]
        if re.search(r'(rosh chodesh|\brc)\s*$', before):
            return 1
        if re.search(r"chamisha asar\s*b?['’]?\s*$", before):
            return 15
        if re.search(r"asara\s*b?['’]?\s*$", before):
            return 10
    for rx, d in FEAST_DAY.get(key, []):
        if rx.search(title):
            return d
    return 0


def year_place(title, src_month=None, src_day=None):
    """(month_key, day_order, method) for a recording. method: 'source' | 'title_rule' | ''."""
    k = month_of(title, src_month)
    if not k:
        return None, None, ''
    method = 'source' if src_month else 'title_rule'
    return k, day_of(title, k, src_month, src_day), method


# ---------------------------------------------------------------- 2. subjects of the Rabbi's index
_M = r'(?P<month>Tishrei|Cheshvan|Kislev|Teves|Tevet|Shevat|Shvat|Adar|Nissan|Nisan|Iyar|Sivan|Tammuz|Tamuz|(?:Menachem\s+)?Av|Elul)'
SUBJ_MONTH = {'tishrei': 'tishri', 'cheshvan': 'heshvan', 'kislev': 'kislev', 'teves': 'tevet', 'tevet': 'tevet',
              'shevat': 'shevat', 'shvat': 'shevat', 'adar': 'adar', 'nissan': 'nisan', 'nisan': 'nisan', 'iyar': 'iyar',
              'sivan': 'sivan', 'tammuz': 'tamuz', 'tamuz': 'tamuz', 'av': 'av', 'menachem av': 'av', 'elul': 'elul'}
_DASH = r'\s*[-–]\s*'
_YEAR = re.compile(r'\b(5[4-7]\d\d)\b')
_GREG = re.compile(r'\b(1[89]\d\d|20\d\d)\b')

# Named days and seasons with a fixed place in the year: (pattern on the whole name, month, day, end_month, end_day).
# Hand-made; each one is listed in docs/derived-fields.md.
OCCASIONS = [
    (r'^Erev Pesach\b', 'nisan', 14, None, None),
    (r'^Pesach Sheni\b', 'iyar', 14, None, None),
    (r'^Pesach\b', 'nisan', 15, 'nisan', 22),
    (r'^Lag B.?Omer\b', 'iyar', 18, None, None),
    (r'^Tisha B.?Av\b', 'av', 9, None, None),
    (r'^Three Weeks\b', 'tamuz', 17, 'av', 9),
    (r'^Zos Chanuk', 'tevet', 2, None, None),          # the eighth day of Chanukah: 2 Teves (3 Teves when Kislev is short)
    (r'^Chanukah\b', 'kislev', 25, 'tevet', 2),
    (r'^Purim Katan\b', 'adar', 14, None, None),        # 14 Adar I
    (r'^Purim\b', 'adar', 14, None, None),
    (r'^Shavuos\b', 'sivan', 6, None, None),
    (r'^Sukkos\b', 'tishri', 15, 'tishri', 23),
    (r'^Shmini Atzeres and Simchas Torah\b', 'tishri', 22, 'tishri', 23),
    (r'^Simchas Torah\b', 'tishri', 23, None, None),
    (r'^Tashlich\b', 'tishri', 1, None, None),
    (r'^Yomim Nor', 'tishri', 1, 'tishri', 10),
]
OCCASIONS = [(re.compile(p, I), m, d, em, ed) for p, m, d, em, ed in OCCASIONS]
# Subjects about a whole month (or a season inside one month without a fixed day).
MONTH_SUBJECTS = [
    (r'^Cheshvan$', 'heshvan'), (r'^Kislev, the month of$', 'kislev'), (r'^Nissan, Month of$', 'nisan'),
    (r'^Sivan, Month of', 'sivan'), (r'^Tishrei \(', 'tishri'), (r'^Elul\b', 'elul'), (r'^Shabbos Chazon$', 'av'),
]
MONTH_SUBJECTS = [(re.compile(p, I), m) for p, m in MONTH_SUBJECTS]


def _letter_day(words):
    """'Yud' -> 10, 'Yud-Alef' -> 11, 'Bais' -> 2, 'Chai' -> 18, 'Tes Vov' -> 15; None if not a day."""
    ws = [w for w in re.split(r'[\s-]+', words.lower()) if w]
    if not ws:
        return None
    if ws == ['chai']:
        return 18
    if ws[0] == 'tes' and len(ws) == 2 and ws[1] in ('vov', 'vav', 'zayin'):
        return 15 if ws[1] != 'zayin' else 16
    if len(ws) == 1 and ws[0] in DAY_UNITS:
        return DAY_UNITS[ws[0]]
    if ws[0] in DAY_TENS and len(ws) <= 2 and (len(ws) == 1 or ws[1] in DAY_UNITS):
        return DAY_TENS[ws[0]] + (DAY_UNITS[ws[1]] if len(ws) == 2 else 0)
    return None


def parse_subject(name):
    """Place in the year of one subject. Returns a dict:
    kind ('date' | 'occasion' | 'month' | 'year' | 'topic'), month_key, day, end_month_key, end_day,
    heb_year, heb_year_end, calendar_method."""
    out = {'kind': 'topic', 'month_key': None, 'day': None, 'end_month_key': None, 'end_day': None,
           'heb_year': None, 'heb_year_end': None, 'calendar_method': ''}
    s = name.strip()
    years = [int(y) for y in _YEAR.findall(s)]
    # Year subjects: "Year 5712 (1951–52)", "Years 5739–5741 (...)", "Year 5732 Tishrei", "Tishrei, 5732"
    m = re.match(r'^Years?\s+(5\d{3})(?:' + _DASH + r'(5\d{3}))?', s)
    if m:
        out.update(kind='year', heb_year=int(m.group(1)), heb_year_end=int(m.group(2)) if m.group(2) else None,
                   calendar_method='year_number')
        mm = re.search(_M, s[m.end():], I)
        if mm:
            out['month_key'] = SUBJ_MONTH[re.sub(r'\s+', ' ', mm.group('month').lower())]
        return out
    m = re.match(_M + r',\s*(5\d{3})$', s, I)
    if m:
        out.update(kind='year', heb_year=int(m.group(2)), month_key=SUBJ_MONTH[m.group('month').lower()],
                   calendar_method='year_number')
        return out
    # Numeric days: "14 Kislev", "9–10 Kislev", "12-13 Tammuz", "28 Sivan 5701", "Tanya, 20th of Kislev"
    m = re.match(r'^(\d{1,2})(?:' + _DASH + r'(\d{1,2}))?\s+' + _M + r'\b', s, I) or \
        re.search(r'\b(\d{1,2})(?:st|nd|rd|th)\s+of\s+()' + _M + r'\b', s, I)
    if m:
        mk = SUBJ_MONTH[re.sub(r'\s+', ' ', m.group('month').lower())]
        out.update(kind='date', month_key=mk, day=int(m.group(1)), calendar_method='numeric_day')
        if m.group(2):
            out.update(end_month_key=mk, end_day=int(m.group(2)))
        out['heb_year'] = years[0] if years else None
        return out
    # Rosh Chodesh: "Rosh Chodesh Shevat", "Rosh Chodesh Kislev 5738"
    m = re.match(r'^Rosh Chodesh\s+' + _M + r'\b', s, I)
    if m:
        out.update(kind='date', month_key=SUBJ_MONTH[m.group('month').lower()], day=1, calendar_method='rosh_chodesh',
                   heb_year=years[0] if years else None)
        return out
    # Days in Hebrew letters: "Yud Shevat", "Bais Nissan", "Yud-Alef Nissan", "Gimel Tammuz"
    m = re.match(r'^([A-Za-z]+(?:[\s-][A-Za-z]+)?)\s+' + _M + r'\b', s, I)
    if m:
        d = _letter_day(m.group(1))
        if d:
            out.update(kind='date', month_key=SUBJ_MONTH[re.sub(r'\s+', ' ', m.group('month').lower())], day=d,
                       calendar_method='letter_day', heb_year=years[0] if years else None)
            return out
    for rx, mk, d, emk, ed in OCCASIONS:
        if rx.search(s):
            out.update(kind='occasion', month_key=mk, day=d, end_month_key=emk, end_day=ed,
                       calendar_method='named_occasion', heb_year=years[0] if years else None)
            return out
    for rx, mk in MONTH_SUBJECTS:
        if rx.search(s):
            out.update(kind='month', month_key=mk, calendar_method='month_name', heb_year=years[0] if years else None)
            return out
    if years:   # a topic that names a year: "Hemshech 5666 (1906)", "Yom Kippur War, (5734/1977)"
        out.update(heb_year=years[0], calendar_method='year_number')
    return out


# ---------------------------------------------------------------- 3. labels and titles
def label_parts(text):
    """Every 'N parts' in a label, in order: 'Collection, 2 parts; Collection, 3 parts' -> [2, 3]."""
    return [int(x) for x in re.findall(r'\b(\d{1,3})\s+parts?\b', text or '', I)]


def label_minutes(text):
    """'Overview, 38 minutes' -> 38 (first only); None if none."""
    m = re.search(r'\b(\d{1,3})\s+minutes?\b', text or '', I)
    return int(m.group(1)) if m else None


def heb_years_in(text):
    """Hebrew years 5400-5799 named in the text, in order, without repeats: '5739, 50th anniversary' -> [5739]."""
    out = []
    for y in _YEAR.findall(text or ''):
        if int(y) not in out:
            out.append(int(y))
    return out


def greg_years_in(text):
    """Gregorian years 1800-2099 named in the text, in order, without repeats; '(late 1977)' -> [1977].
    A range written '1951–52' gives only 1951."""
    out = []
    for y in _GREG.findall(text or ''):
        if int(y) not in out:
            out.append(int(y))
    return out
