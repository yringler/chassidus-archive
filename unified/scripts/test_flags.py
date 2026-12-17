"""Tests for the file-name name table of flags.py (hm_filename_names_other_speaker). Run: python3 -I scripts/test_flags.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import flags  # noqa: E402


def item(i, author, fn):
    return {'id': i, 'author_id': author, 'file_name': fn}


def test_runs():
    assert flags.name_runs('01-podo_besholom_5726_page_116_reb_moshe_gourarie_mr504_part_1') == [('moshe', 'gourarie')]
    assert flags.name_runs('47-reeh - page 19a - reb fishel oster - 5785 - lt265') == [('fishel', 'oster')]
    assert flags.name_runs('chapter_1,_mishna_17_--_rabbi_sholom_charitonow_--_pirkei_avos') == \
        [('sholom', 'charitonow', 'pirkei', 'avos')]
    assert flags.name_runs('1_av_5772_01_reb_pinye_korf_his086_part_1') == [('pinye', 'korf')]
    assert flags.name_runs('5739-12-06d sicha 3 camp emunah') == []
    assert flags.name_runs('reb_yoel_part_1') == []                      # one word is not a name


def test_table_and_lookup():
    authors = {73: {'name_en': 'Reb Moshe Eliyohu Gourarie'}, 59: {'name_en': 'Reb Shlomo Kaplan'},
               217: {'name_en': 'Reb Chaim Wolosow'}, 218: {'name_en': 'Reb Chaim Wolosow'}}
    speaker_of = {73: 73, 59: 59, 217: 217, 218: 217}
    items = [item(i, 73, f'0{i}-x_reb_moshe_gourarie_mr503_part_{i}') for i in range(1, 6)]
    items += [item(10, 59, '01-podo_reb_moshe_gourarie_mr504_part_1')]          # the stale name
    items += [item(20 + i, 59, f'0{i}-y_reb_shlomo_kaplan_5784_mr505_part_{i}') for i in range(1, 4)]
    items += [item(30 + i, 217 if i % 2 else 218, f'x_reb_chaim_wolosow_part_{i}') for i in range(1, 7)]
    t = flags.filename_names(items, authors, speaker_of)
    assert t[('moshe', 'gourarie')] == 73                         # 5 of 6 items: share 0.83
    assert t[('moshe', 'eliyohu', 'gourarie')] == 73              # from name_en
    assert t[('shlomo', 'kaplan')] == 59
    assert t[('chaim', 'wolosow')] == 217                         # the merged speaker's two author ids together
    assert flags.named_authors('01-podo_reb_moshe_gourarie_mr504_part_1', t) == [(73, 'moshe_gourarie')]
    assert flags.named_authors('a_reb_moshe_gourarie_extra_mr1_part_1', t) == [(73, 'moshe_gourarie')]  # prefix
    assert flags.named_authors('a_reb_moshe_cohen_part_1', t) == []


def test_share_threshold():
    authors = {1: {'name_en': 'X'}, 2: {'name_en': 'Y'}}
    items = [item(i, 1, f'a_reb_yosef_yitzchok_part_{i}') for i in range(3)]
    items += [item(10 + i, 2, f'b_reb_yosef_yitzchok_part_{i}') for i in range(2)]
    assert ('yosef', 'yitzchok') not in flags.filename_names(items, authors, {1: 1, 2: 2})   # 3 of 5 < 0.8


if __name__ == '__main__':
    for name, fn in list(globals().items()):
        if name.startswith('test_'):
            fn()
    print('test_flags: ok')
