"""Stage `ext_sources` (pipeline d1-7): the external maamar lists committed in this repo, one row per list entry,
linked to each other and to the canonical piece layer of the `pieces` stage. Findings, counts and examples:
../docs/external-sources.md; columns: ../data/README.md (`ext_maamarim/`, the d1-7 columns of `pieces/`).

Inputs (committed data only, never raw captures; pinned in raw/SHA256SUMS through inputs.py):
  chabadorg/data/nodes          chabad.org Torah Texts: Melukat, Toras Menachem `מאמר …` entries, Torah Ohr,
                                Likkutei Torah, the Lessons in Sefer HaMaamarim books
  chabadlibrary/data/nodes, openings   chabadlibrary.org: Melukat, Ayin-Beis, Toras Menachem maamarim, the
                                Rayatz Sefer HaMaamarim, Toras Shmuel, Maamarei Admur HaZaken, Kuntres uMaayan
  hebrewbooks/data/hemshech_toc.json, vocab_crosswalk.json   the Kehot מפתח of both hemshechim

1. Entries (`ext_maamarim/`). Every field is a source field or tree position, except these text derivations,
   each with its method column (rules in this file, tests in test_ext_sources.py):
     opening_he  co_title (Melukat / Toras Menachem `מאמר <opening> <year>`: the words between), co_leaf_title
                 (Torah Ohr, Likkutei Torah: the leaf title is the opening), co_lessons_chapter (the Lessons
                 books: the Hebrew chapter title before ` - אות`), cl_first_page_words (chabadlibrary openings/),
                 cl_heading (a chabadlibrary entry headed by its opening, not a date line), hb_dibur (מפתח)
     year        co_title_year, co_parent_year (the Toras Menachem year node), cl_heading_year, cl_volume_year,
                 cl_heading_carried (an Ayin-Beis heading with no year it can read takes the one before),
                 hb_toc (hemshech_toc.json `year`), co_title_en_year (Lessons, `5742` in the English title)
     occasion_he the chabadlibrary heading without `בס"ד.` (cl_heading), the מפתח `said` (hb_said); its cal and
                 parsha sids come from subjects.extract_title (occasion_method `title_rule`)
2. same_as: entries of two lists that are one maamar, joined (never two entries of one list), in this order:
     listed_twice  one maamar twice in chabad.org's Toras Menachem: same year, opening and first-print note
     opening_year  (d1-8: first between the two Melukat lists, whose chabadlibrary openings are captured since C3)
                   the same year and openings that agree (below), unique in each list
     opening_seq_year  (d1-8) Melukat: one opening twice in a year, as many times in both lists and agreeing with
                   nothing else left: zipped in book order
     opening_seq_book  (d1-8) Melukat: the same, for a chabadlibrary heading with no year, against the chabad.org
                   entries left in any year
     seq_year      chabad.org and chabadlibrary Melukat entries still unpaired, zipped in book order within a year
                   when both lists have the same number left
     opening_year  any two lists: the same year (or the same undated book) and openings that agree, unique in each
3. Matching (each with its method; only a unique candidate is taken):
     pieces: a piece of rebbe R and year Y (or undated, of work W) against the entry groups of R's books of
     that year (or of W): its opening words (sid and label) agree with a group's opening. The method names the
     entry that agreed: chabadorg_title_year, chabadorg_toc_parsha (Torah Ohr / Likkutei Torah; a tie is broken
     by the parsha of the piece's recordings), cl_opening_year, cl_heading, hb_opening; a hemshech piece with a
     `list_ref` takes its מפתח row through the hand-made crosswalk first (toc_number).
     recordings with no piece in a maamar path, with one year: a Hebrew title as above (chabadorg_title_year,
     cl_opening_year); an English title by transliteration (chabadorg_translit_year, `translit_match`).
   Openings agree when their first min(3, both lengths) words are equal by `wskel` (spelling skeleton:
   quotes, ו and י inside a word, final letters, the Name's spellings, ABBREV), and that is at least two words
   unless one side is a single word.
4. Apply: two pieces one group places are joined (pieces.Joiner, the method above); a recording placed by its own
   title or transliteration gets the group's pieces, or a new piece minted from the group's opening
   (`piece:<rebbe of the year>:<year>:<words>`, pieces `sid_method` = the method); recordings whose piece was
   only `none`/`dibur_only` (otzer) take the method of the group that placed their piece. pieces/ gains
   work (where null, or confirming `recordings`), year (where null), volume, order and the external refs, and a
   piece with a work hangs under that work's volume section when the data has one (owner decision 4).
5. Review: `hemshech_source_diff` rows (the review stage adds them) where the crosswalk, the מפתח or
   chabadlibrary's Ayin-Beis list differs from data/vocab/hemshechim.json; the owner edits that file.

ctx.state: ext_sources.review_rows (list of review row dicts without key/status), ext_sources.before
(recordings with a piece by method before this stage).
Self-tests: python3 -I scripts/test_ext_sources.py
"""
import collections
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ids  # noqa: E402
import norm as N  # noqa: E402

OVERRIDES = ()

# chabad.org books: aid -> (list name, our work id or None, rebbe)
CO_BOOKS = {3139962: ('melukat', 'sefer_hamaamarim_melukat', 'rebbe'),
            2988329: ('toras_menachem', 'toras_menachem', 'rebbe'),
            5899302: ('torah_or', 'torah_or', 'admur_hazaken'),
            5899303: ('likkutei_torah', 'likkutei_torah', 'admur_hazaken'),
            3797971: ('lessons', None, 'rebbe'), 6969418: ('lessons', None, 'rebbe'), 531523: ('lessons', None, None)}
# chabadlibrary books: id -> (list name, work id, rebbe)
CL_BOOKS = {1500000000: ('melukat', 'sefer_hamaamarim_melukat', 'rebbe'),
            3600000000: ('ayin_beis', 'hemshech_ayin_beis', 'rashab'),
            1400000000: ('toras_menachem', 'toras_menachem', 'rebbe'),
            2700000000: ('sefer_hamaamarim_rayatz', 'sefer_hamaamarim', 'rayatz'),
            2000000000: ('toras_shmuel', None, 'maharash'),
            2100000000: ('maamarei_admur_hazaken', 'maamarei_admur_hazaken', 'admur_hazaken'),
            4400000000: ('kuntres_umaayan', 'kuntres_umaayan', 'rashab')}
HB_WORK = {'samach-vav': 'hemshech_samach_vav', 'ayin-beis': 'hemshech_ayin_beis'}
# which list an entry's url and order are taken from first (pieces: ext_url, volume, ext_ord)
PREFER = ('chabadorg:melukat', 'chabadlibrary:melukat', 'hebrewbooks:samach-vav', 'hebrewbooks:ayin-beis',
          'chabadlibrary:ayin_beis', 'chabadorg:torah_or', 'chabadorg:likkutei_torah',
          'chabadlibrary:toras_menachem', 'chabadorg:toras_menachem', 'chabadlibrary:sefer_hamaamarim_rayatz',
          'chabadlibrary:toras_shmuel', 'chabadlibrary:maamarei_admur_hazaken', 'chabadlibrary:kuntres_umaayan',
          'chabadorg:lessons')
