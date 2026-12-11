"""A class's title from its parts (dataset `classes`, columns `title`, `title_method`, `source_title`).

Otzer names a class after its part 1 (display_title 'המשך תרס"ו ד"ה החודש - חלק א\'' for class 6067, whose
five parts run '– חלק א\'' ... '– חלק ה\''), so a list of classes would read "part 1" on every entry. Two
rules, applied only when the class has two or more parts and its source title is its first part's title
(dash and geresh variants, '' for ", and runs of spaces counted as the same):

- parts_prefix: what every part's title shares, less a trailing part word (חלק, שיעור, Part, #),
  provided what it drops is a part marker alone ('- חלק א\'', '#1', 'Part 1', '(1)', '- א\'').
- part1_marker: when the parts share less than that (spelled differently, or parts of different
  maamarim that share only the sefer), only an explicit part-1 marker at the end is dropped.
- source: otherwise the source title as is.

Run alone: self-tests.
"""
import re

LETTER = r'(?<![^\W\d_])'          # not preceded by a letter (Python has no \p{L})
WORD = r'(?:חלק|שיעור|part|pt\.?|shiur|lesson)'
DANGLING = re.compile(r'[\s\-–—,:]*(?:' + LETTER + WORD + r')?[\s\-–—,:#(]*$', re.I)
MARKER = re.compile(r'^[\s\-–—,:]*\(?\s*(?:' + WORD + r'\s*)?#?\s*(?:\d{1,3}|[א-ת]["״\']?[א-ת]?[\'׳]?)\s*#?\s*\)?\s*$', re.I)
PART1 = re.compile(r'\s*[-–—]?\s*(?:' + LETTER + WORD + r'\s+#?\s*(?:1|א[\'׳]?)|#\s*0?1)\s*$', re.I)


def _same(s):
    """Dash and geresh variants as one character each (same length, so offsets carry over)."""
    return s.strip().replace('–', '-').replace('—', '-').replace('׳', "'").replace('״', '"')


def _loose(s):
    return re.sub(r'\s+', ' ', _same(s).replace("''", '"'))


def class_title(title, parts):
    """-> (title, method), method 'source' | 'parts_prefix' | 'part1_marker'."""
    kept = (title, 'source')
    if len(parts) < 2 or _loose(title) != _loose(parts[0]):
        return kept
    ps = [_same(p) for p in parts]
    first = ps[0]
    n = len(first)
    for p in ps:
        i = 0
        while i < n and i < len(p) and p[i] == first[i]:
            i += 1
        n = i
    t = title.strip()
    stem = DANGLING.sub('', t[:n], count=1).strip()
    if len(stem) >= 3 and MARKER.match(t[len(stem):]):
        return stem, 'parts_prefix'
    m = PART1.search(t)
    bare = re.sub(r'[\s\-–—,:]+$', '', t[:m.start()]) if m else ''
    return (bare, 'part1_marker') if len(bare) >= 3 else kept


def _test():
    parts = ['המשך תרס"ו ד"ה החודש - חלק א\'', 'המשך תרס"ו ד"ה החודש - חלק ב\'', 'המשך תרס"ו ד"ה החודש - חלק ג\'']
    assert class_title(parts[0], parts) == ('המשך תרס"ו ד"ה החודש', 'parts_prefix')
    assert class_title('X ד"ה Y - חלק א\'', ['X ד"ה Y – חלק א\'', 'X ד"ה Y – חלק ב\''])[0] == 'X ד"ה Y'
    assert class_title('Bosi LeGani #1', ['Bosi LeGani #1', 'Bosi LeGani #2'])[0] == 'Bosi LeGani'
    assert class_title('Tanya Part 1', ['Tanya Part 1', 'Tanya Part 2'])[0] == 'Tanya'
    assert class_title("תניא פרק נ''א - חלק א'", ["תניא פרק נ''א - חלק א'", 'תניא פרק נ"א - חלק ב\'']) == ("תניא פרק נ''א", 'part1_marker')
    assert class_title("תניא פרק מ''ט - חלק א'", ['תניא פרק מ"ט - חלק א\'', 'תניא פרק מ"ט - חלק ב\''])[0] == "תניא פרק מ''ט"
    assert class_title('ס"ה ד"ה וביום - חלק א\'', ['ס"ה ד"ה וביום - חלק א\'', 'ס"ה ד"ה ויהי - חלק א\''])[0] == 'ס"ה ד"ה וביום'
    assert class_title('המשך תרס"ו', ["X - חלק א'", "X - חלק ב'"]) == ('המשך תרס"ו', 'source')
    assert class_title("X - חלק א'", ["X - חלק א'"])[1] == 'source'
    assert class_title('שיעור 1 - בראשית', ['שיעור 1 - בראשית', 'שיעור 2 - נח'])[1] == 'source'
    assert class_title("X - חלק ב'", ["X - חלק ב'", 'Y'])[1] == 'source'
    assert class_title('יוסף ובנימין שבחלקם', ['יוסף ובנימין שבחלקם', 'יוסף ובנימין שבחלקם 2'])[1] == 'source'
    print('class_titles: ok')


if __name__ == '__main__':
    _test()
