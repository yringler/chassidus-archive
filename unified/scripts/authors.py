"""Not a stage: whose sefer it is, for the names several Rebbeim's sefarim share (2026-12-30, docs/authors.md).

Sefer HaMaamarim is four series, one of each of four Rebbeim; the Rebbe and the Rebbe Rayatz each have a Sefer
HaSichos; both have maamarim printed as a kuntres. The sources name the sefer only, so the earlier stages tag
`work:sefer_hamaamarim` whoever wrote it, and a work with several authors can hang under none of them. This module
replaces the shared tag with the Rebbe's own work, by `by_rebbe` of data/vocab/works.json ({rebbe id: work id, or null:
drop the tag, his kuntresim are works of their own}).

    work:sefer_hamaamarim                -> work:sefer_hamaamarim_rashab      (parent rebbe:rashab)
    sec:sefer_hamaamarim:rashab:5659     -> sec:sefer_hamaamarim_rashab:5659  (parent his work)
    sec:sefer_hamaamarim:rashab          -> gone: the work takes its place
    work:kuntresim/<a kuntres>           -> work:kuntresim_rayatz/<it>  (when it is his)

Whose it is (`author_of`), the first that says:
    section   the row's section is of one Rebbe's series
    rebbe     the row's one author tag, when he has such a sefer
    piece     the Rebbe of its maamar
    year      the Rebbe of its one year (rebbes.json `years`)
The Rebbe's own begin in 5711: a row tagged his with only earlier years is the Rebbe Rayatz's, where he has that sefer
(owner, 2026-12-29: the Rayatz's Sefer HaSichos are his). A row none of these places keeps the shared tag.

`recordings` calls `apply` after rec_facts (every facet final) and before classes, courses and series spans, which read
the works. The other sources' builds (chasidut, ytchassidus, drive-sync) call `refile` on their own rows.
Tests: python3 -I scripts/test_authors.py
"""
import collections

METHOD = 'work_author'          # recording_facts `rebbe_method`: the author came from the work the row was filed under


class Authors:
    def __init__(self, works, rebbes):
        """works, rebbes: the row lists of vocab/works.json and vocab/rebbes.json."""
        self.shared = {w['id']: w['by_rebbe'] for w in works if w.get('by_rebbe')}
        self.works = {w['id']: w for w in works}
        self.years = {r['id']: r['years'] for r in rebbes if r.get('years')}

    def of_year(self, y):
        return next((r for r, (a, b) in self.years.items() if a <= y <= b), None)

    def author_of(self, shared, sections, rebbes, piece_rebbe, years):
        """The rebbe id whose `shared` work a row is on, or None. Sids without their prefix, but for `sections`."""
        by = self.shared[shared]
        ys = [int(y) for y in years if str(y).isdigit()]
        found = {s.split(':')[2] for s in sections if s.startswith(f'sec:{shared}:') and s.split(':')[2] in by}
        found |= {r for r, w in by.items() for s in sections if w and w != shared and s.startswith(f'sec:{w}:')}
        if len(found) == 1:
            return found.pop()
        mine = [r for r in rebbes if r in by]
        who = mine[0] if len(mine) == 1 else piece_rebbe if piece_rebbe in by else None
        if who is None and len(ys) == 1:
            who = self.of_year(ys[0])
        if who == 'rebbe' and ys and max(ys) < self.years['rebbe'][0] and 'rayatz' in by:
            who = 'rayatz'
        return who if who in by else None

    def section(self, s):
        """A section sid under the Rebbe's own work: a year section's new sid, a Rebbe section's work sid."""
        p = s.split(':')
        by = self.shared.get(p[1]) if p[0] == 'sec' else None
        if not by or len(p) < 3 or not by.get(p[2]):
            return s
        return f'sec:{by[p[2]]}:{":".join(p[3:])}' if len(p) > 3 else f'work:{by[p[2]]}'

    def work(self, w, who):
        """The work sids that replace `w` ('work:…') on a row of `who`: none when his have works of their own."""
        root, _, part = w[5:].partition('/')
        by = self.shared.get(root)
        if by is None or who not in by or part and not by[who]:
            return [w]
        return [f'work:{by[who]}' + (f'/{part}' if part else '')] if by[who] else []

    def same(self, a, b):
        """Whether work `a` (no prefix) is `b`, a part of it, or the shared name of either: a title that says
        "Sefer HaMaamarim" does not disagree with sefer_hamaamarim_rayatz."""
        def names(w):
            root = w.split('/')[0]
            return {w} | {k for k, by in self.shared.items() if root in by.values()}
        return any(x == y or x.startswith(y + '/') or y.startswith(x + '/') for x in names(a) for y in names(b))

    def refile(self, sids, piece_rebbe=None):
        """({old sid: [new sids]} for the sids of one row that change, its author or None). `sids`: every sid of it."""
        pick = lambda p: [s[len(p):] for s in sids if s.startswith(p)]           # noqa: E731
        secs, out, author = [s for s in sids if s.startswith('sec:')], {}, None
        for w in [w for w in pick('work:') if w.split('/')[0] in self.shared]:
            root = w.split('/')[0]
            who = (self.works.get(w) or {}).get('rebbe') if w != root else None      # a part works.json names has its own
            who = who or self.author_of(root, secs, pick('rebbe:'), piece_rebbe, pick('year:'))
            author = author or who
            new = self.work(f'work:{w}', who)
            if new != [f'work:{w}']:
                out[f'work:{w}'] = new
        for s in secs:
            if self.section(s) != s:
                out[s] = [self.section(s)]
        return out, author


