"""<project>/data/audio/files + fields_map.json -> <project>/data/archive_ids/, series/, pieces/, archive_ids.json: the
archive's fields for every recording copied from a teacher's Drive (sync.json `audio_mode` copy), so the sites read
fields and never a path.

    python3 -I drive-sync/scripts/source_fields.py mayonei [klyne ...]     (no name: every copied Drive with a map)

A Drive says what a file is in its folders and file name only, so every subject here is derived from text (AGENTS.md "Data
first"). Two ways, each recorded beside the value:
  folder_map        a hand-made rule of <project>/data/fields_map.json, written after reading the folder
  a parser          unified's title rules, dates, hemshech and maamar placing, by way of chasidut's archive_rules.py and
                    archive_place.py: the same rules every other source goes through
The columns, methods and counts: ../docs/source-fields.md. Tests: test_source_fields.py.

fields_map.json rule keys (`re` searches the path, with its quote marks unified):
  speaker (unified id) | sids, drop | lang (he, yi, en) | place, place_he, place_method
  maamar     the maamar's opening words, placed on unified's pieces by the row's work, or its Rebbe and year
  hemshech   the opening words of the hemshech maamar
  perek      a work whose chapter the name gives ('פרק ל"ט'); perek_first: the name itself is the chapter ('יז 2')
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
import archive_place as AP  # noqa: E402
import unified_link as UL  # noqa: E402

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
BARE = re.compile(r"^[\s\d().,_\-–]*(?:(?:שיעור|שיוער|מס'|חלק|פרק|עמוד|מאמר|אות|התוועדות|שמע|shiur|part|perek|page|tanya|audio|vorc|vn|zusha?e?|os|cont|end|"
                  r"intro|middle|in sefer|m|b|nissan|nisan|of|test review|al ken r|d m|a|c)|[א-ת]{1,3}['\"]?[א-ת]?'?(?![א-ת])|[\s\d().,'\"~_\-–&/])*$", re.I)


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

    def find(self, text):
        t, got = name_key(text), []
        for rx, n in self.rx:
            got += [(m.start(), m.end(), n) for m in rx.finditer(t)]
        got.sort(key=lambda g: (g[0], -(g[1] - g[0])))
        out, end = [], -1
        for a, b, n in got:
            if a >= end:
                end = b
                if n not in out:
                    out.append(n)
        return out


def class_date(texts):
    """(year, month, day, where) a class was given: the first text (file name first, then folders from the inside) that states a day
    with a year after 5752, else the first with such a year; a day with no year takes the year of an outer folder.
    `where`: 'file' or 'folder'. Months are unified dates.py's."""
    D = CR.unified().D
    day = year = None
    for i, t in enumerate(texts):
        where = "file" if i == 0 else "folder"
        t = EN_DATE.sub(lambda m: f'{D_heb(int(m[1]))} {EN_MONTHS[m[2].lower()]} {year_he(int(m[3]))}', t)
        late = D.late_dates(t)
        full = next(((y, m, d) for y, m, d in late if m and d), None)
        if full:
            return (*full, where)
        if year is None:
            y = late[0][0] if late else None
            m = LATIN_YEAR.search(t)
            y = y or (int(m[1]) if m else None)
            if y is None:
                s = SHORT_YEAR.search(t)
                y = CR.bare_year(("תש" if not s[0].startswith("ש") else "ת") + s[0].replace('"', "")) if s else None
            if y is None:
                b = [v for _k, v in CR.bare_years(re.sub(r"[()\[\],\-_|.]", " ", t)) if v > CR.LATE_YEAR]
                y = b[-1] if b else None
            if y:
                year = (y, where)
        if day is None:
            days = [s for s in CR.title_sids(t) if re.fullmatch(r"cal:\d\d-\d\d", s)]
            if len(days) == 1:
                day = days[0]
    if not year:
        return None, None, None, None
    if day:     # a day in the file name, its year on the folder: the same as if one text said both
        name = {v: k for k, v in EN_ORDER.items()}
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
    m = re.search(r"(?:שיעור|שיוער|ש'עור)\s*(?:מס'\s*)?(\d{1,3}|[א-ת]{1,2}(?:\"[א-ת])?)'?(?![א-ת\d])|(?:shiur|part)\s*#?(\d{1,3})(?!\d)", t, re.I)
    if m:
        n = UL.heb_or_int(m[1] or m[2])
        if n and n < 200:
            return n, "title_part_word"
    bare = re.sub(r"\([^)]*\)|\[[^\]]*\]", " ", t).strip()
    m = re.search(r"(?<![\d\-/])0*(\d{1,3})\s*(?:$|- (?=(?:R'|הרב)))", bare) or re.match(r"0*(\d{1,3})(?![\d\-/]|\s*(?:page|\d))", bare) or re.search(r"\((\d{1,3})\)", t)
    if m and 0 < int(m[1]) < 500:
        return int(m[1]), "title_number"
    return None, ""


