"""Build data/links/rebbe.jsonl: where the works of the Rebbe are on chabad.org and chabadlibrary.org. Ids, no text.

    python3 -I texts/scripts/link_rebbe.py            # writes the file
    python3 -I texts/scripts/link_rebbe.py report     # also prints the counts and every id left without a link

Reads unified/data (pieces, subjects, recordings, ext_maamarim), chassidus/data/catalog/items, chabadorg/data/nodes,
chabadlibrary/data/nodes and openings, and the tables of contents in raw/toc/. Words are compared by `skel`: no points or
quotes, no ו or י inside a word, the usual abbreviations written out (הוי' = ה', יו"ט = יום טוב, ת"ר = תנו רבנן).

Pieces that unified/data/pieces already links to both sites are left out; those it links to one site are here only if
the other one was found. One exception: a piece linked there to a maamar that is not in Melukat, while most of its
recordings are filed under Melukat, gets the Melukat maamar of that year and opening, and a note (זאת חוקת תשכ"ט).

Likkutei Sichos (chabad.org book 6484400; chabadlibrary has volumes 30-39 only). The number in our id is the letter the
printed sicha carries among those of its parsha in the volume, `(ב)`, not its place in the volume or among all the
headings that name the parsha: `חלק ט"ו - וירא - שיחה ד'` is `וירא - כ' מר חשון (ד)`. chabadlibrary counts the same way.
  ls_volume      a volume section: the volume with the same number
  ls_number      the heading in that volume with the same parsha or day and the same letter
  ls_single      the volume has one heading for that parsha or day, so no number is needed
  ls_position    the heading is the n-th of its parsha but carries no letter itself (`דברים (א)`, `דברים (ב)`,
                 `דברים שבת חזון` = 3): sure when the recordings name the rest of the heading, else likely
  ls_plain       our id has no number, and one heading is the day alone while another adds something to it: likely
  ls_title       our id has no number, but the recordings' own titles name the letter or the rest of the heading
                 (`תזריע - פ' החודש`): sure when all do, likely when three in four do or the day in our id is wrong
  ls_file        the same from Heichal Menachem's subtitle or file name (`20_vayechi_3`, `..._sicha_1_...`). On the 186
                 recordings whose id has a number, the number in the file name is the same one every time
  ls_hosafos     the titles say `הוספות לפרשת ...`: the volume's page of additions, likely
A number-less id of a parsha with several sichos gets no row: it may be any of them.

Maamarim, by year, opening words and date. The year is our piece's own; the date is the one in our label. Candidates are
the maamarim of that year in Toras Menachem (2988329, whose headings are `opening, occasion, year`) and Melukat (3139962,
`מאמר opening year`). The shorter opening must be the start of the longer; words before a `גו'` may be missing on our side.
  maamar_date      opening, year and date agree, and nothing else does: sure
  maamar_year      opening and year agree with one maamar and there is no date to compare (or it is a day off: likely):
                   sure when our label has none and two words or more agree, else likely
  maamar_melukat   the same, where the recordings are filed under Melukat: the maamar of that year Melukat printed
  maamar_occasion  the page we already had is of the same occasion or day and year as the other site's, and the openings
                   agree: sure
  maamar_day_words the only maamar of that day whose opening shares two of our first three words, give or take a letter
                   (חייב אדם לבסומי = חייב איניש לבסומי): likely
  maamar_order     our label says (הא') or (הב') and the site has exactly two of that year and opening: likely
A maamar headed (מאמר ב) is likely when the site lacks the (מאמר א) of that day.
A label that skips a word of the opening (בשעה שעלה [משה] למרום) counts only when no opening agrees as it stands, and is
likely unless the date agrees. A date that disagrees by more than a day is never overruled.
The chabadlibrary page is Melukat's when chabad.org's is (`melukat_twin`). Otherwise it is the Toras Menachem entry with
the same occasion and year (`cl_of`), or the only one of that day; where its opening is known it must agree too. `report`
prints that test over all of chabad.org's Toras Menachem: 420 agree, 13 do not. Read by hand, 12 of the 13 are the same
maamar opened a few words earlier, and one is an addition, not the maamar; none of the 13 is used.

Others
  melukat_volume   the volumes of Melukat on chabadlibrary (likely: our sections mix two editions); chabad.org divides the book by months and has no such page
  reshimos_number  Reshimos, by the number of the booklet (רשימה יא = חוברת יא)
  whole_work_page  Inyana Shel Toras HaChassidus: chabad.org has all its paragraphs on one page
"""
import glob
import json
import os
import re
import sys
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import toc    # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(ROOT, "texts", "data", "links", "rebbe.jsonl")
LS, TM, MELUKAT, LESSONS = 6484400, 2988329, 3139962, {3797971, 6969418, 531523}
LS_CL, TM_CL, MELUKAT_CL, RESHIMOS, INYANA_PAGE = 1300000000, 1400000000, 1500000000, 2988330, 4632005
FIELDS = ("sid", "text_url", "text_src", "chabadorg_aid", "chabadorg_book", "chabadlibrary_id", "chabadlibrary_url",
          "method", "conf", "note")
