"""Light links from a Drive catalog (gurari, baras) to the unified/ subject vocabulary.

Shared by gurari/scripts/build_catalog.py and baras/scripts/build_catalog.py (it belongs in
drive-sync/scripts/; it sits here because that folder was frozen while a sync ran).

Reads, never writes:
  <project>/data/unified_map.json   the hand-made map from our Hebrew labels to unified sids (below)
  ../unified/data/vocab/*.json      works, rebbes, calendar (names, parents, a work's rebbe and genre)
  ../unified/data/subjects/         every sid unified knows (the check that we invent none)
  ../unified/scripts/norm.py, subjects.py   find_year, norm, gem; piece_sid and years_in (the B3 year rule)
Stdlib only. Nothing in unified/ is changed (no bytecode is written there either).

Columns (unified's facet names, prefixed u_; several sids are joined with ';'):
  u_rebbe u_work u_section u_parsha u_cal u_year u_genre u_piece
Every sid but a piece id must exist in unified/data/subjects or unified/data/vocab; a derived sid that does
not (a year unified never saw, a chapter it has no section for) is left out and reported as a gap. Piece ids
are built with unified's own piece_sid (piece:<owner>:<year or 0>:<first three dibur words>), never checked.

unified_map.json:
  {"about": "...",
   "labels": {"<subject>|<book>": entry, "<subject>|*": entry},     # book "*" = any book of that subject
   "series": {"<series (folder) name>": entry},                      # added to its book's entry
   "files":  {"<filename stem>": entry},                             # added for one file name (any folder)
   "gaps":   [{"what": ..., "why": ...}]}                            # documented, not read by the code
  entry keys (all optional):
   sids          explicit sids (checked at load: an unknown sid fails the build)
   year_from     "book" | "series": the maamar year, unified's rule B3 (first year after ד"ה, else the first)
   piece_from    "book" | "series": a piece id from that label (Hebrew labels only, rule B6)
   piece_text    a piece id from this text instead
   perek_section sec prefix; each perek N of the row gives <prefix>:N
   volume_section sec prefix; the חלק N of the book gives <prefix>:vN
   part_ref_sections {normalized part_ref: sid}
   cal_from_date true: a Hebrew date in hebrew_date ('14 Kislev') gives cal:MM-DD
   inferred      u_ columns this entry guesses (added to inferred_fields)
   note          why
Derived after the explicit sids: parent works (works.json parent), the rebbe (most specific work's rebbe, else
rebbe_of_year(year)), the genre (most specific work's genre, walking up parents).
"""
from __future__ import annotations

import importlib.util
import json
import re
import sys
from pathlib import Path

MONO = Path(__file__).resolve().parents[2]
UNIFIED = MONO / "unified"
U_COLS = ["u_rebbe", "u_work", "u_section", "u_parsha", "u_cal", "u_year", "u_genre", "u_piece"]
PREFIX_COL = {"rebbe": "u_rebbe", "work": "u_work", "sec": "u_section", "parsha": "u_parsha", "cal": "u_cal",
              "year": "u_year", "genre": "u_genre", "piece": "u_piece"}


def _load_unified_module(name: str):
    """Import unified/scripts/<name>.py read-only: no bytecode written into unified/, and unified/scripts is put
    at the END of sys.path so drive-sync's own modules (its shards.py is a verbatim copy) keep precedence."""
    d = str(UNIFIED / "scripts")
    if d not in sys.path:
        sys.path.append(d)
    old = sys.dont_write_bytecode
    sys.dont_write_bytecode = True
    try:
        if name in sys.modules:
            return sys.modules[name]
        spec = importlib.util.spec_from_file_location(name, UNIFIED / "scripts" / f"{name}.py")
        mod = importlib.util.module_from_spec(spec)
        sys.modules[name] = mod
        spec.loader.exec_module(mod)
        return mod
    finally:
        sys.dont_write_bytecode = old


N = _load_unified_module("norm")
SUBJ = _load_unified_module("subjects")      # piece_sid, years_in, heb_num (pure functions; imports ids, norm)

