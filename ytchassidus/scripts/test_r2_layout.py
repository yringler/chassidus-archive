"""Tests of the R2 layout (r2_layout.py), the committed map data/r2_layout/ and the move (r2_move.py).

    python -X utf8 ytchassidus/scripts/test_r2_layout.py [--rebuild]    # --rebuild also reruns the build (minutes)
"""
import collections
import hashlib
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import audio_pass as AP  # noqa: E402
import r2_layout as L  # noqa: E402
import r2_move as M  # noqa: E402
import shards  # noqa: E402

REBUILD = '--rebuild' in sys.argv
rd = lambda *p: shards.read_shards(os.path.join(L.MONO, *p))  # noqa: E731


class FakeS3:
    """R2 with the calls r2_move uses: {key: [body, metadata, content type, cache control, disposition]}."""

    def __init__(self, objects):
        self.o = {k: [b, dict(sha256=hashlib.sha256(b).hexdigest()), 'audio/mpeg', 'c', None] for k, b in objects.items()}
        self.puts = {}

    def head_object(self, Bucket, Key):
        from botocore.exceptions import ClientError
        if Key not in self.o:
            raise ClientError({'Error': {'Code': '404'}}, 'HeadObject')
        b, md, ct, cc, _ = self.o[Key]
        return {'ContentLength': len(b), 'ETag': f'"{hashlib.md5(b).hexdigest()}"', 'Metadata': md, 'ContentType': ct,
                'CacheControl': cc}

    def list_objects_v2(self, Bucket, Prefix, **kw):
        return {'Contents': [{'Key': k, 'Size': len(v[0])} for k, v in sorted(self.o.items()) if k.startswith(Prefix)]}

    def copy_object(self, Bucket, Key, CopySource, Metadata, ContentType, CacheControl, ContentDisposition, **kw):
        self.o[Key] = [self.o[CopySource['Key']][0], Metadata, ContentType, CacheControl, ContentDisposition]

    def delete_object(self, Bucket, Key):
        del self.o[Key]

    def get_object(self, Bucket, Key):
        from botocore.exceptions import ClientError
        raise ClientError({'Error': {'Code': 'NoSuchKey'}}, 'GetObject')

    def put_object(self, Bucket, Key, Body, **kw):
        self.puts[Key] = Body
        return {}


