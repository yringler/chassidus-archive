#!/usr/bin/env python3
"""Copy the chazaras into R2, byte for byte, and build data/r2/ from the record of what was copied.

    python -X utf8 yoelchazara/scripts/upload.py plan                      # counts only; no network
    python -X utf8 yoelchazara/scripts/upload.py run [--r2-env ~/r2.env] [--workers 4] [--limit N]
    python -X utf8 yoelchazara/scripts/upload.py verify [--r2-env ...]     # HEAD every object: size, ETag, sha256 metadata
    python -X utf8 yoelchazara/scripts/upload.py state     # keep the comparison's working files in R2 (one tar.gz), for a resync
    python -X utf8 yoelchazara/scripts/upload.py restore   # and put them back into raw/ in a fresh clone
    python -X utf8 yoelchazara/scripts/upload.py build                     # raw/r2_upload/progress.jsonl -> data/r2/, data/r2.json

Copied: the podcast's episodes, the Drive tapes and the index's bucket files, as they are (no re-encode, no retag; the one
m4a stays an m4a). Not copied: Heichal Menachem's files (the archive links to them already) and the YouTube videos (the
podcast's twins). The files are the ones fetch.py downloaded into raw/audio/, whose size and hashes it recorded; each is
hashed again before it is sent, and must be MPEG audio or an MP4 with an audio stream (probe.jsonl).

Keys: data/r2_layout/ (archive_ids.py), under yoelchazara/ only; drive-sync's R2 wrapper refuses any other prefix. A key
that already holds something this script did not record is left alone and reported, unless it is the very same file
(size, md5 and sha256 metadata). Every PUT carries Content-MD5 and is followed by a HEAD that must show the size and the
md5. Resumable: a file whose record says ok and whose object is listed at the recorded size is skipped; without
raw/r2_upload/ the record is rebuilt from the manifest in R2 (yoelchazara/catalog/manifest.json).

Credentials: AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY and R2_ENDPOINT, read from the --r2-env file (outside the
repository) into this process only; never printed.
"""
from __future__ import annotations

import argparse, base64, concurrent.futures as CF, hashlib, io, json, os, re, sys, tarfile, threading, time
from urllib.parse import quote

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
ROOT = os.path.dirname(PROJ)
sys.path[:0] = [HERE, os.path.join(ROOT, 'otzer', 'scripts'), os.path.join(ROOT, 'drive-sync', 'scripts')]
import fetch, shards  # noqa: E402

BY = 'yoelchazara/scripts/upload.py'
DATA = os.path.join(PROJ, 'data')
PROGRESS = os.path.join(PROJ, 'raw', 'r2_upload', 'progress.jsonl')
BUCKET, PREFIX = 'chassidus', 'yoelchazara/'
PUBLIC = 'https://chassidus.torahlearningtools.com/'
MANIFEST = PREFIX + 'catalog/manifest.json'
STATE = PREFIX + 'catalog/match-state.tar.gz'
STATE_FILES = re.compile(r'(audio|probe|heads|match/hits|match/other)\.jsonl|env/[a-z0-9_]+/[0-9a-f]{16}\.npy')
CACHE = 'public, max-age=2592000'
OWN = ('podcast', 'gdrive', 'r2_archive')
LOCK = threading.Lock()


def now():
    return time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())


