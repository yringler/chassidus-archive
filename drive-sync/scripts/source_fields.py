"""<project>/data/audio/files + data/youtube/ + fields_map.json -> <project>/data/archive_ids/, series/, pieces/, r2/, archive_ids.json:
the archive's fields for every recording copied from a teacher's Drive or channel (sync.json `audio_mode` copy), so the sites read
fields and never a path. A video counts as a file: its smallest playlist is its folder, its title its file name (the methods say
`playlist_*` and `video_title`). r2/: where each recording's audio is now (key, kind drive|youtube, id, r2_key, public_url,
bytes, mime), from data/audio/files/ and data/youtube/r2/; archive_ids/ has no address, so a move in R2 changes only r2/.

    python3 -I drive-sync/scripts/source_fields.py mayonei [klyne ...]     (no name: every copied Drive with a map)

A Drive says what a file is in its folders and file name only, so every subject here is derived from text (AGENTS.md "Data
first"), but for the chapters read from transcripts. Three ways, each recorded beside the value:
  folder_map        a hand-made rule of <project>/data/fields_map.json, written after reading the folder
  transcript_read, hand_group   <project>/data/by_hand.json, by video id: the chapter a transcript says the class learns, and the
                    recordings of one subject put into one series
  a parser          unified's title rules, dates, hemshech and maamar placing, by way of chasidut's archive_rules.py and
                    archive_place.py: the same rules every other source goes through
The columns, methods and counts: ../docs/source-fields.md. Tests: test_source_fields.py.

fields_map.json `series_retired`: a series that was joined into another, so its old address can follow (-> series_retired.json).

fields_map.json rule keys (`re` searches the path, with its quote marks unified):
  speaker (unified id) | sids, drop (the title rules do not add a dropped sid back) | lang (he, yi, en) | place, place_he, place_method
  maamar     the maamar's opening words, placed on unified's pieces by the row's work, or its Rebbe and year
  piece_year the maamar's year, where the archive's subjects have no such year yet
  hemshech   the opening words of the hemshech maamar
  perek      a work whose chapter the name gives ('פרק ל"ט'); perek_first: the name itself is the chapter ('יז 2');
             perek_re: the chapter is this pattern's group 1 ('Igeres HaKodesh 26c')
  course     the name of the series the file belongs to, whatever its folder (a class whose name states its place in a run)
  folder     the folder (playlist) whose series the file belongs to, when it lies in another one or in none
  short_ok   short by nature (a nigun is whole in a minute and a half): under two minutes is no stub
  uploaded   the rule holds only for videos whose upload date starts with this pattern (one maamar taught in two years)
"""
from __future__ import annotations

import collections
import datetime
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
MONO = HERE.parent.parent
sys.path.insert(0, str(HERE))
sys.path.insert(1, str(MONO / "chasidut" / "scripts"))
import shards  # noqa: E402
import archive_rules as CR  # noqa: E402
import archive_ids as CA  # noqa: E402
import project as PROJ  # noqa: E402
import archive_place as AP  # noqa: E402
import unified_link as UL  # noqa: E402
import english_days as ED  # noqa: E402

BY = "drive-sync/scripts/source_fields.py"
UDATA = MONO / "unified" / "data"
FACET = CA.PREFIX_FACET
FACETS = CA.FACETS
STUB_S = CR.STUB_SECONDS
MEDIA = re.compile(r"\.(mp3|wav|wma|m4a|mp4|aac|amr|mpeg|3gpp?|ogg|mov|avi|flac)$", re.I)
SRC_OF = {"hm": "hm", "otzer": "otzer", "chasidut": "chasidut", "ytchassidus": "yt", "gurari": "gurari",
          "zichronos": "zichronos", "baras": "baras", "yoelchazara": "yoelchazara"}
LANG_WORD = [("yi", re.compile(r"(?<![א-ת])ב?(אידיש|יידיש)(?![א-ת])")), ("he", re.compile(r'(?<![א-ת])ב?(עברית|לה"ק|לה_ק)(?![א-ת])'))]
EN_MONTHS = {"tishrei": "תשרי", "cheshvan": "חשון", "kislev": "כסלו", "teves": "טבת", "shevat": "שבט", "shvat": "שבט", "adar i": "אדר א",
             "adar ii": "אדר ב", "adar": "אדר", "nissan": "ניסן", "nisan": "ניסן", "iyar": "אייר", "sivan": "סיון", "tammuz": "תמוז",
             "tamuz": "תמוז", "av": "אב", "menachem-av": "אב", "elul": "אלול"}
EN_DATE = re.compile(r"(?<!\d)(\d{1,2}) (" + "|".join(sorted(EN_MONTHS, key=len, reverse=True)) + r"),? (57\d\d)(?!\d)", re.I)
LATIN_YEAR = re.compile(r"(?<!\d)(57[5-9]\d)(?!\d)")
SHORT_YEAR = re.compile(r"(?<![א-ת])(?:פ\"?[א-ח]|ע\"[א-ט]|ס\"[א-ט])(?![א-ת\"])")
# a file name that says nothing without its folder: a number, 'שיעור מס' 12', 'חלק ג'', 'Shiur 3 (160-1)', a recorder's name
LATIN_MAAMAR_YEAR = re.compile(r"(56[67]\d)")
MULTI_DAY = {"cal:01-01", "cal:01-10", "cal:01-15", "cal:01-22", "cal:01-23", "cal:03-25", "cal:07-15", "cal:09-06"}     # a festival: more than a day, or not a day of recording
PREP = re.compile(r"הכנה|לכבוד|לקראת|(?i:hachana|preparation)")
BARE = re.compile(r"^[\s\d().,_\-–]*(?:(?:שיעור|שיוער|מס'|חלק|פרק|עמוד|מאמר|אות|התוועדות|שמע|shiur|part|perek|page|tanya|audio|vorc|vn|zusha?e?|os|cont|end|"
                  r"intro|middle|in sefer|m|b|nissan|nisan|of|test review|al ken r|d m|a|c)|(?:[א-ת]{1,3}|[א-ת]{1,3}['\"][א-ת])'?(?![א-ת])|[\s\d().,'\"~_\-–&/])*$", re.I)


def tidy(path):
    """The path with one kind of quote marks: '' and the typographic ones as \", directional marks dropped."""
    s = re.sub("[\u200e\u200f\u202a-\u202e]", "", path)
    s = re.sub("[\u201c\u201d\u201f\u05f4\u2033]", '"', s)
    s = re.sub("[\u2018\u2019\u05f3\u00b4`]", "'", s)
    return re.sub(r"(?<=[א-ת])''(?=[א-ת])", '"', s).replace("''", '"')


def name_key(s):
    return re.sub(r"\s+", " ", re.sub("['\"]", "", tidy(s)))


class Teachers:
    """drive-sync/data/teachers.json: which of its names a text holds, longest match first; a match inside another is not a second."""

    def __init__(self, table):
        self.rx = [(re.compile(n["re"]), n) for n in table["names"]]

    def find(self, text, project=""):
        """The names in a text. `(לפני נאום הרב X)`, what came before another man's speech, names no teacher of this one."""
        t, got = name_key(re.sub(r"\(לפני [^)]*\)", " ", text)), []
        for rx, n in self.rx:
            if n.get("projects") and project not in n["projects"]:
                continue
            got += [(m.start(), m.end(), n) for m in rx.finditer(t)]
        got.sort(key=lambda g: (g[0], -(g[1] - g[0])))
        out, end = [], -1
        for a, b, n in got:
            if a >= end:
                end = b
                if n not in out:
                    out.append(n)
        return out


