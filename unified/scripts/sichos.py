"""Likkutei Sichos sicha identity (team 5, 2026-12-14; data gap 8 of sites/docs/integration-todo.md).

A Likkutei Sichos sicha is known by its volume, the parsha or day it is for, and its number among that parsha's
sichos in the volume: `חלק כ, נח, שיחה ג`. The sources give these in pieces only: HM files a sicha under a
volume folder (`חלקים / חלק ט"ו / פרשת ויצא (ב)`) or a parsha folder (`פרשיות / ספר שמות / פרשת יתרו / חלק ו -
שיחה ב`); otzer names it in the class title (`ליקוטי שיחות חלק ה' פרשת ויגש ב' – חלק ג'`) and its topic term
(`חי אלול`); English uploads name it in the title only (`Likutei Sichos Chelek 27 Sicha 2 (Tazria)`). The subjects
facets already hold what the folders and terms give (the volume section, the parsha, the day); this module reads
the rest from the title and the folder labels, and only for recordings that are Likkutei Sichos.

`identity(V, d, texts)`, called by the subjects stage on every HM item and otzer class, first match wins at each
step, and every value records how it was found (`Sicha.how`):

  is it Likkutei Sichos   the facets carry `work:likkutei_sichos` or a volume section `sec:likkutei_sichos:v<n>`
                          (`facet`), or the title opens with a Likkutei Sichos alias (`works.json` aliases:
                          `ליקוטי שיחות`, `לקו"ש`, `Likutei Sichos`, after a leading class number or speaker
                          name is ignored only when nothing else is tagged; `title`)
  volume                  the one volume section of the facets (`facet`); else (none, or several: the
                          `חלק ב' – ח"י אלול` range bug) the number right after the alias, optionally after
                          חלק / כרך / Chelek / Vol (`title`); a trailing `– חלק X` is the class's part and is never
                          read
  occasion                the one parsha of the facets, else a parsha named in the title or a folder label
                          (after the alias or פרשת; English names too), else a Pirkei Avos chapter section
                          (`avos_<n>`), else the one day of the facets (a date or a named day; a month alone is
                          not enough), else a day named in the title or a label
                          or, 2026-12-22, a month with a number after a dash (`י"ט – אלול א'`: volume 19, Elul, 1)
  number                  `שיחה X` / `שיחת X` / `Sicha N`, else `(X)` right after the parsha, else a lone numeral
                          with a geresh right after the parsha (`ויגש ב'`), in the title, then the folder labels
                          (`פרשת ויצא (ב)`, `חלק ו - שיחה ב`). 2026-12-22: also a numeral right after the month
                          of the day (`שיחת י"ט כסלו ב'`) and after a parsha's last word (`פרשת תצא ג'`)
  overrides               overrides/recordings.json `sicha` names the sicha where the source's own title is wrong
                          (`Chelek 28 - Devarim Shabbos Chazon`, file `29_devarim_shabbos_chazon`)

The piece sid is `piece:likkutei_sichos:0:v<volume>_<occasion>[_<number>]`, the occasion being the parsha id
(`noach`), the day sid's tail (`06-14`, `shabbos_chazon`) or `avos_<n>`. It needs a volume and an occasion; the
number is added when known, so two sichos of one parsha in one volume stay apart only when both name their
number (a recording that names none gets the sid without a number: it may be either). pieces.py gives such a sid
to the recording with method `ls_sicha` and keeps it out of the word joins (`is_sicha_sid`).

What it gets wrong: a title that names two parshiyos or days takes the first; a sicha numbered in a source by its
place in the volume rather than in the parsha is read as given. Tests: python3 -I scripts/test_sections.py.
"""
import re

import norm as N

