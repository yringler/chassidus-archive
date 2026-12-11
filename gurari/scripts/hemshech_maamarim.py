#!/usr/bin/env python3
"""Hemshech maamarim for gurari's files (pipeline d1-6).

Stdlib only, deterministic. Reads:
  gurari/data/catalog/files/        (via drive-sync/scripts/tables.py)
  gurari/data/catalog/folders.csv   the Drive folder tree (path, name, depth)
  unified/data/vocab/hemshechim.json
Writes:
  gurari/data/hemshech_maamarim.json

For every catalog file whose `u_work` holds a hemshech's work sid:
  - which maamar it studies, by the rule of `unified/scripts/hemshech.py` (`Placer.place`, imported, so one
    rule places unified and gurari recordings): `title`, `u_year`, the first `u_piece`; a teacher file has
    no HM categories. `method` and `matched` as in unified `hemshech_maamarim/`.
For every folder holding such a file:
  - its course folder: the folder's ancestor at depth 3 of the Drive tree (itself when it is shallower),
    i.e. collection / book / run of classes. A run such as `תרס"ו - על הסדר` keeps one folder per maamar
    under it, so the classes of one run are one course. Read from folders.csv's `path`, `name` and `depth`:
    a lookup in the folder tree, not a parse of the names.

    python3 -I gurari/scripts/hemshech_maamarim.py            build and write
    python3 -I gurari/scripts/hemshech_maamarim.py --check    build, fail if the written file differs
"""
import csv
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
MONO = os.path.dirname(PROJ)
sys.path.insert(0, os.path.join(MONO, 'drive-sync', 'scripts'))
sys.path.insert(0, os.path.join(MONO, 'unified', 'scripts'))
import tables  # noqa: E402
import hemshech  # noqa: E402

OUT = os.path.join(PROJ, 'data', 'hemshech_maamarim.json')
COURSE_DEPTH = 3


def split(v):
    return [x for x in (v or '').split(';') if x]


def build():
    placer = hemshech.Placer(hemshech.load_vocab(os.path.join(MONO, 'unified', 'data', hemshech.VOCAB)))
    files = tables.load(PROJ, 'files')
    with open(os.path.join(PROJ, 'data', 'catalog', 'folders.csv'), encoding='utf-8-sig', newline='') as f:
        folders = {r['path']: r for r in csv.DictReader(f)}
    out_files, used = [], set()
    for r in files:
        hs = placer.of_work(split(r['u_work']))
        if not hs:
            continue
        if len(hs) > 1:
            raise SystemExit(f'{r["drive_id"]}: in more than one hemshech')
        h = hs[0]
        piece = split(r['u_piece'])
        key, method, matched = placer.place(h, r['title'], split(r['u_year']), piece[0] if piece else None, [])
        out_files.append({'drive_id': r['drive_id'], 'hemshech': h['key'], 'work': h['work'], 'maamar': key,
                          'method': method, 'matched': matched})
        used.add(r['folder_path'])
    out_folders = []
    for p in sorted(used):
        fo = folders.get(p)
        if fo is None:
            raise SystemExit(f'folder {p!r} is not in folders.csv')
        anc = fo
        while int(anc['depth']) > COURSE_DEPTH:
            parent = anc['path'].rsplit('/', 1)[0]
            anc = folders.get(parent)
            if anc is None:
                raise SystemExit(f'folder {parent!r} is not in folders.csv')
        out_folders.append({'folder_path': p, 'course_path': anc['path'], 'course_name': anc['name']})
    out_files.sort(key=lambda x: x['drive_id'])
    return {
        'about': 'Built by gurari/scripts/hemshech_maamarim.py (pipeline d1-6); do not edit. files: the maamar of a '
                 'hemshech each file studies (rule: unified/scripts/hemshech.py; method opening | opening_other_year '
                 '| piece | hm_category | title | none). folders: each folder\'s course folder, its ancestor at depth '
                 f'{COURSE_DEPTH} in folders.csv.',
        'files': out_files,
        'folders': out_folders,
    }


def dump(obj):
    lines = ['{', f' "about": {json.dumps(obj["about"], ensure_ascii=False)},']
    for k in ('files', 'folders'):
        rows = obj[k]
        lines.append(f' "{k}": [')
        for i, r in enumerate(rows):
            lines.append('  ' + json.dumps(r, ensure_ascii=False, separators=(',', ':')) + (',' if i < len(rows) - 1 else ''))
        lines.append(' ]' + (',' if k == 'files' else ''))
    lines.append('}')
    s = '\n'.join(lines) + '\n'
    assert json.loads(s) == obj
    assert len(s.encode('utf-8')) <= 40 * 1024, 'over 40 KB'
    assert max(len(x) for x in lines) <= 2000, 'a line over 2,000 characters'
    return s


def main():
    s = dump(build())
    if '--check' in sys.argv:
        with open(OUT, encoding='utf-8') as f:
            if f.read() != s:
                raise SystemExit(f'{os.path.relpath(OUT, MONO)} is stale: re-run without --check')
        print('hemshech_maamarim.json: up to date')
        return
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write(s)
    d = json.loads(s)
    from collections import Counter
    print(f'wrote {os.path.relpath(OUT, MONO)}: {len(d["files"])} files, {len(d["folders"])} folders; '
          + str(dict(Counter(x['method'] for x in d['files']))))


if __name__ == '__main__':
    main()