HEB_NUM = r"[א-ת](?:['\"׳״]?[א-ת]){0,2}['\"׳״]?"
PEREK_RE = re.compile(r"(?<![A-Za-zא-ת])(?:perokim|perakim|perek|chapter|ch\.?|פרקים|פרק|סימן)[\s_]*"
                      r"(\d{1,3}|" + HEB_NUM + r")(?:\s*[-–]\s*(\d{1,3}|" + HEB_NUM + r"))?(?![A-Za-zא-ת\d])",
                      re.I)


def heb_or_int(tok: str) -> int | None:
    """'12' or a canonical Hebrew numeral ('יב', 'כ"ו', 'טו') -> int. Non-canonical letter runs ('זה') -> None."""
    t = N.strip_quotes(tok or "")
    if t.isdigit():
        return int(t)
    v = N.gem(t, maxlen=3)
    return v if v and SUBJ.heb_num(v) == N.unfinal(t) else None


def find_pereks(text: str) -> list[int]:
    """Chapter numbers named in text: 'Perek 3 (2). Perek 4 (1)' -> [3, 4]; 'Perokim 1-12' -> 1..12;
    'פרקים יח-כה' -> 18..25; 'סימן כו' -> [26]. 'פרקים יח ואילך' (from 18 on) names no chapter."""
    out: set[int] = set()
    u = N.unify_quotes(text or "")
    for m in PEREK_RE.finditer(u):
        if re.match(r"\s*ואילך", u[m.end():]):
            continue
        a = heb_or_int(m.group(1))
        if a is None:
            continue
        b = heb_or_int(m.group(2)) if m.group(2) else None
        out |= set(range(a, b + 1)) if b and a < b <= a + 60 else {a}
    return sorted(out)


def perek_str(nums: list[int]) -> str:
    """[7] -> '7'; [3, 4] -> '3-4'; a set with holes -> '1,3'."""
    if not nums:
        return ""
    if len(nums) > 1 and nums == list(range(nums[0], nums[-1] + 1)):
        return f"{nums[0]}-{nums[-1]}"
    return ",".join(map(str, nums))


def perek_nums(s: str) -> list[int]:
    out: list[int] = []
    for part in (s or "").split(","):
        if "-" in part:
            a, b = part.split("-")
            out += list(range(int(a), int(b) + 1))
        elif part.strip():
            out.append(int(part))
    return out


def maamar_year(text: str) -> int | None:
    """unified's title rule B3: the first year after ד"ה, else the first year in the text (norm.find_year, with
    its guards against ת"ר + word, quoted ת-words and תומ"צ)."""
    raw = N.unify_quotes(N.strip_marks(text or ""))
    dh = re.search(r"(?:^|\s)(?:ד\"ה|ד''ה)\s", raw)
    ys = (SUBJ.years_in(raw[dh.end():]) if dh else []) or SUBJ.years_in(raw)
    return ys[0] if ys else None