WORK = 'likkutei_sichos'
WORK_SID = 'work:' + WORK
VOL_RE = re.compile(r'^sec:likkutei_sichos:v(\d+)$')
SID_PREFIX = 'piece:likkutei_sichos:0:v'
_SID_RE = re.compile(r'^piece:likkutei_sichos:0:v\d+_')
_ALIAS = r'(?:ליקוטי|לקוטי)\s+שיחות|לקו"ש|לקוש|likk?utei\s+sichos|likk?utei\s+sichot'
_VOL_WORD = r'(?:חלק|כרך|chelek|vol\.?|volume)'
_NUM = r'(?:[א-ת]{1,2}["\']?[א-ת]?|\d{1,2})'


def is_sicha_sid(sid):
    return bool(_SID_RE.match(sid or ''))


def _num(tok):
    t = N.strip_quotes(tok or '')
    if t.isdigit():
        return int(t)
    return N.gem(t, maxlen=2)


def _clean(text):
    return re.sub(r'\s+', ' ', N.unify_quotes(N.strip_marks(text or '')).replace('–', '-').replace('—', '-')).strip()


def opens_with_alias(title):
    """The title opens with a Likkutei Sichos alias (a leading class number `12-` aside)."""
    t = re.sub(r'^\s*\d+\s*-\s*', '', _clean(title))
    return bool(re.match(r'(?:%s)(?:\s|$|-)' % _ALIAS, t, re.I))


def has_alias(title):
    return bool(re.search(r'(?:^|[\s(\-])(?:%s)(?:\s|$|-|\))' % _ALIAS, _clean(title), re.I))


def volume_in(text):
    """The volume a text names right after the alias: `ליקוטי שיחות חלק ט"ז`, `ליקוטי שיחות כ"ט`, `Likutei Sichos
    Chelek 27`; else after a volume word anywhere but at the end (`לקו"ש ויצא חלק כ שיחה ג`). None if none."""
    t = _clean(text)
    # 2026-12-22: `לקו"ש ח"ח` is חלק ח, `לקו"ש חכ"ט` חלק כ"ט; not `ח"י אלול`, the 18th
    m = re.search(r'(?:%s)\s*-?\s*(?:ח"([א-ל])|ח([יכל]"[א-ט]))(?=[\s\-()]|$)(?!\s+(?:%s))' %
                  (_ALIAS, '|'.join(_MONTHS)), t)
    if m:
        n = _num(m.group(1) or m.group(2))
        if n and 1 <= n <= 39:
            return n
    m = re.search(r'(?:%s)\s*-?\s*(?:%s\s*)?(%s)(?=[\s\-()]|$)(?!\s+(?:%s)(?:\s|$))' %
                  (_ALIAS, _VOL_WORD, _NUM, '|'.join(_MONTHS)), t, re.I)
    if m:
        n = _num(m.group(1))
        if n and 1 <= n <= 39:
            return n
    for m in re.finditer(r'(?:^|\s)%s\s+(%s)(?=[\s\-()]|$)' % (_VOL_WORD, _NUM), t, re.I):
        rest = t[m.end():].strip()
        if not rest or re.fullmatch(r'[-\s]*(?:#\s*\d+|\d+|-\s*\S+)?', rest):
            continue                                     # `– חלק ד'` at the end: the class's part
        n = _num(m.group(1))
        if n and 1 <= n <= 39:
            return n
    return None


_MONTHS = ('תשרי', 'חשון', 'חשוון', 'מרחשון', 'כסלו', 'טבת', 'שבט', 'אדר', 'ניסן', 'אייר', 'סיון', 'סיוון', 'תמוז', 'אב',
           'מנחם', 'אלול', 'tishrei', 'cheshvan', 'kislev', 'teves', 'shvat', 'adar', 'nisan', 'nissan', 'iyar',
           'sivan', 'tamuz', 'tammuz', 'av', 'elul')


