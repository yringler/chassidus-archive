"""Tests of yt_track.py, and of what it protects: every channel's audio_pass rows and every script that calls yt-dlp.

    python3 -I ytchassidus/scripts/test_yt_track.py        # no network"""
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import yt_track as T  # noqa: E402

# Dubs still in the archive, to be replaced (../docs/archive-ingest.md "Dubbed tracks"). Only take away from this list.
TO_REPLACE = {('dalfin', n) for n in (2226, 2227, 2228, 2229, 2230, 2231, 2232, 2236, 2237, 2239, 2240, 2241, 2243, 2244, 2246, 2247)}


def fmt(fid, lang=None, note='low', pref=-1, acodec='opus', vcodec='none'):
    return {'format_id': fid, 'language': lang, 'language_preference': pref, 'format_note': note, 'acodec': acodec, 'vcodec': vcodec}


VIDEO = [fmt('sb0', acodec='none', note='storyboard'), fmt('18', 'en', acodec='mp4a', vcodec='avc1')]
ID, EN = fmt('250-1', 'id', 'Indonesian, low'), fmt('250-4', 'en', 'English original (default), low', 10)


def refused(chosen, formats):
    try:
        T.judge(chosen, formats)
    except T.NoOriginal as e:
        assert str(e).startswith('no original track'), e      # audio_pass.py knows the error by this
        return True
    return False


def test_judge():
    assert T.judge('250-4', VIDEO + [ID, EN]) == 'original'
    assert refused('250-1', VIDEO + [ID, EN]), 'a dub, with the original beside it'
    assert refused('250-1', VIDEO + [ID, fmt('250-2', 'ja', 'Japanese, low')]), 'dubs only'
    assert refused('250-1', [fmt('250-1', 'id', 'Indonesian (default), low', 5)]), 'the player defaults to a dub, listed alone'
    assert refused('250', [fmt('250'), ID]), 'an unnamed track beside a dub proves nothing'
    assert T.judge('250', VIDEO + [fmt('250'), fmt('251', note='medium'), fmt('250-drc')]) == 'only', 'the usual video'
    assert T.judge('250', [fmt('250', 'yi'), fmt('233', None, None, acodec=None)]) == 'only', 'a language on one track, not on the other'
    assert refused('250', VIDEO) and refused('250', None), 'the file is not among the tracks'


def test_track():
    line = lambda f, c: f'META\t{{}}\nTRACK\t{c}\t{json.dumps(f)}\n250\topus\t75\n'  # noqa: E731
    assert T.track(line([ID, EN], '250-4')) == 'original'
    for out in ('', None, 'TRACK\t250', 'TRACK\t250\tNA', line([ID, EN], '250-1')):
        try:
            T.track(out)
        except T.NoOriginal:
            continue
        raise AssertionError(out)


def test_rows():
    """No row was taken from a video with several tracks without the original mark."""
    seen, bad = 0, set()
    for d in glob.glob(f'{ROOT}/*/data/**/audio_pass', recursive=True):
        for p in glob.glob(d + '/*.jsonl'):
            with open(p, encoding='utf-8') as f:
                for r in map(json.loads, f):
                    seen += 1
                    if T.unproven(r['yt_format']):
                        bad.add((os.path.relpath(p, ROOT).split(os.sep)[0], r['n']))
    assert seen > 10000, seen
    assert not bad - TO_REPLACE, f'may be YouTube dubs: {sorted(bad - TO_REPLACE)}'
    assert not TO_REPLACE - bad, f'replaced, take them off TO_REPLACE: {sorted(TO_REPLACE - bad)}'
    assert T.unproven('250-8 opus 75k webm') and not T.unproven('250-8 opus 75k webm original')
    assert not T.unproven('250 opus 75k webm') and not T.unproven('250-drc opus 75k webm') and not T.unproven(None)


def test_scripts():
    """A script that runs yt-dlp with a format of its own choosing would skip the rule."""
    for p in glob.glob(f'{ROOT}/**/*.py', recursive=True):
        if 'node_modules' in p or os.path.basename(p) in ('yt_track.py', 'test_yt_track.py'):
            continue
        with open(p, encoding='utf-8') as f:
            s = f.read()
        if not re.search(r'yt[-_]dlp', s):
            continue
        own = re.findall(r"""['"](?:-f|--format|format)['"]\s*[,:]\s*(?!yt_track\.FORMAT)[^\s,]+|['"](?:-x|--extract-audio)['"]|bestaudio""", s)
        assert not own, f'{os.path.relpath(p, ROOT)}: {own}: use yt_track.FORMAT and yt_track.track'


if __name__ == '__main__':
    for name, f in list(globals().items()):
        if name.startswith('test_'):
            f()
            print('ok', name)
