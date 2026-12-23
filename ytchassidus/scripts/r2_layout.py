"""The readable R2 layout of the @chassidus channel's audio: one key per uploaded video, in folders with English names.

    python -I -X utf8 ytchassidus/scripts/r2_layout.py [--dry-run]    # data/r2_layout/ + data/r2_layout.json
    python -X utf8 ytchassidus/scripts/test_r2_layout.py

Built like chasidut's (../../chasidut/scripts/r2_layout.py, whose names, transliteration and segment rules it uses, so
one teacher and one sefer have the same folder names in both sources). Rule, counts and examples: ../docs/r2-layout.md.
The objects are moved by r2_move.py; sites read `audio_url` from data/archive_ids/ and never build a key.

Key: ytchassidus/audio/<speaker>/<work or category>/[<section>/][<series>/][<year>/]<prefix> - <title> (<video id>).mp3

Everything is read from fields of data/archive_ids/, data/series/ and data/items/ (`title`, for the file name only).
Stability: a row already in data/r2_layout/ keeps its key; only uploaded videos with no row get one. A different layout
means a new LAYOUT_VERSION and `--relayout`, then r2_move.py.
"""
from __future__ import annotations

import argparse
import collections
import datetime
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
MONO = os.path.dirname(PROJ)
DATA = os.path.join(PROJ, 'data')
sys.path.insert(0, HERE)
import ingest_rules as IR  # noqa: E402
import shards  # noqa: E402
import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location('chasidut_r2_layout', os.path.join(MONO, 'chasidut', 'scripts', 'r2_layout.py'))
CL = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(CL)

BY = 'ytchassidus/scripts/r2_layout.py'
LAYOUT_VERSION = 1
PREFIX = 'ytchassidus/'
ROOT = PREFIX + 'audio/'
MAX_FOLDER, MAX_FILE, MAX_KEY = 60, 120, 230   # characters; a download into a short Windows folder stays under 260
SECTION_OVER, SECTION_MIN_AVG, SECTION_ALWAYS = 12, 2, 50
SERIES_MIN = 3
SPLIT_OVER = 200
NAMES_PATH = os.path.join(DATA, 'layout_names.json')
LAYOUT_DIR = os.path.join(DATA, 'r2_layout')
SUMMARY_PATH = os.path.join(DATA, 'r2_layout.json')
COLS = ['n', 'video_id', 'r2_key', 'layout_version', 'speaker_folder', 'speaker_method', 'work_folder', 'work_method',
        'section_folder', 'section_method', 'series_folder', 'series_method', 'year_folder', 'file_name',
        'file_prefix_method', 'title_method', 'assigned']
DANGLING = re.compile(r"[ (](Rabbi|Reb|Rav|R'|R|HaRav|MeHaRav|the|of|by|and|with|Shel|Al|On|DH|Part|Chapter|-)$", re.I)
VIDEO_ID = re.compile(r'[A-Za-z0-9_-]{11}')
SAFE_KEY = re.compile(r"[A-Za-z0-9 \-_.,()'/]+")
WINDOWS_RESERVED = re.compile(r'(con|prn|aux|nul|com\d|lpt\d)(\..*)?', re.I)
seg = lambda s, n=MAX_FOLDER: CL.safe_segment(s, n)  # noqa: E731


def label(sid, S, tr):
    r = S[sid]
    return r.get('label_en') or r.get('short_en') or tr.text(r['label_he'])[0]


def speaker_level(row, item, SP, tr):
    sid = row['unified_speaker_id']
    if sid and SP.get(sid, {}).get('name_en'):
        return SP[sid]['name_en'], 'speaker_name_en'
    if len(item.get('speakers_named') or []) > 1:
        return CL.VARIOUS_SPEAKERS, 'speakers_named'
    if row['speaker_name']:
        return tr.text(row['speaker_name'])[0], 'speaker_name_translit'
    return CL.UNKNOWN_SPEAKER, 'unknown'


def work_level(row, S, names, tr, parsha_pns):
    """(folder, method, sid it shows). The sefer first; else the first category of names.categories the row has."""
    works = CL.leaf(row['work'], S)
    if works:
        return label(works[0], S, tr), 'work_label', works[0]
    c = names['categories']
    if 'topic:halacha' in row['topics']:
        return c['topic:halacha'], 'topic', 'topic:halacha'
    if 'genre:maamar' in row['genre'] and 'genre:farbrengen' not in row['genre']:
        k = 'genre:maamar+rebbe:rebbe' if 'rebbe:rebbe' in row['rebbe'] else 'genre:maamar'
        return c[k], 'genre', None
    for g in ('genre:farbrengen', 'genre:story'):
        if g in row['genre']:
            return c[g], 'genre', None
    if row['parsha']:
        return c['parsha'], 'parsha', None
    if row['cal']:
        return c['cal'], 'calendar', None
    if row['topics']:
        return c['topics'], 'topic', None
    if row['playlist_pn'] in parsha_pns:                 # a weekly-parsha playlist (archive_map.json title_parsha)
        return c['parsha'], 'playlist_weekly_parsha', None
    if row['series_key']:
        return c['series'], 'series_only', None
    return CL.UNCATEGORIZED, 'none', None


