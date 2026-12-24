"""Classes (units) and each recording's primary class (pipeline d1-12, team 4: order, series and courses).

Not a stage. `series` calls `hm_class_members` and `primary_hm` (a class with no series becomes a series,
series.py), and `recordings` calls `apply(ctx, rows)` before it emits, which sets four recordings columns and
returns the rows of `classes/` (data/README.md "classes"; docs/series-order.md "Classes and parts").

A class is a set of two or more recordings that are the parts of one class:
  otzer_parts   an otzer shiur whose parts list (`part_ids`) holds two or more recordings; uid 1,000,000 +
                shiur_id; parts by `part_no` (corrected by rec_facts.py from the titles), then the list's order.
  chelek_run    (new) otzer uploads many classes one part at a time, each part its own shiur, titled
                '<stem> – חלק א\'', '<stem> – חלק ב\'' ... Recordings of single-recording shiurim with the same
                speaker, `lang` and stem (`title_part_chelek`, on team 3's `rec_facts.OZ_CHELEK`; compared after `norm.norm`) whose part
                numbers are two or more distinct numbers are one class; uid 1,000,000 + the smallest shiur_id
                of the run (that shiur holds one recording, so it is never an otzer_parts class); parts by the
                title's number, then rid. The run's title is the stem (title_method `chelek_stem`).
  hm_category   an HM category holding two or more recordings; uid = category id; parts by the category's
                own order (`category_positions`), then `part_no`, then rid.

Primary class (recordings `class_uid`, `class_ord`, `class_method`). An otzer recording is in at most one
class (`otzer_parts` or `chelek_run`). An HM item can be filed in several categories (an album and a class,
a farbrengen under its year and under its date); its primary class is, of its categories that are classes:
  1. one under the series category of more than half its members (`class_under`), so the class follows the
     course;
  2. then the one with the fewest recordings (the most specific: a 300-item 'Trending' shelf loses to the
     class);
  3. then the one its members list earliest (`class_rank`: the sum of its place among each member's classes in
     `category_ids`), then the lowest uid.
  Every step is a fact of the class, so all the parts of a class, and of the categories that mirror it, get one
  primary (data gap 19; before, steps 1 and 3 read the item's own series and listing order and split mirrors).
`class_method`: `otzer_parts`, `chelek_run`, `hm_only` (the item is in one class), `hm_primary` (several;
chosen by the rule). All null when the recording is in no class.

Class columns added (classes/): `class_method`, `speaker_id` (the members' most common speaker), `lang` and
`lang_method` (`members_all`: every member has it; `members_most`: the most common), `work` and `work_method`
(the most specific work every member carries, `members_all`; else the most specific one more than half carry,
`members_most`; else null), `piece_sid` (the piece more than half the members carry), `primary_parts` (members
whose primary class it is), and the run of a maamar: `run_no`, `runs`, `run_method`. A speaker's classes in
one source on one piece (`piece_sid`, the same `lang`) are runs of it when there are two or more (only classes
that are the primary class of more than half their members count: a category that mirrors another, holding
the same recordings, is not a second run): numbered
by the `series_no` of their series (`series_no`: HM `Series #1`/`#2`), else otzer classes whose title says
'מסלול אחרת' after those that do not (`title_marker`), else by uid (`uid_order`). null with one run. A class titled
as an introduction (`text_fields.intro_marker`) is no run (`run_method` `introduction`, data gap 23).

Title rule added (title_method `speaker_parent`): an HM category typed `speaker` (its title is a teacher's
name, `ר' זלמן גופין`, `Reb Fishel Oster`) is named by its parent category's title (`סדר השתלשלות`,
`Posach Eliyahu (5715)`); `source_title` keeps the name.

ctx.state['units.of_rid']: {rid: [(uid, ord), ...]} every class of each recording (all, not only the primary).

    python3 -I scripts/test_units.py      # tests
"""
import collections
import re

import class_titles
import ids
import norm
import pieces as pieces_mod
import text_fields

RUN_BASE = 1_000_000


# ---------------------------------------------------------------- HM classes and primary class

