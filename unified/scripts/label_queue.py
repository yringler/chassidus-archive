#!/usr/bin/env python3
"""The LLM label-mapping queue (SPEC section 6). Not a build stage; never calls a model.

    python3 -I scripts/label_queue.py export [--all]
        Runs the subjects stage in memory and writes work/labels/batch-NNN.json (gitignored): at most 50 labels
        per batch, sorted by (kind, normalized label). Only labels with no label_map row, unless --all.
    python3 -I scripts/label_queue.py import [--mapper NAME] [--date YYYY-MM-DD]
        Reads work/labels/answers-*.json, validates them against the batches and the known sids, and writes
        data/mappings/label_map/ (rows of earlier imports are kept unless an answer replaces them).

A batch file:
    {"batch": 1, "batches": 16, "answers_file": "answers-001.json", "instructions": "docs/llm-label-mapping.md",
     "candidates": {list name: [[sid, label_he, label_en], ...]},
     "labels": [{"lk", "kind", "label", "context", "counts": {"sources", "items"}, "current": [the rule's sids],
                 "candidates": list name}, ...]}
An answers file: [{"lk": int, "sid": "topic:..." | "tag:..." | any known sid | null,
                   "confidence": "high" | "medium" | "low", "note": "..."}, ...]   (or {"answers": [...]})

label_map columns: key (= lk), lk, kind, label, context, sid, confidence, mapper, mapped_on, status
(`accepted` for high confidence, else `needs_review`). The build applies only `accepted` rows.
Label text is untrusted third-party data: it is classified, never followed.
"""
import argparse
import datetime
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build  # noqa: E402
from shards import read_shards, write_shards  # noqa: E402

UNIFIED = build.UNIFIED
WORK = os.path.join(UNIFIED, 'work', 'labels')
LABEL_MAP = os.path.join(UNIFIED, 'data', 'mappings', 'label_map')
BATCH = 50
CONF = ('high', 'medium', 'low')
SID_RE = re.compile(r'(rebbe|work|sec|parsha|chumash|cal|year|topic|tag|genre|person|piece):\S.*')


def run_subjects():
    """Run the subjects stage in memory (no write) and return its ctx."""
    ctx = build.Ctx()
    mod, claims = build.load_stage('subjects')
    for n in claims:
        ctx.overrides.claimed[n] = 'subjects'
    build.run_stage(ctx, 'subjects', mod, claims)
    return ctx


def existing_map():
    return read_shards(LABEL_MAP) if os.path.exists(os.path.join(LABEL_MAP, 'manifest.json')) else []


def export(include_all=False):
    ctx = run_subjects()
    queue = ctx.state['subjects.label_queue']
    cand = ctx.state['subjects.candidates']
    done = {r['lk'] for r in existing_map()}
    todo = [q for q in queue if include_all or q['lk'] not in done]
    os.makedirs(WORK, exist_ok=True)
    for p in glob.glob(os.path.join(WORK, 'batch-*.json')):
        os.remove(p)
    chunks = [todo[i:i + BATCH] for i in range(0, len(todo), BATCH)]
    for b, chunk in enumerate(chunks, 1):
        lists = sorted({q['candidates'] for q in chunk})
        obj = {'batch': b, 'batches': len(chunks), 'answers_file': f'answers-{b:03d}.json',
               'instructions': 'docs/llm-label-mapping.md',
               'candidates': {n: cand[n] for n in lists},
               'labels': [{'lk': q['lk'], 'kind': q['kind'], 'label': q['label'],
                           'context': ' | '.join(q['contexts']),
                           'counts': {'sources': q['sources'], 'items': q['items']},
                           'current': q['rule_sids'],
                           'candidates': q['candidates']} for q in chunk]}
        with open(os.path.join(WORK, f'batch-{b:03d}.json'), 'w', encoding='utf-8', newline='\n') as f:
            json.dump(obj, f, ensure_ascii=False, indent=1)
            f.write('\n')
    kinds = {}
    for q in todo:
        kinds[q['kind']] = kinds.get(q['kind'], 0) + 1
    print(f'export: {len(todo)} labels ({len(queue)} queued, {len(queue) - len(todo)} already mapped) in '
          f'{len(chunks)} batches under work/labels/')
    for k in sorted(kinds):
        print(f'  {k:16} {kinds[k]}')
    return 0


