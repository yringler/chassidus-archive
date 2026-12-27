"""Cut the texts of Torah Or, Likkutei Torah and Derech Mitzvosecha into maamarim (../docs/follow-torah-or.md,
../docs/follow-likkutei-torah.md). No language model.

    python3 -I texts/scripts/fetch.py && python3 -I texts/scripts/build_maamarim.py

Run alone it leaves the places in data/follow_*/ behind. To take a new version of the text, run update.py.

The text comes from the npm package (package.py) and is not committed (owner, 2026-12-24): it goes to work/<book>.jsonl, which git
ignores. data/ gets where each maamar is (<book>-maamarim.jsonl) and where each page of the print begins (<book>-pages.jsonl).

The Rambam, Tehillim and Derech Chaim have their chapters in the package, and are only given our ids (<book>-chapters.jsonl).

Derech Mitzvosecha is already divided by mitzvah (`mitzvos`). The others have numbered chapters and no list of maamarim. chabad.org's contents (../../chabadorg/data/nodes) has the maamarim in
order, and its ids are those our own pieces are linked to (data/links/early.jsonl). `place` finds where in the text each entry
begins, in order, and says how good each match is.
"""
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import books          # noqa: E402
import package        # noqa: E402
import derech_chaim_parts            # noqa: E402
import derech_mitzvosecha_parts      # noqa: E402
import likkutei_torah_parts          # noqa: E402
import rambam_parts                  # noqa: E402
import tehillim_parts                # noqa: E402
import torah_or_parts                # noqa: E402

DATA = os.path.normpath(os.path.join(HERE, "..", "data"))
NODES = os.path.normpath(os.path.join(HERE, "..", "..", "chabadorg", "data", "nodes"))
PIECES = os.path.normpath(os.path.join(HERE, "..", "..", "chasidut", "data", "pieces"))
SURE = 0.75                            # an entry is `sure` when this much of its title is there, at the head of one of Sefaria's chapters
START = 0.75                           # what beginning a chapter of Sefaria's is worth beside the words
CUT = {"torah_or": ("torah-or", torah_or_parts), "likkutei_torah": ("likutei-torah", likkutei_torah_parts),
       "derech_mitzvosecha": ("derech-mitzvosecha", derech_mitzvosecha_parts), "rambam": ("rambam", rambam_parts), "tehillim": (None, tehillim_parts),
       "derech_chaim": ("derech-chaim", derech_chaim_parts)}          # book -> (its name in the package, its parts)
LEAST = 0.6                            # less than this: the entry has no place, unless
HEAD = 0.25                            # it is at the head of a chapter: then its place in the order speaks for it too
HEADING = 60                           # letters: a line shorter than this is a heading
FREE, PASSED = 4, 0.05                 # words of the text that may be passed over before each word of the title, and the cost of one


def bare(w):
    """A word's letters, without those that spelling adds at will; the end of an abbreviation marked with a final form counts as the letter."""
    return re.sub("[^א-ת]|[וי]", "", w).translate(str.maketrans("ךםןףץ", "כמנפצ"))


def opens(short, words):
    """How many of `words` the abbreviation `short` stands for ("עפ" -> "על פסוק": 2), or 0."""
    if not short:
        return 0
    for n in range(len(short), 0, -1):
        if words and words[0].startswith(short[:n]):
            if n == len(short):
                return 1
            rest = opens(short[n:], words[1:])
            if rest:
                return 1 + rest
    return 0


def close(a, b):
    """1 for the same word, 0.8 when one letter differs (the contents has misprints: "למסעיר" for "למסעיו"), else 0. Whole letters."""
    if a == b or bare(a) == bare(b) != "":
        return 1.0
    if min(len(a), len(b)) < 3 or abs(len(a) - len(b)) > 1:
        return 0.0
    i = next((i for i, (x, y) in enumerate(zip(a, b)) if x != y), min(len(a), len(b)))
    return 0.8 if a[i + 1:] == b[i + 1:] or a[i:] == b[i + 1:] or a[i + 1:] == b[i:] else 0.0