def cal_text_sids(t):
    """The title rules on a Drive name: without the number a folder starts with ('02 ג' תמוז' is not 2 Tammuz), and with
    שמחת בית השואבה as Sukkos (the rules read שמחת as Simchas Torah)."""
    return CR.title_sids(re.sub(r"^\d+[\s.\-]+(?=\D)", "", t).replace("שמחת בית השואבה", "סוכות"))


def class_date(texts, loose=True):
    """(year, month, day, where) a class was given: the first text (file name first, then folders from the inside) that states a day
    with a year after 5752, else the first with such a year; a day with no year takes the year of an outer folder.
    loose=False (a class on a text): only a whole date or a full year counts. ס"ו on such a folder is the maamar's year, and י"ט כסלו
    may be its subject. A day is taken without a date beside it only for a farbrengen, and never from a festival's name.
    `where`: 'file' or 'folder'. Months are unified dates.py's."""
    D = CR.unified().D
    day = year = None
    for i, t in enumerate(texts):
        where = "file" if i == 0 else "folder"
        t = EN_DATE.sub(lambda m: f'{D_heb(int(m[1]))} {EN_MONTHS[m[2].lower()]} {year_he(int(m[3]))}', t)
        t = re.sub(r"(?<=[a-zA-Z])(?=[א-ת])", " ", t).replace('אד"ש', "אדר ב").replace('אד"ר ', "אדר א ")
        bare = t if loose else " ".join(re.findall(r"\([^)]*\)", t)) or (t if not PREP.search(t) else "")
        full = next(((y, m, d) for y, m, d in D.late_dates(bare) if m and d), None)
        if full:
            return (*full, where)
        late = D.late_dates(t)
        if year is None:
            y = late[0][0] if late else None
            m = LATIN_YEAR.search(t)
            y = y or (int(m[1]) if m else None)
            if y is None and loose:
                s = SHORT_YEAR.search(t)
                y = CR.bare_year(("תש" if not s[0].startswith("ש") else "ת") + s[0].replace('"', "")) if s else None
            if y is None:                  # תשפו with no quote mark: on a text, only inside brackets
                b = t if loose else " ".join(re.findall(r"\([^)]*\)", t))
                b = [v for _k, v in CR.bare_years(re.sub(r"[()\[\],\-_|.]", " ", b)) if v > CR.LATE_YEAR]
                y = b[-1] if b else None
            if y:
                year = (y, where)
        if day is None and loose and not PREP.search(t):
            days = [s for s in cal_text_sids(t) if re.fullmatch(r"cal:\d\d-\d\d", s)]
            if len(days) == 1 and days[0] not in MULTI_DAY:
                day = days[0]
    if not year:
        return None, None, None, None
    if day:     # a day in the file name, its year on the folder: the same as if one text said both
        name = {**{v: k for k, v in EN_ORDER.items()}, "13": "אדר ב"}     # cal:13-xx is Adar II
        d = D.late_dates(f'{D_heb(int(day[7:9]))} {name[day[4:6]]} {year_he(year[0])}')
        if d and d[0][1] and d[0][2]:
            return (*d[0], year[1])
    return year[0], None, None, year[1]


EN_ORDER = {"תשרי": "01", "חשון": "02", "כסלו": "03", "טבת": "04", "שבט": "05", "אדר": "06", "ניסן": "07", "אייר": "08",
            "סיון": "09", "תמוז": "10", "אב": "11", "אלול": "12"}


def D_heb(n):
    s = CR.unified().S.heb_num(n)
    return s[:-1] + '"' + s[-1] if len(s) > 1 else s + "'"


def year_he(y):
    s = CR.unified().S.heb_num(y % 1000)
    return s[:-1] + '"' + s[-1]


def parts_of(stem):
    """(part, method) of the class in its file name: 'חלק ד'' (title_chelek), 'שיעור 5', 'Shiur 12', '[Part 2]' (title_part_word),
    a number at the end or the start (title_number)."""
    t = tidy(stem)
    p = CR.chelek_part(re.sub(r"\[[^\]]*חלק[^\]]*\]", " ", t))
    if p:
        return p, "title_chelek"
    whole, t = t, re.sub(r"\[[^\]]*\]|\{[^}]*\}", " ", t)
    m = re.search(r"(\d{1,2})\s?of\s?\d", t) or re.search(r"#0*(\d{1,3})", t)
    if m:
        return int(m[1]), "title_part_word"
    m = re.search(r"(?:שיעור|שיוער|ש'עור)\s*(?:מס'\s*)?(\d{1,3}|[א-ת]{1,2}(?:\"[א-ת])?)'?(?![א-ת\d])|(?:shiur|part)\s*#?(\d{1,3})(?!\d)", t, re.I)
    if m:
        n = UL.heb_or_int(m[1] or m[2])
        if n and n < 200:
            return n, "title_part_word"
    bare = re.sub(r"\([^)]*\)", " ", t).strip()
    bare = re.sub(r"(?:perek|page|עמוד|פרק)\s*#?\d+(?:-\d+)?\s*[a-z]?$", " ", bare, flags=re.I).strip()      # a chapter or a page is no part
    m = re.search(r"(?<![\d\-/])0*(\d{1,3})\s*(?:$|- (?=(?:R'|הרב)))", bare) or re.match(r"0*(\d{1,3})(?![\d\-/]|\s*(?:page|\d))", bare) or re.search(r"\((\d{1,3})\)", t)
    if m and 0 < int(m[1]) < 500:
        return int(m[1]), "title_number"
    m = re.search(r"\[[^\]]*(?:part|חלק)\s*0*(\d{1,2}|[א-ת]{1,2})(?![א-ת\d])", whole, re.I)
    n = UL.heb_or_int(m[1]) if m else None
    return (n, "title_part_word") if n else (None, "")


def clean(seg):
    """A folder or file name as a title: no extension, no channel tail, '' and _ as quote marks where they stand for them."""
    s = tidy(MEDIA.sub("", seg.strip()))
    s = re.sub(r"(?<=[א-ת])_(?=[א-ת])", '"', s)
    s = re.sub(r"\s*לא מסודר", "", s)
    s = re.sub(r"\s*[|•]\s*", " - ", s)
    s = re.sub(r"\s*-?\s*מעייני ישראל(?=\s|$|')", " ", s) if len(s) > 25 else s
    return re.sub(r"\s+", " ", s).strip(" -–")


def natural(s):
    return [int(x) if x.isdigit() else x for x in re.split(r"(\d+)", s)]


MAIN_S = 60         # a longer version is the main recording from a minute more of sound (owner, 2026-12-22: 'make the longer version the main one',
#                    said of 13 minutes). Under that it is the same class with a few seconds before or after: still one recording (tier A), and the
#                    archive's copy, which has its place in a course, a PDF and a language, stays the main one


def same_as(row, held):
    """(src, id, tier, method, longer): the archive's recording the audio check found in this one. `longer`: all of it is here and more
    (tier A, and this one is the main recording: owner, 2026-12-22). partial and unclear say only 'look' (tier B)."""
    done = row.get("settled")
    if done and done["outcome"] in ("longer", "different"):         # the transcripts answered (settle.py)
        if done["outcome"] == "different":
            return "", None, "", "", False
        row = dict(row, match_verdict="longer", same_as=done["same_as"])
    v = row["match_verdict"]
    for _ in range(3):      # a file or video a copied source did not copy (no row): what that one is a copy of, which may be held too
        if v in ("longer", "partial", "unclear") and row["same_as"].partition(":")[2] in held and ("/drive:" in row["same_as"] or "/yt:" in row["same_as"]):
            row = dict(row, same_as=held[row["same_as"].partition(":")[2]])
    if v not in ("longer", "partial", "unclear") or not row["same_as"]:
        return "", None, "", "", False
    src, _, i = row["same_as"].rpartition(":") if "/drive:" not in row["same_as"] and "/yt:" not in row["same_as"] else ("drive", "", "")
    if src == "drive":
        kind = "/drive:" if "/drive:" in row["same_as"] else "/yt:"
        proj, _, did = row["same_as"].partition(kind)
        src, i = proj, shards_key(did if kind == "/drive:" else "yt:" + did)
    src = SRC_OF.get(src, src)
    if not str(i).isdigit() or int(i) == row.get("key"):        # its own key: the file we did not copy is a copy of this one
        return "", None, "", "", False
    return src, int(i), "A" if v == "longer" else "B", "transcript_longer" if done and done["outcome"] == "longer" else f"audio_{v}", v == "longer"


