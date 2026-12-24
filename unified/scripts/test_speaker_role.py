"""speakers.role: the Rebbe, his sichos under a program's name, collections, teachers. Run: python3 test_speaker_role.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import speakers  # noqa: E402


def test_role():
    for authors, want in [([87], 'rebbe'), ([215], 'rebbe_collection'), ([211], 'collection'),
                          ([205], 'collection'), ([217, 218], 'teacher'), ([], 'teacher')]:
        assert speakers.role({'hm_author_ids': authors}) == want, (authors, want)


if __name__ == '__main__':
    test_role()
    print('ok test_role')
