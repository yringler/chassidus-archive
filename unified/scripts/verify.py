#!/usr/bin/env python3
"""Check unified/ (SPEC section 8). Read-only. Exit 1 on any failure.

    python3 -I scripts/verify.py            # every invariant on the data as committed
    python3 -I scripts/verify.py --twice    # also: build twice and require identical bytes under data/

Each check is a function in CHECKS returning a list of problems ([] = pass) or None (skipped: what it
checks does not exist yet). Add a check by writing a function and listing it in CHECKS.
"""
import argparse
import glob
import hashlib
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build  # noqa: E402
import inputs as inputs_mod  # noqa: E402
from shards import MAX_SHARD_BYTES, check_small_json, read_shards, verify as verify_dataset  # noqa: E402

UNIFIED = build.UNIFIED
DATA = build.DATA


def dataset_dirs():
    """data/ folders holding a manifest.json (relative to data/), sorted."""
    return sorted(os.path.relpath(os.path.dirname(p), DATA)
                  for p in glob.glob(os.path.join(DATA, '**', 'manifest.json'), recursive=True))


def load(name):
    d = os.path.join(DATA, name)
    return read_shards(d) if os.path.exists(os.path.join(d, 'manifest.json')) else None


# ---------------------------------------------------------------- checks

def check_shards():
    errs = []
    for d in dataset_dirs():
        errs += [f'{d}: {e}' for e in verify_dataset(os.path.join(DATA, d))]
    return errs


def check_small_files():
    errs = []
    for p in sorted(glob.glob(os.path.join(DATA, '**', '*.json'), recursive=True)):
        if os.path.basename(p) == 'manifest.json':
            continue
        try:
            check_small_json(os.path.relpath(p, UNIFIED), open(p, encoding='utf-8', newline='').read())
        except ValueError as e:
            errs.append(str(e))
    return errs


def check_file_sizes():
    errs = []
    for root, dirs, files in os.walk(UNIFIED):
        dirs[:] = [d for d in dirs if d not in ('work', '__pycache__')]
        for f in files:
            p = os.path.join(root, f)
            if os.path.getsize(p) > MAX_SHARD_BYTES:
                errs.append(f'{os.path.relpath(p, UNIFIED)}: {os.path.getsize(p)} bytes > {MAX_SHARD_BYTES}')
    return errs


def check_inputs():
    try:
        build.check_inputs(accept=False)
    except build.BuildError as e:
        return [str(e)]
    return []


def check_overrides():
    try:
        build.Overrides(os.path.join(DATA, 'overrides'))
    except build.BuildError as e:
        return [str(e)]
    return []


def check_recordings():
    """8,971 otzer rows; HM rows equal items with audio_url; no rid collision (rid is the shard key)."""
    rec = load('recordings')
    if rec is None:
        return None
    inp = inputs_mod.Inputs()
    n_oz = sum(1 for r in inp.oz_media if (r['mime'] or '').startswith('audio/'))
    n_hm = sum(1 for r in inp.hm_items if r['audio_url'])
    errs = []
    got_oz = sum(1 for r in rec if r['src'] == 'otzer')
    got_hm = sum(1 for r in rec if r['src'] == 'hm')
    if got_oz != n_oz:
        errs.append(f'recordings: {got_oz} otzer rows, expected {n_oz}')
    if got_hm != n_hm:
        errs.append(f'recordings: {got_hm} HM rows, expected {n_hm}')
    return errs


def check_clusters():
    """No recording in two clusters; cluster_id is the smallest member."""
    cl = load('clusters')
    if cl is None:
        return None
    errs, seen = [], {}
    for c in cl:
        m = c['member_rids']
        if c['cluster_id'] != min(m):
            errs.append(f'cluster {c["cluster_id"]}: not its smallest member {min(m)}')
        for r in m:
            if r in seen:
                errs.append(f'rid {r} in clusters {seen[r]} and {c["cluster_id"]}')
            seen[r] = c['cluster_id']
    return errs


# Still to write, as their datasets land (SPEC 8): source ids resolve; one speaker per otzer term and merge
# methods; 38 group terms reconcile and 0 of 509 untyped; one accepted match per otzer file and no X/C match
# in a cluster; every override key resolves and every open review row names its override file; the anchors;
# counts within 2% of the SPEC expectations.
CHECKS = [
    ('shards.py verify on every dataset', check_shards),
    ('small JSON files at most 40 KB', check_small_files),
    ('no committed file over 256 KB', check_file_sizes),
    ('inputs match raw/SHA256SUMS', check_inputs),
    ('override files are well formed', check_overrides),
    ('recordings: row counts', check_recordings),
    ('clusters: disjoint, id = smallest member', check_clusters),
]


def tree_hash():
    h = {}
    for p in sorted(glob.glob(os.path.join(DATA, '**', '*'), recursive=True)):
        if os.path.isfile(p):
            h[os.path.relpath(p, DATA)] = hashlib.sha256(open(p, 'rb').read()).hexdigest()
    return h


def check_twice():
    cmd = [sys.executable, '-I', os.path.join(HERE, 'build.py')]
    hashes = []
    for _ in range(2):
        r = subprocess.run(cmd, capture_output=True, text=True)
        if r.returncode:
            return [f'build failed: {r.stderr.strip()[-500:]}']
        hashes.append(tree_hash())
    a, b = hashes
    return [f'{p}: differs between two builds' for p in sorted(set(a) | set(b)) if a.get(p) != b.get(p)]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--twice', action='store_true', help='build twice and compare bytes under data/')
    a = ap.parse_args(argv)
    checks = list(CHECKS) + ([('two builds give identical bytes', check_twice)] if a.twice else [])
    bad = 0
    for name, fn in checks:
        errs = fn()
        if errs is None:
            print(f'SKIP {name} (not built yet)')
        elif errs:
            bad += 1
            print(f'FAIL {name}')
            for e in errs[:50]:
                print('  ' + e)
            if len(errs) > 50:
                print(f'  ... {len(errs) - 50} more')
        else:
            print(f'OK   {name}')
    print(f'{bad} check(s) failed' if bad else 'all checks passed')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