VALUE = {c: v for v, cs in ((1, "אבגדהוזחט"), (10, "יכלמנסעפצ"), (100, "קרשת")) for v, c in zip(range(v, v * 10, v), cs)}


def read(folder):
    return [json.loads(line) for f in sorted(glob.glob(os.path.join(ROOT, folder, "*.jsonl"))) for line in open(f, encoding="utf-8")]


def gem(s):
    return sum(VALUE.get(c, 0) for c in s)


# ---- words

ABBR = {"הוי": "ה", "הויה": "ה", "והי": "והיה", "יוט": "יום טוב", "רה": "ראש השנה", "תר": "תנו רבנן", "להע": "להבין ענין",
        "אר": "אמר רבי", "אריז": "אריז", "ר": "רבי", "אלוקיך": "אלקיך", "אלוקיכם": "אלקיכם", "אלוקים": "אלקים",
        "אלוקינו": "אלקינו", "אלוקנו": "אלקינו", "אלוקך": "אלקיך", "שמחת": "שמחת תורה", "שמעצ": "שמיני עצרת", "פ": "פרשת",
        "רח": "ראש חודש", "צאינה": "צאנה", "תהי": "תהיה", "הא": "ה אלקיכם", "רש": "רבי שמעון", "אלוקי": "אלקי"}


def bare(text):
    text = re.sub("[\u0591-\u05c7\u200e\u200f\u00ad*]", "", text.replace("\u05be", " "))
    return re.sub("['\"׳״`’”“]", "", text)


def skel(text):
    """The words of a heading, reduced so that two spellings of one word are equal."""
    out = []
    for w in re.sub(r"[^א-ת0-9]+", " ", bare(text)).split():
        for x in ABBR.get(w, w).split():
            if x not in ("גו", "כו", "וגו", "וכו"):
                x = re.sub("ם(?=.)", "מ", x).translate(str.maketrans("ךםןףץ", "כננפצ"))
                out.append(x[0] + re.sub("[וי]", "", x[1:]))
    return out


# ---- the sites

CO = {r["aid"]: r for r in read("chabadorg/data/nodes")}
CL = {r["cl_id"]: r for r in read("chabadlibrary/data/nodes")}
OPENING = {r["cl_id"]: r["opening_he"] for r in read("chabadlibrary/data/openings") if r["opening_he"]}
KIDS = defaultdict(list)
for _r in sorted(CO.values(), key=lambda r: r["ord"]):
    KIDS[_r["parent_aid"]].append(_r)


def row(sid, aid, book, cl, method, conf, note=None):
    if not aid and not cl:
        return None
    cl_url = f"https://chabadlibrary.org/books/{cl}" if cl else None
    return dict(zip(FIELDS, (sid, f"https://www.chabad.org/{aid}" if aid else cl_url, "chabadorg" if aid else "chabadlibrary",
                             aid, book if aid else None, cl, cl_url, method, conf, note)))


# ---- Likkutei Sichos

OCC = {"אחרי מות": "אחרי", "וזאת הברכה": "ברכה", "פסח": "חג הפסח", "שבועות": "חג השבועות", "סוכות": "חג הסוכות",
       "יום כיפור": "יום הכיפורים", "שמחת תורה": 'ברכה שמח"ת', "כ חשון": "כ מר חשון", "יב תמוז": "יב יג תמוז", "יח אלול": "חי אלול"}
MONTH = "ניסן|אייר|סיון|תמוז|אב|אלול|תשרי|חשון|כסלו|טבת|שבט|אדר"
IN_FILE = {"19_kislev": "יט כסלו", "shabbos_chazon": "שבת חזון", "7_cheshvon": "ז מרחשון"}      # days in the file names used here
OTHER = re.compile(r"הוספות|zos chanukah|matos masei", re.I)     # a title that names another sicha than its id does