class Linker:
    def __init__(self, map_path: Path):
        self.map_path = Path(map_path)
        self.m = json.loads(self.map_path.read_text(encoding="utf-8"))
        voc = UNIFIED / "data" / "vocab"
        works = json.loads((voc / "works.json").read_text(encoding="utf-8"))["works"]
        self.works = {w["id"]: w for w in works}
        self.rebbes = json.loads((voc / "rebbes.json").read_text(encoding="utf-8"))["rebbes"]
        cal = json.loads((voc / "calendar.json").read_text(encoding="utf-8"))
        self.month_num = {}
        for mo in cal["months"]:
            for a in [mo["he"], mo["en"]] + mo["aliases"]:
                self.month_num.setdefault(N.norm(a), mo["num"])
        self.known = self._known_sids(cal)
        self.gaps: dict[str, set] = {}
        self.unmapped: set = set()
        for where in ("labels", "series", "files"):
            for k, e in self.m.get(where, {}).items():
                bad = [s for s in e.get("sids", []) + list(e.get("part_ref_sections", {}).values())
                       if s not in self.known]
                if bad:
                    raise SystemExit(f"{self.map_path}: {where}[{k}]: sids not in unified's vocab: {bad}")
                for s in e.get("sids", []):
                    if s.split(":", 1)[0] not in PREFIX_COL:
                        raise SystemExit(f"{self.map_path}: {where}[{k}]: no u_ column for {s}")

    def _known_sids(self, cal: dict) -> set:
        d = UNIFIED / "data" / "subjects"
        man = json.loads((d / "manifest.json").read_text(encoding="utf-8"))
        known = set()
        for sh in man["shards"]:
            with (d / sh["file"]).open(encoding="utf-8") as fh:
                known |= {json.loads(line)["sid"] for line in fh if line.strip()}
        known |= {f"work:{w}" for w in self.works} | {f"rebbe:{r['id']}" for r in self.rebbes}
        known |= {("cal:" + x["date"]) if x["date"] else f"cal:{x['id']}" for x in cal["days"]}
        return known

    # ---- vocab helpers
    def parent_work(self, wid: str) -> str | None:
        w = self.works.get(wid)
        return w.get("parent") if w else (wid.split("/")[0] if "/" in wid else None)

    def rebbe_of_year(self, y: int | None) -> str | None:
        if y is None:
            return None
        for r in self.rebbes:
            if r["years"] and r["years"][0] <= y <= r["years"][1]:
                return r["id"]
        return "rebbe" if y > 5710 else None

    def gap(self, sid: str, why: str) -> None:
        self.gaps.setdefault(sid, set()).add(why)

    def cal_of_date(self, hebrew_date: str) -> str | None:
        m = re.match(r"\s*(\d{1,2})(?:st|nd|rd|th)?\s+(.+?)(?:\s+5\d{3})?\s*$", hebrew_date or "")
        if not m:
            return None
        num = self.month_num.get(N.norm(m.group(2)))
        return f"cal:{num:02d}-{int(m.group(1)):02d}" if num else None

    # ---- the facets of one row
    def entries(self, row: dict, file_level: bool) -> list[dict]:
        subj, book = row.get("subject") or "", row.get("book") or ""
        lab = self.m.get("labels", {})
        e = lab.get(f"{subj}|{book}") or lab.get(f"{subj}|*")
        if e is None:
            self.unmapped.add(f"{subj}|{book}")
            return []
        out = [e]
        if row.get("series") in self.m.get("series", {}):
            out.append(self.m["series"][row["series"]])
        if file_level:
            stem = (row.get("filename") or "").rsplit(".", 1)[0]
            if stem in self.m.get("files", {}):
                out.append(self.m["files"][stem])
        return out

    def facets(self, row: dict, file_level: bool = True) -> tuple[dict, list[str]]:
        """-> ({u_col: 'sid;sid'}, [u_ columns this row's map entries mark as inferred])."""
        es = self.entries(row, file_level)
        f: dict[str, list[str]] = {c: [] for c in U_COLS}
        inferred: list[str] = []

        def add(sid: str, why: str = "") -> None:
            if not sid.startswith("piece:") and sid not in self.known:
                self.gap(sid, why or "derived")
                return
            col = PREFIX_COL[sid.split(":", 1)[0]]
            if sid not in f[col]:
                f[col].append(sid)

        def opt(k):   # the last entry (series/file) that sets k wins over the label entry
            v = None
            for e in es:
                if k in e:
                    v = e[k]
            return v

        for e in es:
            for s in e.get("sids", []):
                add(s)
            inferred += [c for c in e.get("inferred", []) if c not in inferred]
        if not es:
            return {c: "" for c in U_COLS}, []
        # works: add parents, parent first
        ws = list(f["u_work"])
        for w in ws:
            p = self.parent_work(w.split(":", 1)[1])
            while p:
                if f"work:{p}" not in f["u_work"]:
                    f["u_work"].insert(0, f"work:{p}")
                p = self.parent_work(p)
        leaf = [w.split(":", 1)[1] for w in f["u_work"]
                if not any(o != w and o.startswith(w + "/") for o in f["u_work"])]
        # year (maamar year from a label), piece
        year = None
        src = opt("year_from")
        if src:
            year = maamar_year(row.get(src) or "")
            if year:
                add(f"year:{year}", f"year of {row.get(src)!r}")
        ptext = opt("piece_text")
        psrc = opt("piece_from")
        if not ptext and psrc:
            ptext = re.sub(r"^\d+\.\s*", "", row.get(psrc) or "")
        if ptext and SUBJ.is_heb(ptext):           # rule B6: an English label gets no piece id
            y = year or maamar_year(ptext)
            owner = self.rebbe_of_year(y) if y else (leaf[0] if len(leaf) == 1 else None)
            if owner:
                add(SUBJ.piece_sid(owner, y, ptext))
        # rebbe: explicit, else the most specific work's author, else the rebbe of the maamar year
        if not f["u_rebbe"]:
            r = None
            for w in leaf:
                x = w
                while x and not r:
                    r = (self.works.get(x) or {}).get("rebbe")
                    x = self.parent_work(x)
            r = r or self.rebbe_of_year(year)
            if r:
                add(f"rebbe:{r}")
        # genre: explicit, else the most specific work's genre (walking up)
        if not f["u_genre"]:
            for w in leaf:
                x, g = w, None
                while x and not g:
                    g = (self.works.get(x) or {}).get("genre")
                    x = self.parent_work(x)
                if g:
                    add(f"genre:{g}")
        # sections
        pre = opt("perek_section")
        if pre:
            for n in perek_nums(row.get("perek") or ""):
                add(f"{pre}:{n}", f"perek {n} of {row.get('book')}")
        pre = opt("volume_section")
        if pre:
            m = re.search(r"חלק\s+(\S+)", row.get("book") or "")
            v = heb_or_int(m.group(1)) if m else None
            if v:
                add(f"{pre}:v{v}", f"volume of {row.get('book')!r}")
        if file_level:
            prs = opt("part_ref_sections") or {}
            s = prs.get(N.norm(row.get("part_ref") or ""))
            if s:
                add(s)
            if opt("cal_from_date"):
                c = self.cal_of_date(row.get("hebrew_date") or "")
                if c:
                    add(c, f"date {row.get('hebrew_date')!r}")
        sec_key = lambda s: [(0, int(p), "") if p.isdigit() else (1, 0, p) for p in re.split(r"(\d+)", s) if p]
        f["u_section"].sort(key=sec_key)
        out = {c: ";".join(v) for c, v in f.items()}
        for c, v in out.items():     # the promise: no invented sid
            assert all(s.startswith("piece:") or s in self.known for s in v.split(";") if s), (c, v)
        return out, [c for c in inferred if out.get(c)]

    def report(self) -> list[str]:
        lines = [f"unified map: no entry for (subject|book) {k!r}" for k in sorted(self.unmapped)]
        lines += [f"unified gap: {s} not in unified's vocab ({'; '.join(sorted(w))})" for s, w in sorted(self.gaps.items())]
        return lines


