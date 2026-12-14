"""Every rule that derives a field from text, in one place. Tested by test_rules.py.

Three families (see docs/derived-fields.md for the rules, counts and known errors):

1. month_of / day_of: the month and day of the Hebrew year a recording belongs to, from its title.
   A faithful port of zichronos.app's own app.js rule (monthOf/dayOf), which is how the site's
   "Through the year" pages are arranged. Source fields `month`/`day` win where the feed has them.
2. parse_subject: the place in the year of a subject of Rabbi Seligson's index
   ("14 Kislev", "Yud Shevat 5710", "Year 5712 (1951–52)", "Chanukah", "770").
3. label_parts / years_in: part counts and Hebrew/Gregorian years named in a label or title
   ("5739, 50th anniversary, 2 parts").
4. The archive's ids for what 1-2 found: calendar sids (`cal:09-28`, unified/data/vocab/calendar.json),
   year sids (`year:5741`) and unified speaker ids, so the shared data layer joins zichronos to the
   other sources by field, never by text. Key tables, plus two hand tables (OCCASIONS' sids, UNIFIED_SPEAKERS).
5. topic_ids: the archive's subjects (unified topic/person/work/tag/parsha sids) and unified speakers that a
   `topic` subject of the index is about: an exact match of the normalized English name against unified's
   English labels and aliases, else the hand table TOPIC_TABLE (every other topic subject, read by hand).
6. The genre of every recording: genre:story, a collection-level fact from the archive's owner.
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
    # (pattern, month, day, end_month, end_day, the archive's calendar sid(s) for it: a hand table, each sid a
    # unified calendar subject; a named day with no fixed date keeps its named sid)
    (r'^Erev Pesach\b', 'nisan', 14, None, None, ['cal:07-14']),
    (r'^Pesach Sheni\b', 'iyar', 14, None, None, ['cal:08-14']),
    (r'^Pesach\b', 'nisan', 15, 'nisan', 22, ['cal:07-15']),
    (r'^Lag B.?Omer\b', 'iyar', 18, None, None, ['cal:08-18']),
    (r'^Tisha B.?Av\b', 'av', 9, None, None, ['cal:11-09']),
    (r'^Three Weeks\b', 'tamuz', 17, 'av', 9, ['cal:bein_hametzarim']),
    (r'^Zos Chanuk', 'tevet', 2, None, None, ['cal:04-02']),          # the eighth day of Chanukah: 2 Teves (3 Teves when Kislev is short)
    (r'^Chanukah\b', 'kislev', 25, 'tevet', 2, ['cal:03-25']),
    (r'^Purim Katan\b', 'adar', 14, None, None, ['cal:13-14']),      # 14 Adar I (the archive's month 13)
    (r'^Purim\b', 'adar', 14, None, None, ['cal:06-14']),
    (r'^Shavuos\b', 'sivan', 6, None, None, ['cal:09-06']),
    (r'^Sukkos\b', 'tishri', 15, 'tishri', 23, ['cal:01-15']),
    (r'^Shmini Atzeres and Simchas Torah\b', 'tishri', 22, 'tishri', 23, ['cal:01-22', 'cal:01-23']),
    (r'^Simchas Torah\b', 'tishri', 23, None, None, ['cal:01-23']),
    (r'^Tashlich\b', 'tishri', 1, None, None, ['cal:01-01']),
    (r'^Yomim Nor', 'tishri', 1, 'tishri', 10, ['cal:aseres_yemei_teshuva']),
]
OCCASIONS = [(re.compile(p, I), m, d, em, ed, sids) for p, m, d, em, ed, sids in OCCASIONS]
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
    for rx, mk, d, emk, ed, _sids in OCCASIONS:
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


# ---------------------------------------------------------------- 4. the archive's ids
# A zichronos month key -> the month number of the archive's calendar sids (unified/data/vocab/calendar.json
# `months`: Tishrei = 01 ... Elul = 12; Adar and Adar II share 06, Adar I is 13). The site has one key for
# every Adar, so a title's Adar is 06; only the hand table above knows an Adar I day (Purim Katan).
CAL_MONTH = {k: i + 1 for i, k in enumerate(MONTH_KEYS)}
ZOS_CHANUKA_ORDER = 32          # the site's day order for Zos Chanuka (sorts after Kislev's days)
ZOS_CHANUKA_SID = 'cal:04-02'   # the archive's named day Zos Chanuka (unified vocab `zos_chanuka`)
# A month subject whose concept the archive has as a named day of its own, not the whole month.
MONTH_SUBJECT_SIDS = {'Shabbos Chazon': 'cal:shabbos_chazon'}
# The source's `speaker` -> unified speaker_id (unified/data/speakers/), by hand: 98 is "Reb Michoel Seligson"
# (ר' מיכאל זעליגסאן, 417 HM items), 87 is "The Rebbe" (הרבי). Checked by test_rules.py against the committed table.
UNIFIED_SPEAKERS = {'Rabbi Michoel A. Seligson': 98, 'The Lubavitcher Rebbe': 87}
# The source's `voice` = `rebbe` (a clip of the Rebbe's own voice) is the archive's genre "The Rebbe's voice".
# No other genre is set: the site is "mostly stories", but no field says which recording is one.
REBBE_VOICE_GENRE = 'genre:rebbe_voice'
# Every recording of zichronos.app is a story: the archive owner's statement about the whole collection
# ("It's 100% stories", 2026-12-14). Not read from any title or field; method `source_owner_statement`.
STORY_GENRE = 'genre:story'
OWNER_GENRE_METHOD = 'source_owner_statement'


def genre_ids(voice):
    """(genre sids, method) of a recording: genre:story for every recording (owner statement), plus
    genre:rebbe_voice when the source `voice` is `rebbe` (method then `source_owner_statement+source_voice`)."""
    if voice == 'rebbe':
        return [STORY_GENRE, REBBE_VOICE_GENRE], OWNER_GENRE_METHOD + '+source_voice'
    return [STORY_GENRE], OWNER_GENRE_METHOD


def cal_month_sid(mk):
    return f'cal:{CAL_MONTH[mk]:02d}'


def cal_day_sid(mk, day):
    return f'cal:{CAL_MONTH[mk]:02d}-{day:02d}'


def year_cal_sid(mk, day_order, known=None):
    """The archive's calendar sid of a recording's place in the year (`year_month_key`, `year_day_order`):
    a day sid for days 1-30, Zos Chanuka's named day for order 32, else (0: the month as a whole) the month
    sid. '' with no month. With `known` (the set of unified sids), a day the calendar lacks (a 30th of a
    29-day month) falls back to the month."""
    if not mk:
        return ''
    if day_order == ZOS_CHANUKA_ORDER:
        return ZOS_CHANUKA_SID
    if day_order and 1 <= day_order <= 30:
        sid = cal_day_sid(mk, day_order)
        if known is None or sid in known:
            return sid
    return cal_month_sid(mk)


def subject_cal(name, parsed):
    """(cal sids, method) of one subject of the index, from parse_subject's result:
    date -> each day of it (`12-13 Tammuz` -> two), method `derived_calendar_key`;
    occasion -> OCCASIONS' hand sids, `hand_occasion_table`;
    month -> the month sid (or MONTH_SUBJECT_SIDS), `derived_calendar_key` / `hand_occasion_table`;
    year with a month -> the month sid; anything else -> ([], '')."""
    kind, mk = parsed['kind'], parsed['month_key']
    if kind == 'occasion':
        for rx, *_rest, sids in OCCASIONS:
            if rx.search(name.strip()):
                return list(sids), 'hand_occasion_table'
    if kind == 'date':
        d, ed = parsed['day'], parsed['end_day']
        last = ed if ed and parsed['end_month_key'] in (None, '', mk) else d
        return [cal_day_sid(mk, x) for x in range(d, last + 1)], 'derived_calendar_key'
    if kind == 'month':
        if name.strip() in MONTH_SUBJECT_SIDS:
            return [MONTH_SUBJECT_SIDS[name.strip()]], 'hand_occasion_table'
        return [cal_month_sid(mk)], 'derived_calendar_key'
    if kind == 'year' and mk:
        return [cal_month_sid(mk)], 'derived_calendar_key'
    return [], ''


def subject_years(parsed):
    """The archive's year sids of a subject: every year of a `year` subject's span, or the one year a date,
    occasion or month subject names (`28 Sivan 5701`). Topics that name a year (`Hemshech 5666`) get none:
    the year is a work's, not a time the stories are about."""
    y, ye = parsed['heb_year'], parsed['heb_year_end']
    if parsed['kind'] == 'topic' or not y:
        return []
    return [f'year:{x}' for x in range(y, (ye or y) + 1)]



