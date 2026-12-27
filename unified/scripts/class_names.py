#!/usr/bin/env python3
"""The name of a class whose teacher taught the same thing more than once -> data/class_names/, and which of the times
he taught it the class is from -> data/class_rounds/.

Not a stage of build.py: it reads the finished tables of unified and of the sources that build after it (chasidut,
ytchassidus, the copied Drives, gurari, mgourarie), so run it last, before the sites' data build:

    python3 -I unified/scripts/class_names.py            # writes data/class_names/ and data/class_rounds/
    python3 -I unified/scripts/class_names.py --check    # exit 1 when a committed table is not what the data gives

Why: a source names a class for its own list. Where one teacher taught a sefer in several years, the lists meet on the
sites and in the app, and their names do not fit together: 'חלק יא' counts classes from the start of the sefer, 'חלק ב'
counts them in the chapter, HM's 'פרק לב - #1' stands five times with the series only in the folder's name.

What is taught: a maamar (`piece`), else a chapter, siman or named part of a sefer (`section`, the levels in LEVELS).
A series (`run`): the pass the pipeline found (`pass_key`), else HM's series, else the source's series and class year.
A copy (tier-A `same_as`, unified's clusters) takes the series of the recording it copies, so a class two sites have is
not two series.

Which rows are named (`select`): every class of a teacher on a maamar taught in two or more series; and on a sefer, every
class of the teacher on it once two series of 3 classes or more are there, else only the chapters taught twice.

The name: `<sefer> <chapter> – חלק <n> (<series>)`, all from fields:
  - the sefer and chapter are the subjects' labels; an English title gets the English ones
  - the series (`label_method`): `pass` (its year, or both years where it ran over Rosh Hashanah, and 'סדרה 2' for a second one of that year), `series_no` (HM's own
    number, `series.series_no` or the 'Series #2' of the series' name, with the year where all of it has one), `taught_year`, else `source` (where the site is all that sets it apart)
  - the part (`part_method`): `source` (`part_no`, where the source numbers the parts of a chapter), `counted` (the place
    among the series' classes on the chapter: where the chapter was read off the transcript, because the source's
    number then counts classes and not parts; and where no class of a chapter has a number), `single`
    (one class, no number), `class_no` (on no chapter: 'שיעור <n>', the source's running number), `hand`

`title_method`: `built` where the source's title says nothing these fields don't (`left_over` is empty; a verse of Tehillim
is kept), or the work is in data/class_names_hand.json `rebuild`; else `labelled`: the source's title as it is and the series
after it, so that 'סיכום', 'לעיונא' or a page is never lost, and no row at all where it says its year already or only the site could
be added. `built_day` / `labelled_day`: with the class's day, where one series still had two classes of one name.
`series_pos`: the class's place in its source's series, only where the source had the parts of a chapter in another order
(`in_place`). `source_title` always keeps what the source had. Findings: ../docs/class-names.md.

The round (`class_rounds`): the series as the names say it, in both languages, with its first year, its number
(`numbers_of`) and its place in a list (`order_of`). Every class `select` takes has one, also those that keep their title (it says its year already, or only the
site could be added), so that a list can put a teacher's rounds of one chapter under a line each. Series the names can't tell
apart are one round.
"""
import argparse
import collections
import datetime
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import shards  # noqa: E402
from subjects import heb_num  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'unified', 'data', 'class_names')
ROUNDS = os.path.join(ROOT, 'unified', 'data', 'class_rounds')
HAND = os.path.join(ROOT, 'unified', 'data', 'class_names_hand.json')
BY = 'unified/scripts/class_names.py'
DRIVES = ('mayonei', 'heichalmonsey', 'alperowitz', 'klyne', 'greenwald', 'kaplan', 'dalfin')
LEVELS = ('chapter', 'siman', 'named', 'front_matter', 'mishna')
# not a course through a text: the daily Tanya and Hayom Yom come round each year, a story or a niggun is no lesson
NOT_WORKS = ('work:tanya/daily', 'work:hayom_yom')
NOT_GENRES = ('genre:farbrengen', 'genre:niggun', 'genre:story', 'genre:chazara')
BAD_QUALITY = ('stub', 'deleted', 'duplicate')
SERIES_MIN = 3
NEAR_DAYS = 10
SOURCE = {'rid:hm': ('היכל מנחם', 'Heichal Menachem'), 'rid:otzer': ('אוצר החסידות', 'Otzer HaChassidus'),
          'cn': ('חסידות.נט', 'chasidut.net'), 'yt': ('ערוץ היוטיוב', 'the YouTube channel'),
          'mgourarie': ('ערוץ הטלגרם', 'the Telegram channel'),
          'mayonei': ('מעייני ישראל', 'Mayonei Yisroel'), 'heichalmonsey': ('היכל מנחם במאנסי', 'Heichal Menachem of Monsey')}