def shards_key(drive_id):
    import tables
    return tables.hash_key(drive_id)


class World:
    """What every project's build reads of unified."""

    def __init__(self):
        self.U = CR.unified()
        CA.IDS = CR._load("ids")
        self.subject_rows = shards.read_shards(str(UDATA / "subjects"))
        self.known = {r["sid"] for r in self.subject_rows}
        self.parent = {r["sid"]: r["parent_sid"] for r in self.subject_rows}
        pieces = shards.read_shards(str(UDATA / "pieces"))
        self.piece = {p["sid"]: p for p in pieces}
        sp = collections.defaultdict(collections.Counter)
        recs = shards.read_shards(str(UDATA / "recordings"))
        for r in recs:
            if r.get("piece_sid") and r.get("speaker_id") is not None:
                sp[r["speaker_id"]][r["piece_sid"]] += 1
        vocab = json.loads((UDATA / "vocab" / "hemshechim.json").read_text(encoding="utf-8"))
        self.new_placer = lambda: AP.Placer(self.U, self.subject_rows, pieces, set(self.known), dict(self.parent), vocab, sp)
        works = json.loads((UDATA / "vocab" / "works.json").read_text(encoding="utf-8"))["works"]
        self.maamar_year = {(h["key"], x["key"]): x.get("year") for h in vocab["hemshechim"] for x in h["maamarim"]}
        self.works = {w["id"]: w for w in works}
        self.sections = CR.section_index(self.subject_rows)
        self.speakers = {r["speaker_id"]: r for r in shards.read_shards(str(UDATA / "speakers"))}
        self.new = {}
        for r in self.speakers.values():
            for x in r.get("source_ids") or []:
                if x.startswith("drives:"):
                    self.new[int(x[7:])] = r["speaker_id"]
        self.new_names = {n["new_speaker"]: "הרב " + n["name_he"] for n in json.loads((MONO / "drive-sync/data/new_speakers.json").read_text(encoding="utf-8"))}
        self.teachers = Teachers(json.loads((MONO / "drive-sync/data/teachers.json").read_text(encoding="utf-8")))
        self.recordings = {}
        self.dates = {r["rid"]: r for r in shards.read_shards(str(UDATA / "recording_dates"))}
        for r in recs:
            self.recordings[("rid", r["rid"])] = dict(r, unified_speaker_id=r["speaker_id"], piece=[r["piece_sid"]] if r["piece_sid"] else [], **{k: v for k, v in (self.dates.get(r["rid"]) or {}).items() if k in DATE_COLS})
        for src, proj in (("chasidut", "chasidut"), ("yt", "ytchassidus")):
            for r in shards.read_shards(str(MONO / proj / "data/archive_ids")):
                self.recordings[(src, r["key"])] = r
        self.courses = shards.read_shards(str(UDATA / "courses"))


# a video's title is its file name, its playlist its folder: the same rules, said of a video
VIDEO_METHOD = {"file_name": "video_title", "folder_name": "playlist_name", "folder_and_file": "playlist_and_title",
                "drive_file_name": "video_title", "drive_folder_name": "playlist_name"}
DATE_COLS = ("taught_year", "recorded_date", "recorded_cal", "date_precision", "date_method")


GROUPS = {"same_as": ("same_as_src", "same_as_id", "same_as_method", "same_as_tier", "same_as_score", "main_method", "extra_s"),
          "pass": ("pass_key", "pass_year", "pass_pos", "pass_method", "pass_work", "pass_cycle"), "event": ("event_key", "event_method")}


def grouped(r):
    """The columns most rows have nothing for, as one object each (null where empty): a line has 2,000 characters."""
    out = {k: v for k, v in r.items() if not any(k in ks for ks in GROUPS.values())}
    for g, ks in GROUPS.items():
        out[g] = {k if k == "main_method" else k.removeprefix(g + "_"): r[k] for k in ks if r[k] not in ("", None)} if r[ks[0]] else None
    return out


def sections_of_piece(W, r, parent):
    """A maamar the archive files in a volume (`Melukat` vol. 3) puts its class there too (`piece_section`), with its sefer (the
    deepest section only, as every source's rows: the levels above are in the tree). Not when the class already has a section of that sefer, or is filed under another sefer (Toras Menachem has its own place)."""
    for p in r["piece"]:
        s = parent.get(p) or ""
        if not s.startswith("sec:") or s not in W.known:
            continue
        chain = []
        while s and s in W.known:
            chain.append(s)
            s = W.parent.get(s)
        works = [x for x in chain if x.startswith("work:")]
        if any(x in r["section"] for x in chain) or (r["work"] and not set(works) & set(r["work"])):
            continue
        for x in chain:
            f = "work" if x.startswith("work:") else "section" if x == chain[0] else None
            if f and x not in r[f]:
                r[f].append(x)
                r["subject_methods"][x] = "piece_section" if x == chain[0] else "work_parent"


def fill_from_contained(W, r, known, stats):
    """A longer version becomes the main copy, so it must not know less than the recording inside it: each facet it has nothing for, the
    teacher and the date come from there (method `from_contained_copy`). When both name a teacher and they differ, the pair is only
    marked for a look (tier B): one of the two is misfiled, and joining them would hide one."""
    o = W.recordings.get(("rid" if r["same_as_src"] in ("hm", "otzer") else r["same_as_src"], r["same_as_id"]))
    if not o:
        return
    a, b = r["unified_speaker_id"], o["unified_speaker_id"]
    if a is not None and b is not None and a != b:
        r["same_as_tier"], r["same_as_method"], r["main_method"] = "B", "audio_longer_other_teacher", ""
        stats["longer_other_teacher"] += 1
        return
    if a is None and b is not None:
        r["unified_speaker_id"], r["speaker_method"], r["speaker_name"] = b, "from_contained_copy", ""
    sm = r["subject_methods"]
    for f in FACETS:
        if not r[f]:
            r[f] = [s for s in o.get(f) or [] if s in known]
            sm.update({s: "from_contained_copy" for s in r[f]})
            stats["filled_" + f] += bool(r[f])
    if not r["taught_year"] and o.get("taught_year"):
        r.update({k: o.get(k) for k in DATE_COLS})
        r["date_method"] = "from_contained_copy"
    if not r["spoken_lang"] and o.get("spoken_lang"):
        r["spoken_lang"], r["spoken_lang_method"] = o["spoken_lang"], "from_contained_copy"


def load_map(path, W):
    rules = json.loads(path.read_text(encoding="utf-8"))["rules"]
    bad = [f'{r["re"]}: {s}' for r in rules for s in r.get("sids", []) + r.get("drop", []) if s not in W.known]
    bad += [f'{r["re"]}: speaker {r["speaker"]}' for r in rules if "speaker" in r and r["speaker"] not in W.speakers]
    if bad:
        raise SystemExit(f"{path}:\n  " + "\n  ".join(bad))
    return [(re.compile(r["re"]), r) for r in rules]


