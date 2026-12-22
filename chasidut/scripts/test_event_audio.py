"""Tests of event_audio.py's comparison (synthetic envelopes; no network). Needs numpy: python -E test_event_audio.py"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import event_audio as E  # noqa: E402

try:
    import numpy as np
except ImportError:          # numpy may be only in the user site (python -I hides it)
    np = None


def speech(seconds, seed):
    """A loudness envelope that moves like speech: dB per FRAME_S."""
    rng = np.random.default_rng(seed)
    n = int(seconds / E.FRAME_S)
    return 50 + np.convolve(10 * rng.standard_normal(n), [0.5, 0.5], 'same')


@unittest.skipIf(np is None, 'numpy not available')
class Compare(unittest.TestCase):
    hit = 0.6

    def test_windows(self):
        w = E.windows(int(3600 / E.FRAME_S))
        self.assertEqual(w[0], (20.0, 140.0))
        self.assertTrue(all(b - a == E.WIN_S for a, b in w))
        self.assertLessEqual(w[-1][1], 3600 - E.START_S)
        self.assertGreaterEqual(len(E.windows(int(900 / E.FRAME_S))), E.MIN_WIN)
        self.assertEqual(E.windows(int(20 / E.FRAME_S)), [])

    def test_parts_against_whole(self):              # a whole evening against its two parts, cut at 1,000 s
        whole = speech(2400, 1)
        cut = int(1000 / E.FRAME_S)
        parts = {'p1': whole[:cut] + 3.0, 'p2': whole[cut:] - 2.0}      # other gain: Pearson does not mind
        s = E.search({'w': whole}, parts)['w']
        c, miss, met, offs, gap = E.file_cover(s, self.hit)
        self.assertGreaterEqual(c, 0.8)
        self.assertEqual(set(met), {'p1', 'p2'})
        self.assertAlmostEqual(offs['p2'][-1], -1000, delta=1)
        back = E.search(parts, {'w': whole})
        self.assertTrue(all(E.file_cover(back[f], self.hit)[0] >= 0.8 for f in parts))

    def test_missing_part(self):                     # the copy has parts 1-2 of 3: partial, the target fuller
        whole = speech(3600, 2)
        a = int(1200 / E.FRAME_S)
        q = {'q': whole[: 2 * a]}
        p = {'p1': whole[:a], 'p2': whole[a: 2 * a], 'p3': whole[2 * a:]}
        cq = {f: E.state(*E.file_cover(r, self.hit)[::4]) for f, r in E.search(q, p).items()}
        cp = {f: E.state(*E.file_cover(r, self.hit)[::4]) for f, r in E.search(p, q).items()}
        self.assertEqual((cq['q'], cp['p1'], cp['p3']), ('full', 'full', 'none'))
        self.assertEqual(E.judge(cq, cp), 'partial')

    def test_different(self):                        # another evening: nothing met
        q, p = {'q': speech(1800, 3)}, {'p': speech(1800, 4)}
        cq = {f: E.state(*E.file_cover(r, self.hit)[::4]) for f, r in E.search(q, p).items()}
        cp = {f: E.state(*E.file_cover(r, self.hit)[::4]) for f, r in E.search(p, q).items()}
        self.assertEqual(E.judge(cq, cp), 'different')

    def test_longer_copy(self):                      # the copy has 150 s before and 1,100 s after what the target holds
        long = speech(5400, 5)
        a, b = int(150 / E.FRAME_S), int(4300 / E.FRAME_S)
        t = E.timeline(long, {'t': long[a:b] + 2.0})
        self.assertTrue(t['ok'], t)
        self.assertEqual([[round(x, -1) for x in e] for e in t['extra']], [[0, 150], [4300, 5400]])
        self.assertEqual(t['target_extra_s'], 0)

    def test_longer_copy_cut_inside(self):           # the target was cut in the middle: the extra is there
        long = speech(4000, 6)
        i, j = int(1500 / E.FRAME_S), int(1900 / E.FRAME_S)
        t = E.timeline(long, {'t': np.concatenate([long[:i], long[j:]])})
        self.assertTrue(t['ok'], t)
        self.assertEqual(len(t['extra']), 1)
        self.assertAlmostEqual(t['extra_s'], 400, delta=5)
        self.assertAlmostEqual(t['extra'][0][0], 1500, delta=70)

    def test_both_sides_hold_extra(self):            # the copy starts later, the target ends sooner: neither is the main one
        whole = speech(5400, 7)
        t = E.timeline(whole[int(400 / E.FRAME_S):], {'t': whole[: int(4000 / E.FRAME_S)]})
        self.assertFalse(t['ok'])
        self.assertIn('longer one lacks', t['why'])
        self.assertAlmostEqual(t['target_extra_s'], 400, delta=5)

    def test_other_audio_in_the_middle(self):        # side by side, 10 minutes do not match: not plainly the same
        long, other = speech(5400, 8), speech(600, 9)
        i, j = int(1500 / E.FRAME_S), int(2100 / E.FRAME_S)
        t = E.timeline(long, {'t': np.concatenate([long[:i], other, long[j: int(4000 / E.FRAME_S)]])})
        self.assertFalse(t['ok'])
        self.assertIn('no match', t['why'])

    def test_longer_of_needs_every_target(self):     # a target met in two copies, or not covered, blocks it
        x = speech(3000, 10)
        eq, ep = {'a': x, 'b': x}, {'t': x[: int(2000 / E.FRAME_S)]}
        files = {'a': {'met': {'t': [0, 1]}}, 'b': {'met': {'t': [0, 1]}}, 't': {'met': {'a': [0, 1]}}}
        self.assertEqual(list(E.longer_of({'a': 'part'}, {'t': 'full'}, files, eq, ep)), ['a'])
        self.assertEqual(E.longer_of({'a': 'part'}, {'t': 'part'}, files, eq, ep), {})
        files['t']['met'] = {'a': [0, 1], 'b': [0, 1]}
        self.assertEqual(E.longer_of({'a': 'part', 'b': 'full'}, {'t': 'full'}, files, eq, ep), {})

    def test_judge(self):
        self.assertEqual((E.state(0.95, 420), E.state(0.95, 1020), E.state(0.4, 0), E.state(0.05, 3000),
                          E.state(None, 0)), ('full', 'part', 'part', 'none', None))
        self.assertEqual(E.judge({'a': 'full'}, {'b': 'full', 'c': 'full'}), 'same')
        self.assertEqual(E.judge({'a': 'full'}, {'b': 'full', 'c': 'none'}), 'partial')
        self.assertEqual(E.judge({'a': 'part'}, {'b': 'full'}), 'partial')
        self.assertEqual(E.judge({'a': 'part'}, {'b': 'part'}), 'unclear')
        self.assertEqual(E.judge({'a': 'none'}, {'b': 'none'}), 'different')
        self.assertEqual(E.judge({'a': None}, {'b': 'full'}), 'not_checked')

    def test_ids(self):
        self.assertEqual(E.parse_fid('c-89l'), ('chasidut', int('89l', 36)))
        self.assertEqual(E.parse_fid('y-3xb'), ('yt', int('3xb', 36)))
        self.assertEqual(E.parse_fid('12029'), ('hm', 12029))
        self.assertEqual(E.parse_fid('1004863'), ('otzer', 1004863))
        self.assertEqual(E.fid('chasidut', int('89l', 36)), 'c-89l')

    @staticmethod
    def sped(x, speed, trims=()):
        """x played `speed` times faster, with 3 s dropped at each of `trims` (s of the result)."""
        y = np.interp(np.arange(int(len(x) / speed)) * speed, np.arange(len(x)), x)
        drop = {int(t / E.FRAME_S) + k for t in trims for k in range(12)}
        return y[[i for i in range(len(y)) if i not in drop]]

    def test_elastic_parts_played_faster(self):      # y-2y3 against HM 4582-4589: parts 1.13 times faster, pauses trimmed
        smooth = np.convolve(speech(3600, 11) - 50, np.ones(8) / 8, 'same') * 4 + 50
        cut = int(2000 / E.FRAME_S)
        parts = {'p1': self.sped(smooth[:cut], 1.13, range(100, 1700, 150)), 'p2': self.sped(smooth[cut:], 1.13, (500, 900))}
        q = {'w': smooth}
        files, cq, cp, _spans = E.elastic(q, parts)
        self.assertEqual((cq, cp), ({'w': 'full'}, {'p1': 'full', 'p2': 'full'}), files)
        self.assertEqual(E.judge(cq, cp), 'same')
        self.assertAlmostEqual(files['p1']['speed']['w'], 1.14, delta=0.03)
        # another part, of another evening, is not met
        _f, cq, cp, _s = E.elastic(q, {'p1': parts['p1'], 'x': np.convolve(speech(1700, 12) - 50, np.ones(8) / 8, 'same') * 4 + 50})
        self.assertEqual(cp, {'p1': 'full', 'x': 'none'})

    def test_settled(self):
        self.assertGreater(E.settled('same', {'a': 'full'}, {'b': 'full'}), E.settled('partial', {'a': 'full'}, {'b': 'part'}))
        self.assertGreater(E.settled('unclear', {'a': 'full'}, {'b': 'part'}), E.settled('unclear', {'a': 'part'}, {'b': 'part'}))


if __name__ == '__main__':
    unittest.main()