LANGS = {'אידיש': ('אידיש', 'Yiddish'), 'לשון הקודש': ('עברית', 'Hebrew'), 'English': ('אנגלית', 'English')}
OWN = ('הסדרה שלו', 'his own set')      # a teacher's own Drive or his students' archive
DASH = ' – '
COLS = ['key', 'qid', 'title', 'title_method', 'source_title', 'part', 'part_method', 'label', 'label_method', 'run', 'about', 'series_pos']
ROUND_COLS = ['key', 'qid', 'round', 'he', 'en', 'no', 'ord', 'year', 'method', 'run', 'about']
CODE = {'rid': 1, 'cn': 2, 'yt': 3, 'dr': 4, 'gu': 5, 'mg': 6}

# words a title may carry besides the fields, which say nothing about the class: the kinds of book and of lesson
FILLER = set('''ספר ספרי של בינונים תניא שיעור שיעורים מאמר מאמרי דה ד ה מלוקט המאמרים קונטרס קונטרוס קוא אגרת אגהק אגהת
שנת הרב רב ר הרהח הרהג שליטא שיחי שי עה זצל חלק פרק סימן סעיף אות על בספר לקוטי ליקוטי אמרים מצות מצוות מצוה דמ
perek chapter part shiur class siman tanya the a of rabbi reb r on in'''.split())
# what kind of class it is. The titles the maamar's aliases were read from may say it too, so it is never taken for a name
KINDS = set('לעיונא לגירסא לגרסא עיונא גירסא סיכום הקדמה הקדמת השלמה השלמות iyun girsa summary introduction קטע מאסקאווא העתר'.split())
MARKS = re.compile('[\u0591-\u05c7\u200e\u200f\u202a-\u202e\u2066-\u2069]')
YEARS = {''.join(sorted(heb_num(y))) for y in range(500, 800)}       # by letters: תשד"מ and תשמ"ד are one
NUM = r'(?:[א-ת]{1,4}|\d{1,3})'


def words(text):
    """The words of a title, without points and quote marks: 'פרק י"ב – חלק א׳' -> פרק יב חלק א."""
    t = MARKS.sub('', (text or '').lower())
    t = re.sub('[\'"׳״`’‘”“]', '', t)
    return re.findall(r'[a-z]+|\d+|[א-ת]+', t)


def spelling(w):
    """Full and short spelling as one: מצוות / מצות, היחוד / הייחוד, תשובה."""
    return re.sub('[וי]', '', w) if len(w) > 2 and re.match('[א-ת]', w) else w


def year_words(ws):
    """The words that are Hebrew years. By their first letter too: שנת has the letters of תש"נ."""
    return {w for w in ws if (w.removeprefix('ה')[:1] == 'ת' or w == 'עתר') and ''.join(sorted(w.removeprefix('ה'))) in YEARS}


def heb_value(w):
    return next((n for n in range(1, 177) if heb_num(n) == w), None)


def left_over(title, known, numbers, part, year, shown=()):
    """The words of `title` that no field says. `known`: words of the sefer, the maamar and the teacher; `numbers`: the
    chapter's; `part`: the source's part number; `year`: the class year; `shown`: the words the new name will have. A year the
    sefer or the maamar is of ('המשך תרס"ו', 'באתי לגני תש"י') is left over unless the new name says it too."""
    ws = words(title)
    ok = {spelling(w) for w in known} | {spelling(w) for w in FILLER}
    out, i = [], 0
    year_he = {heb_num(y % 1000) for y in (year, (year or 0) - 1, (year or 0) + 1)} if year else set()
    nums = {str(n) for n in numbers} | {heb_num(n) for n in numbers}
    parts = {str(part), heb_num(part)} if part else set()
    years_of = year_words(ws)
    while i < len(ws):
        w, prev = ws[i], ws[i - 1] if i else ''
        i += 1
        if w in ('פרק', 'סימן', 'perek', 'chapter', 'siman') and i < len(ws) and re.fullmatch(NUM, ws[i]):
            if ws[i] not in nums:
                out += [w, ws[i]]
            i += 1
            continue
        if w in ('חלק', 'part', 'shiur', 'שיעור') and i < len(ws) and re.fullmatch(NUM, ws[i]):
            if ws[i] in parts or w in ('שיעור', 'shiur') and part:
                i += 1
                continue
        if w in years_of and w not in shown and not (year and w.removeprefix('ה') in year_he):
            out.append(w)
            continue
        if spelling(w) in ok or w in parts and (prev in ('', 'חלק') or i == len(ws)):
            continue
        if year and (w in year_he or w.removeprefix('ה') in year_he or w == str(year)):
            continue
        out.append(w)
    return out


# ------------------------------------------------------------------ the rows

def read(path):
    p = os.path.join(ROOT, path)
    return shards.read_shards(p) if os.path.isdir(p) else []