def ls_entries():
    """{volume: [{aid, words, n, title}]}: `n` is the letter in brackets."""
    out = {}
    for v in KIDS[LS]:
        rows = []
        for r in KIDS[v["aid"]]:
            t = bare(r["title_he"])
            m = re.search(r"\(([א-י])\)", t)
            rows.append({"aid": r["aid"], "n": gem(m.group(1)) if m else None, "title": r["title_he"],
                         "words": skel(re.sub(r"\([א-י]\)", " ", t))})
        out[v["ord"]] = rows
        assert gem(bare(v["title_he"]).split()[1]) == v["ord"], v
    return out


def starts(words, occ):
    return words[:len(occ)] == occ


def from_file(item, vol):
    """What Heichal Menachem's own subtitle and file name (`20_vayechi_3`, `…chelek_13_sicha_1_page_114…`) say: (words, number)"""
    name = item.get("file_name") or ""
    m = re.match(r"(\d\d)_|.*?(?:chelek|vol)_(\d+)_", re.sub(r"^\d\d[-_](?=.*chelek)", "", name))
    if not m or int(m.group(1) or m.group(2)) != vol:
        return "", None
    n = re.search(r"sicha_(\d)(?!\d)|(?<=[a-z])_(\d)$", name)
    words = [item.get("subtitle") or ""] + [he for en, he in IN_FILE.items() if en in name]
    return " ".join(skel(" ".join(words))), int(n.group(1) or n.group(2)) if n else None


def ls_piece(p, recs, volumes):
    """(entry, method, conf, note), or a reason why not. `recs`: (title, Heichal Menachem's catalog item) of its recordings."""
    titles = [t for t, _ in recs]
    m = re.fullmatch(r"piece:likkutei_sichos:0:v(\d+)_(.+?)(?:_(\d+))?", p["sid"])
    if not m:       # אגרת התשובה (ב), with no volume in the id
        w, n = skel(p["label_he"])[:-1], gem(bare(p["label_he"]).split("(")[1].rstrip(")"))
        hits = [e for es in volumes.values() for e in es if e["words"] == w and e["n"] == n]
        return (hits[0], "ls_number", "sure", None) if len(hits) == 1 else "no such heading"
    vol, slug = int(m.group(1)), m.group(2)
    if re.fullmatch(r"v\d+_avos_\d+", p["sid"].split(":")[-1]):
        slug, n = m.group(2) + "_" + m.group(3), None
    else:
        n = int(m.group(3)) if m.group(3) else None
    name = bare(p["label_he"].split(" - ")[1])
    name = re.sub("^א (?=" + MONTH + ")", "ראש חודש ", OCC.get(name, name))
    occ, entries = skel(name), volumes[vol]
    short = occ[1:] if occ[0] == "כ" else occ       # `תצא ג'` for כי תצא
    here = [e for e in entries if starts(e["words"], occ)]
    text = [" ".join(skel(re.sub(r"[-–] *(?:#\d+|חלק .{1,4})$", "", t))) for t in titles]
    files = [from_file(i, vol) for _, i in recs]
    mixed = [t for t in titles if OTHER.search(t)]

    def soft(conf, e):
        if mixed:
            return "likely", "a recording under this id is of another sicha"
        return conf, None
    if not here:
        month = [e for e in entries if e["words"] == occ[-1:] and e["n"] is None]
        if slug[:2].isdigit() and month:
            return month[0], "ls_title", "likely", "the heading names the month only"
        named = {e["aid"]: e for e in entries for t in text if e["n"] and
                 re.search(r"(?:^| )%s %s(?: |$)" % (re.escape(" ".join(e["words"])), "אבגדהוזחטי"[e["n"] - 1]), t)}
        if len(named) == 1:
            return next(iter(named.values())), "ls_title", "likely", "the day in our id is wrong; by the recordings' titles"
        return "no heading for it in the volume"
    if n:
        hit = [e for e in here if e["n"] == n]
        if len(hit) == 1:
            return (hit[0], "ls_number", *soft("sure", hit[0]))
        if len(here) == 1 and slug.endswith("-%02d" % n):
            return here[0], "ls_single", "sure", "the number in our id is the day of the month"
        if len(here) == 1 and n == 1:
            return here[0], "ls_single", "likely", "the site has one sicha for it"
        if not hit and n <= len(here) and here[n - 1]["n"] is None:
            more = " ".join(here[n - 1]["words"][len(occ):])
            told = more and any(more in t for t in text + [w for w, _ in files])
            return here[n - 1], "ls_position", "sure" if told else "likely", None if told else "by its place among the sichos of the parsha"
        return "no sicha of that number"
    if text and len(mixed) == len(titles) and "הוספות" in mixed[0]:
        return entries[-1], "ls_hosafos", "likely", "in the additions at the end of the volume"
    if len(here) == 1:
        if any(e["words"][-len(occ):] == occ for e in entries if e not in here):
            return here[0], "ls_plain", "likely", "another heading of the volume names the day too"
        return (here[0], "ls_single", *soft("sure", here[0]))
    # what the recordings' titles add to the parsha: a letter, or the rest of a heading
    named, silent, by_file = Counter(), 0, False
    for t, (words, number) in zip(text, files):
        got = set()
        num = re.search(r"%s ([א-י])(?: |$)" % re.escape(" ".join(short)), t)
        for e in here:
            more = " ".join(e["words"][len(occ):])
            if num and e["n"] == gem(num.group(1)) or more and more in t:
                got.add(e["aid"])
            elif more and sum(1 for x in here if x["words"][:len(occ) + 2] == e["words"][:len(occ) + 2]) == 1 \
                    and len(e["words"]) > len(occ) + 1 and t.endswith(" ".join(e["words"][:len(occ) + 1])):
                got.add(e["aid"])
        if not got:
            got = {e["aid"] for e in here if number and e["n"] == number or
                   len(e["words"]) > len(occ) and " ".join(e["words"][len(occ):]) in words}
            by_file = by_file or bool(got)
        if len(got) == 1:
            named[got.pop()] += 1
        else:
            silent += 1
    if named:
        aid, count = named.most_common(1)[0]
        if count * 4 < len(text) * 3:
            return f"{len(here)} sichos in the volume, and the recordings under this id seem to be of two of them"
        return (next(e for e in here if e["aid"] == aid), "ls_file" if by_file and count == len(text) else "ls_title",
                "sure" if count == len(text) else "likely",
                f"{len(text) - count} of {len(text)} recordings do not name this sicha" if count < len(text) else None)
    plain = [e for e in here if e["words"] == occ]
    if len(plain) == 1 and plain[0]["n"] is None:
        return (plain[0], "ls_plain", "likely", soft("likely", plain[0])[1] or "another heading of the volume names the day too")
    return f"{len(here)} sichos in the volume and no number in our id"


