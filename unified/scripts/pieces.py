"""Stage `pieces` (pipeline d1-6): which maamar (piece) each recording studies, and one piece per maamar across
both sites. The findings, counts and examples are in ../docs/maamarim.md; the columns in ../data/README.md.

Before this stage a recording's piece was the piece of its HM folder's label (HM) or of its own title (otzer),
with three faults: an HM folder holding several maamarim gave every item the first one; niggun albums, story
shelves, sicha excerpts and farbrengen dates became pieces (`piece:none:...`); and one maamar had a piece per
site (`piece:hemshech_samach_vav:0:החודש_הזה` on HM, `piece:rashab:5666:החודש` on otzer). The rules here fix
each, in this order. They are text rules (titles and folder labels are the only source of a maamar's name)
and each records its method.

1. Which HM folder labels name a piece (`not_a_piece`, called by the subjects stage where it types a leaf
   category). A leaf label is a piece only when it has an owner (a rebbe or work), it is not a speaker's series
   label (`... - Series #2`) or a run of numbered divisions (`כמה פרקים`, `מאמר א - מאמר כח`, `אות א`), and
   its path is a maamar path: `genre:maamar` on the path; or no niggun, story, farbrengen, yechidus or
   daily-study genre and either an owning work or the Rebbe's recorded voice without `genre:sicha`
   (`קול רבינו / תמוז / אדם לעמל יולד - יג' תמוז תשי"ט`). Otherwise the category is typed `title` (a folder named by its content) and
   mints no piece. Reasons are counted in summary.json (`pieces_not_minted_<reason>`).

2. The piece of each HM recording (`item_piece`), first match wins (recordings `piece_method`):
     hemshech        the recording is in Hemshech Samach-Vav or Ayin-Beis and `hemshech.py` placed it from its
                     own title (methods opening, opening_other_year, title): the maamar's piece
     hm_title        its folder holds several maamarim (two or more distinct openings among its items'
                     titles, or a label that names two maamarim, `החודש הזה - אדם כי יקריב`) and its own title
                     opens with a maamar the folder label does not: a piece from the title, with the
                     folder's owner and year (the title's year if it has one)
     hm_lehavin      (d1-7, owner decision 2) its folder is named for a להבין and its title names the maamar
                     the להבין follows: the להבין's own piece, `<owner>:0:להבין_<word>_<that maamar's first word>`
     hm_label        its folder's piece: the title agrees with the label, or says nothing either way in a
                     folder of one maamar
     folder_ambiguous  piece null: the folder holds several maamarim and the title names none (`#3`)
     title           no piece folder; the title has a ד"ה and the path an owner (subjects stage)
   An item in several piece folders takes the nearest one whose label agrees with its title, else the first.

3. otzer classes keep the subjects stage's piece (from the title's ד"ה) and its match against HM
   (`dibur_year`, `dibur_only`, `none`, as before d1-6); a recording of a hemshech placed from its title
   takes the maamar's piece (`hemshech`), as in 2.

4. One piece per maamar (`pieces/`, `piece_sid` of recordings). Every sid a recording's evidence names (its
   `piece_raw_sid`) is joined to the others that name the same maamar, and the group takes one canonical sid:
     vocab       sids listed together for one maamar in data/vocab/hemshechim.json (`pieces`), plus that
                 maamar's own sid `piece:<hemshech work>:0:<its first words>`
     otzer_hm    an otzer class's piece and the one HM piece it matched (`dibur_year`)
     same_words  the same opening words (spelling skeleton) of the same rebbe, with compatible owners and years:
                 the same owner, or a work and its rebbe; the same year, or an undated work's piece and a
                 dated one whose year the work's recordings carry
     prefix      one sid's words open the other's (two words or more, or one word when only one piece of that
                 rebbe and year starts with it), and only one group fits
   A join never merges two hemshech maamarim. The canonical sid is the maamar's own sid (vocab), else one an HM
   recording carries, else one owned by a work, else the one with the most recordings, then the smallest.
   A piece exists (in subjects/ and pieces/) only when a recording carries it.

5. (pipeline d1-8) Year sections: a work printed one volume per year per Rebbe (vocab/works.json `year_series`:
   Sefer HaMaamarim) gets `sec:<work>:<rebbe>` and `sec:<work>:<rebbe>:<year>` subject rows; its pieces with a year
   hang under the year, and recordings get the section with `section_method` (`piece`, `work_year`) through
   ctx.state['pieces.year_sections'] (`year_sections`; ../docs/maamarim.md "Sefer HaMaamarim by year").

Emits: pieces/ (key = the subjects key of the sid); re-emits subjects/ (piece rows rebuilt from the groups:
labels, aliases, parent = the canonical sid's owner, counts) and subject_sources/ (piece sids made canonical; a folder's
sid no recording carries is dropped). ctx.state: pieces.of_rid {rid: (piece_sid, raw_sid, method)}.
Self-tests: python3 -I scripts/pieces.py
"""
import collections
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ids  # noqa: E402
import norm as N  # noqa: E402

# overrides/pieces.json: key a piece sid, decision the sids that name the same maamar, where the word rules (rule 4)
# cannot tell (several maamarim of one opening in one section: Likkutei Torah's three ששת ימים); joined with method
# `owner_join`. A sid no recording or subject carries fails the build (missing); a join the rules already made is stale.
# Or (2026-12-22) the decision is an object, `{"rids": [...], "label_he": "..."}`: the recordings listed study the
# key's maamar, whatever their folder or title gave (`piece_method` `split`), and `label_he` (optional) is its label
# (`label_method` `override`). For two maamarim the same words open: each gets its own sid, which word joins then
# leave alone. `ext` (`["chabadorg:3140534"]`, ext_maamarim src:ext_id) names the external lists' entries for
# the piece, where its words fit a wrong one or its lists give two years (ext_sources.py). Any one of the three may stand alone.
# Or (2026-12-24) `{"rids": [...], "method": "transcript"}`: the recordings' transcripts read the key's maamar and not
# the one the catalog names (`piece_method` `transcript`). `piece_raw_sid` stays the catalog's, so both can be read.
# With it, both optional: `retitle` pairs of [the words of the title that name the wrong maamar, the right ones] (recordings
# `title`, with recording_facts `title_method` `transcript` and `source_title`; a title without the words fails the
# build) and `facets` {"section": [...], "parsha": [...], "cal": [...]}, which replace the recordings' (another
# parsha's or festival's maamar).
# A list may hold both kinds, sids and objects: a piece that is joined and has recordings refiled to it, or two groups of
# recordings with another `retitle` each (a key is decided once in the file).
# Or (2026-12-28) the key is a section (`sec:tanya/likkutei_amarim:31`) and the decision one or more objects of `rids`,
# `method` `transcript` and maybe `retitle`: the recordings' transcripts read that section (a chapter of Tanya), and not
# the one of the same work the source names. The rows get it in `section` (`section_method` `transcript`), and
# data/sections_refiled.json keeps the source's. HM and otzer alike.
OVERRIDES = ('pieces',)
PREFIX = {'section': 'sec:', 'parsha': 'parsha:', 'cal': 'cal:'}


def retitle(title, rt, must=False):
    """A title with a refiled recording's `retitle` applied, as is without one. `must`: the words have to be there."""
    for old, new in rt or ():
        if must and title.count(old) != 1:
            raise ValueError(f'overrides/pieces.json: retitle {old!r} is not once in the title {title!r}')
        title = title.replace(old, new)
    return title


def class_retitle(ctx, rids):
    """The one `retitle` all these recordings have, else None: their class or series is then renamed too."""
    x = [(ctx.state['pieces.refiled'].get(i) or {}).get('retitle') for i in rids]
    return x[0] if x and all(v == x[0] for v in x) else None


def decision_parts(dec):
    """A decision's (sids that name the same maamar, objects), whichever way it is written."""
    xs = [dec] if isinstance(dec, dict) else dec
    return [x for x in xs if not isinstance(x, dict)], [x for x in xs if isinstance(x, dict)]


def validate_override(ctx, name, d):
    if isinstance(d['key'], str) and re.fullmatch(r'sec:[^:\s]+:\S+', d['key']):
        joins, objects = decision_parts(d['decision']) if isinstance(d['decision'], (dict, list)) else ([1], [])
        if joins or not objects or any(set(x) - {'rids', 'method', 'retitle'} or 'method' not in x for x in objects):
            return 'a section\'s decision is {"rids": [...], "method": "transcript", "retitle": [...]}, or a list of them'
        return next((e for e in map(validate_part, objects) if e), None)
    if not isinstance(d['key'], str) or not re.fullmatch(r'piece:[^:\s]+:\d+:\S+', d['key']):
        return 'key must be a piece or section sid'
    if not isinstance(d['decision'], (dict, list)):
        return 'decision must be a list of piece sids or an object'
    joins, objects = decision_parts(d['decision'])
    return validate_part(joins) or next((e for e in map(validate_part, objects) if e), None)


def refile_section(sections, sid):
    """(a row's sections with `sid` in place of the others of its work, the ones it replaces)"""
    own = sid.rsplit(':', 1)[0] + ':'
    old = [x for x in sections if x.startswith(own) and x != sid]
    return [x for x in sections if not x.startswith(own)] + [sid], old


def validate_part(dec):
    if isinstance(dec, dict):
        extra = {'method', 'retitle', 'facets'} & set(dec)
        if extra and (dec.get('method') != 'transcript' or not dec.get('rids')):
            return 'retitle and facets need "rids" and "method": "transcript" (the only method)'
        rt = dec.get('retitle', [['a', 'b']])
        if not isinstance(rt, list) or not rt or any(
                not isinstance(p, list) or len(p) != 2 or not all(isinstance(x, str) and x for x in p) or p[0] == p[1]
                for p in rt):
            return 'retitle must be a list of [words in the title, words to put there]'
        fc = dec.get('facets', {})
        if fc and any(r < 1_000_000 for r in dec['rids']):
            return 'facets are for otzer recordings, whose facets are their class\'s; an HM item has overrides/recordings.json'
        if not isinstance(fc, dict) or not set(fc) <= set(PREFIX) or \
                any(not isinstance(v, list) or any(not str(s).startswith(PREFIX[f]) for s in v) for f, v in fc.items()):
            return 'facets must be {"section": [sec: sids], "parsha": [parsha: sids], "cal": [cal: sids]}'
        if not dec or not set(dec) - extra <= {'rids', 'label_he', 'ext'} or not isinstance(dec.get('rids', []), list) or \
                any(type(r) is not int for r in dec.get('rids', [])):
            return 'an object decision is {"rids": [recording ids], "label_he": text, "ext": [src:ext_id]}, any of them'
        if 'ext' in dec and (not dec['ext'] or not isinstance(dec['ext'], list)):
            return 'ext must be a list of src:ext_id'
    elif not isinstance(dec, list) or any(not isinstance(s, str) or not s.startswith('piece:') for s in dec):
        return 'decision must be a list of piece sids or an object'
    return None

