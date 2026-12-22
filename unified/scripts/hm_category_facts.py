"""Facts about an HM recording read from the titles of its HM categories. Not a stage: the recordings stage
calls these. Every function here parses category text (HM gives these facts in no other field), so each
result carries its method; data/README.md "recordings" documents the rules with counts.

    python3 -I scripts/hm_category_facts.py      # self-tests

tanya_cycle(paths)            {cycle: regular|leap, method: hm_category_title, hm_category_id} or None
adar(paths)                   'regular' | 'second' | None: which Adar a class on an Adar day is for (hm_event.adar)
hm_event(paths, months_he, cal_he)
                              {label, label_method, name, hm_category_id} or None

`paths` is the recording's HM category paths, in its `category_ids` order, each root first, as
[(category_id, title), ...] with titles stripped.
"""
import re

# ---------------------------------------------------------------- daily-Tanya cycle

LEAP_RE = re.compile(r'מעוברת|leap', re.I)
REGULAR_RE = re.compile(r'פשוטה|regular', re.I)


def tanya_cycle(paths):
    """Which yearly daily-Tanya cycle a row belongs to. HM files the daily Tanya under `שנה מעוברת` /
    `שנה פשוטה` (`Leap Year` / `Regular Year`) categories. The first path (in the item's category order)
    whose titles say either wins; on one path a leap title wins over a regular one."""
    for path in paths:
        leap = next((cid for cid, t in path if LEAP_RE.search(t)), None)
        if leap is not None:
            return {'cycle': 'leap', 'method': 'hm_category_title', 'hm_category_id': leap}
        reg = next((cid for cid, t in path if REGULAR_RE.search(t)), None)
        if reg is not None:
            return {'cycle': 'regular', 'method': 'hm_category_title', 'hm_category_id': reg}
    return None


# ---------------------------------------------------------------- Adar of a regular year, or Adar II

ADAR_RE = re.compile(r"(?:.*\s)?אדר(?:\s+(ב)['׳]?|\s+(א)['׳]?)?$")


def adar(paths):
    """Which Adar a class on an Adar day is for, where HM files both: Hayom Yom has `אדר` and `אדר ב׳`, each with the days
    1-29, and the day sids (`cal:06-…`) are the same for the two. The nearest category that names Adar says: `אדר ב׳` is
    Adar II (`second`), `אדר` alone the Adar of a regular year (`regular`); `אדר א'` has day sids of its own (None)."""
    for path in paths:
        for _cid, t in reversed(path):
            m = ADAR_RE.match(t)
            if m:
                return None if m.group(2) else 'second' if m.group(1) else 'regular'
    return None


# ---------------------------------------------------------------- farbrengen event label and name

FARBRENGEN = 'התוועדות חסידים'
TOPICS = 'נושאים'


def event_label(paths, months_he):
    """The HM category name of a recording as an event label: its path through `התוועדות חסידים` if it has
    one, else its first path. -> (label, method, leaf category id) or None.

      month_parent  the leaf is a month name (`כסלו`) under a parent other than `נושאים`: `<parent> · <leaf>`
      parent_tail   the parent title has ` - ` (`ר' יואל כהן - מוצאי שבת`): `<leaf> · <what follows the first
                    ' - '>`, unless the leaf already contains it
      leaf          the leaf title as it is
    """
    p = next((x for x in paths if any(t == FARBRENGEN for _c, t in x)), paths[0] if paths else None)
    if not p:
        return None
    cid, leaf = p[-1]
    parent = p[-2][1] if len(p) > 1 else ''
    if leaf in months_he and parent and parent != TOPICS:
        return f'{parent} · {leaf}', 'month_parent', cid
    q = ' - '.join(parent.split(' - ')[1:]).strip()
    if q and q not in leaf:
        return f'{leaf} · {q}', 'parent_tail', cid
    return (leaf, 'leaf', cid) if leaf else None


def _norm(s):
    s = re.sub('[׳\']', "'", s)
    s = re.sub('[״"]', '"', s)
    return re.sub(r'\s+', ' ', s).strip()


YEAR_RE = re.compile(r'(^|\s)ה?\'?ת[א-ת]*"[א-ת](?=\s|$)')
EDGE_RE = re.compile(r'^[\s\-–·,]+|[\s\-–·,]+$')


