"""Fields parsed out of text, for the columns whose only source is a title or a label.

Sites never parse text (../../AGENTS.md "Data first"): when a fact exists only in a title, the parse is
here, in one place, and the column next to it records the method. Each rule is documented in
data/README.md with counts; test_text_fields.py tests them.

  title_part(title)      a trailing part marker: 'Story - #2' -> ('Story', 2, 'hash'),
                         'Making Chassidim - Part 3' -> ('Making Chassidim', 3, 'part_word')   recordings
  mitzvos(title)         Sefer HaMitzvos numbers: 'P159, N323' -> {'p': [159], 'n': [323]}      recordings
  is_talk(title)         a spoken track among niggunim: 'מקורות …', 'SPEACH 2'                  recordings
  label_script(label)    'hebr' when the label has Hebrew letters, else 'latn' (null if neither)  subject_sources
  label_no(label)        the number a category label starts with: '9 - Making Chassidim' -> 9    subject_sources
  strip_work(label, w)   a label that repeats its work's name: 'W - חלק א - …' -> 'חלק א - …'    subjects
  study_mode(text)       (d1-7) 'girsa' / 'iyun' from a study-mode word: 'גדול יהי' לגירסא' -> 'girsa'  recordings
  numbered_division(title, words)  (d1-7) the numbers a title opens with after a division word:
                         'מאמר ו וז - 1' -> [6, 7], 'אות ט - י - יא - 1' -> [9, 10, 11], 'Mamar 7 Perek 1-2' -> [7]
                                                                                            subjects (section)
"""
import re

# '… #2', '… - #2', '…#12' (the whole title ends in the marker).
HASH_PART = re.compile(r'^(.*?)\s*-?\s*#\s*(\d+)\s*$')
# '… - Part 3', '… Part 3' (English only; Hebrew 'חלק' titles are the class-title rule's, in the sites build).
WORD_PART = re.compile(r'^(.*?)\s*-?\s*\bpart\s*(\d+)\s*$', re.I)


def title_part(title):
    """(stem, n, method) for a title that ends in a part marker, else (None, None, None)."""
    t = (title or '').strip()
    for rx, method in ((HASH_PART, 'hash'), (WORD_PART, 'part_word')):
        m = rx.match(t)
        if m and m.group(1).strip():
            return m.group(1).strip(), int(m.group(2)), method
    return None, None, None


# 'P159, N323, P160' and 'P 159', 'N-323'. P = positive (1-248), N = negative (1-365).
MITZVAH = re.compile(r'(?:^|[^A-Za-z])([PN])\s*-?\s*(\d{1,3})(?!\d)')
MITZVAH_MAX = {'P': 248, 'N': 365}


def mitzvos(title):
    """{'p': [...], 'n': [...]} in title order, numbers out of range ignored; None when there are none."""
    out = {'p': [], 'n': []}
    for m in MITZVAH.finditer(title or ''):
        k, n = m.group(1), int(m.group(2))
        lst = out[k.lower()]
        if 1 <= n <= MITZVAH_MAX[k] and n not in lst:
            lst.append(n)
    return out if out['p'] or out['n'] else None


# A talk among the niggunim: Heichal Negina's 'מקורות …' lectures, Nichoach Vol 10's 'SPEACH n' clips.
TALK = re.compile(r'מקורות|speach|speech', re.I)


def is_talk(title):
    return bool(TALK.search(title or ''))


HEBREW = re.compile(r'[֐-׿]')
LATIN = re.compile(r'[A-Za-z]')


def label_script(label):
    if HEBREW.search(label or ''):
        return 'hebr'
    return 'latn' if LATIN.search(label or '') else None


LEAD_NO = re.compile(r'^\s*(\d+)\s*-')


def label_no(label):
    m = LEAD_NO.match(label or '')
    return int(m.group(1)) if m else None


def strip_work(label, work_label):
    """The label without a leading '<work label> - ', or None when it does not start so (or nothing is left)."""
    if not label or not work_label:
        return None
    pre = work_label + ' - '
    if label.startswith(pre) and label[len(pre):].strip():
        return label[len(pre):].strip()
    return None