def clean(seg):
    """A folder or file name as a title: no extension, no channel tail, '' and _ as quote marks where they stand for them."""
    s = tidy(MEDIA.sub("", seg.strip()))
    s = re.sub(r"(?<=[א-ת])_(?=[א-ת])", '"', s)
    s = re.sub(r"\s*[|•]\s*", " - ", s)
    s = re.sub(r"\s*-?\s*מעייני ישראל(?=\s|$|')", " ", s) if len(s) > 25 else s
    return re.sub(r"\s+", " ", s).strip(" -–")


def natural(s):
    return [int(x) if x.isdigit() else x for x in re.split(r"(\d+)", s)]


def same_as(row):
    """(src, id, tier, method, longer): the archive's recording the audio check found in this one. `longer`: all of it is here and more
    (tier A, and this one is the main recording: owner, 2026-12-22). partial and unclear say only 'look' (tier B)."""
    v = row["match_verdict"]
    if v not in ("longer", "partial", "unclear") or not row["same_as"]:
        return "", None, "", "", False
    src, _, i = row["same_as"].rpartition(":") if "/drive:" not in row["same_as"] else ("drive", "", "")
    if src == "drive":
        proj, _, did = row["same_as"].partition("/drive:")
        src, i = proj, shards_key(did)
    src = SRC_OF.get(src, src)
    if not str(i).isdigit():
        return "", None, "", "", False
    return src, int(i), "A" if v == "longer" else "B", f"audio_{v}", v == "longer"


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
        for r in shards.read_shards(str(UDATA / "recordings")):
            if r.get("piece_sid") and r.get("speaker_id") is not None:
                sp[r["speaker_id"]][r["piece_sid"]] += 1
        vocab = json.loads((UDATA / "vocab" / "hemshechim.json").read_text(encoding="utf-8"))
        self.new_placer = lambda: AP.Placer(self.U, self.subject_rows, pieces, set(self.known), dict(self.parent), vocab, sp)
        works = json.loads((UDATA / "vocab" / "works.json").read_text(encoding="utf-8"))["works"]
        self.works = {w["id"]: w for w in works}
        self.speakers = {r["speaker_id"]: r for r in shards.read_shards(str(UDATA / "speakers"))}
        self.new = {}
        for r in self.speakers.values():
            for x in r.get("source_ids") or []:
                if x.startswith("drives:"):
                    self.new[int(x[7:])] = r["speaker_id"]
        self.new_names = {n["new_speaker"]: "הרב " + n["name_he"] for n in json.loads((MONO / "drive-sync/data/new_speakers.json").read_text(encoding="utf-8"))}
        self.teachers = Teachers(json.loads((MONO / "drive-sync/data/teachers.json").read_text(encoding="utf-8")))
        self.courses = shards.read_shards(str(UDATA / "courses"))


def load_map(path, W):
    rules = json.loads(path.read_text(encoding="utf-8"))["rules"]
    bad = [f'{r["re"]}: {s}' for r in rules for s in r.get("sids", []) + r.get("drop", []) if s not in W.known]
    bad += [f'{r["re"]}: speaker {r["speaker"]}' for r in rules if "speaker" in r and r["speaker"] not in W.speakers]
    if bad:
        raise SystemExit(f"{path}:\n  " + "\n  ".join(bad))
    return [(re.compile(r["re"]), r) for r in rules]