def by_hand(proj, W):
    """by_hand.json, for what no rule on a title can say: (video id -> the section its transcript says it learns, video id -> the name
    of the series it was put in by hand)."""
    p = proj / "data/by_hand.json"
    if not p.exists():
        return {}, {}
    d = json.loads(p.read_text(encoding="utf-8"))
    bad = sorted(set(d["sections"].values()) - W.known)
    vids = [v for g in d["groups"] for v in g["videos"]]
    twice = [v for v, n in collections.Counter(vids).items() if n > 1]
    if bad or twice:
        raise SystemExit(f"{p}: unknown sections {bad}, videos in two groups {twice}")
    return d["sections"], {v: g["name"] for g in d["groups"] for v in g["videos"]}


def without_top(row, top):
    """The row with its path read from inside `top` (fields_map.json `top_folder`): a source that began as one folder and got a second
    keeps its rules and its series ids, which come from the folder's path, when the first folder's name is put before its files."""
    return dict(row, drive_path=row["drive_path"][len(top) + 1:]) if top and row["drive_path"].startswith(top + "/") else row


def speaker_of(W, segs, mapped, project=""):
    """(unified id, method, name shown when there is no id): the file name's teacher, else the nearest folder's that names one, else the map's.
    Two teachers in one name: nobody (`speaker_name` gives both)."""
    for i, s in enumerate(segs):
        got = W.teachers.find(s, project)
        if not got:
            continue
        how = "file_name" if i == 0 else "folder_name"
        if len(got) > 1:
            return None, "", " / ".join(filter(None, (name_of(W, n) for n in got)))
        n = got[0]
        sid = n.get("id") or W.new.get(n.get("new"))
        return (sid, how, "") if sid else (None, "", name_of(W, n))
    return (mapped, "folder_map", "") if mapped else (None, "", "")


def name_of(W, n):
    if n.get("id"):
        return W.speakers[n["id"]]["name_he"] or W.speakers[n["id"]]["name_en"]
    return W.new_names[n["new"]] if n.get("new") else n["name"]


def subjects_of(W, placer, key, segs, m, spk, stats):
    """({sid: method}, hemshech place or None): the map's subjects, then the title rules for the facets it leaves empty, then the maamar."""
    U, sm = W.U, {}

    def add(s, how):
        if s in m.get("dropped", ()) and how.startswith("title_"):        # the map says the title's word is not its subject
            return
        if s in placer.known and s.split(":", 1)[0] in FACET and s not in sm:
            sm[s] = how
    for s in m["sids"]:
        add(s, "folder_map")
    if m.get("read"):
        add("work:" + m["read"][4:].split(":")[0], "transcript_read")
        add(m["read"], "transcript_read")
    leaf = segs[0]
    have = {FACET[s.split(":", 1)[0]] for s in sm}
    works = [s[5:] for s in sm if s.startswith("work:")]
    if m.get("perek"):
        text = leaf + " " + (segs[1] if len(segs) > 1 else "")
        text = re.sub(r"(?i)(perek \d+)[a-z]\b", r"\1", tidy(text))
        nums = UL.find_pereks(tidy(re.sub(r"(?i)(perek \d+)[a-z]\b", r"\1", leaf))) or UL.find_pereks(text)
        if m.get("perek_first"):
            nums = [n for n in (UL.heb_or_int(x) for x in re.findall(r"(?<![א-ת])[א-ת]{1,2}(?![א-ת])", MEDIA.sub("", leaf))) if n]
        if m.get("perek_re"):
            nums = [int(x) for x in re.findall(m["perek_re"], leaf)]
        for n in nums:
            add(f"sec:{m['perek']}:{n}", "title_chapter")
    farb = "genre:farbrengen" in sm
    for text in segs[:4] if any(x in ("מועדים", 'יו"ט') for x in map(clean, segs)) else segs[:2]:
        text = tidy(MEDIA.sub("", text))
        if not farb:                               # '(ו תשרי תשפז)': the day of the class
            text = re.sub(r"\([^)]*(?:תש|57\d\d)[^)]*\)", " ", text)
        for s in cal_text_sids(re.sub(r"(הכנה|לכבוד|לקראת)\s+ל?", r"\1 ", text)):
            f = FACET[s.split(":", 1)[0]]
            if f in have or f in ("year", "work", "section") and (works or have & {"year"}):
                continue
            if f == "year" and (farb or "genre:niggun" in sm):
                continue
            if f == "cal" and (works or "genre:maamar" in sm or EN_DATE.search(text)):
                continue                       # the day a class was given, or a word of the maamar: not what it is about
            if f == "parsha" and (farb or works):
                continue
            add(s, "title_classifier")
    if not any(s.startswith(("cal:", "work:")) for s in sm) and "genre:maamar" not in sm and not EN_DATE.search(leaf):
        for s in ED.english_days(re.sub(r"\([^)]*\)", " ", MEDIA.sub("", leaf))):        # 'Gimmel Tammuz Farbrengen', '24 Teves'
            add(s, "title_english_day")
    for w in ("torah_or", "likkutei_torah"):        # the section the title's parsha is, where the map names none
        if f"work:{w}" in sm and not any(s.startswith(f"sec:{w}:") for s in sm):
            for x in {x for t in segs[:2] for x in U.c.parsha_of(re.sub(r".*?פרשת\s+", "", tidy(t)).split("[")[0].split(" - ")[0].strip()) or []}:
                add(f"sec:{w}:{x}", "title_parsha_section")
    if "work:derech_mitzvosecha" in sm and not any(s.startswith("sec:derech_mitzvosecha:") for s in sm):
        for text in segs[:2]:                      # the mitzva: the name's, else its folder's (playlist's)
            s = CR.mitzva_of_title(MEDIA.sub("", tidy(text)), W.sections, W.works)
            if s:
                add(s, "title_mitzva")
                break
    pick = lambda p: sorted(s for s in sm if s.startswith(p))  # noqa: E731
    # the maamar: the hemshech's, else the words the map or the title's ד"ה gives
    hem = None
    dh = next((x for x in (AP_dibur(t) for t in segs[:2]) if x), "")
    if any(placer.H.of_work([w])for w in pick("work:")):
        said = hemshech_words(leaf)
        yr = LATIN_MAAMAR_YEAR.search(leaf) if said else None
        for text in filter(None, (m.get("hemshech"), dh, said)):
            got = placer.hemshech(text, pick("work:"))
            if got and got[1] and text == said and yr and W.maamar_year.get((got[0], got[1])) != int(yr[1]):
                got = (got[0], None, *got[2:])           # the same opening, of another year's maamar
            if got and (hem is None or got[1]):
                hem = got
            if hem and hem[1]:
                break
        if hem and hem[1]:
            for s0, m0 in placer.hemshech_sids(hem[0], hem[1]):
                if not (s0.startswith("piece:") and pick("piece:")):
                    add(s0, m0)
        elif hem and said and yr and f"year:{yr[1]}" in placer.known:       # not in the hemshech's list yet: a piece of its Rebbe and year
            for s0, m0 in placer.dibur(key, f'ד"ה {said}', "", [], [], pick("rebbe:") or [f"rebbe:{W.works[pick('work:')[0][5:]]['rebbe']}"], [f"year:{yr[1]}"], speaker=spk)[0]:
                add(s0, m0)
                if m0.endswith("_new"):
                    placer.said.setdefault(s0, said)
        hem = {"hemshech": hem[0], "maamar": hem[1], "method": hem[2]} if hem else None
    elif "genre:maamar" in sm:
        for text, how in ((m.get("maamar"), "folder_map"), (dh, "dibur_title")):
            if not text:
                continue
            got, drop = placer.dibur(key, f'ד"ה {text}', "", pick("work:"), pick("sec:"), pick("rebbe:"),
                                    pick("year:") or ([f"year:{m['piece_year']}"] if m.get("piece_year") else []), speaker=spk)
            for s0, m0 in got:
                if m0.endswith("_new"):
                    placer.said.setdefault(s0, text)       # the words as written, for the new piece's label
            for s0 in drop:
                sm.pop(s0, None)
            for s0, m0 in got:
                add(s0, m0)
            if pick("piece:"):
                stats["piece_" + sm[pick("piece:")[0]]] += 1
                break
        else:
            stats["maamar_not_placed"] += 1
    CR.file_under_author(sm)
    # what follows from the above: a work's parents, its Rebbe and genre
    for w in [s[5:] for s in pick("work:")]:
        while w:
            x = W.works.get(w) or {}
            if x.get("rebbe") and not pick("rebbe:"):
                add("rebbe:" + x["rebbe"], "work_rebbe")
            if x.get("genre") and not pick("genre:"):
                add("genre:" + x["genre"].split(":")[-1], "work_genre")
            w = (x.get("parent") or "").replace("work:", "")
            if w:
                add("work:" + w, "work_parent")
    return sm, hem