METHODS = ('chabadorg_title_year', 'chabadorg_toc_parsha', 'cl_opening_year', 'cl_heading', 'toc_number',
           'hb_opening', 'chabadorg_translit_year')
REC_METHODS = ('chabadorg_title_year', 'cl_opening_year', 'chabadorg_translit_year')

# ------------------------------------------------------------------ text rules

# whole-word abbreviations of the lists and titles, written out (after N.norm: quotes gone)
ABBREV = {'יוט': 'יום טוב', 'רה': 'ראש השנה', 'להע': 'להבין ענין', 'והי': 'והיה', 'יהי': 'יהיה', 'תהי': 'תהיה',
          'אדהז': 'אדמור הזקן', 'בשה': 'בשעה', 'שהש': 'שיר השירים', 'יוהכ': 'יום הכפורים', 'שמעצ': 'שמיני עצרת',
          'אר': 'אמר ר', 'תר': 'תנו רבנן'}         # d1-8: chabad.org's Melukat titles `א"ר אושעיא`, `ת"ר מצות`
NAME = {'ה', 'הוי', 'הויה', 'השם', 'הוייה', 'יהוה', 'הוית'}
FINAL = str.maketrans('ךםןףץ', 'כמנפצ')
_YEAR_SPECIAL = {'העתר': 5675, 'עתרו': 5676, 'שית': 5710, 'רצב': 5692, 'רצג': 5693, 'צבר': 5692}
HEB = re.compile('[א-ת]')


def wskel(w):
    """One word's spelling skeleton: the Name's spellings are `ה`; final letters unified; a final ה after י dropped
    (`בפומיה` = `בפומי'`); ו and י dropped after the first letter."""
    w = N.strip_quotes(w).translate(FINAL)
    if w in NAME:
        return 'ה'
    if len(w) > 3 and w.endswith('יה'):          # בפומיה = בפומי' (abbreviated, quote dropped by norm)
        w = w[:-1]
    return w[:1] + ''.join(c for c in w[1:] if c not in 'וי')


def owords(text, n=6):
    """The opening words of a text as skeletons (ABBREV written out first), at most n."""
    out = []
    # d1-8: a gloss in brackets inside the opening is not part of it (`מצותה (של נ"ח) משתשקע`); a closing bracket
    # stays (`מזמור שיר (א)`, `להבין הטעם (אדם כי יקריב)` name which maamar)
    text = re.sub(r'\([^()]*\)(?=\s*[א-ת])', ' ', text or '')
    for w in N.norm(text).split():
        if not HEB.search(w):
            continue
        for x in ABBREV.get(N.strip_quotes(w), w).split():
            out.append(wskel(x))
    return out[:n]


def agree(a, b):
    """Two openings agree: their first min(3, len a, len b) skeleton words are equal, at least two of them unless
    one side has a single word."""
    if not a or not b:
        return False
    k = min(3, len(a), len(b))
    if k < 2 and min(len(a), len(b)) > 1:
        return False
    return a[:k] == b[:k]


def ext_year(text):
    """The Hebrew year a list heading names (5xxx), or None: N.find_year with punctuation stripped, then the
    spellings it does not read (`העת"ר` = 5675, `ה'שי"ת` = 5710, the Rayatz `צב"ר`, `רצ"ג`)."""
    t = re.sub(r'[.,;:()\[\]]', ' ', N.unify_quotes(N.strip_marks(text or '')))
    t = re.sub(r'(?<!\S)ש"ת(?=\s+\S)', ' ', t)          # 2026-12-22: `ש"ת, עתר"ו`: Shabbos Teshuvah, not 5700
    y = N.find_year(t)
    if y:
        return y
    for tok in t.split():
        r = tok[2:] if tok.startswith("ה'") else tok
        if '"' in r:
            v = _YEAR_SPECIAL.get(N.strip_quotes(r))
            if v:
                return v
    return None


def co_title(title):
    """A chabad.org `מאמר <opening> <year>` title -> (opening, year); (None, None) when it is not one."""
    t = (title or '').strip()
    if not t.startswith('מאמר '):
        return None, None
    t = t[5:].strip()
    toks = t.split()
    y = ext_year(toks[-1]) if toks else None
    if y:
        t = ' '.join(toks[:-1])
    return t, y


def clean_label(opening):
    """A piece label from a list opening: up to the first comma, period or גו' / כו'."""
    t = re.split(r"[,.:]|\s(?:גו|כו)'", N.unify_quotes(opening or ''))[0].strip()
    return t or (opening or '').strip()


def ordinal(sid, label):
    """The marker that tells two maamarim of one opening apart: a trailing number of the sid (`כי_תשמע_2`) or
    `(א)`/`(ב)` at the end of the label; None if neither."""
    m = re.search(r'_(\d+)$', sid or '')
    if m:
        return int(m.group(1))
    m = re.search(r'\(([א-י])\)\s*$', label or '')
    return ' אבגדהוזחטי'.index(m.group(1)) if m else None


def occasion(heading):
    """A chabadlibrary heading without its `בס"ד.` / `ב"ה` opener and the trailing period."""
    h = re.sub(r'^\s*(בס"ד|ב"ה)[.,]?\s*', '', N.unify_quotes(heading or '')).strip()
    return h.rstrip('. ,') or None


def is_date_line(heading):
    return bool(re.match(r'^\s*\[?\s*(בס"ד|ב"ה)', N.unify_quotes(heading or '')))


# ---- transliteration (English titles of HM maamarim)

HEB_CLASS = {'ב': 'B', 'ג': 'G', 'ד': 'D', 'ה': 'H', 'ז': 'Z', 'ח': 'X', 'ט': 'T', 'כ': 'KX', 'ל': 'L', 'מ': 'M',
             'נ': 'N', 'ס': 'S', 'פ': 'PF', 'צ': 'C', 'ק': 'K', 'ר': 'R', 'ש': 'S', 'ת': 'TS'}
EN_DI = {'sh': 'S', 'ch': 'XK', 'kh': 'X', 'tz': 'C', 'ts': 'C', 'ph': 'F', 'th': 'TS', 'zh': 'Z', 'gh': 'G'}
EN_ONE = {'b': 'B', 'v': 'BV', 'w': 'V', 'g': 'G', 'j': 'G', 'd': 'D', 'h': 'HX', 'z': 'ZC', 't': 'TS', 'k': 'K',
          'c': 'K', 'q': 'K', 'l': 'L', 'm': 'M', 'n': 'N', 's': 'S', 'p': 'PF', 'f': 'FP', 'r': 'R', 'x': 'K'}
EN_PREFIX = {'ve', 'v', 'u', 'va', 'vi', 'vo', 'ha', 'he', 'ho', 'hu'}


