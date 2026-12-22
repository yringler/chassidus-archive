"""Build data/links/early.jsonl: where the sefarim of the Alter Rebbe, the Mitteler Rebbe and the Tzemach Tzedek (Tanya
is in link_tanya.py) are on chabad.org and chabadlibrary.org. Ids, no text.

    python3 -I texts/scripts/link_early.py          # writes the file
    python3 -I texts/scripts/link_early.py report   # and prints every row beside the headings, and what was left out

It reads only what is committed and raw/toc/. chabad.org lists Torah Or and Likkutei Torah by parsha and maamar;
chabadlibrary lists them by parsha and column (א,א א,ב א,ג א,ד). So chabad.org gives the maamar, and the library's column
comes from the page that classes name in their titles ("פתח אליהו - יג: - #1"). `text_url` is chabad.org's page.

Rules (`method`; a row that also has a library column by the page rule has "+daf" or "+first_page" after it):

  toc_name        a parsha, gate or mitzvah: the heading of the table of contents is the section's name. SECTIONS and
                  MITZVOS list the pairs, and the script stops if a heading is not there exactly once
  ext_ref         a piece that unified/data/pieces already links to chabad.org; only the library is added
  toc_title       the piece's opening is the opening of one maamar only, in the parsha the recordings are filed under.
                  Spelling and abbreviations are evened out (norm), and words may be left out, but not all that is distinct
  toc_title_nth   the opening stands twice or more in the parsha, and the label says which: (א), (הב'), (השלישי)
  toc_biur        a biur: the label or the titles say of which maamar, and the entry is the biur that follows it
  toc_title_order the opening stands twice or more, and the page in the classes' titles leaves room for only one of them,
                  between the maamarim before and after it whose pages are known
  toc_title_near  the same, but the page only fits one of them better (the entries spread evenly between known pages)
  toc_page        the opening is not the heading's, but the page leaves room for one maamar only (or for one that shares a word)
  toc_title_page  filed under a parsha that has no such opening: one maamar in the book has the opening and the page
  toc_title_book  the recordings name no parsha, and one maamar in Torah Or and Likkutei Torah has the opening
  library_title   a work that only chabadlibrary has: one entry has the opening, in the part of the work the class names
  library_start   chapter 1 of a gate that the library lists by page only: the gate's first page

The library's column:
  +daf            the page most classes named at their start (part 1, or no part). "יג." is columns 1-2 and "יג:" is 3-4:
                  the row has the first of the two, and the maamar starts there or in the next one. A page outside the
                  parsha, or out of order with the maamarim around it, is not used
  +first_page     the first maamar of a parsha: the parsha's first column

`conf` is about the entry in text_url. `likely` is given to toc_title_near, toc_page, toc_title_page, toc_title_book, library_start, a match
in which a third of the words differ, recordings of which some are of another parsha, and what CHECK lists.
"""
import collections
import difflib
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)
import toc    # noqa: E402

OUT = os.path.join(HERE, "..", "data", "links", "early.jsonl")
TO, LT, DM = 5899302, 5899303, 5878334                              # books of chabad.org
L_TO, L_LT, L_DM = 3900000000, 4000000000, 2900630001              # of chabadlibrary (DM: the mitzvos)

