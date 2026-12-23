"""The rules that read the chazaras' titles, dates and tape notes (docs/archive-ingest.md; tests: test_rules.py).

Everything a page needs is worked out here, once, and written to data/ with its method. Three sources name the
farbrengen a recording reviews:
  - the podcast: the title ("5743 Vayeishev", "5740 Shavuos; Nasso") and, in 264 of 271 descriptions, a link to
    mafteiach.app with the farbrengen's Hebrew day ("all/5743-03-25", month 01 = Tishrei, 06a/06b = Adar I/II, a letter
    for one of several farbrengens that day);
  - the Drive tapes: the folder is the year, the file name is a tape number and side ("17 b.wav.MP3"), and the
    uploader's own notes list the number's occasion ("17;chayey sara");
  - the site's own bucket (21 files): the index's Hebrew titles.
Only the names below are read. A name that is not in the table stops the build, so a new one is added by hand, not guessed.
"""
from __future__ import annotations

import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
CAL = json.load(open(os.path.join(HERE, '..', 'data', 'calendar.json'), encoding='utf8'))['years']

P = 'parsha:'
RH, SUKKOS, HR, SA, ST, AP, SHAVUOS, PURIM, YK, PESACH = ('cal:01-01', 'cal:01-15', 'cal:01-21', 'cal:01-22', 'cal:01-23', 'cal:07-22',
                                                          'cal:09-06', 'cal:06-14', 'cal:01-10', 'cal:07-15')
# The names as the podcast spells them, and every spelling of the tape notes and tape file names (lower case, letters only)
NAMES = {
    'bereishis': 'bereishis birashis birashisr birashs', 'noach': 'noach noachr', 'lech_lecha': 'lechlecha lichlicha lachlicha lechlicha', 'vayera': 'vayeira vayara vayayra',
    'chayei_sarah': 'chayeisarah chayeysara chayayasara cahyaysara', 'toldos': 'toldos toldoas', 'vayetzei': 'vayeitzei vayatzay',
    'vayishlach': 'vayishlach vayishalac', 'vayeshev': 'vayeishev vayashev vayeshev', 'miketz': 'mikeitz mikatz mikkatz', 'vayigash': 'vayigash',
    'vayechi': 'vayechi vayichy', 'shemos': 'shemos shmos', 'vaera': 'vaeira vuayra', 'bo': 'bo', 'beshalach': 'beshalach bishalch bishalach',
    'yisro': 'yisro ysro', 'mishpatim': 'mishpatim mishputim mishptim', 'terumah': 'teruma tiruma', 'tetzaveh': 'tetzaveh titzave',
    'ki_sisa': 'tisa kisisa', 'vayakhel': 'vayakhel vykhel', 'pekudei': 'pekudei pikuday', 'vayikra': 'vayikra vaykra', 'tzav': 'tzav tazv',
    'shemini': 'shmini shminy shimi', 'tazria': 'tazria', 'metzora': 'metzora mitzro mitzaro', 'acharei': 'acharei acharey acharay', 'kedoshim': 'kedoshim kidoshim kdoshim',
    'emor': 'emor', 'behar': 'behar bihar biharr', 'bechukosai': 'bechukosai bichkosay bichukosay bichukoshay', 'bamidbar': 'bamidbar',
    'naso': 'nasso noso nosoa nosa', 'behaaloscha': 'bhaaloscha bihaloscha', 'shlach': 'shlach shilach', 'korach': 'korach', 'chukas': 'chukas chuks',
    'balak': 'balak', 'pinchas': 'pinchas pichas', 'matos': 'matos', 'masei': 'masei masey masay', 'devarim': 'devarim divarim',
    'vaeschanan': 'vaeschanan vueschanon vuaschanon', 'eikev': 'eikev ekev', 'reeh': 'reeh riay', 'shoftim': 'shoftim', 'ki_seitzei': 'teitzei',
    'ki_savo': 'tavo sovo sivo', 'nitzavim': 'nitzavim', 'vayelech': 'vayeilech vayelach vayalach', 'haazinu': 'haazinu haazynu',
}
PARSHA = {a: P + k for k, v in NAMES.items() for a in v.split()}
# occasions that are no parsha: name -> (the archive's day, the Hebrew days the farbrengen could be: MM-DD)
OCCASION = {
    'roshhashana': (RH, ['01-02']), 'rh': (RH, ['01-02']), 'shavuos': (SHAVUOS, ['09-07']), 'shavuoas': (SHAVUOS, ['09-07']), 'shuvuas': (SHAVUOS, ['09-07']),
    'shuvuos': (SHAVUOS, ['09-07']), 'shvoas': (SHAVUOS, ['09-07']), 'shuvoas': (SHAVUOS, ['09-07']), 'shvuoas': (SHAVUOS, ['09-07']),
    'simchastorah': (ST, ['01-23']), 'simachastorah': (ST, ['01-23']), 'smchastorah': (ST, ['01-23']), 'shminiatzeres': (SA, ['01-22']),
    'shminyatzerssimchastorah': (ST, ['01-22', '01-23']), 'acharonshelpesach': (AP, ['07-22']), 'purim': (PURIM, ['06-14']), 'purin': (PURIM, ['06-14']),
    'shabbosshuva': ('cal:shabbos_shuva', []), 'sabbasshuva': ('cal:shabbos_shuva', []), 'shabashagodal': ('cal:shabbos_hagadol', []),
    'erevyomkipur': ('cal:01-09', ['01-09']), 'sukkos': (SUKKOS, []), 'sukoss': (SUKKOS, []), 'yamimharishonimdisukas': (SUKKOS, []),
    'yamimhrishonimdisokos': (SUKKOS, []), 'yamimharishonimdisokoss': (SUKKOS, []), 'chmsukaas': (SUKKOS, []),
    'migila': ('', []), 'yichidus': ('', []),
}
HE = {'במדבר': 'bamidbar', 'בלק': 'balak', 'קרח': 'korach', 'חיי שרה': 'chayei_sarah', 'וישלח': 'vayishlach', 'עקב': 'eikev', 'ואתחנן': 'vaeschanan', 'אחרי': 'acharei',
      'קדושים': 'kedoshim', 'ויקרא': 'vayikra', 'וארא': 'vaera', 'יתרו': 'yisro', 'כי תשא': 'ki_sisa', 'משפטים': 'mishpatim'}
