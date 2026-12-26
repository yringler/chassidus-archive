"""The readable R2 layout of a copied source (sync.json `audio_mode` copy): one key per file and video in R2, in folders
with English names.

    python -I -X utf8 drive-sync/scripts/r2_layout.py --project NAME [--dry-run]
    python -I -X utf8 drive-sync/tests/test_r2_layout.py

Key: <prefix>audio/<speaker>/<work or category>/[<section>/][<series>/][<year>/]<prefix> - <title> (<Drive or video id>).<ext>

The levels, names, transliteration and limits are the @chassidus channel's (../../ytchassidus/scripts/r2_layout.py,
../../ytchassidus/docs/r2-layout.md), used as code, so one teacher and one sefer have one folder name in every source.
Every level is read from fields of NAME/data/archive_ids/ and NAME/data/series/ (source_fields.py); the file name's title
is `title` in Latin letters (the one derivation from text, as there). What differs:
  series   the project's own series (a Drive folder by one teacher, or a playlist), named by its `name` transliterated
  prefix   the place in the series where the folder is one series (`series_pos`), else the day the class was given
           (`class_day`, recorded_date), else the source's own day (`source_date`: the file's stored day on the Drive, the
           video's upload day)
  id       the Drive file's id or the video's id; the extension is the object's as it is in R2 (a copy keeps its format)
Map: NAME/data/r2_layout/ (key = the archive_ids key, kind drive|youtube, id, r2_key, each level with its method), counts in
NAME/data/r2_layout.json. A key never changes once assigned (only `--relayout` with a new LAYOUT_VERSION does that).

The move: source_catalog.py gives a Drive file its key from the map, so drive-sync's sync.py moves it in R2 (action
`move`, server side, checked by HEAD); a video moves with ytchassidus/scripts/r2_move.py --project NAME. Where each file
is now: NAME/data/r2/ (source_fields.py). Doc: ../docs/r2-layout.md.
"""
from __future__ import annotations

import argparse
import collections
import datetime
import importlib.util
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
MONO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import shards  # noqa: E402

_spec = importlib.util.spec_from_file_location('yt_r2_layout', os.path.join(MONO, 'ytchassidus', 'scripts', 'r2_layout.py'))
YL = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(YL)
CL, IR, seg = YL.CL, YL.IR, YL.seg

BY = 'drive-sync/scripts/r2_layout.py'
LAYOUT_VERSION = 1
COLS = ['key', 'kind', 'id', 'r2_key', 'layout_version', 'speaker_folder', 'speaker_method', 'work_folder', 'work_method',
        'section_folder', 'section_method', 'series_folder', 'series_method', 'year_folder', 'file_name', 'file_prefix_method',
        'title_method', 'assigned']
ID = re.compile(r'[A-Za-z0-9_-]{11,44}')
EXT = re.compile(r'[a-z0-9]{2,4}')


def paths(name):
    d = os.path.join(MONO, name, 'data')
    return d, os.path.join(d, 'r2_layout'), os.path.join(d, 'r2_layout.json')


def prefix_of_project(name):
    with open(os.path.join(MONO, name, 'sync.json'), encoding='utf-8') as f:
        cfg = json.load(f)
    if cfg.get('audio_mode') != 'copy' or cfg['r2_prefix'] != name + '/':
        sys.exit(f'{name}/sync.json: not a copied source with prefix {name}/')
    return cfg['r2_prefix'] + 'audio/'


def series_level(ser, shown, shown_section, S, tr):
    """The series' name transliterated; none when its own subjects are all in the folders above (ytchassidus's rule)."""
    if not ser:
        return '', 'none'
    name, how = YL.series_level(dict(ser, pn=None), shown, shown_section, S, {'playlists': {}}, tr)
    return name, how


def load(name):
    d, _, _ = paths(name)
    rd = lambda *p: shards.read_shards(os.path.join(MONO, *p))  # noqa: E731
    S = {r['sid']: r for r in rd('unified', 'data', 'subjects')}
    SPR = rd('unified', 'data', 'speakers')
    with open(YL.NAMES_PATH, encoding='utf-8') as f:
        names = json.load(f)
    with open(CL.NAMES_PATH, encoding='utf-8') as f:
        cn = json.load(f)
    names['sections'] = cn['sections']
    rules = IR.load_own_rules()
    tr = CL.Translit({**cn['words'], **names['words']}, S.values(), SPR)
    at = {r['key']: r for r in shards.read_shards(os.path.join(d, 'r2'))}
    return {'rows': [r for r in shards.read_shards(os.path.join(d, 'archive_ids')) if r['audio_status'] == 'ok'], 'at': at,
            'series': {r['series_key']: r for r in shards.read_shards(os.path.join(d, 'series'))},
            'S': S, 'SP': {r['speaker_id']: r for r in SPR}, 'names': names, 'tr': tr,
            'variants': rules.speaker_variants(SPR), 'matches': rules.matches}