# section: the headings of the book on chabad.org and on chabadlibrary (the first is the section; others belong to it)
SECTIONS = {
    TO: {
        "bereishis": (["בראשית"], ["בראשית"]), "noach": (["נח"], ["נח"]), "lech_lecha": (["לך לך"], ["לך לך"]),
        "vayera": (["וירא"], ["וירא"]), "chayei_sarah": (["חיי שרה"], ["חיי שרה"]), "toldos": (["תולדות"], ["תולדות"]),
        "vayetzei": (["ויצא"], ["ויצא"]), "vayishlach": (["וישלח"], ["וישלח"]), "vayeshev": (["וישב (וחנוכה)"], ["וישב"]),
        "miketz": (["מקץ (וחנוכה)"], ["מקץ"]), "vayigash": (["ויגש"], ["ויגש"]),
        "vayechi": (["ויחי", "ויחי הוספות"], ["ויחי", "הוספות ויחי"]),
        "shemos": (["שמות", "שמות הוספות"], ["שמות", "הוספות שמות"]), "vaera": (["וארא"], ["וארא"]), "bo": (["בא"], ["בא"]),
        "beshalach": (["בשלח"], ["בשלח"]), "yisro": (["יתרו", "יתרו הוספות"], ["יתרו", "הוספות יתרו"]),
        "mishpatim": (["משפטים"], ["משפטים"]), "terumah": (["תרומה"], ["תרומה"]),
        "tetzaveh": (["תצוה", "פרשת זכור", "תצוה הוספות"], ["תצוה", "פרשת זכור", "הוספות תצוה"]),
        "parshas_zachor": (["פרשת זכור"], ["פרשת זכור"]),
        "ki_sisa": (["כי תשא", "כי תשא הוספות"], ["כי תשא", "הוספות כי תשא"]),
        "vayakhel": (["ויקהל", "ויקהל הוספות"], ["ויקהל", "הוספות ויקהל"]),
        "megillas_esther": (["מגלת אסתר", "מגלת אסתר הוספות"], ["מגלת אסתר", "הוספות מגלת אסתר"]),
    },
    LT: {
        "beshalach": (["בשלח"], ["פרשה בשלח"]), "pekudei": (["פקודי"], ["פרשה פקודי"]), "vayikra": (["ויקרא"], ["פרשה ויקרא"]),
        "tzav": (["צו (וחה\"פ)"], ["פרשה צו"]), "shemini": (["שמיני"], ["פרשה שמיני"]), "tazria": (["תזריע"], ["פרשה תזריע"]),
        "metzora": (["מצורע"], ["פרשה מצורע"]), "acharei": (["אחרי מות"], ["פרשה אחרי"]), "kedoshim": (["קדושים"], ["פרשה קדושים"]),
        "emor": (["אמור"], ["פרשה אמור"]), "behar": (["בהר"], ["פרשה בהר"]), "bechukosai": (["בחוקתי"], ["פרשה בחקותי"]),
        "bamidbar": (["במדבר (וחה\"ש)"], ["פרשה במדבר"]), "naso": (["נשא"], ["פרשה נשא"]),
        "behaaloscha": (["בהעלותך"], ["פרשה בהעלותך"]), "shlach": (["שלח"], ["פרשה שלח"]), "korach": (["קרח"], ["פרשה קרח"]),
        "chukas": (["חקת"], ["פרשה חקת"]), "balak": (["בלק"], ["פרשה בלק"]), "pinchas": (["פנחס"], ["פרשה פנחס"]),
        "matos": (["מטות"], ["פרשה מטות"]), "masei": (["מסעי"], ["פרשה מסעי"]), "devarim": (["דברים"], ["דברים"]),
        "vaeschanan": (["ואתחנן"], ["פרשה ואתחנו"]), "eikev": (["עקב"], ["פרשה עקב"]), "reeh": (["ראה (ואלול)"], ["פרשה ראה"]),
        "ki_seitzei": (["כי תצא"], ["פרשה תצא"]), "ki_savo": (["כי תבוא"], ["פרשה תבא"]), "nitzavim": (["נצבים"], ["פרשה נצבים"]),
        "rosh_hashana": (["דרושים לר\"ה ועשי\"ת ויוה\"כ"], ["דרושים לר\"ה"]),
        "shabbos_shuva": (["לשבת שובה"], ["דרושים לשבת שובה"]), "yom_kippur": (["דרושים ליו\"כ"], ["דרושים ליוה\"כ"]),
        "haazinu": (["האזינו"], ["פרשה האזינו"]), "sukkos": (["דרושים לסוכות ושמ\"ע"], ["דרושים לסוכות ושמ\"ע"]),
        "shmini_atzeres": (["דרושים לשמ\"ע"], ["דרושים לשמ\"ע"]), "vezos_habracha": (["וזאת הברכה"], ["פרשה וזאת הברכה"]),
        "shir_hashirim": (["שיר השירים"], ["שיר השירים", "שיר השירים - הוספות"]),
    },
}
# sections of our data that are one maamar, not a parsha: matched as pieces are, by their recordings
MAAMAR_SECTIONS = ("sec:torah_or:יביאו_לבוש_מלכות", "sec:torah_or:ותסף_אסתר", "sec:torah_or:ויקח_המן_הוספות", "sec:torah_or:על_כן_קראו",
                   "sec:likkutei_torah:קול_דודי_שיר_השירים", "sec:likkutei_torah:שיר_השירים_צאינה_וראינה",
                   "sec:likkutei_torah:הסבי_עיניך", "sec:likkutei_torah:להבין_הטעם")
# a section filed under one of the two books whose text is in the other
OTHER_BOOK = {("torah_or", "pekudei"): (LT, "Torah Or has no Pekudei; the classes read Likkutei Torah"),
              ("likkutei_torah", "parshas_zachor"): (TO, "in Torah Or, not Likkutei Torah")}
