"""Parse a HebrewBooks single-page PDF of a Kehot מפתח into rows.

The pages are scans with an OCR text layer (fonts not embedded). We read word
boxes with `pdftotext -bbox` (poppler), which gives each word's position and
its letters in visual (reversed) order, so the columns of the table can be
told apart by position instead of by the bidi-scrambled `-layout` text.

Columns, right to left: number (`א.`), opening words + summary (wrapping onto
more lines), occasion (זמן אמירתו), printed page. Occasion and page sit on the
last line of a wrapped entry.

Pure functions plus one pdftotext call; tested by scripts/test_tocparse.py.
"""
import html
import re
import shutil
import subprocess

BIDI = re.compile("[‎‏‪-‮]")
MIRROR = str.maketrans("()[]", ")(][")
NUMERAL_RE = re.compile(r"^[א-ת]{1,3}\.$")

LETTER_VALUES = {
    "א": 1, "ב": 2, "ג": 3, "ד": 4, "ה": 5, "ו": 6, "ז": 7, "ח": 8, "ט": 9,
    "י": 10, "כ": 20, "ך": 20, "ל": 30, "מ": 40, "ם": 40, "נ": 50, "ן": 50, "ס": 60, "ע": 70,
    "פ": 80, "ף": 80, "צ": 90, "ץ": 90, "ק": 100, "ר": 200, "ש": 300, "ת": 400,
}


def hebrew_numeral(s):
    """'קכה' -> 125, 'ט״ו' -> 15, 'א׳ב' -> 1002 (geresh after a letter = thousands)."""
    s = s.strip().rstrip(".").replace('"', "״").replace("'", "׳")
    if not s:
        raise ValueError("empty numeral")
    total = 0
    if re.match(r"^[א-ט]׳.", s):  # thousands: א׳ב
        total += LETTER_VALUES[s[0]] * 1000
        s = s[2:]
    s = s.replace("״", "").replace("׳", "")
    for ch in s:
        if ch not in LETTER_VALUES:
            raise ValueError(f"not a Hebrew numeral: {s!r}")
        total += LETTER_VALUES[ch]
    return total


