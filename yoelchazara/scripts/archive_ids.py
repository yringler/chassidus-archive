#!/usr/bin/env python3
"""The archive's ids for every chazara of our own (podcast, Drive tapes, the index's bucket): what farbrengen it reviews,
its date, language, series, its place in R2, and the recording it is the same as.

    python -I -X utf8 yoelchazara/scripts/archive_ids.py      # committed data only; no network, no raw/

Reads data/items, data/tape_notes.json, data/audio_pairs, data/calendar.json, data/other_matches.json and unified's
committed data. Writes data/archive_ids/, data/archive_ids.json (rules, counts, coverage), data/series/, data/links/
(the HM and YouTube rows of the catalog and what they are here) and data/r2_layout/. Rules: rules.py and
docs/archive-ingest.md. A key in r2_layout never changes once written.

Same recording (`clusters`): the audio pairs. Files that hold each other whole are one group; a group held whole by
another, longer, group joins it. The main row is Heichal Menachem's when its file is in the longest group, else another
recording the archive already had (data/other_matches.json; not when a shorter file of HM's is in the cluster too), else the longest group's podcast episode, else its bucket
file, else its tape. When it is one of ours and a shorter recording the archive had joins it,
`main_method` says `event_audio_longer` (owner, 2026-12-22: the longer version is the main one). Files that only overlap
stay apart, unless one is all but whole in the other (`settle`); `own_audio_s` says how much that one alone has.

What a tape reviews: its episode's farbrengen where the audio found one (`audio_match`), else the uploader's note for its
number (`tape_note`), else its file name (`file_name`). The folders cannot be believed alone: most of the folder "5743" is
a second copy of 5741's tapes.
"""
from __future__ import annotations

import collections, hashlib, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
ROOT = os.path.dirname(PROJ)
sys.path[:0] = [HERE, os.path.join(ROOT, 'otzer', 'scripts')]
import rules as R  # noqa: E402
import shards  # noqa: E402

DATA = os.path.join(PROJ, 'data')
BY = 'yoelchazara/scripts/archive_ids.py'
SPEAKER = 8
OWN = ('podcast', 'gdrive', 'r2_archive')
RANK = {'heichal': 0, 'hm': 0, 'otzer': 0, 'chasidut': 1, 'yt': 1, 'podcast': 2, 'r2_archive': 3, 'gdrive': 4}
OTHER = {'hm': 20_000_000, 'otzer': 20_000_000, 'chasidut': 40_000_000, 'yt': 50_000_000}     # numbers for the archive's other recordings here
STUB_S = 120
PREFIX = 'yoelchazara/'
MONTH_EN = {'01': 'Tishrei', '02': 'Cheshvan', '03': 'Kislev', '04': 'Teves', '05': 'Shvat', '06': 'Adar', '07': 'Nissan',
            '08': 'Iyar', '09': 'Sivan', '10': 'Tammuz', '11': 'Av', '12': 'Elul', '13': 'Adar I'}


def rd(*p):
    return shards.read_shards(os.path.join(ROOT, *p))


def small(name):
    with open(os.path.join(DATA, name), encoding='utf8') as f:
        return json.load(f)


def sid_key(s):
    return int(hashlib.sha256(s.encode()).hexdigest()[:8], 16)


# ---------------------------------------------------------------- the same recording
NEAR, NEAR_S = 0.8, 300       # an overlap's shorter side: this much of it is in the other, and no more than this (s) is its own


def settle(p):
    """An `overlap` as `a_holds_b` / `b_holds_a` when one side is all but whole in the other (NEAR, NEAR_S): one recording,
    cut a little differently on each side. When both are, the side with more of its own holds the other."""
    if p['verdict'] != 'overlap' or 'a_extra_s' not in p:
        return p
    a = p['a_hits'] >= NEAR * p['a_windows'] and p['a_extra_s'] <= NEAR_S
    b = p['b_hits'] >= NEAR * p['b_windows'] and p['b_extra_s'] <= NEAR_S
    if not a and not b:
        return p
    return {**p, 'verdict': 'a_holds_b' if b and not (a and p['b_extra_s'] > p['a_extra_s']) else 'b_holds_a'}


