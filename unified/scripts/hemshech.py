"""Hemshech maamarim (pipeline d1-6): which maamar of a hemshech a recording studies.

Not a stage: the `recordings` stage calls `emit(ctx, rows)` after it has built its rows, and
`../../gurari/scripts/hemshech_maamarim.py` imports `Placer` for gurari's files, so one rule places both.

Why a text rule. The two hemshechim (work:hemshech_samach_vav, work:hemshech_ayin_beis) have no section
sids, and a piece sid exists for only some maamarim (HM often files a whole course under the maamar it
starts with, so the HM category piece names the first maamar for every class of the course). The maamar a
class is on is often said only in its title. So the hand-made list `data/vocab/hemshechim.json` names, per
maamar, the patterns that claim a recording, and this module applies them.

Rule (`Placer.place`), first match wins; the method is recorded with the result:
  opening              the title's opening words (`opening_of`: the leading class number `N-` / `N.`, the
                       hemshech's name and 'ד"ה' stripped) match a maamar's `starts` pattern,
                       and the recording has no year facet, or the maamar no year, or the recording's year
                       facets include the maamar's year
  opening_other_year   the opening words match only maamarim whose year the recording's year facets
                       contradict: the first such maamar in list order
  piece                the recording's piece sid is in a maamar's `pieces`
  hm_category          the title of one of the HM item's categories (trimmed) is in a maamar's `hm`
  opening_unquoted     (2026-12-17) no pattern matches as written, but one does once quote marks (gershayim,
                       geresh) are removed from both the opening and the pattern and 'יוט' is read as 'יום טוב':
                       chasidut.net writes no quote marks ('המשך תרסו ... דה יוט של ראש השנה'). Tried after
                       `piece` and `hm_category`, so no recording any earlier step placed moves or changes method
  title                the whole title matches a maamar's `titles` pattern (case-insensitive)
  none                 nothing claims it (maamar null)
`matched` is the pattern, piece sid or category title that claimed the recording.
The hemshech's name that `opening_of` strips: 'המשך' or 'ספר המאמרים' and the year (תרס"ו / תער"ב, quote marks
optional), then on chasidut.net's titles an optional 'פרשת <one to three words>' and 'מאמר' before the 'ד"ה' (or
'דה'): 'ספר המאמרים תרסו פרשת בהר בחוקותי דה כי תבאו אל הארץ חלק א' opens 'כי תבאו אל הארץ חלק א'.

Patterns are Python `re` syntax; the list's patterns use only the subset that reads the same in
JavaScript (where they ran before d1-6). Self-tests: `python3 -I scripts/hemshech.py`.

Emits: hemshech_maamarim (key rid): rid, hemshech, work, maamar, method, matched. One row per unified
recording whose `work` holds a hemshech's work sid.
"""
import collections
import json
import os
import re

VOCAB = 'vocab/hemshechim.json'
METHODS = ('opening', 'opening_other_year', 'opening_unquoted', 'piece', 'hm_category', 'title', 'none')

_NUM = re.compile(r'^\s*[0-9]+\s*[-.]\s*')
_HEMSHECH = re.compile(r'^(?:המשך|ספר\s+המאמרים)\s+(תרס"?ו|תער"?ב)(?![א-ת"])\s*')
# chasidut.net: 'פרשת <parsha>' (one to three words) and 'מאמר' between the hemshech's name and the 'דה'
_PARSHA_DH = re.compile(r'^פרשת(?:\s+\S+){1,3}?\s+(?=(?:מאמר\s+)?(?:ד"ה|דה)\s)')
_MAAMAR = re.compile(r'^מאמר\s+(?=(?:ד"ה|דה)\s)')
_DH = re.compile(r'^ד"ה\s*')
_DH_BARE = re.compile(r'^דה\s+')
_QUOTES = re.compile('["\'\u05f3\u05f4\u201c\u201d\u2018\u2019]')
_YOMTOV = re.compile(r'(?<![א-ת])יוט(?![א-ת])')