def number_in(text, parsha_words=()):
    """The sicha number a text names: `שיחה ג`, `שיחת ב'`, `Sicha 2`; else `(ב)` / `(2)` or a lone `ב'` right after
    one of `parsha_words` (the parsha's names, normalized)."""
    t = _clean(text)
    m = re.search(r'(?:^|[\s(\-])(?:שיחה|שיחת|sicha|sichah)\s+(%s)(?=[\s\-()]|$)' % _NUM, t, re.I)
    if m and set(N.norm(t[m.end():]).split(' ')[:2 if re.match(r'\s+%s\s' % _NUM, t[m.end():]) else 1]) & set(_MONTHS):
        m = None             # `שיחה ג' תמוז` is the sicha of 3 Tammuz, `שיחה י"ב י"ג תמוז` of the 12th and 13th
    if m:
        n = _num(m.group(1))
        if n and 1 <= n <= 12:
            return n
    nt = ' ' + N.norm(t) + ' '
    raw_toks = re.split(r'\s+', re.sub(r'[\-]', ' ', t))
    norm_toks = [N.norm(x) for x in raw_toks]
    for pw in sorted(parsha_words, key=len, reverse=True):
        if not pw or ' ' + pw + ' ' not in nt:
            continue
        k = len(pw.split(' '))
        for i in range(len(norm_toks) - k):
            if ' '.join(x for x in norm_toks[i:i + k] if x) != pw:
                continue
            nxt = raw_toks[i + k] if i + k < len(raw_toks) else ''
            after = N.norm(raw_toks[i + k + 1]) if i + k + 1 < len(raw_toks) else ''
            m = re.fullmatch(r'\((%s)\)' % _NUM, nxt) or re.fullmatch(r'([א-ט])[\']?', nxt)
            if m and after in _MONTHS:
                m = None
            if m:
                n = _num(m.group(1))
                if n and 1 <= n <= 9:
                    return n
    # 2026-12-22: a numeral right after the month of the day it is for (`שיחת י"ט כסלו ב'`, `אלול א'`)
    m = re.search(r'(?:^|[\s\-])(?:%s)\s+([א-ט])\'?(?=\s*(?:-|$))' % '|'.join(x for x in _MONTHS if x[0] >= 'א'), t)
    if m:
        return _num(m.group(1))
    m = re.search(r'\((%s)\)' % _NUM, t)
    if m and not re.search(r'#', t[:m.start()]):
        n = _num(m.group(1))
        if n and 1 <= n <= 9:
            return n
    return None


class Sicha:
    """volume, occasion (parsha id, cal tail or avos_<n>), number, and how each was found."""

    def __init__(self, vol, occ, num, how, parsha=None, cal=None):
        self.vol, self.occ, self.num, self.how = vol, occ, num, how
        self.parsha, self.cal = parsha, cal          # what the occasion adds to the facets, if they lack it

    @property
    def sid(self):
        if not self.vol or not self.occ:
            return None
        return f'{SID_PREFIX}{self.vol}_{self.occ}' + (f'_{self.num}' if self.num else '')


def en_skel(s):
    """An English transliteration's consonant skeleton, for spellings the vocabulary lacks: lower case, letters
    only, `sh` -> `s`, `tz` kept, vowels (a e i o u) dropped, a final `h` dropped. `Bechukosei` and `Bechukosai`
    -> `bchks`, `B'Haloshcha` and `Behaaloscha` -> `bhlsc`."""
    t = re.sub(r'[^a-z ]', '', (s or '').lower())
    t = t.replace('sh', 's')
    out = []
    for w in t.split():
        w = re.sub(r'[aeiou]', '', w)
        w = re.sub(r'h$', '', w)
        if w:
            out.append(w)
    return ' '.join(out)


_EN_SKEL = {}