def heb_seq(word):
    """A Hebrew word as consonant classes: [(classes, optional)]. א ע י dropped; a word-final ה dropped; ו is V at
    the end of a word or doubled, else optional (a vowel or a v); a doubled letter counts once."""
    w = N.strip_quotes(N.strip_marks(word)).translate(FINAL)
    out = []
    i = 0
    while i < len(w):
        c = w[i]
        if c in 'אעי':
            i += 1
            continue
        if c == 'ו':
            if w[i:i + 2] == 'וו' or i == len(w) - 1 or i == 0:
                out.append(('V', False))
                i += 2 if w[i:i + 2] == 'וו' else 1
            else:
                out.append(('V', True))
                i += 1
            continue
        if c == 'ה' and i == len(w) - 1 and i > 0:
            i += 1
            continue
        cl = HEB_CLASS.get(c)
        if cl and not (i > 0 and w[i - 1] == c):        # a doubled letter counts once
            out.append((cl, False))
        i += 1
    return out


def heb_variants(word):
    """The word, and without a leading ו or ה (conjunction, article) when it has three letters or more."""
    w = N.strip_quotes(word)
    vs = [heb_seq(w)]
    if len(w) > 2 and w[0] in 'וה':
        vs.append(heb_seq(w[1:]))
    return vs


def en_seq(word):
    """An English word as consonant classes; vowels, y and apostrophes dropped; a final h after a vowel dropped; a
    doubled letter once."""
    w = re.sub(r"[^a-z]", '', word.lower())
    if len(w) > 2 and w.endswith('h') and w[-2] in 'aeiou':
        w = w[:-1]
    out, i, prev = [], 0, ''
    while i < len(w):
        cl = EN_DI.get(w[i:i + 2])
        if cl:
            tok, i = w[i:i + 2], i + 2
        else:
            cl, tok = EN_ONE.get(w[i]), w[i]
            i += 1
        if cl and tok != prev:                  # a doubled letter (`ll`, `ss`) counts once
            out.append(cl)
        prev = tok if cl else ''
    return out


def en_variants(word):
    """The word, and without a prefix segment (`Ve`Nacha, `u`Lecachtem, `Ha`Shlishi, `B'`… is kept) that ends at
    an internal capital or apostrophe."""
    vs = [en_seq(word)]
    m = re.match(r"^([A-Za-z]{1,2})(?:'|(?=[A-Z]))(.+)$", word)
    if m and m.group(1).lower() in EN_PREFIX:
        vs.append(en_seq(m.group(2)))
    return vs


def seq_dist(h, e):
    """Edit distance between a Hebrew class sequence (optional items delete for free) and an English one; two
    items match when their class sets meet."""
    n, m = len(h), len(e)
    d = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        d[i][0] = d[i - 1][0] + (0 if h[i - 1][1] else 1)
    for j in range(1, m + 1):
        d[0][j] = j
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            same = bool(set(h[i - 1][0]) & set(e[j - 1]))
            d[i][j] = min(d[i - 1][j] + (0 if h[i - 1][1] else 1), d[i][j - 1] + 1,
                          d[i - 1][j - 1] + (0 if same else 1))
    return d[n][m]


def word_dist(hw, ew):
    """Best distance over both words' variants; None when above the tolerance (1, or 0 for words of at most two
    consonants)."""
    best = None
    for h in heb_variants(hw):
        for e in en_variants(ew):
            if not e or not [x for x in h if not x[1]]:
                continue
            dd = seq_dist(h, e)
            if max(len(e), len([x for x in h if not x[1]])) <= 2 and dd:
                continue
            if dd <= 1 and (best is None or dd < best):
                best = dd
    return best


def en_words(title):
    """The English opening of a recording title: `3-VeNacha Oluv (5714)` -> ['VeNacha', 'Oluv']."""
    t = re.sub(r'^\s*\d+\s*[-.]\s*', '', title or '')
    t = re.sub(r'\(.*?\)', ' ', t)
    t = re.sub(r'\s[-–]\s.*$', '', t)
    t = re.sub(r'\b(part|chapter|#)\s*\d+.*$', '', t, flags=re.I)
    return [w for w in re.split(r'[\s,]+', t) if re.search('[A-Za-z]', w) and not w.isdigit()]


def translit_score(eng, heb_text):
    """Total distance of an English opening against a Hebrew one, word by word from the start (the Hebrew may
    run on); None when a word is beyond tolerance or the Hebrew is too short to check the English."""
    hw = [w for w in N.norm(heb_text or '').split() if HEB.search(w)]
    if not eng or not hw:
        return None
    k = min(len(eng), len(hw))
    if k < len(eng) and k < 3:
        return None
    tot = 0
    for a, b in zip(hw[:k], eng[:k]):
        dd = word_dist(a, b)
        if dd is None:
            return None
        tot += dd
    return tot


def translit_match(eng, cands):
    """cands: {group: [hebrew openings]}. The one group whose best score passes, or the best one when it is exact
    (0) and the next is not, or at least 2 below the next; else None."""
    scores = []
    for g, opens in cands.items():
        s = [x for x in (translit_score(eng, o) for o in opens) if x is not None]
        if s:
            scores.append((min(s), g))
    scores.sort(key=lambda x: (x[0], str(x[1])))
    if not scores:
        return None
    if len(scores) == 1 or scores[0][0] + 2 <= scores[1][0] or (scores[0][0] == 0 < scores[1][0]):
        return scores[0][1]
    return None


# ------------------------------------------------------------------ 1. entries

def _entry(src, ext_id, lst, book, rebbe, **kw):
    e = {'src': src, 'ext_id': str(ext_id), 'list': f'{src}:{lst}', 'book': book, 'rebbe': rebbe, 'volume': None,
         'volume_method': None, 'section_he': None, 'ord': None, 'kind': 'maamar', 'opening_he': None,
         'opening_method': None, 'title_en': None, 'year': None, 'year_method': None, 'occasion_he': None,
         'occasion_method': None, 'cal': [], 'parsha': [], 'url': None}
    e.update(kw)
    return e