# ---------------------------------------------------------------- taught dates in names
HEB_MONTHS = ["Tishrei", "Tishrey", "Cheshvan", "Marcheshvan", "Kislev", "Teves", "Tevet", "Shvat", "Shevat",
              "Adar", "Adar I", "Adar II", "Nissan", "Nisan", "Iyar", "Sivan", "Tammuz", "Tamuz", "Av",
              "Menachem Av", "Elul"]
HEB_DATE = re.compile(r"\b(\d{1,2}(?:st|nd|rd|th)?\s+(?:" + "|".join(sorted(HEB_MONTHS, key=len, reverse=True))
                      + r")(?:\s+57\d\d)?)\b", re.I)


def bracket_year(text: str) -> int | None:
    """A year that is the whole content of a bracket: '(5779)', '(תש"פ)', '(ה'תשפ"ד)', "(תשפ''ו)", 5700 or later.
    Anything else in brackets ('(Perek 7 (2))', '(1-3)', '(ת"ר)', a quoted word) is not a year."""
    for m in re.finditer(r"\(([^()]*)\)", N.unify_quotes(text or "")):
        c = m.group(1).strip()
        if re.fullmatch(r"57\d\d", c):
            return int(c)
        if re.fullmatch(r"(?:ה')?[א-ת]+\"[א-ת]", c):
            y = N.find_year(c)
            if y and y >= 5700:       # a class taught in our time; '(ת"ר)' is not a teaching year
                return y
    return None