# section of Derech Mitzvosecha: its heading on both sites (chabad.org divides some in parts: "(חלק א)", "סעיף א")
MITZVOS = {
    "שורש_מצות_התפלה": "שרש מצות התפלה", "אחדות_השם": "מצות אחדות ה'", "מחיית_עמלק": "מצות זכירת ומחיית עמלק",
    "ציצית": "מצות ציצית", "מינוי_מלך": "מצות מינוי מלך", "האמנת_אלקות": "מצות האמנת אלקות",
    "יעוד_ופדיון_אמה_העבריה": "מצות יעוד ופדיון אמה העבריה", "דין_עבד_עברי": "מצות דין עבר עברי",
    "תגלחת_המצורע": "מצות תגלחת המצורע", "השבתת_חמץ_ואכילת_מצה": "מצות השבתת חמץ ואכילת מצה",
    "וידוי_ותשובה": "מצות וידוי ותשובה", "מילה": "מצות מילה", "אהבת_ישראל": "איסור שנאת ישראל ומצות אהבת ישראל",
    "משא_הארון_בכתף": "מצות משא הארון בכתף", "נר_חנוכה": "מצות נר חנוכה", "פרי_ורבי": "מצות פריה ורביה",
    "בנין_מקדש": "מצות בנין מקדש", "עבודת_האדמה_והאילנות_בשביעית": "איסור עבודת האדמה והאילנות בשביעית",
    "אכילת_חמץ": "איסור אכילת חמץ",
}
LIBRARY_SPELLING = {"מצות פריה ורביה": "מצות פרי' ורבי'"}
# works only the library has: sid -> (the part of the work that the class names, the opening)
LIBRARY = {
    "piece:derech_mitzvosecha:0:אחרי_ה_אלוקיכם": ([2900630002], "אחרי ה\"א תלכו"),
    "piece:toras_chaim:0:להבין_ענין_לג": ([2300540005], "להבין ענין ל\"ג בעומר"),
    "piece:or_hatorah:0:להבין_ענין_פסח": ([1800440002, 1800440005], "להבין ענין פסח שני"),
}

ABBREVIATIONS = {
    "ק\"ש": "קריאת שמע", "מ\"ש": "מה שכתוב", "מש\"כ": "מה שכתוב", "מפ\"מ": "מפני מה", "ע\"כ": "על כן", "בנ\"י": "בני ישראל",
    "יו\"כ": "יום כיפור", "יוה\"כ": "יום כיפור", "יוהכ": "יום כיפור", "יו\"ט": "יום טוב", "חו\"כ": "חתן וכלה", "מקר\"ח": "מקור חיים",
    "אלי'": "אליהו", "אהי'": "אהיה", "ואהי'": "ואהיה", "הי'": "היה", "והי'": "והיה", "ואלקי'": "",
}
FILLER = {"ה", "גו", "וגו", "כו", "וכו", "דה", "עפ", "את", "הוי", "לן", "לך"}
GENERIC = {"להבין", "ענין", "ביאור", "לבאר", "הנה", "דברים", "שרשי", "שרש", "על", "בתוספת", "תוספת", "זה", "מה", "כל", "אל", "כי",
           "אם", "כתיב", "טעם", "כללות", "יאמר", "ידבר", "אמר"}
BIUR = re.compile(r"^(?:מעט |קצת |עוד |תוס' |תוספות |ולתוס' |ולתוס׳ |כ\"ק אדמו\"ר נ\"ע )?ביאור")
SKIP = re.compile(r"^(?:קיצור|קיצורים)")
NTH = {"א": 1, "הא": 1, "הראשון": 1, "1": 1, "ב": 2, "הב": 2, "השני": 2, "2": 2, "ג": 3, "הג": 3, "השלישי": 3, "3": 3}
VALUE = {c: v for v, cs in ((1, "אבגדהוזחט"), (10, "יכלמנסעפצ"), (100, "קרשת")) for v, c in zip(range(v, v * 10, v), cs)}
FINAL = str.maketrans("ךםןףץ", "כמנפצ")
CHECK = {
    "piece:torah_or:0:חייב_אינש_2": "the label and the page say the second; most classes say only the opening",
    "piece:likkutei_torah:0:אם_בחוקותי_תלכו": "one of the 4 classes is on the second maamar with this opening",
}


def rows(folder):
    return [json.loads(line) for f in sorted(glob.glob(os.path.join(ROOT, folder, "*.jsonl"))) for line in open(f, encoding="utf-8")]


def number(letters):
    return int(letters) if letters.isdigit() else sum(VALUE[c] for c in letters)


# --- words -----------------------------------------------------------------------------------------------------------
def norm(text):
    """The words of an opening, evened out: no brackets, quotes or matres, known abbreviations opened."""
    text = re.sub(r"\([^)]*\)|\[[^\]]*\]", " ", text.replace("׳", "'").replace("״", '"').replace("”", '"').replace("''", '"'))
    out = []
    for w in re.split(r"[\s,.:;–-]+", text):
        w = w.strip('"') if w.count('"') == 1 and (w[:1] == '"' or w[-1:] == '"') else w
        for v in ABBREVIATIONS.get(w, w).split():
            v = re.sub(r"[^א-ת0-9]", "", v)
            if v and v not in FILLER:
                out.append(v)
    return out


