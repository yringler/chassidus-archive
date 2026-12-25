"""Offline test of audio_pass.py on another channel's project (--project): its own keys, manifest and tables; a video that
is on its Drive is held; the envelopes go to R2; a rerun does nothing. No network, no real R2.
Run: python ytchassidus/scripts/test_project_pass.py"""
import argparse, json, shutil, sys, tempfile
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import audio_check as AC  # noqa: E402
import audio_pass as AP  # noqa: E402
import shards, yt_project  # noqa: E402
from test_audio_check import FakeS3, synth  # noqa: E402
sys.path.insert(0, str(AC.ROOT / 'drive-sync' / 'scripts'))
import audio_match, match_store  # noqa: E402


def main():
    before = {k: getattr(AP, k) for k in ('R2_ROOT', 'STAGING', 'MANIFEST_KEY', 'PASS_DIR', 'LOCAL', 'COLS')}
    AP.configure(yt_project.Project())
    assert before == {k: getattr(AP, k) for k in before}, 'ytchassidus itself is unchanged'
    tmp = Path(tempfile.mkdtemp())
    try:
        P = tmp / 'newchan'
        (P / 'data').mkdir(parents=True)
        (P / 'sync.json').write_text(json.dumps({'name': 'newchan', 'r2_bucket': 'chassidus', 'r2_prefix': 'newchan/',
                                                 'audio_mode': 'copy', 'youtube': {'channel': 'https://www.youtube.com/@x'}}))
        vids = {1: 'aaaaaaaaaaa', 2: 'bbbbbbbbbbb', 3: 'ccccccccccc'}
        shards.write_shards(str(P / 'data/youtube/items'), [{'n': n, 'video_id': v, 'title': 't', 'duration_s': 200,
                            'status': 'removed' if n == 3 else 'live'} for n, v in vids.items()], 'n', built_by='test')
        store = audio_match.Store(tmp / 'env')
        synth(tmp / 'drive.mp3', 1, 195)
        store.put('newchan/drive:D1', audio_match.envelope(tmp / 'drive.mp3'), None)
        yt_project.Project = lambda name, _P=yt_project.Project: _P(name, mono=str(tmp))
        AP.YT_GAP_S = 0

        def dl(vid, outdir):
            outdir.mkdir(parents=True, exist_ok=True)
            p = outdir / f'{vid}.webm'
            synth(p, 1 if vid == vids[1] else 2, 195, intro=5, codec=('libopus', '48k'))
            return p, {'format_id': '250', 'acodec': 'opus', 'abr': 48, 'ext': 'webm', 'upload_date': '2026-12-02', 'meta': None}
        ap = argparse.ArgumentParser()
        AP.add_args(ap)
        a = ap.parse_args(['--project', 'newchan', '--audio', str(tmp / 'audio')])
        s3 = FakeS3()
        AP.run(a, client=s3, downloader=dl, matcher=audio_match.Matcher(store, None))
        rows = {r['n']: r for r in shards.read_shards(str(P / 'data/youtube/audio_pass'))}
        assert sorted(rows) == [1, 2], 'a removed video is not downloaded'
        assert (rows[1]['state'], rows[1]['same_as']) == ('skipped_copy', 'newchan/drive:D1'), rows[1]
        assert (rows[2]['state'], rows[2]['verdict'], rows[2]['r2_key']) == ('uploaded', 'new', 'newchan/staging/bbbbbbbbbbb.mp3'), rows[2]
        keys = sorted(s3.store)
        assert keys == ['newchan/catalog/envelopes/yt/aaaaaaaaaaa.npy', 'newchan/catalog/envelopes/yt/bbbbbbbbbbb.npy',
                        'newchan/catalog/youtube.json', 'newchan/staging/bbbbbbbbbbb.mp3'], keys
        rec = match_store.recorded(json.loads(s3.store['newchan/catalog/youtube.json'][0]), 'newchan')
        assert rec['newchan/yt:aaaaaaaaaaa'][1] == 'newchan/drive:D1' and rec['newchan/yt:bbbbbbbbbbb'][1] is None, rec

        def never(*_):
            raise AssertionError('a finished channel downloads nothing')
        AP.run(a, client=s3, downloader=never, matcher=audio_match.Matcher(store, None))

        # allow-list: only `include` is downloaded, whatever --only asks for; undecided videos are listed for review
        Q = tmp / 'picky'
        (Q / 'data').mkdir(parents=True)
        cfg = {'name': 'picky', 'r2_bucket': 'chassidus', 'r2_prefix': 'picky/', 'audio_mode': 'copy',
               'youtube': {'channel': 'https://www.youtube.com/@y', 'allow_list': True}}
        (Q / 'sync.json').write_text(json.dumps(cfg))
        shutil.copytree(P / 'data/youtube/items', Q / 'data/youtube/items')
        s3, got = FakeS3(), []
        a = ap.parse_args(['--project', 'picky', '--audio', str(tmp / 'audio'), '--only', '1,2'])
        AP.COLS = [c for c in AP.COLS if c != 'match']

        def dl2(vid, outdir):
            got.append(vid)
            return dl(vid, outdir)
        run = lambda: AP.run(a, client=s3, downloader=dl2, matcher=audio_match.Matcher(audio_match.Store(tmp / 'env2'), None))  # noqa: E731
        run()
        assert got == [] and not [k for k in s3.store if 'staging' in k], 'no decisions: nothing is downloaded'
        rev = json.loads((Q / 'data/youtube/to_review.json').read_text(encoding='utf-8'))
        assert rev['video_ids'] == [vids[1], vids[2]], rev
        shards.write_shards(str(Q / 'data/youtube_decisions'), [{'n': 1, 'video_id': vids[1], 'decision': 'exclude'},
                            {'n': 2, 'video_id': vids[2], 'decision': 'include'}], 'n', built_by='test')
        AP.COLS = [c for c in AP.COLS if c != 'match']
        run()
        assert got == [vids[2]] and [k for k in s3.store if 'staging' in k] == [f'picky/staging/{vids[2]}.mp3'], got
        assert json.loads((Q / 'data/youtube/to_review.json').read_text(encoding='utf-8'))['video_ids'] == []
        print('ok')
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    main()