def read_existing(layout_dir):
    return {r['key']: r for r in shards.read_shards(layout_dir)} if os.path.exists(os.path.join(layout_dir, 'manifest.json')) else {}


def build(name, relayout=False, existing=None, today=None, write=True):
    root = prefix_of_project(name)
    _, layout_dir, summary_path = paths(name)
    ctx = load(name)
    S, SP, names, tr = ctx['S'], ctx['SP'], ctx['names'], ctx['tr']
    if relayout and any(r['layout_version'] >= LAYOUT_VERSION for r in read_existing(layout_dir).values()):
        raise SystemExit(f'{name}: --relayout reassigns every key (and the next sync moves every file); raise LAYOUT_VERSION first')
    existing = {} if relayout else (read_existing(layout_dir) if existing is None else existing)
    today = today or datetime.date.today().isoformat()
    P = {}
    for r in ctx['rows']:
        row = dict(r, playlist_pn=None)
        spk, spm = YL.speaker_level(row, {}, SP, tr)
        work, wm, wsid = YL.work_level(row, S, names, tr, set())
        sec, sm, ssid = YL.section_level(row, wsid, wm, S, names, tr)
        sname, serm = series_level(ctx['series'].get(r['series_key']), [x for x in (wsid, ssid) if x], bool(sec), S, tr)
        P[r['key']] = {'spk': seg(spk) or CL.UNKNOWN_SPEAKER, 'spm': spm, 'work': seg(work), 'wm': wm, 'wsid': wsid,
                       'sec': seg(sec), 'sm': sm, 'ssid': ssid, 'ser': seg(sname), 'serm': serm, 'row': r}

    # as ytchassidus: an existing folder's spelling stays; a section only where it helps; a series folder for 3 files or more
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
    group = collections.defaultdict(list)
    for p in P.values():
        group[(p['spk'], p['work'])].append(p)
    for (spk, work), ps in group.items():
        secs = collections.Counter(p['sec'].casefold() for p in ps if p['sec'])
        use = len(ps) > YL.SECTION_OVER and secs and (sum(secs.values()) / len(secs) >= YL.SECTION_MIN_AVG or len(ps) > YL.SECTION_ALWAYS)
        for p in ps:
            if p['sec'] and not use and f"/{spk}/{work}/{p['sec']}".casefold() not in have:
                p['sec'], p['sm'] = '', 'small_folder'
    n_ser = collections.Counter((p['spk'], p['work'], p['sec'].casefold(), p['ser'].casefold()) for p in P.values())
    for p in P.values():
        parent = '/'.join(['', p['spk'], p['work']] + ([p['sec']] if p['sec'] else []))
        if p['ser'] and n_ser[(p['spk'], p['work'], p['sec'].casefold(), p['ser'].casefold())] < YL.SERIES_MIN \
                and f"{parent}/{p['ser']}".casefold() not in have:
            p['ser'], p['serm'] = '', 'few'
    leaf_n, leaf_series = collections.Counter(), collections.defaultdict(set)
    for k in sorted(P):
        p, parent = P[k], ''
        for f in ('spk', 'work', 'sec', 'ser'):
            if p[f]:
                p[f] = F.name(parent, p[f])
                parent = f'{parent}/{p[f]}'
        p['leaf'] = parent
        leaf_n[parent] += 1
        leaf_series[parent].add(p['row']['series_key'])
    split = {l for l, k in leaf_n.items() if k > YL.SPLIT_OVER and l not in flat_have} | split_have

    out, used = dict(existing), {r['r2_key'].casefold() for r in existing.values()}
    for k in sorted(set(P) - set(existing)):
        p, r = P[k], P[k]['row']
        fid = r['video_id'] or r['drive_id']
        assert ID.fullmatch(fid), fid
        ext = ctx['at'][k]['r2_key'].rsplit('.', 1)[-1].lower()
        assert EXT.fullmatch(ext), ctx['at'][k]['r2_key']
        day = r['recorded_date'] or r['date_ceiling'] or '0000-00-00'
        old = prefix_of[p['leaf']]
        one_series = bool(r['series_key'] and r['series_pos']) and leaf_series[p['leaf']] == {r['series_key']}
        if one_series and old in ({'series_pos'}, set()):     # a file of another series, or of none, in a numbered folder: its date
            pre, pm = f"{r['series_pos'] or 0:03d}", 'series_pos'
        else:
            pre, pm = day, 'class_day' if r['recorded_date'] else 'source_date'
        yf = day[:4] if p['leaf'] in split else ''
        folder = root + '/'.join(x for x in (p['spk'], p['work'], p['sec'], p['ser'], yf) if x) + '/'
        tail = f' ({fid}).{ext}'
        room = min(YL.MAX_FILE, YL.MAX_KEY - len(folder)) - len(pre) - 3 - len(tail)
        person = ('u', r['unified_speaker_id']) if r['unified_speaker_id'] else None
        t, tm = YL.file_title({'title': r['title']}, person, ctx, room)
        fname = f'{pre} - {t}{tail}' if t else f'{pre}{tail}'
        key = folder + fname
        assert key.casefold() not in used, f'collision {key!r}'
        used.add(key.casefold())
        out[k] = dict(zip(COLS, [k, 'youtube' if r['video_id'] else 'drive', fid, key, LAYOUT_VERSION, p['spk'], p['spm'],
                                 p['work'], p['wm'], p['sec'], p['sm'], p['ser'], p['serm'], yf, fname, pm, tm, today]))
    rows = [out[k] for k in sorted(out)]
    check_rows(rows, set(P), root)
    summary = summarize(rows, root)
    if write:
        shards.write_shards(layout_dir, rows, 'key', shard_rows=300, built_by=BY)
        shards.write_small_json(summary_path, summary)
    return rows, summary, len(out) - len(existing)