def hemshech_words(text):
    """The Hebrew opening of a hemshech maamar an English file name gives ('163 - V'Eileh Toldos 5673'), by data/hemshech_names.json."""
    t = re.sub(r"[^a-z]+", " ", MEDIA.sub("", text).lower()).strip()
    got = [(m.start(), he) for rx, he in _HEM for m in [rx.search(t)] if m]
    return min(got)[1] if got else ""


_HEM = [(re.compile(r["re"]), r["he"]) for r in json.loads((MONO / "drive-sync/data/hemshech_names.json").read_text(encoding="utf-8"))["names"]]


def AP_dibur(text):
    """The words after ד"ה in a name, up to the part, the teacher or a bracket; '' when it has none."""
    t = clean(text)
    m = CR.DIBUR_MARK.search(CR.unified().N.unify_quotes(t))
    if not m:
        return ""
    t = re.split(r"\s+חלק\s|\s-\s|\(|\[|,|\s=|עמוד|הרב |ר' |שיעור", t[m.end():])[0]
    toks = [w for w in t.split() if not CR.bare_year(w) and w not in ("כו'", "גו'")]
    return " ".join(toks)


def table(path):
    return shards.read_shards(str(path)) if (path / "manifest.json").exists() else []


def videos(proj, items):
    """The channel's videos in R2 (ytchassidus/scripts/audio_pass.py --project), as rows shaped like data/audio/files/ ones. A video's
    folder is its smallest playlist (the most particular: 'Hechaltzu', not 'Maamarim'), with its place there (`pl_pos`)."""
    pls = {p["playlist_id"]: p for p in table(proj / "data/youtube/playlists")}
    r2 = {r["video_id"]: r for r in table(proj / "data/youtube/r2")}
    out, held = [], {}
    for r in table(proj / "data/youtube/audio_pass"):
        m = r.get("match") or {}
        if r["state"] == "skipped_copy":
            held[r["video_id"]] = r["same_as"]
        if r["state"] != "uploaded":
            continue
        it = items.get("yt:" + r["video_id"])
        if it is None:
            raise SystemExit(f"{proj.name}: video {r['video_id']} is in R2 (youtube/audio_pass/) but not in data/items/: rebuild the catalog first")
        inside = [(pls[p], pos) for p, pos in it.get("playlists") or [] if p in pls]
        pl, pos = min(inside, key=lambda x: (x[0]["videos"], x[0]["pn"])) if inside else (None, None)
        title = re.sub(r"[/\\]", "-", it["title"])
        out.append({"key": it["key"], "drive_id": "", "video_id": r["video_id"], "drive_path": f"{pl['title'].replace('/', '-')}/{title}" if pl else title,
                    "pl_pos": pos, "playlists": sorted({p["pn"] for p, _pos in inside}), "duration_s": r["out_duration_s"] or r["duration_s"], "public_url": (r2.get(r["video_id"]) or {}).get("public_url") or PROJ.public_url(PROJ.load_config(proj), r["r2_key"]), "r2_audio_key": r["r2_key"],
                    "output_size_bytes": r["bytes"], "content_type": "audio/mpeg", "match_verdict": m.get("verdict") or "",
                    "same_as": m.get("same_as") or "", "match_score": m.get("score"), "extra_s": m.get("extra_s"),
                    "uploaded": r["yt_upload_date"]})
    return out, held


def settled(proj):
    """key -> what the transcripts say of a file the audio check flagged (settle.py)."""
    p = proj / "data/settled_pairs.jsonl"
    return {r["key"]: r for r in map(json.loads, p.read_text(encoding="utf-8").splitlines())} if p.exists() else {}


def held_of(proj):
    """Drive id or video id -> what it is a copy of, for the files and videos a copied source holds: not uploaded, or uploaded and
    then found to be a copy by the transcripts."""
    out = {r["drive_id"]: r["same_as"] for r in table(proj / "data/audio/files") if r["status"] == "held"}
    out.update({r["video_id"]: r["same_as"] for r in table(proj / "data/youtube/audio_pass") if r["state"] == "skipped_copy"})
    out.update({re.split("/(?:drive|yt):", r["file"])[1]: r["same_as"] for r in settled(proj).values() if r["outcome"] == "copy"})
    return out


def all_held(own):
    """held_of every copied source (sync.json "audio_mode": "copy"), the project being built last: a same_as may name another source's file."""
    out = {}
    for sj in sorted(MONO.glob("*/sync.json")):
        if sj.parent != own and json.loads(sj.read_text(encoding="utf-8")).get("audio_mode") == "copy":
            out.update(held_of(sj.parent))
    return {**out, **held_of(own)}


