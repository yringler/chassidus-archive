#!/usr/bin/env python3
"""python -I -X utf8 yoelchazara/scripts/test_rules.py"""
import os, sys, unittest
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rules as R


def pod(title, links=''):
    t = R.podcast_title(title)
    return {**t, **R.farbrengen(t['year'], t['what'], R.mafteiach(links))}


class Rules(unittest.TestCase):
    def test_calendar(self):
        self.assertEqual(R.greg(5743, '03-25'), '1982-12-11')
        self.assertEqual(R.greg(5744, '13-01'), '1984-02-04')       # Adar I
        self.assertEqual(R.greg(5744, '06-06'), '1984-03-10')       # Adar II
        self.assertEqual(R.shabbos_of(5743, ['parsha:vayeshev']), '03-25')
        self.assertEqual(R.shabbos_of(5746, ['parsha:nitzavim']), '12-23')

    def test_links(self):
        self.assertEqual(R.mafteiach('https://www.mafteiach.app/all/5746-01-22https://x mafteiach.app/all/5746-01-14b'), [(5746, '01-14', 'b'), (5746, '01-22', '')])
        self.assertEqual(R.mafteiach('mafteiach.app/all/5744-06a-01 mafteiach.app/all/5746-06B-18'), [(5744, '13-01', ''), (5746, '06-18', '')])
        self.assertEqual(R.mafteiach('mafteiach.app/all/by_year/5740'), [])

    def test_podcast(self):
        r = pod('5743 Vayeishev', 'mafteiach.app/all/5743-03-25')
        self.assertEqual((r['year'], r['parsha'], r['days'], r['date_method']), (5743, ['parsha:vayeshev'], [[5743, '03-25', '']], 'source_link'))
        self.assertEqual(r['cal'], ['cal:03'])
        r = pod('5747 Behar-Bechukosai Beginning [mostly inaudible]')
        self.assertEqual((r['parsha'], r['marks'], r['days'], r['date_method']), (['parsha:behar', 'parsha:bechukosai'], ['mostly_inaudible'], [[5747, '08-24', '']], 'parsha_shabbos'))
        r = pod('5740 Shavuos; Nasso', 'mafteiach.app/all/5740-09-07 mafteiach.app/all/5740-09-09')
        self.assertEqual((r['parsha'], r['cal'], len(r['days'])), (['parsha:naso'], ['cal:09-06', 'cal:09'], 2))
        self.assertEqual(pod('5748 Mishpatim (b)')['part'], 2)
        self.assertIsNone(pod('5745 Rosh Hashana; Haazinu (1, 2)')['part'])
        self.assertEqual(pod('5742 Noach (old)')['marks'], ['old'])
        self.assertEqual(pod('5743 First Night of Sukkos - Sicha to Guests')['cal'], ['cal:01-15'])
        self.assertEqual(pod('Chazara - Bosi Legani 5745')['year'], 5745)

    def test_link_slips(self):
        r = pod('5747 Shemos', 'mafteiach.app/all/5747-04-26')          # a Tuesday
        self.assertEqual((r['days'], r['date_method']), ([[5747, '04-23', '']], 'parsha_shabbos_over_link'))
        r = pod('5745 Beshalach', 'mafteiach.app/all/5745-05-10')       # Yud Shvat itself: kept
        self.assertEqual((r['days'], r['date_method'], r['cal']), ([[5745, '05-10', '']], 'source_link', ['cal:05-10', 'cal:05']))

    def test_unknown_name_stops(self):
        with self.assertRaises(ValueError):
            R.podcast_title('5743 Something New')

    def test_notes(self):
        n = R.tape_notes('1;bo\r\n2;2;vayashev\r\n19noach 1-2\r\n14;korach15;nitzavim vayelach\r\n1313;mikatz\r\n12;13;3tishray;matos masay\r\n12;shminy 3-4')
        self.assertEqual(n[2], ('vayashev', []))
        self.assertEqual(n[19], ('noach', [1, 2]))
        self.assertEqual((n[14][0], n[15][0]), ('korach', 'nitzavim vayelach'))
        self.assertEqual(n[13][0], '3tishray;matos masay')
        self.assertEqual(n[12], ('shminy', [3, 4]))
        self.assertEqual(R.tape_notes('2;28;shivat')[2][0], '28 shivat')
        self.assertEqual([s for s, _ in R.note_occasions('r"h vs"t', 5744)], ['cal:01-01', 'parsha:haazinu'])
        self.assertEqual(R.note_occasions('2 adar', 5748), [('cal:13-02', ['13-02'])])

    def test_tape_names(self):
        self.assertEqual(R.tape_name('5743/17 b.wav.MP3'), {'folder': '5743', 'tape': 17, 'name': '', 'side': 'B'})
        self.assertEqual(R.tape_name('5742/Noachr b.wav.MP3'), {'folder': '5742', 'tape': None, 'name': 'Noach', 'side': 'B'})
        self.assertEqual(R.tape_name('5743/16 .wav.MP3')['tape'], 16)

    def test_hebrew(self):
        self.assertEqual(R.hebrew_title('במדבר — קרח 2'), [('parsha:korach', [])])
        self.assertEqual([s for s, _ in R.hebrew_title('ויקרא - החודש')], ['parsha:vayikra', 'cal:parshas_hachodesh'])


class HmFile(unittest.TestCase):
    def test_names(self):
        for name, year, day, parsha, how in (
                ('40-5744_chazora_balak_5744_the_disagreement', 5744, '10-07', ['parsha:balak'], 'parsha_shabbos'),
                ('42-5746_chazora_matos+_5746_matos_and_masei', 5746, '10-26', ['parsha:matos', 'parsha:masei'], 'parsha_shabbos'),
                ('03-06-5745_chazora_shavuos_5745_what', 5745, '09-07', [], 'occasion_day'),
                ('04-24-5745_chazora_24_tamuz,_5745_the', 5745, '10-24', ['parsha:pinchas'], 'hm_file_date'),
                ('01-05-5743 - Chazora - Parshas Vayikra, 5743 - CHA080', 5743, '07-05', ['parsha:vayikra'], 'hm_file_date'),
                ('12-18-5746 - Chazora - Shabbos after Purim, Parshas Para, Parshas Tzav, 5746 - CHA143', 5746, '06-18', ['parsha:tzav'], 'hm_file_date'),
                ('06-16-5746 - Chazora -Shabbos before 18 Elul, Parshas Ki Seitzei, 5745 - CHA204', 5745, '12-14', ['parsha:ki_seitzei'], 'parsha_shabbos')):
            f = R.hm_file(name, year)
            self.assertEqual(([d[1] for d in f['days']], f['parsha'], f['date_method']), ([day], parsha, how), name)
        self.assertIsNone(R.hm_file('19_kislev_5756_01_reb_yoel_kahn_his210_part_1', 5756))


if __name__ == '__main__':
    unittest.main()
