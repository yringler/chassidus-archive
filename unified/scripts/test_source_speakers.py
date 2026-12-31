"""Tests of source_speakers: the source teachers that become unified speakers (docs/speakers.md "Source teachers").
Run: python3 -I scripts/test_source_speakers.py (reads the committed tables and unified/data/speakers)."""
import collections
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ids  # noqa: E402
import norm  # noqa: E402
import source_speakers as SS  # noqa: E402
from shards import read_shards  # noqa: E402

REPO = os.path.dirname(os.path.dirname(HERE))


def _json(rel):
    with open(os.path.join(REPO, rel), encoding='utf-8') as f:
        return json.load(f)


def _teachers():
    return SS.teachers(_json('baras/sync.json'), read_shards(os.path.join(REPO, 'ytchassidus', 'data', 'new_speakers')),
                       _json('chasidut/data/new_speakers.json'), _json('drive-sync/data/new_speakers.json'))


def _base_speakers():
    """The otzer/HM speakers of the committed build (source-teacher rows left out)."""
    return [r for r in read_shards(os.path.join(REPO, 'unified', 'data', 'speakers')) if r['method'] != SS.METHOD]


def _t(source, local, name_he, name_en=None, names_he=None):
    return dict(source=source, local=local, name_he=name_he, names_he=names_he or [name_he], name_en=name_en,
                names_en=[name_en] if name_en else [], note='')


SP = [{'speaker_id': 120, 'name_he': "ר' יצחק גאלדבערג", 'name_en': 'Reb Yitzchok Goldberg'},
      {'speaker_id': 90, 'name_he': "ר' זושא ווינער", 'name_en': 'Reb Zushe Winner'}]


def test_ids():
    assert ids.speaker_id_source('baras', 1) == 9001
    assert ids.speaker_id_source('ytchassidus', 78) == 10_078
    assert ids.speaker_id_source('chasidut', 1) == 20_001


def test_no_hit_makes_a_row():
    rows, merged, held = SS.plan(SP, [_t('ytchassidus', 1, 'יעקב ווינער', 'Yaakov Winner')], decisions={})
    assert not held and not merged
    (r,) = rows
    assert r['speaker_id'] == 10_001 and r['method'] == 'source_teacher' and r['source_ids'] == ['ytchassidus:1']
    assert r['name_he'] == 'הרב יעקב ווינער' and (r['name_en'], r['name_en_method']) == ('Rabbi Yaakov Winner', 'source')
    assert r['otzer_term_ids'] == [] and r['hm_author_ids'] == [] and r['is_person']


def test_a_hit_without_decision_is_held():
    rows, merged, held = SS.plan(SP, [_t('ytchassidus', 10, 'יצחק גולדברג')], decisions={})
    assert not rows and not merged
    assert held[0]['reason'] == 'undecided' and held[0]['candidates'] == [120]


def test_merge_and_review_decisions():
    t = [_t('ytchassidus', 10, 'יצחק גולדברג'), _t('ytchassidus', 32, 'יוסף יצחק גולדברג')]
    rows, merged, held = SS.plan(SP, t, decisions={('ytchassidus', 10): ('merge', 120, ''),
                                                    ('ytchassidus', 32): ('review', [120], 'why')})
    assert not rows and merged == {120: ['ytchassidus:10']}
    assert [(h['local'], h['reason']) for h in held] == [(32, 'review')]


def test_new_decision_overrides_a_hit():
    t = [_t('ytchassidus', 30, 'שלמה חיים פלדמן')]
    sp = [{'speaker_id': 114, 'name_he': "ר' שלום פעלדמאן", 'name_en': 'Reb Sholom Feldman'}]
    rows, _, held = SS.plan(sp, t, decisions={('ytchassidus', 30): ('new', None, 'not 114')})
    assert not held and rows[0]['name_en'] == 'Rabbi Shlomo Chaim Feldman'
    assert rows[0]['name_en_method'] == 'transliteration' and 'decision new: not 114' in rows[0]['evidence']


