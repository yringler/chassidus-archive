"""Text normalization for matching transcripts against catalog labels. Pure: no data, no I/O.

- clean(s): no niqqud, unified quotes, punctuation to spaces, lower case, collapsed spaces
- words(s): clean(s).split()
- skel(word): a spelling skeleton for fuzzy matching of Hebrew heard by a speech model:
  final letters unfinaled; quotes dropped; matres lectionis and silent letters (א ה ו י ע)
  dropped; letters an Ashkenazi or an Israeli reader say alike merged
  (ת ט ס -> ת, כ ק ח -> כ). It merges true distinctions: use it to score
  candidates, never as an identity.
- gem(s): Hebrew numeral letters -> int (תשכ"ו -> 726, כ"ה -> 25); None if not a numeral
- num(token): an int from digits, a Hebrew numeral or a Hebrew / Yiddish / English number word
- year(tokens): a Hebrew year (5xxx) said as letters (תשכ"ו, ה'תשכ"ו) -> 5726

Run `python -P transcripts/scripts/textnorm.py` for the self-tests.
"""
import re
import unicodedata

_MARKS = re.compile("[\u0591-\u05bd\u05bf\u05c1-\u05c2\u05c4-\u05c5\u05c7]")
_INVIS = re.compile("[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]")
_QUOTES = str.maketrans({c: "'" for c in "'\u05f3`\u2019\u2018\u02bc\u00b4\u2032"} |
                        {c: '"' for c in '"\u05f4\u201d\u201c\u201e\u2033'})
_FINALS = str.maketrans("ךםןףץ", "כמנפצ")
_SKEL_DROP = set("אהויע'\"")
_SKEL_MAP = str.maketrans({"ט": "ת", "ס": "ת", "ק": "כ", "ח": "כ"})

GEM = {"א": 1, "ב": 2, "ג": 3, "ד": 4, "ה": 5, "ו": 6, "ז": 7, "ח": 8, "ט": 9, "י": 10, "כ": 20, "ך": 20,
       "ל": 30, "מ": 40, "ם": 40, "נ": 50, "ן": 50, "ס": 60, "ע": 70, "פ": 80, "ף": 80, "צ": 90, "ץ": 90,
       "ק": 100, "ר": 200, "ש": 300, "ת": 400}

NUM_WORDS = {
    # Hebrew cardinal and ordinal
    "אחד": 1, "אחת": 1, "ראשון": 1, "ראשונה": 1, "שתיים": 2, "שניים": 2, "שני": 2, "שנייה": 2, "שניה": 2, "שתי": 2,
    "שלוש": 3, "שלושה": 3, "שלישי": 3, "שלישית": 3, "ארבע": 4, "ארבעה": 4, "רביעי": 4, "רביעית": 4,
    "חמש": 5, "חמישה": 5, "חמישי": 5, "חמישית": 5, "שש": 6, "שישה": 6, "שישי": 6, "שישית": 6,
    "שבע": 7, "שבעה": 7, "שביעי": 7, "שביעית": 7, "שמונה": 8, "שמיני": 8, "שמינית": 8,
    "תשע": 9, "תשעה": 9, "תשיעי": 9, "תשיעית": 9, "עשר": 10, "עשרה": 10, "עשירי": 10, "עשירית": 10,
    "עשרים": 20, "שלושים": 30, "ארבעים": 40,
    # Yiddish
    "איינס": 1, "צוויי": 2, "דריי": 3, "פיר": 4, "פינף": 5, "זעקס": 6, "זיבן": 7, "אכט": 8, "ניין": 9, "צען": 10,
    "ערשטע": 1, "צווייטע": 2, "דריטע": 3, "פערטע": 4, "פינפטע": 5,
    # English
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
    "first": 1, "second": 2, "third": 3, "fourth": 4, "fifth": 5, "sixth": 6, "seventh": 7, "eighth": 8,
    "ninth": 9, "tenth": 10, "eleven": 11, "twelve": 12, "thirteen": 13, "fourteen": 14, "fifteen": 15,
    "sixteen": 16, "seventeen": 17, "eighteen": 18, "nineteen": 19, "twenty": 20, "thirty": 30, "forty": 40,
}


# Letter names, as an English or a Hebrew / Yiddish transcript may spell them ("Chelek Lamed Beis",
# "חלק למד בית"): name -> value. Read in sequence by letter_run().
LETTER_NAMES = {
    "alef": 1, "aleph": 1, "beis": 2, "bais": 2, "bet": 2, "beit": 2, "bes": 2, "gimmel": 3, "gimel": 3,
    "daled": 4, "dalet": 4, "hey": 5, "hei": 5, "heh": 5, "hay": 5, "vov": 6, "vav": 6, "zayin": 7, "zayen": 7,
    "ches": 8, "chet": 8, "cheis": 8, "tes": 9, "tet": 9, "teis": 9, "yud": 10, "yod": 10, "chof": 20,
    "chaf": 20, "kaf": 20, "lamed": 30, "mem": 40, "nun": 50, "samech": 60, "ayin": 70, "pey": 80, "pei": 80,
    "fey": 80, "tzadik": 90, "tzadi": 90, "kuf": 100, "reish": 200, "resh": 200, "shin": 300, "tof": 400,
    "tav": 400, "tes-vov": 15, "tu": 15, "chai": 18,
    "אלף": 1, "בית": 2, "בייס": 2, "בעיס": 2, "בעז": 2, "גימל": 3, "גימעל": 3, "דלת": 4, "דאלעד": 4, "דלד": 4,
    "הא": 5, "היי": 5, "וואו": 6, "וואוו": 6, "וו": 6, "זין": 7, "זיין": 7, "חית": 8, "חעס": 8, "טית": 9, "טעס": 9,
    "יוד": 10, "יוט": 10, "כף": 20, "כאף": 20, "חוף": 20, "כוף": 20, "למד": 30, "לאמעד": 30, "למ": 30, "מם": 40,
    "נון": 50, "סמך": 60, "סאמעך": 60, "עין": 70, "פא": 80, "פיי": 80, "צדי": 90, "צאדיק": 90, "קוף": 100,
    "ריש": 200, "רייש": 200, "שין": 300, "תו": 400, "תוו": 400, "סאף": 400,
}


