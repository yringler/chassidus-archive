"""The one R2 key rule for chasidut's audio copies (shared by upload.py and the data ingest).

    key_for(item)  -> 'chasidutnet/audio/<id>.mp3' for a video item, 'chasidutnet/audio/a<id>.mp3' for an item of
                      the site's separate audio section (the two id spaces overlap)
    public_url(key) -> 'https://chassidus.torahlearningtools.com/' + key, percent-encoded per path segment

`item` is a data/items row (needs `kind` and `id`). Sites read r2_key / public_url from data/r2/, never build them.

Layout map (owner decision 2026-12-17: readable folders and file names): if data/r2_layout/ exists (JSONL shards,
key = items.key, fields kind, id, r2_key, layout_version), load_layout() returns {items.key: r2_key} and
target_key() prefers it; without a map the flat rule above applies. An item already uploaded keeps its key until
`upload.py relocate` moves it to the mapped one.
"""
import os
import re
import sys
from urllib.parse import quote

HERE = os.path.dirname(os.path.abspath(__file__))
LAYOUT_DIR = os.path.join(os.path.dirname(HERE), 'data', 'r2_layout')

BUCKET = 'chassidus'
PREFIX = 'chasidutnet/'
PUBLIC_BASE = 'https://chassidus.torahlearningtools.com/'
MANIFEST_KEY = PREFIX + 'catalog/manifest.json'


def key_of(kind, id_):
    if kind == 'video':
        return f'{PREFIX}audio/{int(id_)}.mp3'
    if kind == 'audio':
        return f'{PREFIX}audio/a{int(id_)}.mp3'
    raise ValueError(f'unknown kind {kind!r}')


def key_for(item):
    return key_of(item['kind'], item['id'])


def check_key(key):
    """A layout key: under chasidutnet/, no empty, '.' or '..' segments, ends in .mp3, no control characters."""
    segs = key.split('/')
    if not key.startswith(PREFIX) or len(segs) < 2 or any(x in ('', '.', '..') for x in segs) \
            or not key.endswith('.mp3') or re.search(r'[\x00-\x1f\x7f]', key) or key.startswith(MANIFEST_KEY.rsplit('/', 1)[0] + '/'):
        raise ValueError(f'bad r2 layout key {key!r}')
    return key


def load_layout(d=None):
    """{items.key: r2_key} from data/r2_layout/, or {} when there is no map. Keys are checked and must be unique."""
    d = d or LAYOUT_DIR
    if not os.path.exists(os.path.join(d, 'manifest.json')):
        return {}
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(HERE)), 'otzer', 'scripts'))
    import shards
    out, seen = {}, set()
    for r in shards.read_shards(d):
        k = check_key(r['r2_key'])
        if k in seen:
            raise ValueError(f'r2 layout key used twice: {k!r}')
        seen.add(k)
        out[r['key']] = k
    return out


def target_key(item, layout):
    """Where a not-yet-uploaded item goes: its mapped key, else the flat key."""
    return layout.get(item['key']) or key_for(item)


def content_disposition(key):
    """inline; filename=<the key's file name> (RFC 6266; ASCII names plain, others as filename*)."""
    name = key.rsplit('/', 1)[-1]
    if re.fullmatch(r'[A-Za-z0-9._ ()-]+', name):
        return f'inline; filename="{name}"'
    return "inline; filename*=UTF-8''" + quote(name, safe='')


def public_url(key):
    return PUBLIC_BASE + quote(key, safe='/') if key else ''


if __name__ == '__main__':
    assert key_for({'kind': 'video', 'id': 746}) == 'chasidutnet/audio/746.mp3'
    assert key_for({'kind': 'audio', 'id': 68}) == 'chasidutnet/audio/a68.mp3'
    assert public_url('chasidutnet/audio/a68.mp3') == 'https://chassidus.torahlearningtools.com/chasidutnet/audio/a68.mp3'
    print('ok')