BLOCK_GENRES = ('genre:niggun', 'genre:story', 'genre:farbrengen', 'genre:chazara', 'genre:yechidus', 'genre:daily')
SERIES_LABEL = re.compile(r'series\s*#', re.I)
# words of a label that names numbered divisions, not a maamar (`כמה פרקים`, `מאמר א - מאמר כח`, `אות ו`)
DIVISION_WORDS = {'פרק', 'פרקים', 'אות', 'אותיות', 'מאמר', 'מאמרים', 'סימן', 'סימנים', 'חלק', 'חלקים', 'שיעור',
                  'שיעורים', 'כמה', 'שני', 'שתי', 'שלושה', 'שלשה', 'ארבעה', 'חמשה', 'תניא', 'דף', 'עמוד', 'הקדמה'}
_CLASSNO = re.compile(r'^\s*\d+\s*[-.]\s*')
_HASHNO = re.compile(r'\s*[-–]?\s*\d*\s*#\s*\d*\s*$')
_DAF = re.compile(r'^[א-ת]{1,3}["\'״׳]?[א-ת]?[.:]$')
# words a piece sid may carry that do not belong to the opening (rule 4 compares without them)
MARKERS = {'לגירסא', 'לגירסה', 'לעיונא', 'לעיון', 'סיכום', 'קטע', 'באמצע', 'חלק', 'פרק', 'המשך', 'מאמר'}
ABBREV = {'והי': 'והיה', 'יהי': 'יהיה', 'תהי': 'תהיה', 'ויהי': 'ויהי',
          'ה': 'השם'}     # team 5: `וירד ה'` is `וירד השם` (the sid drops the geresh)
HEMSHECH_TITLE_METHODS = ('opening', 'opening_other_year', 'title')
# A canonical list of maamarim (today only data/vocab/hemshechim.json) joins its entries' sids with its own method
# and names the entry in pieces/ `list_ref` (`<list>:<entry>`). An external list derived later (chabad.org's
# Melukat article ids, chabadlibrary.org's Ayin-Beis order; docs/maamarim.md "Hook for canonical lists") plugs in
# the same way: one more `(method, {entry: [sids]})` join before otzer_hm, e.g. method `chabadorg_title`.
JOIN_METHODS = ('self', 'vocab', 'owner_join', 'otzer_hm', 'same_words', 'prefix')
# joins ext_sources (pipeline d1-7) adds after these: two sids whose pieces or recordings one external list entry
# places (methods in ext_sources.py); counted with the others in pieces_alias_<method>
EXT_JOIN_METHODS = ('chabadorg_title_year', 'cl_opening_year', 'chabadorg_toc_parsha', 'toc_number', 'hb_opening',
                    'chabadorg_translit_year')


def _subjects():
    import subjects                        # lazy: subjects imports this module
    return subjects


# ------------------------------------------------------------------ 1. which labels name a piece

def numeral(w):
    """A number word: digits, or up to three Hebrew letters in non-increasing value (`כח`, `קכ`, `טו`); a word
    such as `את` or `נשא` is not one."""
    if w.isdigit():
        return True
    t = N.strip_quotes(w)
    if not t or len(t) > 3 or any(c not in N.GEMATRIA for c in t):
        return False
    v = [N.GEMATRIA[c] for c in t]
    return t in ('טו', 'טז') or all(a >= b for a, b in zip(v, v[1:]))


def is_division(label):
    """True when every word of the label is a division word or a numeral: `כמה פרקים`, `אות א - אות ו`."""
    ws = N.norm(label).split()
    if not ws:
        return False
    return all(w in DIVISION_WORDS or numeral(w) for w in ws) and any(w in DIVISION_WORDS for w in ws)


def _label_year(sid, label):
    """subjects.label_year for a piece row emitted here (imported late: subjects imports this module)."""
    import subjects
    return subjects.label_year(sid, label)


def not_a_piece(owner, owner_is_work, genres, label):
    """None when a leaf HM label names a piece, else the reason it does not (rule 1)."""
    if not owner or owner == 'none':
        return 'no_owner'
    if SERIES_LABEL.search(label or ''):
        return 'series_label'
    if is_division(label):
        return 'division'
    if 'genre:maamar' in genres:
        return None
    if any(g in genres for g in BLOCK_GENRES):
        return 'genre'
    if not owner_is_work and not ('genre:rebbe_voice' in genres and 'genre:sicha' not in genres):
        return 'no_maamar_genre'      # a dated sicha excerpt; the Rebbe's recorded maamarim (קול רבינו) stay
    return None


# ------------------------------------------------------------------ 2. the piece of an HM recording

def opening(text):
    """A title or label without a leading class number (`3-`), a trailing `#N` / `- N`, or ד"ה."""
    t = _CLASSNO.sub('', text or '', count=1)
    t = _HASHNO.sub('', t)
    t = re.sub(r'\s*[-–]\s*\d+\s*$', '', t)
    return t.strip()


def words(text):
    """The opening words a piece sid is made of (subjects.piece_sid: normalized, at most three); [] if none."""
    sid = _subjects().piece_sid(None, 0, opening(text))
    w = sid.split(':', 3)[3]
    return [] if w == 'x' else w.split('_')


def is_dibur(ws):
    """Opening words that can name a maamar: not a run of division words and numerals (`פרק כח`, `מאמר יא`),
    and not a lone number (`3`, `יב`)."""
    if not ws:
        return False
    if all(w in DIVISION_WORDS or numeral(w) for w in ws) and any(w in DIVISION_WORDS for w in ws):
        return False
    return not (len(ws) == 1 and (ws[0].isdigit() or (numeral(ws[0]) and len(ws[0]) <= 2)))


def agree(a, b):
    """Two word lists name the same opening: one is a prefix of the other (at least one word), compared by
    spelling skeleton (norm.label_skel: ויהי/ויהיה and מצות/מצוות meet)."""
    if not a or not b:
        return False
    k = min(len(a), len(b))
    return [N.label_skel(w) for w in a[:k]] == [N.label_skel(w) for w in b[:k]]


def label_maamarim(label):
    """The maamarim a folder label names: its ` - ` parts that are openings (not a year, date or daf)."""
    out = []
    for part in re.split(r'\s[-–]\s', label or ''):
        p = part.strip()
        if not p or _DAF.match(p) or N.find_year(p) or re.fullmatch(r'[\d\s#]+', p):
            continue
        ws = words(p)
        if is_dibur(ws) and not any(agree(ws, o) for o in out):
            out.append(ws)
    return out


def openings(titles):
    """Distinct maamar openings among titles (greedy, in order: a title joins the first opening it agrees with)."""
    out = []
    for t in titles:
        ws = words(t)
        if is_dibur(ws) and not any(agree(ws, o) for o in out):
            out.append(ws)
    return out


class Folder:
    """A piece-typed HM category: its piece sid, label and whether it holds several maamarim."""

    def __init__(self, cid, sid, label, item_titles):
        self.cid, self.sid, self.label = cid, sid, label
        self.words = words(label)
        lm = label_maamarim(label)
        self.multi = len(openings(item_titles)) >= 2 or len(lm) >= 2
        self.names = lm or [self.words]

    def agrees(self, ws):
        return any(agree(ws, n) for n in self.names) or agree(ws, self.words)


def item_piece(title, folders, mint):
    """(raw sid or None, method) for an HM recording from its piece folders (nearest first), rule 2 without the
    hemshech step. `mint(folder, title)` makes a piece sid from the title with the folder's owner and year."""
    if not folders:
        return None, None
    ws = words(title)
    for f in folders:
        # owner decision 2 (2026-12-11): a להבין is its own maamar. A folder named for one (`להבין הטעם`) whose
        # items are titled after the maamar it follows (`אדם כי יקריב - ב.`) keeps them: one piece per להבין
        # and the maamar it follows, method hm_lehavin
        if f.words[:1] == ['להבין'] and is_dibur(ws) and not agree(ws, f.words):
            return mint(f, ' '.join(f.words[:2]) + ' ' + ' '.join(ws[:1])), 'hm_lehavin'
        if is_dibur(ws) and f.agrees(ws):
            if f.multi and not agree(ws, f.words):
                return mint(f, title), 'hm_title'      # names a later maamar of the label (`אדם כי יקריב`)
            return f.sid, 'hm_label'
    f = folders[0]
    if not f.multi:
        return f.sid, 'hm_label'
    if is_dibur(ws):
        return mint(f, title), 'hm_title'
    return None, 'folder_ambiguous'


def mint_from(rebbe_of_year):
    """The mint function of item_piece: the folder's owner, the title's year if it has exactly one (a dated
    owner then follows the year), else the folder's year."""
    def mint(f, title):
        S = _subjects()
        _p, owner, year, _w = f.sid.split(':', 3)
        ys = S.years_in(title)
        y = int(year)
        if len(set(ys)) == 1 and ys[0] != y:
            if y:                                     # a dated owner: the rebbe of the title's year
                owner = rebbe_of_year(ys[0]) or owner
            y = ys[0]
        return S.piece_sid(owner, y, opening(title))
    return mint




# ------------------------------------------------------------------ 3. otzer classes against HM

def piece_key(sid):
    """'piece:<owner>:<year>:<words>' -> (owner, year, words skeleton string)."""
    _p, owner, year, w = sid.split(':', 3)
    return owner, int(year), N.label_skel(w.replace('_', ' '))


def _variants(w):
    """The words key and its prefixes of at least two words (a two-word label matches a longer one)."""
    parts = w.split(' ')
    return [' '.join(parts[:k]) for k in range(2, len(parts) + 1)]