def opening(title, words):
    """The likeness of a title to a text that begins with `words`."""
    title = [w for w in title.split() if bare(w)]
    named = [w for w in title if bare(w) != "ג"]                # "גו'" in a title: words are left out here
    got = at = missed = 0
    reach = FREE
    for w in title:
        if bare(w) == "ג":
            reach, missed = 12, missed - 12
            continue
        best = (0.0, 0, 0)
        for skip in range(min(reach, max(0, len(words) - at - 1)) + 1):
            here = words[at + skip:]
            n = opens(bare(w), [bare(x) for x in here]) if re.search("[\"'״׳]", w) else 1
            like = close(re.sub("[^א-ת]", "", w), re.sub("[^א-ת]", "", here[0])) if here else 0.0
            like, n = (like, 1) if like or n < 2 else (1.0, n)
            if like - PASSED * skip > best[0]:
                best = (like - PASSED * skip, skip, n)
        if best[0]:
            got += best[0] + PASSED * best[1]
            missed += best[1]
            at += best[1] + best[2]
        reach = FREE
    return max(0.0, (got - PASSED * max(0, missed)) / len(named)) if named else 0.0


def likeness(title, text):
    """0 to 1: how many of the title's words the paragraph opens with, in order. A few words may be passed over at a small
    cost. A note in brackets at the head of either ("(שה\"ש ג)") may be read or left out, whichever is more alike."""
    def ways(s):
        return {s, re.sub(r"^\s*\([^)]*\)", "", s)} - {""}
    return min(1.0, max(opening(t, [w for w in x.split()[:40] if bare(w)]) for t in ways(title) for x in ways(text) if x.strip() and t.strip()))


def place(titles, starts):
    """The best place of each title, in order. `starts`: [(does a chapter of the source begin here, text)].
    -> [(index in starts, likeness) or None]"""
    n = len(starts)
    best = [[0.0] * (n + 1) for _ in range(len(titles) + 1)]
    how = [[None] * (n + 1) for _ in range(len(titles) + 1)]
    for i, title in enumerate(titles, 1):
        for j in range(1, n + 1):
            like = likeness(title, starts[j - 1][1])
            options = [(best[i][j - 1], "text"), (best[i - 1][j], "title")]
            if like >= (HEAD if starts[j - 1][0] else LEAST):
                options.append((best[i - 1][j - 1] + like + START * starts[j - 1][0], like))
            best[i][j], how[i][j] = max(options, key=lambda o: o[0])
    out, i, j = [None] * len(titles), len(titles), n
    while i and j:
        h = how[i][j]
        if h == "text":
            j -= 1
        elif h == "title":
            i -= 1
        else:
            out[i - 1] = (j - 1, h)
            i, j = i - 1, j - 1
    return out


def contents(aid):
    rows = [r for f in glob.glob(os.path.join(NODES, "*.jsonl")) for r in map(json.loads, open(f, encoding="utf-8")) if r["parent_aid"] == aid]
    return sorted(rows, key=lambda r: r["ord"])


def linked():
    """{id on chabad.org: [our ids]}"""
    links = {}
    with open(os.path.join(DATA, "links", "early.jsonl"), encoding="utf-8") as f:
        for r in map(json.loads, f):
            if r.get("chabadorg_aid"):
                links.setdefault(r["chabadorg_aid"], []).append(r["sid"])
    for path in sorted(glob.glob(os.path.join(PIECES, "*.jsonl"))):          # a piece only chasidut.net's classes have
        with open(path, encoding="utf-8") as f:
            for r in map(json.loads, f):
                if r["chabadorg_aid"]:
                    links.setdefault(r["chabadorg_aid"], []).append(r["sid"])
    return links


