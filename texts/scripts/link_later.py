"""Build data/links/later.jsonl: where the works of the Rebbe Maharash, the Rebbe Rashab and the Rebbe Rayatz are on
chabad.org and chabadlibrary.org. Ids, headings and links, no text.

    python3 -I texts/scripts/link_later.py

Pieces that unified/data/pieces already links (`ext_refs`) are left to link_pieces.py; here they only give their sections a
link. The rules (`method`), each taken only when one entry fits:

toc_number          a numbered section (a chapter of Kuntres Heichaltzu, a maamar of Kuntres uMaayan) and the entry whose
                    heading names the same number. The numbers must run 1..n on the site with none doubled.
opening_year        a maamar of the Rebbe Maharash and the entry of Toras Shmuel, in the volumes of the piece's year, whose
                    heading opens with the piece's words (a lead-in word such as "in the Zohar" is allowed before them). A
                    summary, a gloss and another listener's transcript never count. The maamarim part of a volume comes before
                    its appendices: when an appendix has the same opening too, the row is `likely`.
hemshech_number     an Ayin-Beis maamar whose row in Kehot's own index is known (`ext_refs`, hebrewbooks) but whose opening did
                    not join it to chabadlibrary: the entry with the same number in part one and the same year, if the nearest
                    index rows on each side are joined, by their openings, to entries with their own numbers.
title_year_opening  an Ayin-Beis maamar with no link whose recordings, wherever a title adds a year to the opening, all say
                    5675: the one entry of 5675 that opens with its words. It goes by the titles because the year in our data
                    (5673) is a guess from the parsha.
occasion_year       a maamar of 5692 by the Rebbe Rayatz. chabadlibrary's headings there are dates only, so the one entry said
                    on the day the recordings give, that year. Always `likely`: the opening could not be compared.
kuntres_title       the maamar Heichaltzu of 5659, which is Kuntres Heichaltzu: the whole book.
section_of_piece    a section that is one maamar (Ayin-Beis): the link of that maamar, with its `conf`.
volume              a year, or a Rebbe's whole Sefer HaMaamarim: the volume or book with that name. A year in two volumes gets
                    the first, and the second is in `note`; so is what the book lacks.

Nothing is linked for Hemshech Samach-Vav, the Rebbe Rashab's Sefer HaMaamarim and his kuntresim HaAvodah, HaTefillah and
Etz HaChaim: neither site's list of books has them (chabad.org's 66 books in chabadorg/data/books.csv; chabadlibrary's shelves
800000000, 900000000 and 1000000000, asked again on 2026-12-22).
"""
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import toc    # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(ROOT, "texts", "data", "links", "later.jsonl")
HEICHALTZU = 83594                              # chabad.org: Lessons in Heichaltzu
UMAAYAN, TORAS_SHMUEL, SHM_RAYATZ = 4400000000, 2000000000, 2700000000          # chabadlibrary
AB_PART_ONE = "חלק ראשון"
AB_YEAR, AB_TITLE = 5675, 'העת"ר'
YEARS = {"maharash:5627": 'תרכ"ז', "maharash:5631": 'תרל"א', "maharash:5633": 'תרל"ג', "rayatz:5692": 'תרצ"ב'}
MAIN = "מאמרים"
NOT_THE_MAAMAR = re.compile(r"^(?:קיצור|ביאור|פתח דבר)|\[?הנחה\]?$")
VALUE = {c: v for v, cs in ((1, "אבגדהוזחט"), (10, "יכלמנסעפצ")) for v, c in zip(range(v, v * 10, v), cs)}
FINAL = str.maketrans("ךםןףץ", "כמנפצ")


def read(*path):
    rows = []
    for p in sorted(glob.glob(os.path.join(ROOT, *path, "*.jsonl"))):
        with open(p, encoding="utf-8") as f:
            rows += map(json.loads, f)
    return rows


def clean(heading):
    return " ".join(re.sub(r"<[^>]+>|\[/?cup\]|[\u0591-\u05c7]", "", heading.replace("&nbsp;", " ")).split())


def words(s):
    """The words of an opening by their consonants: no quotes, brackets or "etc.", no vav or yud after the first letter."""
    s = re.sub(r"[\"'׳״’()\[\].,…–-]", "", re.sub(r"(?<!\S)(?:כו|גו|וגו|וכו)['׳](?!\S)", " ", s))
    return [w[0] + re.sub("[וי]", "", w[1:]) for w in s.translate(FINAL).split()]


def opens(heading, label, lead=0):
    """Does the heading open with the label's words (at most three), after at most `lead` other words?"""
    h, w = words(clean(heading)), words(label)[:3]
    return any(h[i:i + len(w)] == w for i in range(lead + 1))


