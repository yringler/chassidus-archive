"""Tests of speaker_names: the English name of a speaker (`speakers.name_en`, `name_en_method`).
Run: python3 -I scripts/test_speaker_names.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import speaker_names as SN  # noqa: E402


def test_hm_name_wins():
    assert SN.name_en('Reb Yoel Kahn', [600], 'הרב יואל כהן', {600: ['R\' Yoel Kahn']}) == ('Reb Yoel Kahn', 'hm_author')


def test_most_common_latin_tag():
    # term 587: 415 files tagged in Hebrew, 298 "Rabbi Boruch Wilhelm", 3 empty
    tags = ['הרב ברוך וילהלם'] * 415 + ['Rabbi Boruch Wilhelm'] * 298 + [''] * 3
    assert SN.name_en(None, [587], 'הרב ברוך וילהלם', {587: tags}) == ('Rabbi Boruch Wilhelm', 'id3_artist')


def test_case_variants_count_together():
    # term 548: two casings of one name, and initials that are not a name
    tags = ['Rabbi Shneur Zalman Ashkenazi'] * 8 + ['Rabbi shneur zalman ashkenazi'] * 2 + ['Rabbi S Z Ashkenazy']
    assert SN.from_tags(tags, 'הרב שניאור זלמן אשכנזי') == 'Rabbi Shneur Zalman Ashkenazi'
    tags = ['rabbi a b'] + ['Rabbi Aa Bb'] * 1 + ['rabbi aa bb'] * 2
    assert SN.from_tags(tags, '') == 'rabbi aa bb'


def test_title_added_from_hebrew():
    assert SN.from_tags(['Yosef Yitzchok Belinow'], 'הרב יוסף יצחק בלינוב') == 'Rabbi Yosef Yitzchok Belinow'
    assert SN.from_tags(['Yosef Yitzchok Belinow'], "ר' יוסף יצחק בלינוב") == 'Yosef Yitzchok Belinow'
    assert SN.from_tags(["R' Moshe Levin"], 'הרב משה לוין') == "R' Moshe Levin"


def test_unusable_tags():
    assert not SN.usable("R' Y Y/Kuperman")
    assert not SN.usable('Rabbi S Z Ashkenazy')
    assert not SN.usable('הרב ברוך וילהלם')
    assert not SN.usable('  ')
    assert not SN.usable('Heichal Menachem - (718) 633-7979 ש')
    assert SN.usable("R' Yoel Kahn") and SN.usable('Rabbi Adin Even-Yisrael')
    assert SN.name_en(None, [843], 'הרב יעקב יוסף קופרמאן', {843: ["R' Y Y/Kuperman"] * 2}) == (None, None)
    assert SN.name_en(None, [759], 'הרב שמואל רסקין', {}) == (None, None)


def test_ties_are_deterministic():
    assert SN.from_tags(['Rabbi B Name', 'Rabbi Bb Name', 'Rabbi Aa Name'], '') == 'Rabbi Aa Name'


if __name__ == '__main__':
    n = 0
    for k, f in sorted(globals().items()):
        if k.startswith('test_') and callable(f):
            f()
            n += 1
    print(f'test_speaker_names: {n} tests passed')
