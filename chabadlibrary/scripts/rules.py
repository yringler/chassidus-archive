"""Derivation rules for chabadlibrary.org metadata, one place for each (tested in test_build.py).

- strip_markup: a heading without HTML tags, [ftnref_…]/[ftn_…]/[cup] markers and `*` note marks
  (heading_method = strip_markup).
- heb_year / volume_year: the year of a Toras Menachem volume heading ('שנת תשכ"ג' -> 5723).
- id_block: the 4-digit block of a BBVVVVSSSS id.
- heading_type / classify_tm_volume: maamar vs sicha (and other entry kinds) in Toras Menachem
  (genre_method = cl_id_block in volumes with two id blocks, cl_heading_type_word otherwise).
- opening_words: the first words of a maamar from its first page (opening_method = cl_first_page_words).

Inputs are untrusted third-party strings; these functions only read them.
"""
import html
import re

TAG_RE = re.compile(r'<[^>]*>')
SUP_RE = re.compile(r'<sup[^>]*>.*?</sup>', re.S)   # footnote numbers in newer pages
MARKER_RE = re.compile(r'\[/?(?:ftnref|ftn)[^\]]*\]|\[/?cup\]')
WS_RE = re.compile(r'\s+')
BIDI_RE = re.compile('[\u200e\u200f\u202a-\u202e]')   # invisible direction marks


def strip_markup(s):
    """Plain text of a heading or text fragment: tags, <sup> footnote numbers, footnote and drop-cap
    markers, `*` and invisible direction marks (U+200E/F, U+202A-E) removed, HTML entities decoded,
    whitespace collapsed."""
    s = MARKER_RE.sub('', s or '')
    s = SUP_RE.sub('', s)
    s = TAG_RE.sub(' ', s)
    s = html.unescape(s).replace('*', '')
    s = BIDI_RE.sub('', s)
    return WS_RE.sub(' ', s).strip()


GEMATRIA = {'ת': 400, 'ש': 300, 'ר': 200, 'ק': 100, 'צ': 90, 'ץ': 90, 'פ': 80, 'ף': 80, 'ע': 70,
            'ס': 60, 'נ': 50, 'ן': 50, 'מ': 40, 'ם': 40, 'ל': 30, 'כ': 20, 'ך': 20, 'י': 10, 'ט': 9,
            'ח': 8, 'ז': 7, 'ו': 6, 'ה': 5, 'ד': 4, 'ג': 3, 'ב': 2, 'א': 1}


def heb_year(s):
    """'תשכ"ג' or 'ה'תשכ"ג' -> 5723 (thousands assumed 5); None if no letters."""
    s = re.sub(r'^ה\'', '', s.strip())
    n = sum(GEMATRIA.get(c, 0) for c in s)
    return 5000 + n if n else None


def volume_year(heading):
    """The year of a Toras Menachem volume heading ('– א – שנת ה'שי"ת', 'עג - שנת תשל"ג - חלק רביעי')."""
    m = re.search(r'שנת\s+((?:ה\')?[א-ת"\']+)', heading or '')
    return heb_year(m.group(1)) if m else None


def id_block(node_id):
    """The 4-digit block of a BBVVVVSSSS id (1402660002 -> 266). None for other id shapes
    (the 11-digit 112000xxxxx ids of later additions)."""
    s = str(node_id)
    return int(s[2:6]) if len(s) == 10 else None


# A Toras Menachem entry heading that names its kind, after an optional 'בס"ד.' / 'ב"ה.' and an
# optional 'הוספה -'. Anything else is a bare date line, which is how the maamarim are headed.
TYPE_WORDS = [
    ('sicha', r'משיחות|משיחת|שיחות|שיחת|שיחה'),
    ('reshimas_devarim', r'ר"ד'),
    ('bracha', r'ברכת'),
    ('telegram', r'נוסח'),
    ('letter', r'מכתב'),
    ('front_matter', r'דף השער|מפתח|פתח דבר|תוכן'),
    ('other', r'הוספה|הערות|רשימ|השלמות|ענינה|מענה|יחידות|"הדרן"'),
]
SECTION_NO_RE = re.compile(r'^[א-ת]{1,2}\.\s')   # 'ד. כ"ק אדמו"ר … צוה לנגן ואמר מאמר …': a numbered
#                                               section of a talk, listed as an entry of its own
TYPE_RE = re.compile(r'^(?:(?:בס"ד|ב"ה)[.\s]*)?(?:הוספה\s*-\s*(?:(?:בס"ד|ב"ה)[.\s]*)?)?(?:'
                     + '|'.join(f'(?P<{k}>{p})' for k, p in TYPE_WORDS) + ')')


def heading_type(heading):
    """The kind a TM entry heading names ('sicha', 'reshimas_devarim', …), or None for a bare
    date line. An 'הוספה - <kind>' addition takes the kind it names; a heading that starts with a
    section number ('ד. …') is 'other'."""
    h = strip_markup(heading)
    if SECTION_NO_RE.match(h):
        return 'other'
    m = TYPE_RE.match(h)
    if not m:
        return None
    return next(k for k, _ in TYPE_WORDS if m.group(k))


