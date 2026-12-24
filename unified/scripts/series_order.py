"""Where each series starts and ends in its work, and one rank over all series (pipeline d1-9).

Not a stage: the `recordings` stage calls `emit(ctx, rows)` once it has the recordings, and this re-emits
`series/` with seven columns added (data/README.md "series"; docs/series-order.md has the counts):

  start_section, end_section   the first and last section of the span, in book order (sids)
  sections_covered             distinct sections the span is made of
  span_recordings              member recordings that carry a section of the series' work (method `members`)
  span_method                  `members` | `scope` | null
  series_ord                   1..N, the rank of the series among all series
  series_ord_method            `speaker_work_span` (the rule in `rank_key`)

Span. A series' members are the recordings whose `series_id` is the series. Of each member's `section`
sids, keep those that descend from the series' `work` (a section of another work says nothing about where
this series is in its book), and of those only the most specific (a recording on `…:כלים:5` that also
carries `…:כלים` counts once, on `:5`). If any member keeps one, the span is those sections (method
`members`). Otherwise, if the series has a `section_scope` (the sections on its HM category path), the
span is the scope's sections under the work (method `scope`). Otherwise all five span columns are null.

Book order (data gap 20). A section's key is its chain of ancestors, root first, one step per ancestor:
the ancestor's `ord` from unified `subjects` (its place among its parent's children: front matter first,
then numbered sections by n, hemshech maamarim by vocab/hemshechim.json, named sections by label; what the
sites show as `Subject.ord`). So the title page (דף השער) comes before the compiler's introduction, and a
hemshech's maamarim follow the hemshech, not their sids' alphabet. A subject with no `ord` (only test
fixtures) falls back to the rule the sites build used before: a numbered section (sid ends in `:<digits>`)
is (1, n), any other subject (0, its sibling sort key, its sid), a work by vocab/works.json, a rebbe and a
per-Rebbe section by vocab/rebbes.json, a named section by its `normalize`d label.

Rank (`rank_key`): speaker (most recordings in unified `recordings/` first, ties by speaker_id, no
speaker last); then work in book order (no work last); then start section in book order (a series with
no span first, as a series on the whole work); then `series_no` (unnumbered last); then `recordings`
(largest first); then `ser_id`.

    python3 -I scripts/test_series_order.py      # tests
"""
import collections
import re
import unicodedata

import pieces as pieces_mod

ORD_METHOD = 'speaker_work_span'
COLUMNS = ('start_section', 'end_section', 'sections_covered', 'span_recordings', 'span_method',
           'series_ord', 'series_ord_method')

# ---------------------------------------------------------------- the sites' search normalizer
# A port of sites/packages/data/src/normalize.ts `normalize`, used only to order named sections the way
# the sites build orders them.
_SPACE = re.compile('[־‐-―−\\-/\\\\()\\[\\]{},]')
_DROP = re.compile('[֑-ׇ̀-ͯ\'"`׳״‘-‟′″]')
_FOLD = {'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ', 'װ': 'וו', 'ױ': 'וי', 'ײ': 'יי'}
_FOLDED = re.compile('[ךםןףץװ-ײ]')
_WS = re.compile(r'\s+')


def normalize(text):
    t = unicodedata.normalize('NFKD', text)
    t = _SPACE.sub(' ', t)
    t = _DROP.sub('', t)
    t = _FOLDED.sub(lambda m: _FOLD[m.group(0)], t)
    return _WS.sub(' ', t.lower()).strip()


# ---------------------------------------------------------------- book order

_NUM = re.compile(r':(\d+)$')
_CAL = re.compile(r'^(\d\d)(?:-(\d\d))?$')


