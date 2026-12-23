"""Tests of spoken_lang: the spoken language of a recording from its source labels.
Run: python3 -I scripts/test_spoken_lang.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import spoken_lang as SL  # noqa: E402


class Ctx:
    def __init__(self, matches):
        self.m = matches
        self.facts = {}

    def rows(self, name):
        assert name == 'matches'
        return self.m

    def fact(self, k, v):
        self.facts[k] = v


def test_otzer_labels():
    assert SL.of_row('otzer', 'אידיש', ()) == ('yi', 'otzer_lang')
    assert SL.of_row('otzer', 'לשון הקודש', ()) == ('he', 'otzer_lang')
    assert SL.of_row('otzer', 'אנגלית', ()) == ('en', 'otzer_lang')
    assert SL.of_row('otzer', None, ()) == (None, None)


def test_hm_libraries():
    assert SL.of_row('hm', 'en', ()) == ('en', 'hm_library_en')
    assert SL.of_row('hm', 'yi', ()) == (None, None)          # the אידיש library holds Hebrew classes too
    assert SL.of_row('hm', 'en+yi', ()) == (None, None)
    assert SL.of_row('hm', None, ()) == (None, None)


def test_hm_from_matched_otzer_files():
    assert SL.of_row('hm', 'yi', ['yi', 'yi']) == ('yi', 'otzer_match')
    assert SL.of_row('hm', 'yi', ['he']) == ('he', 'otzer_match')
    assert SL.of_row('hm', 'yi', ['yi', 'he']) == (None, None)  # the matched files disagree
    assert SL.of_row('hm', 'en', ['yi']) == ('en', 'hm_library_en')


def test_reb_yoels_chazaras_default_to_yiddish():
    def row(rid, speaker, genre, lang='yi'):
        return {'rid': rid, 'src': 'hm', 'hm_item_id': rid, 'lang': lang, 'spoken_lang': None, 'speaker_id': speaker, 'genre': genre}
    out = SL.fill(Ctx([]), [row(1, 8, ['genre:chazara']), row(2, 9, ['genre:chazara']), row(3, 8, ['genre:farbrengen']),
                            row(4, 8, ['genre:chazara'], 'en')])
    assert [(r['spoken_lang'], r['spoken_lang_method']) for r in out] == [
        ('yi', 'owner_default'), (None, None), (None, None), ('en', 'hm_library_en')]
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'transcripts', 'scripts'))
    import lang_apply                                          # the audio still wins over the default
    assert lang_apply.decide(('he', 'audio_lid'), 'yi', 'owner_default') == ('he', 'audio_lid', False)


def test_fill():
    rows = [
        {'rid': 5, 'src': 'hm', 'hm_item_id': 5, 'lang': 'yi', 'spoken_lang': None, 'x': 1},
        {'rid': 6, 'src': 'hm', 'hm_item_id': 6, 'lang': 'yi', 'spoken_lang': None, 'x': 1},
        {'rid': 1000001, 'src': 'otzer', 'hm_item_id': None, 'lang': 'אידיש', 'spoken_lang': None, 'x': 2},
        {'rid': 1000002, 'src': 'otzer', 'hm_item_id': None, 'lang': 'אידיש', 'spoken_lang': None, 'x': 2},
    ]
    ctx = Ctx([{'rid': 1000001, 'hm_item_id': 5, 'tier': 'A'}, {'rid': 1000002, 'hm_item_id': 6, 'tier': 'B'}])
    out = SL.fill(ctx, rows)
    assert [list(r) for r in out] == [['rid', 'src', 'hm_item_id', 'lang', 'spoken_lang', 'spoken_lang_method', 'x']] * 4
    assert [(r['spoken_lang'], r['spoken_lang_method']) for r in out] == [
        ('yi', 'otzer_match'), (None, None), ('yi', 'otzer_lang'), ('yi', 'otzer_lang')]
    assert ctx.facts == {'spoken_lang_otzer_lang': 2, 'spoken_lang_hm_library_en': 0, 'spoken_lang_otzer_match': 1,
                         'spoken_lang_owner_default': 0,
                         'spoken_lang_null': 1}
    assert rows[0]['spoken_lang'] is None                     # the input rows are not changed


def test_apply_audio():
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
                                    'transcripts', 'scripts'))
    audio = [{'src': 'hm', 'src_id': 5, 'spoken_lang': 'he', 'spoken_lang_method': 'audio_lid'},
             {'src': 'hm', 'src_id': 6, 'spoken_lang': 'en', 'spoken_lang_method': 'audio_tiebreak'},
             {'src': 'hm', 'src_id': 7, 'spoken_lang': None, 'spoken_lang_method': None},
             {'src': 'otzer', 'src_id': 1000001, 'spoken_lang': 'he', 'spoken_lang_method': 'audio_lid'},
             {'src': 'otzer', 'src_id': 1000002, 'spoken_lang': 'yi', 'spoken_lang_method': 'audio_lid_v3'}]
    audio.append({'src': 'hm', 'src_id': 8, 'spoken_lang': 'yi', 'spoken_lang_method': 'audio_lid'})
    rows = [
        {'rid': 5, 'src': 'hm', 'spoken_lang': 'yi', 'spoken_lang_method': 'otzer_match', 'x': 1},   # held
        {'rid': 6, 'src': 'hm', 'spoken_lang': None, 'spoken_lang_method': None, 'x': 1},            # new
        {'rid': 7, 'src': 'hm', 'spoken_lang': 'en', 'spoken_lang_method': 'hm_library_en', 'x': 1},  # no audio
        {'rid': 8, 'src': 'hm', 'spoken_lang': 'en', 'spoken_lang_method': 'hm_library_en', 'x': 1,
         'genre': ['genre:niggun']},                                                                  # a song
        {'rid': 1000001, 'src': 'otzer', 'spoken_lang': 'he', 'spoken_lang_method': 'override', 'x': 2},  # owner
        {'rid': 1000002, 'src': 'otzer', 'spoken_lang': 'he', 'spoken_lang_method': 'otzer_lang', 'x': 2},  # audio
    ]
    for r in rows:
        r.setdefault('genre', [])
    ctx = Ctx([])
    ctx.inputs = type('I', (), {'tr_lang': audio})()
    SL.apply_audio(ctx, rows)
    assert [(r['spoken_lang'], r['spoken_lang_method'], r['spoken_lang_catalog'], r['spoken_lang_held'])
            for r in rows] == [('yi', 'otzer_match', 'yi', True), ('en', 'audio_tiebreak', None, False),
                               ('en', 'hm_library_en', 'en', False), (None, 'none_niggun', 'en', False),
                               ('he', 'override', 'he', False),
                               ('yi', 'audio_lid_v3', 'he', False)]
    assert list(rows[0]) == ['rid', 'src', 'spoken_lang', 'spoken_lang_method', 'spoken_lang_catalog',
                             'spoken_lang_catalog_method', 'spoken_lang_held', 'x', 'genre']
    assert ctx.facts['spoken_lang_audio_hm_held'] == 1 and ctx.facts['spoken_lang_audio_otzer_owner'] == 1
    assert ctx.facts['spoken_lang_audio_hm_niggun'] == 1 and ctx.facts['spoken_lang_audio_hm_open'] == 1


if __name__ == '__main__':
    n = 0
    for k, f in sorted(globals().items()):
        if k.startswith('test_') and callable(f):
            f()
            n += 1
    print(f'test_spoken_lang: {n} tests passed')