HE_DAY = {'שבועות': SHAVUOS, 'ערב שבועות': 'cal:09-05', 'אחרון של פסח': AP, 'החודש': 'cal:parshas_hachodesh', 'נחמו': 'cal:shabbos_nachamu', 'כ טבת': 'cal:04-20', 'יא ניסן': 'cal:07-11'}
MONTHS = {'tishray': '01', 'tishri': '01', 'tamuz': '10', 'shivat': '05', 'adar': '06'}
# days of the Chabad year: a Shabbos farbrengen that fell on one carries its day too
CHABAD_DAYS = {'03-10', '03-19', '03-20', '04-24', '05-10', '07-11', '10-03', '10-12', '10-13', '11-20', '12-18'}
MARKS = {'partial': 'partial', 'missing': 'missing', 'missing end': 'missing_end', 'missing beginning': 'missing_beginning',
         'incomplete': 'incomplete', 'mostly inaudible': 'mostly_inaudible', 'old': 'old'}
LEAP = {y for y, v in CAL.items() if '13' in v['months']}


def flat(s):
    return re.sub(r'[^a-z]', '', s.lower())


def greg(year, md):
    """The civil day of a Hebrew one, e.g. greg(5743, '03-25') -> '1982-12-11'."""
    import datetime
    m, d = md.split('-')
    return (datetime.date.fromisoformat(CAL[str(year)]['months'][m]) + datetime.timedelta(int(d) - 1)).isoformat()


def shabbos_of(year, parshas):
    """The Shabbos of the year on which one of these parshiyos was read: MM-DD, or None."""
    for md, ps in CAL[str(year)]['shabbos']:
        if set(ps) & set(parshas):
            return md
    return None


def parsha_of(year, md):
    return next((ps for d, ps in CAL[str(year)]['shabbos'] if d == md), None)


