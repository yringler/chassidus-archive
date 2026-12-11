"""Tanya Yomi: which Tanya chapters a day's portion covers. Not a stage: the recordings stage calls this to
fill `tanya_portion` on `work:tanya/daily` rows and to emit `tanya_yomi/` (one row per portion).

    python3 -I scripts/tanya_yomi.py      # self-tests

The schedule is `data/vocab/tanya_yomi.json`, exported from @hebcal/learning by
`scripts/export_tanya_yomi.mjs` (never hand-edited). It is perpetual, keyed by (cycle, Hebrew month, day):
for each day it gives the paragraph where that day's portion starts. A portion runs from its day's start up
to (not including) the next day's start, in cycle order (19 Kislev ... Elul, Tishrei, Cheshvan, 1-18 Kislev);
18 Kislev runs to the end of Kuntres Acharon. Nothing here reads a title for the field; `title_check`
reads titles only to measure agreement (docs/tanya-yomi.md).

Units, in book order: Likkutei Amarim (LA) Title Page, Approbation, Compiler's Foreword, chapters 1..53;
Shaar HaYichud (SY) Chinukh Katan, chapters 1..12; Iggeres HaTeshuva (IT) 1..12; Iggeres HaKodesh (IK)
1..32; Kuntres Acharon (KA) 1..9 (chapter counts are the highest chapter the schedule names). Each unit's
sid is `sec:tanya/<part>:<chapter>` or the named section's sid (UNIT_SID); the Approbation has none (None).

A portion covers every unit from its start's unit to its end's; each covered unit gets `part`:
  whole   the portion holds the unit from its first paragraph to its end
  start   from the unit's first paragraph, ending inside it
  end     from inside the unit to its end
  middle  begins and ends inside the unit
A unit begins at paragraph 1 (chapter 1 paragraph 1 for a named section with chapters, e.g. the
Approbation's `3:1` is not its start). A portion ends at a unit's end when the next day starts at the first
paragraph of the following unit, or when it is the cycle's last day.
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import norm as N  # noqa: E402

METHOD = 'tanya_yomi_schedule'
BOOKS = ('LA', 'SY', 'IT', 'IK', 'KA')
PART = {'LA': 'likkutei_amarim', 'SY': 'shaar_hayichud', 'IT': 'igeres_hateshuva', 'IK': 'igeres_hakodesh',
        'KA': 'kuntres_acharon'}
NAMED = {'LA': ('Title Page', 'Approbation', "Compiler's Foreword"), 'SY': ('Chinukh Katan',)}
UNIT_SID = {'LA, Title Page': 'sec:tanya/likkutei_amarim:דף_השער', 'LA, Approbation': None,
            "LA, Compiler's Foreword": 'sec:tanya/likkutei_amarim:הקדמת_המלקט',
            'SY, Chinukh Katan': 'sec:tanya/shaar_hayichud:חינוך_קטן'}
CYCLES = ('regular', 'leap')
CYCLE_NO = {'regular': 1, 'leap': 2}
# the months of a cycle in order, from 19 Kislev; Kislev comes twice (19-30 first, 1-18 last)
ORDER = {'regular': ['cal:03', 'cal:04', 'cal:05', 'cal:06', 'cal:07', 'cal:08', 'cal:09', 'cal:10', 'cal:11',
                     'cal:12', 'cal:01', 'cal:02'],
         'leap': ['cal:03', 'cal:04', 'cal:05', 'cal:13', 'cal:06', 'cal:07', 'cal:08', 'cal:09', 'cal:10',
                  'cal:11', 'cal:12', 'cal:01', 'cal:02']}
START_DAY = 19                                   # the cycle begins 19 Kislev
SHORT = ('cal:02', 'cal:03')                     # Cheshvan, Kislev: 29 or 30 days
MERGED_BASE = 500                                # tyid offset of the 29+30 rows
REF_RE = re.compile(r'^([A-Z]{2})(?:, ([^\d]+?))? (\d+)(?::(\d+))?$')


def parse(ref):
    """'LA 33:6' -> ('LA 33', 33, 6, True?); returns (unit, chapter or None, paragraph, is_unit_start)."""
    m = REF_RE.fullmatch(ref)
    if not m or m.group(1) not in BOOKS:
        raise ValueError(f'unparseable Tanya ref {ref!r}')
    book, sec, n1, n2 = m.group(1), m.group(2), int(m.group(3)), m.group(4)
    if sec:
        if sec not in NAMED.get(book, ()):
            raise ValueError(f'unknown Tanya section {ref!r}')
        chap, para = (n1, int(n2)) if n2 else (None, n1)
        return f'{book}, {sec}', chap, para, para == 1 and chap in (None, 1)
    if n2 is None:
        raise ValueError(f'Tanya ref without a paragraph {ref!r}')
    return f'{book} {n1}', n1, int(n2), int(n2) == 1


def unit_sid(unit):
    if unit in UNIT_SID:
        return UNIT_SID[unit]
    book, ch = unit.split(' ')
    return f'sec:tanya/{PART[book]}:{int(ch)}'


def unit_no(unit):
    """A numbered unit's chapter number, else None."""
    m = re.fullmatch(r'[A-Z]{2} (\d+)', unit)
    return int(m.group(1)) if m else None


