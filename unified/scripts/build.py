#!/usr/bin/env python3
"""Build unified/data/ from ../otzer/data and ../chassidus/data. Deterministic, offline, never calls a model.

    python3 -I scripts/build.py                       # all stages, then write every emitted output
    python3 -I scripts/build.py --only matches        # run the stages up to matches in memory, write only
                                                      #   what matches emitted
    python3 -I scripts/build.py --accept-inputs       # the inputs changed on purpose: rewrite raw/SHA256SUMS
    python3 -I scripts/build.py --no-write            # run everything, write nothing (a dry run)
    python3 -I scripts/build.py --list                # print the stage list

This file is fixed: later work goes into the stage modules, never here. The stage list is STAGES below;
stage `x` is the module scripts/x.py. The contract every stage follows is in scripts/README.md.
"""
import argparse
import glob
import importlib
import json
import os
import re
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from shards import (check_small_json, dump_small_json, read_shards, write_shards,  # noqa: E402
                    write_small_json)
import inputs as inputs_mod  # noqa: E402

UNIFIED = os.path.dirname(HERE)
DATA = os.path.join(UNIFIED, 'data')
SUMS = os.path.join(UNIFIED, 'raw', 'SHA256SUMS')

# The fixed stage list, in run order. Stage `x` lives in scripts/x.py and exposes run(ctx).
STAGES = ('speakers', 'subjects', 'clusters', 'matches', 'class_matches', 'series', 'pieces', 'ext_sources',
          'recordings', 'flags', 'review', 'transcripts', 'summary')

# Override files, in the SPEC section 5 order. data/overrides/<name>.json, split as <name>-NN.json.
OVERRIDE_NAMES = ('speakers', 'attributions', 'subjects', 'matches', 'clusters', 'language', 'pieces',
                  'recordings')
DECISION_FIELDS = ('key', 'decision', 'by', 'note')

# data/ paths the build never writes: hand-edited inputs and label_queue.py's output.
PROTECTED = ('overrides', 'vocab', 'mappings')
NAME_RE = re.compile(r'[a-z][a-z0-9_]*(/[a-z][a-z0-9_]*)?')
SMALL_RE = re.compile(r'[a-z][a-z0-9_]*(/[a-z][a-z0-9_]*)*\.json')


class BuildError(Exception):
    pass


# ------------------------------------------------------------------ overrides