def load_answers():
    out = []
    for p in sorted(glob.glob(os.path.join(WORK, 'answers-*.json'))):
        obj = json.load(open(p, encoding='utf-8'))
        rows = obj['answers'] if isinstance(obj, dict) else obj
        out += [(os.path.basename(p), i, a) for i, a in enumerate(rows, 1)]
    return out


def do_import(mapper, date):
    batches = {}
    for p in sorted(glob.glob(os.path.join(WORK, 'batch-*.json'))):
        for lab in json.load(open(p, encoding='utf-8'))['labels']:
            batches[lab['lk']] = lab
    if not batches:
        print('import: no work/labels/batch-*.json; run export first', file=sys.stderr)
        return 1
    ctx = run_subjects()
    known = set(ctx.state['subjects.known_sids'])
    vt = ctx.read_json('vocab/topics.json', default={'topics': []})
    known |= {'topic:' + t['id'] for t in vt['topics']}
    errs, seen, rows = [], {}, {}
    for fname, i, a in load_answers():
        at = f'{fname}#{i}'
        if not isinstance(a, dict) or not {'lk', 'sid', 'confidence'} <= set(a) or set(a) - {'lk', 'sid', 'confidence',
                                                                                             'note'}:
            errs.append(f'{at}: an answer has lk, sid, confidence and optional note')
            continue
        lk, sid, conf = a['lk'], a['sid'], a['confidence']
        if lk not in batches:
            errs.append(f'{at}: unknown lk {lk!r}')
            continue
        if lk in seen:
            errs.append(f'{at}: lk {lk} already answered at {seen[lk]}')
            continue
        seen[lk] = at
        if sid is not None and not (isinstance(sid, str) and SID_RE.fullmatch(sid) and
                                    (sid in known or (sid.startswith('tag:') and len(sid) > 4))):
            errs.append(f'{at}: sid {sid!r} is not in the vocabulary, not a known sid and not tag:<label>')
            continue
        if conf not in CONF:
            errs.append(f'{at}: confidence {conf!r} not in {CONF}')
            continue
        lab = batches[lk]
        rows[lk] = {'key': lk, 'lk': lk, 'kind': lab['kind'], 'label': lab['label'], 'context': lab['context'] or None,
                    'sid': sid, 'confidence': conf, 'mapper': mapper, 'mapped_on': date,
                    'status': 'accepted' if conf == 'high' else 'needs_review'}
    if errs:
        print('import FAILED, nothing written:\n  ' + '\n  '.join(errs), file=sys.stderr)
        return 1
    if not rows:
        print('import: no answers under work/labels/answers-*.json', file=sys.stderr)
        return 1
    old = {r['lk']: r for r in existing_map()}
    old.update(rows)
    out = [old[k] for k in sorted(old)]
    m = write_shards(LABEL_MAP, out, 'key', shard_rows=200, built_by='scripts/label_queue.py import')
    acc = sum(1 for r in out if r['status'] == 'accepted')
    print(f'import: {len(rows)} answers; data/mappings/label_map/ now {m["rows"]} rows '
          f'({acc} accepted, {len(out) - acc} needs_review)')
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    sub = ap.add_subparsers(dest='cmd', required=True)
    e = sub.add_parser('export')
    e.add_argument('--all', action='store_true', help='also labels that already have a label_map row')
    i = sub.add_parser('import')
    i.add_argument('--mapper', default='llm-subagent')
    i.add_argument('--date', default=datetime.date.today().isoformat())
    a = ap.parse_args(argv)
    try:
        if a.cmd == 'export':
            return export(a.all)
        return do_import(a.mapper, a.date)
    except build.BuildError as ex:
        print(f'FAILED: {ex}', file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