class Schedule:
    def __init__(self, table):
        self.table = table
        top = {b: 0 for b in BOOKS}
        for c in CYCLES:
            for refs in table[c].values():
                for ref in refs:
                    u, _ch, _p, _s = parse(ref)
                    if unit_no(u):
                        b = u.split(' ')[0]
                        top[b] = max(top[b], unit_no(u))
        self.units = []
        for b in BOOKS:
            self.units += [f'{b}, {s}' for s in NAMED.get(b, ())] + [f'{b} {n}' for n in range(1, top[b] + 1)]
        self.pos = {u: i for i, u in enumerate(self.units)}
        self.seq = {}                            # cycle -> [(month sid, day, ref)] in cycle order
        for c in CYCLES:
            t = table[c]
            if sorted(t) != sorted(ORDER[c]):
                raise ValueError(f'{c}: months {sorted(t)} != {sorted(ORDER[c])}')
            kis = t['cal:03']
            s = [('cal:03', d, kis[d - 1]) for d in range(START_DAY, len(kis) + 1)]
            for mo in ORDER[c][1:]:
                s += [(mo, d, r) for d, r in enumerate(t[mo], 1)]
            s += [('cal:03', d, kis[d - 1]) for d in range(1, START_DAY)]
            for _m, _d, r in s:
                if parse(r)[0] not in self.pos:
                    raise ValueError(f'{c}: unit of {r} not in the unit list')
            self.seq[c] = s
        self.ord = {c: {(m, d): i for i, (m, d, _r) in enumerate(self.seq[c])} for c in CYCLES}

    @classmethod
    def load(cls, path):
        with open(path, encoding='utf-8') as f:
            return cls(json.load(f))

    def portion(self, cycle, month, days):
        """The portion of (cycle, cal month sid, [day, ...]), the days consecutive (29 and 30 when a short
        Cheshvan or Kislev learns both on the 29th). -> {from, until, chapters} or None when a day is not in
        the schedule. `until` is the next portion's start (exclusive), None on the cycle's last day."""
        o = self.ord.get(cycle, {})
        idx = [o.get((month, d)) for d in days]
        if not days or None in idx or idx != list(range(idx[0], idx[0] + len(idx))):
            return None
        seq = self.seq[cycle]
        a = seq[idx[0]][2]
        b = seq[idx[-1] + 1][2] if idx[-1] + 1 < len(seq) else None
        ua, _c, _p, a_start = parse(a)
        if b is None:
            last, at_end = len(self.units) - 1, True
        else:
            ub, _c, _p, b_start = parse(b)
            last, at_end = (self.pos[ub] - 1, True) if b_start else (self.pos[ub], False)
        first = self.pos[ua]
        chapters = []
        for i in range(first, last + 1):
            begins = i > first or a_start
            reaches = i < last or at_end
            part = 'whole' if begins and reaches else 'start' if begins else 'end' if reaches else 'middle'
            u = self.units[i]
            chapters.append({'sid': unit_sid(u), 'unit': u, 'part': part})
        return {'from': a, 'until': b, 'chapters': chapters}

    def rows(self):
        """One row per portion: every day of both cycles, then a 29+30 row for Cheshvan and Kislev."""
        out = []
        for c in CYCLES:
            for i, (m, d, _r) in enumerate(self.seq[c]):
                out.append(self._row(c, i + 1, m, [d], CYCLE_NO[c] * 1000 + i + 1))
            for m in SHORT:
                if len(self.table[c][m]) == 30:
                    i = self.ord[c][(m, 29)]
                    out.append(self._row(c, i + 1, m, [29, 30], CYCLE_NO[c] * 1000 + MERGED_BASE + i + 1))
        out.sort(key=lambda r: r['tyid'])
        return out

    def _row(self, cycle, ord_, month, days, tyid):
        p = self.portion(cycle, month, days)
        return {'tyid': tyid, 'cycle': cycle, 'ord': ord_, 'cal': [f'{month}-{d:02d}' for d in days],
                'from': p['from'], 'until': p['until'], 'chapters': p['chapters'], 'method': METHOD}