def row(qid, src, title, spk, work, section, piece, part, year, run, day, sm=(), **more):
    return {'qid': qid, 'src': src, 'title': title or '', 'spk': spk, 'work': work or [], 'section': section or [],
            'piece': piece, 'part': part, 'year': year, 'run': run, 'day': day or '', 'sm': set(sm), 'pos': None,
            'no': None, 'pass': '', 'same': [], **more}


def load():
    """Every class of the sources, as one kind of row, by qid (the ids of transcripts/scripts/sources.py)."""
    out = {}
    dates = {r['rid']: r for r in read('unified/data/recording_dates')}
    series = {r['ser_id']: r for r in read('unified/data/series')}
    unit = {r['rid']: r['class_uid'] for r in read('unified/data/placements')}
    for r in read('unified/data/recordings'):
        d = dates.get(r['rid'], {})
        s = series.get(r['series_id']) or {}
        q = f'rid:{r["rid"]}'
        # HM's 'ר' יואל כהן - Series #2' under a maamar or a mitzvah has its number in its name only
        own = re.search(r'Series\s*#\s*(\d+)', s.get('name') or '') if r['src'] == 'hm' else None
        no = s.get('series_no') or (int(own[1]) if own else None)
        out[q] = row(q, f'rid:{r["src"]}', r['title'], r['speaker_id'], r['work'], r['section'], r['piece_sid'], r['part_no'],
                     d.get('taught_year'), f'{r["src"]}:{r["series_id"]}' + ('' if no else f':{d.get("taught_year") or ""}'),
                     d.get('recorded_date') or d.get('date_ceiling'), [k for k, v in (r['section_method'] or {}).items() if v == 'transcript'],
                     no=no, genre=r['genre'], site_lang=s.get('lang') if r['src'] == 'otzer' else None,
                     unit=unit.get(r['rid']) if r['src'] == 'otzer' else None, cal=d.get('recorded_cal'))
    for c in read('unified/data/clusters'):
        if c['tier'] == 'A' or c['kind'] != 'cross_site':
            for m in c['member_rids']:
                if m != c['canonical_rid'] and f'rid:{m}' in out:
                    out[f'rid:{m}']['same'].append(f'rid:{c["canonical_rid"]}')
    code = {'hm': 'rid', 'otzer': 'rid', 'chasidut': 'cn', 'yt': 'yt', 'gurari': 'gu', **{d: 'dr' for d in DRIVES}}
    for proj, src, key, name in (('chasidut', 'cn', 'key', 'title_he'), ('ytchassidus', 'yt', 'n', 'title')):
        items = {r[key]: r[name] for r in read(f'{proj}/data/items')}
        with open(os.path.join(ROOT, proj, 'data', 'refiled.json'), encoding='utf-8') as f:
            fixed = {int(k): v['title'] for k, v in json.load(f)['items'].items()}
        for r in read(f'{proj}/data/archive_ids'):
            if set(r['quality']) & set(BAD_QUALITY):
                continue
            q = f'{src}:{r["key"]}'
            # the years of one unbroken count of classes are one series (`counted_on`, below)
            out[q] = row(q, src, fixed.get(r['key'], items[r['key']]), r['unified_speaker_id'], r['work'], r['section'],
                         (r['piece'] or [None])[0], r['part_no'], r['taught_year'],
                         f'{src}:{r["pass_key"]}' if r['pass_key'] else f'{src}:{r["series_key"]}:{r["taught_year"] or ""}',
                         r['recorded_date'] or r['date_ceiling'], [k for k, v in r['subject_methods'].items() if v == 'transcript'],
                         pos=r['pass_pos'], genre=r['genre'], series=r['series_key'], cal=r['recorded_cal'], lost=r['audio_status'] in ('lost', 'failed'), place=r['series_pos'])
            # a pass is dated by its uploads; where the class's own words give a year two or more away, the class is not in it
            far = r['pass_key'] and r['taught_year'] and abs(r['taught_year'] - r['pass_year']) > 1
            if far:
                out[q]['run'] = f'{src}:{r["series_key"]}:{r["taught_year"]}'
            elif r['pass_key']:
                again = r['pass_key'].rsplit(':', 1)[1].partition('.')[2]
                out[q].update({'pass': (r['pass_year'], again), 'year': r['pass_year'], 'said': r['taught_year']})
            if r['same_as_tier'] == 'A':
                if src == 'cn' and r['same_as_rid']:
                    out[q]['same'].append(f'rid:{r["same_as_rid"]}')
                elif src == 'yt' and r['same_as_id'] and r['same_as_src'] in code:
                    out[q]['same'].append(f'{code[r["same_as_src"]]}:{r["same_as_id"]}')
    for proj in DRIVES:
        for r in read(f'{proj}/data/archive_ids'):
            q, s = f'dr:{r["key"]}', r['same_as'] or {}
            out[q] = row(q, proj, r['title'], r['unified_speaker_id'], r['work'], r['section'], (r['piece'] or [None])[0], r['part_no'],
                         r['taught_year'], f'{proj}:{r["series_key"]}:{r["taught_year"] or ""}', r['recorded_date'] or r['date_ceiling'],
                         [k for k, v in r['subject_methods'].items() if v == 'transcript'], pos=r['series_pos'], genre=r['genre'], cal=r['recorded_cal'],
                         list=r['series_key'], place=r['series_pos'])
            if s.get('tier') == 'A' and s['src'] in code:
                out[q]['same'].append(f'{code[s["src"]]}:{s["id"]}')
    for proj, src in (('gurari', 'gu'), ('mgourarie', 'mg')):
        up = {r['key'] for r in read(f'{proj}/data/audio/files') if r.get('status') == 'uploaded'}
        for r in read(f'{proj}/data/catalog/files'):
            if r['key'] not in up:
                continue
            sp = lambda c: [x for x in r[c].split(';') if x]  # noqa: E731,B023
            q = f'{src}:{r["key"]}'
            out[q] = row(q, proj, r['title'], 73, sp('u_work'), sp('u_section'), (sp('u_piece') or [None])[0], r['part_number'], r['taught_year'],
                         f'{proj}:{r["folder_path"] if "folder_path" in r else r["series"]}:{r["taught_year"] or ""}', r.get('class_date'),
                         genre=sp('u_genre'))
    return out