# ---------------------------------------------------------------- 5. topic subjects -> the archive's subjects
# A `topic` subject of the index (people, places, books, themes) gets the archive's own ids for what it is
# about. Two steps, first match wins (docs/derived-fields.md section 6):
#  1. TOPIC_TABLE, by hand: every topic subject the exact rule does not settle, read with its references.
#     A value of ([], []) means "read, and the archive has no subject that is the same thing".
#  2. derived_exact_name: the subject's name, normalized (norm_en), equals the normalized English label or a
#     Latin alias of exactly ONE unified subject of facet topic, person, work or parsha. Several matches, or a
#     match of another facet (genre:story for "Story"), are left to the hand table.
# Only same-concept matches: "Camp Gan Yisrael" is not "summer camp"; "Sefer Torah" is not "writing a
# Sefer Torah". Speakers: a subject about a person who is also a unified speaker gets that speaker_id.
EXACT_FACETS = ('topic', 'person', 'work', 'parsha')


def norm_en(text):
    """Lower case, curly quotes straightened, anything but a-z0-9 a space, a leading 'the ' and a trailing
    ', The' dropped, spaces collapsed: 'Mitteler Rebbe, The' -> 'mitteler rebbe'."""
    import unicodedata
    s = unicodedata.normalize('NFKD', text or '').lower()
    s = s.replace('’', "'").replace('‘', "'")
    s = re.sub(r'[^a-z0-9 ]+', ' ', s)
    s = ' '.join(s.split())
    s = re.sub(r'^the ', '', s)
    s = re.sub(r' the$', '', s)
    return s