def row_key(cycle, cal):
    """(cycle, tuple of a recording's cal day sids) -> the key of its tanya_yomi row."""
    return cycle, tuple(sorted(cal))


def cal_days(cal):
    """A row's cal day sids -> (month sid, [days]) when all are days of one month, else None."""
    ds = [re.fullmatch(r'(cal:\d\d)-(\d\d)', s) for s in cal]
    ds = [m for m in ds if m]
    if not ds or len({m.group(1) for m in ds}) != 1:
        return None
    return ds[0].group(1), sorted(int(m.group(2)) for m in ds)


# ---------------------------------------------------------------- title agreement (a check, not a field)

TITLE_RE = re.compile(r'פרק ([א-ת]{1,2}["\']?[א-ת]?)(?=[\s.\'"]|$)')


def title_check(title, chapters):
    """Compare the chapters a daily row's title names with its portion. -> None when the title names no
    chapter, else (kind, agrees): kind `opens` when the title begins with `פרק X` (agrees when the portion's
    first unit is chapter X from its start), `names` otherwise (agrees when X is a covered unit's chapter or
    the chapter right after the last one, whose opening words a title may quote)."""
    t = N.unify_quotes(title or '').lstrip(' [(')
    nums = [N.gem(x, 2) for x in TITLE_RE.findall(t)]
    nums = [n for n in nums if n]
    if not nums:
        return None
    covered = [unit_no(c['unit']) for c in chapters]
    if t.startswith('פרק'):
        c0 = chapters[0]
        return 'opens', unit_no(c0['unit']) == nums[0] and c0['part'] in ('whole', 'start')
    last = covered[-1]
    ok = all(n in covered or (last is not None and n == last + 1) for n in nums)
    return 'names', ok


# ---------------------------------------------------------------- self-tests