def co_entries(nodes):
    by_aid = {r['aid']: r for r in nodes}
    kids = collections.defaultdict(list)
    for r in nodes:
        if r['parent_aid'] is not None:
            kids[r['parent_aid']].append(r)
    out = []
    for r in sorted(nodes, key=lambda r: r['aid']):
        b = CO_BOOKS.get(r['book_aid'])
        if not b or r['depth'] == 0:
            continue
        lst, work, rebbe = b
        par = by_aid.get(r['parent_aid'])
        if lst in ('melukat', 'toras_menachem') and r['is_leaf']:
            op, y = co_title(r['title_he'])
            if lst == 'toras_menachem' and op is None:
                continue
            ym = 'co_title_year' if y else None
            if not y and lst == 'toras_menachem':
                y, ym = ext_year(par['title_he']), 'co_parent_year'
            out.append(_entry('chabadorg', r['aid'], lst, work, rebbe, section_he=par['title_he'], ord=r['ord'],
                              kind='maamar' if op else 'note', opening_he=op or None,
                              opening_method='co_title' if op else None, year=y, year_method=ym if y else None,
                              url=r['url'], path=r['path_ord'], subtitle=r['subtitle_he']))
        elif lst in ('torah_or', 'likkutei_torah') and r['is_leaf']:
            t = r['title_he'].strip()
            kind = 'biur' if re.match(r'^(ביאור|קיצור|הוספה|הגהה)', t) else 'maamar'
            out.append(_entry('chabadorg', r['aid'], lst, work, rebbe, section_he=par['title_he'], ord=r['ord'],
                              kind=kind, opening_he=t if kind == 'maamar' else None,
                              opening_method='co_leaf_title' if kind == 'maamar' else None, url=r['url'],
                              path=r['path_ord']))
        elif lst == 'lessons':
            is_m = (r['depth'] == 1 and not r['is_leaf']) or (r['book_aid'] == 531523 and ext_year(r['title_he']))
            if not is_m:
                continue
            ch = sorted(kids.get(r['aid'], []), key=lambda x: x['ord'])
            heb = r['title_he'] if HEB.search(r['title_he']) else \
                next((re.split(r'\s[-–]\s', c['title_he'])[0] for c in ch if HEB.search(c['title_he'])), None)
            y, ym = ext_year(heb), 'co_title_year'
            if not y:
                m = re.search(r'\b(5[67]\d\d)\b', r['title_en'] or '')
                y, ym = (int(m.group(1)), 'co_title_en_year') if m else (None, None)
            op = heb
            if op and y and ext_year(op.split()[-1]):
                op = ' '.join(op.split()[:-1])
            reb = rebbe if (y or 0) >= 5710 else ('rayatz' if y else None)
            out.append(_entry('chabadorg', r['aid'], lst, None, reb, ord=r['ord'], opening_he=op,
                              opening_method='co_lessons_chapter' if op else None, title_en=r['title_en'] or None,
                              year=y, year_method=ym if y else None, occasion_he=r['subtitle_en'] or None,
                              occasion_method='co_subtitle_en' if r['subtitle_en'] else None, url=r['url'],
                              path=r['path_ord']))
    return out


def cl_entries(nodes, openings):
    by = {r['cl_id']: r for r in nodes}
    ops = {r['cl_id']: r for r in openings}
    kids = collections.defaultdict(list)
    for r in nodes:
        kids[r['parent_id']].append(r)
    out = []
    for book, (lst, work, rebbe) in CL_BOOKS.items():
        def walk(nid, chain):
            for c in sorted(kids.get(nid, []), key=lambda x: x['ord']):
                if c['node_type'] == 'section':
                    walk(c['cl_id'], chain + [c])
                elif c['node_type'] == 'entry':
                    yield_entry(c, chain)

        carried = [None]

        def yield_entry(c, chain):
            h = c['heading']
            vol = chain[0] if chain else None
            sec = chain[-1] if chain else None
            kind, op, om = 'maamar', None, None
            y, ym = None, None
            if lst == 'toras_menachem':
                if c['genre'] != 'maamar':
                    return
                y, ym = ext_year(vol['heading']), 'cl_volume_year'
            elif lst in ('melukat', 'ayin_beis'):
                y, ym = ext_year(h), 'cl_heading_year'
                if lst == 'ayin_beis':
                    if y:
                        carried[0] = y
                    elif carried[0]:
                        y, ym = carried[0], 'cl_heading_carried'
                if h.lstrip().startswith('[') or re.match(r'^\s*(בס"ד\.?\s*)?(הערות|רשימה|הוספה)', h):
                    kind = 'note'
                if 'שלא נאמר' in h:
                    kind = 'note'
            else:                                  # books whose entries are headed by their opening
                y, ym = (ext_year(sec['heading']), 'cl_volume_year') if sec else (None, None)
                if lst == 'kuntres_umaayan':
                    kind = 'section'
                elif is_date_line(h):
                    pass
                elif re.match(r'^(מאמרים|הוספות|הנחות|הוספה|נוסח|קיצור|הגהות)', h):
                    kind = 'note'
                else:
                    op, om = re.sub(r'\s*כו\'?\s*$', '', h).strip(), 'cl_heading'
            o = ops.get(c['cl_id'])
            if o and o['opening_he']:
                op, om = o['opening_he'], 'cl_first_page_words'
            occ = occasion(h) if is_date_line(h) or lst in ('melukat', 'ayin_beis', 'toras_menachem') else None
            out.append(_entry('chabadlibrary', c['cl_id'], lst, work, rebbe,
                              volume=vol['ord'] if vol and lst in ('melukat', 'ayin_beis', 'toras_menachem') else None,
                              volume_method='cl_tree' if vol and lst in ('melukat', 'ayin_beis', 'toras_menachem') else None,
                              section_he=sec['heading'] if sec else None, ord=c['ord'], kind=kind,
                              opening_he=op, opening_method=om, year=y, year_method=ym if y else None,
                              occasion_he=occ, occasion_method='cl_heading' if occ else None, url=c['url'],
                              path=(f"{vol['ord']}." if vol else '') + str(c['ord'])))
        walk(book, [])
    return out


def hb_entries(toc):
    out = []
    for r in toc['rows']:
        out.append(_entry('hebrewbooks', f"{r['book_id']}:{r['no']}", r['hemshech'], HB_WORK[r['hemshech']],
                          'rashab', volume=r['volume'], volume_method='hb_toc', ord=r['no'],
                          opening_he=r['dibur'], opening_method='hb_dibur', year=r['year'], year_method='hb_toc',
                          occasion_he=r['said'], occasion_method='hb_said' if r['said'] else None,
                          path=str(r['no'])))
    return out


# ------------------------------------------------------------------ 2. same_as

class Groups:
    """Union-find over entry keys; a group never holds two entries of one list."""

    def __init__(self, entries):
        self.e = entries
        self.parent = {k: k for k in entries}
        self.lists = {k: {entries[k]['list']} for k in entries}
        self.how = {}

    def find(self, k):
        while self.parent[k] != k:
            self.parent[k] = self.parent[self.parent[k]]
            k = self.parent[k]
        return k

    def join(self, a, b, how, same_list=False):
        ra, rb = self.find(a), self.find(b)
        if ra == rb or (self.lists[ra] & self.lists[rb] and not same_list):
            return False
        lo, hi = sorted((ra, rb))
        self.parent[hi] = lo
        self.lists[lo] |= self.lists.pop(hi)
        self.how.setdefault(a, how)
        self.how.setdefault(b, how)
        return True

    def members(self):
        g = collections.defaultdict(list)
        for k in self.parent:
            g[self.find(k)].append(k)
        return {r: sorted(m) for r, m in g.items()}