def parsha(work, parts, section, aid, lines):
    """`lines`: the part's lines in the package."""
    flat = [(x["chapter"], x["p"], x["text"], x["marks"], x["id"]) for x in lines]
    nodes = contents(aid) if aid else []          # without: each of Sefaria's chapters stands by itself
    first = {c: i for i, (c, *_) in reversed(list(enumerate(flat)))}
    starts = [(first[c] == i, text) for i, (c, _, text, *_) in enumerate(flat)]
    found = place([n["title_he"] for n in nodes], starts)
    for i, n in enumerate(nodes):
        if (section, n["ord"]) in parts.READ:
            line = parts.READ[section, n["ord"]]          # None: read, and it is not here
            at = next(k for k, x in enumerate(flat) if x[4] == line) if line else None
            found[i] = line and (at, likeness(n["title_he"], flat[at][2]))
    links = linked()
    taken = {x[0] for x in found if x}
    begins = {}          # where an entry was found -> where it begins: a heading of a few words over it is part of it
    for at in taken:
        begins[at] = at - 1 if at and not starts[at][0] and starts[at - 1][0] and len(starts[at - 1][1]) < HEADING and at - 1 not in taken else at
    other = [i for i, (head, _) in enumerate(starts) if head and i not in begins.values()]
    for i in other:
        print(f"{section}: Sefaria's chapter {flat[i][0]} begins no entry, and stands by itself: {starts[i][1][:60]}", file=sys.stderr)
    heads, rows, pages = [], [], []
    order = [(begins[x[0]], x[0], n["ord"], n["title_he"], n["aid"], x[1]) for n, x in zip(nodes, found) if x]
    order = sorted(order + [(i, i, f"c{flat[i][0]}", starts[i][1][:60].strip(), None, None) for i in other])
    for n in (n for n, x in zip(nodes, found) if not x):
        print(f"{section}: no place for {n['title_he']}", file=sys.stderr)
    for k, (at, opens_at, number, title, node, like) in enumerate(order):
        end = order[k + 1][0] if k + 1 < len(order) else len(flat)
        key = f"{section}/{number}"
        read = (section, number) in parts.READ
        sure = node is None or like >= SURE and (starts[at][0] or len(starts[at][1]) < HEADING)
        heads.append({"work": work, "section": key, "part_he": parts.name(section)[0], "part_en": parts.name(section)[1],
                      "title_he": title, "chabadorg_aid": node, "sids": sorted(links.get(node, [])),
                      "sefaria_from": f"{flat[at][0]}:{flat[at][1]}", "sefaria_to": f"{flat[end - 1][0]}:{flat[end - 1][1]}", "paras": end - at,
                      "chars": sum(len(x[2]) for x in flat[at:end]), "opens": flat[opens_at][2][:60], "likeness": like if like is None else round(like, 2),
                      "method": "sefaria_chapter" if node is None else "read" if read else "toc_order+opening_words", "conf": "sure" if sure else "likely"})
        for p, (_, _, text, marks, line) in enumerate(flat[at:end], 1):
            rows.append({"work": work, "section": key, "p": p, "id": line, "text": text})
            pages += [{"section": key, "p": p, "at": a, "page": page} for a, page in marks]
    return heads, rows, pages


def mitzvos(work, parts, title, lines):
    """Derech Mitzvosecha: a section is one of the package's parts, or a chapter of it. `title`: {reference: its name in Hebrew}.
    chabad.org has the same names, and cuts some in two ("(חלק א)", "סעיף א"): the first has the page we link to."""
    links, pages_of = linked(), {}
    for n in contents(parts.BOOK):
        name = re.sub(r"^הקדמה: | \(חלק .\)$|: סעיף .*$", "", n["title_he"]).replace("חלול השם", "חילול השם")
        pages_of.setdefault(name, []).append(n["aid"])
    of = {v: k for k, v in parts.PIECES.items()}
    heads, rows, pages = [], [], []
    for section, ref in parts.PARTS.items():
        cut = section in parts.CHAPTERS
        for c in dict.fromkeys(x["chapter"] for x in lines[ref]) if cut else [None]:
            mine = [x for x in lines[ref] if c in (None, x["chapter"])]
            key = f"{section}/{c}" if cut else section
            aids = pages_of.get(title[ref], [])
            page_of = aids[c if c > 1 else 0] if cut and len(aids) > 1 else aids[0] if aids else None          # האמנת אלקות: a preface and 12 sections
            name = mine[0]["text"].strip()[:60] if section in parts.TITLED else title[ref] + (f" פרק {gematria(c)}" if cut else "")
            heads.append({"work": work, "section": key, "part_he": parts.name(section)[0], "part_en": parts.name(section)[1],
                          "title_he": name, "chabadorg_aid": page_of,
                          "sids": sorted({s for a in aids for s in links.get(a, [])} | ({of[key]} if key in of else set())),
                          "sefaria_from": f"{mine[0]['chapter']}:{mine[0]['p']}", "sefaria_to": f"{mine[-1]['chapter']}:{mine[-1]['p']}", "paras": len(mine),
                          "chars": sum(len(x["text"]) for x in mine), "opens": mine[0]["text"][:60], "likeness": None,
                          "method": "sefaria_chapter" if cut else "sefaria_part", "conf": "sure"})
            for p, x in enumerate(mine, 1):
                rows.append({"work": work, "section": key, "p": p, "id": x["id"], "text": x["text"]})
                pages += [{"section": key, "p": p, "at": a, "page": page} for a, page in x["marks"]]
    for name in sorted(pages_of.keys() - set(title.values())):
        print(f"{work}: Sefaria has no part for {name}", file=sys.stderr)
    return heads, rows, pages