def section_level(row, wsid, wm, S, names, tr):
    if wsid == 'work:hayom_yom':                         # the month; a day's parent is its month
        for d in CL.leaf(row['cal'], S):
            m = re.fullmatch(r'cal:(\d\d[a-z]?|\w+)-\d\d', d)
            p = S[d].get('parent_sid')
            if m and p:
                return label(p, S, tr), 'cal_month', d
        return '', 'none', None
    if wsid and wsid.startswith('work:'):
        name, how, sid = CL.section_level(row, wsid, S, names, tr)
        return name, how, sid
    facets = {'parsha': ('parsha',), 'playlist_weekly_parsha': (), 'series_only': (), 'none': ()}.get(wm, ('cal', 'parsha'))
    if wm == 'topic' and wsid is None:
        facets = ('topics',)
    for f in facets:
        sids = CL.leaf(row[f], S)
        if sids:
            return label(sids[0], S, tr), f'{f}_label', sids[0]
    return '', 'none', None


def series_level(ser, shown, shown_section, S, names, tr):
    """The playlist's hand name, else its transliteration; none when its own subjects are all in the folders above."""
    if not ser:
        return '', 'none'
    hand = names['playlists'].get(str(ser['pn']))
    if hand == '-' or (hand and hand[0] == '~' and shown_section):
        return '', 'generic'
    hand = hand and hand.lstrip('~')
    own = CL.leaf([s for s in ser['sids'] if s in S and S[s]['facet'] not in ('rebbe', 'genre')], S)
    seen = set(shown)
    for s in shown:
        seen.update(CL.ancestors(s, S))
    if own and all(s in seen for s in own):
        return '', 'repeats'
    if hand:
        return hand, 'hand'
    return tr.text(ser['name'])[0], 'translit'


def load():
    rd = lambda *p: shards.read_shards(os.path.join(MONO, *p))  # noqa: E731
    S = {r['sid']: r for r in rd('unified', 'data', 'subjects')}
    SPR = rd('unified', 'data', 'speakers')
    with open(NAMES_PATH, encoding='utf-8') as f:
        names = json.load(f)
    with open(CL.NAMES_PATH, encoding='utf-8') as f:
        cn = json.load(f)
    names['sections'] = cn['sections']
    rules = IR.load_own_rules()
    with open(os.path.join(DATA, 'archive_map.json'), encoding='utf-8') as f:
        parsha_pns = {int(k) for k, v in json.load(f)['playlists'].items() if v.get('title_parsha')}
    tr = CL.Translit({**cn['words'], **names['words']}, S.values(), SPR)
    return {'rows': [r for r in rd('ytchassidus', 'data', 'archive_ids') if r['audio_status'] == 'ok'],
            'items': {r['n']: r for r in rd('ytchassidus', 'data', 'items')},
            'series': {r['series_key']: r for r in rd('ytchassidus', 'data', 'series')},
            'S': S, 'SP': {r['speaker_id']: r for r in SPR}, 'names': names, 'tr': tr,
            'parsha_pns': parsha_pns, 'variants': rules.speaker_variants(SPR), 'matches': rules.matches}


def read_existing(d=LAYOUT_DIR):
    return {r['n']: r for r in shards.read_shards(d)} if os.path.exists(os.path.join(d, 'manifest.json')) else {}


def person_of(row, item):
    """The teacher as rules.matches names him: ('n', new_speakers.json id) or ('u', unified id)."""
    if item.get('new_speaker'):
        return 'n', item['new_speaker']
    return ('u', row['unified_speaker_id']) if row['unified_speaker_id'] else None


def file_title(item, person, ctx, room):
    """The title in Latin letters. Too long: without its teacher's name, which the folder has (`_less_speaker`,
    ingest_rules.name_less_speaker); still too long: cut at a word (`_cut`)."""
    t, how = latin_title(item['title'], ctx['tr'])
    if len(t) > room and person:
        less = IR.name_less_speaker(item['title'], person, ctx['variants'], ctx['matches'])
        if less:
            t, how = latin_title(less, ctx['tr'])
            how += '_less_speaker'
    if len(t) <= room:
        return t, how
    t = seg(t, room)
    while DANGLING.search(t):                            # a cut that ends in 'Rabbi', 'the', 'Shel'
        t = seg(DANGLING.sub('', t), room)
    return t, how + '_cut'