def _parsha_en(V, text):
    """A parsha named in English text by skeleton (en_skel), one or two words; unique skeletons only."""
    key = id(V)
    if key not in _EN_SKEL:
        m = {}
        for p, x in V.parsha.items():
            for a in [x['en']] + [a for a in x['aliases'] if not re.search('[א-ת]', a)]:
                k = en_skel(a)
                if k:
                    m.setdefault(k, set()).add(p)
                    if ' ' in k and len(k.split()[0]) >= 3:
                        m.setdefault(k.split()[0], set()).add(p)     # `Achrei` for `Acharei Mos`
        _EN_SKEL[key] = {k: next(iter(v)) for k, v in m.items() if len(v) == 1 and len(k) >= 2}
    table = _EN_SKEL[key]
    toks = en_skel(text).split()
    for n in (2, 1):
        for i in range(len(toks) - n + 1):
            k = ' '.join(toks[i:i + n])
            if k in table:
                return table[k]
    return None


def _parsha_in(V, text):
    """A parsha id named in text: after פרשת / פ' / parshas, else as a whole word (Likkutei Sichos titles name the
    parsha bare: `ליקוטי שיחות ל' תולדות ג'`). The longest alias wins."""
    nt = ' ' + N.norm(text) + ' '
    for a, p in V.parsha_alias_sorted:
        if len(a) >= 2 and re.search(r' (?:פרשת |פ |parshas |parsha )?' + re.escape(a) + ' ', nt):
            return p
    for p, x in V.parsha.items():                      # `פרשת תצא` for `כי תצא`
        ws = N.norm(x['he']).split()
        if len(ws) > 1 and len(ws[-1]) >= 3 and ' פרשת ' + ws[-1] + ' ' in nt:
            return p
    if re.search('[A-Za-z]', text or '') and not re.search('[א-ת]', text or ''):
        return _parsha_en(V, re.sub(r'(?i)likk?utei\s+sichos|chelek|sicha|vol(ume)?|\d+', ' ', text))
    return None


_EN_EXTRA = {'gimul': 3, 'gimmel': 3, 'gimmul': 3, 'hei': 5, 'vav': 6}


def _en_date(V, text):
    """An English date: letter names before a month (`Yud Beis Sivan`, `Chai Elul`, `Gimul Tamuz`; descending
    letters add up) or `R"C <month>` (Rosh Chodesh: the 1st)."""
    toks = re.sub(r'[^a-z" ]', ' ', (text or '').lower()).split()
    for i, t in enumerate(toks):
        mo = V.month_alias.get(t)
        if not mo or not re.search('[a-z]', t):
            continue
        if i and toks[i - 1] in ('r"c', 'rc', 'chodesh'):
            return V.cal_day(mo, 1)
        vals = []
        for w in reversed(toks[max(0, i - 2):i]):
            v = V.en_letters.get(w, _EN_EXTRA.get(w))
            if v is None:
                break
            vals.insert(0, v)
        if vals and all(a >= b for a, b in zip(vals, vals[1:])) and 1 <= sum(vals) <= 30:
            return V.cal_day(mo, sum(vals))
    return None


def _day_in(V, text):
    """A cal sid a text names: a date (`ח"י אלול`, `Yud Beis Sivan`), else a named day (`פורים`, `Shavuos`)."""
    import subjects
    ds = subjects.extract_dates(V, None, text)
    if ds:
        return ds[0]
    d = _en_date(V, text)
    if d:
        return d
    nt = ' ' + N.norm(text) + ' '
    for a, d in sorted(V.day_alias.items(), key=lambda x: (-len(x[0]), x[0])):
        if len(a) > 2 and ' ' + a + ' ' in nt:
            return V.day_sid(d)
    return None