def build(name, W):
    proj = MONO / name
    rules = load_map(proj / "data/fields_map.json", W)
    read, group = by_hand(proj, W)
    drive = table(proj / "data/audio/files")
    top = json.loads((proj / "data/fields_map.json").read_text(encoding="utf-8")).get("top_folder")
    files = [without_top(r, top) for r in drive if r["status"] == "uploaded"]
    items = {r["item_id"]: r for r in shards.read_shards(str(proj / "data/items"))}
    vids, _ = videos(proj, items)
    files += vids
    held = all_held(proj)
    said = settled(proj)
    files = [dict(r, settled=said.get(r["key"])) for r in files if (said.get(r["key"]) or {}).get("outcome") != "copy"]
    for f in files:                 # the longer one's extra sound, when the audio check had not measured it
        if (f["settled"] or {}).get("outcome") == "longer":
            f["extra_s"] = f["extra_s"] or f["settled"]["only_here_s"]
    placer, stats, rows, hems, located = W.new_placer(), collections.Counter(), [], [], []
    placer.said = {}
    for f in sorted(files, key=lambda r: r["key"]):
        path = tidy(f["drive_path"])
        raw = path.split("/")
        segs = [s for s in raw[::-1]]
        m = {"sids": []}
        for rx, r in rules:
            if rx.search(path) and re.match(r.get("uploaded", ""), f.get("uploaded") or ""):
                m["dropped"] = [*m.get("dropped", []), *r.get("drop", [])]
                m["sids"] = [s for s in m["sids"] if s not in r.get("drop", [])] + [s for s in r.get("sids", []) if s not in m["sids"]]
                m.update({k: v for k, v in r.items() if k not in ("re", "sids", "drop", "uploaded")})
        m["read"] = read.get(f.get("video_id"))
        spk, spk_how, spk_name = (m["speaker"], "folder_map", "") if m.get("speaker_fixed") else speaker_of(W, segs, m.get("speaker"), name)
        sm, hem = subjects_of(W, placer, f["key"], segs, m, spk, stats)
        if hem:
            hems.append({"key": f["key"], **hem})
        stem = clean(segs[0])
        label = folder_label(segs)
        title, thow = (f"{label}: {stem}", "folder_and_file") if BARE.match(stem) and label else (stem, "file_name")
        y, mo, d, where = class_date([MEDIA.sub("", s) for s in segs], loose="genre:farbrengen" in sm or not any(s.startswith(("work:", "genre:maamar")) for s in sm))
        video = bool(f.get("video_id"))
        ceiling = f["uploaded"] if video else (items.get("drive:" + f["drive_id"], {}).get("modified") or "")[:10] or None
        by_upload = False
        if video and not y and "genre:farbrengen" in sm:         # the day the title names, when it had just been
            named = [s for s, h in sm.items() if h == "title_english_day"]
            got = ED.near_upload(named[0], ceiling, W.U.D.to_gregorian, W.U.D.hebrew_year_of) if len(named) == 1 else None
            if got:
                y, by_upload = got[0], True
                if named[0] not in MULTI_DAY:
                    mo, d = int(named[0][4:6]), int(named[0][7:9])
                stats["day_by_upload"] += 1
        g = W.U.D.to_gregorian(y, mo, d) if mo else None
        if y and ceiling and W.U.D.new_year(y) > datetime.date.fromisoformat(ceiling).toordinal() + 30:
            stats["date_after_file"] += 1       # the file was stored before that year began: the year is of something else
            y = mo = d = g = None
        if g and ceiling and g.isoformat() > ceiling:        # stored before the day it is named for: a class for that day, given earlier
            stats["day_after_file"] += 1
            mo = d = g = None
        lang, lhow = next(((c, "text_language_word") for c, rx in LANG_WORD if rx.search(tidy(segs[0]))), (m.get("lang"), "folder_name" if m.get("lang") else ""))
        part, phow = parts_of(MEDIA.sub("", segs[0]))
        src, sid, tier, how, longer = same_as(f, held)
        q = ["stub"] if (f["duration_s"] or 0) < STUB_S and not m.get("short_ok") else []
        row = {"key": f["key"], "drive_id": f["drive_id"], "video_id": f.get("video_id", ""), "pl_pos": f.get("pl_pos"), "path": f["drive_path"], "title": title, "title_method": thow,
               "unified_speaker_id": spk, "speaker_method": spk_how, "speaker_name": spk_name}
        for fc in FACETS:
            row[fc] = [s for s in sm if FACET[s.split(":", 1)[0]] == fc]
        row.update({
            "subject_methods": sm, "place": m.get("place") or "", "place_he": m.get("place_he") or "",
            "place_method": (m.get("place_method") or "folder_map") if m.get("place") else "",
            "folder": m.get("folder") or "/".join(raw[:-1]), "own_folder": "/".join(raw[:-1]), "chapter_letter": chapter_letter(m, segs[0]), "in_course": m.get("course", ""), "in_group": group.get(f.get("video_id"), ""), "playlists": f.get("playlists", []), "series_key": "", "series_method": "", "series_pos": None, "part_no": part, "part_no_method": phow,
            "taught_year": y, "recorded_date": g.isoformat() if g else None,
            "recorded_cal": None, "date_precision": "day" if g else "hebrew_year" if y else None,
            "date_method": "title_day_and_upload" if by_upload else f"drive_{where}_name" if y else "", "date_ceiling": ceiling, "date_ceiling_method": ("youtube_upload_date" if video else "source_file_date") if ceiling else "",
            "spoken_lang": lang, "spoken_lang_method": lhow, "duration_s": round(f["duration_s"]), "quality": q, "audio_status": "ok",
            "audio_bytes": f["output_size_bytes"], "audio_mime": f["content_type"],
            "same_as_src": src, "same_as_id": sid, "same_as_method": how, "same_as_tier": tier,
            "same_as_score": f["match_score"] if src else None, "main_method": "audio_longer" if longer and (f["extra_s"] or 0) >= MAIN_S else "", "extra_s": f["extra_s"] if longer else None,
            "pass_key": "", "pass_year": None, "pass_pos": None, "pass_method": "", "pass_work": "", "pass_cycle": "",
            "course": None, "course_key": "", "course_method": "", "course_join": "", "course_name": "", "event_key": "", "event_method": "",
        })
        if g:
            md = [s for s in CR.title_sids(f'{D_heb(d)} {month_word(W, y, mo)}') if re.fullmatch(r"cal:\d\d-\d\d", s)]
            row["recorded_cal"] = md[0] if md else None
            if row["recorded_cal"] and row["genre"] == ["genre:farbrengen"] and not any(re.fullmatch(r"cal:\d\d-\d\d", c) for c in row["cal"]):
                row["cal"].append(row["recorded_cal"])
                sm[row["recorded_cal"]] = "class_day"
        if longer:
            fill_from_contained(W, row, W.known, stats)
        if "genre:farbrengen" in row["genre"] and row["taught_year"] and not row["year"] and f'year:{row["taught_year"]}' in W.known:
            row["year"] = [f'year:{row["taught_year"]}']            # a farbrengen is its own text: its year is when it was held, as in every source
            sm[row["year"][0]] = "farbrengen_class_year"
        located.append({"key": f["key"], "kind": "youtube" if video else "drive", "id": f.get("video_id") or f["drive_id"], "r2_key": f["r2_audio_key"],
                      "public_url": f["public_url"], "bytes": f["output_size_bytes"], "mime": f["content_type"]})
        if video:
            for k in ("title_method", "speaker_method", "date_method", "spoken_lang_method"):
                row[k] = VIDEO_METHOD.get(row[k], row[k])
        rows.append(row)
    ren = placer.canonical_sids()
    for r in rows:
        r["piece"] = [ren.get(s, s) for s in r["piece"]]
        r["subject_methods"] = {ren.get(s, s): v for s, v in r["subject_methods"].items()}
    minted = placer.minted_rows()
    parent = {**W.parent, **{p["sid"]: p["parent_sid"] for p in minted}}
    for r in rows:
        sections_of_piece(W, r, parent)
    for p in minted:                # 'בכ"ה בכסלו', not the matching form 'בכה בכסלו'
        said = [w for w in placer.said.get(p["sid"], "").split()][:len(p["label_he"].split())]
        if [re.sub("['\"]", "", w) for w in said] == p["label_he"].split():
            p["label_he"] = " ".join(said)
    labels = {**{k: p["label_he"] for k, p in W.piece.items()}, **{p["sid"]: p["label_he"] for p in minted}}
    series = series_of(name, rows, W, stats, labels, json.loads((proj / "data/fields_map.json").read_text(encoding="utf-8")).get("series_names", {}))
    for r in rows:                      # 'VENCHO: 2', 'מלוקט ד: 05' -> the maamar's name
        s = next((s for s in series if s["series_key"] == r["series_key"]), None)
        if r["title_method"] in ("folder_and_file", "playlist_and_title") and s and s["name_method"] not in ("drive_folder", "playlist", "title_map", "hand"):
            r["title"] = f'{re.sub(r" [(][^()]*[)]$", "", s["name"])}: {clean(r["path"].split("/")[-1])}'
            r["title_method"] = "series_and_title" if r["video_id"] else "series_and_file"
    language_from_audio(rows, stats)
    propagate_language(rows, series, stats)
    prox = [dict(r, speaker_title="", date_ceiling=r["date_ceiling"] if r["date_precision"] == "day" else None) for r in rows]
    CA.passes_and_events(prox, W.subject_rows, stats)
    names = {}
    for r, x in zip(rows, prox):
        for k in ("pass_key", "pass_year", "pass_pos", "pass_method", "pass_work", "pass_cycle", "event_key", "event_method"):
            r[k] = x.get(k) if x.get(k) is not None else r[k]
        if r["pass_key"]:
            names[r["pass_key"]] = x["pass_name"]
            r["pass_key"] = f"{name}:{r['pass_key']}"
        if r["event_key"]:
            r["event_key"] = f"{name}:{r['event_key']}"
    by_sk = {s["series_key"]: s for s in series}
    CA.courses_of(rows, W.subject_rows, W.courses, stats, {p["sid"]: p["label_he"] for p in minted},
                  key_of=lambda r, parent: course_key(r, parent, by_sk), name_of=lambda r, ck, how: by_sk[r["series_key"]]["name"])
    write(name, rows, series, minted, hems, stats, located)
    return rows, series