class BookOrder:
    """Book-order keys of subjects. `subjects`: unified subjects rows (sid, facet, label_he, label_en,
    parent_sid); `vocab`: {'works': [...], 'rebbes': [...], 'parshiyos': [...], 'chumashim': [...]},
    each a list of {id} in the vocabulary's order."""

    def __init__(self, subjects, vocab):
        self.row = {r['sid']: r for r in subjects}
        self.order = {k: {x['id']: i for i, x in enumerate(vocab.get(k) or [])}
                      for k in ('works', 'rebbes', 'parshiyos', 'chumashim')}
        self._keys = {}

    def sibling_key(self, sid):
        """How a subject sorts among its siblings: its `ord` (the subjects stage's order of a parent's children,
        what the sites show as `Subject.ord`); a row with none (only in tests) falls back to the sites build's
        old `sortKey`."""
        row = self.row[sid]
        if row.get('ord') is not None:
            return (0, row['ord'], '')
        tail = sid[sid.index(':') + 1:]
        f = row['facet']
        if f in ('parsha', 'chumash', 'work', 'rebbe'):
            o = self.order[{'parsha': 'parshiyos', 'chumash': 'chumashim', 'work': 'works', 'rebbe': 'rebbes'}[f]]
            return (0, o.get(tail, 999), '')
        if f == 'calendar':
            m = _CAL.match(tail)
            return (0, int(m.group(1)) * 100 + int(m.group(2) or 0), '') if m else (1, 0, tail)
        if f == 'year':
            return (0, int(tail), '')
        m = _NUM.search(sid)
        if f == 'section' and m:
            return (0, int(m.group(1)), '')
        last = sid[sid.rindex(':') + 1:]
        if f == 'section' and last in self.order['rebbes']:
            return (0, self.order['rebbes'][last], '')
        return (1, 0, normalize(row['label_he'] or row['label_en'] or sid))

    def chain(self, sid):
        """sid and its ancestors, root first (stops at a missing parent or a cycle)."""
        out = []
        x = sid
        while x is not None and x in self.row and x not in out:
            out.insert(0, x)
            x = self.row[x]['parent_sid']
        return out

    def key(self, sid):
        """Book order, as a tuple of steps, one per ancestor, root first: (0, sibling key, sid) for a subject
        with an `ord` (every unified subject: front matter, numbered sections and named sections in the order
        `Subject.ord` gives them, data gap 20); without one, (1, n) for a numbered section and (0, sibling
        key, sid) for anything else (the sites build's old `sectionKey`, which put every named section, the
        title page and the compiler's introduction alike, before chapter 1 in label order)."""
        k = self._keys.get(sid)
        if k is None:
            steps = []
            for x in self.chain(sid):
                m = _NUM.search(x)
                if self.row[x].get('ord') is None and self.row[x]['facet'] == 'section' and m:
                    steps.append((1, int(m.group(1))))
                else:
                    steps.append((0, self.sibling_key(x), x))
            k = self._keys[sid] = tuple(steps)
        return k

    def under(self, sid, work):
        """Whether `sid` descends from `work` (and is not the work itself)."""
        return sid != work and work in self.chain(sid)


def most_specific(sids, bo):
    """Drop every sid that is an ancestor of another sid in the list."""
    s = set(sids)
    anc = {a for x in s for a in bo.chain(x)[:-1]}
    return sorted(s - anc)


# ---------------------------------------------------------------- span


def span(work, scope, member_sections, bo):
    """The five span columns of one series. `member_sections`: one list of section sids per member
    recording; `scope`: the series' `section_scope` (or None)."""
    none = {'start_section': None, 'end_section': None, 'sections_covered': None, 'span_recordings': None,
            'span_method': None}
    if work is None or work not in bo.row:
        return none
    secs, n = set(), 0
    for ss in member_sections:
        keep = most_specific([s for s in ss or () if s in bo.row and bo.under(s, work)], bo)
        if keep:
            n += 1
            secs.update(keep)
    method = 'members'
    if not secs:
        secs = set(most_specific([s for s in scope or () if s in bo.row and bo.under(s, work)], bo))
        method = 'scope'
    if not secs:
        return none
    o = sorted(secs, key=lambda s: (bo.key(s), s))
    return {'start_section': o[0], 'end_section': o[-1], 'sections_covered': len(o),
            'span_recordings': n if method == 'members' else None, 'span_method': method}


# ---------------------------------------------------------------- rank


def speaker_rank(recordings):
    """{speaker_id: rank from 0}: most recordings first, ties by speaker_id."""
    c = collections.Counter(r['speaker_id'] for r in recordings if r['speaker_id'] is not None)
    return {sp: i for i, (sp, _) in enumerate(sorted(c.items(), key=lambda x: (-x[1], x[0])))}


def rank_key(row, sp_rank, bo):
    """Sort key of a series row that already carries its span columns."""
    sp = row['speaker_id']
    w = row['work']
    start = row['start_section']
    return ((0, sp_rank[sp]) if sp in sp_rank else (1, 0),
            (0, bo.key(w)) if w is not None and w in bo.row else (1, ()),
            bo.key(start) if start is not None else (),
            (0, row['series_no']) if row['series_no'] is not None else (1, 0),
            -(row['recordings'] or 0),
            row['ser_id'])


def add_columns(series_rows, recordings, bo):
    """New series rows with the seven columns appended (input rows are not changed)."""
    members = collections.defaultdict(list)
    for r in recordings:
        if r['series_id'] is not None:
            members[r['series_id']].append(r['section'] or [])
    out = []
    for s in series_rows:
        x = dict(s)
        x.update(span(s['work'], s['section_scope'], members.get(s['ser_id'], []), bo))
        out.append(x)
    sp = speaker_rank(recordings)
    for i, x in enumerate(sorted(out, key=lambda x: rank_key(x, sp, bo)), 1):
        x['series_ord'] = i
        x['series_ord_method'] = ORD_METHOD
    return out