def otzer_matches(hm_raw, item_f, oz_f):
    """{shiur_id: (sid, method)} for otzer classes with a piece (unchanged from before d1-6, now against the
    HM recordings' own pieces `hm_raw` {item id: sid}):
      dibur_year  HM has exactly one piece with the same owner (rebbe or work), year (0 for an undated work's
                  maamar) and opening words: sid is that HM piece
      dibur_only  HM has pieces with the same opening words only, or several with the same owner, year and
                  words (e.g. חייב אינש (א) / (ב)): sid is the class's own
      none        no HM piece
    Words match exactly, or as a prefix of at least two words in either direction; from d1-6 a hit must also
    open with the class's words or be opened by them (a shared two-word start alone is dibur_only)."""
    full, seen = collections.defaultdict(set), set()
    for i, p in sorted(hm_raw.items()):
        o, y, w = piece_key(p)
        for yy in ({y} | {int(x.split(':')[1]) for x in item_f[i]['year']}) if y else {0}:
            for v in _variants(w) or [w]:
                full[(o, yy, v)].add(p)
                seen.add(v)
    out = {}
    for sid, f in oz_f.items():
        if not f['piece']:
            continue
        years = {int(y.split(':')[1]) for y in f['year']}
        keys = set()
        for p in f['piece']:
            o, y, w = piece_key(p)
            for yy in ({y} | years) if y else {0}:
                keys.add((o, yy, w))
        cand = [(o, y, v) for o, y, w in keys for v in (_variants(w) or [w])]
        hits = set().union(*(full[k] for k in cand if k in full))
        mine = [p.split(':', 3)[3].split('_') for p in f['piece']]
        # d1-6: a hit must open with the class's words or be opened by them; two words in common is not
        # enough (להבין ענין יפה is not להבין ענין לחם)
        hits = {h for h in hits if any(agree(h.split(":", 3)[3].split("_"), m) for m in mine)}
        if len(hits) == 1:
            out[sid] = (next(iter(hits)), 'dibur_year')
        elif hits or any(v in seen for _o, _y, v in cand):
            out[sid] = (f['piece'][0], 'dibur_only')
        else:
            out[sid] = (f['piece'][0], 'none')
    return out


# ------------------------------------------------------------------ 4. one piece per maamar

def family(owner, works, rebbes):
    """The rebbe a piece owner belongs to: itself for a rebbe, a work's rebbe (or its parent work's), else the
    owner itself (a work with no rebbe, such as Sefer HaMaamarim, is its own family)."""
    if owner in rebbes:
        return owner
    o, seen = owner, set()
    while o in works and o not in seen:
        seen.add(o)
        if works[o].get('rebbe'):
            return works[o]['rebbe']
        o = works[o].get('parent')
    return owner


class Joiner:
    """Union-find over piece sids. Each sid remembers the method that first joined it to another; a join that
    would merge two hemshech maamarim is refused."""

    def __init__(self):
        self.parent, self.maamar, self.how = {}, {}, {}

    def add(self, s):
        self.parent.setdefault(s, s)

    def find(self, s):
        while self.parent[s] != s:
            self.parent[s] = self.parent[self.parent[s]]
            s = self.parent[s]
        return s

    def join(self, a, b, how):
        ra, rb = self.find(a), self.find(b)
        if ra == rb:
            return True
        ma, mb = self.maamar.get(ra), self.maamar.get(rb)
        if ma and mb and ma != mb:
            return False
        lo, hi = sorted((ra, rb))
        self.parent[hi] = lo
        if ma or mb:
            self.maamar[lo] = ma or mb
        for s in (a, b):
            self.how.setdefault(s, how)
        return True

    def groups(self):
        g = collections.defaultdict(list)
        for s in self.parent:
            g[self.find(s)].append(s)
        return {r: sorted(m) for r, m in g.items()}


class Identity:
    """Rule 4 over a set of sids: owner families, owner/year compatibility and the joins."""

    def __init__(self, works, rebbes, ctx_years, ctx_occ=None):
        self.works, self.rebbes, self.ctx_years = works, rebbes, ctx_years
        self.ctx_occ = ctx_occ or {}      # team 5: sid -> the parsha and day sids its recordings carry

    def parts(self, s):
        """(owner, year, compared words): the skeleton words, with an abbreviated word written out (`והי'` is
        והיה) and a trailing study-mode or part marker dropped (`אני לדודי לגירסא`, `כי המצוה סיכום`)."""
        o, y, _w = piece_key(s)
        ws = [ABBREV.get(w, w) for w in s.split(':', 3)[3].split('_')]
        while len(ws) > 1 and (ws[-1] in MARKERS or ws[-1].isdigit()):
            ws.pop()                     # team 5: also a trailing shiur number (`כי תשמע #2` -> `כי_תשמע_2`)
        return o, y, [N.label_skel(w) for w in ws]

    def fam(self, s):
        return family(self.parts(s)[0], self.works, self.rebbes)

    def compatible(self, a, b):
        oa, ya, _ = self.parts(a)
        ob, yb, _ = self.parts(b)
        if self.fam(a) != self.fam(b):
            return False
        if oa != ob and oa in self.works and ob in self.works:
            return False
        if ya == yb:
            return True
        if ya and yb:
            return False
        zero, dated = (a, yb) if not ya else (b, ya)
        return self.parts(zero)[0] in self.works and dated in self.ctx_years.get(zero, ())

    def join_words(self, J, sids):
        """same_words, then prefix (see the module docstring)."""
        xs = sorted(sids)
        by = collections.defaultdict(list)
        for s in xs:
            by[(self.fam(s), ' '.join(self.parts(s)[2]))].append(s)
        for _k, ss in sorted(by.items()):
            for i, a in enumerate(ss):
                for b in ss[i + 1:]:
                    if self.compatible(a, b):
                        J.join(a, b, 'same_words')
        fam = collections.defaultdict(list)
        for s in xs:
            fam[self.fam(s)].append((s, self.parts(s)[2]))
        for _f, ys in sorted(fam.items()):
            for a, wa in ys:
                if not wa:
                    continue
                longer = [b for b, wb in ys if len(wb) > len(wa) and wb[:len(wa)] == wa and self.compatible(a, b)]
                if not longer:
                    continue
                if len(wa) < 2:          # one word: only when one maamar of that rebbe and year starts with it
                    starts = {J.find(b) for b, wb in ys if b != a and wb[:1] == wa and self.compatible(a, b)}
                    if len(starts) != 1:
                        continue
                    # team 5: and not when both are tied to occasions and they differ (`החודש` of פרשת החודש is
                    # not `החודש פרשת בא`; `זכור` of Purim is not `זכור ה' מה היה לנו` of Devarim)
                    oa = self.ctx_occ.get(a) or set()
                    if oa and any((self.ctx_occ.get(b) or set()) and not (oa & self.ctx_occ[b]) for b in longer):
                        continue
                if len({J.find(b) for b in longer}) == 1:
                    J.join(a, longer[0], 'prefix')


def maamar_sids(vocab, piece_sid):
    """{(hemshech key, maamar key): (own sid, listed sids, entry)} for data/vocab/hemshechim.json. The own sid is the listed sid
    owned by the hemshech's work when there is exactly one, else piece:<work>:0:<first words of `he`>, with the
    maamar's year in place of 0 when two maamarim of one hemshech would share it."""
    out = {}
    for h in vocab['hemshechim']:
        w = h['work'][5:]
        first = {}
        for m in h['maamarim']:
            own = [p for p in m.get('pieces') or [] if p.startswith(f'piece:{w}:')]
            first[m['key']] = own[0] if len(own) == 1 else piece_sid(w, 0, m['he'].replace('…', ' '))
        clash = collections.Counter(first.values())
        for m in h['maamarim']:
            s = first[m['key']]
            if clash[s] > 1:
                s = piece_sid(w, m.get('year') or 0, m['he'].replace('…', ' '))
            out[(h['key'], m['key'])] = (s, list(m.get('pieces') or []), m)
    assert len({v[0] for v in out.values()}) == len(out), 'two hemshech maamarim share a sid'
    return out


def canonical(members, maamar_sid, hm_sids, works, counts, weak=frozenset()):
    """The sid a group of sids is known by (module docstring, rule 4). A `weak` sid (minted by ext_sources from an
    external list, pipeline d1-7) is chosen only when the group has no other."""
    if maamar_sid and maamar_sid in members:
        return maamar_sid
    return min(members, key=lambda s: (s in weak, s not in hm_sids, s.split(':')[1] not in works, -counts.get(s, 0),
                                       len(s), s))


# ------------------------------------------------------------------ the stage

def _label(text):
    """A display label from a folder label or a title: its first ` - ` part when it names several maamarim."""
    t = opening(text)
    return re.split(r'\s[-–]\s', t)[0].strip() if len(label_maamarim(t)) >= 2 else t


