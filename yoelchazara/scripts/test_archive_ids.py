#!/usr/bin/env python3
"""python -I -X utf8 yoelchazara/scripts/test_archive_ids.py"""
import os, sys, unittest
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import archive_ids as A


def item(n, origin, s, title='x'):
    return {'n': n, 'origin': origin, 'duration_s': s, 'title': title}


def pair(a, b, verdict, hits=20):
    return {'a': a, 'b': b, 'verdict': verdict, 'a_hits': hits, 'b_hits': hits}


class Clusters(unittest.TestCase):
    def mains(self, items, pairs):
        return [(c['main'], c['members']) for c in A.clusters(items, pairs)[0]]

    def test_hm_leads_among_equals(self):
        I = [item(1, 'podcast', 100), item(9, 'heichal', 100)]
        self.assertEqual(self.mains(I, [pair(1, 9, 'same')]), [(9, [1, 9])])

    def test_the_longer_leads(self):
        I = [item(1, 'podcast', 200), item(2, 'gdrive', 90), item(9, 'heichal', 100)]
        self.assertEqual(self.mains(I, [pair(1, 9, 'a_holds_b'), pair(1, 2, 'a_holds_b')]), [(1, [1, 2, 9])])

    def test_a_part_joins_the_longest_that_holds_it(self):
        I = [item(1, 'podcast', 300), item(2, 'gdrive', 90), item(9, 'heichal', 200)]
        self.assertEqual(self.mains(I, [pair(1, 9, 'a_holds_b'), pair(2, 9, 'b_holds_a')]), [(1, [1, 2, 9])])

    def test_overlap_stays_apart(self):
        self.assertEqual(self.mains([item(1, 'podcast', 300), item(2, 'gdrive', 300)], [pair(1, 2, 'overlap')]), [])

    def test_old_digitization_yields(self):
        I = [item(1, 'podcast', 300, '5743 Noach (old)'), item(2, 'podcast', 290, '5743 Noach')]
        self.assertEqual(self.mains(I, [pair(1, 2, 'same')]), [(2, [1, 2])])

    def test_each_holds_the_other(self):
        I = [item(1, 'podcast', 100), item(2, 'gdrive', 100), item(3, 'gdrive', 101)]
        self.assertEqual(self.mains(I, [pair(1, 2, 'a_holds_b'), pair(2, 3, 'same'), pair(1, 3, 'b_holds_a')]), [(1, [1, 2, 3])])

    def test_all_but_whole(self):
        def o(ah, aw, ax, bh, bw, bx):
            return A.settle({'a': 1, 'b': 2, 'verdict': 'overlap', 'a_hits': ah, 'a_windows': aw, 'a_extra_s': ax, 'b_hits': bh, 'b_windows': bw, 'b_extra_s': bx})['verdict']
        self.assertEqual(o(99, 109, 240, 101, 107, 90), 'a_holds_b')        # both: the one with more of its own holds
        self.assertEqual(o(99, 109, 90, 101, 107, 240), 'b_holds_a')
        self.assertEqual(o(80, 86, 60, 80, 145, 1980), 'b_holds_a')         # a tape's side, with a noisy minute
        self.assertEqual(o(70, 87, 480, 70, 111, 1230), 'overlap')
        self.assertEqual(o(11, 50, 900, 11, 166, 4500), 'overlap')

    def test_a_video_yields_to_the_episode_that_holds_hm(self):
        I = [item(1, 'podcast', 300), item(2, 'yt', 300), item(9, 'heichal', 200)]
        P = [pair(1, 2, 'same'), pair(1, 9, 'a_holds_b')]
        self.assertEqual(self.mains(I, P), [(1, [1, 2, 9])])
        self.assertEqual(self.mains(I[:2], P[:1]), [(2, [1, 2])])


class ToSettle(unittest.TestCase):
    def test_only_what_the_file_name_alone_says(self):
        L = [{'rid': 1, 'farbrengen_method': 'hm_file_name', 'farbrengen': 'Shavuos', 'farbrengen_key': 'k'},
             {'rid': 2, 'farbrengen_method': 'audio_match', 'farbrengen': 'Noach', 'farbrengen_key': 'j'}]
        self.assertEqual(A.to_settle(L), [{'rid': 1, 'why': 'hm_file_name', 'farbrengen': 'Shavuos', 'farbrengen_key': 'k'}])


class Keys(unittest.TestCase):
    def test_keys(self):
        i = {'origin': 'gdrive', 'id': '0Bx', 'title': '17 b.wav.MP3', 'codec': 'mp3'}
        k = A.key_for(i, '', {'folder': '5743', 'tape': 17, 'name': '', 'side': 'B'}, "Re'eh", [[5743, '11-29', '', '1983-08-08']], 5743)
        self.assertEqual(k, "yoelchazara/audio/5743/11-29 Av - Re'eh/Drive 5743 tape 17 side B (0Bx).mp3")
        i = {'origin': 'podcast', 'id': 'g', 'title': '5751 Vayigash [partial]', 'codec': 'aac'}
        self.assertEqual(A.key_for(i, '', None, 'Vayigash', [], 5751), 'yoelchazara/audio/5751/Vayigash/Podcast - 5751 Vayigash [partial] (g).m4a')

    def test_year(self):
        self.assertEqual((A.heb_year(5743), A.heb_year(5750), A.heb_year(5748)), ('תשמ"ג', 'תש"נ', 'תשמ"ח'))


if __name__ == '__main__':
    unittest.main()