# A class of a maamar studied for its plain reading (girsa) or in depth (iyun): owner decision 3 (2026-12-11),
# one piece with two classes. The words as the titles and labels spell them.
GIRSA = re.compile(r'(?:^|[\s_(\-])(?:ו?ל?גירס[אה]|girsa|girsah)(?:$|[\s_)\-])', re.I)
IYUN = re.compile(r'(?:^|[\s_(\-])(?:ו?ל?עיונא|ו?לעיון|iyun|iyyun)(?:$|[\s_)\-])', re.I)


def study_mode(text):
    """'girsa', 'iyun', or None when the text names neither (or both)."""
    g, i = bool(GIRSA.search(text or '')), bool(IYUN.search(text or ''))
    return 'girsa' if g and not i else ('iyun' if i and not g else None)


_HEB_NUM = {'א': 1, 'ב': 2, 'ג': 3, 'ד': 4, 'ה': 5, 'ו': 6, 'ז': 7, 'ח': 8, 'ט': 9, 'י': 10, 'כ': 20, 'ל': 30,
            'מ': 40, 'נ': 50, 'ס': 60, 'ע': 70, 'פ': 80, 'צ': 90, 'ק': 100}


def _num(tok):
    t = re.sub('[\'"׳״]', '', tok)
    if t.isdigit():
        return int(t)
    if t in ('טו', 'טז'):
        return 15 if t == 'טו' else 16
    if not t or len(t) > 3 or any(c not in _HEB_NUM for c in t):
        return None
    v = [_HEB_NUM[c] for c in t]
    return sum(v) if all(a >= b for a, b in zip(v, v[1:])) else None


def numbered_division(title, words):
    """The numbers a title opens with after one of `words` (a work's division word: מאמר, אות, Mamar). Hebrew:
    the Hebrew numerals that follow, joined by ` - `, a space or a leading ו (`מאמר ו וז`, `אות ט - י - יא`),
    up to the first digit (` - 1` is the class number). English: the one number after the word (`Mamar 7
    Perek 1-2` -> [7]). [] when the title does not open so."""
    t = re.sub(r'^\d+\s*-\s*(?=\D)', '', (title or '').strip())
    m = re.match(r'^(%s)\s+(.*)$' % '|'.join(re.escape(w) for w in words), t, re.I)
    if not m:
        return []
    toks = [x for x in re.split(r'\s*-\s*|\s+', m.group(2)) if x]
    if re.search(r'[A-Za-z]', m.group(1)):
        return [int(toks[0])] if toks and toks[0].isdigit() else []
    out = []
    for tok in toks:
        if tok.isdigit():
            break
        n = _num(tok)
        if n is None and tok.startswith('ו'):
            n = _num(tok[1:])
        if n is None:
            break
        out.append(n)
    return out


# ---- team 4 (d1-12, order and courses): Hebrew part markers and second runs. Begin block. ----
# An otzer title that ends in a Hebrew part word: 'תניא פרק ז\' – חלק א\'', 'מאמר ... אלקים חלק ה׳'. The number is
# a Hebrew numeral (or digits). Otzer uploads many classes one part at a time, each part its own shiur, so this is
# the only place the parts of such a class are tied together (units.py `chelek_runs`). Not applied to HM titles:
# there `… חלק כ` is a Likkutei Sichos volume. A stem that ends in 'שיחות' is a volume too ('… ליקוטי שיחות חלק ל').
CHELEK_PART = re.compile(r'^(.*?)[\s\-–—,]*(?<![א-ת])חלק\s*([א-ת]{1,3}["״]?[א-ת]?|\d{1,3})\s*[\'׳]?\s*$')


def title_part_chelek(title):
    """(stem, n, 'chelek') for a title that ends in 'חלק <number>', else (None, None, None)."""
    t = (title or '').strip()
    m = CHELEK_PART.match(t)
    if not m:
        return None, None, None
    stem = m.group(1).strip(' -–—,')
    n = _num(m.group(2))
    if not stem or n is None or n < 1 or re.search(r'שיחות$', stem):
        return None, None, None
    return stem, n, 'chelek'


# A second run of a maamar on otzer: 'זאת חוקת תשכ"ט מסלול אחרת' (another track through the same maamar).
RUN_MARKER = re.compile(r'מסלול\s+(?:אחר|אחרת|שני|ב[\'׳]?)(?![א-ת])')


def run_marker(title):
    """True when an otzer class title says it is another run ('מסלול אחרת') of a maamar."""
    return bool(RUN_MARKER.search(title or ''))
# ---- team 4: end block. ----