def run(ctx):
    import hemshech
    import xref
    S = _subjects()
    inp = ctx.inputs
    item_f = ctx.state['subjects.item_facets']
    oz_f = ctx.state['subjects.otzer_facets']
    rebbe_of_year = ctx.state['subjects.rebbe_of_year']
    works = {w['id']: w for w in ctx.read_json('vocab/works.json')['works']}
    rebbes = {r['id'] for r in ctx.read_json('vocab/rebbes.json')['rebbes']}
    cats = inp.by_key('hm_categories')
    src = ctx.rows('subject_sources')
    subj = ctx.rows('subjects')
    piece_of_cat = {}
    for r in src:
        ps = [s for s in r['sids'] if s.startswith('piece:')]
        if r['src_kind'] == 'hm_category' and r['seg_type'] == 'piece' and ps:
            piece_of_cat[r['src_id']] = ps[0]
    audio = [it for it in inp.hm_items if it['audio_url']]
    media_of = inp.by_key('oz_media')

    # ---- 2. HM: nearest piece folders, each folder's items, then each item's piece
    def near(it):
        out = []
        for c in it['category_ids']:
            for p in reversed(cats[c]['path_ids'] if c in cats else [c]):
                if p in piece_of_cat:
                    if p not in out:
                        out.append(p)
                    break
        return out
    near_of = {it['id']: near(it) for it in audio}
    titles_of = collections.defaultdict(list)
    for it in audio:
        for c in near_of[it['id']]:
            titles_of[c].append(it['title'] or '')
    folders = {c: Folder(c, piece_of_cat[c], cats[c]['title'], ts) for c, ts in titles_of.items()}
    mint = mint_from(rebbe_of_year)
    label_votes = collections.defaultdict(collections.Counter)

    rows = {}                       # rid -> evidence
    for it in audio:
        i = it['id']
        f = item_f[i]
        fl = [folders[c] for c in near_of[i]]
        if fl:
            raw, how = item_piece(it['title'], fl, mint)
            if how == 'hm_title':
                label_votes[raw][_label(it['title'])] += 1
            elif how == 'hm_lehavin':
                f0 = next(f for f in fl if f.words[:1] == ['להבין'])
                label_votes[raw][f"{_label(f0.label)} ({_label(it['title']).split(' - ')[0]})"] += 1
        elif f['piece']:
            raw, how = f['piece'][0], ('title' if 'piece' in f['from_title'] else 'hm_label')
        else:
            raw, how = None, None
        rows[ids.rid_hm(i)] = {'raw': raw, 'how': how, 'hit': None, 'title': it['title'], 'work': f['work'],
                               'years': f['year'], 'old': f['piece'][0] if f['piece'] else None,
                               'cats': [cats[c]['title'] for c in it['category_ids'] if c in cats]}

    # ---- 3. otzer
    hm_raw = {rid: r['raw'] for rid, r in rows.items() if r['raw']}
    cls = otzer_matches(hm_raw, item_f, oz_f)
    for r in xref.oz_audio(ctx):
        c = xref.oz_class_of(r)
        f = oz_f.get(c) if c is not None else None
        pc = cls.get(c) if c is not None else None
        rows[ids.rid_otzer(r['id'])] = {
            'raw': f['piece'][0] if pc else None, 'how': pc[1] if pc else None,
            'hit': pc[0] if pc and pc[1] == 'dibur_year' else None, 'title': r['title'],
            'work': f['work'] if f else [], 'years': f['year'] if f else [], 'old': pc[0] if pc else None, 'cats': []}

    # ---- team 5: a Likkutei Sichos sicha is its own piece (sichos.py: volume, parsha or day, number)
    import sichos
    for it in audio:
        sc = item_f[it['id']].get('sicha')
        if sc is not None and sc.sid:
            rows[ids.rid_hm(it['id'])].update(raw=sc.sid, how='ls_sicha', hit=None)
    for r in xref.oz_audio(ctx):
        c = xref.oz_class_of(r)
        sc = (oz_f.get(c) or {}).get('sicha') if c is not None else None
        if sc is not None and sc.sid:
            rows[ids.rid_otzer(r['id'])].update(raw=sc.sid, how='ls_sicha', hit=None)
    for rid, r in rows.items():
        f = item_f.get(rid) if rid < 1_000_000 else None
        if f is None and rid >= 1_000_000:
            f = oz_f.get(xref.oz_class_of(media_of[rid - 1_000_000])) if rid - 1_000_000 in media_of else None
        r['occ'] = {x for x in (f or {}).get('parsha', []) + (f or {}).get('cal', []) if not re.fullmatch(r'cal:\d\d', x)}

    # ---- 2026-12-22: an HM file's sefer code (sections.tolt_file) moves the folder's maamar to that sefer; a piece
    # that overrides/recordings.json gives wins over the folder's
    moved = {}                                          # new sid -> the folder's sid
    for rid, r in rows.items():
        f = item_f.get(rid) if rid < 1_000_000 else None
        if f is None:
            continue
        if 'piece' in (f.get('fixed') or ()):
            r.update(raw=f['piece'][0] if f['piece'] else None, how='override' if f['piece'] else None, hit=None)
        elif f.get('tolt_code') and re.match(r'piece:(torah_or|likkutei_torah):', r['raw'] or ''):
            new = f"piece:{f['tolt_code']}:" + r['raw'].split(':', 2)[2]
            if new != r['raw']:
                moved[new] = r['raw']
            r['raw'] = new

    # ---- hemshech placements (hemshech.py; the same inputs as before d1-6, so hemshech_maamarim is unchanged)
    vocab = ctx.read_json(hemshech.VOCAB)
    placer = hemshech.Placer(vocab)
    msids = maamar_sids(vocab, S.piece_sid)
    own_of = {k: v[0] for k, v in msids.items()}
    placed = {}
    for rid, r in sorted(rows.items()):
        hs = placer.of_work(r['work'])
        if not hs:
            continue
        if len(hs) > 1:
            raise ValueError(f'rid {rid}: in more than one hemshech')
        key, how, matched = placer.place(hs[0], r['title'], r['years'], r['old'], r['cats'])
        placed[rid] = (hs[0]['key'], hs[0]['work'], key, how, matched)
        r['maamar'] = (hs[0]['key'], key) if key and how in HEMSHECH_TITLE_METHODS else None
    ctx.state['pieces.hemshech'] = placed

    # ---- 2026-12-22: two maamarim under one opening, told apart by hand (overrides/pieces.json `rids`)
    ov = ctx.overrides
    split = {}                                          # sid -> label_he or None
    by_hand = {}                                        # sid -> [src:ext_id]
    refiled = {}                                        # rid -> {'retitle', 'facets'}, the transcript's (recordings, units)
    changed = {}                                        # key -> whether its objects changed anything
    sec_refiled = {}                                    # rid -> its row of data/sections_refiled.json
    item_f = ctx.state['subjects.item_facets']
    cls_rid = {ids.rid_otzer(r['id']): xref.oz_class_of(r) for r in xref.oz_audio(ctx)}
    for d in ov.decisions('pieces'):
        objects = decision_parts(d['decision'])[1]
        gone = [r for dec in objects for r in dec.get('rids', ()) if r not in rows]
        if gone:
            ov.missing('pieces', d['key'], f'no recording {gone}')
            continue
        if d['key'].startswith('sec:'):                 # 2026-12-28: the section the transcripts read
            if d['key'] not in {x['sid'] for x in subj}:
                ov.missing('pieces', d['key'], 'no such section')
                continue
            for dec in objects:
                for rid in dec['rids']:
                    if rid in refiled:
                        raise ValueError(f'overrides/pieces.json: rid {rid} is refiled twice')
                    f = (item_f.get(rid) if rid < 1_000_000 else oz_f.get(cls_rid.get(rid))) or {}
                    new, old = refile_section(f.get('section') or [], d['key'])
                    refiled[rid] = {**({'retitle': dec['retitle']} if 'retitle' in dec else {}), 'facets': {'section': new}}
                    sec_refiled[rid] = {'section': d['key'], 'section_catalog': old, 'method': dec['method']}
                    changed[d['key']] = changed.get(d['key'], False) or bool(old) or 'retitle' in dec
            ov.applied('pieces', d['key'], changed=changed[d['key']])
            continue
        for dec in objects:
            ch = bool({'label_he', 'ext', 'retitle', 'facets'} & set(dec))
            for rid in dec.get('rids', ()):
                ch = ch or rows[rid]['raw'] != d['key']
                if dec.get('method') == 'transcript':
                    rows[rid]['catalog'] = rows[rid]['raw']         # finish() gives it as the row's piece_raw_sid
                    refiled[rid] = {k: dec[k] for k in ('retitle', 'facets') if k in dec}
                    for f in ('parsha', 'cal'):
                        if f in dec.get('facets', {}):
                            rows[rid]['occ'] = {x for x in rows[rid]['occ'] if not x.startswith(PREFIX[f])} | \
                                set(dec['facets'][f])
                rows[rid].update(raw=d['key'], how=dec.get('method', 'split'), hit=None)
            if 'ext' in dec:
                by_hand[d['key']] = dec['ext']
            if 'rids' in dec and 'method' not in dec or 'label_he' in dec:
                split[d['key']] = dec.get('label_he')
            changed[d['key']] = changed.get(d['key'], False) or ch
        if isinstance(d['decision'], dict):
            ov.applied('pieces', d['key'], changed=changed[d['key']])
    ctx.state['pieces.refiled'] = refiled
    ctx.emit_json('sections_refiled.json', {
        'about': 'recordings whose transcript reads another section than the source names (overrides/pieces.json, sec: keys): '
                 'the section, and the ones the source gave',
        'items': {str(k): v for k, v in sorted(sec_refiled.items())}})

    # ---- 4. join the sids that name one maamar
    counts = collections.Counter(r['raw'] for r in rows.values() if r['raw'])
    ctx_years = collections.defaultdict(set)
    for r in rows.values():
        if r['raw']:
            ctx_years[r['raw']].update(int(y[5:]) for y in r['years'])
    for key, (own, _l, m) in msids.items():
        if m.get('year'):
            ctx_years[own].add(m['year'])
    J = Joiner()
    nodes = set(counts) | {s['sid'] for s in subj if s['facet'] == 'piece'}
    for r in src:
        nodes.update(s for s in r['sids'] if s.startswith('piece:'))
    for s in sorted(nodes):
        J.add(s)
    for key, (own, listed, _m) in sorted(msids.items()):
        J.add(own)
        J.maamar[J.find(own)] = key
        for p in listed:
            J.add(p)
            if not J.join(own, p, 'vocab'):
                raise ValueError(f'hemshechim.json: {p} is listed under two maamarim')
    for d in ov.decisions('pieces'):
        if isinstance(d['decision'], dict) or d['key'].startswith('sec:'):
            continue
        sids = [d['key']] + decision_parts(d['decision'])[0]
        unknown = [p for p in sids if p not in J.parent]
        if unknown:
            ov.missing('pieces', d['key'], f'no recording or subject carries {", ".join(unknown)}')
            continue
        ch = changed.get(d['key'], False) or any(J.find(p) != J.find(d['key']) for p in sids[1:])
        for p in sids[1:]:
            if not J.join(d['key'], p, 'owner_join'):
                ov.missing('pieces', d['key'], f'{p} and {d["key"]} are two hemshech maamarim')
        ov.applied('pieces', d['key'], changed=ch)
    for rid, r in sorted(rows.items()):
        if r['hit'] and r['hit'] != r['raw']:
            J.join(r['hit'], r['raw'], 'otzer_hm')
    ctx_occ = collections.defaultdict(set)
    for r in rows.values():
        if r['raw']:
            ctx_occ[r['raw']] |= r['occ']
    # team 5: a Likkutei Sichos sid names its sicha exactly; word joins would merge sichos of one parsha
    Identity(works, rebbes, ctx_years, ctx_occ).join_words(J, [s for s in J.parent if not sichos.is_sicha_sid(s) and not split.get(s)])   # a new piece (it has a label) is never joined back
    for r in src:                                       # folder labels as label votes
        if r['src_kind'] != 'otzer_term':
            for s in r['sids']:
                if s.startswith('piece:'):
                    label_votes[s][_label(r['label'])] += 1
    for new, old in sorted(moved.items()):
        label_votes[new].update(label_votes[old])
    # everything a later stage needs to add evidence and finish again (ext_sources, pipeline d1-7)
    st = {'rows': rows, 'J': J, 'msids': msids, 'own_of': own_of, 'works': works, 'rebbes': rebbes,
          'label_votes': label_votes, 'folders': folders, 'cls': cls, 'subj0': subj, 'src0': src,
          'hm_sids': {r['raw'] for rid, r in rows.items() if rid < 1_000_000 and r['raw']}, 'weak': set(),
          'sid_method': {}, 'split': split, 'ext_by_hand': by_hand}
    ctx.state['pieces.work'] = st
    finish(ctx, st)
    emit(ctx, st)