def hm_class_members(items, cats, part_no):
    """{category id: [item ids in class order]} for categories holding two or more of `items` (HM items with
    audio). `part_no(item)` -> the item's part number or None."""
    members = collections.defaultdict(list)
    for it in items:
        for c in it['category_ids'] or []:
            if c in cats:
                members[c].append(it)
    out = {}
    for c, mem in members.items():
        if len(mem) < 2:
            continue

        def pos(it, c=c):
            cs = it['category_ids'] or []
            ps = it.get('category_positions') or []
            i = cs.index(c)
            return ps[i] if i < len(ps) and ps[i] is not None else 10 ** 9
        out[c] = [it['id'] for it in sorted(mem, key=lambda it: (pos(it), part_no(it) or 0, it['id']))]
    return out


def class_rank(members, items):
    """{category id: listing rank} of each class in `members` ({category id: [item ids]}): the sum, over its
    members, of the class's place among that member's classes (`category_ids` order, counting only categories
    that are classes). Low = its members list it early (`items`: {item id: item})."""
    rank = collections.Counter()
    for c, mem in members.items():
        for i in mem:
            cs = [x for x in items[i]['category_ids'] or [] if x in members]
            rank[c] += cs.index(c)
    return dict(rank)


def class_under(members, cats, ser_cat_of):
    """{category id: True} for each class in `members` that lies under the series category of more than half
    its members (`ser_cat_of(item id)` -> the category of the item's series, or None)."""
    out = {}
    for c, mem in members.items():
        n = sum(1 for i in mem if (sc := ser_cat_of(i)) is not None and sc in cats[c]['path_ids'])
        out[c] = n * 2 > len(mem)
    return out


def primary_hm(item, members, cats, ser_cat=None, rank=None, under=None):
    """(category id, method) of the item's primary class, or (None, None).

    With `rank` (`class_rank`) and `under` (`class_under`) every step of the rule is a fact of the class, not of
    the item, so all the members of a class (and of its mirrors, the categories holding the same recordings)
    get the same primary (data gap 19). Without them (the rule before gap 19, kept for the tests): `ser_cat`,
    the category of the item's series, decides `under`, and the item's own `category_ids` order breaks ties."""
    cs = [c for c in item['category_ids'] or [] if c in members]
    if not cs:
        return None, None
    if len(cs) == 1:
        return cs[0], 'hm_only'
    order = {c: i for i, c in reversed(list(enumerate(item['category_ids'])))}

    def key(c):
        u = under[c] if under is not None else (ser_cat is not None and ser_cat in cats[c]['path_ids'])
        return (0 if u else 1, len(members[c]), rank[c] if rank is not None else order[c], c)
    return min(cs, key=key), 'hm_primary'


# ---------------------------------------------------------------- otzer runs

def title_part_chelek(title):
    """(stem, n, 'chelek') for an otzer title whose last `- חלק <n>` (team 3's `rec_facts.OZ_CHELEK`, the number
    by `rec_facts.heb_num`: one parser for both) is its end, or is followed only by a short tag in a dash or
    brackets; else (None, None, None). The stem is the title (quotes unified) before the marker. A stem ending in
    `שיחות` is a Likkutei Sichos volume, not a part."""
    import rec_facts
    t = norm.unify_quotes(title or '').strip()
    ms = list(rec_facts.OZ_CHELEK.finditer(t))
    if not ms:
        return None, None, None
    m = ms[-1]
    stem = t[:m.start()].strip(' -–—,')
    n = rec_facts.heb_num(m.group(1))
    if not stem or not n or re.search(r'שיחות$', stem):
        return None, None, None
    return stem, n, 'chelek'


def chelek_runs(rows, single_shiur):
    """Group otzer recordings into `chelek_run` classes. `rows`: otzer rows carrying `title_stem`,
    `title_part`, `title_part_method`; `single_shiur(row)`: whether the row's shiur holds only it.
    -> {uid: [rows in part order]}."""
    groups = collections.defaultdict(list)
    for r in rows:
        if r['title_part_method'] != 'chelek' or not single_shiur(r) or r['otzer_shiur_id'] is None:
            continue
        groups[(r['speaker_id'] or 0, r['lang'] or '', norm.norm(r['title_stem']))].append(r)
    out = {}
    for _k, mem in groups.items():
        if len({r['title_part'] for r in mem}) < 2:
            continue
        mem = sorted(mem, key=lambda r: (r['title_part'], r['rid']))
        out[ids.uid_otzer(min(r['otzer_shiur_id'] for r in mem))] = mem
    return out


