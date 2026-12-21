"""Offline tests of audio_check.py / audio_pass.py (no YouTube, no archive hosts, no R2): the envelope match on
synthetic audio, the row cap, the env-file guard, batch selection, and one whole batch with a fake downloader, local
"archive" files and a fake S3 client.

    python ytchassidus/scripts/test_audio_check.py      (needs numpy, ffmpeg, ffprobe; boto3 for the batch test)
"""
import hashlib, io, json, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import audio_check as AC  # noqa: E402
import audio_pass as AP  # noqa: E402
import shards  # noqa: E402


def synth(path, seed, secs, intro=0.0, codec=('libmp3lame', '64k')):
    """Noise whose loudness changes every ~0.1 s at random (seeded), optionally after `intro` s of silence."""
    flt = f"asetnsamples=n=4000,volume='if(eq(n,0),st(0,{seed}),0)+0.05+0.95*random(0)':eval=frame"
    if intro:
        flt += f',adelay={int(intro * 1000)}'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', f'anoisesrc=seed={seed}:d={secs}:r=8000',
                    '-af', flt, '-ac', '1', '-c:a', codec[0], '-b:a', codec[1], str(path)], check=True)


class Envelope(unittest.TestCase):
    def test_best_lag(self):
        import numpy as np
        rng = np.random.default_rng(1)
        y = rng.normal(size=4000)
        r, k = AC.best_lag(y[1234:1834].copy(), y)
        self.assertGreater(r, 0.99)
        self.assertEqual(k, 1234)
        r2, _ = AC.best_lag(rng.normal(size=600), y)
        self.assertLess(r2, AC.DIFF)

    def test_profile_and_verdict(self):
        self.assertEqual(AC.profile_score([0.9, 0.2, 0.8]), 0.8)
        self.assertEqual(AC.profile_score([0.9]), 0.9)
        self.assertEqual(AC.verdict(0.7), 'same')
        self.assertEqual(AC.verdict(0.5), 'unclear')
        self.assertEqual(AC.verdict(0.39), 'different')

    def test_cand_roundtrip(self):
        e = {'src': 'hm', 'id': 5, 'role': 'decoy', 'delta': 3, 's1': 0.5, 's2': 0.8, 'ws': [0.8, 0.9, 0.1],
             'wo': [3.5, 3.5, 3.0]}
        self.assertEqual(AC.cand_dict(AP.pack(e)), e)
        self.assertEqual(AC.shape(dict(e, ws=[0.8, 0.9, 0.75])), (3.5, 0.0, -0.5))