def finish(ctx, st):
    """Groups -> canonical sids -> each recording's (piece_sid, raw sid, method); sets ctx.state['pieces.of_rid'].
    Run again by a later stage after it adds rows' evidence and joins to st (st['rows'], st['J'])."""
    rows, J, msids, own_of, works = st['rows'], st['J'], st['msids'], st['own_of'], st['works']
    # a refiled recording still counts for the sid its source names (2026-12-28): a maamar's id, which its address is
    # made of, must not change because a class left it
    counts = collections.Counter(r.get('catalog') or r['raw'] for r in rows.values() if r['raw'])
    groups = J.groups()
    canon_of, maamar_of = {}, {}
    for root, members in groups.items():
        mk = J.maamar.get(root)
        c = canonical(members, own_of.get(mk), st['hm_sids'], works, counts, st['weak'])
        maamar_of[c] = mk
        for m in members:
            canon_of[m] = c

    # ---- the recordings' pieces
    out = {}
    for rid, r in rows.items():
        if r.get('maamar'):
            p = own_of[r['maamar']]
            out[rid] = (canon_of[p], p, 'hemshech')
        elif r['hit']:
            out[rid] = (canon_of[r['hit']], r['raw'], r['how'])
        elif r['raw']:
            out[rid] = (canon_of[r['raw']], r.get('catalog') or r['raw'], r['how'])
        else:
            out[rid] = (None, None, r['how'])
    ctx.state['pieces.of_rid'] = out
    ctx.state['pieces.class_methods'] = st['cls']
    st.update(out=out, groups=groups, canon_of=canon_of, maamar_of=maamar_of)
    return st


def emit(ctx, st, extra=None):
    """Emit pieces/, subjects/ and subject_sources/ from the last finish(). `extra(canonical sid, row)` may add
    or fill columns of a pieces/ row (ext_sources); without it the external columns are null."""
    _emit(ctx, st['out'], st['groups'], st['canon_of'], st['maamar_of'], st['J'], st['msids'], st['works'],
          st['rebbes'], st['label_votes'], st['folders'], st, extra)


# ------------------------------------------------------------------ 5. year sections (pipeline d1-8)

YEAR_SECTION_METHODS = ('piece', 'work_year')


def heb_year(y):
    """5659 -> 'תרנ"ט', 5680 -> 'תר"פ', 5700 -> 'ת"ש' (the year without its thousands, gershayim before the last
    letter). A number formatted, not text parsed."""
    s = _subjects().heb_letters(y % 1000)
    return s if len(s) < 2 else s[:-1] + '"' + s[-1]


def year_section_sid(work, rebbe, year):
    return f'sec:{work}:{rebbe}:{year}'


def year_sections(pieces, recs, works, rebbe_of_year):
    """Owner decision 2026-12-11: a work printed one volume per Hebrew year (`year_series` in vocab/works.json:
    Sefer HaMaamarim, per rebbe) gets a section per (rebbe, year) that has a maamar or a recording, under a section
    per rebbe: `sec:<work>:<rebbe>` > `sec:<work>:<rebbe>:<year>`. A year sits under its rebbe because the series
    are the rebbeim's (5680 has a ספר המאמרים of the Rashab and one of the Rayatz).
      pieces: {sid: (work, rebbe, year)} of pieces/; recs: {rid: (piece sid or None, [work ids], [rebbe ids],
      [years])} of the recordings.
    Returns ({piece sid: section sid}, {rid: (section sid, method)}):
      a piece whose work has year_series, with a year and a rebbe of the series, hangs under that year;
      a recording of such a piece takes its section (method `piece`); a recording with no piece, or whose
      piece has no work, that is tagged with the work, with no other maamar work (genre `maamar` in works.json),
      and with exactly one year takes the section of that year (method `work_year`) and of its one series rebbe,
      else of the rebbe of the year (rebbes.json `years`) when that one is in the series."""
    series = {w: set(x['year_series']) for w, x in works.items() if x.get('year_series')}
    of_piece = {}
    for sid, (work, rebbe, year) in pieces.items():
        if work in series and year and rebbe in series[work]:
            of_piece[sid] = year_section_sid(work, rebbe, year)
    of_rec = {}
    for rid, (p, ws, rbs, ys) in recs.items():
        if p in of_piece:
            of_rec[rid] = (of_piece[p], 'piece')
            continue
        if p and pieces.get(p, (None,))[0]:
            continue                                   # its maamar is filed under another work
        for w in sorted(series):
            others = [o for o in ws if o != w and works.get(o, {}).get('genre') == 'maamar']
            if w not in ws or others or len(ys) != 1:
                continue
            rb = [r for r in rbs if r in series[w]]
            rebbe = rb[0] if len(rb) == 1 else rebbe_of_year(ys[0])
            if rebbe in series[w]:
                of_rec[rid] = (year_section_sid(w, rebbe, ys[0]), 'work_year')
            break
    return of_piece, of_rec


def year_section_rows(of_rec, pieces_of, works, rebbe_label, HK):
    """Subject rows for the year sections and their rebbe sections. of_rec as above; pieces_of: {piece sid:
    section sid} (a section exists when a piece or a recording names it); rebbe_label: {rebbe id: (he, en)}."""
    n = collections.defaultdict(collections.Counter)
    for rid, (sec, _how) in of_rec.items():
        n[sec]['otzer' if rid >= 1_000_000 else 'hm'] += 1
    secs = sorted(set(n) | set(pieces_of.values()))
    out = []
    groups = collections.defaultdict(collections.Counter)
    for sec in secs:
        _s, work, rebbe, year = sec.split(':')
        year = int(year)
        w = works[work]
        groups[(work, rebbe)].update(n[sec])
        out.append({'sid': sec, 'facet': 'section', 'label_he': f"{w['he']} {heb_year(year)}",
                    'label_en': f"{w['en']} {year}", 'parent_sid': f'sec:{work}:{rebbe}', 'n': None,
                    'otzer_recordings': n[sec]['otzer'], 'hm_recordings': n[sec]['hm'],
                    'short_he': heb_year(year), 'short_en': str(year), 'short_method': 'year_section'})
    for (work, rebbe), c in sorted(groups.items()):
        w = works[work]
        he, en = rebbe_label.get(rebbe, (rebbe, rebbe))
        out.append({'sid': f'sec:{work}:{rebbe}', 'facet': 'section', 'label_he': f"{w['he']} – {he}",
                    'label_en': f"{w['en']} – {en}", 'parent_sid': f'work:{work}', 'n': None,
                    'otzer_recordings': c['otzer'], 'hm_recordings': c['hm'],
                    'short_he': he, 'short_en': en, 'short_method': 'year_section'})
    cols = ('key', 'sid', 'facet', 'label_he', 'label_en', 'parent_sid', 'n', 'label_year', 'cal_kind', 'aliases',
            'otzer_sources', 'hm_sources', 'otzer_recordings', 'hm_recordings', 'short_he', 'short_en', 'short_method')
    for r in out:
        r.update({'key': HK.key(r['sid']), 'label_year': None, 'cal_kind': None, 'aliases': [], 'otzer_sources': [],
                  'hm_sources': []})
    return [{k: r[k] for k in cols} for r in out]


def label_from_titles(sid, titles):
    """Team 5: a piece label written out from a recording title when the only label is the sid's words, which
    lost their quote marks (`piece:rayatz:5703:יוט_של_רה`): the words after a title's ד"ה whose normalized form
    is the sid's words (`ד"ה יו"ט של ר"ה תש"ג` -> `יו"ט של ר"ה`). None when no title has them."""
    want = sid.split(':', 3)[3].split('_')
    for t in titles:
        raw = N.unify_quotes(N.strip_marks(t or ''))
        m = re.search(r'(?:^|\s)ד"ה\s+(.*)$', raw)
        if not m:
            continue
        toks = m.group(1).split()
        if len(toks) >= len(want) and [N.norm(x) for x in toks[:len(want)]] == want:
            return ' '.join(toks[:len(want)])
    return None


EXT_COLUMNS = ('sid_method', 'work_list', 'volume', 'volume_method', 'ext_section', 'ext_ord', 'ext_ord_method',
               'ext_url', 'ext_refs')


