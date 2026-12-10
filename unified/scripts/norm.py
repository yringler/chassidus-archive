"""Shared Hebrew normalization for unified/ (frozen after the scaffold; changes go through Core).

Ported from the analyst code (vocab.py, speakers.py, keys.py, common.py, near.py), with the fixes noted inline.
Everything here is pure: no data, no I/O. Run `python3 -I scripts/norm.py` for the self-tests.

Groups:
- characters: strip_marks, unify_quotes, strip_quotes, FINALS/unfinal
- labels:     norm (the label key used by subjects/classify), label_skel (candidate-only skeleton)
- titles:     ntitle, title_words, jaccard (fuzzy title comparison for matches/clusters)
- names:      TITLES, name_tokens, paren_aliases, skel_token, name_key, FIRST_EQ, first_variants
- numerals:   GEMATRIA, gem, is_heb_num_token, parse_num, find_year, en_letter_num
"""
import re
import unicodedata

# ---------------------------------------------------------------- characters

# Combining Hebrew points and cantillation: U+0591..U+05C7, minus the punctuation that lives in that block
# (maqaf U+05BE, paseq U+05C0, sof pasuq U+05C3, nun hafukha U+05C6), which is handled as punctuation.
_HEB_PUNCT = {'־', '׀', '׃', '׆'}
_MARK_RE = re.compile('[֑-ׇ]')

GERESH_VARIANTS = "'׳`’‘ʼ´′"       # ' ׳ ` ’ ‘ ʼ ´ ′
GERSHAYIM_VARIANTS = '"״”“„″'          # " ״ ” “ „ ″
QUOTES = GERESH_VARIANTS + GERSHAYIM_VARIANTS
_QUOTE_MAP = str.maketrans({**{c: "'" for c in GERESH_VARIANTS}, **{c: '"' for c in GERSHAYIM_VARIANTS}})
_STRIP_QUOTES = str.maketrans({c: None for c in QUOTES})

FINALS = 'ךםןףץ'
_UNFINAL = str.maketrans(FINALS, 'כמנפצ')

# Invisible direction marks seen in HM titles (U+202E etc.) and zero-width characters.
_INVISIBLE_RE = re.compile('[​-‏‪-‮⁦-⁩﻿]')


def strip_marks(s):
    """Remove niqqud and cantillation. Maqaf becomes a space (fix: vocab.norm deleted it, gluing words).
    Presentation forms (e.g. U+FB2A) are decomposed first so their points go too; invisible marks are dropped."""
    if not s:
        return ''
    s = _INVISIBLE_RE.sub('', s)
    s = unicodedata.normalize('NFD', s).replace('־', ' ')
    s = ''.join(ch for ch in s if ch in _HEB_PUNCT or not _MARK_RE.match(ch))
    return unicodedata.normalize('NFC', s)


def unify_quotes(s):
    """Every geresh variant -> ', every gershayim variant -> ", and '' (two apostrophes) -> "."""
    return (s or '').translate(_QUOTE_MAP).replace("''", '"')


def strip_quotes(s):
    """Drop every geresh and gershayim variant (vocab.strip_q)."""
    return (s or '').translate(_STRIP_QUOTES)


def unfinal(s):
    """Final letter forms -> regular forms."""
    return (s or '').translate(_UNFINAL)


# ---------------------------------------------------------------- labels

def norm(s):
    """Label key (vocab.norm): no marks, dashes/underscores to spaces, no quotes, brackets and ,.:#/ to spaces,
    collapsed whitespace, lower case. 'י״ט כסלו' -> 'יט כסלו'; 'Likkutei Sichos - Vol. 4' -> 'likkutei sichos vol 4'."""
    if s is None:
        return ''
    s = strip_marks(s)
    s = s.replace('-', ' ').replace('–', ' ').replace('—', ' ').replace('_', ' ')
    s = strip_quotes(s)
    s = re.sub(r'[(),.:\[\]#/]', ' ', s)
    return re.sub(r'\s+', ' ', s).strip().lower()


def label_skel(label):
    """Spelling skeleton of a label (keys.skel): norm, a lone ה becomes השם, then drop ו and י inside words.
    It merges true distinctions (רבי/רב, סיפור/ספרי, שלם/שלום): use it to PROPOSE candidates, never to merge."""
    n = norm(label).replace(' ה ', ' השם ')
    n = re.sub(r' ה$', ' השם', n)
    return ''.join(ch for i, ch in enumerate(n) if not (ch in 'וי' and i > 0 and n[i - 1] != ' '))