# ------------------------------------------------------------------ what is taught, and in which series

def subjects():
    return {r['sid']: r for r in read('unified/data/subjects')}


def about_of(r, subs, alias):
    """(the maamar or chapter, its sefer or None): what the class is on, or (None, the sefer) on no chapter."""
    if set(r['work']) & set(NOT_WORKS) or set(r['genre'] or []) & set(NOT_GENRES):
        return None, None
    if r['piece']:
        return alias.get(r['piece'], r['piece']), None
    secs = [s for s in r['section'] if s in subs and subs[s]['level'] in LEVELS
            and not any(o != s and o.startswith(s + ':') for o in r['section'])]
    if not secs:
        works = [w for w in r['work'] if not any(o != w and o.startswith(w + '/') for o in r['work'])]
        return None, works[0] if len(works) == 1 else None
    if len(secs) > 1:
        return None, None                              # a class on two chapters: its title says which
    return secs[0], 'work:' + secs[0].split(':')[1]


def join_copies(rows):
    """A copy's series is the one of the recording it copies, or the other way where only the copy has a pass."""
    up = {}

    def root(q):
        while up.get(q, q) != q:
            q = up[q]
        return q
    for q, r in rows.items():
        for s in r['same']:
            if s in rows and root(q) != root(s):
                up[root(q)] = root(s)
    groups = collections.defaultdict(list)
    for q in rows:
        groups[root(q)].append(q)
    for main, mem in groups.items():
        if len(mem) < 2:
            continue
        best = min(mem, key=lambda q: (not rows[q]['pass'], q != main, rows[q]['year'] is None, q))
        for q in mem:
            rows[q]['main'] = main
            if rows[best]['spk'] == rows[q]['spk'] and rows[best]['pass']:
                rows[q].update({k: rows[best][k] for k in ('run', 'year', 'pass', 'pos')})
            elif rows[main]['spk'] == rows[q]['spk']:
                rows[q].update({k: rows[main][k] for k in ('run', 'year', 'pass', 'no')} | {'from': rows[main]['src']})


def one_class(rows):
    """The parts of one otzer class are of one series: where some are copies of classes of a pass, the others, whose copies
    were not found, are of it too, unless the pass has a class of that number on the chapter already."""
    units, taken = collections.defaultdict(list), collections.defaultdict(set)
    for r in rows.values():
        if r.get('unit') is not None:
            units[r['unit']].append(r)
        if r['pass']:
            taken[(r['run'], r['about'][0])].add(r['part'])
    for mem in units.values():
        inside = [r for r in mem if r['pass']]
        if len({r['run'] for r in inside}) != 1:
            continue
        for r in mem:
            at = (inside[0]['run'], r['about'][0])
            if not r['pass'] and r['spk'] == inside[0]['spk'] and r['about'] == inside[0]['about'] and r['part'] and r['part'] not in taken[at]:
                taken[at].add(r['part'])
                r.update({k: inside[0][k] for k in ('run', 'year', 'pass')})