def opening_of(title):
    """A title's opening words: no leading class number, no hemshech name ('המשך תרס"ו', 'ספר המאמרים תרסו'), no
    chasidut.net 'פרשת <parsha>' or 'מאמר' after it, no 'ד"ה' (or 'דה' after a hemshech name)."""
    t = _NUM.sub('', title, count=1)
    named = _HEMSHECH.match(t)
    t = _HEMSHECH.sub('', t, count=1)
    if named:
        t = _PARSHA_DH.sub('', t, count=1)
        t = _MAAMAR.sub('', t, count=1)
        t = _DH_BARE.sub('', t, count=1)
    t = _DH.sub('', t, count=1)
    return t.strip()


def unquoted(text):
    """Text with no quote marks (gershayim, geresh, their ASCII and typographic forms) and 'יוט' read as 'יום טוב':
    how `opening_unquoted` compares a title written without them."""
    return _YOMTOV.sub('יום טוב', _QUOTES.sub('', text or ''))


def load_vocab(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


class Placer:
    """The rules of one vocab file, compiled."""

    def __init__(self, vocab):
        self.hemshechim = []
        for h in vocab['hemshechim']:
            starts, pieces, hm, titles = [], {}, {}, []
            for m in h['maamarim']:
                for t in m.get('starts') or []:
                    starts.append((re.compile(t), t, m, re.compile(unquoted(t))))
                for p in m.get('pieces') or []:
                    pieces.setdefault(p, m)
                for c in m.get('hm') or []:
                    hm.setdefault(c, m)
                for t in m.get('titles') or []:
                    titles.append((re.compile(t, re.I), t, m))
            self.hemshechim.append({'key': h['key'], 'work': h['work'], 'starts': starts, 'pieces': pieces,
                                    'hm': hm, 'titles': titles})

    def of_work(self, works):
        """The hemshechim whose work sid is in `works`."""
        return [h for h in self.hemshechim if h['work'] in works]

    def place(self, h, title, years, piece_sid, hm_titles):
        """(maamar key or None, method, matched) for one recording of hemshech `h`.

        years: the recording's `year:` sids; piece_sid: its piece sid or None; hm_titles: the titles of its
        HM categories (empty for otzer and teacher files)."""
        title = title or ''
        opening = opening_of(title)
        loose = None
        for rx, pat, m, _ in h['starts']:
            if not rx.search(opening):
                continue
            y = m.get('year')
            if y is None or not years or f'year:{y}' in years:
                return m['key'], 'opening', pat
            if loose is None:
                loose = (m['key'], 'opening_other_year', pat)
        if loose:
            return loose
        if piece_sid and piece_sid in h['pieces']:
            return h['pieces'][piece_sid]['key'], 'piece', piece_sid
        for c in hm_titles:
            c = (c or '').strip()
            if c and c in h['hm']:
                return h['hm'][c]['key'], 'hm_category', c
        # after every older step, so a row they place keeps its method (no HM, otzer or gurari placement moves)
        bare = unquoted(opening)
        for _, pat, m, urx in h['starts']:
            y = m.get('year')
            if urx.search(bare) and (y is None or not years or f'year:{y}' in years):
                return m['key'], 'opening_unquoted', pat
        for rx, pat, m in h['titles']:
            if rx.search(title):
                return m['key'], 'title', pat
        return None, 'none', None


def emit(ctx, rows, placed=None):
    """Place every unified recording of a hemshech and emit `hemshech_maamarim`. `placed` {rid: (hemshech key,
    work, maamar, method, matched)} are placements the `pieces` stage already made (with the piece sid each
    recording carried before d1-6, so the placements do not move); rows it lacks are placed here."""
    placer = Placer(ctx.read_json(VOCAB))
    cats = ctx.inputs.by_key('hm_categories')
    placed = placed or {}
    out = []
    for r in rows:
        if r['rid'] in placed:
            hk, work, key, method, matched = placed[r['rid']]
            out.append({'rid': r['rid'], 'hemshech': hk, 'work': work, 'maamar': key, 'method': method,
                        'matched': matched})
            continue
        hs = placer.of_work(r['work'] or [])
        if not hs:
            continue
        if len(hs) > 1:
            raise ValueError(f'rid {r["rid"]}: in more than one hemshech')
        h = hs[0]
        titles = [cats[c]['title'] for c in (r['hm_category_ids'] or []) if c in cats]
        key, method, matched = placer.place(h, r['title'], r['year'] or [], r['piece_sid'], titles)
        out.append({'rid': r['rid'], 'hemshech': h['key'], 'work': h['work'], 'maamar': key, 'method': method,
                    'matched': matched})
    out.sort(key=lambda x: x['rid'])
    ctx.emit('hemshech_maamarim', out, 'rid')
    by = collections.Counter((x['hemshech'], x['method']) for x in out)
    for (h, m), n in sorted(by.items()):
        ctx.fact(f'hemshech_{h.replace("-", "_")}_{m}', n)
    ctx.log(f'hemshech_maamarim: {len(out)} recordings; ' + ', '.join(f'{h} {m} {n}' for (h, m), n in sorted(by.items())))


def _selftest():
    assert opening_of('3-החודש הזה') == 'החודש הזה'
    assert opening_of(' 12. המשך תרס"ו ד"ה זה היום') == 'זה היום'
    assert opening_of('המשך תער"ב ד"ה ויחן שם ישראל') == 'ויחן שם ישראל'
    assert opening_of('ד"ה 3-x') == '3-x'           # the number goes only at the very start
    # chasidut.net: no quote marks, 'ספר המאמרים', 'פרשת <parsha>' and 'מאמר' before 'דה'
    assert opening_of('המשך תרסו פרשת לך לך דה ויאמר וגו דף פו') == 'ויאמר וגו דף פו'
    assert opening_of('ספר המאמרים תרסו פרשת בהר בחוקותי דה כי תבאו אל הארץ חלק א') == 'כי תבאו אל הארץ חלק א'
    assert opening_of('המשך תרסו מאמר דה ויצא יעקב חלק ב') == 'ויצא יעקב חלק ב'
    assert opening_of('ספר המאמרים תרסו דה יוט של ראש השנה חלק א שנת תשעט') == 'יוט של ראש השנה חלק א שנת תשעט'
    assert opening_of('שיעור בנושא מלכות') == 'שיעור בנושא מלכות'
    assert opening_of('דה זה היום') == 'דה זה היום'      # a bare 'דה' only after a hemshech's name
    assert unquoted('יוט של ר"ה') == 'יום טוב של רה'
    vocab = {'hemshechim': [{'key': 'h', 'work': 'work:w', 'maamarim': [
        {'key': 'a', 'year': 5666, 'starts': ['^זה היום'], 'pieces': ['piece:x'], 'hm': ['זה היום'], 'titles': ['Zeh? Hayom']},
        {'key': 'b', 'year': 5673, 'starts': ['^זה היום']},
        {'key': 'c', 'year': 5667, 'starts': ['^תקעו'], 'hm': ['תקעו בחודש']},
    ]}]}
    p = Placer(vocab)
    h = p.of_work(['work:w'])[0]
    assert p.place(h, '2-זה היום', ['year:5673'], None, []) == ('b', 'opening', '^זה היום')
    assert p.place(h, '2-זה היום', [], None, []) == ('a', 'opening', '^זה היום')
    assert p.place(h, 'זה היום', ['year:5680'], None, []) == ('a', 'opening_other_year', '^זה היום')
    assert p.place(h, 'Shiur 4', [], 'piece:x', ['תקעו בחודש']) == ('a', 'piece', 'piece:x')
    assert p.place(h, 'Shiur 4', [], 'piece:y', [' תקעו בחודש ']) == ('c', 'hm_category', 'תקעו בחודש')
    assert p.place(h, 'Ze Hayom 3', [], None, []) == ('a', 'title', 'Zeh? Hayom')
    assert p.place(h, 'nothing', [], None, []) == (None, 'none', None)
    vocab['hemshechim'][0]['maamarim'].append({'key': 'd', 'starts': ["^יום טוב של ר\"ה"]})
    p = Placer(vocab)
    h = p.of_work(['work:w'])[0]
    assert p.place(h, 'המשך תרסו דה יוט של רה חלק ב', [], None, []) == ('d', 'opening_unquoted', '^יום טוב של ר"ה')
    assert p.place(h, 'המשך תרס"ו ד"ה יום טוב של ר"ה', [], None, []) == ('d', 'opening', '^יום טוב של ר"ה')
    assert p.of_work(['work:other']) == []
    here = os.path.dirname(os.path.abspath(__file__))
    real = Placer(load_vocab(os.path.join(here, '..', 'data', VOCAB)))
    assert [x['key'] for x in real.hemshechim] == ['samach-vav', 'ayin-beis']
    print('hemshech: self-tests passed')


if __name__ == '__main__':
    _selftest()