# ---------------------------------------------------------------- titles

def ntitle(s):
    """Title text for fuzzy comparison (common.ntitle): no marks, unified quotes, other punctuation to spaces,
    lower case. Keeps ' and " so ד"ה and תשמ"ט survive."""
    s = unify_quotes(strip_marks(s or ''))
    s = re.sub(r'[^\w"\' ]', ' ', s)
    return ' '.join(s.split()).lower()


def title_words(s, stop=frozenset()):
    """Content words of a title: ntitle without quotes; drops 1-letter words, digits, Hebrew-numeral tokens
    and `stop` (compare words after strip_quotes). The token set behind near.py's J."""
    t = strip_quotes(ntitle(s))
    return {w for w in t.split() if len(w) > 1 and w not in stop and not w.isdigit() and gem(w, maxlen=3) is None}


def jaccard(a, b):
    a, b = set(a), set(b)
    return len(a & b) / len(a | b) if a and b else 0.0


# ---------------------------------------------------------------- names

# Honorifics, epithets and place names dropped from speaker names (speakers.py), compared after unify_quotes.
TITLES = ['הרה"ח', 'הגה"צ', 'הגה"ח', 'הרב', "ר'", 'רב', "פרופ'", 'שליט"א', 'ז"ל', 'ע"ה', 'הלוי',
          'אדמו"ר', 'מטשערנאוויטש', 'מצאנז', 'זוועהיל']
_TITLES = set(TITLES)

# Same-person first-name groups, on skel_token form (speakers.py FIRST_EQ).
FIRST_EQ = [
    {'לבל', 'לב', 'רה לב', 'הד לב'},      # ליבל/לייבל/לייב (Leib/Leibel)
    {'מנדל', 'מנחמ מנדל', 'מנחמ'},        # Mendel = Menachem Mendel
    {'פנחס', 'פנ'},                        # פניע = Pinye
    {'למלכ', 'מלכ'},                       # אלימלך / מיילך
    {'סס', 'סף צחק', 'סף'},                # Yossi
    {'זלמנ', 'שנר זלמנ'},
    {'שלמ דב בר', 'שלמ דבבר', 'שלמ בר'},
    {'צב', 'הרש', 'הרשל', 'השל'},          # Tzvi / Hirsh / Heschel / Hershel
    {'בנ'},
]


def name_tokens(name):
    """Speaker name -> tokens (speakers.tokens): no marks, unified quotes, parenthetical dropped (see
    paren_aliases), hyphens split, TITLES dropped, quotes trimmed from token ends."""
    s = unify_quotes(strip_marks(name or ''))
    s = re.sub(r'\(([^)]*)\)', ' ', s).replace('-', ' ')
    toks = [t for t in s.split() if t not in _TITLES]
    return [t.strip('"\'') for t in toks if t.strip('"\'')]


def paren_aliases(name):
    """Parenthetical nicknames, e.g. 'ר\' אלימלך (מיילך) צוויבל' -> ['מיילך']."""
    return [a.strip() for a in re.findall(r'\(([^)]*)\)', unify_quotes(strip_marks(name or ''))) if a.strip()]


def skel_token(tok):
    """Consonant skeleton of one name token (speakers.skel): finals -> regular, quotes dropped, אה -> א,
    trailing ה dropped (words over 2 letters), then א ע ו י dropped. פעלדמאן == פלדמן, גורארי' == גוראריה."""
    t = strip_quotes(unfinal(tok))
    t = t.replace('אה', 'א')
    if len(t) > 2 and t.endswith('ה'):
        t = t[:-1]
    return re.sub('[אעוי]', '', t)


def name_key(name):
    """(tokens, skeletons) of a speaker name."""
    toks = name_tokens(name)
    return toks, [skel_token(t) for t in toks]


def first_variants(first_skel):
    """All first-name skeleton strings equivalent to `first_skel` (a space-joined skeleton string)."""
    out = {first_skel}
    for g in FIRST_EQ:
        if first_skel in g:
            out |= g
    return out


# ---------------------------------------------------------------- numerals

GEMATRIA = {'א': 1, 'ב': 2, 'ג': 3, 'ד': 4, 'ה': 5, 'ו': 6, 'ז': 7, 'ח': 8, 'ט': 9, 'י': 10,
            'כ': 20, 'ך': 20, 'ל': 30, 'מ': 40, 'ם': 40, 'נ': 50, 'ן': 50, 'ס': 60, 'ע': 70,
            'פ': 80, 'ף': 80, 'צ': 90, 'ץ': 90, 'ק': 100, 'ר': 200, 'ש': 300, 'ת': 400}


