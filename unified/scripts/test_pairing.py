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


class LongPick(unittest.TestCase):                  # hm_long_offset (2026-12-21)
    def test_lone_in_band(self):                     # Reb Noson Tanya ch. 1 part 2: otzer 1009312 / HM 5959, +12 s
        self.assertEqual(P.long_pick([(12.0, 5959, ('f', 5959))]), (12.0, 5959, ('f', 5959)))
        self.assertIsNotNone(P.long_pick([(7.0, 1, ('f', 1))]))     # R' Landau's Tanya (owner: pair them)
        self.assertIsNotNone(P.long_pick([(15.0, 1, ('f', 1))]))    # Gopin's חייב אינש part 1
        self.assertIsNotNone(P.long_pick([(4.5, 1, ('f', 1))]))

    def test_outside_band(self):                     # +3 s is title_part's; +17 s (Reb Meilich's edits) is no one's here
        self.assertIsNone(P.long_pick([(3.0, 1, ('f', 1))]))
        self.assertIsNone(P.long_pick([(17.0, 1, ('f', 1))]))
        self.assertIsNone(P.long_pick([]))

    def test_another_recording_agrees(self):         # a second title-agreeing recording anywhere in the search: none
        self.assertIsNone(P.long_pick([(12.0, 1, ('f', 1)), (2.0, 2, ('f', 2))]))
        self.assertIsNone(P.long_pick([(12.0, 1, ('f', 1)), (13.0, 2, ('f', 2))]))

    def test_one_recording_two_items(self):          # two HM items of one within-site cluster: the one nearer 12 s
        self.assertEqual(P.long_pick([(13.0, 7, ('f', 8)), (12.0, 7, ('f', 7))])[2][1], 7)
        self.assertIsNone(P.long_pick([(12.0, 7, ('f', 7)), (2.0, 7, ('f', 8))]))

    def test_titles_agree(self):
        f = {'qm': True, 'pm': True, 'dib': None, 'J': 1.0, 'n': 3, 'dd': -12.0}
        self.assertTrue(P.titles_agree(f, None, 5776))
        self.assertFalse(P.titles_agree(f, 5775, 5776))
        self.assertFalse(P.titles_agree(dict(f, qm=None), None, None))     # no part number on one side
        self.assertFalse(P.titles_agree(dict(f, pm=False), None, None))    # chapters contradict
        self.assertFalse(P.titles_agree(dict(f, J=0.6), None, None))       # not every word, no opening words
        self.assertTrue(P.titles_agree(dict(f, J=0.6, dib='x'), None, None))
        self.assertEqual(P.title_ok(f, None, None), None)                  # +12 s is outside title_part's window


def ev(speaker, cal, year, dur, part=None):
    return {'keys': P.event_keys(speaker, cal, year), 'dur': dur, 'part': part}


