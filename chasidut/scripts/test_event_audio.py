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


if __name__ == '__main__':
    unittest.main()
