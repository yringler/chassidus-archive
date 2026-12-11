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