class Committed(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = rd('ytchassidus', 'data', 'r2_layout')

    def test_valid_unique_complete(self):
        up = {r['n']: r for r in rd('ytchassidus', 'data', 'audio_pass') if r['state'] == 'uploaded'}
        L.check_rows(self.rows, set(up))
        self.assertEqual({r['n']: r['video_id'] for r in self.rows if r['n'] in up}, {n: r['video_id'] for n, r in up.items()})
        self.assertEqual(shards.verify(L.LAYOUT_DIR), [])
        self.assertTrue(all(len(r['r2_key'].encode()) < 1024 for r in self.rows))

    def test_same_names_as_chasidut(self):
        """One teacher and one sefer have one folder name in both sources."""
        cl = {r['key']: r for r in rd('chasidut', 'data', 'r2_layout')}
        ids = {r['key']: r for r in rd('chasidut', 'data', 'archive_ids')}
        yt = {r['key']: r for r in rd('ytchassidus', 'data', 'archive_ids')}
        spk, work = (collections.defaultdict(collections.Counter) for _ in range(2))
        for k, r in cl.items():
            if r['speaker_method'] == 'speaker_name_en' and ids[k]['unified_speaker_id']:
                spk[ids[k]['unified_speaker_id']][r['speaker_folder']] += 1
            if r['work_method'] == 'work_label':
                work[tuple(sorted(ids[k]['work']))][r['work_folder']] += 1
        n = 0
        for r in self.rows:
            y = yt[r['n']]
            top = spk.get(y['unified_speaker_id'], collections.Counter()).most_common(1)
            if r['speaker_method'] == 'speaker_name_en' and top and top[0][1] >= 5:
                self.assertEqual(r['speaker_folder'], top[0][0])
                n += 1
            top = work.get(tuple(sorted(y['work'])), collections.Counter()).most_common(1)
            if r['work_method'] == 'work_label' and top and top[0][1] >= 5:
                self.assertEqual(r['work_folder'], top[0][0])
        self.assertGreater(n, 5000)

    @unittest.skipUnless(REBUILD, 'needs --rebuild')
    def test_stable(self):
        old = {r['n']: r for r in self.rows}
        rows, _, new = L.build(write=False)
        self.assertEqual((rows, new), (self.rows, 0))
        gone = dict(list(old.items())[:-20])         # the last 20 as if new: the other keys do not move
        rows, _, new = L.build(write=False, existing=gone)
        self.assertEqual(new, 20)
        self.assertEqual({r['n']: r for r in rows if r['n'] in gone}, gone)


class Rules(unittest.TestCase):
    def test_ids_kept_exact(self):
        for vid in ('-abc_DEF-1_', 'aBcDeFgHiJ-'):
            self.assertTrue(L.VIDEO_ID.fullmatch(vid))
        self.assertTrue(L.WINDOWS_RESERVED.fullmatch('CON') and L.WINDOWS_RESERVED.fullmatch('nul.mp3'))
        self.assertFalse(L.WINDOWS_RESERVED.fullmatch('Conclusion'))


class Move(unittest.TestCase):
    def setUp(self):
        self.body = {n: f'audio {n}'.encode() for n in (1, 2, 3)}
        self.rows = [dict.fromkeys(AP.COLS) | {
            'n': n, 'video_id': f'vid{n:08d}', 'state': 'uploaded', 'r2_key': f'{AP.STAGING}vid{n:08d}.mp3', 'bytes': len(b),
            'sha256': hashlib.sha256(b).hexdigest(), 'md5': hashlib.md5(b).hexdigest(), 'updated': '2026-01-01T00:00:00Z'}
            for n, b in self.body.items()]
        lay = [{'n': n, 'r2_key': f'ytchassidus/audio/A/00{n} - t (vid{n:08d}).mp3'} for n in self.body]
        self.s3 = FakeS3({r['r2_key']: self.body[r['n']] for r in self.rows} | {AP.STAGING + 'stray.mp3': b'x'})
        self.r2 = AP.r2_client(self.s3)
        self.todo = M.jobs(self.rows, lay)
        self.new = [r['r2_key'] for r in lay]

    def test_all_steps(self):
        self.assertEqual(M.copy(self.r2, self.todo)[0], {'copied': 3})
        self.assertEqual(M.copy(self.r2, self.todo)[0], {'already_there': 3})
        self.assertEqual(self.s3.o[self.new[0]][4], 'inline; filename="001 - t (vid00000001).mp3"')
        with self.assertRaises(SystemExit):          # nothing is deleted before the data says the new keys
            M.delete(self.r2, self.todo)
        kept = []
        M.record(self.r2, self.rows, self.todo, write=kept.append)
        self.assertEqual([r['r2_key'] for r in kept[0].values()], self.new)
        self.assertGreater(self.rows[0]['updated'], '2026-01-01T00:00:00Z')
        self.assertIn(AP.MANIFEST_KEY, self.s3.puts)
        del self.s3.o[self.new[1]]                   # one new object lost: its staging object stays
        done, bad, stay = M.delete(self.r2, self.todo)
        self.assertEqual((done, len(bad)), ({'deleted': 2, 'failed': 1}, 1))
        self.assertEqual(stay, [AP.STAGING + 'stray.mp3', AP.STAGING + 'vid00000002.mp3'])

    def test_never_overwrites(self):
        self.s3.o[self.new[2]] = [b'other', {}, 'audio/mpeg', 'c', None]
        done, bad = M.copy(self.r2, self.todo)
        self.assertEqual((done, bad[0][0]), ({'copied': 2, 'failed': 1}, self.new[2]))
        self.assertEqual(self.s3.o[self.new[2]][0], b'other')
        with self.assertRaises(SystemExit):
            M.record(self.r2, self.rows, self.todo, write=lambda s: self.fail('written'))


if __name__ == '__main__':
    unittest.main(argv=[a for a in sys.argv if a != '--rebuild'])
