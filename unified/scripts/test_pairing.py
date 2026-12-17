"""Tests of pairing.py and the cluster-tier rule in clusters.components (data gap 10).
Run: python3 -I unified/scripts/test_pairing.py"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import clusters as C  # noqa: E402
import pairing as P  # noqa: E402


def item(i, fn, dur, author=60, url=None):
    return {'id': i, 'file_name': fn, 'duration_s': dur, 'author_id': author, 'audio_url': url or f'u{i}'}


class SameName(unittest.TestCase):
    def test_reordered_words_with_code(self):
        a = item(19975, '02-noach_mayim_rabbim_page_8b_2nd_half_reb_fishel_oster_5785_to177-d', 2513)
        b = item(47606, '02-Noach - Mayim Rabbim, 2nd Half - page 8b - Reb Fishel Oster - 5785 - TO177-D', 2516)
        self.assertTrue(P.same_name(a, b))
        self.assertEqual(P.hm_same_name_edges([a, b], {}), [('hm_same_name', 19975, 47606)])

    def test_identical_name_identical_length(self):
        a = item(47769, '01-ashrei_sivchar_5716_reb_fishel_oster_mr478_part_1', 1476)
        b = item(48118, '01-ashrei_sivchar_5716_reb_fishel_oster_mr478_part_1', 1476)
        self.assertTrue(P.same_name(a, b))

    def test_page_differs(self):                    # 23a / 23b: not the same words
        a = item(20023, '07-vayetzei_vayashkeim_lavan_baboker_page_23a_reb_fishel_oster_5785_to181', 2707)
        b = item(47616, '07-Vayetzei - Vayashkeim Lavan Baboker - page 23b - Reb Fishel Oster - 5785 - TO181', 2710)
        self.assertFalse(P.same_name(a, b))

    def test_no_code(self):                         # a date permuted is the same words but no recording code
        self.assertFalse(P.same_name(item(48556, '5787-11-02', 100, 215), item(48662, '5787-02-11', 102, 215)))
        self.assertFalse(P.has_code(P.name_words('shiur_20_perek_7_3_')))
        self.assertFalse(P.has_code(P.name_words('likkutei_sichos_vol_19_page12')))

    def test_too_far_apart(self):
        a = item(1, 'x_to100', 1000)
        self.assertFalse(P.same_name(a, item(2, 'x_to100', 1006)))
        self.assertTrue(P.same_name(a, item(2, 'X - TO100', 1005)))

    def test_same_bytes_or_url_or_author(self):
        a, b = item(1, 'x_to100', 1000), item(2, 'x_to100', 1000)
        self.assertEqual(P.hm_same_name_edges([a, b], {1: 'm', 2: 'm'}), [])
        b['audio_url'] = 'u1'
        self.assertEqual(P.hm_same_name_edges([a, b], {}), [])
        self.assertEqual(P.hm_same_name_edges([a, item(2, 'x_to100', 1000, author=61)], {}), [])


class Md5Conflict(unittest.TestCase):
    def test_different_maamarim(self):              # baruch-wilhelm 1013259 / 1013273
        self.assertTrue(P.titles_conflict('תורה אור פרשת וישלח ד"ה וישלח יעקב – חלק ב\'',
                                          'תורה אור פרשת וישב ד"ה וישב יעקב – חלק ב\''))

    def test_same_or_unknown(self):
        self.assertFalse(P.titles_conflict('והניף ידו על הנהר לקוטי תורה הרב ברוך וילהלם – 3',
                                           'לקוטי תורה פרשת צו ד"ה והניף ידו על הנהר – חלק ג\''))
        self.assertFalse(P.titles_conflict('ד"ה והניף ידו – חלק ג\'', 'ד"ה והניף ידו על הנהר – חלק ג\''))


class RunsDp(unittest.TestCase):
    def test_halves(self):                          # Reb Leibel נר חנוכה: parts 1+2 = HM 1, 3+4 = HM 2, 5 = HM 3
        P_ = [2645.69, 1257.36, 2527.04, 1445.86, 2581.82]
        Q = [3906, 3976, 2585]
        self.assertEqual(P.runs_dp(P_, Q), [(0, 2, 0), (2, 2, 1), (4, 1, 2)])

    def test_skips_and_order(self):
        self.assertEqual(P.runs_dp([100, 500, 200, 300], [503, 303]), [(1, 1, 0), (3, 1, 1)])   # 100, 200 skipped
        out = P.runs_dp([100, 200, 300], [303, 999, 503])
        self.assertEqual(out, [(0, 2, 0)])          # 100+200 -> 303; 300 cannot follow into 503 (503-300 > 4.5)

    def test_window(self):
        self.assertEqual(P.runs_dp([1000, 1000], [2001]), [])          # hm - sum 1.0 < 1.5
        self.assertEqual(P.runs_dp([1000, 1000], [2003]), [(0, 2, 0)])
        self.assertEqual(P.runs_dp([500] * 4, [2003]), [])             # runs are at most 3 parts


class TitleOk(unittest.TestCase):
    def f(self, dd, qm=True, pm=None, dib=True, J=0.5, n=3):
        return {'dd': dd, 'qm': qm, 'pm': pm, 'dib': dib, 'J': J, 'n': n}

    def test_tiers(self):
        self.assertEqual(P.title_ok(self.f(11.0), 5666, 5666, 1927), 'A')      # 5741 / 5355
        self.assertEqual(P.title_ok(self.f(-3.0), None, 5666, 1927), 'A')
        self.assertEqual(P.title_ok(self.f(91.0), 5724, 5724, 2201), 'B')      # 12778 / 5200, 4.1%
        self.assertIsNone(P.title_ok(self.f(140.0), 5724, 5724, 2201))         # 6.4%
        self.assertIsNone(P.title_ok(self.f(-7.0), 5724, 5724, 2201))          # HM longer by 7 s

    def test_title(self):
        self.assertIsNone(P.title_ok(self.f(1.0, qm=False), None, None, 1800))
        self.assertIsNone(P.title_ok(self.f(1.0, qm=None), None, None, 1800))
        self.assertIsNone(P.title_ok(self.f(1.0, pm=False), None, None, 1800))
        self.assertIsNone(P.title_ok(self.f(1.0), 5731, 5711, 1800))           # באתי לגני תשל"א / תשי"א
        self.assertIsNone(P.title_ok(self.f(1.0, dib=False, J=0.67), None, None, 1800))
        self.assertEqual(P.title_ok(self.f(1.0, dib=False, J=1.0, n=3), 5725, 5725, 1848), 'A')  # בשעה שעלה משה
        self.assertIsNone(P.title_ok(self.f(1.0, dib=False, J=1.0, n=1), None, None, 1800))


class ClusterTier(unittest.TestCase):
    def test_redundant_weak_edge_keeps_tier(self):  # gopin 6053 / 1007755 / 1011250
        comps, dropped = C.components([('cross_site', 6053, 1007755), ('cross_site', 6053, 1011250),
                                       ('otzer_near', 1007755, 1011250)])
        (c,) = comps.values()
        self.assertEqual(c['tier'], 'A')
        self.assertEqual(c['members'], [6053, 1007755, 1011250])
        self.assertIn('otzer_near', c['kinds'])

    def test_joining_weak_edge_lowers_tier(self):
        comps, _ = C.components([('cross_site', 1, 1000001), ('otzer_near', 1000001, 1000002)])
        (c,) = comps.values()
        self.assertEqual(c['tier'], 'B')

    def test_part_sum_and_same_name_are_tier_a(self):
        comps, _ = C.components([('part_sum', 1032, 1001727), ('part_sum', 1032, 1001740),
                                 ('hm_same_name', 19975, 47606)])
        self.assertEqual(sorted(c['tier'] for c in comps.values()), ['A', 'A'])


def fe(dd, pm=None, qm=None, dib=False):
    return {'dd': dd, 'pm': pm, 'qm': qm, 'dib': dib, 'J': 0.0, 's': 0.0, 'n': 3}


def fac(**kw):
    return {k: kw.get(k, []) for k in ('work', 'section', 'parsha', 'piece')}


class CreditOffset(unittest.TestCase):
    # Charitonov's parsha shiurim (otzer 8843 etc.): HM credited, titles share few words, one HM item at -3 s
    def test_lone_candidate_in_window(self):
        c = [(fe(-3.0), 2689), (fe(1.0), 9)]
        of = fac(parsha=['parsha:shelach'])
        self.assertEqual(P.credit_pick(c, of, {2689: fac(parsha=['parsha:shelach'])})[1], 2689)

    def test_lone_candidate_needs_agreement(self):  # 8943 Haazinu: the one HM item at -2 s is a Chanuka maamar
        of = fac(parsha=['parsha:haazinu'])
        self.assertIsNone(P.credit_pick([(fe(-2.0), 48430)], of, {48430: fac(work=['work:sefer_hamaamarim'])}))

    def test_outside_window(self):
        d = {1: fac(parsha=['parsha:noach']), 2: fac(parsha=['parsha:noach'])}
        of = fac(parsha=['parsha:noach'])
        self.assertIsNone(P.credit_pick([(fe(-5.0), 1), (fe(-1.0), 2)], of, d))
        self.assertEqual(P.credit_pick([(fe(-4.5), 1)], of, d)[1], 1)
        self.assertEqual(P.credit_pick([(fe(-1.5), 1)], of, d)[1], 1)

    def test_lone_candidate_contradicted(self):
        self.assertIsNone(P.credit_pick([(fe(-3.0, qm=False, dib=True), 1)], None, {}))
        self.assertIsNone(P.credit_pick([(fe(-3.0, pm=False, dib=True), 1)], None, {}))
        of = fac(parsha=['parsha:bamidbar'])
        self.assertIsNone(P.credit_pick([(fe(-3.0), 1)], of, {1: fac(parsha=['parsha:ki_savo'])}))

    def test_several_parsha_decides(self):         # 8843 Bamidbar: 2684 (Bamidbar) -3, 2662 (Mishpatim) -2
        of = fac(parsha=['parsha:bamidbar'])
        ifac = {2684: fac(parsha=['parsha:bamidbar']), 2662: fac(parsha=['parsha:mishpatim'])}
        self.assertEqual(P.credit_pick([(fe(-3.0), 2684), (fe(-2.0), 2662)], of, ifac)[1], 2684)

    def test_several_none_agree(self):
        self.assertIsNone(P.credit_pick([(fe(-3.0), 1), (fe(-2.0), 2)], None, {}))

    def test_contradicted_one_keeps_it_ambiguous(self):
        # a contradicted candidate (otzer and HM number parts differently) is not dropped to make another unique
        self.assertIsNone(P.credit_pick([(fe(-3.0, qm=False, dib=True), 400), (fe(-4.0, dib=True), 47378)], None, {}))

    def test_several_two_agree(self):
        of = fac(parsha=['parsha:shemos'])
        ifac = {1: fac(parsha=['parsha:shemos']), 2: fac(parsha=['parsha:shemos'])}
        self.assertIsNone(P.credit_pick([(fe(-3.0), 1), (fe(-3.0), 2)], of, ifac))

    def test_opening_words_agree(self):
        self.assertEqual(P.credit_pick([(fe(-3.0, dib=True), 1), (fe(-2.0), 2)], None, {})[1], 1)

    def test_facets(self):
        self.assertEqual(P.facets_vs(fac(work=['work:tanya']), fac(work=['work:tanya/likkutei_amarim'])), None)
        self.assertEqual(P.facets_vs(fac(section=['sec:pirkei_avos:1']),
                                     fac(section=['sec:pirkei_avos:1', 'sec:pirkei_avos:1:17'])), 'agree')
        self.assertEqual(P.facets_vs(fac(section=['sec:pirkei_avos:1']), fac(section=['sec:pirkei_avos:12'])),
                         'contradict')
        self.assertEqual(P.facets_vs(fac(work=['work:tanya']), fac(work=['work:likkutei_torah'])), 'contradict')
        self.assertEqual(P.facets_vs(None, fac(parsha=['parsha:noach'])), None)
        self.assertEqual(P.facets_vs({'cal': ['cal:06-14']}, {'cal': ['cal:06', 'cal:06-14']}), 'agree')
        self.assertEqual(P.facets_vs({'cal': ['cal:06']}, {'cal': ['cal:06', 'cal:06-14']}), None)
        self.assertEqual(P.facets_vs({'cal': ['cal:09-06']}, {'cal': ['cal:08', 'cal:08-18']}), 'contradict')


if __name__ == '__main__':
    unittest.main()