def gem(tok, maxlen=None):
    """Value of a Hebrew-letter numeral token (quotes ignored), else None. `maxlen` caps the letter count."""
    t = strip_quotes(tok or '')
    if not t or (maxlen is not None and len(t) > maxlen) or any(c not in GEMATRIA for c in t):
        return None
    return sum(GEMATRIA[c] for c in t)


def is_heb_num_token(tok, maxlen=3):
    return gem(tok, maxlen=maxlen) is not None


def parse_num(tok, maxlen=3):
    """'12' -> 12, 'י"ב' -> 12, 'יב' -> 12; anything else -> None (near.gem)."""
    t = strip_quotes(tok or '')
    if t.isdigit():
        return int(t)
    return gem(t, maxlen=maxlen)


_YEAR_LONE = ('עתר', 'עטרת', 'פרת', 'אעתר', 'פתר', 'שת')   # year spellings that do not start with ת


_NOT_YEARS = ('תומצ',)   # abbreviations shaped like a year: תומ"צ = תורה ומצוות


def find_year(s):
    """First Hebrew year in s as 5xxx (vocab.find_year): optional ה' prefix, then letters with the gershayim before
    the last letter (תשמ"ט, ת"ש), starting with ת (or a known non-ת spelling), letters in descending value, worth
    500..799; else a 4-digit 55xx-57xx. Letter order is not checked: years are often reordered on purpose
    (תשד"מ, תנש"א, תשח"י, תער"ב).

    Not years (fix, subjects round 2): a quoted word that starts with ת, where the quote mark is the quotation's
    opening or closing mark ("עמל תורה" gave תורה" = 5611, "ילדי תימן" gave 5500, "תרננה gave 5705); the
    abbreviations in _NOT_YEARS (תומ"צ gave 5536); and ת"ר followed by a word (תנו רבנן, as in ת"ר מצות נר חנוכה, which gave 5600)."""
    toks = [t for t in re.split(r'[\s\-–,()\[\]/]+', unify_quotes(strip_marks(s or ''))) if t]
    for k, raw in enumerate(toks):
        r = raw
        if r.startswith("ה'") and len(r) > 2:
            r = r[2:]
        if not re.fullmatch(r'[א-ת]+[\'"]*"[\'"]*[א-ת]', r):
            continue
        rr = strip_quotes(r)
        if len(rr) > 5 or rr in _NOT_YEARS or not (rr.startswith('ת') or rr in _YEAR_LONE):
            continue
        if rr == 'תר' and k + 1 < len(toks) and re.match('[א-ת]', toks[k + 1]):
            continue
        v = gem(rr)
        if v and 500 <= v <= 799:
            return 5000 + v
    m = re.search(r'\b(5[5-7]\d\d)\b', s or '')
    return int(m.group(1)) if m else None


# English letter names of Hebrew numerals ('Yud Tes Kislev' -> 19), vocab.EN_NUM.
EN_LETTER = {'alef': 1, 'aleph': 1, 'beis': 2, 'bais': 2, 'gimel': 3, 'daled': 4, 'hey': 5, 'vov': 6,
             'zayin': 7, 'zayen': 7, 'ches': 8, 'tes': 9, 'yud': 10, 'chof': 20, 'chaf': 20, 'chai': 18, 'tu': 15}


def en_letter_num(words):
    """Sum of English letter-name tokens, or None if any token is not one. Callers decide what a sum means:
    'tes yud' sums to 19 although it names the range 9-10 (a known gap the subjects rules must handle)."""
    words = list(words)
    if not words or any(w not in EN_LETTER for w in words):
        return None
    return sum(EN_LETTER[w] for w in words)


# ---------------------------------------------------------------- self-tests

