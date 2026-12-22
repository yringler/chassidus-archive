"""Sharded JSONL datasets: write, read and verify.

A dataset is a folder holding manifest.json plus ids-<min>-<max>.jsonl shards.
Each shard line is one record as json.dumps(r, ensure_ascii=False, separators=(',',':')),
UTF-8 without BOM, LF line ends. Rows are sorted by an integer key, at most shard_rows per shard
(fewer where the next row would take the shard past MAX_SHARD_BYTES), and the key range
(zero-padded to 6 digits) is in the file name.

    python3 shards.py verify <dir> [<dir> ...]
"""
import glob, hashlib, json, os, re, sys

MAX_SHARD_BYTES = 256 * 1024
MAX_LINE_CHARS = 2000
MAX_SMALL_JSON_BYTES = 40 * 1024
SHARD_RE = re.compile(r'ids-(\d{6,})-(\d{6,})\.jsonl')


def dumps_row(r):
    return json.dumps(r, ensure_ascii=False, separators=(',', ':'))


def shard_name(lo, hi):
    return f'ids-{lo:06d}-{hi:06d}.jsonl'


def dump_small_json(obj, wrap=20):
    """Deterministic, line-capped JSON for manifests and lookup files.

    Dicts get one key per line; lists of scalars are wrapped `wrap` items per line;
    lists of dicts get one compact dict per line."""
    def enc(o, ind):
        pad = ' ' * ind
        if isinstance(o, dict):
            if not o:
                return '{}'
            items = [f'{pad} {json.dumps(k, ensure_ascii=False)}:{enc(v, ind + 1)}' for k, v in o.items()]
            return '{\n' + ',\n'.join(items) + '\n' + pad + '}'
        if isinstance(o, list):
            if not o:
                return '[]'
            if all(isinstance(x, dict) for x in o):
                return '[\n' + ',\n'.join(pad + ' ' + dumps_row(x) for x in o) + '\n' + pad + ']'
            if len(o) <= wrap:
                return dumps_row(o)
            chunks = [','.join(dumps_row(x) for x in o[i:i + wrap]) for i in range(0, len(o), wrap)]
            return '[\n' + ',\n'.join(pad + ' ' + c for c in chunks) + '\n' + pad + ']'
        return dumps_row(o)
    return enc(obj, 0) + '\n'


def check_small_json(path, text):
    n = len(text.encode('utf-8'))
    if n > MAX_SMALL_JSON_BYTES:
        raise ValueError(f'{path}: {n} bytes > {MAX_SMALL_JSON_BYTES}')
    for i, line in enumerate(text.split('\n'), 1):
        if len(line) > MAX_LINE_CHARS:
            raise ValueError(f'{path}:{i}: line of {len(line)} chars > {MAX_LINE_CHARS}')


def write_small_json(path, obj):
    text = dump_small_json(obj)
    check_small_json(path, text)
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)


SYNC_STATE_HEAD = ('project', 'site', 'last_capture', 'resync', 'written_by')
MAX_CAPTURES = 100
CAPTURE_KINDS = ('full', 'update', 'partial')


def record_capture(path, capture, **head):
    """Add one capture to a project's data/sync_state.json, its scrape point (INGESTING.md §7), and rewrite the file.

    capture = {'captured': UTC ISO 8601 time, or the day where only the day is known, 'kind': 'full' (the whole
    catalog), 'update' (an incremental pass against the committed data) or 'partial' (some fields or some items),
    'what': what was captured, 'source': where the time comes from}. An entry with the same `what` whose `captured`
    equals this one or is a prefix of it (the same day) is replaced, so rebuilding from the same captures changes
    nothing. `last_capture` is the newest full or update capture; a partial one is listed but does not move it.
    `head` (project, site, resync, written_by) is set at the top; other keys already in the file are kept. Keeps the
    first capture and the newest MAX_CAPTURES - 1."""
    if capture.get('kind') not in CAPTURE_KINDS or not capture.get('captured') or not capture.get('what'):
        raise ValueError(f'bad capture {capture!r}')
    try:
        with open(path, encoding='utf-8') as f:
            old = json.load(f)
    except FileNotFoundError:
        old = {}

    def same(a, b):
        return a.get('what') == b['what'] and (a['captured'].startswith(b['captured'])
                                               or b['captured'].startswith(a['captured']))
    caps = sorted([c for c in old.get('captures', []) if not same(c, capture)] + [dict(capture)],
                  key=lambda c: c['captured'])
    if len(caps) > MAX_CAPTURES:
        caps = caps[:1] + caps[-(MAX_CAPTURES - 1):]
    whole = [c['captured'] for c in caps if c['kind'] in ('full', 'update')]
    state = dict(old, **head, last_capture=max(whole) if whole else None, captures=caps)
    order = [k for k in SYNC_STATE_HEAD if k in state] + [k for k in state if k not in SYNC_STATE_HEAD and k != 'captures']
    state = {k: state[k] for k in order + ['captures']}
    write_small_json(path, state)
    return state