def skeleton(w):
    w = w.translate(FINAL)
    if len(w) > 3 and w[0] in "וה":
        w = w[1:]
    return w[:1] + re.sub("[וי]", "", w[1:])


def same(a, b):
    x, y = skeleton(a), skeleton(b)
    return x == y or (min(len(a), len(b)) >= 4 and difflib.SequenceMatcher(None, a, b).ratio() >= 0.72)


def score(piece, leaf):
    """How much of the shorter opening is in the longer one: 0..1, and 0 when only general words agree."""
    a, b = sorted((piece, leaf), key=len)
    left, hits, distinct = list(b), 0, 0
    for w in a:
        m = next((v for v in left if same(w, v)), None)
        if m:
            left.remove(m)
            hits += 1
            distinct += skeleton(w) not in {skeleton(g) for g in GENERIC}
    if not a or not distinct or (len(a) > 1 and hits < 2):
        return 0
    return hits / len(a)


# --- the two sites' books ----------------------------------------------------------------------------------------------
class Leaf:
    """A maamar of Torah Or or Likkutei Torah on chabad.org, and the library page it starts on if a rule finds it."""
    def __init__(self, node, book, parent, nth):
        self.aid, self.book, self.parent, self.nth, self.title = node["aid"], book, parent, nth, node["title_he"]
        self.biur = bool(BIUR.match(self.title)) or bool(re.match(r"להבין (?:ביאור|שור?שי?|שרש|בתוספו?ת)|ולהבין", self.title))
        self.skip = bool(SKIP.match(self.title))
        self.words = norm(re.sub(r"^.*?ע[\"״]פ ", "", self.title) if self.biur else self.title)
        self.of = self                # for a biur, the maamar it explains
        self.votes, self.side, self.page, self.how = collections.Counter(), None, None, None


def once(items, name, where):
    hit = [i for i in items if i[1] == name]
    if len(hit) != 1:
        raise SystemExit(f"{where}: {len(hit)} headings {name}")
    return hit[0][0]


def books():
    nodes = rows("chabadorg/data/nodes")
    kids = collections.defaultdict(list)
    for n in sorted(nodes, key=lambda n: n["ord"]):
        kids[n["parent_aid"]].append(n)
    leaves, tops, pages = {}, {}, {}
    for book, shelf in ((TO, L_TO), (LT, L_LT)):
        listed = [(d["id"], d["heading"], d["left"]["id"]) for d in toc.library(shelf)["data"]]
        for sec, (co, cl) in SECTIONS[book].items():
            aids = [once([(k["aid"], k["title_he"]) for k in kids[book]], h, "chabad.org") for h in co]
            ids = [once([i[:2] for i in listed], h, "chabadlibrary") for h in cl]
            more = [f"{h}: chabad.org {a}" for h, a in list(zip(co, aids))[1:]] + [f"{h}: library {i}" for h, i in list(zip(cl, ids))[1:]]
            tops[book, sec] = aids[0], ids[0], "also " + "; ".join(more) if more else None
            pages[book, sec] = []
            for i in ids:
                if i not in pages:
                    pages[i] = []
                    for d in toc.library(i)["data"]:
                        m = re.match(r"^\s*([א-ת]+)[\s,.]+([אבגד])\s*$", d["heading"])
                        if m:
                            pages[i].append((number(m[1]) * 4 + "אבגד".index(m[2]), d["id"]))
                    # a heading out of order is a misprint in the site's list ("מט,ב" between "מא,א" and "מא,ג"): its place counts
                    for j in range(1, len(pages[i]) - 1):
                        a, b, c = (pages[i][j + k][0] for k in (-1, 0, 1))
                        if c == a + 2 and b != a + 1:
                            pages[i][j] = (a + 1, pages[i][j][1])
                pages[book, sec] += pages[i]
            leaves[book, sec] = []
            for a, i in zip(aids, ids):
                if a not in leaves:
                    leaves[a], main = [], None
                    for n, k in enumerate(kids[a]):
                        leaf = Leaf(k, book, a, n)
                        leaf.span = pages[i]
                        if leaf.biur:
                            # "ביאור על הנ"ל", "ביאור", "תוספות ביאור": of the maamar before it; otherwise of the one it names
                            own = [w for w in leaf.words if w not in ("ביאור", "על", "הנל", "הניל", "הדברים", "תוס", "תוספות", "מעט", "עוד", "קצת", "עז", "ולתוס")]
                            named = [x for x in leaves[a] if not x.biur and own and score(own, x.words) >= 0.99]
                            leaf.of = named[-1] if named else None if own else main
                        elif not leaf.skip:
                            main = leaf
                        leaves[a].append(leaf)
                leaves[book, sec] += leaves[a]
    return kids, leaves, tops, pages