def load_env(path):
    with open(os.path.expanduser(path), encoding='utf8') as f:
        for line in f:
            k, _, v = line.strip().removeprefix('export ').partition('=')
            if k in ('AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'R2_ENDPOINT', 'AWS_DEFAULT_REGION'):
                os.environ[k] = v.strip().strip('"\'')


def r2(a):
    load_env(a.r2_env)
    import sync
    return sync.R2(BUCKET, PREFIX, read_only=a.cmd not in ('run', 'state'))


def listing(R):
    out, tok = {}, None
    while True:
        r = R.s3.list_objects_v2(Bucket=BUCKET, Prefix=PREFIX, **({'ContinuationToken': tok} if tok else {}))
        out.update({o['Key']: o['Size'] for o in r.get('Contents', [])})
        if not r.get('IsTruncated'):
            return out
        tok = r['NextContinuationToken']


def progress():
    out = {}
    if os.path.exists(PROGRESS):
        with open(PROGRESS, encoding='utf8') as f:
            for line in f:
                try:
                    e = json.loads(line)
                    out[e['key']] = e
                except ValueError:
                    pass                    # a line cut by a kill: the file is done again
    return out


def record(e):
    with LOCK:
        os.makedirs(os.path.dirname(PROGRESS), exist_ok=True)
        with open(PROGRESS, 'a', encoding='utf8') as f:
            f.write(json.dumps(e, ensure_ascii=False, separators=(',', ':')) + '\n')


def work():
    """[(item, its R2 key, what fetch.py recorded of it)] of every file that is ours to copy."""
    keys = {r['key']: r['r2_key'] for r in shards.read_shards(os.path.join(DATA, 'r2_layout'))}
    got = fetch.lines('audio.jsonl')
    return [(i, keys[i['n']], got.get(f"{i['origin']}:{i['id']}")) for i in shards.read_shards(os.path.join(DATA, 'items')) if i['origin'] in OWN and i['n'] in keys]


def public(key):
    return PUBLIC + quote(key, safe='/')


def one(R, i, key, src, held):
    """Send one file. -> its record."""
    mime = 'audio/mp4' if i['codec'] == 'aac' else 'audio/mpeg'
    e = {'key': i['n'], 'origin': i['origin'], 'id': i['id'], 'r2_key': key, 'status': 'failed', 'method': 'copy', 'bytes': None, 'sha256': '', 'md5': '',
         'mime': mime, 'duration_s': i['duration_s'], 'source_url': i['audio_url'], 'uploaded_at': '', 'error': ''}
    try:
        if not src or not src.get('ok'):
            raise RuntimeError('not downloaded: ' + str((src or {}).get('error') or 'no record'))
        path = fetch.local(i['origin'], i['id'])
        sha, md5, n = hashlib.sha256(), hashlib.md5(), 0
        with open(path, 'rb') as f:
            for b in iter(lambda: f.read(1 << 20), b''):
                sha.update(b), md5.update(b)
                n += len(b)
        if (n, sha.hexdigest()) != (src['bytes'], src['sha256']):
            raise RuntimeError('the file on disk is not the one downloaded')
        if i['codec'] not in ('mp3', 'aac'):
            raise RuntimeError(f'no audio stream found ({i["codec"]!r})')
        meta = {'sha256': sha.hexdigest(), 'source-sha256': sha.hexdigest(), 'method': 'copy', 'source-url': i['audio_url'], 'item-key': str(i['n'])}
        if key in held:
            h = R.head(key) or {}
            if h.get('ContentLength') != n or (h.get('Metadata') or {}).get('sha256') != sha.hexdigest():
                raise RuntimeError('the key already holds another object: left alone')
        else:
            with open(path, 'rb') as f:
                R.s3.put_object(Bucket=BUCKET, Key=R.check(key), Body=f, ContentLength=n, ContentType=mime, CacheControl=CACHE, Metadata=meta,
                                ContentMD5=base64.b64encode(md5.digest()).decode(), ContentDisposition=f"inline; filename*=UTF-8''{quote(key.rsplit('/', 1)[1], safe='')}")
        h = R.head(key)
        if not h or h['ContentLength'] != n or h.get('ETag', '').strip('"') != md5.hexdigest():
            raise RuntimeError('the object in R2 does not verify')
        e.update(status='ok', bytes=n, sha256=sha.hexdigest(), md5=md5.hexdigest(), uploaded_at=now())
    except Exception as ex:                                 # noqa: BLE001: recorded, retried by the next run
        e['error'] = f'{type(ex).__name__}: {ex}'[:300]
    record(e)
    return e


def save_manifest(R, done):
    ok = [e for e in done.values() if e['status'] == 'ok']
    R.put_bytes(MANIFEST, json.dumps({'schema': 1, 'project': 'yoelchazara', 'r2_prefix': PREFIX, 'public_base_url': PUBLIC, 'built_by': BY, 'updated_at': now(),
                'counts': {'ok': len(ok), 'failed': len(done) - len(ok), 'bytes': sum(e['bytes'] for e in ok)},
                'files': {str(k): done[k] for k in sorted(done)}}, ensure_ascii=False, separators=(',', ':')).encode(), 'application/json; charset=utf-8', 'no-cache')


def run(a):
    R, W, done = r2(a), work(), progress()
    held = listing(R)
    print(f'{len(held)} objects under {PREFIX} now', flush=True)
    if not done and MANIFEST in held:
        done = {int(k): v for k, v in json.loads(R.get_bytes(MANIFEST))['files'].items()}
        for e in done.values():
            record(e)
    todo = [w for w in W if not ((e := done.get(w[0]['n'])) and e['status'] == 'ok' and held.get(e['r2_key']) == e['bytes'])][:a.limit]
    t0, n, b = time.time(), 0, 0
    print(f'{len(W)} files, {len(todo)} to send', flush=True)
    with CF.ThreadPoolExecutor(a.workers) as ex:
        for f in CF.as_completed([ex.submit(one, R, *w, held) for w in todo]):
            e = f.result()
            done[e['key']] = e
            n, b = n + 1, b + (e['bytes'] or 0)
            if e['status'] != 'ok' or n % 25 == 0:
                print(f"{n}/{len(todo)} {b / 1e9:.2f} GB {b / 1e6 / (time.time() - t0):.1f} MB/s {e['r2_key']} {e['error']}", flush=True)
            if n % 100 == 0:
                save_manifest(R, done)
    save_manifest(R, done)
    print('ok', sum(e['status'] == 'ok' for e in done.values()), 'failed', sum(e['status'] != 'ok' for e in done.values()))


def verify(a):
    """Every recorded object, asked for again; and nothing under audio/ that is not recorded."""
    R, done = r2(a), progress()
    held, bad = listing(R), []

    def look(e):
        h = R.head(e['r2_key'])
        ok = h and h['ContentLength'] == e['bytes'] and h['ETag'].strip('"') == e['md5'] and h['Metadata'].get('sha256') == e['sha256'] and h['ContentType'] == e['mime']
        return None if ok else e['r2_key']
    ok = [e for e in done.values() if e['status'] == 'ok']
    with CF.ThreadPoolExecutor(8) as ex:
        bad = [k for k in ex.map(look, ok) if k]
    extra = [k for k in held if k.startswith(PREFIX + 'audio/') and k not in {e['r2_key'] for e in ok}]
    print(f'{len(ok)} recorded, {len(bad)} do not verify, {len(extra)} under audio/ not recorded; {sum(held.values()) / 1e9:.2f} GB in {len(held)} objects', bad[:5], extra[:5])
    return not bad and not extra


def state(a):
    """raw/'s working files (envelopes, hashes, probe facts, window hits) as one object: a resync compares new files only."""
    raw, buf, n = os.path.join(PROJ, 'raw'), io.BytesIO(), 0
    with tarfile.open(fileobj=buf, mode='w:gz') as t:
        for d, _, fs in os.walk(raw):
            for f in sorted(fs):
                rel = os.path.relpath(os.path.join(d, f), raw).replace(os.sep, '/')
                if STATE_FILES.fullmatch(rel):
                    ti = tarfile.TarInfo(rel)
                    ti.size = os.path.getsize(os.path.join(d, f))
                    with open(os.path.join(d, f), 'rb') as g:
                        t.addfile(ti, g)
                    n += 1
    r2(a).put_bytes(STATE, buf.getvalue(), 'application/gzip', 'no-cache')
    print(n, 'files,', len(buf.getvalue()) // 1000, 'KB ->', STATE)


def restore(a):
    raw, n = os.path.join(PROJ, 'raw'), 0
    with tarfile.open(fileobj=io.BytesIO(r2(a).get_bytes(STATE)), mode='r:gz') as t:
        for m in t:
            dst = os.path.join(raw, *m.name.split('/'))
            if m.isfile() and STATE_FILES.fullmatch(m.name) and not os.path.exists(dst):
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                with open(dst, 'wb') as f:
                    f.write(t.extractfile(m).read())
                n += 1
    print(n, 'files put back into raw/')


def build(a):
    done, rows = progress(), []
    for i, key, _ in work():
        e = done.get(i['n']) or {'status': 'pending'}
        ok = e['status'] == 'ok'
        rows.append({'key': i['n'], 'origin': i['origin'], 'id': i['id'], 'r2_key': e['r2_key'] if ok else '', 'public_url': public(e['r2_key']) if ok else '', 'status': e['status'],
                     'method': 'copy', 'bytes': e['bytes'] if ok else None, 'sha256': e['sha256'] if ok else '', 'md5': e['md5'] if ok else '',
                     'mime': e['mime'] if ok else '', 'source_url': i['audio_url'], 'uploaded_at': e.get('uploaded_at', ''), 'error': e.get('error', '')})
    shards.write_shards(os.path.join(DATA, 'r2'), rows, 'key', shard_rows=200, built_by=BY)
    ok = [r for r in rows if r['status'] == 'ok']
    by = {o: {'objects': sum(r['origin'] == o for r in ok), 'bytes': sum(r['bytes'] for r in ok if r['origin'] == o)} for o in OWN}
    up = sorted(r['uploaded_at'] for r in ok)
    shards.write_small_json(os.path.join(DATA, 'r2.json'), {
        'built_by': BY, 'bucket': BUCKET, 'prefix': PREFIX, 'public_base_url': PUBLIC, 'r2_manifest': MANIFEST, 'rule': 'the source bytes unchanged (no re-encode, no retag)',
        'statuses': {s: sum(r['status'] == s for r in rows) for s in ('ok', 'failed', 'pending')}, 'objects': len(ok), 'bytes': sum(r['bytes'] for r in ok),
        'gb': round(sum(r['bytes'] for r in ok) / 1e9, 2), 'distinct_files': len({r['sha256'] for r in ok}), 'by_origin': by,
        'first_upload': up[0] if up else '', 'last_upload': up[-1] if up else ''})
    print(by, len(ok), 'of', len(rows))
    return len(ok) == len(rows)


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('cmd', choices=['plan', 'run', 'verify', 'state', 'restore', 'build'])
    ap.add_argument('--r2-env', default='~/r2.env')
    ap.add_argument('--workers', type=int, default=4)
    ap.add_argument('--limit', type=int)
    a = ap.parse_args()
    if a.cmd == 'plan':
        W, d = work(), progress()
        print(len(W), 'files', round(sum(w[0]['bytes'] or 0 for w in W) / 1e9, 2), 'GB;', sum(e['status'] == 'ok' for e in d.values()), 'recorded ok;', sum(not (w[2] or {}).get('ok') for w in W), 'not downloaded')
    else:
        r = {'run': run, 'verify': verify, 'state': state, 'restore': restore, 'build': build}[a.cmd](a)
        sys.exit(0 if r is not False else 1)