def _cut(rows, key, shard_rows):
    """Split rows into shards of at most shard_rows rows each, in order. A shard is also closed early, before the
    row that would take it past MAX_SHARD_BYTES, so wide rows never fail the byte cap: `shard_rows` is a maximum
    and the manifest's per-shard `rows` is the truth. Where every run of shard_rows rows fits (every dataset
    written before 2026-12-14), the shards are exactly the fixed-size ones."""
    part, lines, size = [], [], 0
    for r in rows:
        line = dumps_row(r)
        if len(line) > MAX_LINE_CHARS:
            raise ValueError(f'row {r[key]} is {len(line)} chars > {MAX_LINE_CHARS}')
        n = len(line.encode('utf-8')) + 1
        if part and (len(part) == shard_rows or size + n > MAX_SHARD_BYTES):
            yield part, lines
            part, lines, size = [], [], 0
        part.append(r)
        lines.append(line)
        size += n
    if part:
        yield part, lines


def write_shards(d, rows, key, shard_rows=200, built_by='scripts/build_catalog.py'):
    """Write rows (sorted by unique int `key`) to d/ids-*.jsonl plus d/manifest.json.

    Everything is built and checked in memory first; on any cap violation nothing is written."""
    if not rows:
        raise ValueError('no rows')
    fields = list(rows[0].keys())
    if fields[0] != key:
        raise ValueError(f'key {key!r} must be the first field, got {fields[0]!r}')
    prev = None
    for r in rows:
        if list(r.keys()) != fields:
            raise ValueError(f'row {r.get(key)!r}: keys differ from {fields}')
        k = r[key]
        if type(k) is not int:
            raise ValueError(f'key {k!r} is not an int')
        if prev is not None and k <= prev:
            raise ValueError(f'keys not strictly ascending at {k} (after {prev})')
        prev = k
    shards = []
    blobs = {}
    for part, lines in _cut(rows, key, shard_rows):
        lo, hi = part[0][key], part[-1][key]
        name = shard_name(lo, hi)
        b = ('\n'.join(lines) + '\n').encode('utf-8')
        if len(b) > MAX_SHARD_BYTES:
            raise ValueError(f'{name}: {len(b)} bytes > {MAX_SHARD_BYTES}')
        blobs[name] = b
        shards.append({'file': name, 'rows': len(part), 'key_min': lo, 'key_max': hi,
                       'bytes': len(b), 'sha256': hashlib.sha256(b).hexdigest()})
    manifest = {'dataset': os.path.basename(os.path.normpath(d)), 'key': key, 'format': 'jsonl',
                'sorted_by': key, 'shard_rows': shard_rows, 'rows': len(rows),
                'bytes': sum(s['bytes'] for s in shards), 'fields': fields,
                'built_by': built_by, 'shards': shards}
    mtext = dump_small_json(manifest)
    check_small_json(os.path.join(d, 'manifest.json'), mtext)
    os.makedirs(d, exist_ok=True)
    for old in glob.glob(os.path.join(d, 'ids-*.jsonl')):
        os.remove(old)
    for name, b in blobs.items():
        with open(os.path.join(d, name), 'wb') as f:
            f.write(b)
    with open(os.path.join(d, 'manifest.json'), 'w', encoding='utf-8', newline='\n') as f:
        f.write(mtext)
    return manifest


def read_manifest(d):
    with open(os.path.join(d, 'manifest.json'), encoding='utf-8') as f:
        return json.load(f)


def read_shards(d):
    """Return all records of the dataset in d, in key order."""
    out = []
    for s in read_manifest(d)['shards']:
        with open(os.path.join(d, s['file']), encoding='utf-8') as f:
            out.extend(json.loads(line) for line in f)
    return out


