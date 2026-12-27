"""Move the channel's mp3s in R2 from their flat staging keys to their readable keys (data/r2_layout/), server side.

    python -X utf8 ytchassidus/scripts/r2_move.py plan      # reads only: what copy and delete would do
    python -X utf8 ytchassidus/scripts/r2_move.py copy      # CopyObject staging -> mapped key, each checked by HEAD
    python -X utf8 ytchassidus/scripts/r2_move.py record    # data/audio_pass/ r2_key + the R2 manifest say the new keys
    python -X utf8 ytchassidus/scripts/r2_move.py delete    # deletes a staging object once its new object is verified
    ... --project NAME                                      # another channel's videos (audio_pass.py --project): its
                                                            # map is NAME/data/r2_layout/ (drive-sync/scripts/r2_layout.py)

Run them in this order, and commit data/r2_layout/ before `delete`. Every step can be stopped and run again: the state
is what R2 holds. Nothing is downloaded. All writes go through drive-sync's R2 guard, bound to `ytchassidus/`.

copy    keeps metadata, Content-Type and Cache-Control, and sets Content-Disposition from the new file name. A key that
        already holds the right object is left; one that holds anything else is reported and never overwritten.
record  only when every uploaded video's new object verifies. It bumps the rows' `updated`, so an older local
        raw/audio_pass/state.json does not bring the staging keys back.
delete  only `ytchassidus/staging/<video_id>.mp3` of a video in the map, and only after a HEAD of the new object shows
        the recorded size, sha256 metadata and ETag (md5). Any other staging object is reported, not deleted.

A verified object has the size and the sha256 (metadata) of data/audio_pass/, and its ETag is the recorded md5.
Credentials: as audio_pass.py (--r2-env, default ~/r2.env). docs/r2-layout.md.
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import audio_pass as AP  # noqa: E402
import shards  # noqa: E402

LAYOUT_DIR = HERE.parent / 'data' / 'r2_layout'
PROJECT = None      # another channel's project folder (configure)
say = AP.say


def configure(name):
    """Point at another channel: audio_pass's paths and keys for it, its map from drive-sync/scripts/r2_layout.py (by
    video id, kind `youtube`; the same map holds its Drive files, which drive-sync's sync.py moves)."""
    global LAYOUT_DIR, PROJECT
    import yt_project
    P = yt_project.Project(name)
    AP.configure(P)
    PROJECT, LAYOUT_DIR = P, Path(P.root) / 'data' / 'r2_layout'


def video_of(key):
    """The video id an object key ends in ('... (<id>).mp3', 'staging/<id>.mp3'), or None."""
    import re
    m = re.search(r'(?:\(|/)([A-Za-z0-9_-]{11})\)?\.mp3$', key)
    return m[1] if m else None


def disposition(key):
    return f'inline; filename="{key.rsplit("/", 1)[-1]}"'     # layout names have no quote, backslash or non-ASCII


def good(h, r):
    """Does this HEAD show the recorded object?"""
    return bool(h) and h['ContentLength'] == r['bytes'] and (h.get('Metadata') or {}).get('sha256') == r['sha256'] \
        and h.get('ETag', '').strip('"') == r['md5']


def jobs(rows, layout):
    """[(row, staging key, new key)] of the uploaded videos; a video with no key in the map is an error."""
    if PROJECT is None:
        lay = {r['n']: r['r2_key'] for r in layout}
        up = [r for r in rows if r['state'] == 'uploaded']
    else:
        by_vid = {r['id']: r['r2_key'] for r in layout if r['kind'] == 'youtube'}
        up = [r for r in rows if r['state'] == 'uploaded']
        lay = {r['n']: by_vid[r['video_id']] for r in up if r['video_id'] in by_vid}
    missing = [r['video_id'] for r in up if r['n'] not in lay]
    if missing:
        sys.exit(f'{len(missing)} uploaded videos have no row in data/r2_layout/ (run archive_ids.py, then r2_layout.py): '
                 f'{missing[:5]}')
    return [(r, f'{AP.STAGING}{r["video_id"]}.mp3', lay[r['n']]) for r in up]


def listing(r2):
    out, token = {}, None
    while True:
        kw = {'Bucket': r2.bucket, 'Prefix': AP.R2_ROOT}
        if token:
            kw['ContinuationToken'] = token
        page = r2.s3.list_objects_v2(**kw)
        out.update({o['Key']: o['Size'] for o in page.get('Contents', [])})
        if not page.get('IsTruncated'):
            return out
        token = page['NextContinuationToken']


def pool(fn, items, workers):
    """Run fn on each item; returns ({result: count}, [(item, problem)])."""
    done, bad = {}, []
    with cf.ThreadPoolExecutor(workers) as ex:
        futs = {ex.submit(fn, x): x for x in items}
        for i, f in enumerate(cf.as_completed(futs), 1):
            try:
                k = f.result()
            except Exception as e:      # left as it is; the next run tries again
                k = 'failed'
                bad.append((futs[f][2], f'{type(e).__name__}: {str(e)[:200]}'))
            done[k] = done.get(k, 0) + 1
            if i % 500 == 0:
                say(f'  {i}/{len(items)}: {done}')
    for key, why in bad[:20]:
        say(f'  {key}: {why}')
    return done, bad


