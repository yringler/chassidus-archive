#!/usr/bin/env python3
"""Do the archive's other recordings hold these chazaras? (INGESTING.md section 2; docs/overlap.md)

    python -E -X utf8 yoelchazara/scripts/other_overlap.py list       # lengths with the shifted control; the candidates
    python -E -X utf8 yoelchazara/scripts/other_overlap.py audio      # download each candidate, compare, delete it (needs raw/env/)
    python -E -X utf8 yoelchazara/scripts/other_overlap.py build      # -> data/other_overlap.json, data/other_matches.json

Everything the archive holds of R' Yoel Kahn, and everything with no speaker, outside the 278 Heichal Menachem files the
index lists itself (match_audio.py compares those). Lengths say nothing here (as many equal lengths at a shift as without
one), so the candidates to hear are chosen by what the row or its file name says:
  - 'chazara' in the title, or in Heichal Menachem's file name (its catalog's titles rarely say so);
  - his farbrengens of 5740-5755, and his rows of those years with no work, from any source.
Each candidate is compared whole with every file of this source, as match_audio.py does.
"""
from __future__ import annotations

import argparse, bisect, collections, json, os, re, sys, tempfile, urllib.parse
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
ROOT = os.path.dirname(PROJ)
sys.path[:0] = [HERE, os.path.join(ROOT, 'otzer', 'scripts')]
import fetch, match_audio as M, shards  # noqa: E402

BY = 'yoelchazara/scripts/other_overlap.py'
WORD = re.compile(r'chaz[ao]r[ahos]|חזר[הת]', re.I)
YEARS = re.compile(r'year:57(4\d|5[0-5])$')
SHIFTS = (-90, -60, -40, -20, 20, 40, 60, 90)
OUT = 'match/other.jsonl'
PART = 0.25                 # the least of another recording that ours must be to be called its copy
VERDICT = {'same': 'same', 'overlap': 'overlap', 'a_holds_b': 'other_holds_ours', 'b_holds_a': 'ours_holds_other'}


def rd(*p):
    return shards.read_shards(os.path.join(ROOT, *p))


def held():
    """Every recording outside this source that could be one of his: [{src, id, title, file, duration_s, url, ...}]."""
    ours = {int(i['id']) for i in rd('yoelchazara', 'data', 'items') if i['origin'] == 'heichal'}
    H = {i['id']: i for i in rd('chassidus', 'data', 'catalog', 'items')}
    out = []

    def add(src, i, x, title, url, speaker, piece, name=''):
        out.append({'src': src, 'id': i, 'title': title or '', 'file': name, 'duration_s': x['duration_s'] or 0, 'url': url or '', 'speaker': speaker,
                    'genre': x['genre'], 'year': x['year'], 'work': bool(x['work'] or piece)})
    for x in rd('unified', 'data', 'recordings'):
        h = H.get(x['hm_item_id']) or {}
        if x['hm_item_id'] in ours or (x['speaker_id'] not in (8, None) and not WORD.search(h.get('file_name') or '')):
            continue
        add('hm' if x['src'] == 'hm' else 'otzer', x['rid'], x, x['title'], h.get('audio_url'), x['speaker_id'], x['piece_sid'], h.get('file_name') or '')
    for src, d in (('chasidut', 'chasidut'), ('yt', 'ytchassidus')):
        T = {i.get('key', i.get('n')): i for i in rd(d, 'data', 'items')}
        for x in rd(d, 'data', 'archive_ids'):
            if x['unified_speaker_id'] in (8, None):
                t = T[x['key']]
                add(src, x['key'], x, t.get('title_he') or t.get('title'), x.get('audio_url') or t.get('mp3_url'), x['unified_speaker_id'], x['piece'])
    return out


def why(o):
    if WORD.search(o['title']):
        return 'title'
    if WORD.search(o['file']):
        return 'file_name'
    if o['speaker'] == 8 and any(YEARS.match(y) for y in o['year']):
        return 'farbrengen_year' if 'genre:farbrengen' in o['genre'] else '' if o['work'] else 'year_no_work'
    return ''


def do_list(a=None):
    O = held()
    C = [{**o, 'why': why(o)} for o in O if why(o)]
    own = [i['duration_s'] for i in rd('yoelchazara', 'data', 'items') if i['origin'] in ('podcast', 'gdrive', 'r2_archive') and (i['duration_s'] or 0) >= 120]
    D = sorted(o['duration_s'] for o in O if o['speaker'] == 8)

    def hits(shift, tol):
        return sum(bisect.bisect_right(D, d + shift + tol) > bisect.bisect_left(D, d + shift - tol) for d in own)
    L = {f'within_{t}s': {'files_with_an_equal_length': hits(0, t), 'control_shifted': {str(s): hits(s, t) for s in SHIFTS}} for t in (1, 2, 5)}
    print(json.dumps(L), collections.Counter((c['src'], c['why']) for c in C), round(sum(c['duration_s'] for c in C) / 3600, 1), 'h; no url:', sum(not c['url'] for c in C))
    return O, C, own, L


def address(c):
    """Where the candidate's audio is now. The @chassidus copies move from flat staging keys to readable ones: data/r2_layout has the new key."""
    d = os.path.join(ROOT, 'ytchassidus', 'data', 'r2_layout')
    if c['src'] == 'yt' and os.path.exists(os.path.join(d, 'manifest.json')):
        key = next((r.get('r2_key') for r in shards.read_shards(d) if r['key'] == c['id']), None)
        if key:
            return 'https://chassidus.torahlearningtools.com/' + urllib.parse.quote(key, safe='/')
    return c['url']


