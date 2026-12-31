"""Loaders for every input of unified/ (frozen after the scaffold; changes go through Core).

The inputs are the committed data of the two other projects, read with read_shards (shards.py) plus a few
small JSON files. Nothing is fetched. Loading is lazy and cached: `Inputs().hm_items` reads the shards the
first time and then returns the same list (treat it as read-only). Each dataset's shard bytes are checked
against the sha256 in its manifest when it is loaded, so a manifest hash (raw/SHA256SUMS) pins the content.

    python3 -I scripts/inputs.py          # load everything, print row counts and the input fingerprint

Names (attribute = list of dicts in key order, or the parsed JSON for small files):

    oz_media         otzer/data/catalog/media          key id        one row per WordPress attachment
    oz_shiurim       otzer/data/catalog/shiurim        key shiur_id  one row per class
    oz_hidden_media  otzer/data/catalog/hidden_media   key id        attachments the REST listing leaves out
    oz_term_counts   otzer/data/taxonomy/term_counts   key id        results_count per taxonomy term
    oz_media_id3     otzer/data/catalog/media_id3      key id        ID3 tags (OPTIONAL: [] until it exists)
    oz_media_dates   otzer/data/catalog/media_dates    key id        ID3 date tags (OPTIONAL; gap 1, dates.py)
    oz_terms         otzer/data/taxonomy/terms.json    {taxonomy: [{id, name, url}]}
    hm_items         chassidus/data/catalog/items      key id        one row per item (soundtrack)
    hm_categories    chassidus/data/catalog/categories key id
    hm_authors       chassidus/data/catalog/authors    key id
    hm_topics        chassidus/data/catalog/topics     key id
    hm_media_head    chassidus/data/hosting/media_head key id (item id)   HTTP HEAD of each audio file
    hm_curated       chassidus/data/site/curated.json  curated/config snapshot
    co_nodes         chabadorg/data/nodes              key aid       chabad.org Torah Texts tree nodes (pipeline d1-7)
    cl_nodes         chabadlibrary/data/nodes          key cl_id     chabadlibrary.org tree nodes (pipeline d1-7)
    cl_openings      chabadlibrary/data/openings       key cl_id     first six words of captured maamarim (d1-7)
    tr_lang          transcripts/data/lang             key key       the spoken language heard in each recording's
                                                                      audio (OPTIONAL; spoken_lang.apply_audio)
    hb_toc           hebrewbooks/data/hemshech_toc.json    the Kehot מפתח of both hemshechim (pipeline d1-7)
    hb_crosswalk     hebrewbooks/data/vocab_crosswalk.json hemshechim.json entries -> מפתח rows, hand-made (d1-7)
    baras_sync       baras/sync.json                   Rabbi Baras's names (`speaker`), a source teacher (2026-12-21)
    yt_new_speakers  ytchassidus/data/new_speakers/      the @chassidus channel's teachers the archive had no speaker for
    ch_new_speakers  chasidut/data/new_speakers.json   video.chasidut.net title names the archive had no speaker for (hand-made)

Column meanings: otzer/data/README.md, chassidus/data/README.md, chabadorg/data/README.md,
chabadlibrary/data/README.md and hebrewbooks/data/README.md. All values are untrusted third-party text.
"""
import hashlib
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from shards import read_manifest, read_shards  # noqa: E402

UNIFIED = os.path.dirname(HERE)
REPO = os.path.dirname(UNIFIED)

# name -> (path relative to the repo root, key, required)
DATASETS = {
    'oz_media': ('otzer/data/catalog/media', 'id', True),
    'oz_shiurim': ('otzer/data/catalog/shiurim', 'shiur_id', True),
    'oz_hidden_media': ('otzer/data/catalog/hidden_media', 'id', True),
    'oz_term_counts': ('otzer/data/taxonomy/term_counts', 'id', True),
    'oz_media_id3': ('otzer/data/catalog/media_id3', 'id', False),
    'oz_media_dates': ('otzer/data/catalog/media_dates', 'id', False),   # gap 1 (class dates): dates.py
    'hm_items': ('chassidus/data/catalog/items', 'id', True),
    'hm_categories': ('chassidus/data/catalog/categories', 'id', True),
    'hm_authors': ('chassidus/data/catalog/authors', 'id', True),
    'hm_topics': ('chassidus/data/catalog/topics', 'id', True),
    'hm_media_head': ('chassidus/data/hosting/media_head', 'id', True),
    # pipeline d1-7: the external maamar lists (read by the ext_sources stage only)
    'co_nodes': ('chabadorg/data/nodes', 'aid', True),
    'cl_nodes': ('chabadlibrary/data/nodes', 'cl_id', True),
    'cl_openings': ('chabadlibrary/data/openings', 'cl_id', True),
    # 2026-12-22: the spoken language heard in the audio (transcripts/; spoken_lang.apply_audio)
    'tr_lang': ('transcripts/data/lang', 'key', False),
    # 2026-12-21: source teachers (source_speakers.py, read by the speakers stage); a small file until 2026-12-30
    'yt_new_speakers': ('ytchassidus/data/new_speakers', 'new_speaker', False),
}
# name -> (path relative to the repo root, required)
SMALL = {
    'oz_terms': ('otzer/data/taxonomy/terms.json', True),
    'hm_curated': ('chassidus/data/site/curated.json', True),
    'hb_toc': ('hebrewbooks/data/hemshech_toc.json', True),
    'hb_crosswalk': ('hebrewbooks/data/vocab_crosswalk.json', True),
    # 2026-12-21: source teachers (source_speakers.py, read by the speakers stage)
    'baras_sync': ('baras/sync.json', False),
    'ch_new_speakers': ('chasidut/data/new_speakers.json', False),
    'dr_new_speakers': ('drive-sync/data/new_speakers.json', False),      # 2026-12-25: the teachers' Drives
}
NAMES = tuple(DATASETS) + tuple(SMALL)