def latin_title(title, tr):
    title = re.sub(r'[?!|:;]+', ' - ', title)
    t, how = tr.text(title)
    t = re.sub(r'( - )(?:- )+', r'\1', t)
    return seg(t, 400), how


def build(relayout=False, existing=None, today=None, write=True):
    ctx = load()
    S, SP, names, tr = ctx['S'], ctx['SP'], ctx['names'], ctx['tr']
    existing = {} if relayout else (read_existing() if existing is None else existing)
    today = today or datetime.date.today().isoformat()
    P = {}
    for r in ctx['rows']:
        it = ctx['items'][r['key']]
        spk, spm = speaker_level(r, it, SP, tr)
        work, wm, wsid = work_level(r, S, names, tr, ctx['parsha_pns'])
        sec, sm, ssid = section_level(r, wsid, wm, S, names, tr)
        ser = ctx['series'].get(r['series_key'])
        sname, serm = series_level(ser, [x for x in (wsid, ssid) if x], bool(sec), S, names, tr)
        P[r['key']] = {'spk': seg(spk) or CL.UNKNOWN_SPEAKER, 'spm': spm, 'work': seg(work), 'wm': wm, 'wsid': wsid,
                       'sec': seg(sec), 'sm': sm, 'ssid': ssid, 'ser': seg(sname), 'serm': serm, 'row': r, 'item': it}

    # folders already in the map, compared ignoring case: the first spelling stays, and an existing folder is used again
    F = CL.Folders()
    have, prefix_of, split_have, flat_have = set(), collections.defaultdict(set), set(), set()
    for r in existing.values():
        parent = ''
        for f in ('speaker_folder', 'work_folder', 'section_folder', 'series_folder'):
            if r[f]:
                parent = f'{parent}/{F.name(parent, r[f])}'
                have.add(parent.casefold())
        prefix_of[parent].add(r['file_prefix_method'])
        (split_have if r['year_folder'] else flat_have).add(parent)

    # a section level only where it helps: over SECTION_OVER files in the work folder and SECTION_MIN_AVG a section on
    # average (or over SECTION_ALWAYS files)
    group = collections.defaultdict(list)
    for p in P.values():
        group[(p['spk'], p['work'])].append(p)
    for (spk, work), ps in group.items():
        secs = collections.Counter(p['sec'].casefold() for p in ps if p['sec'])
        use = len(ps) > SECTION_OVER and secs and (sum(secs.values()) / len(secs) >= SECTION_MIN_AVG or len(ps) > SECTION_ALWAYS)
        for p in ps:
            if p['sec'] and not use and f"/{spk}/{work}/{p['sec']}".casefold() not in have:
                p['sec'], p['sm'] = '', 'small_folder'
    # a series folder only for SERIES_MIN files or more
    n_ser = collections.Counter((p['spk'], p['work'], p['sec'].casefold(), p['ser'].casefold()) for p in P.values())
    for p in P.values():
        parent = '/'.join(['', p['spk'], p['work']] + ([p['sec']] if p['sec'] else []))
        if p['ser'] and n_ser[(p['spk'], p['work'], p['sec'].casefold(), p['ser'].casefold())] < SERIES_MIN \
                and f"{parent}/{p['ser']}".casefold() not in have:
            p['ser'], p['serm'] = '', 'few'
    leaf_n, leaf_series = collections.Counter(), collections.defaultdict(set)
    for n in sorted(P):
        p, parent = P[n], ''
        for f in ('spk', 'work', 'sec', 'ser'):
            if p[f]:
                p[f] = F.name(parent, p[f])
                parent = f'{parent}/{p[f]}'
        p['leaf'] = parent
        leaf_n[parent] += 1
        leaf_series[parent].add(p['row']['series_key'])
    split = {l for l, k in leaf_n.items() if k > SPLIT_OVER and l not in flat_have} | split_have

    out, used = dict(existing), {r['r2_key'].casefold() for r in existing.values()}
    for n in sorted(set(P) - set(existing)):
        p, r, it = P[n], P[n]['row'], P[n]['item']
        vid = it['video_id']
        assert VIDEO_ID.fullmatch(vid), vid
        up = r['date_ceiling'] or it['upload_date'] or '0000-00-00'
        old = prefix_of[p['leaf']]
        if p['wsid'] == 'work:hayom_yom' and p['ssid']:
            pre, pm = p['ssid'].rsplit('-', 1)[1], 'cal_day'
        elif old == {'series_pos'} or (not old and leaf_series[p['leaf']] == {r['series_key']} and r['series_key']):
            pre, pm = f"{r['series_pos'] or 0:03d}", 'series_pos'
        else:
            pre, pm = up, 'upload_date'
        yf = up[:4] if p['leaf'] in split else ''
        folder = ROOT + '/'.join(x for x in (p['spk'], p['work'], p['sec'], p['ser'], yf) if x) + '/'
        tail = f' ({vid}).mp3'
        room = min(MAX_FILE, MAX_KEY - len(folder)) - len(pre) - 3 - len(tail)
        t, tm = file_title(it, person_of(r, it), ctx, room)
        fname = f'{pre} - {t}{tail}' if t else f'{pre}{tail}'
        key = folder + fname
        assert key.casefold() not in used, f'collision {key!r}'
        used.add(key.casefold())
        out[n] = dict(zip(COLS, [n, vid, key, LAYOUT_VERSION, p['spk'], p['spm'], p['work'], p['wm'], p['sec'], p['sm'],
                                 p['ser'], p['serm'], yf, fname, pm, tm, today]))
    rows = [out[n] for n in sorted(out)]
    check_rows(rows, set(P))
    summary = summarize(rows)
    if write:
        shards.write_shards(LAYOUT_DIR, rows, 'n', shard_rows=300, built_by=BY)
        shards.write_small_json(SUMMARY_PATH, summary)
    return rows, summary, len(out) - len(existing)