def counted_on(rows):
    """A source's series whose part numbers never repeat over several class years is one series that went on into the
    next year ('חלק יג' in 5782, 'חלק יד' in 5783): its `year` is the one most of it is in, the first of two alike, and its name has both (`spans_of`)."""
    by = collections.defaultdict(list)
    for r in rows.values():
        if r.get('series') and not r['pass'] and r['spk'] is not None and r['about'][1]:
            by[(r['src'], r['series'], r['about'][1])].append(r)
    for (src, key, _w), mem in by.items():
        parts = [r['part'] for r in mem]
        years = collections.Counter(r['year'] for r in mem)
        if None in parts or None in years or len(years) < 2 or len(set(parts)) != len(parts):
            continue
        if [r['part'] for r in sorted(mem, key=lambda r: (r['year'], r['part']))] != sorted(parts):
            continue
        year = min(years, key=lambda y: (-years[y], y))
        for r in mem:
            r.update({'run': f'{src}:{key}:{year}', 'year': year, 'said': r['year']})


def near(rows):
    """A class its source gives no year, put up within NEAR_DAYS of one of the same chapter and source's series that has one,
    is of that one's series ('פרק טז חלק ב' of 20 September 2012, between the first part and the third)."""
    by = collections.defaultdict(list)
    for r in rows.values():
        if r.get('series') and r['spk'] is not None and r['day'] and (r['about'][0] or r.get('hand_chapter')):
            by[(r['src'], r['series'], r['about'][0], r.get('hand_chapter'))].append(r)
    for mem in by.values():
        dated = [r for r in mem if r['year']]
        for r in mem:
            if r['year'] or r['same']:
                continue
            day = lambda x: datetime.date.fromisoformat(x['day'])  # noqa: E731
            close = [x for x in dated if abs((day(x) - day(r)).days) <= NEAR_DAYS]
            if close and len({x['run'] for x in close}) == 1:
                r.update({k: close[0][k] for k in ('run', 'year', 'pass')})


def select(rows):
    """The rows to name (module docstring)."""
    own = [r for r in rows.values() if r['spk'] is not None and any(r['about'])]
    at, course = collections.defaultdict(lambda: collections.defaultdict(set)), collections.defaultdict(lambda: collections.defaultdict(set))
    for r in own:
        one = r.get('main', r['qid'])
        if r['about'][0]:
            at[(r['spk'], r['about'][0])][r['run']].add(one)
        if r['about'][1]:
            course[(r['spk'], r['about'][1])][r['run']].add(one)
    twice = {k for k, runs in at.items() if len(runs) > 1 and len(set().union(*runs.values())) > 1}
    works = {(k[0], 'work:' + k[1].split(':')[1]) for k in twice if k[1].startswith('sec:')}
    works = {k for k in works if sum(len(m) >= SERIES_MIN for m in course[k].values()) > 1}
    return [r for r in own if (r['spk'], r['about'][0]) in twice or (r['spk'], r['about'][1]) in works]


# ------------------------------------------------------------------ the names

def year_he(y):
    h = heb_num(y % 1000)
    return f'{h[:-1]}"{h[-1]}'


def spans_of(rows):
    """{run: (first year, last year)} of the passes, and of the series `counted_on` joined. A pass through Igeres HaKodesh starts in Elul and ends in Cheshvan, and
    `pass_year` is only the year of one class in it: the name has both years, or 'שנת תשע"ז' would be called תשע"ח. A year
    counts with two classes and a tenth of the pass, so that one odd date does not stretch it."""
    said, year = collections.defaultdict(collections.Counter), {}
    for r in rows.values():
        if r['pass'] or r.get('said'):
            year[r['run']] = r['year']
            if r.get('said'):
                said[r['run']][r['said']] += 1
    out = {}
    for run, y in year.items():
        c = said[run]
        ys = [k for k, n in c.items() if n >= max(2, sum(c.values()) / 10)] or [y]
        out[run] = (min(ys), max(ys))
    return out


def labels_of(mem, spans):
    """{run: (Hebrew, English, method)} for one teacher's series."""
    by = collections.defaultdict(list)
    for r in mem:
        by[r['run']].append(r)
    own_count = by_source_number(mem)
    out = {}
    for run, rs in by.items():
        r = rs[0]
        years = {x['year'] for x in rs}
        year = years.pop() if len(years) == 1 else None
        he = year_he(year) if year else ''
        if run in spans:
            a, b = spans[run]
            he, year = (year_he(a), a) if a == b else (f'{year_he(a)}–{year_he(b)}', f'{a}–{b}')
        if r['no']:
            site = ('', '') if own_count else tuple(f'{x}, ' for x in SOURCE['rid:hm'])
            out[run] = (f'{site[0]}סדרה {r["no"]}' + (f', {he}' if he else ''), f'{site[1]}Series {r["no"]}' + (f', {year}' if year else ''), 'series_no')
        elif r['pass']:
            again = r['pass'][1]
            out[run] = (he + (f', סדרה {again}' if again else ''), f'{year}' + (f', Series {again}' if again else ''), 'pass')
        elif year:
            out[run] = (he, str(year), 'taught_year')
        else:
            out[run] = (*SOURCE.get(r.get('from') or r['src'], OWN), 'source')
    for lab in {v for v in out.values() if v[2] == 'source'}:
        runs = [k for k, v in out.items() if v == lab]
        langs = [LANGS.get(by[k][0].get('site_lang')) for k in runs]
        if len(runs) > 1 and None not in langs and len(set(langs)) == len(runs):
            for k, (he, en) in zip(runs, langs):
                out[k] = (f'{lab[0]}, {he}', f'{lab[1]}, {en}', 'source')
    return out


