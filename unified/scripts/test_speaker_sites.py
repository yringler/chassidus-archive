"""speakers.check_sites: the shape of a speaker's own websites. Run: python3 -I test_speaker_sites.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import speakers  # noqa: E402

SITE = {'kind': 'website', 'url': 'https://example.org/', 'name_en': 'Example', 'name_he': 'דוגמה'}
TUBE = {**SITE, 'kind': 'youtube', 'url': 'https://www.youtube.com/@example'}


def test_good():
    for v in ([SITE], [SITE, TUBE], [TUBE], [{**SITE, 'url': 'http://a.example.org/b/'}]):
        assert speakers.check_sites(v) is None, v


def test_bad():
    for v in ([], {}, [SITE, SITE], ['https://example.org/'],
              [{**SITE, 'extra': 'x'}], [{k: x for k, x in SITE.items() if k != 'name_he'}], [{**SITE, 'name_en': ' '}],
              [{**SITE, 'kind': 'blog'}], [{**SITE, 'kind': 'youtube'}], [{**TUBE, 'kind': 'website'}],
              [{**SITE, 'name_en': 'x' * 61}],
              *([{**SITE, 'url': u}] for u in ('/about/', 'example.org', 'https://example.org', 'javascript:alert(1)',
                                               'https://Example.org/', 'https://example.org/a b', 'https://[/'))):
        assert speakers.check_sites(v), v


def test_override_key():
    d = {'key': 'sites:98', 'decision': [SITE]}
    assert speakers.validate_override(None, 'speakers', d) is None
    assert speakers.validate_override(None, 'speakers', {**d, 'key': 'sites:x'})
    assert speakers.validate_override(None, 'speakers', {**d, 'decision': []})


if __name__ == '__main__':
    for t in (test_good, test_bad, test_override_key):
        t()
        print('ok', t.__name__)