class EventParts(unittest.TestCase):                # event_parts (2026-12-21), Reb Noson Gurary (47) examples
    def test_keys(self):
        self.assertEqual(P.event_keys(47, ['cal:12', 'cal:12-18'], 5777), [(47, 'cal:12-18', 5777)])
        self.assertEqual(P.event_keys(47, ['cal:01-01', 'cal:12-18'], '5781'),
                         [(47, 'cal:01-01', 5781), (47, 'cal:12-18', 5781)])
        self.assertEqual(P.event_keys(None, ['cal:12-18'], 5777), [])
        self.assertEqual(P.event_keys(47, ['cal:12-18'], None), [])
        self.assertEqual(P.event_keys(47, ['cal:shabbos_shuva'], 5777), [])

    def test_whole_and_parts(self):                  # 18 Elul 5777: c-8n9 8,847 s = HM 12333-12335 (8,873 s)
        hm = {12333: ev(47, ['cal:12', 'cal:12-18'], 5777, 2844, 1), 12334: ev(47, ['cal:12-18'], 5777, 2034, 2),
              12335: ev(47, ['cal:12-18'], 5777, 3995, 3)}
        got = P.event_pairs({11205: ev(47, ['cal:12-18'], 5777, 8847)}, hm)
        self.assertEqual(got[11205]['targets'], [12333, 12334, 12335])
        self.assertEqual(got[11205]['target'], 12335)                # the part it overlaps most
        self.assertEqual(got[11205]['diff_s'], 26)
        self.assertEqual(got[11205]['copies'], 1)

    def test_parts_cut_differently(self):            # 19 Kislev 5776: chasidut parts 1-2 = HM #2-#3, 8,905 / 8,915 s
        c = {9038: ev(47, ['cal:03-19'], 5776, 4003, 1), 9041: ev(47, ['cal:03-19'], 5776, 4902, 2)}
        hm = {13011: ev(47, ['cal:03-19'], 5776, 4228, 2), 13012: ev(47, ['cal:03-19'], 5776, 4687, 3)}
        got = P.event_pairs(c, hm)
        self.assertEqual({k: g['target'] for k, g in got.items()}, {9038: 13011, 9041: 13012})

    def test_lengths_differ(self):                   # Lag BaOmer 5777: c-89l 7,780 s, HM parts 11,763 s; Klyne 10.7%
        hm = {12029: ev(47, ['cal:08-18'], 5777, 3153, 1), 12030: ev(47, ['cal:08-18'], 5777, 4784, 2),
              12031: ev(47, ['cal:08-18'], 5777, 3826, 3)}
        self.assertEqual(P.event_pairs({10713: ev(47, ['cal:08-18'], 5777, 7780)}, hm), {})
        # the tolerance's edge: 5% of the larger sum (another year: 5777 is an owner-open event)
        hm2 = {k: dict(v, keys=[(47, 'cal:08-18', 5778)]) for k, v in hm.items()}
        self.assertTrue(P.event_pairs({1: ev(47, ['cal:08-18'], 5778, 11763 * 0.951)}, hm2))
        notes = []
        self.assertFalse(P.event_pairs({1: ev(47, ['cal:08-18'], 5778, 11763 * 0.949)}, hm2, notes=notes))
        self.assertEqual([n['why'] for n in notes], ['near'])        # 5-10%: listed, to settle later
        notes = []
        P.event_pairs({1: ev(47, ['cal:08-18'], 5778, 11763 * 0.85)}, hm2, notes=notes)
        self.assertEqual(notes, [])                                   # beyond 10%: not listed

    def test_owner_open(self):                       # Lag BaOmer 5777 is never paired, always listed
        hm = {12029: ev(47, ['cal:08-18'], 5777, 3153, 1)}
        notes = []
        self.assertEqual(P.event_pairs({10713: ev(47, ['cal:08-18'], 5777, 3153)}, hm, notes=notes), {})
        self.assertEqual((notes[0]['why'], notes[0]['copies'], notes[0]['targets']), ('owner_open', [10713], [12029]))

    def test_other_speaker_day_or_year(self):
        hm = {1: ev(47, ['cal:12-18'], 5777, 3000), 2: ev(47, ['cal:12-18'], 5777, 3000)}
        for q in (ev(48, ['cal:12-18'], 5777, 6000), ev(47, ['cal:12-19'], 5777, 6000),
                  ev(47, ['cal:12-18'], 5778, 6000)):
            self.assertEqual(P.event_pairs({9: q}, hm), {})

    def test_two_days(self):                         # y-47r: 18 Elul and Rosh Hashana 5781; HM has 18 Elul only
        hm = {12314: ev(47, ['cal:12-18'], 5781, 2801, 1), 12315: ev(47, ['cal:12-18'], 5781, 5134, 2)}
        got = P.event_pairs({5463: ev(47, ['cal:01-01', 'cal:12-18'], 5781, 7820)}, hm)
        self.assertEqual(got[5463]['target'], 12315)

    def test_same_group_under_two_keys(self):        # Yud-Beis and Yud-Gimmel Tammuz on both sides: one group
        hm = {1: ev(41, ['cal:10-12', 'cal:10-13'], 5773, 4463, 1), 2: ev(41, ['cal:10-12', 'cal:10-13'], 5773, 4725, 2)}
        got = P.event_pairs({9: ev(41, ['cal:10-12', 'cal:10-13'], 5773, 9283)}, hm)
        self.assertEqual(got[9]['targets'], [1, 2])

    def test_ambiguous(self):                        # a target met with two different copy sets that both fit: none
        hm = {1: ev(5, ['cal:01-01', 'cal:01-02'], 5780, 6000)}
        got = P.event_pairs({8: ev(5, ['cal:01-01'], 5780, 6000), 9: ev(5, ['cal:01-02'], 5780, 6000)}, hm)
        self.assertEqual(got, {})

    def test_apart(self):                            # an audio check found the pair different (hm_pass, audio_pass; Lag BaOmer 5773's lengths, another year)
        hm = {12056: ev(8, ['cal:08-18'], 5772, 4517, 1), 12057: ev(8, ['cal:08-18'], 5772, 4480, 2)}
        c = {5579: ev(8, ['cal:08-18'], 5772, 4139, 2), 5580: ev(8, ['cal:08-18'], 5772, 4490, 1)}
        self.assertTrue(P.event_pairs(c, hm, tol=0.05))
        self.assertEqual(P.event_pairs(c, hm, apart={(5580, 12057)}), {})
        self.assertEqual(P.event_pairs(c, hm, apart={5579}), {})

    def test_assign_order(self):                     # parts in part order, then id; spans scaled to one total
        q = {'a': {'dur': 100, 'part': 2}, 'b': {'dur': 100, 'part': 1}}
        p = {'x': {'dur': 30, 'part': None}, 'y': {'dur': 70, 'part': None}}
        self.assertEqual(P.assign_parts(['a', 'b'], ['x', 'y'], q, p), {'b': 'x', 'a': 'y'})