def replaced(sids, change):
    """The list with `change` applied, order kept, nothing twice."""
    return list(dict.fromkeys(x for s in sids or [] for x in change.get(s, [s])))


def rekeyed(d, change):
    """A {sid: method} object with `change` applied to its keys, sorted; None stays None."""
    return dict(sorted((x, m) for s, m in d.items() for x in change.get(s, [s]))) if d else d


def refile_methods(sm, A, piece_rebbe=None):
    """`refile` on another source's row, a {sid: method} object, in place and in order. The author is added where the
    row names none (method `work_author`), and replaces the Rebbe on a sefer of an earlier year."""
    change, who = A.refile(sm, piece_rebbe)
    new = {}
    for s, m in sm.items():
        for x in change.get(s, [s]):
            new.setdefault(x, m)
    if who and not any(s.startswith('rebbe:') for s in new):
        new[f'rebbe:{who}'] = METHOD
    elif who == 'rayatz' and [s for s in new if s.startswith('rebbe:')] == ['rebbe:rebbe']:
        new = {('rebbe:rayatz' if s == 'rebbe:rebbe' else s): (METHOD if s == 'rebbe:rebbe' else m) for s, m in new.items()}
    sm.clear()
    sm.update(new)
    return who


def load(ctx):
    return Authors(ctx.read_json('vocab/works.json')['works'], ctx.read_json('vocab/rebbes.json')['rebbes'])


def apply(ctx, rows, facts):
    """Refile the recordings rows (and their recording_facts rows) in place; re-emit subjects, subject_sources, pieces,
    ext_maamarim and series to match."""
    import ids
    A = load(ctx)
    n = collections.Counter()
    fact_of = {f['rid']: f for f in facts}
    piece_rebbe = {p['sid']: p['rebbe'] for p in ctx.rows('pieces')}
    of_series = collections.defaultdict(collections.Counter)
    parts = {}                                           # a part of a shared work (work:kuntresim/<kuntres>) -> its new sid
    added = collections.Counter()                        # (src, rebbe sid) -> rows that got their author here
    for r in rows:
        change, who = A.refile(r['rebbe'] + r['work'] + r['section'] + r['year'], piece_rebbe.get(r['piece_sid']))
        for w in r['work']:
            if w[5:] in A.shared:
                of_series[(r['series_id'], w)][tuple(A.work(w, who))] += 1
                n['shared_rows'] += 1
                n['shared_rows_no_author'] += who is None
        for w in r['work']:
            if '/' in w and w in change:
                assert parts.setdefault(w, change[w]) == change[w], f'{w}: two authors'
        f = fact_of.get(r['rid'])
        if change:
            r['work'] = sorted(replaced(r['work'], change))
            r['section'] = replaced(r['section'], change)
            r['section'] = [s for s in r['section'] if s.startswith('sec:')]
            r['section_method'] = rekeyed(r['section_method'], change)
            if f:
                f['facet_fill_method'] = rekeyed(f['facet_fill_method'], change)
        if who and (not r['rebbe'] or who == 'rayatz' and r['rebbe'] == ['rebbe:rebbe']):
            if f is None:                               # recording_facts holds only the rows with a fact
                f = fact_of[r['rid']] = {**dict.fromkeys(facts[0]), 'rid': r['rid']}
                facts.append(f)
            if r['rebbe']:
                f['source_rebbe'] = r['rebbe']
                added[(r['src'], r['rebbe'][0])] -= 1
            r['rebbe'], f['rebbe_method'] = [f'rebbe:{who}'], METHOD
            added[(r['src'], r['rebbe'][0])] += 1
            n['rebbe_filled'] += 1

    facts.sort(key=lambda f: f['rid'])

    # series: the Rebbe's own work when every recording of it is his; one that runs over several Rebbeim keeps the name
    new_series = []
    for s in ctx.rows('series'):
        got = of_series.get((s['ser_id'], s['work'])) if s['work'] else None
        if got:
            one = next(iter(got)) if len(got) == 1 else ()
            if one:
                s = dict(s, work=one[0])
            n['series_one_author' if one else 'series_shared'] += 1
        if s['section_scope']:
            s = dict(s, section_scope=[A.section(x) for x in s['section_scope']])
        new_series.append(s)
    ctx.emit('series', new_series, 'ser_id')

    # pieces and the external lists: the work and the section of a maamar are its Rebbe's
    def own(w, rebbe):
        by = A.shared.get(w) or {}
        return by.get(rebbe) or w
    ctx.emit('pieces', [dict(p, work=own(p['work'], p['rebbe']), work_list=own(p['work_list'], p['rebbe']),
                             section=A.section(p['section']) if p['section'] else p['section'])
                        for p in ctx.rows('pieces')], 'key')
    ctx.emit('ext_maamarim', [dict(e, book=own(e['book'], e['rebbe'])) for e in ctx.rows('ext_maamarim')], 'key')

    # source labels: by the Rebbe of the path, else the year
    src_rows, src_of = [], collections.defaultdict(lambda: collections.defaultdict(list))
    for x in ctx.rows('subject_sources'):
        change, _who = A.refile(x['path_sids'] or [])
        if change:
            # a label of a dropped tag (a folder of kuntresim) keeps it: the label is what it was
            change = {k: v or [k] for k, v in change.items()}
            x = dict(x, sids=replaced(x['sids'], change), path_sids=replaced(x['path_sids'], change))
        for s in x['sids'] or []:
            src_of[s]['otzer' if x['src'] == 'otzer' else 'hm'].append(x['src_id'])
        src_rows.append(x)
    ctx.emit('subject_sources', src_rows, 'key')
    _subjects(ctx, A, rows, src_of, added, parts, ids.HashKeys('subjects'))
    for k, v in sorted(n.items()):
        ctx.fact(f'authors_{k}', v)
    ctx.log(f'authors: {dict(sorted(n.items()))}')