def _emit(ctx, out, groups, canon_of, maamar_of, J, msids, works, rebbes, label_votes, folders, st, extra=None):
    subj = st['subj0']
    src = st['src0']
    old = {s['sid']: s for s in subj}
    rec_n = collections.defaultdict(collections.Counter)
    by_piece = collections.defaultdict(list)
    for rid, (p, _raw, _how) in out.items():
        if p:
            rec_n[p]['otzer' if rid >= 1_000_000 else 'hm'] += 1
            by_piece[p].append(rid)
    live = set(rec_n)
    # team 5: Likkutei Sichos sichos (sichos.py), the vocabulary, labels decided here
    import sichos
    V = ctx.state['subjects.vocab']
    sicha_of = {}
    for p, rids in by_piece.items():
        if sichos.is_sicha_sid(p):
            vol, occ, num = sichos.parse_sid(p)
            sicha_of[p] = sichos.Sicha(vol, occ, num, {})
    subj_label = {x['sid']: (x['label_he'], x['label_en']) for x in subj}

    def occ_label(occ):
        if occ.startswith('avos_'):
            n = int(occ[5:])
            return f'פרקי אבות פרק {sichos.heb(n)}', f'Pirkei Avos ch. {n}'
        pair = occ.split('-')
        if len(pair) == 2 and all('parsha:' + p in subj_label for p in pair):      # `matos-masei`
            he, en = zip(*(subj_label['parsha:' + p] for p in pair))
            return '-'.join(he), '-'.join(en)
        for sid in ('parsha:' + occ, 'cal:' + occ):
            if sid in subj_label:
                he, en = subj_label[sid]
                return he or en or occ, en or he or occ
        return occ, occ
    piece_labels = {}
    work_votes = collections.defaultdict(collections.Counter)
    facets = ctx.state['subjects.item_facets']
    oz_f = ctx.state['subjects.otzer_facets']
    import xref
    cls_of = {ids.rid_otzer(r['id']): xref.oz_class_of(r) for r in xref.oz_audio(ctx)}
    for p, rids in by_piece.items():
        for rid in rids:
            f = facets.get(rid) if rid < 1_000_000 else oz_f.get(cls_of.get(rid))
            ws = [w[5:] for w in (f or {}).get('work') or []]
            leaf = [w for w in ws if not any(o != w and works.get(o, {}).get('parent') == w for o in ws)]
            work_votes[p][leaf[0] if len(leaf) == 1 else None] += 1

    # ---- subject_sources: piece sids made canonical; a sid no recording carries is dropped
    dropped = 0
    new_src = []
    for r in src:
        if not any(s.startswith('piece:') for s in r['sids'] + r['path_sids']):
            new_src.append(r)
            continue
        r = dict(r)

        def fix(xs):
            ys = []
            for s in xs:
                if s.startswith('piece:'):
                    s = canon_of.get(s)
                    if s not in live:
                        continue
                if s not in ys:
                    ys.append(s)
            return ys
        had = [s for s in r['sids'] if s.startswith('piece:')]
        r['sids'] = fix(r['sids'])
        r['path_sids'] = sorted(fix(r['path_sids']))
        if had and not any(s.startswith('piece:') for s in r['sids']):
            dropped += 1
            if not r['sids']:
                r['method'], r['tier'] = 'none', None
        new_src.append(r)
    oz_src, hm_src = collections.defaultdict(set), collections.defaultdict(set)
    for r in new_src:
        for s in r['sids']:
            if s.startswith('piece:'):
                (oz_src if r['src'] == 'otzer' else hm_src)[s].add(r['src_id'] if r['src'] == 'otzer' else r['key'])

    # ---- pieces/ and the piece rows of subjects/
    HK = ids.HashKeys('subjects')
    sec_sids = {s['sid'] for s in subj if s['facet'] != 'piece' and s['sid'].startswith('sec:')}
    piece_rows, subj_rows = [], []
    alias_n = collections.Counter()
    for c in sorted(live):
        members = groups[J.find(c)]
        aliases = [m for m in members if m != c]
        mk = maamar_of.get(c)
        entry = msids[mk][2] if mk else None
        owner, year, _w = c.split(':', 3)[1], int(c.split(':', 3)[2]), None
        rebbe = family(owner, works, rebbes)
        rebbe = rebbe if rebbe in rebbes else None
        rebbe_how = 'owner' if rebbe else None
        if owner in works:
            work, work_how = owner, 'sid'
        else:
            wv = work_votes[c]
            top, n = (wv.most_common(1)[0] if wv else (None, 0))
            work, work_how = (top, 'recordings') if top and n * 2 > sum(wv.values()) else (None, None)
        if year:
            yr, yr_how = year, 'sid'
        elif entry and entry.get('year'):
            yr, yr_how = entry['year'], 'vocab'
        else:
            ys = {int(m.split(':')[2]) for m in aliases if int(m.split(':')[2])}
            yr, yr_how = (ys.pop(), 'alias') if len(ys) == 1 else (None, None)
        if not rebbe and yr and ctx.state['subjects.rebbe_of_year'](yr) in rebbes:
            # team 5: a piece owned by a work with no rebbe (Kuntresim, Sefer HaMaamarim) is its year's Rebbe's
            rebbe, rebbe_how = ctx.state['subjects.rebbe_of_year'](yr), 'year'
        genre = (works.get(work) or {}).get('genre')
        kind = 'sicha' if genre == 'sicha' else 'maamar'
        votes = collections.Counter()
        for m in [c] + aliases:
            votes.update(label_votes.get(m, {}))
        own_votes = label_votes.get(c) or {}
        sc = sicha_of.get(c)
        if sc is not None:                                    # team 5: a Likkutei Sichos sicha (sichos.py)
            label, label_en = sichos.labels(V, sc, occ_label(sc.occ))
            label_how = label_en_how = 'sicha'
        elif entry:
            label, label_how = entry['he'], 'vocab'
        elif st['split'].get(c):                              # overrides/pieces.json names the maamar
            label, label_how = st['split'][c], 'override'
        elif own_votes:
            label, label_how = sorted(own_votes.items(), key=lambda kv: (-kv[1], kv[0]))[0][0], 'votes'
        elif votes:
            label, label_how = sorted(votes.items(), key=lambda kv: (-kv[1], kv[0]))[0][0], 'votes'
        else:
            label = (old.get(c) or {}).get('label_he') or c.split(':', 3)[3].replace('_', ' ')
            label_how = 'sid' if (old.get(c) or {}).get('label_method') in (None, 'sid') else 'source'
            if label_how == 'sid':                            # team 5: `יוט של רה` -> `יו"ט של ר"ה` from a title
                t = label_from_titles(c, [st['rows'][rid]['title'] for rid in sorted(by_piece[c])])
                if t:
                    label, label_how = t, 'title'
        if sc is None:
            label_en, label_en_how = (entry.get('en'), 'vocab') if entry and entry.get('en') else (None, None)
            if not label_en:
                lat = sorted(((l, n) for l, n in votes.items() if re.search('[A-Za-z]', l) and
                              not re.search('[א-ת]', l)), key=lambda kv: (-kv[1], kv[0]))
                if lat:
                    label_en, label_en_how = lat[0][0], 'votes'
        al = []
        for a in [l for l, _n in sorted(votes.items(), key=lambda kv: (-kv[1], kv[0]))] + \
                 [x for m in [c] + aliases for x in ([(old.get(m) or {}).get('label_he')] + ((old.get(m) or {}).get('aliases') or []))]:
            if a and a != label and a not in al:
                al.append(a)
        methods = [J.how.get(a) or 'same_words' for a in aliases]
        alias_n.update(methods)
        # the subjects tree hangs a piece from the owner its sid names (as before d1-6); a work found only from
        # the recordings (work_method `recordings`) is in pieces/ for a consumer that wants it
        key = HK.key(c)
        prow = {'key': key, 'sid': c, 'label_he': label, 'rebbe': rebbe, 'work': work,
                'work_method': work_how, 'year': yr, 'year_method': yr_how, 'kind': kind,
                'list_ref': f'hemshechim:{mk[0]}/{mk[1]}' if mk else None, 'alias_sids': aliases[:40], 'alias_methods': methods[:40],
                'hm_recordings': rec_n[c]['hm'], 'otzer_recordings': rec_n[c]['otzer']}
        prow.update({k: None for k in EXT_COLUMNS})
        prow['sid_method'] = st['sid_method'].get(c, 'recording')
        if extra:
            extra(c, prow)
        if sc is not None and prow['volume'] is None:
            prow['volume'], prow['volume_method'] = sc.vol, 'ls_sicha'
        prow.update({'label_method': label_how, 'label_en': label_en, 'label_en_method': label_en_how,
                     'rebbe_method': rebbe_how})
        piece_rows.append(prow)
        piece_labels[c] = (label, label_en, label_how)
        # owner decision 4 (2026-12-11): a piece with a work hangs under it (its volume section when the data has
        # one, `sec:<work>:v<n>`), whatever work_method says; pieces/ keeps the method for the sites to show
        vsec = f"sec:{prow['work']}:v{prow['volume']}" if prow['work'] and prow['volume'] else None
        # d1-8: a Sefer HaMaamarim piece with a year hangs under its year section (year_sections)
        ysec = year_sections({c: (prow['work'], rebbe, prow['year'])}, {}, works, None)[0].get(c)
        parent = ysec or (vsec if vsec in sec_sids else (f"work:{prow['work']}" if prow['work'] else
                                                         (f'rebbe:{rebbe}' if rebbe else None)))
        o = old.get(c) or {}
        subj_rows.append({'key': key, 'sid': c, 'facet': 'piece', 'label_he': label, 'label_en': label_en,
                          'label_method': label_how,
                          'parent_sid': parent, 'n': None, 'label_year': _label_year(c, label), 'cal_kind': None,
                          'aliases': al[:12],
                          'otzer_sources': sorted(oz_src.get(c, ()))[:120], 'hm_sources': sorted(hm_src.get(c, ()))[:120],
                          'otzer_recordings': rec_n[c]['otzer'], 'hm_recordings': rec_n[c]['hm'],
                          'short_he': None, 'short_en': None, 'short_method': None})
    keep = [s for s in subj if s['facet'] != 'piece']
    for s in keep:
        HK.key(s['sid'])
    # ---- year sections (d1-8): the pieces' and the recordings' Sefer HaMaamarim year
    pinfo = {r['sid']: (r['work'], r['rebbe'], r['year']) for r in piece_rows}
    recs = {}
    for rid, (p, _raw, _how) in out.items():
        f = (facets.get(rid) if rid < 1_000_000 else oz_f.get(cls_of.get(rid))) or {}
        recs[rid] = (p, [w[5:] for w in f.get('work') or []], [x[6:] for x in f.get('rebbe') or []],
                     [int(y[5:]) for y in f.get('year') or []])
    ys_piece, ys_rec = year_sections(pinfo, recs, works, ctx.state['subjects.rebbe_of_year'])
    rlabel = {s['sid'][6:]: (s['label_he'], s['label_en']) for s in subj if s['facet'] == 'rebbe'}
    ys_rows = year_section_rows(ys_rec, ys_piece, works, rlabel, HK)
    ctx.state['pieces.year_sections'] = ys_rec
    # ---- team 5 (sections.py): sections from the recording's piece, the piece columns, the subject columns
    import hemshech
    import sections
    rec_secs = {}
    rec_occ = {}
    refiled_n = collections.Counter()           # (hm or otzer, sid) -> recordings the transcripts' `facets` add to it or take away
    for rid in out:
        f = (facets.get(rid) if rid < 1_000_000 else oz_f.get(cls_of.get(rid))) or {}
        fix = ctx.state['pieces.refiled'].get(rid, {}).get('facets')
        if fix:
            for k, new in fix.items():
                src_ = 'hm' if rid < 1_000_000 else 'otzer'
                refiled_n.update((src_, x) for x in set(new) - set(f.get(k) or []))
                refiled_n.subtract((src_, x) for x in set(f.get(k) or []) - set(new))
            f = {**f, **fix}
        rec_secs[rid] = list(f.get('section') or []) + ([ys_rec[rid][0]] if rid in ys_rec else [])
        rec_occ[rid] = [x for x in (f.get('parsha') or []) + (f.get('cal') or []) if not re.fullmatch(r'cal:\d\d', x)]
    adds, new_secs = sections.rid_sections(ctx.state['pieces.hemshech'], ctx.read_json(hemshech.VOCAB), out, rec_secs,
                                           works, agree, words)
    # 2026-12-22: Melukat, the volume of the maamar in the four-volume edition, for a recording whose folder gave
    # none (sections.drop_title_volume)
    mel = 'sefer_hamaamarim_melukat'
    vol_of = {r['sid']: r['volume'] for r in piece_rows if r['work'] == mel and r['volume']}
    for rid, (p, _raw, _how) in out.items():
        f = (facets.get(rid) if rid < 1_000_000 else oz_f.get(cls_of.get(rid))) or {}
        if vol_of.get(p) and f'work:{mel}' in (f.get('work') or ()) and \
                not any(x.startswith(f'sec:{mel}:v') for x in rec_secs[rid]) and \
                f'sec:{mel}:v{vol_of[p]}' in sec_sids:
            adds.setdefault(rid, []).append((f'sec:{mel}:v{vol_of[p]}', 'piece_volume'))
    ctx.state['sections.of_rid'] = adds
    sec_n = collections.defaultdict(collections.Counter)
    for (src_, s), n in refiled_n.items():
        sec_n[s][src_] += n
    for rid, xs in adds.items():
        for sec, _how in xs:
            sec_n[sec]['otzer' if rid >= 1_000_000 else 'hm'] += 1
            rec_secs[rid].append(sec)
    keep = [dict(r, otzer_recordings=r['otzer_recordings'] + sec_n[r['sid']]['otzer'],
                 hm_recordings=r['hm_recordings'] + sec_n[r['sid']]['hm']) if r['sid'] in sec_n else r for r in keep]
    have = {r['sid'] for r in keep}
    for sec, (he, en, parent, _i) in sorted(new_secs.items()):
        if sec not in have:
            keep.append({'key': HK.key(sec), 'sid': sec, 'facet': 'section', 'label_he': he, 'label_en': en,
                         'label_method': 'vocab', 'parent_sid': parent, 'n': None, 'label_year': None,
                         'cal_kind': None, 'aliases': [], 'otzer_sources': [], 'hm_sources': [],
                         'otzer_recordings': sec_n[sec]['otzer'], 'hm_recordings': sec_n[sec]['hm'],
                         'short_he': None, 'short_en': None, 'short_method': None})
    pindex = {p: i for i, p in enumerate(V.parsha)}
    hints = {}
    psec = {}
    for prow in piece_rows:
        c = prow['sid']
        occ = collections.Counter(x for rid in by_piece[c] for x in rec_occ.get(rid, ()))
        days = [sections.occasion_day(pindex, x) for x, _n in occ.most_common(1)]
        hints[c] = (days[0] if days else None, prow['ext_ord'])
        sv = collections.Counter(x for rid in by_piece[c] for x in rec_secs.get(rid, ())
                                 if prow['work'] and x.startswith(f"sec:{prow['work']}:"))
        if sv:
            # the commonest; on a tie the narrower one (2026-12-22: `toldos`, not `sefer_bereishis`)
            top, n = min(sv.items(), key=lambda kv: (-kv[1], ':sefer_' in kv[0], kv[0]))
            if n * 2 > len(by_piece[c]):
                psec[c] = (top, 'recordings')
    new_subj = sections.finish_subjects(V, keep + subj_rows + ys_rows, piece_hints=hints)
    by_s = {r['sid']: r for r in new_subj}
    for prow in piece_rows:
        sr = by_s[prow['sid']]
        sec, how = (sr['parent_sid'], 'parent') if (sr['parent_sid'] or '').startswith('sec:') else \
            psec.get(prow['sid'], (None, None))
        prow.update({'section': sec, 'section_method': how, 'ord': sr['ord'], 'ord_method': sr['ord_method']})
    new_subj.sort(key=lambda r: r['key'])
    piece_rows.sort(key=lambda r: r['key'])
    ctx.emit('subjects', new_subj, 'key')
    ctx.emit('subject_sources', new_src, 'key')
    ctx.emit('pieces', piece_rows, 'key')

    # ---- facts
    old_pieces = [s for s in subj if s['facet'] == 'piece']
    fact = ctx.fact
    fact('pieces_minted_by_subjects', len(old_pieces))
    fact('pieces', len(piece_rows))
    fact('pieces_with_rebbe', sum(1 for r in piece_rows if r['rebbe']))
    fact('pieces_with_work', sum(1 for r in piece_rows if r['work']))
    fact('pieces_with_year', sum(1 for r in piece_rows if r['year']))
    fact('pieces_no_owner', sum(1 for r in piece_rows if not r['rebbe'] and not r['work']))
    fact('pieces_both_sites', sum(1 for r in piece_rows if r['hm_recordings'] and r['otzer_recordings']))
    fact('pieces_sicha', sum(1 for r in piece_rows if r['kind'] == 'sicha'))
    for k in JOIN_METHODS[1:] + EXT_JOIN_METHODS:
        fact(f'pieces_alias_{k}', alias_n[k])
    fact('pieces_folder_sids_dropped', dropped)
    fact('pieces_hm_folders_multi', sum(1 for f in folders.values() if f.multi))
    for k, n in sorted(ctx.state.get('subjects.not_piece', {}).items()):
        fact(f'pieces_not_minted_{k}', n)
    m = collections.Counter((('otzer' if rid >= 1_000_000 else 'hm'), how) for rid, (_p, _r, how) in out.items() if how)
    for (s, how), n in sorted(m.items()):
        fact(f'pieces_method_{s}_{how}', n)
    fact('pieces_recordings', sum(1 for p, _r, _h in out.values() if p))
    fact('year_sections', sum(1 for r in ys_rows if r['sid'].count(':') == 3))
    fact('year_section_groups', sum(1 for r in ys_rows if r['sid'].count(':') == 2))
    fact('year_section_pieces', len(ys_piece))
    for k in YEAR_SECTION_METHODS:
        fact(f'year_section_recordings_{k}', sum(1 for _s, how in ys_rec.values() if how == k))
    ctx.log(f'{len(old_pieces)} piece sids from the subjects stage, {len(piece_rows)} pieces; aliases {dict(alias_n)}; '
            f'{dropped} folder sids dropped; methods ' + ', '.join(f'{s} {h} {n}' for (s, h), n in sorted(m.items())))


