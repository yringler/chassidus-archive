"""Tests of authors.py: whose sefer a recording is on, for the names several Rebbeim's sefarim share (docs/authors.md),
and that no committed row still has the shared name.
Run: python3 -I scripts/test_authors.py"""
import glob
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import authors as AU  # noqa: E402
import shards  # noqa: E402

DATA = os.path.join(HERE, '..', 'data')


def _read(rel):
    with open(os.path.join(DATA, rel), encoding='utf-8') as f:
        return json.load(f)


WORKS = _read('vocab/works.json')['works']
A = AU.Authors(WORKS, _read('vocab/rebbes.json')['rebbes'])
SHM, SHS, KT = 'work:sefer_hamaamarim', 'work:sefer_hasichos', 'work:kuntresim'


def filed(sids, piece_rebbe=None):
    sm = dict.fromkeys(sids, 'title')
    who = AU.refile_methods(sm, A, piece_rebbe)
    return who, sm


def test_each_place_an_author_comes_from():
    for sids, piece, who in (([SHM, 'sec:sefer_hamaamarim:rashab:5659'], None, 'rashab'),
                             ([SHM, 'rebbe:rayatz'], None, 'rayatz'),
                             ([SHM], 'maharash', 'maharash'),
                             ([SHM, 'year:5672'], None, 'rashab'),
                             ([SHM, 'year:5715'], None, 'rebbe')):
        got, sm = filed(sids, piece)
        assert got == who and f'work:sefer_hamaamarim_{who}' in sm and SHM not in sm, (sids, got, sm)
        assert f'rebbe:{who}' in sm, sm


def test_added_author_records_its_method():
    assert filed([SHM, 'year:5672'])[1]['rebbe:rashab'] == AU.METHOD
    assert filed([SHM, 'rebbe:rashab'])[1]['rebbe:rashab'] == 'title'


def test_the_section_wins_over_the_year():
    # 5680 has a volume of the Rashab's and one of the Rayatz's
    who, sm = filed([SHM, 'sec:sefer_hamaamarim:rashab:5680', 'year:5680'])
    assert who == 'rashab' and 'sec:sefer_hamaamarim_rashab:5680' in sm


def test_before_5711_is_the_rayatz():
    who, sm = filed([SHS, 'rebbe:rebbe', 'year:5696'])
    assert who == 'rayatz' and 'work:sefer_hasichos_rayatz' in sm and 'rebbe:rayatz' in sm and 'rebbe:rebbe' not in sm
    who, sm = filed([SHS, 'rebbe:rebbe', 'year:5749'])
    assert who == 'rebbe' and SHS in sm


def test_unknown_author_keeps_the_name():
    who, sm = filed([SHM])
    assert who is None and list(sm) == [SHM]


def test_kuntresim():
    assert KT not in filed([KT, 'work:kuntres_haavoda', 'rebbe:rashab'])[1]                # each of his is its own work
    assert 'work:kuntresim_rayatz' in filed([KT, 'rebbe:rayatz'])[1]
    part = 'work:kuntresim/inyana_shel_toras_hachassidus'
    assert part in filed([part, KT])[1]


def test_same_reads_the_shared_name():
    assert A.same('sefer_hamaamarim', 'sefer_hamaamarim_rayatz') and A.same('sefer_hamaamarim_rayatz', 'sefer_hamaamarim')
    assert not A.same('sefer_hamaamarim_rashab', 'tanya')


def test_refile_twice_changes_nothing():
    _, sm = filed([SHM, 'sec:sefer_hamaamarim:rayatz:5695', 'year:5695'])
    again = dict(sm)
    AU.refile_methods(again, A)
    assert again == sm


def test_every_split_work_is_a_work_of_its_rebbe():
    works = {w['id']: w for w in WORKS}
    for w in WORKS:
        for rebbe, x in (w.get('by_rebbe') or {}).items():
            assert x is None or works[x]['rebbe'] == rebbe, (w['id'], rebbe, x)


def test_committed_rows():
    """Every recording on a shared name has its author; a sefer that is nobody's is no Rebbe's."""
    nobodys = {f'work:{w}' for w in A.shared if not A.works[w].get('rebbe')}
    left = [r['rid'] for r in shards.read_shards(os.path.join(DATA, 'recordings')) if nobodys & set(r.get('work') or [])]
    assert not left, f'{len(left)} recordings on a sefer with no author, e.g. {left[:5]}: docs/authors.md'
    for d in sorted(glob.glob(os.path.join(HERE, '..', '..', '*', 'data', 'archive_ids'))):
        left = [r['key'] for r in shards.read_shards(d) if nobodys & set(r.get('work') or [])]
        assert not left, f'{os.path.relpath(d, os.path.join(HERE, "..", ".."))}: {len(left)} rows on a sefer with no author, e.g. {left[:5]}: docs/authors.md'
    subjects = {s['sid']: s for s in shards.read_shards(os.path.join(DATA, 'subjects'))}
    for w in WORKS:
        if w.get('rebbe') and not w.get('parent') and f"work:{w['id']}" in subjects:
            assert subjects[f"work:{w['id']}"]['parent_sid'] == f"rebbe:{w['rebbe']}", w['id']
    assert not [s for s in subjects if s.startswith('sec:sefer_hamaamarim:')]


if __name__ == '__main__':
    n = 0
    for name, fn in sorted(globals().items()):
        if name.startswith('test_') and callable(fn):
            fn()
            n += 1
    print(f'ok: {n} tests')