def number(heading):
    """The number a heading names: 'פרק לו', 'מאמר יד. פרק א' -> 36, 14. None when it names none."""
    m = re.match(r"(?:פרק|מאמר)\s+([א-צ]{1,2})(?=\.|$)", clean(heading))
    return sum(VALUE[c] for c in m.group(1)) if m else None


def numbered(rows):
    out = {}
    for i, h in rows:
        n = number(h)
        if n:
            assert n not in out, (n, h)
            out[n] = i
    assert sorted(out) == list(range(1, len(out) + 1)), sorted(out)
    return out


def one(found, what):
    assert len(found) == 1, (what, found)
    return found[0]


def link(sid, method, conf="sure", aid=None, cl=None, note=None):
    lib = f"https://chabadlibrary.org/books/{cl}" if cl else None
    return {"sid": sid, "text_url": f"https://www.chabad.org/{aid}" if aid else lib,
            "text_src": "chabadorg" if aid else "chabadlibrary", "chabadorg_aid": aid,
            "chabadorg_book": HEICHALTZU if aid else None, "chabadlibrary_id": cl, "chabadlibrary_url": lib,
            "method": method, "conf": conf, "note": note}


def ref(piece, src):
    return next((x["ext_id"] for x in piece["ext_refs"] or () if x["src"] == src), None)


def children(node):
    return [(d["id"], clean(d["heading"])) for d in toc.library(node)["data"]]


def kuntresim(sids):
    book = toc.chabadorg(HEICHALTZU)
    book = book[0] if isinstance(book, list) else book
    top = next(v for v in book.values() if isinstance(v, list) and v and isinstance(v[0], dict))
    chapters = numbered((k["article-id"], k["hebrew-title"]) for k in top)
    nodes = [n for n in read("chabadlibrary", "data", "nodes") if n["parent_id"] == UMAAYAN]
    maamarim = numbered((n["cl_id"], n["heading"]) for n in nodes)
    for sid in sids:
        m = re.fullmatch(r"sec:kuntres_(heichaltzu|umaayan):(\d+)", sid)
        if m and m.group(1) == "heichaltzu":
            yield link(sid, "toc_number", aid=chapters[int(m.group(2))])
        elif m:
            yield link(sid, "toc_number", cl=maamarim[int(m.group(2))])


def toras_shmuel(pieces, volumes):
    for p in pieces:
        if p["rebbe"] != "maharash" or p["year"] not in volumes:
            continue
        main, extra = [], []
        for v in volumes[p["year"]]:
            for part, name in children(v):
                got = [i for i, h in children(part) if opens(h, p["label_he"], 1) and not NOT_THE_MAAMAR.search(h)]
                (main if name == MAIN else extra).extend(got)
        if len(main) == 1:
            yield link(p["sid"], "opening_year", "likely" if extra else "sure", cl=main[0],
                       note=f"an appendix has a maamar with this opening too: {extra[0]}" if extra else None)


def ayin_beis(pieces, recordings):
    entries = [e for e in read("unified", "data", "ext_maamarim") if e["list"] == "ayin_beis"]
    lib = {e["ext_id"]: e for e in entries if e["src"] == "chabadlibrary"}
    part_one = {e["ord"]: e for e in lib.values() if e["section_he"] == AB_PART_ONE}
    index = {e["ord"]: e for e in entries if e["src"] == "hebrewbooks"}
    joined = {n: lib[x.split(":")[1]]["ord"] for n, e in index.items() for x in e["same_as"] if x.startswith("chabadlibrary:")}
    titles = {}
    for r in recordings:
        titles.setdefault(r["piece_sid"], []).append(r["title"])
    for p in pieces:
        if p["work"] != "hemshech_ayin_beis" or ref(p, "chabadlibrary"):
            continue
        hb = ref(p, "hebrewbooks")
        if hb:
            n = int(hb.split(":")[1])
            near = [max((i for i in joined if i < n), default=None), min((i for i in joined if i > n), default=None)]
            if index[n]["year"] == part_one[n]["year"] and all(joined[i] == i for i in near if i):
                yield link(p["sid"], "hemshech_number", cl=int(part_one[n]["ext_id"]))
            continue
        said = [t.replace('המשך תער"ב', "") for t in titles.get(p["sid"], ())]
        years = {y for t in said for y in re.findall(r'(?<!\S)(?:העת"ר|תער"[א-ת]|תרד"ע|עתר"ו)(?!\S)', t)}
        if years != {AB_TITLE}:
            continue
        label, *more = p["label_he"].split(" – ")
        year = [e for e in lib.values() if e["year"] == AB_YEAR and e["opening_he"]]
        found = [e for e in year if opens(e["opening_he"], label)]
        if len(found) == 1:
            also = [e for e in year if more and opens(e["opening_he"], more[0]) and e["ord"] == found[0]["ord"] + 1]
            yield link(p["sid"], "title_year_opening", cl=int(found[0]["ext_id"]),
                       note=f"two maamarim: the second is {also[0]['ext_id']}" if also else None)