# ---- team 4 (d1-12): the order of a series' members and the series of a mirrored course. Begin block. ----
POS_METHODS = ('parsha_class_part', 'section_class_part', 'class_part')
BROAD = ('volume', 'rebbe', 'book')          # subjects `level`s too broad to place a row beside a finer section


def member_order(members, bo, hem_idx=None):
    """(method, [rids in order]) of one series' member rows (dicts with rid, parsha, section, class_uid,
    class_ord, part_no). The method is the first that fits:
      parsha_class_part   more than half the members carry a `parsha` and no more than half a numbered
                          section (a chapter, a year: those order a Sefer HaMaamarim series by year, not
                          by parsha) or a hemshech maamar (subjects `level` `maamar`: a hemshech runs in
                          its own order, not the parshiyos'; data gap 20): by parsha in book order (rows
                          with none after), then section, then class, then part;
      section_class_part  more than half carry a section: by the row's first section in book order (rows with
                          none after; a `volume`, `rebbe` or `book` section only when the row has no finer
                          one; a section that is an ancestor of another of the row's sections, such as the
                          chapter of a mishna, does not count: row 27), then class, then part;
      class_part          by class, then part.
    Classes in one place are ordered by their hemshech maamar (`hem_idx`: rid -> the maamar's index in
    vocab/hemshechim.json), then by their first recording (the lowest rid: upload order on both sites). A
    class's parts follow `class_ord`; a row in no class is a class of its own, by `part_no`."""
    hem_idx = hem_idx or {}
    n = len(members)

    def first(keys):
        ks = [k for k in keys if k is not None]
        return min(ks) if ks else None

    def sec(r):
        xs = [x for x in r['section'] or [] if x in bo.row]
        # a broad section (a volume, a Rebbe, a Torah Or / Likkutei Torah book) does not place a row that also
        # carries a finer one: Likkutei Torah's Shir HaShirim rows carry `sefer_devarim` too (data gap 20)
        fine = [x for x in xs if bo.row[x].get('level') not in BROAD]
        # row 27: of a section and its own ancestor (a Pirkei Avos chapter and its mishna) the finer places the
        # row: an ancestor's key is a prefix of its descendant's, so the plain minimum would take the chapter
        return first(bo.key(x) for x in most_specific(fine or xs, bo))

    def par(r):
        return first(bo.key(x) for x in r['parsha'] or [] if x in bo.row)
    def ordered(x):
        # a numbered section (a chapter, a year) or a hemshech maamar (subjects `level` `maamar`, in hemshech
        # order): either places a row in its book better than its parsha does
        return x in bo.row and (_NUM.search(x) is not None or bo.row[x].get('level') == 'maamar')
    numbered = sum(1 for r in members if any(ordered(x) for x in r['section'] or []))
    if numbered * 2 <= n and sum(1 for r in members if par(r) is not None) * 2 > n:
        how = 'parsha_class_part'
    elif sum(1 for r in members if sec(r) is not None) * 2 > n:
        how = 'section_class_part'
    else:
        how = 'class_part'

    def place(r):
        if how == 'class_part':
            return ()
        p, s = par(r), sec(r)
        out = ()
        if how == 'parsha_class_part':
            out = (0, p) if p is not None else (1, ())
        return out + ((0, s) if s is not None else (1, ()))
    cls = {}
    for r in members:
        c = ('c', r['class_uid']) if r['class_uid'] is not None else ('r', r['rid'])
        h = hem_idx.get(r['rid'])
        k = cls.get(c)
        cls[c] = (min(k[0], h if h is not None else 10 ** 6) if k else (h if h is not None else 10 ** 6),
                  min(k[1], r['rid']) if k else r['rid'])

    def key(r):
        c = ('c', r['class_uid']) if r['class_uid'] is not None else ('r', r['rid'])
        part = r['class_ord'] if r['class_uid'] is not None else (r['part_no'] or 0)
        return (place(r), cls[c], part, r['rid'])
    return how, [r['rid'] for r in sorted(members, key=key)]