# --- what the archive says ---------------------------------------------------------------------------------------------
DAF = re.compile(r" - ([א-ת]{1,3}|\d{1,3})([.:]+)(?=\s|$)")


def side(title):
    """The page a title names: (number of its first column, exact?) or None. 'יג:' -> the third column of folio 13."""
    m = DAF.search(title)
    if not m or (not m[1].isdigit() and not all(c in VALUE for c in m[1])):
        return None
    return number(m[1]) * 4 + (2 if ":" in m[2] else 0)


class Piece:
    def __init__(self, p, recs):
        self.sid, self.label, self.recs = p["sid"], p["label_he"], recs
        self.n = p["hm_recordings"] + p["otzer_recordings"]
        self.book = TO if p["work"] == "torah_or" else LT
        self.ext = next((int(e["ext_id"]) for e in p["ext_refs"] or [] if e["src"] == "chabadorg"), None)
        self.parsha = collections.Counter()
        for r in recs:
            for s in r["section"]:
                name = s.split(":")[-1]
                if name in SECTIONS[TO] or name in SECTIONS[LT]:
                    self.parsha[name] += 1
        starts = [side(r["title"]) for r in recs if not re.search(r"#(?!1\s*$)\d+\s*$|קטע|אות [ב-ת]", r["title"])]
        self.starts = collections.Counter(s for s in starts if s)
        titles = [r["title"] for r in recs]
        self.marks = {self.mark(self.label)} - {None} or {self.mark(t) for t in titles if "(" in t} - {None}
        self.marks = self.marks if len(self.marks) == 1 else set()
        self.marked = self.mark(self.label) is not None
        # the maamar that a biur explains, from the label or from any title
        self.of = []
        plain = [re.sub(r" [–-] (?:#?\d+|חלק .*|.'|[א-ת]{1,3}[.:]+)(?= |$)", "", t) for t in [self.label] + titles]
        if "ביאור" in self.label or 2 * sum("ביאור" in t for t in titles) > len(titles) or re.match("לבאר הדברים", self.label) \
                or any('(על ד"ה' in t for t in titles):
            for t in plain:
                for m in re.finditer(r"(?:ביאור(?!.*ביאור)|ביאור(?=.*ביאור)|לבאר(?= הדברים ענין)|(?<=\()(?=על ד\"ה))\s*(?:הדברים )?(?:ענין )?(?:על מאמר )?"
                                     r"[(\[-]?\s*(?:על|ע\"פ)?\s*(?:ד\"ה)?\s*([^()\[\]]*)", t):
                    w = norm(re.split(r" [–-] ", m[1])[0])
                    if w and w not in self.of:
                        self.of.append(w)
        self.more = bool(re.search("בתוספת ביאור|תוספת ביאור", self.label))
        # the openings: the label, and what the titles have after ד"ה or before the page
        self.openings = [norm(self.label)]
        for t in titles:
            m = re.search(r"ד[\"״]ה (.*)$", t) or re.match(r"^(.*?) - ", t)
            if m:
                w = norm(re.split(r" [–-] ", re.sub(r"[,#].*$", "", m[1]))[0])
                if w and w not in self.openings:
                    self.openings.append(w)

    @staticmethod
    def mark(label):
        m = re.search(r"\(\s*([א-ת0-9]+)'?\s*\)", label) or re.search(r" (ב|ג|השני|השלישי)$", label)
        return NTH.get(m[1]) if m else None


# --- matching ----------------------------------------------------------------------------------------------------------
def candidates(piece, pool):
    """The leaves of pool whose opening the piece has, best first by score: [(leaf, score)], only the best score."""
    best = {}
    for leaf in pool:
        if leaf.skip:
            continue
        if piece.of:
            s = max(score(w, x) for w in piece.of for x in (leaf.of.words if leaf.of else [], leaf.words)) if leaf.biur else 0
        elif leaf.biur and not leaf.words:
            s = 0
        elif leaf.biur and not re.search("להבין|לענין", leaf.title):
            s = 0
        else:
            s = max(score(w, leaf.words if not leaf.biur else norm(leaf.title)) for w in piece.openings)
        if s >= 0.66:
            best[leaf] = s
    top = max(best.values(), default=0)
    return [(k, v) for k, v in best.items() if v == top]