class Rows(unittest.TestCase):
    def test_fit(self):
        r = {c: None for c in AP.COLS}
        r.update(n=1, error='x' * 200)
        r['cands'] = [['otzer', 10 ** 6 + i, 'c', 0.0, i / 30, None, [0.1, 0.2, 0.3], [-7.0, -7.0, -6.75], 'z' * 60]
                      for i in range(25)]
        f = AP.fit(r)
        self.assertLessEqual(len(shards.dumps_row(f)), shards.MAX_LINE_CHARS)
        self.assertIn(r['cands'][-1][:8], f['cands'])          # the best is kept
        self.assertIn('low-scoring candidates not kept', f['error'])

    def test_env_file_inside_repo_refused(self):
        with self.assertRaises(SystemExit):
            saved = {k: AP.os.environ.pop(k, None) for k in ('AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'R2_ENDPOINT')}
            try:
                AP.load_r2_env(AP.ROOT / 'r2.env')
            finally:
                AP.os.environ.update({k: v for k, v in saved.items() if v})

    def test_parse_meta(self):
        meta = {'id': 'abc', 'description': 'שיעור\tב\nתניא', 'timestamp': 1605545864, 'tags': []}
        subs = {'he': [{'url': 'x'}]}
        auto = {'iw-orig': [{'url': 'x'}], 'iw': [{'url': 'x'}], 'en': [{'url': 'x'}]}
        out = ('251\topus\t130\twebm\t20201116\tC:/x/abc.webm\n'
               + '\t'.join(['META', json.dumps(meta), json.dumps(subs), json.dumps(auto)]) + '\n')
        got = AP.parse_meta(out)
        self.assertEqual(got['description'], 'שיעור\tב\nתניא')
        self.assertEqual((got['subtitle_langs'], got['auto_caption_langs']), (['he'], ['iw-orig']))
        no_caps = '\t'.join(['META', json.dumps(meta), 'NA', 'NA'])
        self.assertEqual(AP.parse_meta(no_caps)['auto_caption_langs'], [])
        self.assertIsNone(AP.parse_meta('251\topus\t130\twebm\t20201116\tC:/x/abc.webm'))

    def test_select_budget(self):
        st = {n: {'state': 'pending', 'verdict': None, 'duration_s': 3600} for n in range(1, 11)}
        st[2]['state'] = 'uploaded'
        st[3].update(state='compared', verdict='different')
        got, _ = AP.select(st, sorted(st), AP.est_bytes(3600, 0) * 3.5, False, 64)
        self.assertEqual(got, [1, 3, 4])
        got, _ = AP.select(st, sorted(st), AP.est_bytes(3600, 0) * 3.5, True, 64)   # --no-upload: 3 is done
        self.assertEqual(got, [1, 4, 5])


class FakeS3:
    def __init__(self):
        self.store = {}

    def put_object(self, Bucket, Key, Body, ContentType=None, Metadata=None, **kw):
        b = Body.read() if hasattr(Body, 'read') else Body
        self.store[Key] = (b, hashlib.md5(b).hexdigest(), Metadata or {}, ContentType)
        return {'ETag': '"%s"' % hashlib.md5(b).hexdigest()}

    def head_object(self, Bucket, Key):
        from botocore.exceptions import ClientError
        if Key not in self.store:
            raise ClientError({'Error': {'Code': '404'}}, 'HeadObject')
        b, m, md, ct = self.store[Key]
        return {'ContentLength': len(b), 'ETag': '"%s"' % m, 'Metadata': md, 'ContentType': ct}

    def get_object(self, Bucket, Key):
        from botocore.exceptions import ClientError
        if Key not in self.store:
            raise ClientError({'Error': {'Code': 'NoSuchKey'}}, 'GetObject')
        return {'Body': io.BytesIO(self.store[Key][0]), 'ETag': self.store[Key][1]}


@unittest.skipUnless(shutil.which('ffmpeg') and shutil.which('ffprobe'), 'needs ffmpeg')
class Batch(unittest.TestCase):
    def test_one_batch(self):
        self._batch(crash_first=False)

    def test_resume_after_crash(self):
        """Uploads crash (batch 3 of the first full run): the next run finishes the kept files without downloading."""
        self._batch(crash_first=True)

    def test_overlapped_batches(self):
        """One video a batch, three batches: the next downloads while the one before is compared and uploaded."""
        rows = self._batch(crash_first=False, extra=['--budget-gb', '0.000001', '--batches', '3',
                                                             '--pause-min', '0.01'])
        self.assertEqual(len({r['batch'] for r in rows}), 3)

    def test_budget_tail_goes_to_next_batch(self):
        """All three fit the estimate, but the first download passes the budget: the two not tried go to later
        batches of the same run (they used to wait for the next run)."""
        rows = self._batch(crash_first=False, extra=['--budget-gb', '0.000001', '--batches', '3',
                                                     '--pause-min', '0.01'], est=lambda *x: 1)
        self.assertEqual(len({r['batch'] for r in rows}), 3)

    def test_accept_short(self):
        """Video 2's stream is 10% shorter than its listing: held back, unless the owner listed it (--accept-short)."""
        rows = self._batch(crash_first=False, short=True)
        self.assertEqual((rows[2]['state'], rows[2]['duration_note']), ('compared', None))
        rows = self._batch(crash_first=False, short=True, accept_short=True)
        self.assertEqual((rows[2]['state'], rows[2]['duration_note']), ('uploaded', 'stream_shorter_than_listing'))

    def _batch(self, crash_first, extra=(), est=None, short=False, accept_short=False):
        try:
            import botocore  # noqa: F401
        except ImportError:
            self.skipTest('needs boto3')
        tmp = Path(tempfile.mkdtemp())
        saved = {k: getattr(AP, k) for k in ('PASS_DIR', 'LOCAL', 'LOCAL_STATE', 'RUN_LOG', 'YT_GAP_S', 'plan_cands',
                                              'META_DIR', 'est_bytes')}
        if est:
            AP.est_bytes = est
        saved_ac = {k: getattr(AC, k) for k in ('PASS_DIR', 'SAMPLE_DIR', 'SUMMARY', 'Cands')}
        saved_get = AC.Archive.get
        try:
            shutil.copytree(AC.SAMPLE_DIR, tmp / 'audio_checks')
            shutil.copy(AC.SUMMARY, tmp / 'audio_checks.json')
            AC.SAMPLE_DIR, AC.SUMMARY = tmp / 'audio_checks', tmp / 'audio_checks.json'
            AC.PASS_DIR = AP.PASS_DIR = tmp / 'audio_pass'
            AP.LOCAL, AP.LOCAL_STATE, AP.RUN_LOG = tmp / 'raw', tmp / 'raw' / 'state.json', tmp / 'raw' / 'runs.json'
            AP.YT_GAP_S = 0
            AP.META_DIR = tmp / 'yt_meta'
            AC.Cands = lambda: None
            ov = {r['n']: r for r in AC.rd('ytchassidus/data/overlap_items')}
            ns = [n for n in sorted(ov) if 600 <= ov[n]['duration_s'] <= 900][:3]
            arch = {}
            for i, n in enumerate(ns):        # the archive copy: the YouTube audio without its 5 s intro
                d = ov[n]['duration_s']
                arch[n] = tmp / f'arch{n}.mp3'
                synth(arch[n], 10 + i, d - 5)
            other = tmp / 'other.mp3'
            synth(other, 99, ov[ns[2]]['duration_s'])
            # video 0's candidate is a chasidut file it matches, video 1's an HM file it matches, video 2's an unrelated one
            plan = {ns[0]: [('chasidut', arch[ns[0]])], ns[1]: [('hm', arch[ns[1]])], ns[2]: [('otzer', other)]}

            def fake_plan(C, sample_by_vn, o):
                out = []
                for src, p in plan[o['n']]:
                    adur = AP.ffprobe_duration(p)
                    out.append({'src': src, 'id': 1, 'role': 'candidate', 'delta': round(adur - o['duration_s'], 1),
                                'url': str(p) + '.mp3', 'size': p.stat().st_size, 'adur': adur, 'full': False})
                return out
            AP.plan_cands = fake_plan
            AC.Archive.get = lambda self, url, a, b: Path(url[:-4]).read_bytes()[a:b + 1]

            def fake_download(vid, outdir):
                n = next(k for k in ns if ov[k]['video_id'] == vid)
                outdir.mkdir(parents=True, exist_ok=True)
                p = outdir / f'{vid}.webm'
                if n == ns[2]:
                    synth(p, 7, ov[n]['duration_s'] * (0.9 if short else 1), codec=('libopus', '48k'))
                else:
                    synth(p, 10 + ns.index(n), ov[n]['duration_s'] - 5, intro=5, codec=('libopus', '48k'))
                return p, {'format_id': '251', 'acodec': 'opus', 'abr': 48, 'ext': 'webm', 'upload_date': '2020-01-02',
                           'meta': {'id': vid, 'description': 'd', 'subtitle_langs': [], 'auto_caption_langs': []}}
            import argparse
            ap = argparse.ArgumentParser()
            AP.add_args(ap)
            a = ap.parse_args(['--audio', str(tmp / 'audio'), '--only', ','.join(map(str, ns)), '--workers', '2']
                              + (['--accept-short', str(ns[2])] if accept_short else []) + list(extra))
            dl = fake_download
            if crash_first:
                class Crash(BaseException):
                    pass

                class CrashS3(FakeS3):
                    def put_object(self, *args, **kw):
                        raise Crash()
                with self.assertRaises(Crash):
                    AP.run(a, client=CrashS3(), downloader=fake_download)
                self.assertEqual(len(list((tmp / 'audio').glob('batch-*'))), 1)   # the downloads are kept

                def dl(vid, outdir):
                    raise AssertionError('a resumed batch downloads nothing')
            s3 = FakeS3()
            AP.run(a, client=s3, downloader=dl)
            rows = {r['n']: r for r in shards.read_shards(str(tmp / 'audio_pass'))}
            r0, r1, r2 = (rows[n] for n in ns)
            self.assertEqual((r0['verdict'], r0['state']), ('same', 'skipped_copy'))
            self.assertEqual((r1['verdict'], r1['state']), ('same', 'uploaded'))
            held = short and not accept_short
            self.assertEqual((r2['verdict'], r2['state']), ('different', 'compared' if held else 'uploaded'))
            c = AC.cand_dict(r1['cands'][0])
            self.assertAlmostEqual(c['wo'][1], -5, delta=1.0)        # archive time - YouTube time: the 5 s intro
            b, md5, meta, ctype = s3.store[r1['r2_key']]
            self.assertEqual(r1['r2_key'], f'ytchassidus/staging/{r1["video_id"]}.mp3')
            self.assertEqual((ctype, meta['method'], meta['sha256']), ('audio/mpeg', 'derived_from_youtube_audio',
                                                                       hashlib.sha256(b).hexdigest()))
            man = json.loads(s3.store[AP.MANIFEST_KEY][0])
            self.assertEqual(man['counts']['uploaded'], 1 if held else 2)
            self.assertEqual(list((tmp / 'audio').glob('batch-*')), [])   # every batch is deleted
            import gzip
            with gzip.open(tmp / 'yt_meta' / f'{r1["video_id"]}.json.gz', 'rt', encoding='utf-8') as f:
                self.assertEqual(json.load(f)['meta']['id'], r1['video_id'])
            return [r0, r1, r2]
        finally:
            for k, v in saved.items():
                setattr(AP, k, v)
            for k, v in saved_ac.items():
                setattr(AC, k, v)
            AC.Archive.get = saved_get
            shutil.rmtree(tmp, ignore_errors=True)


class AfterSources(unittest.TestCase):
    def test_rule(self):
        cut = '2026-12-17'
        first = {'first_seen': AP.FIRST_CAPTURE, 'upload_date': '2026-11-01', 'upload_date_method': 'listing_relative'}
        self.assertIsNone(AP.upload_floor(first))                                  # no lower bound: compared
        self.assertFalse(AP.after_sources(AP.upload_floor(first, '2026-12-17'), cut))   # same day: compared
        self.assertTrue(AP.after_sources(AP.upload_floor(first, '2026-12-18'), cut))
        later = {'first_seen': '2027-03-01', 'upload_date': '2027-02-27', 'upload_date_method': 'listing_relative'}
        self.assertEqual(AP.upload_floor(later), AP.FIRST_CAPTURE)                 # not listed at the first capture
        self.assertTrue(AP.after_sources(AP.upload_floor(later), cut))
        self.assertFalse(AP.after_sources(AP.upload_floor(later), '2027-01-01'))  # a source captured since: compared
        self.assertFalse(AP.after_sources('2027-03-01', None))                     # a source without a scrape point

    def test_sources_captured(self):
        tmp = Path(tempfile.mkdtemp())
        try:
            for i, p in enumerate(AP.SOURCE_PROJECTS):
                (tmp / p / 'data').mkdir(parents=True)
                (tmp / p / 'data' / 'sync_state.json').write_text(
                    json.dumps({'last_capture': f'2026-12-1{i}T01:00:00Z'}), 'utf-8')
            self.assertEqual(AP.sources_captured(tmp), f'2026-12-1{len(AP.SOURCE_PROJECTS) - 1}')
            (tmp / 'otzer' / 'data' / 'sync_state.json').unlink()
            self.assertIsNone(AP.sources_captured(tmp))
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
        self.assertEqual(AP.sources_captured(), '2026-12-17')   # the committed scrape points (chasidut, 2026-12-17)


class MetaPass(unittest.TestCase):
    def test_stops_at_bot_check_and_notes_gone(self):
        import gzip
        import meta_pass as MP
        tmp = Path(tempfile.mkdtemp())
        saved = (AP.META_DIR, MP.LOG_DIR, MP.todo)
        rows = [{'n': i, 'video_id': f'v{i}', 'status': 'live', 'meta_seen': None} for i in range(1, 6)]
        try:
            AP.META_DIR, MP.LOG_DIR, MP.todo = tmp / 'yt_meta', tmp / 'meta_pass', lambda: rows
            seen = []

            calls = []

            def fetch(vids, cookies, sleep_requests=None):   # as fetch_many: in order, stopping at the first error
                calls.append(list(vids))
                got = []
                for vid in vids:
                    seen.append((vid, cookies))
                    if vid == 'v2':
                        return got, (vid, RuntimeError('gone: Video unavailable'))
                    if vid == 'v4':
                        return got, (vid, AP.BotCheck('Sign in to confirm you are not a bot'))
                    got.append((vid, {'id': vid, 'upload_date': '20200101'}))
                return got, None
            code = MP.main(['--cookies-from-browser', 'firefox', '--gap-s', '0', '--every', '3', '--pause-min', '0.001',
                            '--chunk', '5'], fetcher=fetch, sleep=lambda s: None)
            self.assertEqual(calls, [['v1', 'v2', 'v3'], ['v3'], ['v4', 'v5']])   # chunks end at a pause and an error
            self.assertEqual(code, 2)
            self.assertEqual(seen, [(f'v{i}', 'firefox') for i in range(1, 5)])   # nothing after the bot check
            self.assertEqual(sorted(p.name for p in (tmp / 'yt_meta').iterdir()), ['v1.json.gz', 'v3.json.gz'])
            with gzip.open(tmp / 'yt_meta' / 'v1.json.gz', 'rt', encoding='utf-8') as f:
                self.assertEqual(json.load(f)['via'], MP.VIA)
            self.assertEqual(json.loads((tmp / 'meta_pass' / 'gone.json').read_text('utf-8')), ['v2'])
            run = json.loads((tmp / 'meta_pass' / 'runs.json').read_text('utf-8'))[-1]
            self.assertEqual((run['got'], run['gone']), (2, 1))
            self.assertTrue(run['stopped'].startswith('bot check at n 4'))
        finally:
            AP.META_DIR, MP.LOG_DIR, MP.todo = saved
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    unittest.main()