def identity(V, d, title, labels=()):
    """Sicha for a recording, or None when it is not Likkutei Sichos. d: its facet dict (read only); title: its
    title; labels: its HM folder labels (leaf first) or otzer topic names."""
    vols = sorted(int(m.group(1)) for s in d['section'] for m in [VOL_RE.match(s)] if m)
    if WORK_SID in d['work'] or vols:
        is_how = 'facet'
    elif opens_with_alias(title) or (not d['work'] and has_alias(title)):
        is_how = 'title'
    else:
        return None
    how = {'work': is_how}
    v = volume_in(title)
    if v and not (len(vols) == 1 and vols[0] == v):
        vol, how['volume'] = v, 'title'          # the title names its volume: it wins over the folders
    elif len(vols) == 1:
        vol, how['volume'] = vols[0], 'facet'
    else:
        vol = None
    parsha = cal = None
    occ = None
    if len(d['parsha']) == 1:
        occ, how['occasion'] = d['parsha'][0][7:], 'facet'
    else:
        for t in [title] + list(labels):
            p = _parsha_in(V, t)
            if p:
                occ, how['occasion'], parsha = p, 'title' if t == title else 'label', 'parsha:' + p
                break
    if not occ:
        avos = [s for s in d['section'] if re.fullmatch(r'sec:pirkei_avos:\d+', s)]
        if len(avos) == 1:
            occ, how['occasion'] = 'avos_' + avos[0].rsplit(':', 1)[1], 'facet'
    if not occ:
        days = [s for s in d['cal'] if not re.fullmatch(r'cal:\d\d', s)]
        if len(days) == 1:
            occ, how['occasion'] = days[0][4:], 'facet'
        elif not days:
            for t in [title] + list(labels):
                c = _day_in(V, t)
                if c:
                    occ, how['occasion'], cal = c[4:], 'title' if t == title else 'label', c
                    break
            if not occ:                                  # 2026-12-22: `י"ט – אלול א'`: a month and a number
                m = re.search(r'-\s+(%s)\s+[א-ט]\'?\s*(?:-|$)' % '|'.join(x for x in _MONTHS if x[0] >= 'א'),
                              _clean(title))
                if m and N.norm(m.group(1)) in V.month_alias:
                    cal = V.cal_month(V.month_alias[N.norm(m.group(1))])
                    occ, how['occasion'] = cal[4:], 'title'
    pw = ()
    if occ and not occ.startswith('avos_') and occ in V.parsha:
        p = V.parsha[occ]
        pw = tuple(N.norm(a) for a in [p['he'], p['en']] + p['aliases'] if a)
        last = N.norm(p['he']).split()[-1]
        if len(last) >= 3 and last not in pw:
            pw += (last,)                                # `פרשת תצא ג'` for `כי תצא`
    num = None
    for t in [title] + list(labels):
        num = number_in(t, pw)
        if num:
            how['number'] = 'title' if t == title else 'label'
            break
    return Sicha(vol, occ, num, how, parsha=parsha, cal=cal)


def labels(V, s, occ_label):
    """(label_he, label_en) of a sicha piece: `חלק כ - נח - שיחה ג` / `Vol. 20 - Noach - Sicha 3`. occ_label:
    (he, en) of the occasion."""
    import subjects
    he = f'חלק {heb(s.vol)} - {occ_label[0]}' + (f' - שיחה {heb(s.num)}' if s.num else '')
    en = f'Vol. {s.vol} - {occ_label[1]}' + (f' - Sicha {s.num}' if s.num else '')
    return he, en


def heb(n):
    """A number as a Hebrew numeral with geresh / gershayim: 3 -> ג', 16 -> ט"ז, 20 -> כ'."""
    import subjects
    s = subjects.heb_letters(n)
    return s + "'" if len(s) == 1 else s[:-1] + '"' + s[-1]


def parse_sid(sid):
    """`piece:likkutei_sichos:0:v20_noach_3` -> (20, 'noach', 3); (vol, occ, None) without a number."""
    tail = sid[len(SID_PREFIX):]
    parts = tail.split('_')
    vol = int(parts[0])
    num = int(parts[-1]) if len(parts) > 2 and parts[-1].isdigit() and not parts[-2] == 'avos' else None
    occ = '_'.join(parts[1:-1] if num else parts[1:])
    return vol, occ, num