def check_rows(rows, in_r2, root):
    """Every file in R2 has a row; keys unique ignoring case, ending in the exact id; ASCII-safe; no Windows-reserved
    name, trailing dot or double space; no folder in two spellings; at most MAX_KEY characters."""
    assert {r['key'] for r in rows} >= in_r2, 'a file in R2 has no layout row'
    seen, folders = set(), {}
    for r in rows:
        k = r['r2_key']
        assert list(r) == COLS, list(r)
        assert k.startswith(root) and re.search(rf" \({re.escape(r['id'])}\)\.[a-z0-9]+$", k) and YL.SAFE_KEY.fullmatch(k), k
        assert len(k) <= YL.MAX_KEY, f'{len(k)} characters: {k}'
        assert k == root + '/'.join(x for x in (r['speaker_folder'], r['work_folder'], r['section_folder'],
                                                r['series_folder'], r['year_folder'], r['file_name']) if x), k
        parent = ''
        for s in k.split('/'):
            assert s and s == s.strip() and not s.endswith('.') and '  ' not in s and len(s) <= YL.MAX_FILE, (s, k)
            assert not YL.WINDOWS_RESERVED.fullmatch(s), k
            parent += '/' + s
            assert folders.setdefault(parent.casefold(), parent) == parent, f'one folder in two spellings: {parent}'
        assert k.casefold() not in seen, k
        seen.add(k.casefold())


def summarize(rows, root):
    C = collections.Counter
    leaf = C(r['r2_key'].rsplit('/', 1)[0][len(root):] for r in rows)
    sizes = sorted(leaf.values()) or [0]
    cnt = lambda c: dict(sorted(C(r[c] for r in rows).items()))  # noqa: E731
    return {
        'built_by': BY, 'layout_version': LAYOUT_VERSION, 'root': root, 'files': len(rows), 'by_kind': cnt('kind'),
        'rule': '<speaker>/<work or category>/[<section>/][<series>/][<year>/]<prefix> - <title> (<id>).<ext>; '
                'drive-sync/docs/r2-layout.md',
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
        'max_key_chars': max((len(r['r2_key']) for r in rows), default=0),
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--project', required=True, action='append', help='a copied source (repeatable)')
    ap.add_argument('--relayout', action='store_true', help='assign every key again (only with a new LAYOUT_VERSION)')
    ap.add_argument('--dry-run', action='store_true', help='print, write nothing')
    a = ap.parse_args()
    for name in a.project:
        _, summary, new = build(name, relayout=a.relayout, write=not a.dry_run)
        print(json.dumps(summary, ensure_ascii=False, indent=1))
        print(f'{name}: {new} keys assigned')


if __name__ == '__main__':
    main()