def speaker_of(W, segs, mapped):
    """(unified id, method, name shown when there is no id): the file name's teacher, else the nearest folder's that names one, else the map's.
    Two teachers in one name: nobody (`speaker_name` gives both)."""
    for i, s in enumerate(segs):
        got = W.teachers.find(s)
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
        if s in placer.known and s.split(":", 1)[0] in FACET and s not in sm:
            sm[s] = how
    for s in m["sids"]:
        add(s, "folder_map")
    leaf = segs[0]
    have = {FACET[s.split(":", 1)[0]] for s in sm}
    works = [s[5:] for s in sm if s.startswith("work:")]
    if m.get("perek"):
        text = leaf + " " + (segs[1] if len(segs) > 1 else "")
        text = re.sub(r"(?i)(perek \d+)[a-z]\b", r"\1", tidy(text))
        nums = UL.find_pereks(tidy(re.sub(r"(?i)(perek \d+)[a-z]\b", r"\1", leaf))) or UL.find_pereks(text)
        if m.get("perek_first"):
            nums = [n for n in (UL.heb_or_int(x) for x in re.findall(r"(?<![א-ת])[א-ת]{1,2}(?![א-ת])", MEDIA.sub("", leaf))) if n]
        for n in nums:
            add(f"sec:{m['perek']}:{n}", "title_chapter")
    farb = "genre:farbrengen" in sm
    for i, text in enumerate(segs[:2]):
        for s in CR.title_sids(tidy(MEDIA.sub("", text))):
            f = FACET[s.split(":", 1)[0]]
            if f in have or f in ("year", "work", "section") and (works or have & {"year"}):
                continue
            if f == "cal" and (works or "genre:maamar" in sm or EN_DATE.search(text)):
                continue                       # the day a class was given, or a word of the maamar: not what it is about
            if f == "parsha" and (farb or works):
                continue
            add(s, "title_classifier")
    for w in ("torah_or", "likkutei_torah"):        # the section the title's parsha is, where the map names none
        if f"work:{w}" in sm and not any(s.startswith(f"sec:{w}:") for s in sm):
            for x in {x for t in segs[:2] for x in U.c.parsha_of(re.sub(r".*?פרשת\s+", "", tidy(t)).split("[")[0].split(" - ")[0].strip()) or []}:
                add(f"sec:{w}:{x}", "title_parsha_section")
    pick = lambda p: sorted(s for s in sm if s.startswith(p))  # noqa: E731
    # the maamar: the hemshech's, else the words the map or the title's ד"ה gives
    hem = None
    dh = next((x for x in (AP_dibur(t) for t in segs[:2]) if x), "")
    if any(placer.H.of_work([w])for w in pick("work:")):
        for text in filter(None, (m.get("hemshech"), dh, *(HEM_EN(t) for t in segs[:1]))):
            got = placer.hemshech(text, pick("work:"))
            if got and (hem is None or got[1]):
                hem = got
            if hem and hem[1]:
                break
        if hem and hem[1]:
            for s0, m0 in placer.hemshech_sids(hem[0], hem[1]):
                if not (s0.startswith("piece:") and pick("piece:")):
                    add(s0, m0)
        hem = {"hemshech": hem[0], "maamar": hem[1], "method": hem[2]} if hem else None
    elif "genre:maamar" in sm:
        for text, how in ((m.get("maamar"), "folder_map"), (dh, "dibur_title")):
            if not text:
                continue
            got, drop = placer.dibur(key, f'ד"ה {text}', "", pick("work:"), pick("sec:"), pick("rebbe:"), pick("year:"), speaker=spk)
            for s0 in drop:
                sm.pop(s0, None)
            for s0, m0 in got:
                add(s0, m0)
            if pick("piece:"):
                stats["piece_" + sm[pick("piece:")[0]]] += 1
                break
        else:
            stats["maamar_not_placed"] += 1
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
    for s in pick("sec:"):
        p = W.parent.get(s)
        while p and p.startswith("sec:"):
            add(p, "section_parent")
            p = W.parent.get(p)
    return sm, hem


HEM_NAMES = {"toldos": 'ואלה תולדות יצחק'}


def HEM_EN(text):
    """The Hebrew opening of a hemshech maamar an English file name gives ('163 - V'Eileh Toldos 5673'), by data/hemshech_names.json."""
    t = re.sub(r"[^a-z]+", " ", MEDIA.sub("", text).lower()).strip()
    for rx, he in _HEM:
        if rx.search(t):
            return he
    return ""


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


