"""Integer keys and canonical ids for unified/ (SPEC section 2; frozen after the scaffold, changes go through Core).

shards.py needs a unique integer key per dataset, so every entity has one; string ids (sid) are extra columns.
HM = chassidus.com (Heichal Menachem). All functions assert their ranges, so a collision is a crash, not data.

    rid          recording   HM item id as is (< 1,000,000); otzer media id + 1,000,000
    uid          class/unit  HM category id as is; otzer shiur_id + 1,000,000
    speaker_id   speaker     smallest HM author id in the merged set (< 1,000); otzer-only: term id + 1,000 (< 9,000);
                             a source teacher (source_speakers.py): its source's base + the source's own local id:
                             baras 9,000 (Rabbi Baras is 9,001), ytchassidus 10,000, chasidut 20,000, drives 30,000 (each < base + 10,000)
    key          subject     hash_key(sid) (40-bit sha1); HashKeys asserts no collision
    ser_id       series      HM series category id; otzer group: 1,000,000 + smallest shiur_id
    cluster_id   cluster     smallest rid of the members
    key          review/flag/label   hash_key(canon(kind, refs))
    key          subject_sources     otzer term id + 1,000,000; HM category id as is; HM topic id + 2,000,000

Run `python3 -I scripts/ids.py` for the self-tests.
"""
import hashlib

OTZER = 1_000_000         # offset for otzer ids sharing a key space with HM ids
HM_MAX = 1_000_000        # every HM item/category/topic id must be below this
SPEAKER_OTZER = 1_000     # otzer-only speaker offset; HM author ids must be below this
# source teachers (2026-12-21): speaker_id = base + the source's local teacher id. Bases are 1,000 apart from
# 9,000 for one-teacher sources and 10,000 apart after that; otzer-only ids stay below 9,000.
SPEAKER_SOURCE = {'baras': (9_000, 1_000), 'ytchassidus': (10_000, 10_000), 'chasidut': (20_000, 10_000),
                  'drives': (30_000, 10_000)}
TOPIC_SRC = 2_000_000     # subject_sources offset for HM topics


def _nat(x, what):
    assert type(x) is int and x >= 0, f'{what}: {x!r} is not a non-negative int'
    return x


def _hm(x, what):
    _nat(x, what)
    assert x < HM_MAX, f'{what}: HM id {x} >= {HM_MAX}'
    return x


def _oz(x, what):
    _nat(x, what)
    assert x < OTZER, f'{what}: otzer id {x} >= {OTZER}'
    return x + OTZER


# ---- recordings and classes

def rid_hm(item_id):
    return _hm(item_id, 'rid_hm')


def rid_otzer(media_id):
    return _oz(media_id, 'rid_otzer')


def uid_hm(category_id):
    return _hm(category_id, 'uid_hm')


def uid_otzer(shiur_id):
    return _oz(shiur_id, 'uid_otzer')


def split_rid(rid):
    """rid -> ('otzer', media_id) or ('hm', item_id). Same rule for uid and ser_id."""
    _nat(rid, 'split_rid')
    assert rid < 2 * OTZER, f'split_rid: {rid} out of range'
    return ('otzer', rid - OTZER) if rid >= OTZER else ('hm', rid)


split_uid = split_rid


def is_otzer(rid):
    return split_rid(rid)[0] == 'otzer'


# ---- speakers

def speaker_id_hm(author_ids):
    """Merged speaker with at least one HM author: the smallest author id."""
    ids = sorted(set(author_ids))
    assert ids, 'speaker_id_hm: no author ids'
    for a in ids:
        _nat(a, 'speaker_id_hm')
        assert a < SPEAKER_OTZER, f'speaker_id_hm: HM author id {a} >= {SPEAKER_OTZER}'
    assert ids[0] != 0, 'speaker_id_hm: author 0 means no author and is never a speaker'
    return ids[0]


def speaker_id_otzer(term_id):
    """otzer-only speaker: the oz_presenter term id + 1,000."""
    _nat(term_id, 'speaker_id_otzer')
    assert term_id + SPEAKER_OTZER < SPEAKER_SOURCE['baras'][0], f'speaker_id_otzer: term {term_id} reaches the source range'
    return term_id + SPEAKER_OTZER


def speaker_id_source(source, local_id):
    """A source teacher (source_speakers.py): the source's base + its local teacher id (1 or more)."""
    assert source in SPEAKER_SOURCE, f'speaker_id_source: unknown source {source!r}'
    base, size = SPEAKER_SOURCE[source]
    _nat(local_id, 'speaker_id_source')
    assert 0 < local_id < size, f'speaker_id_source: {source} local id {local_id} outside 1..{size - 1}'
    return base + local_id


def split_speaker_source(speaker_id):
    """(source, local id) of a source-teacher speaker id, or None for an HM or otzer speaker."""
    for source, (base, size) in SPEAKER_SOURCE.items():
        if base < speaker_id < base + size:
            return source, speaker_id - base
    return None


def speaker_id(hm_author_ids, otzer_term_ids):
    """The rule in one call: HM authors win; otherwise exactly one otzer term."""
    if hm_author_ids:
        return speaker_id_hm(hm_author_ids)
    terms = sorted(set(otzer_term_ids))
    assert len(terms) == 1, f'speaker_id: otzer-only speaker needs exactly one term, got {terms}'
    return speaker_id_otzer(terms[0])


# ---- series and clusters

def ser_id_hm(category_id):
    return _hm(category_id, 'ser_id_hm')