def by_source_number(rs):
    """Whether HM numbers the series of most of a teacher's classes on one thing, of those with a number or a year. Then its numbers are the series' numbers; else they would
    stand beside `numbers_of`'s as another count, and are given with the site's name."""
    known = {r.get('main', r['qid']): bool(r['no']) for r in rs if r['no'] or r['year']}
    return sum(known.values()) * 2 > len(known)


def numbers_of(rs, label, year):
    """{run: its number among the teacher's series of one sefer or maamar}: the source's where it numbers most of them, else the
    place by year among the series of SERIES_MIN classes or more. A series with no year has no place, and so no number; a
    class or two of some year are not a series."""
    if by_source_number(rs):
        return {r['run']: r['no'] for r in rs if r['no']}
    size = collections.defaultdict(set)
    for r in rs:
        size[label[r['run']][:2]].add(r.get('main', r['qid']))
    again = {r['run']: int((r['pass'] or (0, ''))[1] or 1) for r in rs}
    dated = sorted((k for k in label if year[k] and len(size[label[k][:2]]) >= SERIES_MIN), key=lambda k: (year[k], again[k], label[k][1]))
    place = {}
    for k in dated:
        place.setdefault(label[k][:2], len(place) + 1)
    return {k: place[label[k][:2]] for k in dated}


def order_of(rs, label, year, no):
    """{run: its place in a list of the teacher's series of one thing, from 1}: by number where they are the source's, then by
    year, then those with neither, HM's by its own number."""
    first = by_source_number(rs)
    own = {r['run']: r['no'] or 0 for r in rs}
    again = {r['run']: int((r['pass'] or (0, ''))[1] or 1) for r in rs}
    last = 10 ** 6
    place = {}
    for k in sorted(label, key=lambda k: (first and no.get(k) or last, year[k] or last, again[k], label[k][2] != 'series_no', own[k], label[k][1])):
        place.setdefault(label[k][:2], len(place) + 1)
    return {k: place[label[k][:2]] for k in label}


def round_label(lab, no):
    """The words for a round: 'סדרה 5 · תשע"ג–תשע"ד'. A label with a number in it (HM's, or a second pass of one year) gives it up."""
    out = []
    for text, word in zip(lab[:2], ('סדרה', 'Series')):
        rest = ', '.join(p for p in text.split(', ') if not re.fullmatch(word + r' \d+', p)) if no else text
        out.append(' · '.join(filter(None, (f'{word} {no}' if no else '', rest))))
    return out


def first_year(rs, run, spans):
    """The year a series is sorted by: the first of a pass, else the one class year all of it has, else None."""
    years = {r['year'] for r in rs if r['run'] == run}
    return spans[run][0] if run in spans else years.pop() if len(years) == 1 else None


def slug(en):
    """A round's id among one teacher's of one thing, fit for an address: '5773–5774' -> 5773-5774."""
    return re.sub('[^a-z0-9]+', '-', en.lower()).strip('-')


def key_of(qid):
    code, k = qid.split(':')
    return CODE[code] * 10 ** 14 + int(k)


def chapter_label(sid, subs, lang):
    """The words for a chapter under its sefer: a chapter of a part of its own ('הלכות תשובה פרק ב') has the part's."""
    s = subs[sid]
    up = subs.get(s['parent_sid']) or {}
    own = s['label_' + lang]
    if up.get('facet') != 'section' or not own:
        return own
    if up['level'] == 'book':                          # the five books of Tehillim: the chapters are counted through
        return own
    if up['level'] == 'front_matter' or words(own)[-1:] == words(up['label_' + lang])[-1:]:
        return up['label_' + lang]                    # 'הקדמה - פרק א' has one chapter in it, and says so
    return f'{up["label_" + lang]} {own}' if up['label_' + lang] else None


def work_label(sid, subs, lang):
    return {'he': 'תניא', 'en': 'Tanya'}[lang] if sid == 'work:tanya/likkutei_amarim' else subs[sid]['label_' + lang]


def in_order(rs):
    """A series' classes on one chapter, as they were given: by day (the pass's place), and those with a number by number."""
    rs = sorted(rs, key=lambda r: (r['pos'] is None, r['pos'] or 0, r['day'], r['part'] or 0, r['qid']))
    nums = [r['part'] for r in rs if r['part']]
    if len(set(nums)) == len(nums):
        by = iter(sorted((r for r in rs if r['part']), key=lambda r: r['part']))
        rs = [next(by) if r['part'] else r for r in rs]
    return rs