def clusters(items, pairs):
    """[{'main': n, 'members': [n...], 'longest': [n...]}] of two or more files, and {n: its cluster}."""
    up = {}

    def find(x):
        while up.setdefault(x, x) != x:
            up[x] = up[up[x]]
            x = up[x]
        return x
    for p in pairs:
        if p['verdict'] == 'same':
            up[find(p['a'])] = find(p['b'])
    held = [((p['a'], p['b']) if p['verdict'] == 'a_holds_b' else (p['b'], p['a']), min(p['a_hits'], p['b_hits']))
            for p in pairs if p['verdict'] in ('a_holds_b', 'b_holds_a')]
    while True:                                 # groups each said to hold the other are near equals: one group
        H = collections.defaultdict(collections.Counter)
        for (big, little), n in held:
            if find(big) != find(little):
                H[find(little)][find(big)] += n
        two = next(((g, h) for g in H for h in H[g] if g in H.get(h, ())), None)
        if not two:
            break
        up[find(two[0])] = find(two[1])
    for (big, little), _ in held:
        find(big), find(little)
    groups = collections.defaultdict(set)
    for x in list(up):
        groups[find(x)].add(x)

    def top(g, seen=()):
        """The longest group that holds g, following the one it shares the most with."""
        nx = [h for h in H.get(g, ()) if h not in seen]
        return top(max(nx, key=lambda h: (H[g][h], -h)), (*seen, g)) if nx else g
    whole = collections.defaultdict(set)
    for g in groups:
        whole[top(g)] |= groups[g]
    kind = {i['n']: i for i in items}
    def rank(g, mem, n):
        """Another source's recording cannot say that it holds one of HM's: where the whole does and HM's file is not among the longest, ours is main."""
        o = kind[n]['origin']
        hm_less = any(kind[m]['origin'] == 'heichal' for m in mem - groups[g]) and not any(kind[m]['origin'] == 'heichal' for m in groups[g])
        return RANK[o] + (10 if hm_less and o in ('chasidut', 'yt') else 0)
    out = [{'main': min(groups[g], key=lambda n: (rank(g, mem, n), '(old)' in kind[n]['title'], -(kind[n]['duration_s'] or 0), n)),
            'members': sorted(mem), 'longest': sorted(groups[g])} for g, mem in whole.items() if len(mem) > 1]
    out.sort(key=lambda c: c['main'])
    return out, {n: c for c in out for n in c['members']}


def farbrengen_key(days):
    """The farbrengen a chazara reviews, one key for all that review it. Not an `event` it is part of: he did not hold it."""
    return f'yc:{SPEAKER}:' + '+'.join(dict.fromkeys(f'{d[0]}-{d[1]}' for d in days)) if days else ''



def _names(L, f, day):
    """What a farbrengen is called: the occasions its title names, else its parsha (a pair with a hyphen), else its named day, else the day."""
    sids = [s for s, _ in f['what'] if s] or f['parsha'] or [c for c in f['cal'] if len(c) != 6]
    out = ''
    for a, b in zip([''] + sids, sids):
        out += ('-' if a.startswith('parsha:') and b.startswith('parsha:') else '; ' if a else '') + L[b]
    return out or (day(*f['days'][0][1].split('-')) if f['days'] else '')


def name_en(L, f):
    return _names(L, f, lambda m, d: L.get(f'cal:{m}-{d}') or f'{int(d)} {MONTH_EN[m]}')


def name_he(L, f):
    return _names(L, f, lambda m, d: L.get(f'cal:{m}-{d}') or f"{heb_num(int(d))} {'אדר א׳' if m == '13' else L['cal:' + m]}")