def ser_id_otzer(shiur_ids):
    """otzer series group: 1,000,000 + the smallest shiur_id in the group."""
    ids = list(shiur_ids)
    assert ids, 'ser_id_otzer: empty group'
    return _oz(min(_nat(s, 'ser_id_otzer') for s in ids), 'ser_id_otzer')


def cluster_id(member_rids):
    rids = list(member_rids)
    assert len(rids) >= 2, f'cluster_id: a cluster needs at least 2 members, got {rids}'
    assert len(set(rids)) == len(rids), f'cluster_id: duplicate members {rids}'
    return min(_nat(r, 'cluster_id') for r in rids)


# ---- subject_sources

def src_key_otzer_term(term_id):
    return _oz(term_id, 'src_key_otzer_term')


def src_key_hm_category(category_id):
    return _hm(category_id, 'src_key_hm_category')


def src_key_hm_topic(topic_id):
    return _hm(topic_id, 'src_key_hm_topic') + TOPIC_SRC


# ---- hashed keys

def hash_key(s):
    """40-bit key: int(sha1(utf-8 s)[:10], 16). Use through HashKeys so collisions are caught."""
    assert isinstance(s, str) and s, f'hash_key: {s!r} is not a non-empty string'
    return int(hashlib.sha1(s.encode('utf-8')).hexdigest()[:10], 16)


def canon(kind, refs):
    """Canonical string of a review item, flag or label: 'kind|ref1,ref2,...'.
    Refs are joined in the order given: pass them in a canonical order (e.g. sorted rids)."""
    assert kind and '|' not in kind, f'canon: bad kind {kind!r}'
    if isinstance(refs, (str, int)):
        refs = [refs]
    parts = [str(r) for r in refs]
    assert parts and all(p and ',' not in p and '|' not in p for p in parts), f'canon: bad refs {refs!r}'
    return f'{kind}|{",".join(parts)}'


def subject_key(sid):
    return hash_key(sid)


def record_key(kind, refs):
    """Key of a review row, flag or label-map row."""
    return hash_key(canon(kind, refs))


class HashKeys:
    """Collision guard for one dataset's hashed keys: key(s) returns hash_key(s) and asserts that no other
    string in this registry has the same key. Asking twice for the same string is fine."""

    def __init__(self, what):
        self.what = what
        self.seen = {}

    def key(self, s):
        k = hash_key(s)
        prev = self.seen.setdefault(k, s)
        assert prev == s, f'{self.what}: hash collision {prev!r} vs {s!r} -> {k}'
        return k

    def canon_key(self, kind, refs):
        return self.key(canon(kind, refs))


def assert_unique(keys, what):
    keys = list(keys)
    dup = len(keys) - len(set(keys))
    assert dup == 0, f'{what}: {dup} duplicate keys'
    return keys


# ---- self-tests

def selftest():
    assert rid_hm(48928) == 48928 and rid_otzer(5000) == 1_005_000
    assert split_rid(1_005_000) == ('otzer', 5000) and split_rid(48928) == ('hm', 48928)
    assert uid_otzer(218) == 1_000_218 and uid_hm(717) == 717 and split_uid(1_000_218) == ('otzer', 218)
    assert is_otzer(1_000_000) and not is_otzer(999_999)
    assert speaker_id_hm([70, 14]) == 14 and speaker_id_otzer(759) == 1759
    assert speaker_id([8], [763]) == 8 and speaker_id([], [759]) == 1759
    assert speaker_id_source('baras', 1) == 9001 and speaker_id_source('ytchassidus', 3) == 10_003
    assert speaker_id_source('chasidut', 12) == 20_012 and split_speaker_source(10_003) == ('ytchassidus', 3)
    assert split_speaker_source(9001) == ('baras', 1) and split_speaker_source(1884) is None
    assert ser_id_hm(717) == 717 and ser_id_otzer([6756, 6718]) == 1_006_718
    assert cluster_id([1_005_000, 48928, 5252]) == 5252
    assert src_key_otzer_term(763) == 1_000_763 and src_key_hm_category(717) == 717
    assert src_key_hm_topic(5) == 2_000_005
    assert canon('dup_pair', [5252, 48928]) == 'dup_pair|5252,48928' and canon('x', 7) == 'x|7'
    assert hash_key('work:tanya') == int(hashlib.sha1(b'work:tanya').hexdigest()[:10], 16) < 2 ** 40
    h = HashKeys('test')
    assert h.key('work:tanya') == h.key('work:tanya') == subject_key('work:tanya')
    assert record_key('flag', ['hm_memorial_slug', 5]) == h.canon_key('flag', ['hm_memorial_slug', 5])
    for bad in (lambda: rid_hm(1_000_000), lambda: rid_otzer(-1), lambda: speaker_id_hm([1000]),
                lambda: speaker_id_hm([0]), lambda: cluster_id([5]), lambda: cluster_id([5, 5]),
                lambda: canon('a|b', [1]), lambda: canon('a', ['x,y']), lambda: rid_hm('5'),
                lambda: assert_unique([1, 1], 't'), lambda: speaker_id([], [1, 2]),
                lambda: speaker_id_source('x', 1), lambda: speaker_id_source('baras', 1000),
                lambda: speaker_id_source('ytchassidus', 0), lambda: speaker_id_otzer(8000)):
        try:
            bad()
        except AssertionError:
            continue
        raise AssertionError('expected an assertion')
    hh = HashKeys('collide')
    hh.seen[hash_key('b')] = 'a'                      # simulate a collision
    try:
        hh.key('b')
        raise RuntimeError('collision not caught')
    except AssertionError:
        pass
    return True


if __name__ == '__main__':
    selftest()
    print('ids.py self-tests OK')