def selftest():
    # characters
    assert strip_marks('בְּרֵאשִׁית') == 'בראשית'
    assert strip_marks('בֵּין־הַמְּצָרִים') == 'בין המצרים'           # maqaf -> space
    assert strip_marks('שׁלום') == 'שלום'                        # presentation form שׁ
    assert strip_marks('‮תניא') == 'תניא'
    assert unify_quotes('תשמ״ט ר׳ ד\'\'ה') == 'תשמ"ט ר\' ד"ה'
    assert unify_quotes('“x” ’y‘') == '"x" \'y\''
    assert strip_quotes('י״ט') == 'יט' and strip_quotes('ר\'') == 'ר'
    assert unfinal('ךםןףץ') == 'כמנפצ'
    # labels
    assert norm('י״ט כסלו') == 'יט כסלו' == norm('יט - כסלו')
    assert norm('Likkutei Sichos - Vol. 4') == 'likkutei sichos vol 4'
    assert norm('אדמו"ר הזקן') == 'אדמור הזקן' and norm(None) == ''
    assert label_skel('תפילה') == label_skel('תפלה') and label_skel('רבי') == label_skel('רב')   # the known over-merge
    assert label_skel('אחדות ה') == label_skel('אחדות השם')
    # titles
    assert ntitle('תניא פרק י״ג – חלק ב׳') == 'תניא פרק י"ג חלק ב\''
    assert title_words('ד"ה באתי לגני תשי"א', stop={'דה'}) == {'באתי', 'לגני', 'תשיא'}   # 4-letter years stay (as near.py)
    assert jaccard({'a', 'b'}, {'b', 'c'}) == 1 / 3 and jaccard(set(), {'a'}) == 0.0
    # names
    assert name_tokens('הרב יואל כהן') == ['יואל', 'כהן']
    assert name_tokens('ר׳ אלימלך (מיילך) צוויבל') == ['אלימלך', 'צוויבל']
    assert paren_aliases('ר\' אפרים פיעקארסקי (מאריסטאון)') == ['מאריסטאון']
    assert name_tokens('הרה״ח ר\' יוסף-יצחק גורארי\' שליט"א') == ['יוסף', 'יצחק', 'גורארי']
    for a, b in [('פעלדמאן', 'פלדמן'), ('גאלאמב', 'גלאמב'), ('וועכטער', 'וועכטר'), ('יעקבסאהן', 'יעקבסון'),
                 ("גורארי'", 'גוראריה'), ('פיעקארסקי', 'פיקרסקי'), ('מאייעסקי', 'מאיעסקי')]:
        assert skel_token(a) == skel_token(b), (a, b)
    assert name_key('הרב מענדל וועכטער')[1] == name_key("ר' מענדל וועכטר")[1]
    assert name_key('הרב לייבל אלטיין')[1] == name_key("ר' ליבל אלטיין")[1]
    assert skel_token('רבי') != skel_token('שלמה')
    assert 'מנחמ מנדל' in first_variants('מנדל') and first_variants('xyz') == {'xyz'}
    # numerals
    assert gem('תשמ"ט') == 749 and gem('י"ט') == 19 and gem('טו') == 15 and gem('abc') is None
    assert gem('תשמט', maxlen=3) is None and gem('') is None
    assert is_heb_num_token('יב') and not is_heb_num_token('שלום')
    assert parse_num('12') == 12 and parse_num('י"ב') == 12 and parse_num('x') is None
    assert find_year('ד"ה באתי לגני תשי"א') == 5711
    assert find_year('ספר המאמרים ה׳תש״מ') == 5740
    assert find_year('ספר המאמרים עטר"ת') == 5679
    assert find_year('ת"ש') == 5700 and find_year('שיחת ש"פ נח') is None
    assert find_year('Farbrengen 5738') == 5738 and find_year('') is None
    assert find_year('פרק י"ג') is None                       # 13, not a year
    assert find_year('אף להמסקנא שאדם נברא ל"עמל תורה"- צ"ל') is None   # closing quote, not gershayim
    assert find_year('ניגון "תרננה שפתי"') is None and find_year('להציל "ילדי תימן" מלנתקם') is None
    assert find_year('בקיום תומ"צ') is None and find_year('ת"ר מצות נר חנוכה - תשל"ח') == 5738
    assert find_year('ספר המאמרים ת"ר') == 5600 and find_year("לך אמר ליבי - תש'''כ") == 5720
    assert find_year('ספר המאמרים תרס"ו') == 5666 and find_year('ט"ו בשבט תשט"ו') == 5715
    assert find_year('פורים תשד"מ') == 5744 and find_year('המשך תער"ב') == 5672 and find_year('תנש"א') == 5751
    assert en_letter_num(['yud', 'tes']) == 19 and en_letter_num(['yud', 'kislev']) is None
    return True


if __name__ == '__main__':
    selftest()
    print('norm.py self-tests OK')