def neighbours(leaf, leaves):
    """The nearest known pages before and after a leaf in its part of the book (the part's own ends if none)."""
    row = leaves[leaf.parent]
    before = [x for x in row[:leaf.nth] if x.side is not None]
    after = [x for x in row[leaf.nth + 1:] if x.side is not None]
    lo = (before[-1].side, before[-1].nth) if before else (leaf.span[0][0] // 2 * 2, 0)
    hi = (after[0].side, after[0].nth) if after else (leaf.span[-1][0] // 2 * 2, len(row))
    return lo, hi


def fits(leaf, at, leaves):
    (lo, _), (hi, _) = neighbours(leaf, leaves)
    return leaf.span and leaf.span[0][0] // 2 * 2 <= at <= leaf.span[-1][0] and lo <= at <= hi


def main():
    kids, leaves, tops, pages = books()
    by_aid = {x.aid: x for k, v in leaves.items() if not isinstance(k, tuple) for x in v}
    recs = collections.defaultdict(list)
    for r in rows("unified/data/recordings"):
        if r["piece_sid"]:
            recs[r["piece_sid"]].append(r)
        for s in r["section"]:
            if s in MAAMAR_SECTIONS:
                recs[s].append(r)
    all_pieces = rows("unified/data/pieces")
    pieces = [Piece(p, recs[p["sid"]]) for p in all_pieces if p["work"] in ("torah_or", "likkutei_torah")]
    sections = {s["sid"]: s for s in rows("unified/data/subjects") if s["facet"] == "section"}
    pieces += [Piece({**sections[s], "work": s.split(":")[1], "ext_refs": None}, recs[s]) for s in MAAMAR_SECTIONS]
    found, left_out = {}, {}                                          # sid -> (leaf, method, conf, note)

    def vote(p, leaf):
        for s, n in p.starts.items():
            leaf.votes[s] += n

    def settle():
        """Give each leaf the page most classes name; then drop, worst first, those out of order with the others."""
        for part in {id(v): v for k, v in leaves.items() if not isinstance(k, tuple)}.values():
            for x in part:
                x.side = None
                ok = [(n, s) for s, n in x.votes.items() if x.span and x.span[0][0] // 2 * 2 <= s <= x.span[-1][0]]
                if ok:
                    top = max(n for n, s in ok)
                    ties = [s for n, s in ok if n == top]
                    x.side = ties[0] if len(ties) == 1 else None
            if part and part[0].span:
                part[0].side = part[0].span[0][0] // 2 * 2            # the first maamar starts where the parsha does
            known = [x for x in part if x.side is not None]
            while True:
                wrong = [(sum(1 for y in known if (y.nth - x.nth) * (y.side - x.side) < 0), -x.votes[x.side], x.nth, x) for x in known]
                wrong = [w for w in wrong if w[3].nth]
                bad = max(wrong, default=(0,), key=lambda w: w[:3])
                if not bad[0]:
                    break
                bad[3].side = None
                known.remove(bad[3])

    for p in pieces:
        if p.ext:
            leaf = by_aid[p.ext]
            if p.parsha and not any(leaf in leaves.get((leaf.book, k), []) for k in p.parsha):
                left_out[p.sid] = f"ext_refs has {leaf.title}, of another parsha than its recordings"
                continue
            found[p.sid] = leaf, "ext_ref", "sure", None
            vote(p, leaf)
    settle()

    waiting = []
    for p in sorted((p for p in pieces if not p.ext), key=lambda p: p.sid):
        total = sum(p.parsha.values())
        note, conf = CHECK.get(p.sid), "likely" if p.sid in CHECK else "sure"
        if not total:
            hits = candidates(p, [x for k, v in leaves.items() if not isinstance(k, tuple) for x in v])
            if p.marks and len(hits) > 1 and len({h[0].parent for h in hits}) == 1 and max(p.marks) <= len(hits):
                found[p.sid] = hits[max(p.marks) - 1][0], "toc_title_nth", "likely", "the recordings name no parsha"
            elif len(hits) == 1 and hits[0][1] == 1 and not p.marks and not p.of:
                found[p.sid] = hits[0][0], "toc_title_book", "likely", "the recordings name no parsha"
            else:
                left_out[p.sid] = f"no parsha; {len(hits)} entries fit"
            continue
        parsha, top = p.parsha.most_common(1)[0]
        if top < total:
            if top / total < 0.75:
                left_out[p.sid] = "recordings of several parshiyos: " + ", ".join(f"{k} {v}" for k, v in p.parsha.most_common())
                continue
            conf, note = "likely", note or f"{total - top} of its {total} recordings are filed under another parsha"
        hits, book = [], p.book
        for b in (p.book, LT if p.book == TO else TO):
            hits = candidates(p, leaves.get((b, parsha), []))
            if hits:
                book = b
                break
        if not hits:                                                  # the page may name a place in the other parsha of its titles
            waiting.append((p, parsha, [], conf, note))
            continue
        if book != p.book:
            note = note or f"in {'Torah Or' if book == TO else 'Likkutei Torah'}, not the book our label names"
        first = p.starts.most_common(1)[0][0] if p.starts else None
        if hits[0][1] < 1 and (first is None or hits[0][0].side != first):
            conf = "likely"
        if len(hits) > 1 and p.more:
            hits = [h for h in hits if re.search("תוס", h[0].title)] or hits
        elif len(hits) > 1 and p.of:
            hits = [h for h in hits if not re.search("תוס|עוד", h[0].title)] or hits
        if len(hits) == 1:
            if p.marks and max(p.marks) > 1 and not p.of:
                left_out[p.sid] = "the label counts a second maamar with this opening, the book has one"
                continue
            found[p.sid] = hits[0][0], "toc_biur" if p.of else "toc_title", conf, note
            vote(p, hits[0][0])
        elif p.marks and not p.of and len({h[0].parent for h in hits}) == 1 and max(p.marks) <= len(hits):
            leaf = hits[max(p.marks) - 1][0]
            if not p.marked:
                conf, note = "likely", "some of the titles count it, the label does not"
            found[p.sid] = leaf, "toc_title_nth", conf, note
            vote(p, leaf)
        else:
            waiting.append((p, parsha, [h[0] for h in hits], conf, note))
    settle()

    everywhere = [x for k, v in leaves.items() if not isinstance(k, tuple) for x in v]
    def by_page(p, parsha, hits, conf, note, near):
        """What the page in the classes' titles decides: (leaf, method, conf, note), or None."""
        at = p.starts.most_common(1)[0][0]
        fit = [x for x in hits if fits(x, at, leaves)]
        if len([x for x in fit if x.side == at]) == 1:                # a page already known to be the start of one of them
            fit = [x for x in fit if x.side == at]
        if len(fit) == 1:
            return fit[0], "toc_title_order", conf, note
        if fit:
            def distance(x):
                (lo, a), (hi, b) = neighbours(x, leaves)
                return abs(lo + (hi - lo) * (x.nth - a) / max(b - a, 1) - at)
            return (min(fit, key=distance), "toc_title_near", "likely",
                    note or f"{len(fit)} maamarim have this opening; the page fits this one better") if near else None
        # another opening than the heading's: only a page on which one maamar (or, for a biur, one biur) can start
        fit = [x for x in leaves.get((p.book, parsha), []) if not x.skip and x.biur == bool(p.of) and fits(x, at, leaves)
               and (x.side is None or x.side == at)]
        for rule in (lambda x: x.side == at, lambda x: any(same(w, v) for o in p.openings for w in o for v in x.words)):
            fit = [x for x in fit if rule(x)] if len(fit) > 1 and any(rule(x) for x in fit) else fit
        if len(fit) == 1:
            return fit[0], "toc_page", "likely", note or "another opening than the heading's; the page fits only this one"
        fit = [x for x, v in candidates(p, everywhere) if v == 1 and x.book == p.book and fits(x, at, leaves)]
        if len(fit) == 1:
            return fit[0], "toc_title_page", "likely", f"filed under {parsha}; opening and page are of another parsha"
        return None

    # a link found by its page makes the next one surer, so the nearest fit is used only when nothing else is left
    everywhere = [x for k, v in leaves.items() if not isinstance(k, tuple) for x in v]
    for w in waiting:
        p, parsha, hits = w[:3]
        left_out[p.sid] = (f"{len(hits)} maamarim of {parsha} have this opening" if hits else f"no such opening in {parsha}") \
            + ("; the page does not decide" if p.starts else "")
    waiting, near = [w for w in waiting if w[0].starts], False
    while True:
        hit = next(((w, x) for w in waiting for x in [by_page(*w, near)] if x), None)
        if hit:
            found[hit[0][0].sid] = hit[1]
            del left_out[hit[0][0].sid]
            waiting.remove(hit[0])
            vote(hit[0][0], hit[1][0])
            settle()
            near = False
        elif near:
            break
        else:
            near = True

    out = {}

    def row(sid, aid, book, lib, method, conf, note):
        lib_url = lib and f"https://chabadlibrary.org/books/{lib}"
        out[sid] = {"sid": sid, "text_url": f"https://www.chabad.org/{aid}" if aid else lib_url,
                    "text_src": "chabadorg" if aid else "chabadlibrary", "chabadorg_aid": aid, "chabadorg_book": book,
                    "chabadlibrary_id": lib, "chabadlibrary_url": lib_url, "method": method, "conf": conf, "note": note}

    def column(leaf):
        """The library's column that a leaf starts on, and the rule."""
        if leaf.span and leaf.nth == 0:
            return leaf.span[0][1], "+first_page"
        if leaf.side is not None:
            return next((i for c, i in leaf.span if c in (leaf.side, leaf.side + 1)), None), "+daf"
        return None, ""

    by_sid = {p.sid: p for p in pieces}
    for sid, (leaf, method, conf, note) in found.items():
        lib, how = column(leaf)
        p = by_sid[sid]
        if method == "ext_ref":
            here = sum(n for k, n in p.parsha.items() if leaf in leaves.get((leaf.book, k), []))
            top = p.starts.most_common(1)[0][0] if p.starts else None
            if here < 0.75 * sum(p.parsha.values()):
                conf, note = "likely", f"{sum(p.parsha.values()) - here} of its {sum(p.parsha.values())} recordings are filed under another parsha"
            elif None not in (top, leaf.side) and abs(top - leaf.side) >= 4 and leaf.span[0][0] <= top <= leaf.span[-1][0]:
                conf, note = "likely", "its recordings are of two maamarim with this opening, by the pages in their titles"
        row(sid, leaf.aid, leaf.book, lib, method + (how if lib else ""), conf, note)

    for sid in sorted(sections):
        _, work, name = sid.split(":", 2)
        if work in ("torah_or", "likkutei_torah") and sid not in out:
            book, note = TO if work == "torah_or" else LT, None
            if (work, name) in OTHER_BOOK:
                book, note = OTHER_BOOK[work, name]
            if (book, name) in tops:
                aid, lib, more = tops[book, name]
                row(sid, aid, book, lib, "toc_name", "likely" if note else "sure", note or more)
        elif work == "derech_mitzvosecha" and name in MITZVOS:
            title = MITZVOS[name]
            parts = [k["aid"] for k in kids[DM] if re.sub(r"^הקדמה: | \(חלק .\)$|: סעיף .*$", "", k["title_he"]) == title]
            lib = once([(d["id"], d["heading"].strip().replace(",", "")) for d in toc.library(L_DM)["data"]], LIBRARY_SPELLING.get(title, title), "chabadlibrary")
            if not parts:
                raise SystemExit(f"chabad.org: no {title}")
            row(sid, parts[0], DM, lib, "toc_name", "sure", f"chabad.org has it in {len(parts)} parts: {', '.join(map(str, parts))}" if len(parts) > 1 else None)
    for sid, (parts, opening) in LIBRARY.items():
        entries = [(d["id"], re.sub("<[^>]*>", "", d["heading"]).strip()) for i in parts for d in toc.library(i)["data"]]
        row(sid, None, None, once(entries, opening, "chabadlibrary"), "library_title", "sure", None)
    row("sec:shaar_hayichud_mitteler:1", None, None, toc.library(2800530003)["data"][0]["id"], "library_start", "likely",
        "the library lists the gate by page, not by chapter")

    with open(OUT, "w", encoding="utf-8") as f:
        for sid in sorted(out):
            f.write(json.dumps(out[sid], ensure_ascii=False) + "\n")
    print(f"{len(out)} rows, {os.path.getsize(OUT)} bytes;", dict(collections.Counter(r["method"] for r in out.values())))
    if "report" in sys.argv:
        firsts = [(x, x.votes.most_common(1)[0][0]) for x in everywhere if x.nth == 0 and x.votes]
        print("first maamarim whose classes name a page:", len(firsts), "and it is the parsha's first page in", sum(s == x.side for x, s in firsts))
        for x, s in firsts:
            if s != x.side:
                print("   not:", x.title, x.side / 4, dict(x.votes))
        titles = {n["aid"]: n["title_he"] for v in kids.values() for n in v}
        for p in sorted(pieces, key=lambda p: -p.n):
            r = out.get(p.sid)
            start = " ".join(f"{s // 4}{'.' if s % 4 == 0 else ':'}x{n}" for s, n in p.starts.most_common(3))
            if r:
                leaf = by_aid[r["chabadorg_aid"]]
                print(p.n, p.sid[6:], "|", dict(p.parsha.most_common(2)), start, "=>", titles[leaf.parent], leaf.nth + 1, leaf.title, "| page",
                      leaf.side and f"{leaf.side // 4}{'.' if leaf.side % 4 == 0 else ':'}", r["method"], r["conf"], r["note"] or "")
            else:
                print("--", p.n, p.sid[6:], "|", dict(p.parsha.most_common(2)), start, "=>", left_out.get(p.sid))


if __name__ == "__main__":
    main()