def month_word(W, y, mo):
    for he, n in W.U.D.MONTHS_HE.items():
        if n == mo:
            return he
    return "אדר" if mo else ""


def course_key(r, parent, by_sk):
    if r["unified_speaker_id"] is None:
        return "", ""
    ck, how = CA.course_key_of(dict(r, pass_key=""), parent)
    if ck or not r["series_key"]:
        return ck, how
    return f"s:{r['series_key']}", "series"


def folder_label(segs):
    """The innermost folder name that says something on its own (not 'Tiku', '1', 'שמע')."""
    for s in segs[1:]:
        c = re.sub(r"^\d+[.\s\-]+\s*", "", clean(s))
        if len(c) > 3 and not BARE.match(c) and c not in ("שיעורים", "התוועדויות", "classes", "nachi", "איכותי"):
            return c
    return ""


def year_word(y):
    return "ת" + year_he(y)[1:] if y else ""


def without_teacher(W, label):
    """A folder's name without its teacher: 'הרב' or 'ר\'' and what follows to the end or a dash, and the teacher's bare name."""
    s = label
    for rx, _n in W.teachers.rx:
        s = re.sub(r"(?:(?<![א-ת])(?:הרב|רב|ר'?)\s+(?:[א-ת]\.\s*)?|\bR(?:abbi|')?\s+)?" + f"(?:{rx.pattern})", " ", s)
    s = re.sub(r"\(\s*\)|(?:^|\s)(?:הרב|ר'|Rabbi|R')\s*(?=$|[-\[])", " ", s)
    s = re.sub(r"\[[^\]]*\]\s*$", "", s)
    s = re.sub(r"\s+", " ", re.sub(r"(\s-)+\s*(?=-|$)", "", s)).strip(" -–")
    return "" if re.match(r"(?:הרב|ר')\s\S+$", s) else s


def chapter_letter(m, leaf):
    """'Igeres HaKodesh 9b' -> 'b': the teacher's own part of a chapter his rule's `perek_re` finds, '' when it states none."""
    x = re.search(m["perek_re"] + r"([a-z])(?![a-z])", leaf) if m.get("perek_re") else None
    return x[x.lastindex].lower() if x else ""


def falls(mem):
    """How often the number in the title goes down from one numbered recording to the next."""
    n = [r["part_no"] for r in mem if r["part_no"]]
    return sum(b < a for a, b in zip(n, n[1:]))


def told_order(mem):
    """A playlist in the order he gave the classes, where its own order is not: many are listed newest first, or in none.
    The numbers in the titles are the test. Where nearly every recording has a number of its own, they are the order too, the
    unnumbered last; elsewhere it is the upload day. A playlist whose numbers this does not mend stays as it is, and so does
    one that mostly goes by chapters."""
    if 2 * sum("title_chapter" in r["subject_methods"].values() for r in mem) > len(mem):
        return mem
    nums = [r["part_no"] for r in mem if r["part_no"]]
    day = sorted(reversed(mem), key=lambda r: (r["date_ceiling"] or "", r["part_no"] or 0))
    if 10 * len(set(nums)) >= 9 * len(mem):
        day.sort(key=lambda r: r["part_no"] or 10 ** 6)
    return day if falls(day) < falls(mem) else mem


def series_of(name, rows, W, stats, labels, series_names):
    """A series is a folder's files by one teacher (`folder_speaker`), in order: chapter, part, class day, file name. A folder with one
    file by a teacher is no series. A farbrengen folder that is a year of evenings is none either: its parts share an event.
    A rule's `course` and a group of by_hand.json each make a series whatever the folder, in the order the classes were put up."""
    groups = collections.defaultdict(list)
    for r in rows:
        kind = "course" if r["in_course"] else "group" if r["in_group"] else ""
        if r["unified_speaker_id"] is not None and (r["folder"] or kind):
            groups[(r["in_course"] or r["in_group"] or r["folder"], r["unified_speaker_id"], kind)].append(r)
    ord_ = {r["sid"]: r.get("ord") or 0 for r in W.subject_rows}
    out = []
    for (folder, spk, kind), mem in groups.items():
        last = folder.split("/")[-1]
        if len(mem) < 2 or last in ("התוועדויות", "1", "באידיש", "בעברית") or re.fullmatch(r"תשפ\"?.", last):
            continue
        skey = f"{CA.IDS.hash_key(name + (f'|{kind}:' if kind else '|') + folder + '|' + str(spk)):x}"
        nums = [r["part_no"] for r in mem]
        by_no = None not in nums and (len(set(nums)) == len(nums) or any("title_chapter" in r["subject_methods"].values() for r in mem))
        dated = all(r["recorded_date"] for r in mem)
        chapters = any("title_chapter" in r["subject_methods"].values() for r in mem)
        joined = len({r["own_folder"] for r in mem}) > 1        # places in two playlists do not compare: the upload day stands for them
        mem.sort(key=lambda r: (joined and chapters and not r["section"],
                                min([ord_.get(s, 0) for s in r["section"]] or [0]) if "title_chapter" in r["subject_methods"].values() else 0, r["chapter_letter"],
                                (r["date_ceiling"] or "", r["part_no"] or 0) if joined else ("", 0), r["part_no"] if by_no else 0, r["recorded_date"] if dated else "", r["pl_pos"] or 0, natural(r["path"])))
        if kind:                    # a run of classes in the order he gave them; the parts of one upload day by their numbers
            mem.sort(key=lambda r: (r["date_ceiling"] or "", r["part_no"] or 0, natural(r["path"])))
        video = all(r["video_id"] for r in mem)
        if video and not kind:
            mem = told_order(mem)
        for i, r in enumerate(mem, 1):
            r["series_key"], r["series_method"], r["series_pos"] = skey, {"course": "title_course", "group": "hand_group"}[kind] if kind else "playlist_speaker" if video else "folder_speaker", i
        sids = sorted(set.intersection(*[set(r["subject_methods"]) for r in mem]))
        segs = folder.split("/")[::-1]
        label = folder_label(["", *segs]) or clean(segs[0])
        less = without_teacher(W, label)
        shape = "occasion" if "genre:farbrengen" in sids else "section" if any(s.startswith("piece:") for s in sids) else "course" if any(s.startswith("work:") for s in sids) else "collection"
        pcs = [s for s in sids if s.startswith("piece:")]
        given = folder if kind else next((v for k, v in series_names.items() if re.search(k, tidy(folder))), None)
        if not pcs and (given == "" or (given is None and not less)):       # the folder is only the teacher's name: his miscellany, no series
            for r in mem:
                r["series_key"], r["series_method"], r["series_pos"] = "", "", None
            continue
        if kind:
            sname, show = folder, "title_map" if kind == "course" else "hand"
        elif len(pcs) == 1:                     # the whole folder is one maamar: its name in the archive says more than 'מלוקט ד'
            y = next((int(s[5:]) for s in sids if s.startswith("year:")), None)
            sname, show = f'ד"ה {labels[pcs[0]].split(" - ")[0]}' + (f" {year_word(y)}" if y else ""), "piece_label"
        elif given:
            sname, show = given, "folder_map"
        else:
            sname, show = less or label, "playlist" if video else "drive_folder"
            if "genre:farbrengen" in sids and "התוועד" not in sname and not re.search("[a-z]", sname):
                sname = "התוועדות " + sname
        out.append({"key": CA.IDS.hash_key(f"{name}-series|{skey}"), "series_key": skey, "name": sname, "name_method": show,
                    "folder": "" if kind else folder, "speaker_id": spk, "sids": sids, "members": len(mem), "hours": round(sum(r["duration_s"] for r in mem) / 3600, 1),
                    "shape": shape, "shape_method": "folder_subjects", "work": CA.deepest_work(sids), "lang": None, "lang_method": ""})
    # one name twice (the same maamar taught in three years, or in two cities): the year it was taught, the place, else the outer folder
    seen, mem_of = collections.defaultdict(list), collections.defaultdict(list)
    for r in rows:
        mem_of[r["series_key"]].append(r)
    for s in out:
        seen[(s["name"], s["speaker_id"])].append(s)
    for ss in [x for x in seen.values() if len(x) > 1]:
        def only(s, k):
            v = {r[k] for r in mem_of[s["series_key"]]}
            return next(iter(v)) if len(v) == 1 else None
        tell = {"taught": lambda s: year_word(only(s, "taught_year")), "place": lambda s: only(s, "place_he"),
                "folder": lambda s: next((c for c in (clean(x) for x in s["folder"].split("/")[::-1]) if c not in s["name"]), "")}
        for how, f in tell.items():
            got = [f(s) or "" for s in ss]
            if len(set(got)) == len(ss) or (how == "folder" and any(got)):
                break
        for s, g in zip(ss, got):
            s["name"] += f" ({g})" if g else ""
    out.sort(key=lambda s: s["key"])
    stats["series"] = len(out)
    return out