def _test():
    assert parse('LA 33:6') == ('LA 33', 33, 6, False)
    assert parse('LA 4:1') == ('LA 4', 4, 1, True)
    assert parse("LA, Compiler's Foreword 1") == ("LA, Compiler's Foreword", None, 1, True)
    assert parse('LA, Approbation 3:1') == ('LA, Approbation', 3, 1, False)
    assert unit_sid('LA 5') == 'sec:tanya/likkutei_amarim:5'
    assert unit_sid('SY, Chinukh Katan') == 'sec:tanya/shaar_hayichud:חינוך_קטן'
    assert unit_sid('LA, Approbation') is None
    S = Schedule.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'vocab',
                                   'tanya_yomi.json'))
    assert len(S.seq['regular']) == 355 and len(S.seq['leap']) == 385
    assert S.seq['regular'][0] == ('cal:03', 19, 'LA, Title Page 1')
    P = S.portion
    # 19 Kislev: the title page, whole; a regular cycle's next day starts at the Foreword, so the
    # Approbation (no sid) falls inside the first day
    assert P('regular', 'cal:03', [19])['chapters'] == [
        {'sid': 'sec:tanya/likkutei_amarim:דף_השער', 'unit': 'LA, Title Page', 'part': 'whole'},
        {'sid': None, 'unit': 'LA, Approbation', 'part': 'whole'}]
    assert [c['unit'] for c in P('leap', 'cal:03', [19])['chapters']] == ['LA, Title Page', 'LA, Approbation']
    # leap 20 Kislev: the Approbation (no sid), from inside it to its end
    assert P('leap', 'cal:03', [20])['chapters'] == [{'sid': None, 'unit': 'LA, Approbation', 'part': 'end'}]
    # a day inside one chapter, its start, its end
    assert [c['part'] for c in P('regular', 'cal:03', [28])['chapters']] == ['middle']      # LA 4:5 -> 4:11
    assert P('regular', 'cal:03', [27])['chapters'][0]['part'] == 'start'                   # LA 4:1 -> 4:5
    assert P('regular', 'cal:03', [29])['chapters'] == [
        {'sid': 'sec:tanya/likkutei_amarim:4', 'unit': 'LA 4', 'part': 'end'}]              # LA 4:11 -> 5:1
    # a whole chapter in one day (LA 2:1 -> 3:1)
    assert P('regular', 'cal:03', [24])['chapters'] == [
        {'sid': 'sec:tanya/likkutei_amarim:2', 'unit': 'LA 2', 'part': 'whole'}]
    # a short Kislev: 29 and 30 on the 29th, LA 4:11 -> into chapter 5 (until Tevet 1)
    p = P('regular', 'cal:03', [29, 30])
    assert p['from'] == 'LA 4:11' and [(c['unit'], c['part']) for c in p['chapters']][0] == ('LA 4', 'end')
    assert p['chapters'][1]['unit'] == 'LA 5'
    # the crossing day: IK 26:30 -> IK 27:2 (regular Cheshvan 11, leap Cheshvan 10)
    for c, d in (('regular', 11), ('leap', 10)):
        p = P(c, 'cal:02', [d])
        assert p['from'] == 'IK 26:30' and p['until'] == 'IK 27:2', p
        assert [(x['unit'], x['part']) for x in p['chapters']] == [('IK 26', 'end'), ('IK 27', 'start')]
    # the cycle's last day, 18 Kislev: to the end of Kuntres Acharon
    p = P('regular', 'cal:03', [18])
    assert p['until'] is None and p['chapters'][-1]['unit'] == 'KA 9' and p['chapters'][-1]['part'] == 'whole'
    # leap Adar I (cal:13) and Adar II (cal:06) are different portions; regular has no cal:13
    assert P('leap', 'cal:13', [1])['from'] == 'LA 26:1' and P('leap', 'cal:06', [1])['from'] != 'LA 26:1'
    assert P('regular', 'cal:13', [1]) is None
    # not consecutive, unknown day
    assert P('regular', 'cal:03', [27, 29]) is None and P('regular', 'cal:12', [30]) is None
    rows = S.rows()
    assert len(rows) == 355 + 385 + 4 and len({r['tyid'] for r in rows}) == len(rows)
    assert cal_days(['cal:02', 'cal:02-29', 'cal:02-30']) == ('cal:02', [29, 30])
    assert cal_days(['cal:02-29', 'cal:03-01']) is None and cal_days(['cal:02']) is None
    ch = P('regular', 'cal:03', [24])['chapters']
    assert title_check('פרק ב. ונפש השנית', ch) == ('opens', True)
    assert title_check('פרק ג. והנה', ch) == ('opens', False)
    assert title_check('ונפש "14" - פרק ג. והנה', ch) == ('names', True)
    assert title_check('24 Kislev', ch) is None
    assert title_check('פרק נ"ב וכמו', [{'unit': 'LA 52', 'part': 'start'}]) == ('opens', True)
    assert title_check('היא מצוה עצמה "104" - פרק ל"ט ומפני', [{'unit': 'LA 38', 'part': 'end'}]) == ('names', True)
    print('tanya_yomi: ok')


if __name__ == '__main__':
    _test()