def ls_library(vol, e, volumes):
    """The chabadlibrary page of a chabad.org heading of volumes 30-39."""
    vid = LS_VOLUMES.get(vol)
    if not vid:
        return None
    same = [x for x in volumes[vol] if x["words"] == e["words"]]
    names = [e["words"], e["words"][1:]] if e["words"][0] in ("חג", "כ") else [e["words"]]       # חג השבועות, כי תשא
    nodes = [c for c in toc.library(vid)["data"] if [w for w in skel(c["heading"]) if w != "פרשת"] in names]
    if len(nodes) != 1:
        return None
    if e["n"] is None:
        return nodes[0]["id"] if len(same) == 1 else None
    kids = [c["id"] for c in toc.library(nodes[0]["id"])["data"] if skel(c["heading"])[-1:] == ["אבגדהוזחטי"[e["n"] - 1]]]
    return kids[0] if len(kids) == 1 else None


# ---- maamarim

MONTHS = {"ניסן": 1, "אייר": 2, "סיון": 3, "תמוז": 4, "אב": 5, "אלול": 6, "תשרי": 7, "חשון": 8, "מרחשון": 8, "כסלו": 9, "טבת": 10,
          "שבט": 11, "אדר": 12}
DAYS = (("ערב חג השבועות", (3, 5)), ("ערב שבועות", (3, 5)), ("ערב ראש השנה", (6, 29)), ("ערה", (6, 29)),
        ("לג בעומר", (2, 18)), ("חמשה עשר באב", (5, 15)), ("חמשה עשר בשבט", (11, 15)), ("ג דסליחות", ("slichos", 3)), ("שושן פורים", (12, 15)), ("פורים קטן", (0, 0)), ("פורים", (12, 14)))
YEAR = re.compile(r"ה?ת(ש|נש)[א-ת]{0,3}|הת?שד?מ|תשדמ")