def link(entries):
    """Groups over {key: entry} (module docstring, rule 2); returns (Groups, {method: joins})."""
    G = Groups(entries)
    n = collections.Counter()
    co = collections.defaultdict(list)
    cl = collections.defaultdict(list)
    for k, e in entries.items():
        if e['kind'] != 'maamar' or not e['year']:
            continue
        if e['list'] == 'chabadorg:melukat':
            co[e['year']].append(k)
        elif e['list'] == 'chabadlibrary:melukat':
            cl[e['year']].append(k)

    def order(k):
        return [int(x) for x in entries[k]['path'].split('.')]
    # one maamar listed twice in chabad.org's Toras Menachem (`על כן קראו` 5713 in its year and again in a later
    # node), with the same year, opening and first-print note: listed_twice
    twice = collections.defaultdict(list)
    for k, e in sorted(entries.items()):
        if e['list'] == 'chabadorg:toras_menachem' and e['opening_he'] and e.get('subtitle'):
            twice[(e['year'], ' '.join(owords(e['opening_he'])), e['subtitle'])].append(k)
    for _t, ks in sorted(twice.items(), key=lambda kv: str(kv[0])):
        for k in ks[1:]:
            if G.join(ks[0], k, 'listed_twice', same_list=True):
                n['listed_twice'] += 1
    # opening_year: per (year or undated book), openings that agree, unique in each list. Since d1-8 chabadlibrary
    # Melukat has openings (C3), so the two Melukat lists are paired by opening first; seq_year then zips, in book
    # order, only what is left in a year, when both lists have the same number left
    pool = collections.defaultdict(list)
    mel = collections.defaultdict(list)
    for k, e in sorted(entries.items()):
        if e['kind'] == 'maamar' and e['opening_he']:
            pool[e['year'] or ('book', e['book'])].append(k)
            if e['list'] in ('chabadorg:melukat', 'chabadlibrary:melukat') and e['year']:
                mel[e['year']].append(k)
    _opening_pass(G, entries, mel, n)

    def left(ks):
        return [k for k in ks if len(G.lists[G.find(k)] & {'chabadorg:melukat', 'chabadlibrary:melukat'}) < 2]
    # opening_seq_year: one opening twice in a year (`פדה בשלום` 5741, `אתם נצבים` 5739), the same number of times in
    # both lists and agreeing with nothing else left: zipped in book order
    def zip_same(a, b, how, least):
        ow = {k: owords(entries[k]['opening_he']) for k in a + b}
        for k in b:
            same_b = sorted((j for j in b if agree(ow[k], ow[j])), key=order)
            same_a = sorted((j for j in a if agree(ow[k], ow[j])), key=order)
            if len(same_b) >= least and len(same_a) == len(same_b) and \
                    all({i for i in b if agree(ow[j], ow[i])} == set(same_b) for j in same_a):
                for x, z in zip(same_a, same_b):
                    if G.join(x, z, how):
                        n[how] += 1
    for y in sorted(co):
        zip_same(left(co[y]), left(cl.get(y, [])), 'opening_seq_year', 2)
    # opening_seq_book: a chabadlibrary Melukat heading with no year (the year is on a second heading line of the
    # page, `אור לערב חג הסוכות, ה'תשל"ו`): against the chabad.org Melukat entries left in any year, the same rule
    zip_same(left([k for ks in co.values() for k in ks]),
             left([k for k, e in sorted(entries.items()) if e['list'] == 'chabadlibrary:melukat' and
                   e['kind'] == 'maamar' and not e['year'] and e['opening_he']]), 'opening_seq_book', 1)
    for y in sorted(co):
        a, b = sorted(left(co[y]), key=order), sorted(left(cl.get(y, [])), key=order)
        if len(a) == len(b):
            for x, z in zip(a, b):
                if G.join(x, z, 'seq_year'):
                    n['seq_year'] += 1
    _opening_pass(G, entries, pool, n)
    return G, n


def _opening_pass(G, entries, pool, n):
    """opening_year joins over pool {year or ('book', b): [entry keys]} (rule in link)."""
    for _y, ks in sorted(pool.items(), key=lambda kv: str(kv[0])):
        ow = {k: owords(entries[k]['opening_he']) for k in ks}
        for k in ks:
            by_list = collections.defaultdict(list)
            for j in ks:
                if entries[j]['list'] != entries[k]['list'] and agree(ow[k], ow[j]):
                    by_list[entries[j]['list']].append(j)
            for lst, js in sorted(by_list.items()):
                if len({G.find(j) for j in js}) != 1:            # unique in that list (one maamar listed twice
                    continue                                    # counts once: listed_twice)
                j = js[0]
                back = {G.find(i) for i in ks if entries[i]['list'] == entries[k]['list'] and agree(ow[i], ow[j])}
                if back == {G.find(k)} and G.join(k, j, 'opening_year'):
                    n['opening_year'] += 1


# ------------------------------------------------------------------ 3. matching

class Matcher:
    """Candidate groups by (rebbe, year) and by undated book, with each group's openings by list."""

    def __init__(self, entries, G, parsha_of_section):
        self.e, self.G = entries, G
        self.by_year = collections.defaultdict(set)
        self.by_book = collections.defaultdict(set)
        self.opens = collections.defaultdict(list)     # root -> [(entry key, words)]
        for k, e in entries.items():
            if e['kind'] != 'maamar':
                continue
            r = G.find(k)
            if e['year'] and e['rebbe']:
                self.by_year[(e['rebbe'], e['year'])].add(r)
            if e['book']:
                self.by_book[e['book']].add(r)
            if e['opening_he']:
                self.opens[r].append((k, owords(e['opening_he'])))
        self.parsha_of_section = parsha_of_section

    def method(self, k):
        e = self.e[k]
        if e['src'] == 'chabadorg':
            return 'chabadorg_toc_parsha' if e['book'] in ('torah_or', 'likkutei_torah') else 'chabadorg_title_year'
        if e['src'] == 'hebrewbooks':
            return 'hb_opening'
        return 'cl_opening_year' if e['opening_method'] == 'cl_first_page_words' else 'cl_heading'

    def hits(self, words, roots):
        out = {}
        for r in sorted(roots):
            ks = [k for k, ow in self.opens.get(r, []) if agree(words, ow)]
            if ks:
                ks.sort(key=lambda k: (PREFER.index(self.e[k]['list']) if self.e[k]['list'] in PREFER else 99, k))
                out[r] = ks[0]
        return out

    def roots_for(self, rebbe, year, works):
        roots = set()
        if year and rebbe:
            roots |= self.by_year.get((rebbe, year), set())
        for w in works:
            if w in ('torah_or', 'likkutei_torah', 'to_lt'):
                for b in (('torah_or', 'likkutei_torah') if w == 'to_lt' else (w,)):
                    roots |= self.by_book.get(b, set())
            elif not year:
                roots |= {r for r in self.by_book.get(w, set())}
        return roots

    def place(self, word_lists, rebbe, year, works, parshas=(), nth=None):
        """(root, entry key, method) for the unique group the openings agree with, else None."""
        roots = self.roots_for(rebbe, year, works)
        if not roots:
            return None
        hits = {}
        for ws in word_lists:
            if ws:
                hits.update(self.hits(ws, roots))
        if len(hits) > 1 and parshas:
            keep = {r: k for r, k in hits.items()
                    if self.parsha_of_section.get(self.e[k]['section_he'] or '') in parshas}
            if keep:
                hits = keep
        if len(hits) > 1 and 'sefer_hamaamarim_melukat' in works:
            # 2026-12-22: `זאת חוקת` 5729 was said twice (Parshas Parah and Chukas); Melukat has one of them
            keep = {r: k for r, k in hits.items() if r in self.by_book['sefer_hamaamarim_melukat']}
            hits = keep or hits
        if len(hits) > 1 and nth:
            # one opening twice in one parsha (`צו את בני ישראל` (א) and (ב)): the piece's (א)/(ב) picks by order
            ks = sorted(hits.items(), key=lambda rk: (self.e[rk[1]]['section_he'] or '', self.e[rk[1]]['ord']))
            if len({self.e[k]['section_he'] for _r, k in ks}) == 1 and nth <= len(ks):
                hits = dict([ks[nth - 1]])
        if len(hits) != 1:
            return None
        r, k = next(iter(hits.items()))
        sec = self.parsha_of_section.get(self.e[k]['section_he'] or '')
        if parshas and sec and sec not in parshas and self.e[k]['book'] in ('torah_or', 'likkutei_torah'):
            # 2026-12-22: the one maamar of these words is another parsha's (Torah Or `להבין ביאור הדברים` of
            # Toldos is not Ki Sisa's): the list does not have this one under its opening
            return None
        return r, k, self.method(k)