class Overrides:
    """The hand-edited decisions in data/overrides/. Loaded and checked for shape before any stage runs.

    A stage that applies an override name lists it in its module's OVERRIDES tuple. For every decision of
    those names the stage must call exactly one of:
        applied(name, key, changed)   the decision was applied; changed=False means the rules already gave the
                                      same answer (a stale override: it becomes a stale_override review row)
        missing(name, key, why)       the decision names an id that does not exist: the build fails
    """

    def __init__(self, folder):
        self.folder = folder
        self.files = {n: [] for n in OVERRIDE_NAMES}      # name -> [repo-relative paths]
        self._dec = {n: [] for n in OVERRIDE_NAMES}       # name -> [decision dict]
        self._where = {}                                  # (name, key) -> 'overrides/x.json#i'
        self.status = {}                                  # (name, key) -> 'applied'|'stale'|'missing'
        self.errors = []
        self.claimed = {}                                 # name -> stage
        self._load()

    def _load(self):
        if not os.path.isdir(self.folder):
            raise BuildError(f'missing {os.path.relpath(self.folder, UNIFIED)}/')
        pats = {n: re.compile(re.escape(n) + r'(-\d{2})?\.json') for n in OVERRIDE_NAMES}
        for p in sorted(glob.glob(os.path.join(self.folder, '*'))):
            base = os.path.basename(p)
            name = next((n for n, rx in pats.items() if rx.fullmatch(base)), None)
            if name is None:
                raise BuildError(f'overrides/{base}: not <name>.json or <name>-NN.json for a name in '
                                 f'{", ".join(OVERRIDE_NAMES)}')
            self.files[name].append(p)
        for name in OVERRIDE_NAMES:
            if not self.files[name]:
                raise BuildError(f'overrides/{name}.json is missing (an empty one is {{"decisions":[]}})')
            for p in self.files[name]:
                self._load_file(name, p)

    def _load_file(self, name, p):
        rel = 'overrides/' + os.path.basename(p)
        text = open(p, encoding='utf-8').read()
        try:
            check_small_json(rel, text)
            obj = json.loads(text)
        except ValueError as e:
            raise BuildError(f'{rel}: {e}')
        if not isinstance(obj, dict) or list(obj) != ['decisions'] or not isinstance(obj['decisions'], list):
            raise BuildError(f'{rel}: must be {{"decisions":[...]}}')
        for i, d in enumerate(obj['decisions'], 1):
            at = f'{rel}#{i}'
            if not isinstance(d, dict) or set(d) != set(DECISION_FIELDS):
                raise BuildError(f'{at}: a decision has exactly the keys {", ".join(DECISION_FIELDS)}')
            k = d['key']
            if isinstance(k, bool) or not isinstance(k, (str, int)) or k == '':
                raise BuildError(f'{at}: key must be a non-empty string or an int')
            if d['decision'] is None:
                raise BuildError(f'{at}: decision is null')
            if not isinstance(d['by'], str) or not d['by'].strip():
                raise BuildError(f'{at}: by must name who decided')
            if not isinstance(d['note'], str):
                raise BuildError(f'{at}: note must be a string ("" if none)')
            if (name, k) in self._where:
                raise BuildError(f'{at}: key {k!r} already decided at {self._where[(name, k)]}')
            self._where[(name, k)] = at
            self._dec[name].append(d)

    # --- read side, for stages
    def decisions(self, name):
        """The decisions of one name, in file order (do not mutate them)."""
        return self._dec[name]

    def by_key(self, name):
        return {d['key']: d for d in self._dec[name]}

    def where(self, name, key):
        """'overrides/speakers.json#3': where a decision lives (for review rows and messages)."""
        return self._where[(name, key)]

    def file_of(self, name):
        """The file a new decision of this name goes in (for review rows' override_file)."""
        return f'data/overrides/{name}.json'

    # --- report side, for stages
    def _report(self, name, key, status):
        if (name, key) not in self._where:
            raise BuildError(f'override report for unknown decision {name}:{key!r}')
        if (name, key) in self.status:
            raise BuildError(f'override {self._where[(name, key)]} reported twice')
        self.status[(name, key)] = status

    def applied(self, name, key, changed=True):
        self._report(name, key, 'applied' if changed else 'stale')

    def missing(self, name, key, why):
        self._report(name, key, 'missing')
        self.errors.append(f'{self._where[(name, key)]}: {why}')

    @property
    def stale(self):
        """[(name, decision, where)] of decisions that changed nothing, in name then file order."""
        return [(n, d, self._where[(n, d['key'])]) for n in OVERRIDE_NAMES for d in self._dec[n]
                if self.status.get((n, d['key'])) == 'stale']

    def counts(self):
        return {n: len(self._dec[n]) for n in OVERRIDE_NAMES}


# ------------------------------------------------------------------ context