def _subjects(ctx, A, rows, src_of, added, parts, HK):
    """subjects/ with the Rebbeim's works in place of the shared ones: sections renamed and moved, the Rebbe sections
    gone, the counts and source lists of the works taken again, and the works ranked among their new siblings."""
    count = collections.defaultdict(collections.Counter)
    for r in rows:
        for w in r['work']:
            count[w][r['src']] += 1
    touched = {f'work:{w}' for w in A.shared} | {f'work:{x}' for by in A.shared.values() for x in by.values() if x}
    touched |= {x for new in parts.values() for x in new}
    out = []
    for s in ctx.rows('subjects'):
        s = dict(s)
        new = parts[s['sid']][0] if s['sid'] in parts else A.section(s['sid'])
        if s['sid'].startswith('sec:') and new.startswith('work:'):
            continue                                   # the Rebbe's section: his work stands for it
        s['sid'] = new
        s['key'] = HK.key(new)
        if s['parent_sid']:
            s['parent_sid'] = A.section(s['parent_sid'])
            if s['sid'].startswith('work:') and '/' in s['sid']:
                s['parent_sid'] = s['sid'].rsplit('/', 1)[0]
            p = s['parent_sid'][5:] if s['parent_sid'].startswith('work:') else None
            if s['facet'] == 'piece' and p in A.shared:        # a maamar with no year: under its Rebbe's work
                by = A.shared[p]
                s['parent_sid'] = f"work:{by.get(s['sid'].split(':')[1]) or p}"
        if new in touched:
            s['otzer_recordings'], s['hm_recordings'] = count[new]['otzer'], count[new]['hm']
            s['otzer_sources'] = sorted(src_of[new]['otzer'])[:120]
            s['hm_sources'] = sorted(src_of[new]['hm'])[:120]
        if s['facet'] == 'rebbe':
            s['otzer_recordings'] += added[('otzer', new)]
            s['hm_recordings'] += added[('hm', new)]
        out.append(s)
    index = {f"work:{w}": i for i, w in enumerate(A.works)}
    by_parent = collections.defaultdict(list)
    for s in out:
        by_parent[s['parent_sid']].append(s)
    for p in {s['parent_sid'] for s in out if s['sid'] in touched}:
        kids = by_parent[p]
        kids.sort(key=lambda s: (s['facet'] == 'piece', index.get(s['sid'], 999) if s['facet'] == 'work' else s['ord']))
        for i, s in enumerate(kids, 1):
            s['ord'] = i
    out.sort(key=lambda s: s['key'])
    ctx.emit('subjects', out, 'key')