def build(name, W):
    proj = MONO / name
    rules = load_map(proj / "data/fields_map.json", W)
    files = [r for r in shards.read_shards(str(proj / "data/audio/files")) if r["status"] == "uploaded"]
    items = {r["key"]: r for r in shards.read_shards(str(proj / "data/items"))}
    placer, stats, rows, hems = W.new_placer(), collections.Counter(), [], []
    for f in sorted(files, key=lambda r: r["key"]):
        path = tidy(f["drive_path"])
        raw = path.split("/")
        segs = [s for s in raw[::-1]]
        m = {"sids": []}
        for rx, r in rules:
            if rx.search(path):
                m["sids"] = [s for s in m["sids"] if s not in r.get("drop", [])] + [s for s in r.get("sids", []) if s not in m["sids"]]
                m.update({k: v for k, v in r.items() if k not in ("re", "sids", "drop")})
        spk, spk_how, spk_name = speaker_of(W, segs, m.get("speaker"))
        sm, hem = subjects_of(W, placer, f["key"], segs, m, spk, stats)
        if hem:
            hems.append({"key": f["key"], **hem})
        stem = clean(segs[0])
        label = folder_label(segs)
        title, thow = (f"{label}: {stem}", "folder_and_file") if BARE.match(stem) and label else (stem, "file_name")
        y, mo, d, where = class_date([MEDIA.sub("", s) for s in segs])
        ceiling = (items.get(f["key"], {}).get("modified") or "")[:10] or None
        g = W.U.D.to_gregorian(y, mo, d) if mo else None
        if y and ceiling and W.U.D.new_year(y) > datetime.date.fromisoformat(ceiling).toordinal() + 30:
            stats["date_after_file"] += 1       # the file was stored before that year began: the year is of something else
            y = mo = d = g = None
        lang, lhow = next(((c, "title_word") for c, rx in LANG_WORD if rx.search(tidy(segs[0]))), (m.get("lang"), "folder_map" if m.get("lang") else ""))
        part, phow = parts_of(MEDIA.sub("", segs[0]))
        src, sid, tier, how, longer = same_as(f)
        q = ["stub"] if (f["duration_s"] or 0) < STUB_S else []
        row = {"key": f["key"], "drive_id": f["drive_id"], "path": f["drive_path"], "title": title, "title_method": thow,
               "unified_speaker_id": spk, "speaker_method": spk_how, "speaker_name": spk_name}
        for fc in FACETS:
            row[fc] = [s for s in sm if FACET[s.split(":", 1)[0]] == fc]
        row.update({
            "subject_methods": sm, "place": m.get("place") or "", "place_he": m.get("place_he") or "",
            "place_method": (m.get("place_method") or "folder_map") if m.get("place") else "",
            "folder": "/".join(raw[:-1]), "series_key": "", "series_method": "", "series_pos": None, "part_no": part, "part_no_method": phow,
            "taught_year": y, "recorded_date": g.isoformat() if g else None,
            "recorded_cal": None, "date_precision": "day" if g else "hebrew_year" if y else None,
            "date_method": f"drive_{where}_name" if y else "", "date_ceiling": ceiling, "date_ceiling_method": "source_file_date" if ceiling else "",
            "spoken_lang": lang, "spoken_lang_method": lhow, "duration_s": round(f["duration_s"]), "quality": q, "audio_status": "ok",
            "audio_url": f["public_url"], "audio_url_method": "r2_upload", "audio_bytes": f["output_size_bytes"], "audio_mime": f["content_type"],
            "same_as_src": src, "same_as_id": sid, "same_as_method": how, "same_as_tier": tier,
            "same_as_score": f["match_score"] if src else None, "main_method": "audio_longer" if longer else "", "extra_s": f["extra_s"] if longer else None,
            "pass_key": "", "pass_year": None, "pass_pos": None, "pass_method": "", "pass_work": "", "pass_cycle": "",
            "course": None, "course_key": "", "course_method": "", "course_join": "", "course_name": "", "event_key": "", "event_method": "",
        })
        if g:
            md = [s for s in CR.title_sids(f'{D_heb(d)} {month_word(W, y, mo)}') if re.fullmatch(r"cal:\d\d-\d\d", s)]
            row["recorded_cal"] = md[0] if md else None
            if row["recorded_cal"] and row["genre"] == ["genre:farbrengen"] and not any(re.fullmatch(r"cal:\d\d-\d\d", c) for c in row["cal"]):
                row["cal"].append(row["recorded_cal"])
                sm[row["recorded_cal"]] = "class_day"
        rows.append(row)
    ren = placer.canonical_sids()
    for r in rows:
        r["piece"] = [ren.get(s, s) for s in r["piece"]]
        r["subject_methods"] = {ren.get(s, s): v for s, v in r["subject_methods"].items()}
    series = series_of(name, rows, W, stats)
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
    minted = placer.minted_rows()
    by_sk = {s["series_key"]: s for s in series}
    CA.courses_of(rows, W.subject_rows, W.courses, stats, {p["sid"]: p["label_he"] for p in minted},
                  key_of=lambda r, parent: course_key(r, parent, by_sk), name_of=lambda r, ck, how: by_sk[r["series_key"]]["name"])
    write(name, rows, series, minted, hems, stats)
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