# ------------------------------------------------------------------ self-tests

def _selftest():
    import json
    S = _subjects()
    # 1. labels
    assert not_a_piece('rashab', False, ['genre:maamar'], 'החודש הזה - אדם כי יקריב') is None
    assert not_a_piece('none', False, ['genre:niggun'], 'ניח"ח #16') == 'no_owner'
    assert not_a_piece('rebbe', False, ['genre:farbrengen'], 'ראש חודש כסלו ה׳תשע״ג') == 'genre'
    assert not_a_piece('rebbe', False, ['genre:rebbe_voice', 'genre:sicha'], 'ביאור - תשל"ה') == 'no_maamar_genre'
    assert not_a_piece('rebbe', False, ['genre:rebbe_voice'], 'אחרי מות - יא\' ניסן תשכ"ב') is None
    assert not_a_piece('rebbe', False, [], 'שערי המועדים - שבועות') == 'no_maamar_genre'
    assert not_a_piece('derech_mitzvosecha', True, [], "ר' יואל כהן - Series #2") == 'series_label'
    assert not_a_piece('tanya/igeres_hateshuva', True, [], 'כמה פרקים') == 'division'
    assert not_a_piece('kuntres_etz_hachaim', True, ['genre:maamar'], 'מאמר א  - מאמר כח') == 'division'
    assert not_a_piece('reshimos', True, [], 'רשימה ג') is None
    assert not_a_piece('likkutei_sichos', True, ['genre:sicha'], 'חג הסוכות (ב)') is None
    assert numeral('כח') and numeral('קכג') and numeral('טו') and not numeral('את') and not numeral('נשא')
    assert is_division('אות א - אות ו') and not is_division('אחת שאלתי')
    # 2. titles and folders
    assert opening('3-החודש הזה - #2') == 'החודש הזה' and opening("ויולך ה' - 3") == "ויולך ה'"
    assert words("ויולך ה' - 3") == ['ויולך', 'ה'] and words('#3') == []
    assert is_dibur(words('מי מדד - 1')) and is_dibur(words('נשא את ראש - 7'))
    assert not is_dibur(words('פרק כח')) and not is_dibur(words('3')) and not is_dibur(words('מאמר יא'))
    assert agree(words('החודש'), words('החודש הזה')) and not agree(words('להבין ענין יפה'), words('להבין ענין לחם'))
    assert [w for w in label_maamarim('החודש הזה - אדם כי יקריב')] == [['החודש', 'הזה'], ['אדם', 'כי', 'יקריב']]
    assert len(label_maamarim('ונחה עליו - תשכ"ה')) == 1 and len(label_maamarim('שוש תשיש - כ.')) == 1
    one = Folder(1, 'piece:likkutei_torah:0:שוש_תשיש', 'שוש תשיש', ['שוש תשיש - כ. - #1', 'שוש תשיש - כ. - #2'])
    many = Folder(2, 'piece:hemshech_samach_vav:0:החודש_הזה', 'החודש הזה - אדם כי יקריב',
                  ['החודש הזה - 1', "ויולך ה' - 1", 'אדם כי יקריב - 1'])
    assert not one.multi and many.multi

    def mint(f, t):
        return 'minted:' + '_'.join(words(t))
    assert item_piece('שוש תשיש - כ. - #3', [one], mint) == (one.sid, 'hm_label')
    assert item_piece('#3', [one], mint) == (one.sid, 'hm_label')
    assert item_piece('החודש הזה - 4', [many], mint) == (many.sid, 'hm_label')
    assert item_piece("ויולך ה' - 2", [many], mint) == ('minted:ויולך_ה', 'hm_title')
    assert item_piece('אדם כי יקריב - 2', [many], mint) == ('minted:אדם_כי_יקריב', 'hm_title')
    assert item_piece('#7', [many], mint) == (None, 'folder_ambiguous')
    assert item_piece('x', [], mint) == (None, None)
    leh = Folder(4, 'piece:likkutei_torah:0:להבין_הטעם', 'להבין הטעם', ['אדם כי יקריב - ב. - #1', 'שוש תשיש - כ. - #1'])
    assert item_piece('אדם כי יקריב - ב. - #2', [leh], mint) == ('minted:להבין_הטעם_אדם', 'hm_lehavin')
    assert item_piece('להבין הטעם - ג: - #1', [leh], mint) == (leh.sid, 'hm_label')
    m = mint_from(lambda y: 'rashab' if 5643 <= y <= 5680 else None)
    f5667 = Folder(3, 'piece:rashab:5667:והי_אור_הלבנה', 'והי\' אור הלבנה - תרס"ז - אם בחקתי תלכו', [])
    assert f5667.multi
    assert m(f5667, 'אם בחקתי תלכו - 2') == 'piece:rashab:5667:אם_בחקתי_תלכו'
    assert m(f5667, 'כה אמר ה\' - תרס"ז - #1') == 'piece:rashab:5667:כה_אמר_ה'
    # 3. otzer against HM
    hm = {10: 'piece:torah_or:0:להבין_ענין_לחם', 11: 'piece:rashab:5666:זה_היום'}
    item_f = {10: {'year': []}, 11: {'year': []}}
    oz = {1: {'piece': ['piece:torah_or:0:להבין_ענין_יפה'], 'year': []},
          2: {'piece': ['piece:rashab:5666:זה_היום_תחילת'], 'year': ['year:5666']},
          3: {'piece': ['piece:rashab:5666:אנכי'], 'year': []}}
    got = otzer_matches(hm, item_f, oz)
    assert got[1] == ('piece:torah_or:0:להבין_ענין_יפה', 'dibur_only'), got[1]
    assert got[2] == ('piece:rashab:5666:זה_היום', 'dibur_year') and got[3][1] == 'none'
    # 4. identity
    works = {'hemshech_samach_vav': {'rebbe': 'rashab'}, 'likkutei_torah': {'rebbe': 'admur_hazaken'},
             'torah_or': {'rebbe': 'admur_hazaken'}, 'sefer_hamaamarim': {'rebbe': None}}
    rebbes = {'rashab', 'admur_hazaken', 'rebbe'}
    assert family('hemshech_samach_vav', works, rebbes) == 'rashab' and family('sefer_hamaamarim', works, rebbes) == 'sefer_hamaamarim'
    I = Identity(works, rebbes, {'piece:hemshech_samach_vav:0:ויולך_ה': {5666}})
    assert I.compatible('piece:hemshech_samach_vav:0:ויולך_ה', 'piece:rashab:5666:ויולך')
    assert not I.compatible('piece:hemshech_samach_vav:0:ויולך_ה', 'piece:rashab:5667:ויולך')
    assert not I.compatible('piece:likkutei_torah:0:ויולך', 'piece:torah_or:0:ויולך')
    assert not I.compatible('piece:rebbe:5725:באתי_לגני', 'piece:rebbe:5726:באתי_לגני')
    J = Joiner()
    sids = ['piece:hemshech_samach_vav:0:ויולך_ה', 'piece:rashab:5666:ויולך', 'piece:rebbe:5727:והיה_עקב',
            'piece:rebbe:5727:והיה_עקב_תשמעון', 'piece:rebbe:5727:והיה', 'piece:rebbe:5727:והיה_כי_תבוא',
            'piece:likkutei_torah:0:זה_היום_תחילת', 'piece:likkutei_torah:0:זה_היום_יתקע', 'piece:likkutei_torah:0:זה_היום']
    for s in sids:
        J.add(s)
    I.join_words(J, sids)
    assert J.find(sids[0]) == J.find(sids[1]) and J.how[sids[1]] == 'prefix'
    assert J.find(sids[2]) == J.find(sids[3]) and J.find(sids[4]) != J.find(sids[2])   # והיה: two maamarim start so
    assert len({J.find(s) for s in sids[6:]}) == 3                                       # זה היום: two longer ones
    J2 = Joiner()
    for s in ('a', 'b', 'c'):
        J2.add(s)
    J2.maamar['a'], J2.maamar['b'] = 'm1', 'm2'
    assert J2.join('a', 'c', 'x') and not J2.join('c', 'b', 'x')
    assert canonical(['piece:rashab:5666:ויולך', 'piece:hemshech_samach_vav:0:ויולך_ה'], None,
                     {'piece:hemshech_samach_vav:0:ויולך_ה'}, works, {}) == 'piece:hemshech_samach_vav:0:ויולך_ה'
    here = os.path.dirname(os.path.abspath(__file__))
    with open(os.path.join(here, '..', 'data', 'vocab', 'hemshechim.json'), encoding='utf-8') as fh:
        ms = maamar_sids(json.load(fh), S.piece_sid)
    assert ms[('samach-vav', 'hachodesh')][0] == 'piece:hemshech_samach_vav:0:החודש_הזה'
    assert ms[('ayin-beis', 'shoftim')][0] != ms[('ayin-beis', 'shoftim-veshotrim')][0]
    # a maamar the transcript reads (2026-12-24)
    d = {'key': 'piece:torah_or:0:א', 'decision': {'rids': [1000001], 'method': 'transcript', 'retitle': [['א', 'ב']],
                                                   'facets': {'section': ['sec:torah_or:noach']}}}
    assert validate_override(None, 'pieces', d) is None
    for bad in ({'method': 'heard'}, {'rids': []}, {'retitle': ['א', 'ב']}, {'retitle': [['א', 'א']]},
                {'facets': {'year': []}}, {'facets': {'section': ['parsha:noach']}}, {'rids': [6507]}):
        assert validate_override(None, 'pieces', {**d, 'decision': {**d['decision'], **bad}}), bad
    assert retitle('X א - #1', [['א', 'ב']], must=True) == 'X ב - #1' and retitle('X', None) == 'X' == retitle('X', [['א', 'ב']])
    try:
        retitle('X', [['א', 'ב']], must=True)
        raise AssertionError('words that are not in the title')
    except ValueError:
        pass
    # 5. year sections (d1-8)
    assert heb_year(5659) == 'תרנ"ט' and heb_year(5680) == 'תר"פ' and heb_year(5700) == 'ת"ש' and heb_year(5715) == 'תשט"ו'
    wk = {'sefer_hamaamarim': {'genre': 'maamar', 'year_series': ['rashab', 'rayatz', 'rebbe'], 'he': 'ספר המאמרים',
                               'en': 'Sefer HaMaamarim'},
          'sefer_hamaamarim_melukat': {'genre': 'maamar'}, 'pirkei_avos': {'genre': None}}
    roy = {5659: 'rashab', 5680: 'rayatz', 5562: 'admur_hazaken'}.get
    ps = {'piece:rashab:5659:א': ('sefer_hamaamarim', 'rashab', 5659),
          'piece:rayatz:5680:ב': ('sefer_hamaamarim', 'rayatz', 5680),
          'piece:rashab:0:ג': ('sefer_hamaamarim', 'rashab', None),          # no year: under the work
          'piece:rebbe:5729:ד': ('sefer_hamaamarim_melukat', 'rebbe', 5729),
          'piece:admur_hazaken:5562:ה': ('sefer_hamaamarim', 'admur_hazaken', 5562)}   # not a series rebbe
    rs = {1: ('piece:rashab:5659:א', ['sefer_hamaamarim'], ['rashab'], [5659]),
          2: (None, ['sefer_hamaamarim'], ['rashab', 'rayatz'], [5680]),     # two rebbes: the year's
          3: (None, ['sefer_hamaamarim', 'sefer_hamaamarim_melukat'], ['rebbe'], [5729]),   # Melukat: no
          4: ('piece:rebbe:5729:ד', ['sefer_hamaamarim'], ['rebbe'], [5729]),   # filed under Melukat: no
          5: (None, ['sefer_hamaamarim', 'pirkei_avos'], ['rebbe'], [5729]),
          6: (None, ['sefer_hamaamarim'], ['rebbe'], [5720, 5740]),          # two years: no
          7: (None, ['sefer_hamaamarim'], ['admur_hazaken'], [5562])}
    op, orr = year_sections(ps, rs, wk, roy)
    assert op == {'piece:rashab:5659:א': 'sec:sefer_hamaamarim:rashab:5659',
                  'piece:rayatz:5680:ב': 'sec:sefer_hamaamarim:rayatz:5680'}, op
    assert orr == {1: ('sec:sefer_hamaamarim:rashab:5659', 'piece'), 2: ('sec:sefer_hamaamarim:rayatz:5680', 'work_year'),
                   5: ('sec:sefer_hamaamarim:rebbe:5729', 'work_year')}, orr
    yr = {r['sid']: r for r in year_section_rows(orr, op, wk, {'rashab': ('אדמו"ר מהרש"ב', 'The Rebbe Rashab')},
                                                   ids.HashKeys('t'))}
    assert yr['sec:sefer_hamaamarim:rashab:5659']['label_he'] == 'ספר המאמרים תרנ"ט'
    assert yr['sec:sefer_hamaamarim:rashab:5659']['label_en'] == 'Sefer HaMaamarim 5659'
    assert yr['sec:sefer_hamaamarim:rashab:5659']['parent_sid'] == 'sec:sefer_hamaamarim:rashab'
    assert yr['sec:sefer_hamaamarim:rashab']['parent_sid'] == 'work:sefer_hamaamarim'
    assert yr['sec:sefer_hamaamarim:rashab']['hm_recordings'] == 1 and yr['sec:sefer_hamaamarim:rebbe:5729']['otzer_recordings'] == 0
    # overrides/pieces.json: a decision is sids to join, an object, or a list of both
    rf = {'rids': [1], 'method': 'transcript', 'retitle': [['a', 'b']]}
    assert decision_parts(['piece:x:0:b', rf]) == (['piece:x:0:b'], [rf]) and decision_parts(rf) == ([], [rf])
    for dec, ok in ((['piece:x:0:b', rf], True), ([rf, rf], True), ([rf, 'b'], False), ([{'rids': ['1']}], False),
                    ({**rf, 'facets': {'cal': ['cal:01-22']}}, False), ('piece:x:0:b', False)):
        assert (validate_override(None, 'pieces', {'key': 'piece:x:0:a', 'decision': dec}) is None) == ok, dec
    # 2026-12-28: a section's key, for the chapter of a sefer a transcript reads
    for dec, ok in ((rf, True), ([rf, rf], True), ({'rids': [1]}, False), ({**rf, 'label_he': 'a'}, False),
                    ([rf, 'sec:tanya/likkutei_amarim:2'], False), ({**rf, 'facets': {'section': ['sec:x:1']}}, False)):
        assert (validate_override(None, 'pieces', {'key': 'sec:tanya/likkutei_amarim:1', 'decision': dec}) is None) == ok, dec
    assert refile_section(['sec:tanya/likkutei_amarim:32', 'sec:x:1'], 'sec:tanya/likkutei_amarim:31') == \
        (['sec:x:1', 'sec:tanya/likkutei_amarim:31'], ['sec:tanya/likkutei_amarim:32'])
    print('pieces: self-tests passed')


if __name__ == '__main__':
    _selftest()