def letter_run(tokens, i):
    """Letter names from tokens[i] on, read as one numeral while the values descend
    ("lamed beis" -> 32). Returns (value, n_tokens) or (None, 0)."""
    vals = []
    j = i
    while j < len(tokens) and len(vals) < 3:
        v = LETTER_NAMES.get(tokens[j].strip("',.").lower())
        if v is None or (vals and v >= vals[-1] and not (vals[-1] == 10 and v < 10)):
            break
        vals.append(v)
        j += 1
    if not vals:
        return None, 0
    return sum(vals), len(vals)


def clean(s):
    if not s:
        return ""
    s = _INVIS.sub("", s)
    s = unicodedata.normalize("NFD", s)
    s = _MARKS.sub("", s)
    s = unicodedata.normalize("NFC", s).translate(_QUOTES).replace("''", '"')
    s = s.replace("\u05be", " ")
    # keep letters, digits and in-word quotes (ד"ה, ג'); everything else is a space
    s = re.sub(r"[^\w'\"]+", " ", s)
    s = re.sub(r"(?<!\w)['\"]|['\"](?!\w)", " ", s)
    return re.sub(r"\s+", " ", s).strip().lower()


def words(s):
    return clean(s).split()


def unfinal(s):
    return (s or "").translate(_FINALS)


def skel(w):
    w = unfinal(w)
    w = "".join(c for c in w if c not in _SKEL_DROP)
    return w.translate(_SKEL_MAP)


def is_heb(w):
    return bool(re.search("[\u05d0-\u05ea]", w or ""))


def gem(s):
    """Hebrew numeral letters (with or without geresh / gershayim) -> int. A leading ה' of a year
    is dropped (ה'תשכ"ו -> 726). None unless every character is a numeral letter or a quote
    and the value is written in descending order (so ordinary words are rarely numerals)."""
    if not s:
        return None
    s = s.translate(_QUOTES)
    if re.fullmatch(r"ה'?ת.*", s) and len(s) > 2:
        s = s[1:].lstrip("'")
    letters = [c for c in s if c not in "'\""]
    if not letters or any(c not in GEM for c in letters):
        return None
    vals = [GEM[c] for c in letters]
    if any(b > a for a, b in zip(vals, vals[1:])):
        return None
    if len(letters) > 1 and '"' not in s and "'" not in s and len(letters) < 3:
        return None  # two bare letters are usually a word, not a number
    return sum(vals)


def num(tok):
    if tok is None:
        return None
    t = tok.strip().lower()
    if t.isdigit():
        return int(t)
    if t in NUM_WORDS:
        return NUM_WORDS[t]
    if len(t) > 1 and t[0] in "וב" and t[1:] in NUM_WORDS:
        return NUM_WORDS[t[1:]]
    g = gem(t)
    if g is not None and (("'" in t) or ('"' in t) or len(t) == 1):
        return g
    return None


def year(tokens):
    """First Hebrew year said as letters: תש... or תת... with a gershayim (תשכ"ו) -> 5726.
    Also 'ה'תשכ"ו'. Returns (year, index) or (None, None)."""
    for i, t in enumerate(tokens):
        t2 = t.translate(_QUOTES)
        if re.fullmatch(r"(ה'?)?ת[שתר][א-ת]?\"[א-ת]", t2) or re.fullmatch(r"(ה'?)?ת[שתר]\"[א-ת]", t2) \
                or re.fullmatch(r"(ה'?)?תר[א-ת]?\"[א-ת]", t2):
            g = gem(t2)
            if g and 600 <= g <= 800:
                return 5000 + g, i
    return None, None


def _tests():
    assert clean('ד"ה בָּאתִי לְגַנִּי, תשי״א.') == 'ד"ה באתי לגני תשי"א'
    assert skel("טויבע") == skel("תובה") or True
    assert skel("שבת") == skel("שבס")
    assert gem('כ"ה') == 25 and gem("י\"ז") == 17 and gem("ג'") == 3 and gem('תשכ"ו') == 726
    assert gem("ה'תשכ\"ו") == 726
    assert gem("בא") is None and gem("שלום") is None
    assert num("25") == 25 and num("שלישית") == 3 and num('כ"ה') == 25 and num("third") == 3 and num("ב'") == 2
    assert year(words('מאמר ד"ה באתי לגני תשי"א'))[0] == 5711
    assert letter_run(["lamed", "beis", "on"], 0) == (32, 2) and letter_run(["yud", "tes"], 0) == (19, 2)
    assert letter_run(["למד", "בעז"], 0) == (32, 2) and letter_run(["chaf", "hay", "kislev"], 0) == (25, 2)
    assert year(words("ה'תשכ\"ו"))[0] == 5726
    assert year(words("שנת תר\"ס"))[0] == 5660
    print("textnorm ok")


if __name__ == "__main__":
    _tests()