def by_occasion(pieces, recordings):
    entries = [e for e in read("unified", "data", "ext_maamarim") if e["list"] == "sefer_hamaamarim_rayatz"]
    days = {}
    for r in recordings:
        days.setdefault(r["piece_sid"], []).append({c for c in r["cal"] if re.fullmatch(r"cal:\d\d-\d\d", c)})
    for p in pieces:
        if p["rebbe"] != "rayatz" or p["sid"] not in days:
            continue
        day = set.intersection(*days[p["sid"]])
        found = [e for e in entries if e["year"] == p["year"] and day & set(e["occasion_cal"])]
        if len(found) == 1:
            yield link(p["sid"], "occasion_year", "likely", cl=int(found[0]["ext_id"]),
                       note="joined by the year and the day only; the heading has no opening words")


def main():
    pieces = [p for p in read("unified", "data", "pieces") if p["rebbe"] in ("maharash", "rashab", "rayatz")]
    recordings = [r for r in read("unified", "data", "recordings") if r["piece_sid"]]
    sids = [s["sid"] for s in read("unified", "data", "subjects") if s["sid"].startswith("sec:")]
    volumes = {}                                # '5633' -> its volumes, in order
    for rebbe, book in (("maharash", TORAS_SHMUEL), ("rayatz", SHM_RAYATZ)):
        nodes = children(book)
        if rebbe == "rayatz":                   # its two years are bound in one volume, one level down
            nodes = [c for i, h in nodes if "-" in h for c in children(i)] + nodes
        for key, name in YEARS.items():
            if key.startswith(rebbe):
                volumes[key] = [(i, h) for i, h in nodes if re.fullmatch(re.escape(name) + "(?: ח\"[אב])?", h)]
                assert volumes[key], key

    rows = list(kuntresim(sids))
    rows += toras_shmuel(pieces, {int(k[-4:]): [i for i, _ in v] for k, v in volumes.items() if k.startswith("maharash")})
    rows += ayin_beis(pieces, recordings)
    rows += by_occasion(pieces, recordings)
    rows.append(link(one([p["sid"] for p in pieces if p["year"] == 5659 and p["label_he"] == "החלצו"], "Heichaltzu"),
                     "kuntres_title", aid=HEICHALTZU, note="the whole kuntres, in 32 chapters"))

    known = {r["sid"]: r for r in rows}
    of = {}
    for p in pieces:
        if p["work"] == "hemshech_ayin_beis" and p["section"]:
            of.setdefault(p["section"], []).append(p)
    for sid, ps in of.items():
        got = known.get(ps[0]["sid"])
        cl = got["chabadlibrary_id"] if got else ref(ps[0], "chabadlibrary")
        if len(ps) == 1 and cl:
            rows.append(link(sid, "section_of_piece", got["conf"] if got else "sure", cl=int(cl), note=got and got["note"]))

    for key, vs in volumes.items():
        note = f"in two volumes: the second is {vs[1][0]}" if len(vs) > 1 else \
            "part one only" if vs[0][1].endswith('ח"א') else None
        rows.append(link(f"sec:sefer_hamaamarim_{key}", "volume", cl=vs[0][0], note=note))
    rows.append(link("work:sefer_hamaamarim_maharash", "volume", cl=TORAS_SHMUEL,
                     note="Toras Shmuel; the site has only some of the years"))
    rows.append(link("work:sefer_hamaamarim_rayatz", "volume", cl=SHM_RAYATZ, note="the site has only 5689, 5692 and 5693"))

    rows.sort(key=lambda r: r["sid"])
    assert len({r["sid"] for r in rows}) == len(rows)
    assert {r["sid"] for r in rows} <= {p["sid"] for p in pieces if not ref(p, "chabadlibrary")} | set(sids) | \
        {f"work:sefer_hamaamarim_{r}" for r in ("maharash", "rayatz")}
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows))
    methods = [r["method"] for r in rows]
    print(len(rows), "rows:", ", ".join(f"{m} {methods.count(m)}" for m in sorted(set(methods))))


if __name__ == "__main__":
    main()