def dates(text):
    """The days a heading or label names, as (month, day); (month, 'rch') for a Rosh Chodesh. Nisan is 1."""
    t = " ".join(re.sub(r"[^א-ת ]", " ", bare(text)).split())
    t = re.sub(r"\b(?:אדר|אדרח|אדר) ?(?:שני|ב|ראשון|א)\b", "אדר", t)
    t = re.sub(r"\bמנחם אב\b|\bמנחםאב\b", "אב", t).replace("מר חשון", "חשון")
    t = re.sub(r"מבהח(?: ו?ערח)? \S+", " ", t) if "וערח" not in t else re.sub(r"מבהח וערח", "ערח", t)
    out = set()
    for name, d in DAYS:
        if re.search(r"\b%s\b" % name, t):
            out.add(d)
            t = t.replace(name, " ")
    for d, m in re.findall(r"\b(?:אור )?ל?(יוד|טוב|כף|וו|ואו|[א-ל][א-ט]?|חי|יז|טו|טז) (?:ב)?(%s)\b" % "|".join(MONTHS), t):
        if d != "ל":
            out.add((MONTHS[m], {"יוד": 10, "טוב": 17, "כף": 20, "וו": 6, "ואו": 6}.get(d) or gem(d)))
    for d, m in re.findall(r"\b(טו|יא|יג|יב|יד) ?ב(אב|שבט|ניסן|תמוז)\b", t):
        out.add((MONTHS[m], gem(d)))
    for e, m in re.findall(r"(ערח|ערב רח|ערב ראש חודש|ראש חודש|אדרח|דרח|רח) (%s)\b" % "|".join(MONTHS), t):
        out.add((MONTHS[m], "eve" if e[0] == "ע" else "rch"))
    return out


def meet(a, b, near=False):
    """Do two sets of dates name one day? None when either is empty, or (`near`) when they are a day apart."""
    if not a or not b:
        return None

    def wide(s):
        out = set(s)
        for m, d in s:
            if m == "slichos":
                continue
            if d in ("rch", 1):
                out |= {(m, "rch"), (m, 1), (m - 1 or 12, 30)}
            if d == 30:
                out |= {(m % 12 + 1, "rch")}
            if d == "eve":
                out |= {(m - 1 or 12, 29)}
        return out
    if wide(a) & wide(b):
        return True
    return None if near and any(m == x and isinstance(d, int) and isinstance(y, int) and abs(d - y) == 1 for m, d in a for x, y in b) else False


def year_of(text):
    ys = [5000 + gem(y) - 0 for y in re.findall(r"\bה?(תש[א-ת]{0,2}|תנשא|תשדמ|תשחי)\b", bare(text).replace("-", " "))]
    return [y + 0 for y in ys]


def occasion(text):
    """An occasion line reduced to its words: the two sites print the same one."""
    t = bare(text).replace("בסד", " ")
    t = re.sub(r"(?<![א-ת])ה(?=תש|תנש)", "", t)
    w = [x for x in re.sub(r"[^א-ת]+", " ", t).split()]
    return " ".join(w).replace("מוצאי שפ", "מוצשק פ").replace("יוד ", "י ").replace("כף ", "כ ").replace("דחג", "ד חג").replace("ראש חודש", "רח")


def sites_maamarim(ext):
    """Every maamar of the two books, with its opening, year, occasion line and dates. A Melukat heading has no occasion
    line; its twin on chabadlibrary (unified/data/ext_maamarim, `same_as`) is headed by nothing else."""
    out = []
    for r in CO.values():
        if r["book_aid"] not in (TM, MELUKAT) or r["depth"] != 2:
            continue
        t, parent = r["title_he"], CO[r["parent_aid"]]["title_he"]
        m = re.fullmatch(r"(?:מאמר|להבין מאמר)? ?(.+?) (תש\S+|תנש\S+|ת\"ש)", t) if t.startswith("מאמר ") else None
        if m:
            years, occ, head = year_of(m.group(2)), None, m.group(1).replace("..", " גו ")
            twin = melukat_twin(ext, r["aid"])
            if twin:
                occ = CL[twin]["heading"]
                years = sorted(set(years + year_of(occ)))
            when = dates(occ or "")
        elif r["book_aid"] == TM and "," in t and "(רשימה" not in t and "(הוספה" not in t and not re.match(
                r"(?:ש\"פ|מוצש\"ק|יום|ליל|אור ל|ערב|מברק|מכתב|נוסח|ר\"ד|קונטרס|ברכ|משיח|שיח|יחידות|השלמ|הדרן|סיום|תוכן|מוצאי|פורים|ל\"ג|אחרון|י\"|כ\"|ט\"|וא\"ו תשרי|צום)", t):
            head, occ = t.split(",", 1)
            m = re.match(r"(.+?) ((?:יום|ליל|ש\"פ|מוצ).*)", head)
            if m and not re.search("[א-ת]{3}.*[א-ת]{4}", occ.replace("התש", "")):       # the comma is missing
                head, occ = m.group(1), m.group(2) + "," + occ
            years, when = [5000 + gem(bare(parent).split()[-1])], dates(occ)
        else:
            continue
        out.append({"aid": r["aid"], "twin": melukat_twin(ext, r["aid"]), "book": r["book_aid"], "words": skel(head), "gap": bool({"גו", "וגו"} & set(bare(head).split())) or head.startswith("וי"),
                    "years": years, "occ": occasion(occ) if occ else None, "when": when, "title": t, "month": parent})
    return out