def to_hebrew_numeral(n):
    """125 -> 'קכה', 15 -> 'טו', 16 -> 'טז', 1002 -> 'א׳ב' (TOC style, no gershayim)."""
    out = ""
    if n >= 1000:
        out = to_hebrew_numeral(n // 1000) + "׳"
        n %= 1000
    for val, ch in ((400, "ת"), (300, "ש"), (200, "ר"), (100, "ק")):
        while n >= val:
            out += ch
            n -= val
    if n == 15:
        return out + "טו"
    if n == 16:
        return out + "טז"
    for val, ch in ((90, "צ"), (80, "פ"), (70, "ע"), (60, "ס"), (50, "נ"), (40, "מ"), (30, "ל"),
                    (20, "כ"), (10, "י"), (9, "ט"), (8, "ח"), (7, "ז"), (6, "ו"), (5, "ה"),
                    (4, "ד"), (3, "ג"), (2, "ב"), (1, "א")):
        while n >= val:
            out += ch
            n -= val
    return out


def fix_word(visual):
    """A -bbox word is in visual order: reverse it, then un-mirror brackets."""
    return BIDI.sub("", visual)[::-1].translate(MIRROR)


def words_from_bbox_xml(xml):
    out = []
    for m in re.finditer(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</word>', xml):
        t = fix_word(html.unescape(m.group(5)))
        if t:
            out.append({"x0": float(m.group(1)), "y0": float(m.group(2)), "x1": float(m.group(3)),
                        "y1": float(m.group(4)), "t": t})
    return out


def page_words(pdf):
    exe = shutil.which("pdftotext")
    if not exe:
        raise SystemExit("pdftotext (poppler-utils) is required: apt-get install poppler-utils")
    xml = subprocess.run([exe, "-bbox", pdf, "-"], capture_output=True, text=True, check=True).stdout
    return words_from_bbox_xml(xml)


def group_lines(words, tol=4.0):
    lines = []
    for w in sorted(words, key=lambda w: w["y0"]):
        if lines and abs(lines[-1]["y"] - w["y0"]) < tol:
            lines[-1]["words"].append(w)
        else:
            lines.append({"y": w["y0"], "words": [w]})
    for ln in lines:
        ln["words"].sort(key=lambda w: -w["x0"])  # right to left
        hs = sorted(w["y1"] - w["y0"] for w in ln["words"])
        ln["h"] = hs[len(hs) // 2]
    return lines


def clusters(line_words, gap=12.0):
    """Split a right-to-left list of words where the horizontal gap exceeds `gap`."""
    out = []
    for w in line_words:
        if out and out[-1][-1]["x0"] - w["x1"] > gap:
            out.append([w])
        else:
            if not out:
                out.append([w])
            else:
                out[-1].append(w)
    return out


def join(ws):
    return " ".join(w["t"] for w in ws)


def column_edges(words):
    """(page_x_max, content_x_min) from the column header: the page column ends a
    little right of the header 'עמוד'; content is anything reaching well right of 'זמן'."""
    lines = group_lines(words)
    for ln in lines:
        txt = join(ln["words"])
        if "מוד" in txt and "זמן" in txt:
            amud = min((w for w in ln["words"] if "מוד" in w["t"]), key=lambda w: w["x0"])
            zman = next(w for w in ln["words"] if w["t"] == "זמן")
            return amud["x1"] + 22, zman["x1"] + 45
    raise ValueError("column header not found")


def is_year_heading(ws, page_x_max):
    """A centred year heading such as תרס״ז (often letter-spaced: ת ע ר ״ ג)."""
    t = "".join(w["t"] for w in ws)
    return (len(ws) <= 6 and 4 <= len(t) <= 6 and "״" in t and
            min(w["x0"] for w in ws) > page_x_max and
            not any(NUMERAL_RE.match(w["t"]) for w in ws))


def parse_page(words, page_x_max=None, content_x_min=None):
    """Return the page's items in order, each one of
    {'kind':'entry', 'num_raw', 'content_raw', 'said_raw', 'page_raw', 'y'}
      num_raw is '' when the OCR lost the row number (the row is recognised
      because the entry before it already has its page);
    {'kind':'heading', 'text'}   a year heading such as תרס״ז;
    {'kind':'trailer', 'text', 'page_raw'}   an unnumbered bracketed closing line.

    page_x_max: the leftmost word of a line, if it starts left of this, is the page.
    content_x_min: word clusters whose right edge is right of this are content;
    the rest (between page and content) is the occasion.
    """
    if page_x_max is None:
        page_x_max, content_x_min = column_edges(words)
    lines = group_lines(words)
    start = None
    for i, ln in enumerate(lines):
        txt = join(ln["words"])
        if "מוד" in txt and "זמן" in txt:
            start = i + 1
            break
    if start is None:
        raise ValueError("column header not found")
    items, cur = [], None
    for ln in lines[start:]:
        ws = ln["words"]
        if ln["h"] < 10.0:  # footnotes (8-9.5 pt type) end the table
            break
        if all(re.fullmatch(r"\d+", w["t"]) for w in ws):  # folio
            continue
        if is_year_heading(ws, page_x_max):
            items.append({"kind": "heading", "text": "".join(w["t"] for w in ws)})
            cur = None
            continue
        page = []
        if ws[-1]["x0"] < page_x_max:
            page = [ws[-1]]
            ws = ws[:-1]
        num = None
        if ws and NUMERAL_RE.match(ws[0]["t"]) and (len(ws) == 1 or ws[0]["x0"] - ws[1]["x1"] > 5):
            num = ws[0]
            ws = ws[1:]
        content, said = [], []
        for c in clusters(ws):
            (content if c[0]["x1"] > content_x_min else said).extend(c)
        if num is None and ("[" in join(content) or "]" in join(content)):
            items.append({"kind": "trailer", "text": join(content), "page_raw": join(page)})
            cur = None
            continue
        if num is not None or cur is None or (cur["page"] and content):
            cur = {"kind": "entry", "num_raw": num["t"] if num else "", "content": [], "said": [],
                   "page": [], "y": ln["y"]}
            items.append(cur)
        cur["content"] += content
        cur["said"] += said
        cur["page"] += page
    for it in items:
        if it["kind"] == "entry":
            it["content_raw"] = join(it.pop("content"))
            it["said_raw"] = join(it.pop("said"))
            it["page_raw"] = join(it.pop("page"))
    return items