# ---------------------------------------------------------------- class columns

def _most(values):
    c = collections.Counter(v for v in values if v is not None)
    if not c:
        return None, None
    v, n = sorted(c.items(), key=lambda x: (-x[1], str(x[0])))[0]
    return v, ('members_all' if n == len(values) else 'members_most')


def _work(members, best_work):
    n = len(members)
    c = collections.Counter(w for r in members for w in set(r['work'] or []))
    allw = [w for w, k in c.items() if k == n]
    if allw:
        return best_work(allw), 'members_all'
    most = [w for w, k in c.items() if k * 2 > n]
    if most:
        return best_work(most), 'members_most'
    return None, None


def number_runs(classes, series_no, marker, intro=lambda c: False):
    """Set run_no / runs / run_method on class dicts (each with uid, src, speaker_id, lang, piece_sid).
    `series_no(cls)` -> the series number of the class's series or None; `marker(cls)` -> True for an
    otzer class titled as another run; `intro(cls)` -> True for a class titled as an introduction: it is no
    run of the maamar (run_method `introduction`, run_no and runs null) and the others are numbered without it."""
    for c in classes:
        c['run_no'] = c['runs'] = c['run_method'] = None
    groups = collections.defaultdict(list)
    for c in classes:
        if c['piece_sid'] and c['speaker_id'] is not None and c['primary_parts'] * 2 > c['parts']:
            groups[(c['speaker_id'], c['src'], c['lang'] or '', c['piece_sid'])].append(c)
    for g in groups.values():
        if len(g) < 2:
            continue
        intros = [c for c in g if intro(c)]
        for c in intros:
            c['run_method'] = 'introduction'
        g = [c for c in g if c not in intros]
        if len(g) < 2:
            continue
        nos = [series_no(c) for c in g]
        if all(n is not None for n in nos) and len(set(nos)) == len(nos):
            how, key = 'series_no', lambda c: (series_no(c), c['uid'])
        elif any(marker(c) for c in g):
            how, key = 'title_marker', lambda c: (marker(c), c['uid'])
        else:
            how, key = 'uid_order', lambda c: c['uid']
        for i, c in enumerate(sorted(g, key=key), 1):
            c['run_no'], c['runs'], c['run_method'] = i, len(g), how