# ------------------------------------------------------------------ the stage

def run(ctx):
    import pieces as P
    import subjects as S
    import xref
    st = ctx.state['pieces.work']
    inp = ctx.inputs
    V = S.Vocab(ctx)
    entries = {}
    HK = ids.HashKeys('ext_maamarim')
    for e in co_entries(inp.co_nodes) + cl_entries(inp.cl_nodes, inp.cl_openings) + hb_entries(inp.hb_toc):
        k = HK.key(f"{e['src']}:{e['ext_id']}")
        if e['occasion_he']:
            occ = re.sub(r'ש"פ', 'שבת פרשת', N.unify_quotes(e['occasion_he']))
            x = S.extract_title(V, None, occ)
            e['cal'] = sorted(x.get('cal') or [])
            e['parsha'] = [f"parsha:{x['parsha']}"] if x.get('parsha') else []
        entries[k] = e
    G, n_link = link(entries)
    by_ext = {f"{e['src']}:{e['ext_id']}": k for k, e in entries.items()}
    by_hand = {}                                       # overrides/pieces.json `ext`: canonical sid -> entry key
    parsha_of_section = {}
    for e in entries.values():
        if e['book'] in ('torah_or', 'likkutei_torah') and e['section_he']:
            p = V.parsha_alias.get(N.norm(re.sub(r'\s*\(.*$|\s+הוספות$', '', e['section_he'])))
            if p:
                parsha_of_section[e['section_he']] = f'parsha:{p}'
    for s, xs in st['ext_by_hand'].items():
        gone = [x for x in xs if x not in by_ext]
        if gone:
            raise ValueError(f'overrides/pieces.json {s}: no external entry {gone}')
        for x in xs[1:]:                               # several entries: the lists' names for one maamar
            G.join(by_ext[xs[0]], by_ext[x], 'by_hand')
        if s not in st['canon_of']:
            raise ValueError(f'overrides/pieces.json {s}: no recording carries this piece')
        by_hand[st['canon_of'][s]] = by_ext[xs[0]]
    M = Matcher(entries, G, parsha_of_section)

    # ---- before
    before = collections.Counter(how for (p, _r, how) in st['out'].values() if p)
    ctx.state['ext_sources.before'] = before
    pieces0 = {r['sid']: r for r in ctx.rows('pieces')}
    groups0 = st['groups']
    rows = st['rows']
    item_f = ctx.state['subjects.item_facets']
    oz_f = ctx.state['subjects.otzer_facets']
    cls_of = {ids.rid_otzer(r['id']): xref.oz_class_of(r) for r in xref.oz_audio(ctx)}

    def facets(rid):
        return item_f.get(rid) if rid < 1_000_000 else oz_f.get(cls_of.get(rid))
    parshas_of = collections.defaultdict(collections.Counter)
    for rid, (p, _r, _h) in st['out'].items():
        if p:
            parshas_of[p].update((facets(rid) or {}).get('parsha') or [])

    # ---- pieces
    xw = {(r['hemshech'], r['key']): r for r in inp.hb_crosswalk['rows']}
    hb_key = {(e['list'].split(':')[1], e['ord']): k for k, e in entries.items() if e['src'] == 'hebrewbooks'}
    placed_piece = {}                                  # canonical sid -> (root, entry key, method)
    for c, pr in sorted(pieces0.items()):
        hit = None
        if c in by_hand:
            hit = (G.find(by_hand[c]), by_hand[c], M.method(by_hand[c]))
        elif pr['list_ref']:
            h, key = pr['list_ref'].split(':', 1)[1].split('/')
            x = xw.get((h, key))
            if x and x['match'] in ('same', 'probable') and len(x['toc_no']) == 1:
                k = hb_key.get((h, x['toc_no'][0]))
                if k:
                    hit = (G.find(k), k, 'toc_number')
        if not hit:
            members = groups0[st['J'].find(c)]
            # a label given in overrides/pieces.json may end in the parsha that tells it apart: `מים רבים (תולדות)`
            tail = r'\s*\([^()]*\)\s*$' if st['split'].get(c) else r'$^'
            wl = [owords(pr['label_he'].split(' - ')[0]),
                  owords(re.sub(tail, '', pr['label_he'].split(' - ')[0]))] + \
                 [owords(m.split(':', 3)[3].replace('_', ' ')) for m in [c] + [m for m in members if m != c]]
            works = [pr['work']] if pr['work'] else []
            own = c.split(':')[1]
            if own in st['works'] and own not in works:
                works.append(own)
            ps = {p for p, _n in parshas_of[c].most_common(1)}
            m = re.search(r'\(([אבגד])\)\s*$', pr['label_he'] or '')
            hit = M.place(wl, pr['rebbe'], pr['year'], works, ps, 'אבגד'.index(m.group(1)) + 1 if m else None)
        if hit:
            placed_piece[c] = hit

    # ---- recordings with no piece
    minted = {}
    minted_how = {}                                    # root -> the method of the recordings that named its sid
    fresh = set()                                      # minted sids that were no piece before
    placed_rec = {}
    for rid in sorted(rows):
        r = rows[rid]
        if r['raw'] or r.get('maamar'):
            continue
        f = facets(rid) or {}
        if 'genre:maamar' not in (f.get('genre') or []):
            continue
        ty = re.search(r'\((5[5-7]\d\d)\)', r['title'] or '')
        ys = sorted({int(y[5:]) for y in r['years']})
        year = int(ty.group(1)) if ty else (ys[0] if len(ys) == 1 else None)
        if not year:
            continue
        rebbe = ctx.state['subjects.rebbe_of_year'](year)
        roots = M.roots_for(rebbe, year, [])
        if not roots:
            continue
        if len(re.findall('[A-Za-z]', r['title'] or '')) >= 4 and not HEB.search(r['title'] or ''):
            eng = en_words(r['title'])
            cands = {rt: [entries[k]['opening_he'] for k, _w in M.opens.get(rt, [])] for rt in roots}
            rt = translit_match(eng, {k: v for k, v in cands.items() if v})
            hit = (rt, None, 'chabadorg_translit_year') if rt is not None else None
        else:
            ws = owords(P.opening(r['title']).split(' - ')[0])
            hit = M.place([ws], rebbe, year, [])
            if hit and hit[2] not in REC_METHODS:
                hit = (hit[0], hit[1], 'cl_opening_year')
        if hit:
            placed_rec[rid] = (hit[0], hit[2], rebbe, year)

    # ---- apply: joins, minted sids, methods
    J = st['J']
    by_root = collections.defaultdict(list)
    for c, (rt, _k, how) in sorted(placed_piece.items()):
        by_root[rt].append((c, how))
    mem0 = {c: groups0[J.find(c)] for c in placed_piece}
    joins = collections.Counter()
    refused, drop = 0, set()
    for rt, cs in sorted(by_root.items()):
        for c, how in cs[1:]:
            ma, mb = ordinal(cs[0][0], pieces0[cs[0][0]]['label_he']), ordinal(c, pieces0[c]['label_he'])
            if ma and mb and ma != mb:                 # `כי_תשמע_1` / `_2`, `(א)` / `(ב)`: two maamarim, and
                refused += 1                           # which one the entry is stays open: neither is placed
                drop.update({cs[0][0], c})
                continue
            if J.join(cs[0][0], c, how):
                joins[how] += 1

    def group_opening(rt):
        ks = sorted((k for k, _w in M.opens.get(rt, [])),
                    key=lambda k: (PREFER.index(entries[k]['list']) if entries[k]['list'] in PREFER else 99, k))
        return entries[ks[0]]['opening_he'] if ks else None
    for rid, (rt, how, rebbe, year) in sorted(placed_rec.items()):
        if by_root.get(rt):
            sid = by_root[rt][0][0]
        else:
            sid = minted.get(rt) or S.piece_sid(rebbe, year, group_opening(rt))
            if sid not in J.parent:
                J.add(sid)
                st['weak'].add(sid)
                st['sid_method'][sid] = how
                st['label_votes'][sid][clean_label(group_opening(rt))] += 1
                fresh.add(sid)
            minted[rt] = sid                           # (an existing sid the group did not place: d1-8)
            minted_how.setdefault(rt, how)
        rows[rid]['raw'], rows[rid]['how'] = sid, how
    for rt, sid in sorted(minted.items()):           # a minted sid takes the group's other recordings' pieces
        if by_root.get(rt):
            J.join(by_root[rt][0][0], sid, st['sid_method'].get(sid) or minted_how[rt])
    upgraded = collections.Counter()
    placed_sids = {}
    for c, (rt, k, how) in placed_piece.items():
        for m in mem0[c]:
            placed_sids[m] = (rt, how)
    for rt, sid in minted.items():
        placed_sids.setdefault(sid, (rt, st['sid_method'].get(sid) or minted_how[rt]))
    for c in drop:
        for m in mem0[c]:
            placed_sids.pop(m, None)
    for rid, r in sorted(rows.items()):
        if r['how'] in ('none', 'dibur_only') and r['raw'] in placed_sids and not r.get('maamar'):
            r['how'] = placed_sids[r['raw']][1]
            r['hit'] = None
            upgraded[r['how']] += 1
    P.finish(ctx, st)

    # ---- pieces/ columns
    canon = st['canon_of']
    members = G.members()
    ext_of_canon = collections.defaultdict(dict)       # canonical -> {root: method}
    for m, (rt, how) in placed_sids.items():
        if m in canon:
            ext_of_canon[canon[m]].setdefault(rt, how)

    def pref(k):
        return (PREFER.index(entries[k]['list']) if entries[k]['list'] in PREFER else 99, k)

    def extra(c, row):
        roots = ext_of_canon.get(c)
        how = None
        if roots:
            refs, keys = [], []
            for rt, how in sorted(roots.items()):
                for k in members[rt]:
                    keys.append(k)
            keys.sort(key=pref)
            how = sorted(set(roots.values()))[0]
            for k in keys:
                e = entries[k]
                refs.append({'src': e['src'], 'list': e['list'].split(':')[1].replace('-', '_'), 'ext_id': e['ext_id'],
                             'url': e['url'], 'method': roots.get(G.find(k))})
            prim = entries[keys[0]]
            work = next((entries[k]['book'] for k in keys if entries[k]['book']), None)
            row['work_list'] = work
            if work and (row['work'] is None or (row['work_method'] == 'recordings' and row['work'] == work)):
                row['work'], row['work_method'] = work, how
            if row['year'] is None:
                ys = {entries[k]['year'] for k in keys if entries[k]['year']}
                if len(ys) == 1:
                    row['year'], row['year_method'] = ys.pop(), how
            vk = next((k for k in keys if entries[k]['volume'] and entries[k]['book'] == row['work']), None)
            if vk:
                row['volume'], row['volume_method'] = entries[vk]['volume'], entries[vk]['volume_method']
            row['ext_section'] = prim['section_he']
            row['ext_ord'] = prim['ord']
            row['ext_ord_method'] = {'chabadorg': 'co_tree', 'chabadlibrary': 'cl_tree',
                                     'hebrewbooks': 'hb_toc'}[prim['src']]
            row['ext_url'] = next((entries[k]['url'] for k in keys if entries[k]['src'] == 'chabadorg' and
                                   entries[k]['url']), None) or \
                next((entries[k]['url'] for k in keys if entries[k]['url']), None)
            row['ext_refs'] = refs[:8]
        return row
    P.emit(ctx, st, extra)

    # ---- ext_maamarim/
    final = {r['sid']: r for r in ctx.rows('pieces')}
    piece_of_root = {}
    for c, roots in ext_of_canon.items():
        for rt, how in roots.items():
            cur = piece_of_root.get(rt)
            n = final[c]['hm_recordings'] + final[c]['otzer_recordings'] if c in final else 0
            if c in final and (cur is None or n > cur[2]):
                piece_of_root[rt] = (c, how, n)
    out = []
    for k, e in sorted(entries.items()):
        rt = G.find(k)
        others = [f"{entries[j]['src']}:{entries[j]['ext_id']}" for j in members[rt] if j != k]
        pc = piece_of_root.get(rt)
        out.append({'key': k, 'src': e['src'], 'ext_id': e['ext_id'], 'list': e['list'].split(':')[1].replace('-', '_'),
                    'book': e['book'], 'rebbe': e['rebbe'], 'volume': e['volume'],
                    'volume_method': e['volume_method'], 'section_he': e['section_he'], 'ord': e['ord'],
                    'kind': e['kind'], 'opening_he': e['opening_he'], 'opening_method': e['opening_method'],
                    'title_en': e['title_en'], 'year': e['year'], 'year_method': e['year_method'],
                    'occasion_he': e['occasion_he'], 'occasion_method': e['occasion_method'],
                    'occasion_cal': e['cal'], 'occasion_parsha': e['parsha'],
                    'occasion_sids_method': 'title_rule' if e['cal'] or e['parsha'] else None,
                    'url': e['url'], 'same_as': others[:12], 'same_as_method': G.how.get(k),
                    'piece_sid': pc[0] if pc else None, 'piece_method': pc[1] if pc else None,
                    'recordings': pc[2] if pc else 0})
    ctx.emit('ext_maamarim', out, 'key')

    # ---- review rows
    ctx.state['ext_sources.review_rows'] = review_rows(ctx, entries, G, inp)

    # ---- facts
    fact = ctx.fact
    fact('ext_entries', len(out))
    for (src, lst), n in sorted(collections.Counter((r['src'], r['list']) for r in out).items()):
        fact(f'ext_entries_{src}_{lst.replace('-', '_')}', n)
    fact('ext_entries_with_piece', sum(1 for r in out if r['piece_sid']))
    for m, n in sorted(n_link.items()):
        fact(f'ext_same_as_{m}', n)
    fact('ext_groups', len(members))
    after = collections.Counter(how for (p, _r, how) in st['out'].values() if p)
    fact('ext_recordings_with_piece_before', sum(before.values()))
    fact('ext_recordings_with_piece_after', sum(after.values()))
    for m in METHODS:
        fact(f'ext_pieces_placed_{m}', sum(1 for v in placed_piece.values() if v[2] == m))
        fact(f'ext_recordings_{m}', after[m])
    fact('ext_recordings_upgraded', sum(upgraded.values()))
    fact('ext_pieces_joined', sum(joins.values()))
    fact('ext_pieces_join_refused_ordinal', refused)
    fact('ext_pieces_minted', len(fresh))
    pr = ctx.rows('pieces')
    fact('ext_pieces_with_url', sum(1 for r in pr if r['ext_url']))
    fact('ext_pieces_with_ref', sum(1 for r in pr if r['ext_refs']))
    fact('ext_pieces_with_volume', sum(1 for r in pr if r['volume']))
    fact('ext_pieces_with_ord', sum(1 for r in pr if r['ext_ord']))
    fact('ext_pieces_tolt_ordered', sum(1 for r in pr if r['ext_ord'] and r['work_list'] in ('torah_or', 'likkutei_torah')))
    fact('ext_pieces_work_confirmed', sum(1 for r in pr if r['work_list'] and r['work_list'] == r['work'] and
                                         r['work_method'] in METHODS))
    fact('ext_pieces_work_recordings', sum(1 for r in pr if r['work_method'] == 'recordings'))
    ctx.log(f'{len(out)} entries, {len(members)} groups, links {dict(n_link)}; pieces placed {len(placed_piece)}, '
            f'recordings placed {len(placed_rec)} ({len(fresh)} new pieces), joins {dict(joins)}, upgraded '
            f'{dict(upgraded)}; recordings with a piece {sum(before.values())} -> {sum(after.values())}')


