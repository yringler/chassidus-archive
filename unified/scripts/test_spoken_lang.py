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
                         'spoken_lang_null': 1}
    assert rows[0]['spoken_lang'] is None                     # the input rows are not changed


if __name__ == '__main__':
    n = 0
    for k, f in sorted(globals().items()):
        if k.startswith('test_') and callable(f):
            f()
            n += 1
    print(f'test_spoken_lang: {n} tests passed')