class InputError(Exception):
    pass


def _abs(rel):
    return os.path.join(REPO, rel)


def input_files():
    """Repo-relative paths of the files that pin the inputs: every present dataset's manifest.json and every
    small JSON file, sorted. A missing required input raises InputError; a missing optional one is skipped."""
    out = []
    for name, (rel, _key, required) in DATASETS.items():
        p = rel + '/manifest.json'
        if os.path.exists(_abs(p)):
            out.append(p)
        elif required:
            raise InputError(f'missing input {p} ({name})')
    for name, (rel, required) in SMALL.items():
        if os.path.exists(_abs(rel)):
            out.append(rel)
        elif required:
            raise InputError(f'missing input {rel} ({name})')
    return sorted(out)


def fingerprint():
    """[(sha256, bytes, repo-relative path)] of input_files(), sorted by path."""
    out = []
    for rel in input_files():
        b = open(_abs(rel), 'rb').read()
        out.append((hashlib.sha256(b).hexdigest(), len(b), rel))
    return out


def _load_dataset(name):
    rel, key, required = DATASETS[name]
    d = _abs(rel)
    if not os.path.exists(os.path.join(d, 'manifest.json')):
        if required:
            raise InputError(f'missing input {rel}/manifest.json ({name})')
        return []
    m = read_manifest(d)
    if m.get('key') != key:
        raise InputError(f'{rel}: key {m.get("key")!r}, expected {key!r}')
    for s in m['shards']:
        b = open(os.path.join(d, s['file']), 'rb').read()
        if hashlib.sha256(b).hexdigest() != s['sha256']:
            raise InputError(f'{rel}/{s["file"]}: sha256 differs from its manifest')
    rows = read_shards(d)
    if len(rows) != m['rows']:
        raise InputError(f'{rel}: {len(rows)} rows, manifest says {m["rows"]}')
    return rows


def _load_small(name):
    rel, required = SMALL[name]
    if not os.path.exists(_abs(rel)):
        if required:
            raise InputError(f'missing input {rel} ({name})')
        return None
    with open(_abs(rel), encoding='utf-8') as f:
        return json.load(f)


class Inputs:
    """Lazy, cached access to the inputs. Attributes are the NAMES above; plus:
    present(name)  False only for an optional dataset that does not exist (oz_media_id3 before it lands)
    by_key(name)   {key: row} for a dataset (cached)
    key_of(name)   the dataset's integer key column
    path(name)     absolute path of the dataset folder or small file
    load_all()     force-load everything (returns self)"""

    def __init__(self):
        self._cache = {}
        self._index = {}

    def __getattr__(self, name):
        if name.startswith('_') or name not in NAMES:
            raise AttributeError(name)
        if name not in self._cache:
            self._cache[name] = _load_dataset(name) if name in DATASETS else _load_small(name)
        return self._cache[name]

    def present(self, name):
        rel = DATASETS[name][0] + '/manifest.json' if name in DATASETS else SMALL[name][0]
        return os.path.exists(_abs(rel))

    def key_of(self, name):
        return DATASETS[name][1]

    def path(self, name):
        return _abs(DATASETS[name][0] if name in DATASETS else SMALL[name][0])

    def by_key(self, name):
        if name not in self._index:
            k = DATASETS[name][1]
            self._index[name] = {r[k]: r for r in getattr(self, name)}
        return self._index[name]

    def load_all(self):
        for n in NAMES:
            getattr(self, n)
        return self


def main():
    inp = Inputs().load_all()
    for n in DATASETS:
        rows = getattr(inp, n)
        flag = '' if inp.present(n) else '  (absent, optional)'
        print(f'{n:16} {len(rows):6} rows  {DATASETS[n][0]}{flag}')
    print(f'{"oz_terms":16} {sum(len(v) for v in inp.oz_terms.values()):6} terms  {SMALL["oz_terms"][0]}')
    print(f'{"hm_curated":16} {len(inp.hm_curated):6} keys   {SMALL["hm_curated"][0]}')
    for n in ('hb_toc', 'hb_crosswalk'):
        print(f'{n:16} {len(getattr(inp, n)["rows"]):6} rows   {SMALL[n][0]}')
    print('fingerprint:')
    for sha, n, rel in fingerprint():
        print(f'  {sha}  {n:6}  {rel}')


if __name__ == '__main__':
    main()