def event_name(label, cal_he):
    """What an event label says beyond its date and year: `מלוה מלכה` of `י״ט כסלו ה׳תש״פ · מלוה מלכה`,
    None for `סוכות ה'תשפ"ז` on a row dated Sukkos 5787. Drops the Hebrew year (`ה'תש"פ`, `תשפ"ב`), then
    the Hebrew label of each of the row's `cal` sids (`cal_he`, in the row's cal order; longer first),
    each matched once with or without geresh/gershayim. None when 2 letters or fewer are left."""
    if not label:
        return None
    rest = YEAR_RE.sub(' ', _norm(label))
    for he in sorted(cal_he, key=len, reverse=True):          # stable: equal lengths keep cal order
        chars = re.sub('[\'"]', '', _norm(he))
        rest = re.sub(''.join(re.escape(c) + '[\'"]?' for c in chars), ' ', rest, count=1)
    rest = EDGE_RE.sub('', re.sub(r'\s+', ' ', rest)).strip()
    return rest if len(re.sub('[\'"\\s]', '', rest)) > 2 else None


MONTH_ORDER = ['01', '02', '03', '04', '05', '13', '06', '07', '08', '09', '10', '11', '12']


def cal_sort_key(sid):
    """A cal sid in Hebrew month order (Tishrei first, Adar I before Adar; a month before its days; named
    days last): the order a row's dates are read in, so equal-length labels in event_name go in that order."""
    m = re.fullmatch(r'cal:(\d\d)(?:-(\d\d))?', sid)
    if not m or m.group(1) not in MONTH_ORDER:
        return 10 ** 6
    return MONTH_ORDER.index(m.group(1)) * 100 + (int(m.group(2)) if m.group(2) else 0)


def hm_event(paths, months_he, cal_he):
    lab = event_label(paths, months_he)
    if lab is None:
        return None
    label, method, cid = lab
    return {'label': label, 'label_method': method, 'name': event_name(label, cal_he), 'hm_category_id': cid}


# ---------------------------------------------------------------- self-tests

def _test():
    months = {'כסלו', 'טבת', 'אדר'}
    farb = [(96, 'ספריה'), (100, FARBRENGEN), (37909, 'כסלו'), (5, 'י״ט כסלו'), (6, 'י״ט כסלו ה׳תש״פ - מלוה מלכה')]
    other = [(1, 'English Library'), (2, 'Topics'), (3, 'Chanukah')]
    assert event_label([other, farb], months) == ('י״ט כסלו ה׳תש״פ - מלוה מלכה', 'leaf', 6)
    assert event_label([other], months) == ('Chanukah', 'leaf', 3)
    assert event_label([[(1, 'ר\' יואל כהן'), (2, 'כסלו')]], months) == ('ר\' יואל כהן · כסלו', 'month_parent', 2)
    assert event_label([[(1, TOPICS), (2, 'כסלו')]], months) == ('כסלו', 'leaf', 2)
    assert event_label([[(1, 'ר\' יואל כהן - מוצאי שבת'), (2, 'ה׳תשנ״ז')]], months) == ('ה׳תשנ״ז · מוצאי שבת', 'parent_tail', 2)
    assert event_label([[(1, 'א - ב'), (2, 'ב ג')]], months) == ('ב ג', 'leaf', 2)
    assert event_label([], months) is None
    assert event_name('י״ט כסלו ה׳תש״פ · מלוה מלכה', ['יט כסלו', 'כסלו']) == 'מלוה מלכה'
    assert event_name('סוכות ה\'תשפ"ז', ['סוכות']) is None
    assert event_name('מוצ״ש פרשת ויקהל ה׳תשנ״ז', []) == 'מוצ"ש פרשת ויקהל'
    assert event_name('י׳ שבט ה׳תש״פ', ['י\' שבט']) is None
    assert tanya_cycle([[(1, 'תניא יומי'), (2, 'שנה פשוטה')], [(3, 'שנה מעוברת')]]) == \
        {'cycle': 'regular', 'method': 'hm_category_title', 'hm_category_id': 2}
    assert tanya_cycle([[(1, 'Regular'), (2, 'Leap Year')]])['cycle'] == 'leap'
    assert tanya_cycle([[(1, 'תניא')]]) is None
    assert adar([[(1, 'היום יום'), (2, 'אדר ב׳'), (3, "ה אדר ב'")]]) == 'second'
    assert adar([[(1, 'היום יום'), (2, 'אדר'), (3, 'ה אדר')]]) == 'regular'
    assert adar([[(1, 'היום יום'), (2, 'אדר'), (3, "ה אדר א'")]]) is None
    assert adar([[(1, 'היום יום'), (2, 'ניסן')]]) is None
    print('hm_category_facts: ok')


if __name__ == '__main__':
    _test()