def mafteiach(text):
    """The farbrengen days a description links to: [(year, MM-DD, letter)], months as the archive numbers them."""
    out = []
    for y, m, ab, d, s in re.findall(r'mafteiach\.app/all/(\d{4})-(\d\d)([abAB]?)-(\d\d)([a-z]?)(?![a-z])', re.sub(r'(?<=\d)https', ' ', text)):
        t = (int(y), {'06a': '13', '06b': '06'}.get(m + ab.lower(), m) + '-' + d, s)
        if t not in out:
            out.append(t)
    return sorted(out)


def occasions(text):
    """The occasions a phrase names, in order: [(sid, [MM-DD, ...] it could be)], or None for a phrase that is not in the tables."""
    out = []
    for piece in re.split(r';|/|,|\bvs\b', text):
        k = flat(piece)
        if not k:
            continue
        if k in OCCASION:
            out.append(OCCASION[k])
        elif k in PARSHA:
            out.append((PARSHA[k], []))
        else:
            m = re.match(r'\s*(\d+)\s*(' + '|'.join(MONTHS) + r')\b', piece)
            if m:
                md = f'{MONTHS[m[2]]}-{int(m[1]):02d}'
                out.append((f'cal:{md}', [md]))
                continue
            two = [PARSHA.get(flat(x)) for x in re.split(r'[- ]+', piece.strip()) if flat(x)]
            if not two or None in two:
                return None
            out += [(p, []) for p in two]
    return out


def podcast_title(t):
    """{'year', 'marks', 'part', 'what': [(sid, days)], 'label'} of an episode title."""
    s, marks = t.strip(), []
    for m in re.findall(r'\[([^\]]*)\]|\((old)\)', s):
        marks.append(MARKS[(m[0] or m[1]).lower()])
    s = re.sub(r'\[[^\]]*\]|\(old\)', '', s).strip()
    m = re.match(r'(\d{4})\s+(.*)$', s)
    if not m:
        y = re.search(r'\b(5[67]\d\d)\b', s)
        return {'year': int(y[1]) if y else None, 'marks': marks, 'part': None, 'what': [], 'label': re.sub(r'^Chazara - |\s*\b5[67]\d\d\b', '', s)}
    year, rest = int(m[1]), re.sub(r'\bBeginning\b', '', m[2]).strip()
    p = re.search(r'\((\d|[ab])\)$', rest)
    part = {'a': 1, 'b': 2}.get(p[1]) or int(p[1]) if p else None
    label = re.sub(r'\s*\((\d|[ab])(, \d)*\)', '', rest)
    base = re.sub(r'\s*-\s*Sicha to Guests|\(Shabbos\)', '', label)
    if re.search(r'Nights? of Sukkos', base):
        what = [(SUKKOS, [])]
    else:
        what = occasions(base)
        if what is None:
            raise ValueError(f'an occasion that is not in the tables: {t!r}')
    return {'year': year, 'marks': marks, 'part': part, 'what': what, 'label': label.strip()}


def tape_notes(text):
    """{tape number: (occasion text, [part numbers])} of a note file: one "<number>;<occasion>" a line, sometimes two on one line."""
    out = {}
    for line in re.sub(r'(?<=[a-z])(\d\d);', r'\n\1;', text.replace('\r', '\n')).split('\n'):
        m = re.match(r"\s*(\d+)'?[;:. ]*(.*?)\s*$", line)
        if not m or not m[2]:
            continue
        n, what = int(m[1]), m[2]
        what = re.sub(r'^28;shivat$', '28 shivat', what)     # 5748: "2;28;shivat"
        if n > 99:                      # "1313;mikatz", "1414;korach": the number typed twice
            n = int(str(n)[:2])
        elif re.match(r'\d+;', what):   # "2;2;vayashev", "12;13;3tishray" (tapes 12 and 13)
            second = int(what.split(';')[0])
            what = re.sub(r'^\d+;', '', what)
            if second != n:
                out[second] = tape_parts(what)
        what, parts = tape_parts(what)
        out[n] = (what.strip(' ;.'), parts)
    return out