class EventAudio(unittest.TestCase):                 # event_pairs(audio=), owner 2026-12-22: audio over metadata
    hm = {12029: ev(47, ['cal:08-18'], 5777, 3153, 1), 12030: ev(47, ['cal:08-18'], 5777, 4784, 2),
          12031: ev(47, ['cal:08-18'], 5777, 3826, 3)}
    key = frozenset({10713})
    T = frozenset({12029, 12030, 12031})

    def c(self, dur=7780):
        return {10713: ev(47, ['cal:08-18'], 5777, dur)}

    def test_same_over_lengths_and_open(self):       # 34% apart and owner-open, but the audio says same
        out = P.event_pairs(self.c(), self.hm, audio={self.key: [{'verdict': 'same', 'target_of': {10713: 12030}, 'targets': self.T, 'met': self.T}]})
        self.assertEqual((out[10713]['method'], out[10713]['target']), ('event_audio', 12030))

    def test_partial_takes_covered_copies(self):     # c-89l is HM #1 + #2: covered, so paired
        notes = []
        out = P.event_pairs(self.c(), self.hm, notes=notes,
                            audio={self.key: [{'verdict': 'partial', 'take': {10713}, 'fuller': 'target',
                                              'targets': self.T, 'met': frozenset({12029, 12030})}]})
        self.assertEqual((out[10713]['method'], out[10713]['targets']), ('event_audio', [12029, 12030]))
        self.assertEqual(notes, [])

    def test_copy_joins_what_its_audio_met(self):     # c-4oh = HM 12462-12463; c-4on holds more than 12464
        hm = {12462: ev(8, ['cal:01-15'], 5774, 3444, 1), 12463: ev(8, ['cal:01-15'], 5774, 2680, 2),
              12464: ev(8, ['cal:01-15'], 5774, 4126, 3)}
        c = {1: ev(8, ['cal:01-15'], 5774, 5416, 1), 2: ev(8, ['cal:01-15'], 5774, 5365, 2)}
        notes = []
        out = P.event_pairs(c, hm, notes=notes, audio={frozenset({1, 2}): [{
            'verdict': 'partial', 'take': {1}, 'fuller': 'copy', 'targets': frozenset(hm), 'met': frozenset(hm),
            'copy_met': {1: frozenset({12462, 12463}), 2: frozenset({12464})}}]})
        self.assertEqual(list(out), [1])
        self.assertEqual(out[1]['targets'], [12462, 12463])
        self.assertEqual((notes[0]['why'], notes[0]['copies']), ('audio_partial_copy_fuller', [2]))

    def test_check_applies_to_fewer_targets(self):   # y-hw = HM #3, after c-89l took #1 + #2 elsewhere
        hm = {12031: self.hm[12031]}
        out = P.event_pairs(self.c(3883), hm, audio={self.key: [{'verdict': 'partial', 'take': {10713},
                                                                  'fuller': 'target', 'targets': self.T,
                                                                  'met': frozenset({12031})}]})
        self.assertEqual((out[10713]['method'], out[10713]['targets']), ('event_audio', [12031]))
        self.assertEqual(P.event_pairs(self.c(3883), {12030: self.hm[12030]}, audio={self.key: [
            {'verdict': 'partial', 'take': {10713}, 'fuller': 'target', 'targets': self.T,
             'met': frozenset({12031})}]}), {})                       # the audio never met #2: no pair

    def test_partial_copy_fuller(self):              # the copy holds more: not hidden, listed for the owner
        notes = []
        out = P.event_pairs(self.c(), self.hm, notes=notes,
                            audio={self.key: [{'verdict': 'partial', 'take': set(), 'fuller': 'copy',
                                              'targets': self.T, 'met': self.T}]})
        self.assertEqual(out, {})
        self.assertEqual([n['why'] for n in notes], ['audio_partial_copy_fuller'])

    def test_longer_copy_is_main(self):               # c-4on holds HM 12464 whole and 20 minutes more
        hm = {12462: ev(8, ['cal:01-15'], 5774, 3444, 1), 12463: ev(8, ['cal:01-15'], 5774, 2680, 2),
              12464: ev(8, ['cal:01-15'], 5774, 4126, 3)}
        c = {1: ev(8, ['cal:01-15'], 5774, 5416, 1), 2: ev(8, ['cal:01-15'], 5774, 5365, 2)}
        au = {'verdict': 'partial', 'take': {1}, 'fuller': 'copy', 'targets': frozenset(hm), 'met': frozenset(hm),
              'copy_met': {1: frozenset({12462, 12463}), 2: frozenset({12464})},
              'longer': {2: {'targets': frozenset({12464}), 'extra': [[0, 154], [4289, 5365]]}}}
        notes = []
        out = P.event_pairs(c, hm, notes=notes, audio={frozenset({1, 2}): [au]})
        self.assertEqual((out[2]['method'], out[2]['main'], out[2]['targets']), (P.LONGER, True, [12464]))
        self.assertEqual((out[1]['method'], out[1]['main'], out[1]['targets']), ('event_audio', False, [12462, 12463]))
        self.assertEqual([(n['why'], n['copies'], n['targets'], n['extra']) for n in notes],
                         [('extra_audio', [2], [12464], [[0, 154], [4289, 5365]])])
        self.assertEqual(P.settle_note(notes[0], 'hm', str, str, out)['extra'], [[0, 154], [4289, 5365]])

    def test_longer_in_an_unclear_group(self):        # its other parts stay as they are: no part disappears
        hm = {12462: ev(8, ['cal:01-15'], 5774, 3444, 1), 12464: ev(8, ['cal:01-15'], 5774, 4126, 3)}
        c = {2: ev(8, ['cal:01-15'], 5774, 5365, 2)}
        out = P.event_pairs(c, hm, audio={frozenset({2}): [{
            'verdict': 'unclear', 'take': set(), 'fuller': '', 'targets': frozenset(hm), 'met': frozenset({12464}),
            'longer': {2: {'targets': frozenset({12464}), 'extra': [[4289, 5365]]}}}]})
        self.assertEqual(out[2]['targets'], [12464])

    def test_both_sides_extra_changes_nothing(self):  # a copy whose check gives no `longer`: listed, not paired
        notes = []
        out = P.event_pairs(self.c(), self.hm, notes=notes, audio={self.key: [{
            'verdict': 'partial', 'take': set(), 'fuller': 'copy', 'targets': self.T, 'met': self.T, 'longer': {}}]})
        self.assertEqual((out, notes[0]['why']), ({}, 'audio_partial_copy_fuller'))

    def test_hole_in_the_parts(self):                 # HM's #5 is another speaker's; the video holds #3 to #6
        hm = {12193: ev(120, ['cal:10-03'], 5781, 3962, 3), 12194: ev(120, ['cal:10-03'], 5781, 1463, 4),
              12196: ev(120, ['cal:10-03'], 5781, 2235, 6)}
        c = {3685: ev(120, ['cal:10-03'], 5781, 8130)}
        T = frozenset(hm)
        out = P.event_pairs(c, hm, audio={frozenset(c): [
            {'verdict': 'partial', 'take': set(), 'fuller': 'copy', 'targets': T, 'met': T},
            {'verdict': 'same', 'take': {3685}, 'targets': T | {12195}, 'met': T | {12195}, 'gap': frozenset({12195})}]})
        self.assertEqual((out[3685]['method'], out[3685]['targets']), ('event_audio', [12193, 12194, 12195, 12196]))

    def test_day_notes(self):                         # far apart in length and never checked: listed only when asked
        c = self.c(20000)
        for ask, want in ((False, []), (True, ['event_day'])):
            notes = []
            c2 = {10713: ev(47, ['cal:08-18'], 5778, 20000)}
            hm = {k: dict(v, keys=[(47, 'cal:08-18', 5778)]) for k, v in self.hm.items()}
            self.assertEqual(P.event_pairs(c2, hm, notes=notes, day_notes=ask), {})
            self.assertEqual([n['why'] for n in notes], want)

    def test_different_unpairs(self):                # within 5%, but the audio says not the same recording
        hm = {k: dict(v, keys=[(47, 'cal:08-18', 5778)]) for k, v in self.hm.items()}
        c = {10713: ev(47, ['cal:08-18'], 5778, 11700)}
        self.assertTrue(P.event_pairs(c, hm))
        notes = []
        self.assertEqual(P.event_pairs(c, hm, notes=notes, audio={self.key: [{'verdict': 'different', 'targets': self.T, 'met': frozenset()}]}), {})
        self.assertEqual((notes[0]['why'], notes[0]['audio']), ('audio_different', 'different'))

    def test_unclear_covered_copies(self):           # a copy covered whole is paired whatever the rest of the group is
        notes = []
        k = sorted(self.c())[0]
        t = sorted(self.T)[0]
        out = P.event_pairs(self.c(), self.hm, notes=notes, audio={self.key: [{
            'verdict': 'unclear', 'targets': self.T, 'take': {k}, 'met': frozenset({t}), 'copy_met': {k: frozenset({t})}}]})
        self.assertEqual(set(out), {k})
        self.assertEqual((out[k]['method'], out[k]['targets']), ('event_audio', [t]))

    def test_unclear_changes_nothing(self):          # paired stays paired (flagged), open stays open
        hm = {k: dict(v, keys=[(47, 'cal:08-18', 5778)]) for k, v in self.hm.items()}
        c = {10713: ev(47, ['cal:08-18'], 5778, 11700)}
        notes = []
        out = P.event_pairs(c, hm, notes=notes, audio={self.key: [{'verdict': 'unclear', 'targets': self.T, 'met': frozenset()}]})
        self.assertEqual(out[10713]['method'], 'event_parts')
        self.assertEqual([n['why'] for n in notes], ['audio_unclear'])
        notes = []
        self.assertEqual(P.event_pairs(self.c(), self.hm, notes=notes, audio={self.key: [{'verdict': 'unclear', 'targets': self.T, 'met': frozenset()}]}), {})
        self.assertEqual([n['why'] for n in notes], ['owner_open'])


if __name__ == '__main__':
    unittest.main()