def exact_index(subjects):
    """norm_en(label) -> set of sids, over unified subjects (dicts with sid, facet, label_en, aliases) of
    EXACT_FACETS; English label and every alias with a Latin letter."""
    idx = {}
    for s in subjects:
        if s['facet'] not in EXACT_FACETS:
            continue
        for lab in [s['label_en']] + [a for a in (s['aliases'] or []) if re.search('[A-Za-z]', a or '')]:
            if lab:
                idx.setdefault(norm_en(lab), set()).add(s['sid'])
    return idx


# name of the subject, exactly as subjects.json gives it -> (sids, unified speaker ids)
TOPIC_TABLE = {
    '770': ([], []),
    'Accident': ([], []),
    'Air Conditioner / Sleep': ([], []),
    'Angels': (['tag:מלאכים'], []),
    'Arizal (Rabbi Isaac Luria)': (['person:arizal'], []),
    'Arts': ([], []),
    'Baal Shem Tov, Rabbi Yisrael': (['person:baal_shem_tov'], []),
    'Barditchev, Rabbi Levi Yitzchak': (['person:berditchever'], []),
    'Beard, Growing a Beard': ([], []),
    'Bikkurim (First Fruits)': (['tag:ביכורים'], []),
    'Books': ([], []),
    'Camp Gan Yisrael': ([], []),
    'Car / Carriage': ([], []),
    'Chaim Avrohom, son of the Alter Rebbe': ([], []),
    'Chasam Sofer': ([], []),
    'Chassid, Mode of Living': (['tag:הנהגת_חסידים'], []),
    'Chazarah of Chassidus': ([], []),
    'Chess': ([], []),
    'Children of Tzivos Hashem': ([], []),
    'Chitas (Chumash, Tehillim, Tanya)': (['tag:חתת'], []),
    'Chuppah': ([], []),
    'Dov Ber, the Maggid of Mezritch': (['person:maggid'], []),
    'Drawings': ([], []),
    'Elections': (['tag:בחירות'], []),
    'Entebbe': ([], []),
    'Etiquette': ([], []),
    'Farbrengen, by year': (['tag:התוועדות'], []),
    'Fast of Hours': ([], []),
    'Fast': (['tag:תענית', 'tag:צום'], []),
    'Fasts of Bhab': ([], []),
    'Fisher, Rabbi Michoel, Dayan (England)': ([], []),
    'Friedman, the holy Rabbi Yisrael': ([], []),
    'Game': ([], []),
    'Good Humor': ([], []),
    'Gordon, Reb Yochanan': ([], []),
    'Gorlin, Baruch': ([], []),
    'Haftorah': ([], []),
    'Haggadah': (['tag:הגדה_של_פסח'], []),
    'Hakhel Year': (['topic:hakhel'], []),
    'Harlig, Meir': ([], []),
    'Harlig, Mordechai': ([], []),
    'Hayom Yom, Notes and References': (['work:hayom_yom'], []),
    'Hecht, R. Shlomo': ([], []),
    'Hecht, R. Yaakov Yehuda': ([], []),
    'Hemshech “Basi L’Gani”': (['tag:באתי_לגני'], []),
    'Hemshech 5666 (1906)': (['work:hemshech_samach_vav'], []),
    'Hemshech 5672 (1912)': (['work:hemshech_ayin_beis'], []),
    'Holy of Holies': ([], []),
    'Home; Jewish home': ([], []),
    'Incident': ([], []),
    'Mafteach, Index of Topics': ([], []),
    'Kahan, R. Yoel': ([], [8]),
    'Katz, R. Yaakov': ([], []),
    'Kinus Torah': ([], []),
    'Korbon, Korbonos': (['topic:korbanos'], []),
    'Kuntreisim of the Rebbe Rashab': ([], []),
    'Language': ([], []),
    'Leap Year': (['tag:שנה_מעוברת', 'tag:שנת_העיבור'], []),
    'Levitin, R. Shmuel': (['person:r_shmuel_levitin'], []),
    'Lubavitch (the town)': (['tag:עיריית_ליובאוויטש'], []),
    'Luria, R. Yitzchak (the Arizal)': (['person:arizal'], []),
    'Maamar “Heichaltzu”': (['work:kuntres_heichaltzu'], []),
    'Maamar “Va’eira”': ([], []),
    'Maamorim of our Rebbeim': ([], []),
    'Majeski, R. Yaakov Yehuda': ([], []),
    'Medicine': (['tag:רפואה'], []),
    'Melava Malka': (['tag:מלוה_מלכה'], []),
    'Michtav Kloli/public message- Letter': ([], []),
    'Mivtza Matzah': ([], []),
    'Mivtza Neshek': ([], []),
    'Mivtza Tefillin': (['tag:מבצע_תפילין'], []),
    'Mivtza Ufaratzta': ([], []),
    'Mivtza, Mivtzoim': (['topic:mivtzoim'], []),
    'Moon, Lunar': (['tag:לבנה'], []),
    'Neshei U’Bnos Chabad': ([], []),
    'Newpapers, journalism': ([], []),
    'Niggun (Melody)': ([], []),
    'Niggun, Alter Rebbe’s (4 Bavos)': ([], []),
    'Niggunim: Chabad Nichoach Record #1': ([], []),
    'Niggunim: Chabad Nichoach Record #2': ([], []),
    'Niggunim: Chabad Nichoach Record #3': ([], []),
    'Niggunim: Chabad Nichoach Record #4': ([], []),
    'Niggunim: Chabad Nichoach Record #5': ([], []),
    'Niggunim: Traditional Chabad': ([], []),
    'Niggunim of the Rebbe': ([], []),
    'Niggunim – Of our Rebbeim (according to generational order)': ([], []),
    'Niggunim – Of the Rebbe': ([], []),
    'Nittel Nacht': (['tag:ניטל'], []),
    'Number': (['tag:מספר'], []),
    'Ohel, the': ([], []),
    'Ohr HaChaim HaKadosh': (['person:or_hachaim'], []),
    'One thousand, the number': ([], []),
    'Parade': ([], []),
    'Paritch, Rav Hillel': (['person:r_hillel_paritcher'], []),
    'Parshas Vayeitzei': (['parsha:vayetzei'], []),
    'Photographer': ([], []),
    'Picture, Drawing': ([], []),
    'Profession': ([], []),
    'Radio': (['tag:רדיו_ומייקרפון'], []),
    'Ramak': ([], []),
    'Rambam, Mishneh Torah': (['work:rambam'], []),
    'Rebbe Rashab, Maamarim of Hemshech 5666': (['person:rashab', 'work:hemshech_samach_vav'], []),
    'Rebbe, Our Rebbes and Leaders': (['tag:רבותינו_נשיאינו', 'topic:rebbe'], []),
    'Rebbe, The': (['person:rebbe'], []),
    'Rebbe’s Haggadah, The': (['tag:הגדה_של_פסח'], []),
    'Rebbe’s lulav': (['tag:לולב'], []),
    'Rebbe’s Maamorim, The': ([], []),
    'Rebbe’s Room': ([], []),
    'Redemption': (['topic:geula_moshiach'], []),
    'Reinin, Reb Sender, etc': ([], []),
    'Release Time Classes': ([], []),
    'Rozin, Rabbi Yosef, the Rogatchover': (['person:rogatchover'], []),
    'Schneerson, R. Levi Yitzchak, His Teachings': (['person:r_levi_yitzchak_father_of_the_rebbe', 'work:likkutei_levi_yitzchak'], []),
    'Schneerson, R. Yisroel Aryeh Leib': ([], []),
    'Schneerson, Rebbetzin Chana': (['person:rebbetzin_chana'], []),
    'Schneerson, Rebbetzin Chaya Mushka': ([], []),
    'Schneerson, Rebbetzin Sterna Sarah': (['person:rebbetzin_sterna_sarah'], []),
    'Sefer Torah': ([], []),
    'Sefer Torah, of Moshiach': ([], []),
    'Seligson, R. Avraham A., the doctor': ([], []),
    'Shabbos Farbrengens': (['tag:התוועדות'], []),
    'Shabbos, Events': ([], []),
    'Shalom Zachar': ([], []),
    'Shnas Hachinuch/Year of Education': ([], []),
    'Shtreimel': ([], []),
    'Shul': (['tag:בית_הכנסת'], []),
    'Sicha, Sichos Kodesh': ([], []),
    'Six Day War': (['tag:מלחמת_ששת_הימים'], []),
    'Snow': ([], []),
    'Speech, Positive': ([], []),
    'Story': ([], []),
    'Summer': (['tag:קיץ'], []),
    'Tenenbaum, R. Eli’': ([], []),
    'The Rebbe’s Library': ([], []),
    'Thirty Years': ([], []),
    'Time': (['tag:זמן'], []),
    'Torah Ohr and Likkutei Torah': (['work:torah_or', 'work:likkutei_torah'], []),
    'Torah Study, Set Times': ([], []),
    'Torah, Oral Review': ([], []),
    'Toras Shmuel (Book)': ([], []),
    'Tzivos Hashem': ([], []),
    'USA': (['tag:ארצות_הברית', 'tag:אמעריקה'], []),
    'Wagon Ride': ([], []),
    'Who is a Jew?': (['tag:מיהו_יהודי'], []),
    'Year': ([], []),
    'Yechidus': (['tag:יחידות'], []),
    'Yehoshua Bin Nun': ([], []),
    'Yeshiva, Study': ([], []),
    'Yeshivas Tomchei Temimim': (['tag:תומכי_תמימים'], []),
    'Yiddish language': ([], []),
    'Yom Kippur War, (5734/1977)': (['tag:מלחמת_יוכ'], []),
    'Yomim Tovim, the meals on the second floor': ([], []),
}


def topic_ids(name, kind, index):
    """(sids, speaker ids, method) of one subject of the index. Only `topic` subjects get any.
    method: `hand_topic_table` (TOPIC_TABLE gives sids or speakers), `hand_no_match` (TOPIC_TABLE: read,
    nothing in the archive is the same thing), `derived_exact_name` (one unified subject's English label
    or alias equals the name after norm_en), or '' (not a topic, or a topic nobody has read yet)."""
    if kind != 'topic':
        return [], [], ''
    if name in TOPIC_TABLE:
        sids, spk = TOPIC_TABLE[name]
        return list(sids), list(spk), ('hand_topic_table' if sids or spk else 'hand_no_match')
    got = index.get(norm_en(name), set())
    if len(got) == 1:
        return sorted(got), [], 'derived_exact_name'
    return [], [], ''
