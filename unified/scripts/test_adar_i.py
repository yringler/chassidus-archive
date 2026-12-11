"""Tests of subjects.adar_i_refine: an Adar I day filed under a month category named plain "אדר" / "Adar".
Run: python3 -I scripts/test_adar_i.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import subjects as SU  # noqa: E402


def state(cal, month_seg='cal:06', role='occasion'):
    s = SU.State()
    for c in cal:
        s.add(c, role)
    s.month_seg = month_seg
    return s


def test_month_becomes_adar_i():
    # תניא - שיעורי יומי שנה מעוברת / אדר / יד אדר א
    s = state(['cal:06'], role='delivered')
    SU.adar_i_refine(s, ['cal:13-14'])
    assert s.f['cal'] == ['cal:13'] and s.role == {'cal:13': 'delivered'} and s.month_seg == 'cal:13'


def test_inherited_day_of_same_date():
    # לפי חדשים / אדר / א - אדר / א אדר א׳ תשנ"ב
    s = state(['cal:06', 'cal:06-01'])
    SU.adar_i_refine(s, ['cal:13-01'])
    assert s.f['cal'] == ['cal:13', 'cal:13-01']


def test_left_alone():
    s = state(['cal:06'])
    SU.adar_i_refine(s, ['cal:06-14'])                  # plain Adar day: Adar
    assert s.f['cal'] == ['cal:06']
    s = state(['cal:06'])
    SU.adar_i_refine(s, ['cal:06-14', 'cal:13-14'])     # both Adars named: left as filed
    assert s.f['cal'] == ['cal:06']
    s = state(['cal:05'], month_seg='cal:05')
    SU.adar_i_refine(s, ['cal:13-14'])                  # not under Adar: left as filed
    assert s.f['cal'] == ['cal:05']
    s = state(['cal:06'], month_seg=None)
    SU.adar_i_refine(s, ['cal:13-14'])                  # cal:06 not from a month segment (e.g. a title)
    assert s.f['cal'] == ['cal:06']


def _test():
    test_month_becomes_adar_i()
    test_inherited_day_of_same_date()
    test_left_alone()


if __name__ == '__main__':
    _test()
    print('ok')
