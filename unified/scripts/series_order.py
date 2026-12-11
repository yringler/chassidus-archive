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

Book order. The same rule the sites data build uses for `Subject.ord` and a series' member order
(`sites/packages/data/src/build.ts` `sortKey`, `sectionKey`), from the same sources: unified `subjects`
(`parent_sid`, the sid) and the order of `data/vocab/` works, rebbes, parshiyos and chumashim. A section's
key is its chain of ancestors, root first; one step per ancestor: a numbered section (sid ends in
`:<digits>`) is (1, n), so front matter (named sections such as הקדמה) comes before chapter 1 and chapter
6 before chapter 10; any other subject is (0, its sibling sort key, its sid): a work by its place in
vocab/works.json, a rebbe by vocab/rebbes.json, a per-Rebbe section (`sec:sefer_hamaamarim:rashab`) by
vocab/rebbes.json, a named section by its `normalize`d label.

Rank (`rank_key`): speaker (most recordings in unified `recordings/` first, ties by speaker_id, no
speaker last); then work in book order (no work last); then start section in book order (a series with
no span first, as a series on the whole work); then `series_no` (unnumbered last); then `recordings`
(largest first); then `ser_id`.

    python3 -I scripts/test_series_order.py      # tests
"""
import collections
import re
import unicodedata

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
        """The sites build's `sortKey`: how a subject sorts among its siblings."""
        row = self.row[sid]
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
        """The sites build's `sectionKey`, as a tuple of steps: (1, n) for a numbered section,
        (0, sibling key, sid) for anything else."""
        k = self._keys.get(sid)
        if k is None:
            steps = []
            for x in self.chain(sid):
                m = _NUM.search(x)
                if self.row[x]['facet'] == 'section' and m:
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


def emit(ctx, recordings):
    vocab = {'works': ctx.read_json('vocab/works.json')['works'],
             'rebbes': ctx.read_json('vocab/rebbes.json')['rebbes'],
             'parshiyos': ctx.read_json('vocab/parshiyos.json')['parshiyos'],
             'chumashim': ctx.read_json('vocab/parshiyos.json')['chumashim']}
    bo = BookOrder(ctx.rows('subjects'), vocab)
    rows = add_columns(ctx.rows('series'), recordings, bo)
    ctx.emit('series', rows, 'ser_id')
    by = collections.Counter(r['span_method'] for r in rows)
    ctx.fact('series_span_members', by['members'])
    ctx.fact('series_span_scope', by['scope'])
    ctx.fact('series_span_none', by[None])
    ctx.log(f'series spans: {by["members"]} from members, {by["scope"]} from scope, {by[None]} none; '
            f'{len(rows)} ranked')