def rambam(work, parts, title, editions, lines):
    """The Rambam: each of its chapters is a section, by its number, and so is each text of the introduction, however Sefaria cuts it.
    A row has the edition when it is not the book's own."""
    heads, rows = [], []
    for part, ref in parts.PARTS.items():
        whole = part.startswith("hakdamah/")
        own = title[ref].removeprefix("משנה תורה, ")
        by = {}
        for x in lines[ref]:
            by.setdefault(None if whole else x["chapter"], []).append(x)
        for c, mine in by.items():
            key = part if whole else f"{part}/{c}"
            sid = parts.SIDS[part] if whole else f"{parts.SIDS[part]}:{c}"
            e = editions[ref]
            heads.append({"work": work, "section": key, "part_he": parts.name(part)[0], "part_en": parts.name(part)[1],
                          "title_he": own if whole else f"{own} פרק {gematria(c)}", "sids": [] if key in parts.NO_SID else [sid], "paras": len(mine),
                          **({} if e is package.TORAT_EMET else {"edition": e})})
            rows += [{"work": work, "section": key, "p": p, "id": x["id"], "text": x["text"]} for p, x in enumerate(mine, 1)]
    return heads, rows, []


def tehillim(work, parts, verses, rashi):
    """Tehillim: a section is a chapter, and its lines are the verses, each with Rashi's comments after it. `verses` in a chapter's row
    are the lines that are verses, in order; the lines up to the next are the comments (`by` in the text)."""
    of = {}
    for x in rashi:
        of.setdefault((x["chapter"], x["verse"]), []).append(x)
    by = {}
    for v in verses:
        by.setdefault(v["chapter"], []).append(v)
    assert not of.keys() - {(v["chapter"], v["verse"]) for v in verses}, "comments on verses that are not there"
    heads, rows = [], []
    for n, mine in by.items():
        assert [v["verse"] for v in mine] == list(range(1, len(mine) + 1)), n
        group = parts.book_of(n)
        key, at, p = f"{group}/{n}", [], 0
        for v in mine:
            at.append(p + 1)
            for x in (v, *of.get((n, v["verse"]), ())):
                p += 1
                rows.append({"work": work, "section": key, "p": p, "id": x["id"], "text": parts.plain(x["text"]) if x is v else x["text"],
                             "verse": v["verse"], **({} if x is v else {"by": "rashi"})})
        _, he, en = parts.BOOKS[group]
        heads.append({"work": work, "section": key, "part_he": he, "part_en": en, "title_he": f"תהילים פרק {gematria(n)}",
                      "sids": [f"sec:tehillim:{n}"], "paras": p, "verses": at})
    return heads, rows, []


def derech_chaim(work, parts, lines):
    """Derech Chaim: the introduction, and each chapter by its number. A line is a sentence of the print."""
    heads, rows, pages = [], [], []
    for part, ref in parts.PARTS.items():
        by = {}
        for x in lines[ref]:
            by.setdefault(part or str(x["chapter"]), []).append(x)
        for key, mine in by.items():
            he, en = parts.name(key)
            heads.append({"work": work, "section": key, "part_he": he, "part_en": en, "title_he": he if part else f"פרק {gematria(int(key))}",
                          "sids": [parts.SIDS.get(key, f"sec:{work}:{key}")], "paras": len(mine)})
            for p, x in enumerate(mine, 1):
                rows.append({"work": work, "section": key, "p": p, "id": x["id"], "text": x["text"]})
                pages += [{"section": key, "p": p, "at": a, "page": page} for a, page in x["marks"]]
    return heads, rows, pages


