#!/usr/bin/env python3
"""Draw a reproducible sample of a unified/ dataset for hand-checking (SPEC section 8 sample table).

    python3 -I scripts/sample.py <dataset> <tier> <n> <seed> [--where col=value ...] [--cols a,b,c]

<dataset>  a folder under data/, e.g. matches, clusters, subject_sources, mappings/label_map
<tier>     the value of the `tier` column to keep, or `any` (for datasets without one)
<n>        sample size, or `all`
<seed>     integer seed for random.Random; rows are sorted by key before sampling, so the draw is stable
--where    extra equality filters on columns (value compared as text; `null` matches None), repeatable
--contains keep rows whose list column holds a value (compared as text); a value ending in * matches by prefix,
           a|b|c holds any of them, e.g. --contains flags=from_title:year|from_title:cal ; repeatable (all must hold)
--cols     print only these columns (the key is always first)

Prints one JSON row per line, then a count line on stderr. Examples:
    python3 -I scripts/sample.py matches A 20 1
    python3 -I scripts/sample.py matches A 30 2 --where method=seq
    python3 -I scripts/sample.py matches X 20 4 --where method=rejected_by_seq
    python3 -I scripts/sample.py speakers A all 0 --where method=strong
    python3 -I scripts/sample.py mappings/label_map any 50 11 --where status=accepted
    python3 -I scripts/sample.py recordings any 50 6 --contains 'flags=from_title:year|from_title:cal|from_title:section'
"""
import argparse
import json
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from shards import read_manifest, read_shards  # noqa: E402

DATA = os.path.join(os.path.dirname(HERE), 'data')


def text(v):
    return 'null' if v is None else v if isinstance(v, str) else json.dumps(v, ensure_ascii=False)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('dataset')
    ap.add_argument('tier')
    ap.add_argument('n')
    ap.add_argument('seed', type=int)
    ap.add_argument('--where', action='append', default=[], metavar='COL=VALUE')
    ap.add_argument('--contains', action='append', default=[], metavar='COL=VALUE')
    ap.add_argument('--cols')
    a = ap.parse_args(argv)
    d = os.path.join(DATA, a.dataset)
    if not os.path.exists(os.path.join(d, 'manifest.json')):
        print(f'no dataset data/{a.dataset}/', file=sys.stderr)
        return 2
    key = read_manifest(d)['key']
    rows = read_shards(d)
    if a.tier != 'any':
        rows = [r for r in rows if r.get('tier') == a.tier]
    for w in a.where:
        col, _, val = w.partition('=')
        rows = [r for r in rows if col in r and text(r[col]) == val]
    for c in a.contains:
        col, _, val = c.partition('=')

        def has(v, alts=val.split('|')):
            if not isinstance(v, (list, tuple, dict)):
                return False
            vals = [text(x) for x in v]
            return any(any(x.startswith(a[:-1]) for x in vals) if a.endswith('*') else a in vals for a in alts)
        rows = [r for r in rows if has(r.get(col))]
    rows.sort(key=lambda r: r[key])
    n = len(rows) if a.n == 'all' else min(int(a.n), len(rows))
    pick = sorted(random.Random(a.seed).sample(rows, n), key=lambda r: r[key])
    cols = [key] + [c for c in a.cols.split(',') if c != key] if a.cols else None
    for r in pick:
        print(json.dumps({c: r.get(c) for c in cols} if cols else r, ensure_ascii=False))
    print(f'{n} of {len(rows)} matching rows (dataset {a.dataset}, tier {a.tier}, seed {a.seed})', file=sys.stderr)
    return 0


if __name__ == '__main__':
    sys.exit(main())