def number_parts(rs, plain, verse):
    """[(row, part or None, method)] of one series' classes on one chapter or maamar. `plain`: the qids whose title says
    nothing but the fields. `verse`: those that name a verse."""
    if any('hand_part' in r for r in rs):
        return [(r, r.get('hand_part'), 'hand') for r in rs]
    # HM writes '#1' on a class that has no second one
    if len(rs) == 1 and (rs[0]['part'] is None or rs[0]['part'] == 1 and rs[0]['src'] == 'rid:hm' or rs[0]['sm']):
        return [(rs[0], None, 'single')]
    running = any(r['about'][0] in r['sm'] for r in rs)
    if running or all(r['part'] is None for r in rs) and all(r['qid'] in plain and r['qid'] not in verse for r in rs):
        return [(r, i, 'counted') for i, r in enumerate(in_order(rs), 1)]
    return [(r, r['part'], 'source' if r['part'] else 'none') for r in rs]


def build(rows, subs, speakers, vocab, hand):
    """(the names, the rounds)"""
    alias = {a: r['sid'] for r in read('unified/data/pieces') for a in r.get('alias_sids') or []}
    for q, fix in hand['classes'].items():
        rows[q].update({'hand_' + k: v for k, v in fix.items() if k != 'why'})
    for r in rows.values():
        r['about'] = about_of(r, subs, alias)
    join_copies(rows)
    one_class(rows)
    counted_on(rows)
    near(rows)
    named = select(rows)
    spans = spans_of(rows)
    names = {s['speaker_id']: words(s['name_he']) + words(s['name_en']) for s in speakers}
    mem = collections.defaultdict(list)
    for r in named:
        mem[(r['spk'], r['about'][1] or r['about'][0])].append(r)
    out, rounds = [], []
    for (spk, thing), rs in sorted(mem.items()):
        label = labels_of(rs, spans)
        year = {run: first_year(rs, run, spans) for run in label}
        no = numbers_of(rs, label, year)
        place = order_of(rs, label, year, no)
        rounds += [dict(zip(ROUND_COLS, (key_of(r['qid']), r['qid'], slug(label[r['run']][1]), *round_label(label[r['run']], no.get(r['run'])), no.get(r['run']), place[r['run']], year[r['run']], label[r['run']][2], r['run'], r['about'][0] or thing)))
                   for r in rs if not r.get('lost')]
        rebuild = thing in hand['rebuild']
        chapters = collections.defaultdict(list)
        for r in rs:
            chapters[(r['run'], r['about'][0], r.get('hand_chapter'))].append(r)
        for (run, about, by_hand), cs in sorted(chapters.items(), key=lambda x: tuple(map(str, x[0]))):
            he, en, how = label[run]
            piece = bool(about) and about.startswith('piece:')
            known = set(names.get(spk, []))
            for sid in filter(None, (thing, about, *(s for r in cs for s in r['work']))):
                s = subs.get(sid) or {}
                for t in (s.get('label_he'), s.get('label_en'), *(s.get('aliases') or [])):
                    known |= set(words(t))
                known |= set(vocab.get(sid[5:], ())) if sid.startswith('work:') else set()
            known -= KINDS
            n = (subs.get(about) or {}).get('n')
            shown_words = {w for sid in (thing, about) for w in words((subs.get(sid) or {}).get('label_he'))}
            plain, verse, rashi = set(), {}, set()
            for r in cs:
                more = left_over(r['title'], known, [n] if n else [], r['part'], r['year'], shown_words)
                if thing == 'work:tehillim' and more[:2] == ['עם', 'רשי']:          # the name of the shiur: Tehillim with Rashi
                    more = more[2:]
                    rashi.add(r['qid'])
                if len(more) == 2 and more[0] == 'פסוק' and heb_value(more[1]):     # the verse it begins at
                    verse[r['qid']] = heb_num(heb_value(more[1]))
                    more = []
                if about and not more:
                    plain.add(r['qid'])
            # a class and its copies are one: the copy takes the number of the one it copies
            mains = {}
            for r in sorted(cs, key=lambda r: (r.get('main', r['qid']) != r['qid'], r['qid'])):
                mains.setdefault(r.get('main', r['qid']), r)
            nums = {r.get('main', r['qid']): (p, m) for r, p, m in number_parts(list(mains.values()), plain, verse)}
            for r in cs:
                part, pm = nums[r.get('main', r['qid'])]
                lang = 'he' if re.search('[א-ת]', r['title']) else 'en'
                lab = he if lang == 'he' else en
                shown = lab if not piece or how not in ('pass', 'taught_year') else f'נלמד {lab}' if lang == 'he' else f'taught {lab}'
                title = None
                if by_hand:
                    title, lang = f'{work_label(thing, subs, "he")} {by_hand}', 'he'
                elif about and (rebuild or r['qid'] in plain):
                    title = subs[about]['label_' + lang] if piece and about in subs else None if piece else \
                        (lambda c: c and f'{work_label(thing, subs, lang)}{" " if lang == "he" else ", "}{c}')(chapter_label(about, subs, lang))
                elif not about and rebuild and r['part']:
                    title, part, pm = f'{work_label(thing, subs, "he")}{DASH}שיעור {heb_num(r["part"])}', None, 'class_no'
                if title and r['qid'] in rashi:
                    title = title.replace('תהילים', 'תהילים עם רש"י', 1)
                if title and r['qid'] in verse:
                    title += f' פסוק {verse[r["qid"]]}'
                if title:
                    if part:
                        title += DASH + (f'חלק {heb_num(part)}' if lang == 'he' else f'Part {part}')
                    title, tm = f'{title} ({shown})', 'built'
                else:
                    said = set(words(r['title']))
                    dated = r['year'] and any(str(r['year'] + d) in said or heb_num((r['year'] + d) % 1000) in said for d in (-1, 0, 1))
                    if dated or how == 'source' and ', ' not in lab or not about and rebuild:
                        continue                       # it says its year already, or there is only the site to add
                    title, tm, part, pm = f'{r["title"]} ({shown})', 'labelled', r['part'], 'source' if r['part'] else 'none'
                out.append(dict(zip(COLS, (key_of(r['qid']), r['qid'], title, tm, r['title'], part, pm, lab, how, run, about or thing, None))))
    by_day(out, rows, subs)
    in_place(out, rows)
    # a class whose file is lost still held its place in the count, but no site has it
    out = sorted((r for r in out if not rows[r['qid']].get('lost')), key=lambda r: r['key'])
    return out, sorted(rounds, key=lambda r: r['key'])