def gematria(n):
    """12 -> יב. Up to 199."""
    if n > 99:
        return "ק" + (gematria(n - 100) if n > 100 else "")
    return {15: "טו", 16: "טז"}.get(n) or " יכלמנסעפצ"[n // 10].strip() + " אבגדהוזחט"[n % 10].strip()


def save(path, man):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(man, f, ensure_ascii=False, indent=1)
        f.write("\n")


def dump(folder, name, rows):
    with open(os.path.join(folder, name), "w", encoding="utf-8", newline="\n") as f:
        f.write("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows))


def sharded(folder, name, rows, size=200_000):
    """Write `rows` to <name>-01.jsonl and on, none much over `size` bytes. -> the files"""
    files, part, at = [], [], 0
    for i, r in enumerate(rows):
        part.append(r)
        at += len(json.dumps(r, ensure_ascii=False).encode()) + 1
        if at > size or i == len(rows) - 1:
            files.append(f"{name}-{len(files) + 1:02d}.jsonl")
            dump(folder, files[-1], part)
            part, at = [], 0
    return files


def cut(name):
    """Cut one book, and write its text to work/ and the rest to data/."""
    folder, parts = CUT[name]
    heads, every, pages, lines = [], [], [], package.book(folder) if folder else {}
    used = [r for x in (parts.PARTS.values() if folder else ()) for refs in [x if isinstance(x, str) else x[0]] for r in ((refs,) if isinstance(refs, str) else refs)]
    assert sorted(used) == sorted(lines), f"{name}: parts of the package that are not used, or not there: {set(used) ^ set(lines)}"
    if parts is derech_mitzvosecha_parts:
        heads, every, pages = mitzvos(name, parts, package.titles(folder), lines)
    elif parts is rambam_parts:
        heads, every, pages = rambam(name, parts, package.titles(folder), package.editions(folder), lines)
    elif parts is derech_chaim_parts:
        heads, every, pages = derech_chaim(name, parts, lines)
    elif parts is tehillim_parts:
        (of_verses, verses), (of_rashi, rashi) = package.part(*parts.VERSES), package.part(*parts.RASHI)
        heads, every, pages = tehillim(name, parts, verses, rashi)
    for section, (refs, aid) in parts.PARTS.items() if parts not in (derech_chaim_parts, derech_mitzvosecha_parts, rambam_parts, tehillim_parts) else ():
        mine, last = [], 0
        for ref in (refs,) if isinstance(refs, str) else refs:          # a second reference goes on numbering the chapters
            mine += [{**x, "chapter": x["chapter"] + last} for x in lines[ref]]
            last = mine[-1]["chapter"]
        for out, new in zip((heads, every, pages), parsha(name, parts, section, aid, mine)):
            out += new
    os.makedirs(books.WORK, exist_ok=True)
    dump(books.WORK, f"{name}.jsonl", every)
    if parts is tehillim_parts:          # no page marks
        files = {"maamarim": f"{name}-chapters.jsonl"}
        dump(DATA, files["maamarim"], heads)
    elif parts is rambam_parts:          # 1,009 rows, too many for one file, and no page marks
        files = {"maamarim": sharded(DATA, f"{name}-chapters", heads)}
    else:
        files = {"maamarim": f"{name}-{'chapters' if parts is derech_chaim_parts else 'maamarim'}.jsonl", "pages": f"{name}-pages.jsonl"}
        dump(DATA, files["maamarim"], heads)
        dump(DATA, files["pages"], pages)
    e = {rambam_parts: package.TORAT_EMET, derech_chaim_parts: package.KEHOT_2012}.get(parts, package.KEHOT)
    if parts is tehillim_parts:
        e = {"title": f"{of_verses['title']}; Rashi: {of_rashi['title']}", "he": f"{of_verses['he']}; רש״י: {of_rashi['he']}",
             "license": f"{of_verses['license']}; {of_rashi['license']}", "copyright": f"{of_verses['copyright']}; {of_rashi['copyright']}"}
    path = os.path.join(DATA, "manifest.json")
    with open(path, encoding="utf-8") as f:
        man = json.load(f)
    man["texts"][name] = {"committed": False, "rows": len(every), "text_id": None, **files, "source": getattr(parts, "SOURCE", "Sefaria"), "version": e["title"], "version_he": e["he"],
                          "license": getattr(parts, "LICENSE", e["license"]), "copyright": e["copyright"], "package": package.name()}
    save(path, man)          # first without the hash: a book reads this file to find its own
    man["texts"][name]["text_id"] = books.BOOKS[name]().text_id
    save(path, man)
    print(f"{name}: {len(every)} paragraphs, {len(heads)} maamarim, {len(pages)} pages")


def main():
    for name in CUT:
        cut(name)


if __name__ == "__main__":
    main()