def positions(ctx, rows):
    """Set `series_pos` (the row's place in its `series_id`, from 1), `series_ids` and `series_ids_method` on
    the recordings rows; return {ser_id: series_pos_method}.

    `series_ids`: the row's own series, then, on the canonical row of a tier-A cluster, the series of the
    cluster's other members (method `cluster`: a course mirrored on the other site, whose canonical row is
    the copy that is not in the series). `series_ids_method`: {ser_id: 'own' | 'class_primary' | 'cluster'}
    (`class_primary`: its own series, moved there from a mirror copy by series.py `class_primary_moves`, row 26).
    Both null when the row is in no series."""
    bo = book_order(ctx)
    hem = {}
    hs = ctx.read_json('vocab/hemshechim.json')['hemshechim']
    idx = {(h['key'], m['key']): i for h in hs for i, m in enumerate(h['maamarim'])}
    for rid, (hk, _w, key, _how, _m) in (ctx.state.get('pieces.hemshech') or {}).items():
        if (hk, key) in idx:
            hem[rid] = idx[(hk, key)]
    by = collections.defaultdict(list)
    for r in rows:
        if r['series_id'] is not None:
            by[r['series_id']].append(r)
    pos, how_of = {}, {}
    for sid, mem in by.items():
        how, order = member_order(mem, bo, hem)
        how_of[sid] = how
        for i, rid in enumerate(order, 1):
            pos[rid] = i
    by_rid = {r['rid']: r for r in rows}
    cp = ctx.state.get('series.class_primary') or {}     # row 26: own series given by series.py class_primary
    extra = collections.defaultdict(set)
    for c in ctx.rows('clusters'):
        if c['tier'] != 'A':
            continue
        can = by_rid.get(c['canonical_rid'])
        if can is None:
            continue
        for m in c['member_rids']:
            o = by_rid.get(m)
            if o is not None and o['series_id'] is not None and o['series_id'] != can['series_id']:
                extra[can['rid']].add(o['series_id'])
    for r in rows:
        own = [r['series_id']] if r['series_id'] is not None else []
        more = sorted(extra.get(r['rid'], ()))
        r['series_pos'] = pos.get(r['rid'])
        r['series_ids'] = (own + more) or None
        how = 'class_primary' if r['src'] == 'hm' and r['hm_item_id'] in cp else 'own'
        r['series_ids_method'] = ({str(x): how for x in own} | {str(x): 'cluster' for x in more}) or None
    ctx.fact('recordings_series_ids_cluster', sum(1 for r in rows if extra.get(r['rid'])))
    ctx.fact('recordings_series_ids_cluster_no_own', sum(1 for r in rows if extra.get(r['rid']) and r['series_id'] is None))
    for k in POS_METHODS:
        ctx.fact(f'series_pos_{k}', sum(1 for v in how_of.values() if v == k))
    ctx.state['series_order.pos_method'] = how_of
    return how_of


def book_order(ctx):
    vocab = {'works': ctx.read_json('vocab/works.json')['works'],
             'rebbes': ctx.read_json('vocab/rebbes.json')['rebbes'],
             'parshiyos': ctx.read_json('vocab/parshiyos.json')['parshiyos'],
             'chumashim': ctx.read_json('vocab/parshiyos.json')['chumashim']}
    return BookOrder(ctx.rows('subjects'), vocab)
# ---- team 4: end block. ----


def emit(ctx, recordings):
    vocab = {'works': ctx.read_json('vocab/works.json')['works'],
             'rebbes': ctx.read_json('vocab/rebbes.json')['rebbes'],
             'parshiyos': ctx.read_json('vocab/parshiyos.json')['parshiyos'],
             'chumashim': ctx.read_json('vocab/parshiyos.json')['chumashim']}
    bo = BookOrder(ctx.rows('subjects'), vocab)
    rows = add_columns(ctx.rows('series'), recordings, bo)
    pm = ctx.state.get('series_order.pos_method') or {}      # team 4 (d1-12): how series_pos is ordered
    for x in rows:
        x['series_pos_method'] = pm.get(x['ser_id'])
    # 2026-12-24: a series whose every recording was refiled by its transcript is named by the right maamar
    # (overrides/pieces.json `retitle`); its `label` and `path` stay the folder's own words
    members = collections.defaultdict(list)
    for r in recordings:
        members[r['series_id']].append(r['rid'])
    for x in rows:
        name = pieces_mod.retitle(x['name'], pieces_mod.class_retitle(ctx, members[x['ser_id']])) if x['name'] else x['name']
        if name != x['name']:
            x['name'], x['name_method'] = name, 'transcript'
    ctx.emit('series', rows, 'ser_id')
    by = collections.Counter(r['span_method'] for r in rows)
    ctx.fact('series_span_members', by['members'])
    ctx.fact('series_span_scope', by['scope'])
    ctx.fact('series_span_none', by[None])
    ctx.log(f'series spans: {by["members"]} from members, {by["scope"]} from scope, {by[None]} none; '
            f'{len(rows)} ranked')
