"""speakers.role: the Rebbe, his sichos under a program's name, collections, teachers. Run: python3 test_speaker_role.py"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shards  # noqa: E402
import speakers  # noqa: E402

DATA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data')


def test_role():
    for authors, want in [([87], 'rebbe'), ([215], 'rebbe_collection'), ([211], 'collection'),
                          ([205], 'collection'), ([217, 218], 'teacher'), ([], 'teacher')]:
        assert speakers.role({'hm_author_ids': authors}) == want, (authors, want)


def test_recordings():
    """The committed rows: a story HM files under the Rebbe's voice is his (`folder`); an override can name a loose otzer file's speaker."""
    rows = list(shards.read_shards(os.path.join(DATA, 'recordings')))
    stories = [r for r in rows if r['speaker_method'] == 'folder']
    assert stories and all(r['src'] == 'hm' and r['speaker_id'] == speakers.REBBE for r in stories)
    with open(os.path.join(DATA, 'overrides', 'attributions.json'), encoding='utf-8') as f:
        said = {int(d['key'].split(':')[1]): d['decision']['speaker_id'] for d in json.load(f)['decisions'] if d['key'].startswith('otzer_media:')}
    got = {r['otzer_media_id']: (r['speaker_id'], r['speaker_method']) for r in rows if r['otzer_media_id'] in said and r['speaker_method'] == 'override'}
    assert said and got == {k: (v, 'override') for k, v in said.items()}, got


if __name__ == '__main__':
    test_role()
    test_recordings()
    print('ok test_role')