class Ctx:
    """Shared by all stages of one build.

    ctx.inputs        inputs.Inputs: the otzer and chassidus datasets (lazy, cached, read-only)
    ctx.overrides     Overrides (see above)
    ctx.data          {dataset name: rows} emitted so far, in memory (read with ctx.rows / ctx.index)
    ctx.small         {path under data/: object} small JSON files emitted so far
    ctx.state         free-form in-memory hand-off between stages, keyed '<stage>.<thing>'; never written
    ctx.facts         {fact: value} for summary.json (the summary stage writes it)
    ctx.stage         the running stage's name
    """

    def __init__(self):
        self.inputs = inputs_mod.Inputs()
        self.overrides = Overrides(os.path.join(DATA, 'overrides'))
        self.data = {}
        self.keys = {}             # dataset -> key column
        self.shard_rows = {}       # dataset -> rows per shard
        self.small = {}
        self.state = {}
        self.facts = {}
        self.stage = None
        self.emitted = {}          # output -> [stages that emitted it, in order]
        self.by_stage = {s: [] for s in STAGES}

    # --- paths and logging
    @staticmethod
    def path(*parts):
        """Absolute path under unified/, e.g. ctx.path('data', 'vocab', 'works.json')."""
        return os.path.join(UNIFIED, *parts)

    @staticmethod
    def data_path(name):
        """Absolute path of data/<name> (a dataset folder or a small file)."""
        return os.path.join(DATA, *name.split('/'))

    def log(self, msg):
        print(f'  [{self.stage}] {msg}', flush=True)

    # --- reading
    def rows(self, name):
        """Rows of a dataset an earlier stage emitted in this build."""
        if name not in self.data:
            raise BuildError(f'stage {self.stage}: dataset {name!r} has not been emitted yet '
                             f'(emitted so far: {", ".join(sorted(self.data)) or "none"})')
        return self.data[name]

    def has(self, name):
        return name in self.data

    def index(self, name):
        """{key: row} of an emitted dataset (rebuilt on each call: cache it in your stage if hot)."""
        k = self.keys[name]
        return {r[k]: r for r in self.rows(name)}

    def read_dataset(self, name, default=None):
        """A dataset as committed on disk under data/ (e.g. 'mappings/label_map', which only label_queue.py
        writes). Returns `default` if it does not exist."""
        d = self.data_path(name)
        return read_shards(d) if os.path.exists(os.path.join(d, 'manifest.json')) else default

    def read_json(self, name, default=None):
        """A small JSON file under data/ (e.g. 'vocab/works.json'), or `default` if it does not exist."""
        p = self.data_path(name)
        if not os.path.exists(p):
            return default
        with open(p, encoding='utf-8') as f:
            return json.load(f)

    # --- emitting
    def _claim(self, out):
        first = out.split('/')[0].split('.')[0]
        if first in PROTECTED:
            raise BuildError(f'stage {self.stage}: data/{out} is hand-edited or label_queue output; '
                             f'the build never writes it')
        prev = self.emitted.setdefault(out, [])
        if prev:
            self.log(f'note: re-emits {out} (first emitted by {prev[0]})')
        prev.append(self.stage)
        if out not in self.by_stage[self.stage]:
            self.by_stage[self.stage].append(out)

    def emit(self, name, rows, key, shard_rows=200):
        """Register a dataset data/<name>/ (written as JSONL shards by the build). Checked now: rows non-empty,
        `key` first, every row has the same keys in the same order, int keys strictly ascending. The shard
        caps are checked when it is written. A later stage may re-emit a dataset to amend it; the last
        version is the one written."""
        if not NAME_RE.fullmatch(name):
            raise BuildError(f'stage {self.stage}: bad dataset name {name!r}')
        if not rows:
            raise BuildError(f'stage {self.stage}: dataset {name} has no rows')
        fields = list(rows[0])
        if fields[0] != key:
            raise BuildError(f'{name}: key {key!r} must be the first column, got {fields[0]!r}')
        prev = None
        for r in rows:
            if list(r) != fields:
                raise BuildError(f'{name}: row {r.get(key)!r} has columns {list(r)}, expected {fields}')
            k = r[key]
            if type(k) is not int or (prev is not None and k <= prev):
                raise BuildError(f'{name}: key {k!r} is not an int strictly above {prev!r}')
            prev = k
        self._claim(name)
        self.data[name] = rows
        self.keys[name] = key
        self.shard_rows[name] = shard_rows

    def emit_json(self, name, obj):
        """Register a small JSON file data/<name> (e.g. 'otzer_term_tree.json'), written with
        write_small_json (at most 40 KB, lines at most 2,000 characters; checked now)."""
        if not SMALL_RE.fullmatch(name):
            raise BuildError(f'stage {self.stage}: bad small JSON name {name!r}')
        check_small_json(name, dump_small_json(obj))
        self._claim(name)
        self.small[name] = obj

    def fact(self, key, value):
        """Record a measured count for summary.json and index.json facts."""
        self.facts[key] = value

    # --- writing (the build calls this; stages do not)
    def write(self, outs):
        for out in outs:
            p = self.data_path(out)
            if out in self.small:
                os.makedirs(os.path.dirname(p), exist_ok=True)
                write_small_json(p, self.small[out])
                print(f'  wrote data/{out}')
            else:
                m = write_shards(p, self.data[out], self.keys[out], shard_rows=self.shard_rows[out],
                                 built_by=f'scripts/{self.emitted[out][-1]}.py via scripts/build.py')
                print(f'  wrote data/{out}/: {m["rows"]} rows, {len(m["shards"])} shards')


# ------------------------------------------------------------------ input check

def read_sums():
    if not os.path.exists(SUMS):
        return None
    out = []
    for line in open(SUMS, encoding='utf-8'):
        if line.startswith('#') or not line.strip():
            continue
        sha, n, rel = line.split()
        out.append((sha, int(n), rel))
    return out


def write_sums(fp):
    lines = ['# sha256  bytes  path from the repo root: the inputs unified/ was last built from',
             '# (every input manifest.json and small JSON file). build.py fails if they differ;',
             '# build.py --accept-inputs rewrites this file.']
    lines += [f'{sha}  {n:7d}  {rel}' for sha, n, rel in fp]
    with open(SUMS, 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(lines) + '\n')