def series_of(name, rows, W, stats):
    """A series is a folder's files by one teacher (`folder_speaker`), in order: chapter, part, class day, file name. A folder with one
    file by a teacher is no series. A farbrengen folder that is a year of evenings is none either: its parts share an event."""
    groups = collections.defaultdict(list)
    for r in rows:
        if r["unified_speaker_id"] is not None and r["folder"]:
            groups[(r["folder"], r["unified_speaker_id"])].append(r)
    ord_ = {r["sid"]: r.get("ord") or 0 for r in W.subject_rows}
    out = []
    for (folder, spk), mem in groups.items():
        last = folder.split("/")[-1]
        if len(mem) < 2 or last in ("התוועדויות", "1", "באידיש", "בעברית") or re.fullmatch(r"תשפ\"?.", last):
            continue
        skey = f"{CA.IDS.hash_key(name + '|' + folder + '|' + str(spk)):x}"
        mem.sort(key=lambda r: (min([ord_.get(s, 0) for s in r["section"]] or [0]) if any(m == "title_chapter" for m in r["subject_methods"].values()) else 0,
                                r["part_no"] or 0, r["recorded_date"] or "", natural(r["path"])) if True else 0)
        for i, r in enumerate(mem, 1):
            r["series_key"], r["series_method"], r["series_pos"] = skey, "folder_speaker", i
        sids = sorted(set.intersection(*[set(r["subject_methods"]) for r in mem]))
        segs = folder.split("/")[::-1]
        label = folder_label(["", *segs]) or clean(segs[0])
        less = re.sub(r"\s*-?\s*(הרב|ר'|Rabbi|R')\s+[^/]*$", "", label).strip(" -")
        shape = "occasion" if "genre:farbrengen" in sids else "section" if any(s.startswith("piece:") for s in sids) else "course" if any(s.startswith("work:") for s in sids) else "collection"
        out.append({"key": CA.IDS.hash_key(f"{name}-series|{skey}"), "series_key": skey, "name": less or label, "name_method": "drive_folder",
                    "folder": folder, "speaker_id": spk, "sids": sids, "members": len(mem), "hours": round(sum(r["duration_s"] for r in mem) / 3600, 1),
                    "shape": shape, "shape_method": "folder_subjects", "work": CA.deepest_work(sids), "lang": None, "lang_method": ""})
    # one folder name twice ('ד"ה אחת שאלתי' in three cities): the place, else the outer folder, tells them apart
    seen = collections.defaultdict(list)
    for s in out:
        seen[(s["name"], s["speaker_id"])].append(s)
    place = {r["series_key"]: r["place_he"] for r in rows if r["series_key"]}
    for ss in seen.values():
        if len(ss) > 1:
            for s in ss:
                outer = clean(s["folder"].split("/")[-2]) if "/" in s["folder"] else ""
                s["name"] += f" ({place.get(s['series_key']) or outer})"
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


def coverage(rows):
    h = lambda rs: round(sum(r["duration_s"] for r in rs) / 3600, 1)  # noqa: E731
    tests = {"speaker": lambda r: r["unified_speaker_id"], "spoken_lang": lambda r: r["spoken_lang"], "taught_year": lambda r: r["taught_year"],
             "class_day": lambda r: r["recorded_date"], "work": lambda r: r["work"], "section": lambda r: r["section"], "piece": lambda r: r["piece"],
             "subject_any": lambda r: r["subject_methods"], "series": lambda r: r["series_key"], "part": lambda r: r["part_no"], "genre": lambda r: r["genre"],
             "event_of_farbrengens": lambda r: r["event_key"], "place": lambda r: r["place"], "audio": lambda r: r["audio_url"]}
    return {"recordings": len(rows), "hours": h(rows), **{k: [len(g), h(g)] for k, t in tests.items() for g in [[r for r in rows if t(r)]]}}


def write(name, rows, series, minted, hems, stats):
    d = MONO / name / "data"
    for r in rows:
        r.pop("path", None)
    for p in minted:
        p["key"] = CA.IDS.hash_key(p["sid"])
        p["items"] = len(p["items"]) if isinstance(p["items"], (list, set)) else p["items"]
    for sub, rs, key in (("archive_ids", rows, "key"), ("series", series, "key"), ("pieces", [{"key": p.pop("key"), **p} for p in sorted(minted, key=lambda p: p["key"])], "key"),
                         ("hemshech_maamarim", hems, "key")):
        if rs or (d / sub).exists():
            shards.write_shards(str(d / sub), rs, key, shard_rows=200, built_by=BY)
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