def apply(ctx, rows):
    """Set the chelek title parse, the primary class columns on `rows` (recordings dicts, in place), and
    return the `classes/` rows."""
    import series as series_mod                  # best_work
    inp = ctx.inputs
    cats = inp.by_key('hm_categories')
    items = inp.by_key('hm_items')
    src = {r['src_id']: r for r in ctx.rows('subject_sources') if r['src_kind'] == 'hm_category'}
    by_rid = {r['rid']: r for r in rows}

    # the Hebrew part marker on otzer titles (team 3's parser, rec_facts.OZ_CHELEK), where no other marker was read
    for r in rows:
        if r['src'] == 'otzer' and r['title_part_method'] is None:
            stem, n, how = title_part_chelek(r['title'])
            if how:
                r.update({'title_stem': stem, 'title_part': n, 'title_part_method': how})

    classes = []                                 # (uid, src, method, source title, [rows])
    shiur_size = {}
    for s in inp.oz_shiurim:
        mem = [by_rid[ids.rid_otzer(p)] for p in s['part_ids'] if ids.rid_otzer(p) in by_rid]
        shiur_size[s['shiur_id']] = len(mem)
        if len(mem) >= 2:
            # parts by part_no (corrected by rec_facts.py, team 3: the titles' `חלק <n>` when every part has a
            # distinct one), then the parts list, then rid: the same order as rec_facts' class_ord
            pos = {p: i for i, p in enumerate(s['part_ids'])}
            mem.sort(key=lambda r: (r['part_no'] if r['part_no'] is not None else 10 ** 6,
                                    pos.get(r['otzer_media_id'], 10 ** 6), r['rid']))
            src_title = (s['display_title'] or '').strip() or mem[0]['title']
            classes.append((ids.uid_otzer(s['shiur_id']), 'otzer', 'otzer_parts', src_title, mem))
    runs = chelek_runs([r for r in rows if r['src'] == 'otzer'],
                       lambda r: shiur_size.get(r['otzer_shiur_id'], 0) <= 1)
    for uid, mem in runs.items():
        classes.append((uid, 'otzer', 'chelek_run', mem[0]['title'], mem))
    hm_items = [items[r['hm_item_id']] for r in rows if r['src'] == 'hm']
    members = hm_class_members(hm_items, cats, lambda it: by_rid[it['id']]['part_no'])
    for c, mem in members.items():
        classes.append((c, 'hm', 'hm_category', cats[c]['title'] or str(c), [by_rid[i] for i in mem]))
    classes.sort(key=lambda x: x[0])
    uids = [x[0] for x in classes]
    assert len(set(uids)) == len(uids), 'units: two classes share a uid'

    of_rid = collections.defaultdict(list)
    for uid, _s, _m, _t, mem in classes:
        for i, r in enumerate(mem, 1):
            of_rid[r['rid']].append((uid, i))
    ctx.state['units.of_rid'] = dict(of_rid)
    ord_in = {(uid, rid): i for rid, xs in of_rid.items() for uid, i in xs}

    # primary class of each recording
    ser_cat = {s['ser_id']: s['hm_category_id'] for s in ctx.rows('series') if s['src'] == 'hm'}
    run_of = {r['rid']: uid for uid, mem in runs.items() for r in mem}
    rank = class_rank(members, items)
    ser_of_item = {r['hm_item_id']: ser_cat.get(r['series_id']) for r in rows if r['src'] == 'hm'}
    under = class_under(members, cats, ser_of_item.get)
    for r in rows:
        uid = how = None
        if r['src'] == 'otzer':
            s = r['otzer_shiur_id']
            if s is not None and shiur_size.get(s, 0) >= 2:
                uid, how = ids.uid_otzer(s), 'otzer_parts'
            elif r['rid'] in run_of:
                uid, how = run_of[r['rid']], 'chelek_run'
        else:
            uid, how = primary_hm(items[r['hm_item_id']], members, cats, ser_cat.get(r['series_id']), rank, under)
        r['class_uid'] = uid
        r['class_ord'] = ord_in[(uid, r['rid'])] if uid is not None else None
        r['class_method'] = how

    # row 26: a recording series.py moved to its main class's series (rule class_primary) has that class as its
    # primary here too (the series stage reads the same rule before the series are final; this checks it)
    cp = ctx.state.get('series.class_primary') or {}
    ctx.fact('series_class_primary_disagree', sum(1 for r in rows if r['src'] == 'hm' and r['hm_item_id'] in cp
                                                  and r['class_uid'] != cp[r['hm_item_id']]))
    # mirrored classes (two or more classes holding the same recordings): one primary for all their members
    mirrors = collections.defaultdict(list)
    for uid, _s, _m, _t, mem in classes:
        mirrors[frozenset(r['rid'] for r in mem)].append(uid)
    mgroups = [rids for rids, us in mirrors.items() if len(us) >= 2]
    ctx.fact('classes_mirror_groups', len(mgroups))
    ctx.fact('classes_mirror_split', sum(1 for rids in mgroups if len({by_rid[x]['class_uid'] for x in rids}) > 1))

    # class rows
    refiled = ctx.state['pieces.refiled']
    primary_n = collections.Counter(r['class_uid'] for r in rows if r['class_uid'] is not None)
    ser_no = {s['ser_id']: s['series_no'] for s in ctx.rows('series')}
    out = []
    for uid, csrc, method, src_title, mem in classes:
        if method == 'chelek_run':
            title, tmethod = mem[0]['title_stem'], 'chelek_stem'
        elif csrc == 'hm' and (src.get(uid) or {}).get('seg_type') == 'speaker' and cats[uid]['parent_id'] in cats \
                and (cats[cats[uid]['parent_id']]['title'] or '').strip():
            title, tmethod = cats[cats[uid]['parent_id']]['title'].strip(), 'speaker_parent'
        else:
            title, tmethod = class_titles.class_title(src_title, 
                [(refiled.get(r['rid']) or {}).get('source_title') or r['title'] or '' for r in mem])
        # 2026-12-24: every part names another maamar than its transcript reads: the class takes the right one too
        rt = pieces_mod.class_retitle(ctx, [r['rid'] for r in mem])
        if rt and method != 'chelek_run':
            new = pieces_mod.retitle(title, rt)
            title, tmethod = (new, 'transcript') if new != title else (title, tmethod)
        spk, _ = _most([r['speaker_id'] for r in mem])
        lang, lang_how = _most([r['lang'] for r in mem])
        work, work_how = _work(mem, series_mod.best_work)
        # a part whose transcript reads another maamar (2026-12-24) has no say in what its class studies, unless all do
        say = [r for r in mem if r['rid'] not in refiled] or mem
        pc = collections.Counter(r['piece_sid'] for r in say if r['piece_sid'])
        piece = pc.most_common(1)[0][0] if pc and pc.most_common(1)[0][1] * 2 > len(say) else None
        sers = collections.Counter(r['series_id'] for r in mem if r['series_id'] is not None)
        out.append({'uid': uid, 'src': csrc, 'title': title, 'title_method': tmethod,
                    'source_title': src_title if title != src_title else None, 'parts': len(mem),
                    'class_method': method, 'speaker_id': spk, 'lang': lang, 'lang_method': lang_how,
                    'work': work, 'work_method': work_how, 'piece_sid': piece,
                    'primary_parts': primary_n.get(uid, 0),
                    '_series': sers.most_common(1)[0][0] if sers else None})
    number_runs(out, lambda c: ser_no.get(c['_series']) if c['src'] == 'hm' else None,
                lambda c: c['src'] == 'otzer' and text_fields.run_marker(c['source_title'] or c['title']),
                lambda c: text_fields.intro_marker(c['source_title'] or c['title']))
    for c in out:
        del c['_series']

    cm = collections.Counter(c['class_method'] for c in out)
    for k in ('otzer_parts', 'chelek_run', 'hm_category'):
        ctx.fact(f'classes_{k}', cm[k])
    ctx.fact('classes_chelek_run_recordings', sum(len(m) for m in runs.values()))
    rm = collections.Counter(r['class_method'] for r in rows)
    for k in ('otzer_parts', 'chelek_run', 'hm_only', 'hm_primary'):
        ctx.fact(f'recordings_class_{k}', rm[k])
    ctx.fact('classes_speaker_parent', sum(1 for c in out if c['title_method'] == 'speaker_parent'))
    ctx.fact('classes_with_runs', sum(1 for c in out if c['run_no']))
    ctx.fact('classes_run_introduction', sum(1 for c in out if c['run_method'] == 'introduction'))
    ctx.fact('recordings_title_part_chelek', sum(1 for r in rows if r['title_part_method'] == 'chelek'))
    ctx.log(f'classes: {dict(cm)}; primary {dict(rm)}; {ctx.facts["classes_with_runs"]} classes are runs of a maamar')
    return out


PLACEMENT = ('class_uid', 'class_ord', 'class_method', 'series_pos', 'series_ids', 'series_ids_method',
             'course_id', 'course_method')


def emit_placements(ctx, rows):
    """Move the placement columns off the recordings rows into `placements/` (key rid): the recordings shards
    are near the 256 KB cap, so these columns live in their own dataset, joined by rid. A recording with
    none of them (in no class, series or course) has no row."""
    out = []
    for r in rows:
        p = {'rid': r['rid']}
        for k in PLACEMENT:
            p[k] = r.pop(k)
        if any(p[k] is not None for k in PLACEMENT):
            out.append(p)
    ctx.emit('placements', out, 'rid')
    ctx.fact('placements', len(out))
    return out