def check_inputs(accept):
    fp = inputs_mod.fingerprint()
    old = read_sums()
    if old == fp:
        print(f'inputs: {len(fp)} files match raw/SHA256SUMS')
        return
    if accept:
        write_sums(fp)
        print(f'inputs: raw/SHA256SUMS rewritten ({len(fp)} files) because of --accept-inputs')
        return
    if old is None:
        raise BuildError('raw/SHA256SUMS is missing: run with --accept-inputs to record the inputs')
    o, n = {r: (s, b) for s, b, r in old}, {r: (s, b) for s, b, r in fp}
    diff = [f'  {r}: ' + ('new' if r not in o else 'gone' if r not in n else 'changed')
            for r in sorted(set(o) | set(n)) if o.get(r) != n.get(r)]
    raise BuildError('inputs differ from raw/SHA256SUMS:\n' + '\n'.join(diff) +
                     '\nIf the change is intended, rerun with --accept-inputs.')


# ------------------------------------------------------------------ stages

def load_stage(stage):
    mod = importlib.import_module(stage)
    if not callable(getattr(mod, 'run', None)):
        raise BuildError(f'scripts/{stage}.py has no run(ctx)')
    claims = tuple(getattr(mod, 'OVERRIDES', ()))
    bad = [n for n in claims if n not in OVERRIDE_NAMES]
    if bad:
        raise BuildError(f'scripts/{stage}.py: OVERRIDES names unknown files {bad}')
    return mod, claims


def load_stages(ctx):
    """Import every stage module (all of them, even with --only), check the override claims, and fail early
    if a decision has no stage to apply it."""
    mods = {}
    ov = ctx.overrides
    for stage in STAGES:
        mod, claims = load_stage(stage)
        for n in claims:
            if n in ov.claimed:
                raise BuildError(f'override {n}.json is claimed by both {ov.claimed[n]} and {stage}')
            ov.claimed[n] = stage
        mods[stage] = (mod, claims)
    unclaimed = [n for n in OVERRIDE_NAMES if ov.decisions(n) and n not in ov.claimed]
    if unclaimed:
        raise BuildError(f'no stage applies the decisions in overrides {unclaimed}')
    return mods


def run_stage(ctx, stage, mod, claims):
    ov = ctx.overrides
    ctx.stage = stage
    hook = getattr(mod, 'validate_override', None)
    errs = []
    for n in claims:
        for d in ov.decisions(n):
            msg = hook(ctx, n, d) if hook else None
            if msg:
                errs.append(f'{ov.where(n, d["key"])}: {msg}')
    if errs:
        raise BuildError('invalid overrides:\n  ' + '\n  '.join(errs))
    t = time.time()
    mod.run(ctx)
    for n in claims:
        for d in ov.decisions(n):
            if (n, d['key']) not in ov.status:
                errs.append(f'{ov.where(n, d["key"])}: stage {stage} did not apply or reject it')
    errs += ov.errors
    if errs:
        raise BuildError('overrides failed:\n  ' + '\n  '.join(errs))
    outs = ', '.join(ctx.by_stage[stage]) or 'nothing'
    print(f'{stage}: {time.time() - t:.1f}s, emitted {outs}', flush=True)


def build(only=None, accept=False, write=True):
    check_inputs(accept)
    ctx = Ctx()
    c = ctx.overrides.counts()
    print('overrides: ' + ', '.join(f'{n} {c[n]}' for n in OVERRIDE_NAMES))
    if ctx.inputs.present('oz_media_id3') is False:
        print('warning: otzer/data/catalog/media_id3/ is absent; the ID3 signals will be empty')
    mods = load_stages(ctx)
    stages = STAGES[:STAGES.index(only) + 1] if only else STAGES
    for s in stages:
        run_stage(ctx, s, *mods[s])
    outs = ctx.by_stage[only] if only else sorted(ctx.emitted)
    if not write:
        print(f'--no-write: would write {len(outs)} outputs')
    elif outs:
        ctx.write(outs)
    else:
        print('nothing to write')
    return ctx


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--only', choices=STAGES, help='run the stages up to this one; write only its outputs')
    ap.add_argument('--accept-inputs', action='store_true', help='record the current inputs in raw/SHA256SUMS')
    ap.add_argument('--no-write', action='store_true', help='run, but write no data')
    ap.add_argument('--list', action='store_true', help='print the stage list and exit')
    a = ap.parse_args(argv)
    if a.list:
        for i, s in enumerate(STAGES, 1):
            mod, claims = load_stage(s)
            print(f'{i:2} {s:14} scripts/{s}.py  overrides: {", ".join(claims) or "-"}')
        return 0
    try:
        build(only=a.only, accept=a.accept_inputs, write=not a.no_write)
    except (BuildError, inputs_mod.InputError) as e:
        print(f'BUILD FAILED: {e}', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