def in_place(out, rows):
    """`series_pos`, only where it changes: a source lists its series as they were put up, and an evening's two classes often went
    up last part first. The parts of one series' chapter take the places they have between them, in the order of their numbers."""
    lists = collections.defaultdict(list)
    for r in out:
        x = rows[r['qid']]
        if x.get('place') is not None:
            lists[(x['src'], x.get('list') or x['series'], r['run'], r['about'])].append(r)
    for mem in lists.values():
        parts = [r['part'] for r in mem]
        if None in parts or len(set(parts)) != len(parts):
            continue
        for r, place in zip(sorted(mem, key=lambda r: r['part']), sorted(rows[r['qid']]['place'] for r in mem)):
            if place != rows[r['qid']]['place']:
                r['series_pos'] = place


def by_day(out, rows, subs):
    """Two classes of one series still with one name (the source gave both 'פרק לז חלק ו', or no number) get their days."""
    same = collections.defaultdict(list)
    for r in out:
        same[(rows[r['qid']]['spk'], r['title'])].append(r)
    for mem in same.values():
        if len({rows[r['qid']].get('main', r['qid']) for r in mem}) < 2:
            continue
        for r in mem:
            day = subs.get(rows[r['qid']].get('cal') or '')
            if day and day['label_he'] and r['title'].endswith(')'):
                r['title'] = f'{r["title"][:-1]}, {day["label_he"] if re.search("[א-ת]", r["title"]) else day["label_en"]})'
                r['title_method'] += '_day'


def everything():
    with open(HAND, encoding='utf-8') as f:
        hand = json.load(f)
    with open(os.path.join(ROOT, 'unified/data/vocab/works.json'), encoding='utf-8') as f:
        works = json.load(f)
    works = works if isinstance(works, list) else works['works']
    vocab = {w['id']: words(' '.join([w['he'] or '', w['en'] or '', *w['aliases']])) for w in works}
    return build(load(), subjects(), read('unified/data/speakers'), vocab, hand)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    rows, rounds = everything()
    if a.check:
        same = all(os.path.isdir(d) and list(shards.read_shards(d)) == json.loads(json.dumps(t)) for d, t in ((OUT, rows), (ROUNDS, rounds)))
        print('class_names: ' + ('up to date' if same else 'out of date: run python3 -I unified/scripts/class_names.py'))
        return 0 if same else 1
    shards.write_shards(OUT, rows, 'key', shard_rows=500, built_by=BY)
    shards.write_shards(ROUNDS, rounds, 'key', shard_rows=1000, built_by=BY)
    c = collections.Counter
    print(len(rounds), 'classes in rounds', dict(c(r['method'] for r in rounds)), sum(r['year'] is None for r in rounds), 'with no year')
    print(len(rows), 'names', dict(c(r['title_method'] for r in rows)), dict(c(r['part_method'] for r in rows)), dict(c(r['label_method'] for r in rows)))
    return 0


if __name__ == '__main__':
    sys.exit(main())