def tape_parts(what):
    """'shminy 3-4' -> ('shminy', [3, 4]): which quarters of a longer chazara, recorded on two tapes, this one holds."""
    m = re.search(r'(?<![\d-])(\d)-(\d)\s*$', what) or re.search(r'-(1)()\s*$', what) or re.search(r' -(5)()\s*$', what)
    if m and not re.match(r'\s*\d+\s*[a-z]+$', what):
        return re.sub(r'[\s.-]+$', '', what[:m.start()]), [int(x) for x in m.groups() if x]
    return what, []


NOTE_TEXT = {       # phrases of the notes that are two occasions run together, or cut short
    'matos masay': 'matos-masay', 'matos masey': 'matos-masey', 'nitzavim vayelach': 'nitzavim-vayelach', 'nitzavim vayalach': 'nitzavim-vayalach', '3tishray;matos masay': '3 tishray;matos-masay',
    'vayakhel pikuday': 'vayakhel-pikuday', 'yichydus 27 tishray': '27 tishray', 'smchas torah shabbas birashis': 'smchas torah;birashis',
    's"t vs"b': 'smchas torah;birashis', 'r"h vs"t': 'r"h;haazinu', 'acharon': 'acharon shel pesach', 'acharon shel peasch': 'acharon shel pesach',
    'acharon shel pesaach': 'acharon shel pesach', 'acharon shel peasach': 'acharon shel pesach', 'acharon shel peasha': 'acharon shel pesach',
    'shabas hagodal-1-2': 'shabas hagodal', 'shabbas chol hamoed sukoss-haschlas shminiy atzers simchas torah': 'sukoss;simchas torah',
    'shminy atzers-simchas torah': 'shminy atzers simchas torah', 'sabbas shuva': 'sabbas shuva', '16 tishray': '16 tishray', '2 adar': '2 adar',
}


def note_occasions(what, year):
    """The occasions of one line of the notes."""
    w = re.sub(r'\s+', ' ', what.lower().strip())
    w = re.sub(r'^(\d+)(tishray)', r'\1 \2', NOTE_TEXT.get(w, w))
    got = occasions(w)
    if got is None:
        raise ValueError(f'{year}: a tape note that is not in the tables: {what!r}')
    if year == 5748:        # "2 adar" of the shiva of 5748: a leap year's Adar I, and the notes' other days are that week's
        got = [(s.replace('cal:06-', 'cal:13-'), [d.replace('06-', '13-') for d in ds]) for s, ds in got]
    return got


def tape_name(path):
    """{'folder', 'tape', 'name', 'side', 'copy'} of a Drive path: '5743/17 b.wav.MP3', '5742/Noachr b.wav.MP3'."""
    folder, _, f = path.rpartition('/')
    s = re.sub(r'(\.wav)?\.mp3$', '', f, flags=re.I).strip()
    m = re.match(r'(.*?)\s+b$', s)
    base = (m[1] if m else s).strip()
    base = {'Noachr': 'Noach', 'Birashisr': 'Birashis', 'tisa': 'Tisa', 'vayikra': 'Vayikra'}.get(base, base)
    return {'folder': folder, 'tape': int(base) if base.isdigit() else None, 'name': '' if base.isdigit() else base, 'side': 'B' if m else 'A'}


HM_PARSHA = {'shelach': 'shlach', 'achreimos': 'acharei', 'terumah': 'terumah', 'kisisa': 'ki_sisa', 'vaera': 'vaera', 'miketz': 'miketz', 'kiseitzei': 'ki_seitzei'}     # HM's file names' own spellings


