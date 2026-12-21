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
                         'מאמר ו וז - 1' -> [6, 7], 'אות ט - י - יא - 1' -> [9, 10, 11], 'Mamar 7 Perek 1-2' -> [7];
                         a later `פרק` is a sub-unit, skipped: 'מאמר ה פרק ג - מאמר ו - 1' -> [5, 6]
                                                                                            subjects (section)
  division_label(label, words)  (2026-12-18) a whole category label that is a division word and its numbers:
                         'Mamar 3' -> [3]; 'אות א - אות ו' (a range folder) -> []    subject_sources (section_word)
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
    up to the first digit (` - 1` is the class number). Any other word after the numbers is a sub-unit and is
    skipped (`מאמר ג (קיצור פרק ב)` -> [3]) until the division word comes again, whose number ends a range
    (`מאמר ה פרק ג - מאמר ו` -> [5, 6]; 2026-12-18). English: the one number after the word (`Mamar 7
    Perek 1-2` -> [7]). [] when the title does not open so."""
    t = re.sub(r'^\d+\s*-\s*(?=\D)', '', (title or '').strip())
    m = re.match(r'^(%s)\s+(.*)$' % '|'.join(re.escape(w) for w in words), t, re.I)
    if not m:
        return []
    toks = [x for x in re.split(r'\s*-\s*|\s+', m.group(2)) if x]
    if re.search(r'[A-Za-z]', m.group(1)):
        return [int(toks[0])] if toks and toks[0].isdigit() else []
    out, skip, again = [], False, False
    for tok in toks:
        if tok.isdigit():
            break
        if skip:
            # after a sub-unit (`פרק ג`), only the division word again names another section (2026-12-18)
            skip = tok not in words
            again = not skip
            continue
        # team 5: after a number, a leading ו is `and` (`מאמר ג וד` is 3 and 4, not 3 and 10)
        n = _num(tok) if not (out and tok.startswith('ו') and len(tok) > 1) else None
        if n is None and tok.startswith('ו'):
            n = _num(tok[1:])
        if n is None:
            if out and tok in words:
                again = True                 # `מאמר ה - מאמר ו`: the word again, then the number the range ends at
                continue
            if not out:
                break
            skip = True                      # `מאמר ה פרק ג`: the פרק is a sub-unit of maamar 5
            continue
        if again and out[-1] < n <= out[-1] + 20:
            out.extend(range(out[-1] + 1, n + 1))   # `מאמר ה פרק ג - מאמר ו` spans 5 to 6, as a title range does
        elif n not in out:
            out.append(n)
        again = False
    return out


def division_label(label, words):
    """The section numbers a whole label names when it is only a work's division word and its numbers: `Mamar 3`
    -> [3], `מאמר ב` -> [2], `מאמר ו וז` -> [6, 7]. [] for anything else, including a range folder that repeats the
    word (`אות א - אות ו`, `מאמר א - מאמר ו`: a folder of several sections, narrowed by its recordings' titles)
    and a label with more after the numbers (`Mamar 7 Perek 1-2`). For an HM category label under a work with
    `section_words` (subjects.py, subject_sources method `section_word`)."""
    t = (label or '').strip()
    m = re.match(r'^(%s)\s+(.*)$' % '|'.join(re.escape(w) for w in words), t, re.I)
    if not m:
        return []
    if re.search(r'[A-Za-z]', m.group(1)):
        return [int(m.group(2))] if re.fullmatch(r'\d{1,3}', m.group(2)) else []
    toks = [x for x in re.split(r'\s*-\s*|\s+', m.group(2)) if x]
    out = []
    for tok in toks:
        n = _num(tok) if not (out and tok.startswith('ו') and len(tok) > 1) else None
        if n is None and out and tok.startswith('ו'):
            n = _num(tok[1:])
        if n is None or tok.isdigit():
            return []
        out.append(n)
    return out


# ---- team 4 (d1-12, order and courses): second runs of a maamar. Begin block. ----
# (The otzer `חלק <n>` part marker is team 3's `rec_facts.OZ_CHELEK`; units.title_part_chelek reads it.)

# A second run of a maamar on otzer: 'זאת חוקת תשכ"ט מסלול אחרת' (another track through the same maamar).
RUN_MARKER = re.compile(r'מסלול\s+(?:אחר|אחרת|שני|ב[\'׳]?)(?![א-ת])')


def run_marker(title):
    """True when an otzer class title says it is another run ('מסלול אחרת') of a maamar."""
    return bool(RUN_MARKER.search(title or ''))


# An introduction to a maamar, not a run of it (data gap 23): 'כל השונה תרס"ז (הקדמה)', 'הקדמת המלקט', 'Introduction'.
INTRO_MARKER = re.compile(r'(?<![א-ת])הקדמ(?:ה|ת)(?![א-ת])|\bintroduction\b', re.I)


def intro_marker(title):
    """True when a class title says the class is an introduction (הקדמה, הקדמת ..., Introduction)."""
    return bool(INTRO_MARKER.search(title or ''))
# ---- team 4: end block. ----


# ---- data gap 17 (rec_facts.py, team 3): bidi controls in titles ---------------------------------------------
# Unicode bidi controls (LRM/RLM, the embeddings and overrides, the isolates, ALM) that some HM uploads carry.
BIDI = re.compile('[‎‏‪-‮⁦-⁩؜]')
# a part marker typed under a right-to-left override: logical '21#' displays as '#12'
RLO_PART = re.compile(r'(?<![#\d])(\d+)#\s*$')


def clean_title(title):
    """(title, method): the title without bidi control characters, method `strip_bidi`; when the title was under
    a right-to-left override (U+202E) and ends in digits then `#`, the marker as it displayed (`21#` -> `#12`),
    method `strip_bidi_rlo_part`. (title, None) when there is nothing to clean."""
    if not title or not BIDI.search(title):
        return title, None
    t = BIDI.sub('', title).strip()
    if '‮' in title:
        m = RLO_PART.search(t)
        if m:
            return t[:m.start()] + '#' + m.group(1)[::-1], 'strip_bidi_rlo_part'
    return t, 'strip_bidi'
# ---- end data gap 17 ------------------------------------------------------------------------------------------