def melukat_twin(ext, aid):
    """The page of the same maamar in chabadlibrary's Melukat (by unified/data/ext_maamarim; else the only one of that opening and year)."""
    same = [int(s.split(":")[1]) for s in (ext.get(("chabadorg", str(aid))) or {}).get("same_as") or [] if s.startswith("chabadlibrary:")]
    same = [i for i in same if CL[i]["book_id"] == MELUKAT_CL]
    m = re.match(r"מאמר (.+?) (הת\S+|ת\S+)$", bare(CO[aid]["title_he"]))
    if not same and m:
        same = [i for i, o in OPENING.items() if CL[i]["book_id"] == MELUKAT_CL
                and set(year_of(m.group(2))) & set(year_of(CL[i]["heading"])) and same_opening(skel(m.group(1)), skel(o), False)]
    return same[0] if len(same) == 1 else None


def same_opening(ours, site, gap):
    """How many words agree, or 0. `gap`: the site's heading skips words (ויאמר משה גו' בחר לנו אנשים)."""
    n = min(len(ours), len(site))
    if n and ours[:n] == site[:n]:
        return n
    if gap and len(ours) > 1:
        for i in range(1, len(site) - len(ours) + 1):
            if site[i:i + len(ours)] == ours:
                return len(ours)
    if gap and len(ours) > 2 and ours[0] == site[0]:       # ויאמר גו' מחר חודש = ויאמר לו יהונתן מחר חודש
        for i in range(1, len(site) - 1):
            if site[i:i + len(ours) - 1] == ours[1:]:
                return len(ours) - 1
    return 0


def skips(ours, e):
    """Our label skips a word of the opening (בשעה שעלה [משה] למרום): its words, three or more, all there in order, from the first."""
    for site in (e["words"], skel(OPENING.get(e["twin"], ""))):
        rest = iter(site)
        if len(ours) > 2 and site[:1] == ours[:1] and all(w in rest for w in ours):
            return True
    return False


def close(a, b):
    """Two spellings of one word: one letter more, less or other, or the same letters in another order."""
    if min(len(a), len(b)) < 3:
        return a == b
    x, y = Counter(a), Counter(b)
    return max(sum((x - y).values()), sum((y - x).values())) <= 1


CL_BY_OCC, CL_YEAR = defaultdict(list), defaultdict(list)
for _r in CL.values():
    if _r["book_id"] == TM_CL and _r["node_type"] == "entry" and _r["genre"] == "maamar" and occasion(_r["heading"]):
        CL_BY_OCC[occasion(_r["heading"])].append(_r["cl_id"])
        for _y in set(year_of(CL[_r["parent_id"]]["heading"])):
            CL_YEAR[_y].append(_r["cl_id"])
CHECKED = Counter()


def cl_of(e, check=False):
    """The chabadlibrary page of a maamar of chabad.org's Toras Menachem: the entry with the same occasion line."""
    ids = CL_BY_OCC.get(e["occ"] or "", [])
    if not ids and e["when"]:       # the lines differ (`ג' דסליחות`, `כ"ו אלול, ג' דסליחות`): the one maamar of that day
        ids = [i for y in e["years"] for i in CL_YEAR[y] if meet(dates(CL[i]["heading"]), e["when"])]
    if len(ids) != 1:
        return None
    if ids[0] in OPENING:
        there = skel(OPENING[ids[0]])
        ok = bool(same_opening(e["words"], there, True) or same_opening(there, e["words"], True)
                  or len(set(e["words"][:3]) & set(there)) > 1)
        if check:
            CHECKED[ok] += 1
        return ids[0] if ok else None
    return ids[0]