def plan(r2, todo):
    have = listing(r2)
    dst = {d for _, _, d in todo}
    src = {s for _, s, _ in todo}
    if PROJECT is not None:          # the project's Drive files share its prefix: only the videos' objects count here
        have = {k: v for k, v in have.items() if video_of(k)}
    st = [k for k in have if k.startswith(AP.STAGING)]
    out = {'videos': len(todo), 'gb': round(sum(r['bytes'] for r, _, _ in todo) / 1e9, 2),
           'copy': sum(d not in have and have.get(s) == r['bytes'] for r, s, d in todo),
           'new_object_there': sum(have.get(d) == r['bytes'] for r, _, d in todo),
           'new_key_holds_another_size': [d for r, _, d in todo if d in have and have[d] != r['bytes']],
           'no_source': [s for r, s, d in todo if d not in have and have.get(s) != r['bytes']],
           'staging_objects': len(st), 'staging_not_in_map': [k for k in st if k not in src],
           'other_objects': [k for k in have if k not in dst and not k.startswith(AP.STAGING)]}
    say(json.dumps(out, indent=1))
    return out


def copy(r2, todo, workers=16):
    def one(job):
        r, s, d = job
        h = r2.head(d)
        if h:
            if good(h, r):
                return 'already_there'
            raise RuntimeError('the new key holds something else: not overwritten')
        h = r2.head(s)
        if not good(h, r):
            raise RuntimeError('the staging object is not the recorded one')
        r2.s3.copy_object(Bucket=r2.bucket, Key=r2.check(d), CopySource={'Bucket': r2.bucket, 'Key': s},
                          CopySourceIfMatch=h['ETag'], MetadataDirective='REPLACE', Metadata=h['Metadata'],
                          ContentType=h['ContentType'], CacheControl=h.get('CacheControl') or AP.CACHE_CONTROL,
                          ContentDisposition=disposition(d))
        n = r2.head(d)
        if not good(n, r) or n['Metadata'] != h['Metadata'] or n['ContentType'] != h['ContentType']:
            raise RuntimeError('the copy did not verify')
        return 'copied'
    done, bad = pool(one, todo, workers)
    say(f'copy: {done}')
    return done, bad


def verify(r2, todo, workers=16):
    def one(job):
        if not good(r2.head(job[2]), job[0]):
            raise RuntimeError('missing or not the recorded object')
        return 'verified'
    done, bad = pool(one, todo, workers)
    say(f'verify: {done}')
    return done, bad


def record(r2, rows, todo, write=None):
    """Point the audio pass's rows, then the R2 manifest, at the new keys. Refuses if anything does not verify."""
    if verify(r2, todo)[1]:
        sys.exit('not recorded: some new objects do not verify; run copy again')
    man = json.loads((r2.get_bytes(AP.MANIFEST_KEY) or b'null').decode('utf-8')) or {'files': {}}
    state = {r['n']: r for r in rows}
    ahead = [k for k, f in man['files'].items() if f['state'] == 'uploaded'
             and (int(k) not in state or state[int(k)]['sha256'] != f['sha256'])]
    if ahead:
        sys.exit(f'not recorded: the R2 manifest has {len(ahead)} uploads data/audio_pass/ does not: {ahead[:5]}')
    n, now = 0, AP.now()
    for r, _, d in todo:
        if r['r2_key'] != d:
            r.update(r2_key=d, updated=now)
            n += 1
    (write or AP.write_pass)(state)
    m = AP.manifest(state)
    r2.put_bytes(AP.MANIFEST_KEY, json.dumps(m, ensure_ascii=False, separators=(',', ':')).encode('utf-8'),
                 'application/json; charset=utf-8', 'no-cache')
    say(f'record: {n} rows of data/audio_pass/ and the R2 manifest ({m["counts"]}) now have the new keys')
    return n


def delete(r2, todo, workers=16):
    """Delete a video's staging object after its new object verifies (one HEAD right before each delete)."""
    recorded = [j for j in todo if j[0]['r2_key'] == j[2]]
    if len(recorded) != len(todo):
        sys.exit('nothing deleted: data/audio_pass/ still names staging keys; run record first')
    have = listing(r2)
    left = [j for j in todo if j[1] in have]

    def one(job):
        r, s, d = job
        assert s == f'{AP.STAGING}{r["video_id"]}.mp3' and s != d
        if not good(r2.head(d), r):
            raise RuntimeError('the new object does not verify: the staging object stays')
        r2.s3.delete_object(Bucket=r2.bucket, Key=r2.check(s))
        return 'deleted'
    done, bad = pool(one, left, workers)
    stay = [k for k in listing(r2) if k.startswith(AP.STAGING) and (PROJECT is None or video_of(k))]
    say(f'delete: {done}; staging objects left: {len(stay)} {stay[:20]}')
    return done, bad, stay


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('step', choices=['plan', 'copy', 'verify', 'record', 'delete'])
    ap.add_argument('--r2-env', default='~/r2.env')
    ap.add_argument('--workers', type=int, default=16)
    ap.add_argument('--project', help="another channel's project (its videos only)")
    a = ap.parse_args(argv)
    if a.project:
        configure(a.project)
    AP.load_r2_env(a.r2_env)
    r2 = AP.r2_client()
    rows = shards.read_shards(str(AP.PASS_DIR))
    todo = jobs(rows, shards.read_shards(str(LAYOUT_DIR)))
    if a.step == 'plan':
        plan(r2, todo)
        return 0
    if a.step == 'record':
        record(r2, rows, todo)
        return 0
    return 1 if {'copy': copy, 'verify': verify, 'delete': delete}[a.step](r2, todo, a.workers)[1] else 0


if __name__ == '__main__':
    sys.exit(main())