def verify(d):
    """Return a list of problems with the dataset in d (empty if it is sound)."""
    errs = []
    mpath = os.path.join(d, 'manifest.json')
    try:
        mtext = open(mpath, encoding='utf-8', newline='').read()
        check_small_json(mpath, mtext)
        m = json.loads(mtext)
    except Exception as e:
        return [f'manifest: {e}']
    key, fields = m['key'], m['fields']
    if m.get('format') != 'jsonl' or m.get('sorted_by') != key or fields[0] != key:
        errs.append('manifest: format/sorted_by/fields[0] inconsistent with key')
    listed = [s['file'] for s in m['shards']]
    on_disk = sorted(os.path.basename(p) for p in glob.glob(os.path.join(d, 'ids-*.jsonl')))
    if sorted(listed) != on_disk:
        errs.append(f'shard files on disk {on_disk} != manifest {sorted(listed)}')
    total_rows = total_bytes = 0
    prev_max = None
    for s in m['shards']:
        name = s['file']
        mt = SHARD_RE.fullmatch(name)
        if not mt or (int(mt.group(1)), int(mt.group(2))) != (s['key_min'], s['key_max']) \
                or name != shard_name(s['key_min'], s['key_max']):
            errs.append(f'{name}: file name does not match range {s["key_min"]}-{s["key_max"]}')
        if prev_max is not None and s['key_min'] <= prev_max:
            errs.append(f'{name}: range overlaps or is out of order (prev max {prev_max})')
        prev_max = s['key_max']
        p = os.path.join(d, name)
        if not os.path.exists(p):
            errs.append(f'{name}: missing')
            continue
        b = open(p, 'rb').read()
        if len(b) != s['bytes']:
            errs.append(f'{name}: {len(b)} bytes, manifest says {s["bytes"]}')
        if len(b) > MAX_SHARD_BYTES:
            errs.append(f'{name}: {len(b)} bytes > {MAX_SHARD_BYTES}')
        if hashlib.sha256(b).hexdigest() != s['sha256']:
            errs.append(f'{name}: sha256 mismatch')
        if b.startswith(b'\xef\xbb\xbf') or b'\r' in b or not b.endswith(b'\n'):
            errs.append(f'{name}: BOM, CR or missing final LF')
        lines = b.decode('utf-8').split('\n')[:-1]
        if len(lines) != s['rows']:
            errs.append(f'{name}: {len(lines)} rows, manifest says {s["rows"]}')
        keys = []
        for i, line in enumerate(lines, 1):
            if len(line) > MAX_LINE_CHARS:
                errs.append(f'{name}:{i}: {len(line)} chars > {MAX_LINE_CHARS}')
            try:
                r = json.loads(line)
            except ValueError as e:
                errs.append(f'{name}:{i}: does not parse: {e}')
                continue
            if list(r.keys()) != fields:
                errs.append(f'{name}:{i}: key order differs from manifest fields')
            if dumps_row(r) != line:
                errs.append(f'{name}:{i}: not canonical JSON')
            keys.append(r.get(key))
        if keys:
            if any(type(k) is not int for k in keys) or any(a >= b for a, b in zip(keys, keys[1:])):
                errs.append(f'{name}: keys not strictly ascending ints')
            elif (keys[0], keys[-1]) != (s['key_min'], s['key_max']):
                errs.append(f'{name}: keys {keys[0]}-{keys[-1]} != manifest range')
        total_rows += len(lines)
        total_bytes += len(b)
    if total_rows != m['rows']:
        errs.append(f'rows {total_rows} != manifest {m["rows"]}')
    if total_bytes != m['bytes']:
        errs.append(f'bytes {total_bytes} != manifest {m["bytes"]}')
    for p in sorted(glob.glob(os.path.join(d, '*.json'))):
        if os.path.basename(p) == 'manifest.json':
            continue
        try:
            t = open(p, encoding='utf-8', newline='').read()
            check_small_json(p, t)
            json.loads(t)
        except Exception as e:
            errs.append(f'{os.path.basename(p)}: {e}')
    return errs


def main(argv):
    if len(argv) < 3 or argv[1] != 'verify':
        print(__doc__.strip(), file=sys.stderr)
        return 2
    bad = 0
    for d in argv[2:]:
        errs = verify(d)
        if errs:
            bad = 1
            print(f'FAIL {d}')
            for e in errs:
                print('  ' + e)
        else:
            m = read_manifest(d)
            print(f'OK {d}: {m["rows"]} rows, {len(m["shards"])} shards, {m["bytes"]} bytes, '
                  f'max shard {max(s["bytes"] for s in m["shards"])} bytes')
    return bad


if __name__ == '__main__':
    sys.exit(main(sys.argv))