def maamar(p, sites, sections):
    """(entry, chabadlibrary id, method, conf, note), or a reason why not"""
    head, _, tail = p["label_he"].partition(" - ")
    which = re.search(r"\((הא|הב)'?\)", head)
    ours = skel(re.sub(r"\([^)]*\)", " ", head))
    if len(ours) > 2 and ours[-1] in ("כד", "מלקט", "מסלל"):       # כו' cut short; `Melukat`; `another recording`
        ours = ours[:-1]
    refs = p["ext_refs"] or []
    cl = [int(r["ext_id"]) for r in refs if r["src"] == "chabadlibrary"]
    aid = [int(r["ext_id"]) for r in refs if r["src"] == "chabadorg" and CO[int(r["ext_id"])]["book_aid"] not in LESSONS]
    # the recordings are filed under Melukat: the maamar is the one Melukat printed
    in_melukat = 2 * sum(1 for x in sections if any(y.startswith("sec:sefer_hamaamarim_melukat:") for y in x)) > len(sections)
    wrong = in_melukat and cl and not any(CL[c]["book_id"] == MELUKAT_CL for c in cl) and any(
        e["book"] == MELUKAT and p["year"] in e["years"] and same_opening(ours, e["words"], e["gap"]) for e in sites)

    def day(e):
        return re.sub(r" מאמר .(?= )", "", e["occ"]) if e["occ"] else e["aid"]

    def best(es):
        return sorted(es, key=lambda e: (e["book"] != MELUKAT, e["aid"]))

    def page(es):
        """The chabadlibrary page: Melukat's if chabad.org's is Melukat's, else Toras Menachem's."""
        return next(filter(None, [e["twin"] for e in es] + [cl_of(e) for e in es]), None)
    if cl and not wrong:
        occs, when = {occasion(CL[c]["heading"]) for c in cl}, set().union(*(dates(CL[c]["heading"]) for c in cl))
        year = set().union(*(year_of(CL[c]["heading"]) for c in cl))
        hits = [e for e in sites if same_opening(ours, e["words"], True) or len(set(ours[:3]) & set(e["words"][:4])) > 1]
        hits = [e for e in hits if e["occ"] in occs] or [e for e in hits if year & set(e["years"]) and meet(when, e["when"])]
        if len({day(e) for e in hits}) == 1:
            return best(hits)[0], cl[0], "maamar_occasion", "sure", None
        return "linked to chabadlibrary; no chabad.org page of that opening and day"
    if aid:
        es = best(e for e in sites if e["aid"] in aid)
        return (es[0], page(es), "maamar_occasion", "sure", None) if es and page(es) else "linked to chabad.org; no chabadlibrary page found"
    pool = [e for e in sites if p["year"] in e["years"]] if p["year"] else [e for e in sites if e["book"] == MELUKAT] if in_melukat else []
    hits = [(e, same_opening(ours, e["words"], e["gap"])) for e in pool]
    hits = [(e, n) for e, n in hits if n]
    note = None
    if not hits:
        hits = [(e, 1) for e in pool if skips(ours, e)]
        note = "our label skips a word of the opening" if hits else None
    if in_melukat and any(e["book"] == MELUKAT for e, _ in hits):
        hits = [(e, n) for e, n in hits if e["book"] == MELUKAT]
    mine = dates(tail)
    if mine:
        agree = [(e, n) for e, n in hits if meet(mine, e["when"])]
        silent = [(e, n) for e, n in hits if meet(mine, e["when"], True) is None]
        method, conf = ("maamar_date", "sure") if agree else ("maamar_year", "likely")
        if not agree and not silent:
            near = [e for e in pool if meet(mine, e["when"]) and
                    sum(any(close(a, b) for b in e["words"][:5]) for a in ours[:3]) > 1]
            if len({day(e) for e in near}) != 1:
                return "no maamar of that opening, year and date" + (": " + "; ".join(e["title"] for e, _ in hits) if hits else "")
            agree, method, conf, note = [(e, 2) for e in near], "maamar_day_words", "likely", "the openings differ in a word"
        hits = agree or silent
        if not agree:
            note = "a day apart from the date in our label" if any(e["when"] for e, _ in hits) else "the heading has no day to compare with ours"
    else:
        method, conf = "maamar_year", "sure" if hits and max(n for _, n in hits) > 1 else "likely"
    groups = {}
    for e, _ in hits:
        groups.setdefault(day(e), []).append(e)
    if len(groups) == 2 and which:
        pick = sorted(groups.values(), key=lambda es: min(e["aid"] for e in es))[which.group(1) == "הב"]
        method, conf, note = "maamar_order", "likely", "the site has two with this opening in the year; by their order"
    elif len(groups) == 1:
        pick = next(iter(groups.values()))
    else:
        return "no maamar of that opening and year" if not groups else "several fit: " + "; ".join(e["title"] for es in groups.values() for e in es)
    if in_melukat and method == "maamar_year":
        method = "maamar_melukat"
    if wrong:
        note = "unified/data/pieces links it to another maamar of that year"
    pick = best(pick)
    m = re.search(r" מאמר [ב-ד](?= )", pick[0]["occ"] or "")
    if m and conf == "sure" and pick[0]["occ"].replace(m.group(), " מאמר א") not in {e["occ"] for e in sites}:
        conf, note = "likely", "the second maamar of that day; the site does not have the first, which may open the same way"
    return pick[0], page(pick), method, conf, note