def check_rows(rows, uploaded):
    assert {r['n'] for r in rows} >= uploaded, 'an uploaded video has no layout row'
    seen, folders = set(), {}
    for r in rows:
        k = r['r2_key']
        assert list(r) == COLS, list(r)
        assert k.startswith(ROOT) and k.endswith(f"({r['video_id']}).mp3") and SAFE_KEY.fullmatch(k), k
        assert len(k) <= MAX_KEY, f'{len(k)} characters: {k}'
        assert k == ROOT + '/'.join(x for x in (r['speaker_folder'], r['work_folder'], r['section_folder'],
                                                r['series_folder'], r['year_folder'], r['file_name']) if x), k
        parent = ''
        for s in k.split('/'):
            assert s and s == s.strip() and not s.endswith('.') and '  ' not in s and len(s) <= MAX_FILE, (s, k)
            assert not WINDOWS_RESERVED.fullmatch(s), k
            parent += '/' + s
            assert folders.setdefault(parent.casefold(), parent) == parent, f'one folder in two spellings: {parent}'
        assert k.casefold() not in seen, k
        seen.add(k.casefold())


def summarize(rows):
    C = collections.Counter
    leaf = C(r['r2_key'].rsplit('/', 1)[0][len(ROOT):] for r in rows)
    sizes = sorted(leaf.values())
    cnt = lambda c: dict(sorted(C(r[c] for r in rows).items()))  # noqa: E731
    return {
        'built_by': BY, 'layout_version': LAYOUT_VERSION, 'root': ROOT, 'videos': len(rows),
        'rule': '<speaker>/<work or category>/[<section>/][<series>/][<upload year>/]<prefix> - <title> (<video id>).mp3; '
                'docs/r2-layout.md',
        **{c: cnt(c) for c in ('speaker_method', 'work_method', 'section_method', 'series_method', 'file_prefix_method',
                               'title_method')},
        'folders': {'speakers': len({r['speaker_folder'] for r in rows}),
                    'works': len({(r['speaker_folder'], r['work_folder']) for r in rows}), 'leaf': len(leaf)},
        'leaf_files': {'max': sizes[-1], 'median': sizes[len(sizes) // 2], 'one_file': sizes.count(1),
                       'over_100': sum(x > 100 for x in sizes)},
        'largest_leaf_folders': [[f, n] for f, n in leaf.most_common(15)],
        'largest_speakers': [[f, n] for f, n in C(r['speaker_folder'] for r in rows).most_common(15)],
        'without_speaker': sum(r['speaker_method'] in ('unknown', 'speakers_named') for r in rows),
        'without_subject': sum(r['work_method'] in ('none', 'series_only') for r in rows),
        'by_category': dict(C(r['work_folder'] for r in rows).most_common(40)),
        'max_key_chars': max(len(r['r2_key']) for r in rows),
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--relayout', action='store_true', help='assign every key again (only with a new LAYOUT_VERSION)')
    ap.add_argument('--dry-run', action='store_true', help='print, write nothing')
    a = ap.parse_args()
    _, summary, new = build(relayout=a.relayout, write=not a.dry_run)
    print(json.dumps(summary, ensure_ascii=False, indent=1))
    print(f'{new} keys assigned')


if __name__ == '__main__':
    main()