def review_rows(ctx, entries, G, inp):
    """hemshech_source_diff rows: crosswalk rows that differ, מפתח rows our list lacks, and chabadlibrary Ayin-Beis
    entries our list lacks (and our Ayin-Beis entries chabadlibrary lacks)."""
    vocab = ctx.read_json('vocab/hemshechim.json')
    toc = {(r['hemshech'], r['no']): r for r in inp.hb_toc['rows']}
    out = []
    seen_toc = set()
    for x in inp.hb_crosswalk['rows']:
        seen_toc.update((x['hemshech'], n) for n in x['toc_no'])
        if x['match'] == 'same' and x['when'] in ('same', 'settled', 'filled'):
            continue
        rows = [toc[(x['hemshech'], n)] for n in x['toc_no'] if (x['hemshech'], n) in toc]
        ev = '; '.join(f"מפתח {r['no_he']}: {r['dibur']} ({r['said']}, {r['year']})" for r in rows) or 'no מפתח row'
        out.append({'kind': 'hemshech_source_diff', 'priority': 2,
                    'refs': [f"hemshechim:{x['hemshech']}/{x['key']}"] + [f"hebrewbooks:{r['book_id']}:{r['no']}" for r in rows],
                    'question': f"hemshechim.json {x['hemshech']}/{x['key']}: the Kehot מפתח differs "
                                f"(match {x['match']}, occasion {x['when']}). Change the entry?",
                    'evidence': (ev + '. ' + (x.get('comment') or '')).strip(),
                    'suggested': {'toc_no': x['toc_no'], 'match': x['match']},
                    'override_key': f"hemshech:{x['hemshech']}/{x['key']}"})
    for (h, no), r in sorted(toc.items()):
        if (h, no) in seen_toc:
            continue
        out.append({'kind': 'hemshech_source_diff', 'priority': 2, 'refs': [f"hebrewbooks:{r['book_id']}:{no}"],
                    'question': f"The Kehot מפתח of {h} lists {r['dibur']} ({r['year']}), which hemshechim.json "
                                f"lacks. Add it?",
                    'evidence': f"מפתח {r['no_he']}: {r['dibur']} — {r['summary']}; said {r['said']}; page "
                                f"{r['page_printed']}",
                    'suggested': {'he': r['dibur'], 'year': r['year'], 'when': r['said'], 'toc_no': no},
                    'override_key': f"hemshech:{h}/toc:{no}"})
    # chabadlibrary Ayin-Beis against our list (by opening and year)
    ab = [h for h in vocab['hemshechim'] if h['key'] == 'ayin-beis'][0]['maamarim']
    cl = [(k, e) for k, e in entries.items() if e['list'] == 'chabadlibrary:ayin_beis' and e['kind'] == 'maamar']
    ours_hit = set()
    for k, e in sorted(cl, key=lambda ke: (ke[1]['volume'] or 0, ke[1]['ord'])):
        ow = owords(e['opening_he'])
        m = [x for x in ab if agree(owords(x['he'].replace('…', ' ')), ow) and (not x.get('year') or x['year'] == e['year'])]
        if m:
            ours_hit.update(x['key'] for x in m)
            continue
        out.append({'kind': 'hemshech_source_diff', 'priority': 3, 'refs': [f"chabadlibrary:{e['ext_id']}"],
                    'question': f"chabadlibrary's Ayin-Beis has {e['opening_he']} ({e['occasion_he']}), which "
                                f"hemshechim.json lacks. Add it?",
                    'evidence': f"part {e['volume']}, entry {e['ord']}, first page {e['ext_id']}; {e['url']}",
                    'suggested': {'he': e['opening_he'], 'year': e['year'], 'when': e['occasion_he']},
                    'override_key': f"hemshech:ayin-beis/cl:{e['ext_id']}"})
    for x in ab:
        if x['key'] not in ours_hit:
            out.append({'kind': 'hemshech_source_diff', 'priority': 3, 'refs': [f"hemshechim:ayin-beis/{x['key']}"],
                        'question': f"hemshechim.json ayin-beis/{x['key']} ({x['he']}) is not in chabadlibrary's "
                                    f"Ayin-Beis list (by opening and year). Keep it?",
                        'evidence': f"year {x.get('year')}; when {(x.get('when') or {}).get('he')}; "
                                    f"{x.get('uncertain') or ''}",
                        'suggested': None, 'override_key': f"hemshech:ayin-beis/{x['key']}"})
    return out