def test_screen_sees_other_teachers_and_english():
    a, b = _t('ytchassidus', 1, 'יצחק גולדברג'), _t('chasidut', 1, 'יצחק גולדבערג')
    assert [h[1] for h in SS.screen(a, [], [a, b])] == ['chasidut:1']
    e = _t('ytchassidus', 7, None, 'Zushe Winner', names_he=[])
    assert [h[:2] for h in SS.screen(e, SP, [e])] == [('exact_en', 90)]


def test_transliteration():
    assert SS.transliterate('זלמן לייב מארקאוויטש') == 'Rabbi Zalman Leib Markowitz'
    assert SS.transliterate("ישעי' יוסף בעק") == 'Rabbi Yeshaya Yosef Beck'
    assert SS.transliterate('זלמן קוקוריקו') is None
    assert SS.titled_en('Yaakov Winner') == 'Rabbi Yaakov Winner' and SS.titled_en('Rabbi Baras') == 'Rabbi Baras'


def test_baras_keeps_9001_and_his_names():
    rows, _, held = SS.plan(_base_speakers(), [t for t in _teachers() if t['source'] == 'baras'], decisions={})
    (r,) = rows
    assert (r['speaker_id'], r['name_he'], r['name_en'], r['name_en_method']) == (9001, 'הרב בראס', 'Rabbi Baras', 'source')


def test_committed_tables():
    """Every hit is decided; ids are unique; every created teacher has an English name; names do not collide."""
    base, tl = _base_speakers(), _teachers()
    assert len({(t['source'], t['local']) for t in tl}) == len(tl)
    rows, merged, held = SS.plan(base, tl)
    assert not [h for h in held if h['reason'] == 'undecided'], [(h['source'], h['local'], h['hits']) for h in held
                                                                 if h['reason'] == 'undecided']
    assert all(r['name_en'] for r in rows), [r['speaker_id'] for r in rows if not r['name_en']]
    every = base + rows

    def slug(s):
        return re.sub(r'[^a-z0-9]+', '-', (s or '').lower()).strip('-')
    for col in ('name_he', 'name_en'):
        c = collections.Counter(r[col] for r in every if r[col])
        assert not [k for k, n in c.items() if n > 1], (col, [k for k, n in c.items() if n > 1])
    c = collections.Counter(slug(r['name_en']) for r in every if r['name_en'])
    assert not [k for k, n in c.items() if n > 1]
    # every decision names a teacher of the tables, and a merge a speaker that exists
    keys = {(t['source'], t['local']) for t in tl}
    assert set(SS.DECISIONS) <= keys
    known = {r['speaker_id'] for r in every}
    assert all(sid in known for sid in merged)


def test_first_names_spelled_as_the_archive():
    """WORDS' first names agree with the commonest spelling of that word in the HM speakers' names (word aligned,
    at least 2 occurrences). Exceptions are listed with their reason."""
    exceptions = {'הירש': "HM's one aligned 'Heschel' is a different name (ר' הירש → Heschel by alignment only)",
                  'דובער': "HM shortens it: ר' שלום דובער לוין is 'Reb Sholom Ber Levin' (spelled דוב בער until "
                           "December 2026, so the words did not align)"}
    seen = collections.defaultdict(collections.Counter)
    for r in _base_speakers():
        if r.get('name_en_method') != 'hm_author' or not r['name_he']:
            continue
        he = norm.name_tokens(r['name_he'])
        en = re.sub(r'^(Reb|Rabbi|Rav)\s+', '', r['name_en']).split()
        if len(he) == len(en):
            for h, e in zip(he, en):
                seen[h][e] += 1
    bad = []
    for w, e in SS.WORDS.items():
        c = seen.get(w)
        if not c or sum(c.values()) < 2 or w in exceptions:
            continue
        top = max(c.values())
        if c[e] != top:
            bad.append((w, e, dict(c)))
    assert not bad, bad


if __name__ == '__main__':
    for name, fn in sorted(globals().items()):
        if name.startswith('test_') and callable(fn):
            fn()
            print('ok', name)