def do_audio(a):
    """Compare each candidate with every file of this source; keep the reading, not the audio."""
    ref = M.load_ref()
    M.R.update(ref)
    env = {f: e for f, e in ref['F']}
    for c in sorted(do_list()[1], key=lambda c: c['src'] != 'yt'):
        if a.src and c['src'] not in a.src.split(','):
            continue
        done = fetch.lines(OUT)                              # read again each time: two runs may share the work
        k = f"{c['src']}:{c['id']}"
        if (done.get(k) or {}).get('ok'):
            continue
        e = {'src': c['src'], 'key': str(c['id']), 'at': fetch.now(), 'ok': False}
        try:
            with tempfile.TemporaryDirectory() as t:
                path = os.path.join(t, 'audio', 'x')
                os.makedirs(os.path.dirname(path))
                with fetch.opened(address(c)) as r, open(path, 'wb') as f:
                    for b in iter(lambda: r.read(1 << 20), b''):
                        f.write(b)
                p = M.one_env(('other:x', path))
                x = np.load(M.env_path(path))
            M.R['F'] = ref['F'] + [('other:x', x)]           # searched, never searched in
            r = M.search_file(len(ref['F']))
            M.R['F'] = ref['F']
            by = collections.defaultdict(list)
            for t0, o, s, place, sp in r['hits']:
                by[o].append((t0, s, place, sp))
            res = []
            for o, h in by.items():
                seeds = M.anchored(h)
                if not seeds:
                    continue
                ra = M.follow(x, env[o], [(s[0], s[2], s[3]) for s in seeds])
                rb = M.follow(env[o], x, [(s[2], s[0], 1 / s[3]) for s in seeds])
                side = lambda q: {'speech': sum(z[1] != 'quiet' for z in q), 'hit': sum(z[1] == 'hit' for z in q), 'run': M.longest_run(q), 'extra': M.stretches(q)}  # noqa: E731
                A, B = side(ra), side(rb)
                res.append({'file': o, 'verdict': M.verdict_of(A, B), 'r': round(float(np.median([z[2] for z in ra if z[1] == 'hit'] or [0])), 3), 'other': A, 'ours': B})
            e.update(ok=True, decoded_s=p['decoded_s'], windows=r['windows'], best_r=max((v[0] for v in r['tops'] if v), default=0), pairs=res)
        except Exception as ex:                              # noqa: BLE001: recorded, tried again by the next run
            e['error'] = f'{type(ex).__name__}: {ex}'[:300]
        fetch.append(OUT, e)
        print(k, c['why'], c['title'][:50], e.get('error') or [(q['file'], q['verdict'], q['r']) for q in e['pairs'] if q['verdict'] != 'different'], flush=True)


def do_build(a):
    O, C, own, L = do_list()
    done = fetch.lines(OUT)
    items = {f"{i['origin']}:{i['id']}": i for i in rd('yoelchazara', 'data', 'items')}
    checked, met = [], []
    for c in C:
        e = done.get(f"{c['src']}:{c['id']}") or {}
        ps = [p for p in e.get('pairs', []) if p['verdict'] != 'different']
        checked.append({'src': c['src'], 'id': c['id'], 'title': c['title'][:120], 'why': c['why'], 'duration_s': c['duration_s'],
                        'status': 'heard' if e.get('ok') else 'failed' if e else 'not_heard', **({'error': e['error'][:120]} if e.get('error') else {}),
                        'matches': [{'n': items[p['file']]['n'], 'verdict': VERDICT[p['verdict']],
                                     'r': p['r'], 'other': [p['other']['hit'], p['other']['speech']], 'ours': [p['ours']['hit'], p['ours']['speech']]} for p in ps]})
        # what archive_ids.py clusters with: our own files only (two recordings of Heichal Menachem's are unified's to pair)
        met += [{'n': items[p['file']]['n'], 'src': c['src'], 'id': c['id'], 'duration_s': c['duration_s'], 'verdict': VERDICT[p['verdict']],
                 'other_hits': p['other']['hit'], 'our_hits': p['ours']['hit'], 'r': p['r'],
                 # a chazara that is a small part of a long evening keeps its own row: under the evening's title nobody would find it
                 'joins': p['verdict'] != 'overlap' and not (p['verdict'] == 'a_holds_b' and p['other']['hit'] < PART * p['other']['speech'])} for p in ps if items[p['file']]['origin'] in ('podcast', 'gdrive', 'r2_archive')]
    shards.write_small_json(os.path.join(PROJ, 'data', 'other_overlap.json'), {
        'built_by': BY, 'compared': {'recordings': len(O), 'of_him': sum(o['speaker'] == 8 for o in O), 'our_files': len(own)}, 'lengths': L,
        'candidates': len(C), 'by_reason': dict(collections.Counter(c['why'] for c in C)), 'by_status': dict(collections.Counter(c['status'] for c in checked)),
        'with_a_match': [c for c in checked if c['matches']], 'not_heard': [c for c in checked if c['status'] != 'heard'],
        'heard_no_match': [[c['src'], c['id']] for c in checked if c['status'] == 'heard' and not c['matches']]})
    shards.write_small_json(os.path.join(PROJ, 'data', 'other_matches.json'), {'built_by': BY, 'matches': sorted(met, key=lambda m: (m['src'], m['id'], m['n']))})
    print(collections.Counter(c['status'] for c in checked), len({m['n'] for m in met}), 'of our files met')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('step', choices=['list', 'audio', 'build'])
    ap.add_argument('--src', default='', help='only these sources, comma-separated: hm, otzer, yt, chasidut')
    a = ap.parse_args()
    globals()['do_' + a.step](a)