def main():
    global LS_VOLUMES
    LS_VOLUMES = {gem(bare(c["heading"]).split()[1]): c["id"] for c in toc.library(LS_CL)["data"]}
    ext = {(e["src"], e["ext_id"]): e for e in read("unified/data/ext_maamarim")}
    volumes, sites = ls_entries(), sites_maamarim(ext)
    for e in sites:
        cl_of(e, check=True)
    items = {i["id"]: i for i in read("chassidus/data/catalog/items")}
    titles, sections = defaultdict(list), defaultdict(list)
    for r in read("unified/data/recordings"):
        if r["piece_sid"]:
            sections[r["piece_sid"]].append(r["section"] or [])
        if (r["piece_sid"] or "").startswith("piece:likkutei_sichos:"):
            titles[r["piece_sid"]].append((r["title"], items.get(r["hm_item_id"], {})))
    out, left = [], []
    for p in read("unified/data/pieces"):
        sid, refs = p["sid"], p["ext_refs"] or []
        srcs = {r["src"] for r in refs if not (r["src"] == "chabadorg" and CO[int(r["ext_id"])]["book_aid"] in LESSONS)}
        if p["work"] == "likkutei_sichos":
            got = ls_piece(p, titles[sid], volumes)
            if not isinstance(got, str):
                e, method, conf, note = got
                vol = next(v for v, es in volumes.items() if e in es)
                got = row(sid, e["aid"], LS, ls_library(vol, e, volumes) if method != "ls_hosafos" else None, method, conf, note)
        elif p["work"] == "reshimos":
            n = sid.split("_")[-1]
            hits = [c["article-id"] for c in toc.chabadorg(RESHIMOS)["children"] if bare(c["hebrew-title"]) == "חוברת " + n]
            got = row(sid, hits[0], RESHIMOS, None, "reshimos_number", "sure") if len(hits) == 1 else "no such booklet"
        elif p["rebbe"] == "rebbe" or p["work"] == "sefer_hamaamarim_melukat":
            got = maamar(p, sites, sections[sid])
            if srcs == {"chabadorg", "chabadlibrary"} and not (not isinstance(got, str) and got[4] and "another maamar" in got[4]):
                continue
            if not isinstance(got, str):
                e, cl, method, conf, note = got
                got = row(sid, e["aid"], e["book"], cl, method, conf, note)
        else:
            continue
        (left if isinstance(got, str) else out).append((p, got) if isinstance(got, str) else got)
    melukat = {r["ord"]: r["cl_id"] for r in CL.values() if r["parent_id"] == 1500000000}
    for s in read("unified/data/subjects"):
        sid = s["sid"]
        if re.match(r"sec:likkutei_sichos:v\d+$", sid):
            v = int(sid.split(":v")[1])
            out.append(row(sid, KIDS[LS][v - 1]["aid"], LS, LS_VOLUMES.get(v), "ls_volume", "sure"))
        elif sid.startswith("sec:kuntresim/inyana_shel_toras_hachassidus:"):
            out.append(row(sid, INYANA_PAGE, 4631998, None, "whole_work_page", "sure", "all 21 paragraphs are on this one page"))
        elif re.match(r"sec:sefer_hamaamarim_melukat:v[1-4]$", sid):
            out.append(row(sid, None, None, melukat[int(sid[-1])], "melukat_volume", "likely",
                           "otzer's recordings here follow another edition, in more volumes"))
    out.sort(key=lambda r: r["sid"])
    assert len({r["sid"] for r in out}) == len(out)
    lines = [json.dumps(r, ensure_ascii=False) for r in out]
    assert max(map(len, lines)) < 2000
    data = "\n".join(lines) + "\n"
    assert len(data.encode()) < 240_000, len(data.encode())
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write(data)
    print(len(out), "rows;", len(left), "pieces left;", Counter((r["method"], r["conf"]) for r in out))
    if "report" in sys.argv:
        print("cl_of against known openings:", dict(CHECKED))
        for p, why in left:
            print("LEFT", p["sid"], p["hm_recordings"] + p["otzer_recordings"], "|", p["label_he"], "|", why)


if __name__ == "__main__":
    main()