def hm_file(name, year):
    """The farbrengen a chazara at Heichal Menachem reviews, by its file name: '40-5744_chazora_balak_5744_...' (a parsha, or an
    occasion of OCCASION) or '04-24-5745_chazora_24_tamuz,_5745_...', '01-05-5743 - Chazora - ...' (the Hebrew day, Nissan = 01; a
    Shabbos brings its parsha). The year is the one HM files it under. -> farbrengen()'s dict, or None."""
    m = re.match(r'(?:(\d\d)-(\d\d)|\d\d)-5\d\d\d[ab]?(?:_chazora_([^_+]+)(\+?)|\s*-\s*Chazora\b)', name)
    if not m or not year:
        return None
    w = flat(m[3] or '')
    if w in HM_PARSHA or w in PARSHA:
        p = P + HM_PARSHA[w] if w in HM_PARSHA else PARSHA[w]
        ps = next((ps for _, ps in CAL[str(year)]['shabbos'] if p in ps), [p]) if m[4] else [p]
        return farbrengen(year, [(x, []) for x in ps], [])
    if w in OCCASION:
        return farbrengen(year, [OCCASION[w]], [])
    if not m[1]:
        return None
    md = f"{(int(m[1]) + 5) % 12 + 1 if m[1] != '13' else 6:02d}-{m[2]}"         # 12 and 13 are both Adar II in a leap year here
    ps = next((ps for d, ps in CAL[str(year)]['shabbos'] if d == md), [])
    w = re.search(r'Shabbos.*\bParshas ([A-Za-z ]+),', name)
    if not ps and w and flat(w[1]) in HM_PARSHA:             # one name whose day is no Shabbos of its year (CHA204: 16 Elul 5745)
        return farbrengen(year, [(P + HM_PARSHA[flat(w[1])], [])], [])
    f = farbrengen(year, [(x, []) for x in ps], [(year, md, '')])
    f['methods'] = {s: 'shabbos_parsha' if s in ps else k for s, k in f['methods'].items()}
    return {**f, 'date_method': 'hm_file_date'}


def hebrew_title(t):
    """The occasions of one of the bucket's 21 titles ("אחרי - קדושים", "שמות — כי תשא": a chumash, then the parsha)."""
    s = re.sub(r'\s+\d$', '', t)
    got = []
    m = re.match(r'(במדבר|שמות|דברים)\s+—\s+(.*)$', s)
    for piece in ([m[2]] if m else re.split(r'\s+-\s+', s)):
        piece = re.sub(r'^מכתב כלל ', '', piece)
        if piece in HE_DAY:
            got.append((HE_DAY[piece], []))
        elif piece in HE:
            got.append((P + HE[piece], []))
        else:
            return None if not got else got
    return got


def farbrengen(year, what, linked):
    """What the recording reviews. -> {'parsha', 'cal', 'days': [[year, MM-DD, letter]], 'date_method', 'methods': {sid: method}}.

    The days: the ones the source links to; but where the title names a parsha and the one linked day is neither its Shabbos
    nor a day of the Chabad year (two links: 5747 Shemos, a Tuesday, and 5746 Re'eh, a Monday), the Shabbos it was read; without a link, that Shabbos, or the fixed
    day of a yom tov. Sukkos and the like stay without a day unless the source gives it."""
    ps = [s for s, _ in what if s.startswith(P)]
    methods, days, dm = {}, [], ''
    if year is None:
        return {'parsha': ps, 'cal': [s for s, _ in what if s.startswith('cal:')], 'days': [], 'date_method': '', 'methods': {s: 'title' for s, _ in what if s}}
    shab = shabbos_of(year, ps[:1]) if ps else None        # a pair of parshiyos: the first one's Shabbos
    if linked:
        days, dm = [list(x) for x in linked], 'source_link'
        if len(what) == len(ps) and len(linked) == 1 and shab and linked[0][1] not in {shab, *CHABAD_DAYS}:
            days, dm = [[year, shab, '']], 'parsha_shabbos_over_link'
    else:
        for i, (s, ds) in enumerate(what):
            if s.startswith(P):
                d = None if i and what[i - 1][0].startswith(P) else shabbos_of(year, [s])
                if d and [year, d, ''] not in days:
                    days.append([year, d, ''])
            else:
                days += [[year, d, ''] for d in ds]
        dm = 'parsha_shabbos' if days and ps else 'occasion_day' if days else ''
    cal = []
    for s, ds in what:
        methods[s] = 'title'
        if s.startswith('cal:'):
            cal.append(s)
    for _, md, _ in days:
        for s, m in ((f'cal:{md}', 'farbrengen_named_day') if md in CHABAD_DAYS else ('', ''), (f'cal:{md[:2]}', 'farbrengen_month')):
            if s and s not in cal:
                cal.append(s)
                methods[s] = m
    methods.pop('', None)
    return {'parsha': ps, 'cal': [c for c in cal if c], 'days': days, 'date_method': dm, 'methods': methods}
