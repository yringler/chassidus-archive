"""Tests for dates.py (gap 1: when each class was given). python3 -I scripts/test_dates.py"""
import datetime
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dates as D  # noqa: E402


def hm(speaker, title='', cal=None):
    return {'src': 'hm', 'speaker_id': speaker, 'title': title, 'cal': cal or []}


def oz(title, speaker=82):
    return {'src': 'otzer', 'speaker_id': speaker, 'title': title, 'cal': []}


def test_calendar():
    for (y, m, d), iso in [((5785, 1, 1), '2024-10-03'), ((5785, 7, 15), '2025-04-13'), ((5754, 10, 3), '1994-06-12'),
                           ((5784, 13, 14), '2024-02-23'), ((5784, 6, 14), '2024-03-24'),
                           ((5741, 13, 14), '1981-02-18'), ((5730, 1, 6), '1969-09-18'),
                           ((5784, 4, 14), '2023-12-26'), ((5785, 9, 28), '2025-06-24')]:
        assert D.to_gregorian(y, m, d).isoformat() == iso, (y, m, d, D.to_gregorian(y, m, d))
    assert D.to_gregorian(5785, 13, 1) is None          # no Adar I in a common year
    assert D.to_gregorian(5785, 4, 30) is None          # Tevet has 29 days
    assert D.hebrew_year_of(datetime.date(2024, 10, 2)) == 5784
    assert D.hebrew_year_of(datetime.date(2024, 10, 3)) == 5785
    assert D.is_leap(5784) and not D.is_leap(5785)


def test_hm_year_after_speaker():
    f = D.hm_year_after_speaker
    assert f('01-bachodesh_hashlishi_5729_page_299_reb_yoel_kahn_5778_mr187-d_part_1', 'Reb Yoel Kahn') == 5778
    assert f('11-Vayigash - Vayelaket Yosef - page 44a - Reb Fishel Oster - 5785 - TO184', 'Reb Fishel Oster') == 5785
    # the year before the name is the text's
    assert f('191-velo_yochol_yossef_5673_reb_leima_wilhelm_rsb068_part_191', 'Reb Leima Wilhelm') is None
    assert f('06-yom_tov_shel_rosh_hashana_5666-5668_page_1_reb_meilich_zwiebel_rsb078_part_6',
             'Reb Meilich Zwiebel') is None
    assert f('anything_5778', None) is None


def test_hm_rebbe_and_farbrengen():
    assert D.hm_rebbe_date('5739-12-06d Sicha 3', []) == (5739, 12, 6)
    assert D.hm_rebbe_date('12-14-5741_14_adar_i,_5741_krsic', []) == (5741, 13, 14)
    # leap-year Adar: the row's cal day decides, else only the year
    assert D.hm_rebbe_date('5752-06-01 Sicha', ['cal:13-01']) == (5752, 13, 1)
    assert D.hm_rebbe_date('5752-06-01 Sicha', ['cal:06-01']) == (5752, 6, 1)
    assert D.hm_rebbe_date('5752-06-01 Sicha', []) == (5752, None, None)
    assert D.hm_rebbe_date('5746-06b-14g Mamar', []) == (5746, 6, 14)
    assert D.hm_rebbe_date('5747-06b-14 Mamar', []) == (5747, None, None)      # 5747 has one Adar
    assert D.hm_farbrengen_date('19_kislev_5756_01_niggun_padah_b\'sholom_his210_part_1') == (5756, 3, 19)
    assert D.hm_farbrengen_date('succos_5775_04_reb_yosef_yitzchok_ofen_his143_part_4') == (5775, None, None)
    assert D.hm_farbrengen_date('01-sikum_5659_reb_zushe_alperovitz_5772_rsb052-d') is None


def test_late_dates():
    assert D.late_dates('הגה״ח הרב וועכטר שליט״א – ה\' סיון תשפ״ה – שיעור') == [(5785, 9, 5)]
    assert D.late_dates('הגה״ח-הרב-וועכטר-שליט״א-כ״ה-מנחם-אב-תשפ״ה-ליקוטי-שיחות') == [(5785, 11, 25)]
    assert D.late_dates('הגה״ח-הרב-וועכטר-שליט״א-ד-אדר-א׳-תשפ״ד-שיעור') == [(5784, 13, 4)]
    assert D.late_dates('וארא-לעבן-די-גאולה-הרב-פרקש-שנת-תשפד.wav') == [(5784, None, None)]
    assert D.late_dates('x2mate.com-הרב-וועכטר-שליט_א-י_א-שבט-תשפ_ד-ליקוטי')[0][0] == 5784
    assert D.late_dates("פרשת ויקהל – בענין ששת ימים תעשה מלאכה") == []        # not written as a year
    assert D.late_dates('ספר המאמרים מלוקט ד"ה זה היום תשמ"א') == []            # 5741 is a text year
    assert D.late_dates('Reb Fishel Oster - 5785 - TO184') == [(5785, None, None)]


def test_stated_and_fill():
    st = D.stated(hm(87, cal=['cal:12-06']), file_name='5739-12-06d Sicha 3', author_name='The Rebbe')
    assert st == (5739, 12, 6, 'hm_filename_date')
    # the leading date of another speaker's file is the text's date (Reb Gershon Avtzon on a sicha)
    assert D.stated(hm(88), file_name='5716-11-10a_sichos_related_to_women_10_shevat,_5716_sicha_9_reb_gershon_avtzon_skwo',
                    author_name='Reb Gershon Avtzon') is None
    assert D.stated(hm(215, 'כה סיון תשפ"ז'), file_name='5787-03-25', author_name='Sicha Yomi') is None
    assert D.stated(oz('הגה״ח הרב וועכטר שליט״א – י״ד טבת תשפ״ד – שיעור'), url_name='x.mp3') == (5784, 4, 14, 'title_date')
    r = {}
    assert D.fill(r, (5784, 4, 14, 'title_date'), ('2024-03-03', 'otzer_upload'))
    assert r['recorded_date'] == '2023-12-26' and r['recorded_cal'] == 'cal:04-14' and r['date_precision'] == 'day'
    assert r['taught_year'] == 5784 and r['date_ceiling_method'] == 'otzer_upload'
    r = {}
    assert not D.fill(r, (5786, None, None, 'filename_year'), ('2024-06-03', 'hm_file_modified'))   # after the ceiling
    r = {}
    assert D.fill(r, (5786, 4, 24, 'hm_filename_farbrengen'), ('2026-01-12', 'hm_file_modified'))   # evening grace
    assert r['recorded_date'] == '2026-01-13'
    assert D._min_ceiling([('2013-04-01', 'otzer_upload'), ('2006', 'id3_year'), (None, 'hm_file_modified')]) == \
        ('2006', 'id3_year')


if __name__ == '__main__':
    n = 0
    for k, v in sorted(globals().items()):
        if k.startswith('test_'):
            v()
            n += 1
    print(f'test_dates: {n} tests OK')