def heb_num(n):
    """27 -> כ"ז (a day of the month)."""
    s = {15: 'טו', 16: 'טז'}.get(n) or 'יכל'[n // 10 - 1] * (n >= 10) + ('אבגדהוזחט'[n % 10 - 1] if n % 10 else '')
    return s + '׳' if len(s) == 1 else s[:-1] + '"' + s[-1]


def heb_year(y):
    """5743 -> תשמ"ג."""
    n, o = y % 1000, ''
    for v, l in ((400, 'ת'), (300, 'ש'), (200, 'ר'), (100, 'ק'), (90, 'צ'), (80, 'פ'), (70, 'ע'), (60, 'ס'), (50, 'נ'), (40, 'מ'), (30, 'ל'), (20, 'כ'), (10, 'י')):
        while n >= v:
            o, n = o + l, n - v
    o += 'אבגדהוזחט'[n - 1] if n else ''
    return o[:-1] + '"' + o[-1]


# ---------------------------------------------------------------- what each recording reviews
class Reviews:
    """The farbrengen each file reviews, from its own words and from the audio it shares with the others."""

    def __init__(self, items, pairs, notes, hm):
        self.I = {i['n']: i for i in items}
        self.notes, self.hm = notes, hm
        self.F = {}
        for i in items:
            if i['origin'] == 'podcast':
                t = R.podcast_title(i['title'])
                self.F[i['n']] = {**t, **R.farbrengen(t['year'], t['what'], R.mafteiach(i['description']))}
        self.shared = collections.defaultdict(list)            # n -> [(windows shared, other n)]
        for p in pairs:
            w = min(p['a_hits'], p['b_hits'])
            self.shared[p['a']].append((w, p['b']))
            self.shared[p['b']].append((w, p['a']))

    def by_audio(self, n):
        """The farbrengen of the episode it shares the most audio with: directly, else through a file both match."""
        ep = lambda m: self.I[m]['origin'] == 'podcast' and bool(self.F[m]['what'])      # noqa: E731
        c = [(w, -m) for w, m in self.shared[n] if ep(m)] or \
            [(min(w, w2), -m2) for w, m in self.shared[n] for w2, m2 in self.shared[m] if ep(m2) and m2 != n]
        return self.F[-max(c)[1]] if c else None

    def by_hm(self, n):
        c = [(w, -m) for w, m in self.shared[n] if self.I[m]['origin'] == 'heichal']
        h = self.hm.get(int(self.I[-max(c)[1]]['id'])) if c else None
        return h and {'year': int(h['year'][0][5:]) if h['year'] else None, 'what': [], 'parsha': list(h['parsha']), 'cal': list(h['cal']),
                      'days': [], 'date_method': '', 'methods': {}}

    def words(self, i, tape):
        """What the file's own name, or the tape index's line for its number, says -> (farbrengen, method, note, parts)."""
        note, parts = '', []
        if tape:
            y = int(tape['folder']) if tape['folder'].isdigit() else None
            t = self.notes.get(tape['folder'], {}).get(str(tape['tape'])) if tape['tape'] else None
            if t:
                note, parts = t['note'], t['parts']
                what = R.note_occasions(note, y)
                return {'year': y, 'what': what, **R.farbrengen(y, what, [])}, 'tape_note', note, parts
            if tape['name']:
                what = R.occasions(tape['name'])
                if what is None:
                    raise ValueError(f'a tape name that is not in the tables: {i["path"]}')
                return {'year': y, 'what': what, **R.farbrengen(y, what, [])}, 'file_name', '', []
            return ({'year': y, 'what': [], **R.farbrengen(y, [], [])}, 'folder_year', '', []) if y else (None, '', '', [])
        what, m = R.hebrew_title(i['title']) or [], re.match(r'(5\d\d\d)', i['title'])
        y = int(m[1]) if m else None
        return {'year': y, 'what': what, **R.farbrengen(y, what, [])}, 'title', '', []

    def of(self, i):
        """-> (farbrengen, method, tape, note, note parts, does the audio agree with the note or name)."""
        n = i['n']
        if i['origin'] == 'podcast':
            return self.F[n], 'title', None, '', [], None
        tape = R.tape_name(i['path']) if i['origin'] == 'gdrive' else None
        said, how, note, parts = self.words(i, tape)
        heard = self.by_audio(n)
        if heard:
            agrees = None
            if said and (said['parsha'] or said['cal']):
                agrees = said['year'] in (None, heard['year']) and bool(set(said['parsha'] + said['cal']) & set(heard['parsha'] + heard['cal']))
            return heard, 'audio_match', tape, note, parts, agrees
        h = self.by_hm(n)
        if h and (not said or not (said['parsha'] or said['cal']) or said['year'] not in (None, h['year'])):
            return h, 'audio_match_hm', tape, note, parts, None if not said or said['year'] in (None, h['year']) else False
        return said, how, tape, note, parts, None


# ---------------------------------------------------------------- R2 keys
def clean(s, n=80):
    s = s.replace('"', '').replace('’', "'").replace('/', '-').replace(':', '-')
    s = re.sub(r"[^A-Za-z0-9 ._()\[\],;&'-]", '', s)
    return re.sub(r'\s+', ' ', s).strip(' .')[:n].strip(' .')


def key_for(i, title, tape, what, days, year):
    """yoelchazara/audio/<year>/<MM-DD farbrengen>/<name> (<source id>).<ext>: every file of one farbrengen in one folder."""
    if days:
        d = min(days, key=lambda d: d[3])
        folder = f"{d[1]} {MONTH_EN[d[1][:2]]} - {what}"
    else:
        folder = what or 'Unidentified'
    name = 'Podcast - ' + i['title'] if i['origin'] == 'podcast' else \
        f"Drive {tape['folder']} tape {tape['tape'] or tape['name']} side {tape['side']}" if tape else \
        'Archive - ' + (clean(title) if title.isascii() else what or 'Chazara')
    return '/'.join([PREFIX + 'audio', str(year) if year else 'Year unknown', clean(folder), f"{clean(name)} ({i['id']}).{'m4a' if i['codec'] == 'aac' else 'mp3'}"])


def write_layout(new, I):
    d = os.path.join(DATA, 'r2_layout')
    old = {r['key']: r for r in shards.read_shards(d)} if os.path.exists(os.path.join(d, 'manifest.json')) else {}
    rows = [old.get(n) or {'key': n, 'origin': I[n]['origin'], 'id': I[n]['id'], 'r2_key': k, 'layout_version': 1} for n, k in sorted(new.items())]
    low = [r['r2_key'].lower() for r in rows]
    assert len(set(low)) == len(low), 'two files on one key'
    for r in rows:
        assert r['r2_key'].isascii() and len(r['r2_key']) <= 300 and all(x not in ('', '.', '..') for x in r['r2_key'].split('/')), r
    shards.write_shards(d, rows, 'key', shard_rows=400, built_by=BY)


# ---------------------------------------------------------------- the rows
def main():
    sys.stdout.reconfigure(encoding='utf8')
    items, pairs = rd('yoelchazara', 'data', 'items'), rd('yoelchazara', 'data', 'audio_pairs')
    SUBJ = rd('unified', 'data', 'subjects')
    LAB, LAB_HE = {s['sid']: s['label_en'] for s in SUBJ}, {s['sid']: s['label_he'] for s in SUBJ}
    HMF = {i['id']: i['file_name'] or '' for i in rd('chassidus', 'data', 'catalog', 'items') if i['id'] in {int(x['id']) for x in items if x['origin'] == 'heichal'}}
    hm = {r['hm_item_id']: r for r in rd('unified', 'data', 'recordings') if r['src'] == 'hm'}
    RID = {k: r['rid'] for k, r in hm.items()}
    pairs = [settle(p) for p in pairs]
    speech = {r['key']: r['speech_s'] for r in rd('yoelchazara', 'data', 'speech')}
    I = {i['n']: i for i in items}
    # the archive's other recordings that share audio with ours stand in the clusters beside the catalog's files
    met = [m for m in small('other_matches.json')['matches'] if m['joins']]
    ext = {OTHER[m['src']] + m['id']: {'n': OTHER[m['src']] + m['id'], 'origin': m['src'], 'id': m['id'], 'title': '', 'duration_s': m['duration_s']} for m in met}
    I.update(ext)
    CL, OF = clusters([*items, *ext.values()], pairs + [
        {'a': m['n'], 'b': OTHER[m['src']] + m['id'], 'verdict': {'other_holds_ours': 'b_holds_a', 'ours_holds_other': 'a_holds_b'}.get(m['verdict'], m['verdict']),
         'a_hits': m['our_hits'], 'b_hits': m['other_hits']} for m in met])
    stray = [c for c in CL if I[c['main']]['origin'] in ('chasidut', 'yt') and any(I[m]['origin'] == 'heichal' for m in c['members'])]
    assert not stray, ('a recording of another source holds one of HM: say so in that source', stray)
    alone = {}                                  # (file, other file): seconds of the first that the other lacks
    for p in pairs:
        alone[p['a'], p['b']], alone[p['b'], p['a']] = p['a_extra_s'], p['b_extra_s']

    def own_audio(n, c):
        """Seconds a file has that no longer version of its recording has (a part is read against whichever file holds it best)."""
        return min((alone[n, m] for m in (c['longest'] if c else []) if (n, m) in alone), default=None) if c and n != c['main'] and n not in c['longest'] else \
            alone.get((n, c['main'])) if c and n != c['main'] else None
    V = Reviews(items, pairs, small('tape_notes.json')['years'], hm)
    named_as = {}                               # one farbrengen, one name (and one folder): the episode's
    for i in items:
        if i['origin'] == 'podcast' and V.F[i['n']]['days']:
            named_as.setdefault(farbrengen_key(V.F[i['n']]['days']), V.F[i['n']]['label'])
    rows, series, layout = [], collections.defaultdict(list), {}
    for i in items:
        n = i['n']
        if i['origin'] not in OWN:
            continue
        f, how, tape, note, note_parts, agrees = V.of(i)
        f = f or {'year': None, 'what': [], 'parsha': [], 'cal': [], 'days': [], 'date_method': '', 'methods': {}}
        marks, year = (f['marks'] if i['origin'] == 'podcast' else []), f['year']
        methods = {s: how if m == 'title' else m for s, m in f['methods'].items()}
        for s in f['parsha'] + f['cal'] + ([f'year:{year}'] if year else []):
            methods.setdefault(s, how)
        methods['rebbe:rebbe'] = methods['genre:chazara'] = 'source'
        for s in methods:
            if s not in LAB:
                raise ValueError(f'{i["title"]}: no subject {s} in unified')
        days = [[y, md, s, R.greg(y, md)] for y, md, s in f['days']]
        named = [s for s, _ in f['what'] if s] or f['parsha'] or [c for c in f['cal'] if len(c) != 6]
        what = f.get('label') or named_as.get(farbrengen_key(f['days'])) or ' / '.join(dict.fromkeys(LAB[s] for s in named))

        # the recording it is the same as
        c = OF.get(n)
        same = {'same_as_src': '', 'same_as_id': None, 'same_as_ids': [], 'same_as_rid': None, 'same_as_method': '', 'same_as_tier': '', 'main_method': '', 'same_as_also': [], 'own_audio_s': own_audio(n, c), 'adds_s': None}
        had = [('hm' if I[m]['origin'] == 'heichal' else I[m]['origin'], int(I[m]['id'])) for m in c['members'] if I[m]['origin'] not in OWN] if c else []
        if c and c['main'] != n:
            m = I[c['main']]
            src = 'hm' if m['origin'] == 'heichal' else 'yoelchazara' if m['origin'] in OWN else m['origin']
            i2 = m['n'] if src == 'yoelchazara' else int(m['id'])
            same.update(same_as_src=src, same_as_id=i2, same_as_ids=[i2], same_as_rid=i2 if src in ('hm', 'otzer') else None, same_as_method='audio_pairs', same_as_tier='A')
        elif had:
            had.sort(key=lambda x: (RANK[x[0]], x))
            src = had[0][0]
            ids = [i2 for s2, i2 in had if s2 == src]
            adds = [alone[n, m] for m in c['members'] if I[m]['origin'] not in OWN and (n, m) in alone]
            same.update(adds_s=min(adds) if adds else None, same_as_src=src, same_as_id=ids[0], same_as_ids=ids, same_as_rid=ids[0] if src in ('hm', 'otzer') else None, same_as_method='audio_pairs', same_as_tier='A',
                        main_method='event_audio_longer', same_as_also=[list(x) for x in had if x[0] != src])

        # language: HM's copy, whose audio the language check heard; the index's tag; the tag of a file it shares audio with
        shares = [I[m] for _, m in sorted(V.shared[n], reverse=True)]
        heard = [hm[int(m['id'])]['spoken_lang'] for m in shares if m['origin'] == 'heichal' and (hm[int(m['id'])]['spoken_lang_method'] or '').startswith('audio')]
        tags = [m['site_lang'] for m in shares if m['site_lang']]
        lang, lm = (heard[0], 'archive_match') if heard else (i['site_lang'], 'source_language') if i['site_lang'] else (tags[0], 'source_language_copy') if tags else ('yi', 'owner_default')      # owner, 2026-12-23: all Yiddish; 2026-12-30: every class has a language, so a blank tape too

        quality = [q for q in marks if q != 'old'] + (['blank'] if speech[n] == 0 else []) + (['stub'] if speech[n] < STUB_S else []) + (['removed'] if i['status'] == 'removed' else [])
        lead = ' '.join(x for x in (str(year or ''), what) if x) or 'Chazara'
        if tape:
            title, tm = f"{lead} ({f'tape {tape['tape']}' if tape['tape'] else f'tape {tape['name']}'}, side {tape['side']})", 'tape'
        elif re.match(r'5\d\d\d — ', i['title']):
            title, tm = f"{lead} (tape {i['title'].split(' — ')[1]})", 'tape'
        else:
            title, tm = i['title'], 'source'
        part = f.get('part') if i['origin'] == 'podcast' else None
        key = f'year:{year}' if year else 'none'
        ceiling = i['audio_uploaded'] or i['modified'] or None
        row = {'key': n, 'origin': i['origin'], 'title': title, 'title_method': tm, 'unified_speaker_id': SPEAKER, 'speaker_method': 'source',
               'rebbe': ['rebbe:rebbe'], 'work': [], 'section': [], 'parsha': f['parsha'], 'cal': f['cal'], 'year': [f'year:{year}'] if year else [],
               'genre': ['genre:chazara'], 'topics': [], 'persons': [], 'piece': [], 'subject_methods': methods,
               'farbrengen': what, 'farbrengen_he': name_he(LAB_HE, f), 'farbrengen_method': how if what or year else '', 'farbrengen_days': days, 'farbrengen_days_method': f['date_method'],
               'tape': tape, 'tape_note': note, 'tape_note_parts': note_parts, 'name_agrees': agrees,
               'series_key': key, 'series_method': 'farbrengen_year' if year else 'no_year', 'series_pos': None,
               'part_no': part, 'part_no_method': 'title_number' if part else '',
               'taught_year': year, 'recorded_date': None, 'recorded_cal': None, 'date_precision': 'hebrew_year' if year else None,
               'date_method': 'farbrengen_year' if year else '', 'date_ceiling': ceiling, 'date_ceiling_method': 'source_file_date' if ceiling else '',
               'spoken_lang': lang, 'spoken_lang_method': lm, 'spoken_lang_catalog': i['site_lang'], 'duration_s': round(i['duration_s']) if i['duration_s'] else None,
               'speech_s': speech[n], 'quality': quality, 'superseded': 'old' in marks, 'audio_status': 'pending', 'audio_url': '', 'audio_url_method': '', 'audio_bytes': i['bytes'], 'audio_mime': '', **same,
               'farbrengen_key': farbrengen_key(days)}
        rows.append(row)
        first = min(d[3] for d in days) if days else f'{(year or 5760) - 3760}-12-31'
        series[key].append(((first, OWN.index(i['origin']), (tape or {}).get('tape') or 0, title, n), row))
        layout[n] = key_for(i, title, tape, what, days, year)
    tapes = collections.defaultdict(list)               # the sides of one farbrengen's tapes, in the order he numbered them
    for r in rows:
        if r['tape'] and r['farbrengen']:
            tapes[r['tape']['folder'], r['taught_year'], r['farbrengen_key'] or r['farbrengen']].append(r)
    for rs in tapes.values():
        for p, r in enumerate(sorted(rs, key=lambda r: (r['tape']['tape'] or 0, r['tape']['name'], r['tape']['side'], r['key'])), 1):
            r.update(part_no=p, part_no_method='tape_order')
    for xs in series.values():
        for p, (_, row) in enumerate(sorted(xs, key=lambda x: x[0]), 1):
            row['series_pos'] = p

    up = {r['key']: r for r in rd('yoelchazara', 'data', 'r2')} if os.path.exists(os.path.join(DATA, 'r2', 'manifest.json')) else {}
    for r in rows:                                      # the R2 copies (upload.py's record)
        u = up.get(r['key'])
        if u and u['status'] == 'ok':
            r.update(audio_status='ok', audio_url=u['public_url'], audio_url_method='r2_upload', audio_bytes=u['bytes'], audio_mime=u['mime'])
        elif u:
            r['audio_status'] = u['status']
    shards.write_shards(os.path.join(DATA, 'archive_ids'), rows, 'key', shard_rows=120, built_by=BY)

    ser = []
    for key, xs in series.items():
        y, rs = int(key[5:]) if key != 'none' else None, [r for _, r in xs]
        langs = collections.Counter(r['spoken_lang'] for r in rs if r['spoken_lang'])
        ser.append({'key': sid_key('yoelchazara:' + key), 'series_key': key, 'speaker_id': SPEAKER, 'year': y,
                    'name': 'חזרות מהתוועדויות הרבי, ' + (heb_year(y) if y else 'ללא שנה'),
                    'name_en': f"Chazaras of the Rebbe's farbrengens, {y or 'year unknown'}", 'name_method': 'built',
                    'sids': ['rebbe:rebbe', 'genre:chazara'] + ([f'year:{y}'] if y else []), 'members': len(rs),
                    'hours': round(sum(r['duration_s'] or 0 for r in rs) / 3600, 1), 'order_method': 'farbrengen_day', 'shape': 'recurring', 'shape_method': 'source',
                    'work': '', 'lang': langs.most_common(1)[0][0] if langs else None, 'lang_method': 'rows_majority' if langs else ''})
    ser.sort(key=lambda s: s['key'])
    shards.write_shards(os.path.join(DATA, 'series'), ser, 'key', shard_rows=100, built_by=BY)

    links, agree = [], collections.Counter()
    PV = {frozenset((p['a'], p['b'])): p for p in pairs}
    for i in [*items, *ext.values()]:
        c = OF.get(i['n'])
        if i['n'] in ext:                                   # another source's recording: what the episode it shares its audio with reviews
            eps = [m['n'] for m in sorted(met, key=lambda m: -m['our_hits']) if OTHER[m['src']] + m['id'] == i['n'] and m['verdict'] != 'overlap' and I[m['n']]['origin'] == 'podcast'][:1]
            f = V.F[eps[0]] if eps else {'label': '', 'what': [], 'days': [], 'date_method': '', 'parsha': [], 'cal': []}
            days = [[y, md, s, R.greg(y, md)] for y, md, s in f['days']]
            links.append({'key': i['n'], 'origin': i['origin'], 'id': str(i['id']), 'rid': i['id'] if i['origin'] in ('hm', 'otzer') else None, 'method': 'audio_pairs', 'episodes': eps,
                          'main': c['main'] if c else i['n'], 'farbrengen': f['label'], 'farbrengen_he': name_he(LAB_HE, f), 'farbrengen_method': 'audio_match' if eps else '', 'farbrengen_days': days, 'farbrengen_days_method': f['date_method'], 'farbrengen_key': farbrengen_key(days),
                          'parsha': f['parsha'], 'cal': f['cal'], 'own_audio_s': None})
        elif i['origin'] == 'heichal':
            # the episodes that are this recording, or parts of it, or that it is a part of: never one it only overlaps
            eps = sorted((m for _, m in V.shared[i['n']] if I[m]['origin'] == 'podcast' and PV[frozenset((i['n'], m))]['verdict'] != 'overlap'), key=lambda m: (min([d[2:] for d in V.F[m]['days']] or ['']), m))
            fs, how = [V.F[m] for m in eps if V.F[m]['what']], 'audio_match'
            h = hm.get(int(i['id']))
            said = R.hm_file(HMF[int(i['id'])], int(h['year'][0][5:]) if h and h['year'] else None)     # HM's own file name
            if fs and said:
                ok = bool({(d[0], d[1]) for d in said['days']} & {(d[0], d[1]) for f in fs for d in f['days']})
                agree[ok] += 1
                if not ok and '-v' in sys.argv:
                    print(HMF[int(i['id'])][:90], said['days'], '; '.join(f['label'] for f in fs), [d for f in fs for d in f['days']], file=sys.stderr)
            elif said and not fs:                       # no episode of the podcast is this recording
                k = farbrengen_key(said['days'])
                said['what'] = []
                fs, how = [{**said, 'label': named_as.get(k) or name_en(LAB, said)}], 'hm_file_name'
            days = [[y, md, s, R.greg(y, md)] for y, md, s in dict.fromkeys(tuple(d) for f in fs for d in f['days'])]
            links.append({'key': i['n'], 'origin': 'heichal', 'id': i['id'], 'rid': RID.get(int(i['id'])), 'method': 'hm_item_id', 'episodes': eps, 'main': c['main'] if c else i['n'],
                          'farbrengen': '; '.join(dict.fromkeys(f['label'] for f in fs)), 'farbrengen_he': '; '.join(dict.fromkeys(name_he(LAB_HE, f) for f in fs)), 'farbrengen_method': how if fs else '', 'farbrengen_days': days, 'farbrengen_days_method': fs[0]['date_method'] if fs else '', 'farbrengen_key': farbrengen_key(days),
                          'parsha': list(dict.fromkeys(s for f in fs for s in f['parsha'])), 'cal': list(dict.fromkeys(s for f in fs for s in f['cal'])), 'own_audio_s': own_audio(i['n'], c)})
        elif i['origin'] == 'youtube':
            ep = [j['n'] for j in items if j['origin'] == 'podcast' and i['id'] in j['youtube_ids']]
            links.append({'key': i['n'], 'origin': 'youtube', 'id': i['id'], 'rid': None, 'method': 'same_title' if ep else '', 'episodes': ep, 'main': ep[0] if ep else i['n'],
                          'farbrengen': '', 'farbrengen_he': '', 'farbrengen_method': '', 'farbrengen_days': [], 'farbrengen_days_method': '', 'farbrengen_key': '', 'parsha': [], 'cal': [], 'own_audio_s': None})
    links.sort(key=lambda r: r['key'])
    shards.write_shards(os.path.join(DATA, 'links'), links, 'key', shard_rows=400, built_by=BY)
    write_layout(layout, I)
    report(rows, CL, I, links, agree)


def tot(rs):
    return {'rows': len(rs), 'hours': round(sum(r['duration_s'] or 0 for r in rs) / 3600, 1), 'speech_h': round(sum(r['speech_s'] for r in rs) / 3600, 1)}


def to_settle(links):
    """HM chazaras whose farbrengen only HM's file name gives (no episode shares their audio), to check against their
    transcripts (owner, 2026-12-23). transcripts/scripts/vast/bulk_queue.py `settle_qids` reads the rids."""
    return [{'rid': x['rid'], 'why': 'hm_file_name', 'farbrengen': x['farbrengen'], 'farbrengen_key': x['farbrengen_key']}
            for x in links if x['farbrengen_method'] == 'hm_file_name']


def report(rows, CL, I, links, agree):
    kinds = {'blank': lambda r: 'blank' in r['quality'], 'new': lambda r: not r['same_as_tier'] and 'blank' not in r['quality'], 'longer_than_the_archives': lambda r: bool(r['main_method']),
             'copy_of_hm': lambda r: r['same_as_src'] == 'hm' and not r['main_method'], 'copy_of_ours': lambda r: r['same_as_src'] == 'yoelchazara',
             'copy_of_other': lambda r: r['same_as_src'] not in ('', 'hm', 'yoelchazara') and not r['main_method']}
    fields = {'speaker': lambda r: r['unified_speaker_id'], 'spoken_lang': lambda r: r['spoken_lang'], 'taught_year': lambda r: r['taught_year'],
              'parsha_or_occasion': lambda r: r['parsha'] or [c for c in r['cal'] if len(c) != 6], 'farbrengen_day': lambda r: r['farbrengen_days'],
              'series': lambda r: r['series_key'] != 'none', 'part_no': lambda r: r['part_no'], 'genre': lambda r: r['genre'], 'farbrengen_key': lambda r: r['farbrengen_key'],
              'audio_copy': lambda r: r['audio_status'] == 'ok'}
    of = lambda o: [r for r in rows if r['origin'] == o]                    # noqa: E731
    count = lambda k: dict(collections.Counter(r[k] or 'none' for r in rows).most_common())      # noqa: E731
    hm_in = {m for c in CL for m in c['members'] if I[m]['origin'] == 'heichal'}
    out = {'built_by': BY, 'items': len(rows), 'hours': tot(rows)['hours'],
           'enter_as': {k: tot([r for r in rows if g(r)]) for k, g in kinds.items()},
           'enter_as_by_origin': {o: {k: tot([r for r in of(o) if g(r)]) for k, g in kinds.items()} for o in OWN},
           'heichal_menachem': {'rows': sum(x['origin'] == 'heichal' for x in links), 'met_by_audio': len(hm_in), 'still_main': sum(I[c['main']]['origin'] == 'heichal' for c in CL),
                                'farbrengen_method': dict(collections.Counter(x['farbrengen_method'] or 'none' for x in links if x['origin'] == 'heichal')),
                                'file_name_day_against_the_episodes': {'agree': agree[True], 'disagree': agree[False]}},
           'farbrengens': {'to_settle': to_settle(links)},
           'longer_adds_h': round(sum(r['adds_s'] or 0 for r in rows) / 3600, 1),
           'copies_with_audio_of_their_own': {'rows': sum((r['own_audio_s'] or 0) > 0 for r in rows + links), 'hours': round(sum(r['own_audio_s'] or 0 for r in rows + links) / 3600, 1),
                                              'longest_s': max(r['own_audio_s'] or 0 for r in rows + links)},
           'farbrengen_method': count('farbrengen_method'), 'farbrengen_days_method': count('farbrengen_days_method'), 'spoken_lang_method': count('spoken_lang_method'),
           'names_the_audio_checked': {'agree': sum(r['name_agrees'] is True for r in rows), 'disagree': sum(r['name_agrees'] is False for r in rows),
                                       'disagree_by_folder': dict(sorted(collections.Counter((r['tape'] or {}).get('folder', '') for r in rows if r['name_agrees'] is False).items()))},
           'quality': dict(collections.Counter(q for r in rows for q in r['quality'])),
           'coverage': {o: {'all': tot(of(o)), **{f: tot([r for r in of(o) if g(r)]) for f, g in fields.items()}} for o in OWN}}
    shards.write_small_json(os.path.join(DATA, 'archive_ids.json'), out)
    print(json.dumps({k: v for k, v in out.items() if k not in ('coverage', 'farbrengens')}, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