def classify_tm_volume(entries):
    """{entry id: (genre, genre_method)} for the entries of one Toras Menachem volume.

    In a volume whose entries use exactly two 10-digit id blocks (vols 31-50, 5721-5727) the block
    in which most headings are bare date lines is the maamar block: its entries with a bare date
    line are 'maamar'; every other entry takes its heading_type ('sicha' when the heading names
    none, i.e. a bare date line outside the maamar block); method cl_id_block.
    Elsewhere (one block, or 112000xxxxx ids) an entry whose heading is a bare date line is 'maamar'
    and the rest take their heading_type; method cl_heading_type_word."""
    blocks = {}
    for e in entries:
        blocks.setdefault(id_block(e['id']), []).append(e)
    out = {}
    if len(blocks) == 2 and None not in blocks:
        def bare(b):
            return sum(1 for e in blocks[b] if heading_type(e.get('heading')) is None)
        mb = max(blocks, key=lambda b: (bare(b) / len(blocks[b]), b))
        for e in entries:
            t = heading_type(e.get('heading'))
            if id_block(e['id']) == mb and t is None:
                out[e['id']] = ('maamar', 'cl_id_block')
            else:
                out[e['id']] = (t or 'sicha', 'cl_id_block')
        return out
    for e in entries:
        out[e['id']] = (heading_type(e.get('heading')) or 'maamar', 'cl_heading_type_word')
    return out


OPENING_WORDS = 6
HEADING_END_RE = re.compile(r'</h[1-3]>')
PAGE_NUMBER_RE = re.compile(r'<h4 class="page-number"[^>]*>.*?</h4>', re.S)
# Word-exported pages (Toras Menachem vols 51-73, 5728-5733): a conditional comment and an <h2> holding only
# the page number come before the <h1> date heading; both are dropped before the heading is looked for
MSO_COMMENT_RE = re.compile(r'<!--\[if[^\]]*\]>.*?<!\[endif\]-->', re.S)
H2_PAGE_RE = re.compile(r'<h2[^>]*>((?:(?!</h2>).)*)</h2>', re.S)
PARA_SPLIT_RE = re.compile(r'\r?\n|</?p[^>]*>|<br\s*/?>')
NOTE_RES = [
    re.compile(r'^\([^()]*\)\.?$'),   # '(הנחה בלתי מוגה)' on a line of its own
    re.compile(r'^[–-].*[–-]$'),        # '– לפני התפלה, בחדרו הק' –'
    re.compile(r'^הנחה( בלתי מוגה)?\.?$'),   # Melukat: 'הנחה' on a line of its own, no brackets
]
BOLD_LINE_RE = re.compile(r'^(?:<b>[^<]*</b>|\[ftnref[^\]]*\]|\s)+$')   # a second heading line in bold
HEADING_LINE_RE = re.compile(r'^<h[1-3][^>]*>.*</h[1-3]>$')            # a second date heading (Melukat)
# Melukat: the first word (two letters or more) in bold, then a space and the next word ('<b>א</b>. ענין' is a
# numbered section, not a maamar's first word)
BOLD_FIRST_RE = re.compile(r'^<b>[\u05d0-\u05ea][\u05d0-\u05ea"\'\u05f3\u05f4]+</b>(?:\[ftnref[^\]]*\])*\s+[\u05d0-\u05ea]')
ONE_WORD_RE = re.compile(r'^[\u05d0-\u05ea"\'\u05f3\u05f4]+$')


def opening_words(text, n=OPENING_WORDS):
    """The first n words of a maamar from the text of its first page, or ''.

    Start after the entry's date-line heading (the first </h1>-</h3>; the whole page if there is
    none), drop page-number headings (<h4 class="page-number">), and split the rest into lines
    (CR/LF, <p>, <br>). Skip empty lines, lines that are one parenthesised note such as
    '(הנחה בלתי מוגה)', notes between dashes such as '– לפני התפלה, בחדרו הק' –', and lines that
    are only bold text (a second heading line); since C3 (Melukat) also a bare 'הנחה' line and further date
    headings (Melukat pages can have two <h3> lines). The maamar must start on the next line, in one of the three
    ways the site marks its first word:
      - the line starts with a [cup]…[/cup] drop cap;
      - (Melukat) the line starts with its first word in bold, '<b>וביום</b> שמחתכם', and goes on after it;
      - (newer Toras Menachem pages) the line is that first word alone in its own <p>, and the
        maamar continues on the line after it.
    On Word-exported pages (vols 51-73) a conditional comment and an <h2> that holds only the page number are
    dropped first; their first word then stands alone in a drop-cap frame, the second way above.
    Anything else gives '': a later [cup] opens a chapter, not the maamar. The words are taken
    with markup removed, never more than n."""
    if not text:
        return ''
    text = MSO_COMMENT_RE.sub('', text)
    text = H2_PAGE_RE.sub(lambda mm: '' if strip_markup(mm.group(1)).isdigit() else mm.group(0), text)
    m = HEADING_END_RE.search(text)
    rest = PAGE_NUMBER_RE.sub('\n', text[m.end():] if m else text)
    lines = [ln.strip() for ln in PARA_SPLIT_RE.split(rest)]
    lines = [ln for ln in lines if strip_markup(ln)]
    while lines and (any(r.match(strip_markup(lines[0])) for r in NOTE_RES)
                     or BOLD_LINE_RE.match(lines[0]) or HEADING_LINE_RE.match(lines[0])):
        lines.pop(0)
    if not lines:
        return ''
    if lines[0].startswith('[cup]') or BOLD_FIRST_RE.match(lines[0]):
        body = lines[0]
    elif ONE_WORD_RE.match(strip_markup(lines[0])) and len(lines) > 1:
        body = lines[0] + ' ' + lines[1]
    else:
        return ''
    # a tag between a word and its comma (Word-exported pages) leaves 'לי , ר"ת': the comma goes back to its word
    words = re.sub(r' ([,.;:])', r'\1', strip_markup(body)).split(' ')
    return ' '.join(w for w in words[:n] if w)