def propagate_language(rows, series, stats):
    """The audio's language where transcripts/ has read the file (it wins); a series' language when all its rows with one agree. Nothing is
    guessed from the teacher: most of these teach in two languages."""
    by = collections.defaultdict(list)
    for r in rows:
        by[r["series_key"]].append(r)
    for s in series:
        got = {r["spoken_lang"] for r in by[s["series_key"]] if r["spoken_lang"]}
        n = sum(bool(r["spoken_lang"]) for r in by[s["series_key"]])
        if len(got) == 1:
            s["lang"], s["lang_method"] = got.pop(), "rows_all" if n == len(by[s["series_key"]]) else "rows_some"


def language_from_audio(rows, stats):
    """transcripts/data/lang (source code dr) over what a folder says; the folder's word stays in spoken_lang_catalog."""
    sys.path.append(str(MONO / "transcripts" / "scripts"))
    import lang_apply
    for k, v in lang_apply.apply_rows(rows, "dr", id_field="key", empty="", genres_of=lambda r: r["genre"]).items():
        stats["langaudio_" + k] += v


def coverage(rows):
    h = lambda rs: round(sum(r["duration_s"] for r in rs) / 3600, 1)  # noqa: E731
    tests = {"speaker": lambda r: r["unified_speaker_id"], "spoken_lang": lambda r: r["spoken_lang"], "taught_year": lambda r: r["taught_year"],
             "class_day": lambda r: r["recorded_date"], "work": lambda r: r["work"], "section": lambda r: r["section"], "piece": lambda r: r["piece"],
             "subject_any": lambda r: r["subject_methods"], "series": lambda r: r["series_key"], "part": lambda r: r["part_no"], "genre": lambda r: r["genre"],
             "event_of_farbrengens": lambda r: r["event_key"], "place": lambda r: r["place"], "audio": lambda r: r["audio_status"] == "ok"}
    return {"recordings": len(rows), "hours": h(rows), **{k: [len(g), h(g)] for k, t in tests.items() for g in [[r for r in rows if t(r)]]}}


def write(name, rows, series, minted, hems, stats, located):
    d = MONO / name / "data"
    for r in rows:
        r.pop("path", None)
        r.pop("folder", None)          # items.drive_path and series.folder have it
        r.pop("own_folder", None)
        r.pop("chapter_letter", None)  # series_pos has the order
        r.pop("in_course", None)       # series_key and its name
        r.pop("in_group", None)
        r.pop("pl_pos", None)          # the video's place in the playlist: series_pos has the order
    for p in minted:
        p["key"] = CA.IDS.hash_key(p["sid"])
        p["items"] = len(p["items"]) if isinstance(p["items"], (list, set)) else p["items"]
    for sub, rs, key in (("archive_ids", [grouped(r) for r in rows], "key"), ("series", series, "key"), ("pieces", [{"key": p.pop("key"), **p} for p in sorted(minted, key=lambda p: p["key"])], "key"),
                         ("hemshech_maamarim", hems, "key"), ("r2", sorted(located, key=lambda r: r["key"]), "key")):
        if rs or (d / sub).exists():
            shards.write_shards(str(d / sub), rs, key, shard_rows=200, built_by=BY)
    gone = json.loads((d / "fields_map.json").read_text(encoding="utf-8")).get("series_retired", [])
    if gone:
        live = {s["series_key"]: s["key"] for s in series}
        key = lambda folder, spk: f"{CA.IDS.hash_key(name + '|' + folder + '|' + str(spk)):x}"  # noqa: E731  (series_of's skey)
        out = []
        for g in gone:
            old = key(g["folder"], g["speaker"])
            assert old not in live, f"{g['folder']}: retired, and a series again"
            out.append({"key": CA.IDS.hash_key(f"{name}-series|{old}"), "to": live[key(g["to"], g["speaker"])], "since": g["since"], "rule": g["rule"], "name": g["folder"]})
        (d / "series_retired.json").write_bytes((json.dumps({"built_by": BY, "retired": out}, ensure_ascii=False, indent=1) + "\n").encode("utf-8"))
    by_spk = collections.defaultdict(list)
    for r in rows:
        by_spk[r["unified_speaker_id"]].append(r)
    meth = lambda k: dict(sorted(collections.Counter(r[k] or "none" for r in rows).items()))  # noqa: E731
    out = {"project": name, "built_by": BY, "coverage": coverage(rows),
           "coverage_by_speaker": {str(s): {k: v for k, v in coverage(rs).items() if k in ("recordings", "hours", "spoken_lang", "taught_year", "work", "piece", "series")}
                                   for s, rs in sorted(by_spk.items(), key=lambda x: -len(x[1]))},
           "methods": {k: meth(k) for k in ("title_method", "speaker_method", "date_method", "spoken_lang_method", "part_no_method", "same_as_method", "course_method", "event_method")},
           "subject_methods": dict(sorted(collections.Counter(f"{s.split(':')[0]}:{h}" for r in rows for s, h in r["subject_methods"].items()).items())),
           "names_without_a_speaker": dict(sorted(collections.Counter(r["speaker_name"] for r in rows if r["speaker_name"]).items())),
           "stats": dict(sorted(stats.items()))}
    shards.write_small_json(str(d / "archive_ids.json"), out)


def main(argv):
    names = argv or sorted(p.parent.parent.name for p in MONO.glob("*/data/fields_map.json"))
    W = World()
    for n in names:
        rows, series = build(n, W)
        c = coverage(rows)
        print(n, json.dumps(c, ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1:])
