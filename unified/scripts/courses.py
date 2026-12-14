"""Courses: one speaker's recordings of one thing he taught, and their order (pipeline d1-12, team 4).

Not a stage. `recordings` calls `apply(ctx, rows)` once the rows carry their classes (units.py) and series
positions (series_order.positions); it sets `course_id` and `course_method` on every recording and emits
`courses/` (data/README.md "courses"; docs/series-order.md "Courses").

The rule was the join the reb-shlomo-kaplan site made in its page build (sites/minisites/sites/
reb-shlomo-kaplan/modules/lib.ts `courseId`), moved here so every site reads it. A course belongs to one
speaker. Of a canonical recording (no tier-A cluster, or the cluster's canonical member) with a speaker, the
course key is the first rule that applies (`course_method`):
  class      its series is an HM class series (series `series_method` `hm_class`: one HM class that is a
             course, series.py) whose recordings carry two or more pieces: the class is a course through
             several maamarim (Reb Leibel's Samach-Vav classes), kept whole rather than cut by maamar. Added
             here; the site's join had no class series to read
  piece      `piece_sid`: the maamar (every language and run of it)
  section    its series has a `section_scope` of exactly one section (a Derech Mitzvosecha mitzva)
  work_year  its deepest work (a `work` sid none of its other works descend from), and it has a `year` or
             its series has no section scope: that work in that year (a kuntres, a hadran)
  series     its series (`series_id`)
  unit       a class of the same speaker it is in (any class, not only the primary): the largest, then the
             lowest uid
  stem       `title_stem` (a title that ends in a part marker; text_fields)
Recordings tagged `genre:ideas` (festival and parsha thoughts) and recordings with no speaker are in no
course. A recording that is not canonical takes its canonical member's course (method `cluster`).

Course columns: `key` (40-bit hash of 'course|<speaker>|<course_key>'), `course_key` (`p:<piece sid>`,
`c:<section sid>`, `w:<work sid>:<year sid or ''>`, `s:<ser_id>` (rules class and series), `u:<uid>`, `t:<stem>`), `speaker_id`,
`course_method`, `name` (the piece's, section's or work's subject label (with the year's), the series'
`name`, the class's `title`, or the stem), `subject` and `year` (the sids the key names: the piece, the
section, or the work and its year; null for the other rules: `keyed_subject`), `name_en` and
`name_en_method` (`subject_label`, `work_year_label`, else null: `course_names`), `work` (the top work of the first recording's piece owner or
deepest work: the sefer the course sits under), `recordings` (canonical members), `hours`, `langs` (codes:
`lang_codes`),
`series_ids` (the series its recordings are in), `classes` (their primary classes, at most 40),
`missing_parts`, `missing_method`, `course_ord`, `course_ord_method`.

`missing_parts` (method `part_numbers`): the numbers from 1 to the highest part number of the course's
recordings (`title_part`, else `part_no`) that no recording carries; null when none carries a number or the
highest is over 200. A course taught twice (two runs, two languages) has each number more than once, so a
hole is a number missing from every run.

`course_ord` (method `speaker_work_place`): one rank over all courses: speaker (most recordings first, as
`series_ord`), then the course's work in book order (no work last), then the first recording's place in it
(its parsha, else its section, in book order; none first), then its hemshech maamar (vocab/hemshechim.json),
then its year, then its first rid.

    python3 -I scripts/test_units.py      # tests (units.py, courses.py)
"""
import collections

import ids
import series_order
import spoken_lang

METHODS = ('class', 'piece', 'section', 'work_year', 'series', 'unit', 'stem')
NAME_EN_METHODS = ('subject_label', 'work_year_label')
MAX_CLASSES = 40
MAX_PART = 200


def lang_codes(mem):
    """`langs`: the language codes of the recordings' `lang` labels, sorted, or None. HM's library is already a
    code (`yi`, `en`); otzer's term is mapped as spoken_lang.OTZER does (אידיש `yi`, לשון הקודש `he`, אנגלית `en`),
    so an otzer copy of an HM course no longer adds `אידיש` beside `yi`. It is the sites' label, not the spoken
    language (recordings `spoken_lang`)."""
    return sorted({spoken_lang.OTZER.get(r['lang'], r['lang']) for r in mem if r['lang']}) or None


def deepest_work(works, parent):
    """The first work of `works` that no other work of the list descends from (lib.ts `deepestWork`)."""
    ws = list(works or [])
    for w in ws:
        if not any(x != w and parent.get(x) == w for x in ws):
            return w
    return ws[0] if ws else None


def top_work(sid, parent, facet):
    cur = sid
    while True:
        p = parent.get(cur)
        if p is None or facet.get(p) != 'work':
            return cur
        cur = p


def course_key(r, ser, parent, his_units):
    """(key, method) of one canonical recording, or (None, None). `ser`: {ser_id: series row};
    `his_units(r)`: [(uid, parts)] of the row's classes whose speaker is the row's speaker."""
    if 'genre:ideas' in (r['genre'] or []) or r['speaker_id'] is None:
        return None, None
    s = ser.get(r['series_id'])
    if s is not None and s.get('_multi_piece'):
        return f"s:{r['series_id']}", 'class'
    if r['piece_sid']:
        return f"p:{r['piece_sid']}", 'piece'
    s = ser.get(r['series_id'])
    scope = (s or {}).get('section_scope') or []
    if s is not None and len(scope) == 1:
        return f'c:{scope[0]}', 'section'
    w = deepest_work(r['work'], parent)
    if w and (r['year'] or (s is not None and not scope)):
        return f"w:{w}:{(r['year'] or [''])[0]}", 'work_year'
    if s is not None:
        return f"s:{r['series_id']}", 'series'
    us = his_units(r)
    if us:
        uid = sorted(us, key=lambda x: (-x[1], x[0]))[0][0]
        return f'u:{uid}', 'unit'
    if r['title_stem']:
        return f"t:{r['title_stem']}", 'stem'
    return None, None


def keyed_subject(how, ck):
    """(subject sid, year sid) the course is keyed on, read from its own key (not from any text): the piece
    (`piece`), the section (`section`) or the deepest work and its year (`work_year`); (None, None) for the
    other rules, whose key is a series, a class or a title stem."""
    rest = ck[2:]
    if how in ('piece', 'section'):
        return rest, None
    if how == 'work_year':
        if ':year:' in rest:
            w, _, y = rest.rpartition(':year:')
            return w, f'year:{y}'
        return rest.rstrip(':'), None
    return None, None


def course_names(how, ck, label, label_en, ser, classes):
    """(name, name_en, name_en_method) of a course from what it is keyed on.

    `name`: the keyed subject's label (with the year's), the series' `name`, the class's `title`, or the stem.
    `name_en` is set only where the data has an English label for what the course is keyed on
    (`name_en_method`): `subject_label` (a piece or section course: that subject's `label_en`),
    `work_year_label` (a work_year course: the work's `label_en`, then the year's `label_en` when it has one;
    the year alone is never enough). Else both null: no source gives an English name for a series, a class
    or a title stem, and the Hebrew `name` is not translated."""
    rest = ck[2:]
    subj, yr = keyed_subject(how, ck)
    if how in ('piece', 'section'):
        name = label.get(subj)
        en = label_en.get(subj)
        return name, en, ('subject_label' if en else None)
    if how == 'work_year':
        name = ' '.join(x for x in (label.get(subj), label.get(yr) if yr else None) if x) or None
        w_en = label_en.get(subj)
        if not w_en:
            return name, None, None
        en = ' '.join(x for x in (w_en, label_en.get(yr) if yr else None) if x)
        return name, en, 'work_year_label'
    if how in ('series', 'class'):
        return ser[int(rest)]['name'], None, None
    if how == 'unit':
        return classes[int(rest)]['title'], None, None
    return rest, None, None


def missing_parts(rows):
    nums = {r['title_part'] if r['title_part'] is not None else r['part_no'] for r in rows}
    nums.discard(None)
    if not nums or max(nums) > MAX_PART:
        return None
    return [k for k in range(1, max(nums) + 1) if k not in nums]


def apply(ctx, rows, class_rows):
    subjects = ctx.rows('subjects')
    parent = {s['sid']: s['parent_sid'] for s in subjects}
    facet = {s['sid']: s['facet'] for s in subjects}
    label = {s['sid']: s['label_he'] or s['label_en'] for s in subjects}
    label_en = {s['sid']: s['label_en'] for s in subjects if s['label_en']}
    ser = {s['ser_id']: dict(s) for s in ctx.rows('series')}
    pieces_of = collections.defaultdict(set)
    for r in rows:
        if r['series_id'] is not None and r['piece_sid']:
            pieces_of[r['series_id']].add(r['piece_sid'])
    for k, s in ser.items():                    # rule `class`: an HM class series through several maamarim
        s['_multi_piece'] = s['series_method'] == 'hm_class' and len(pieces_of[k]) >= 2
    classes = {c['uid']: c for c in class_rows}
    of_rid = ctx.state.get('units.of_rid') or {}
    by_rid = {r['rid']: r for r in rows}
    canon_of = {}
    for c in ctx.rows('clusters'):
        if c['tier'] == 'A':
            for m in c['member_rids']:
                canon_of[m] = c['canonical_rid']

    def his_units(r):
        return [(u, classes[u]['parts']) for u, _o in of_rid.get(r['rid'], ())
                if u in classes and classes[u]['speaker_id'] == r['speaker_id']]

    hk = ids.HashKeys('courses')
    members = collections.defaultdict(list)
    keys = {}
    for r in rows:
        r['course_id'] = r['course_method'] = None
        if canon_of.get(r['rid'], r['rid']) != r['rid']:
            continue
        k, how = course_key(r, ser, parent, his_units)
        if k is None:
            continue
        cid = hk.key(f"course|{r['speaker_id']}|{k}")
        r['course_id'], r['course_method'] = cid, how
        members[cid].append(r)
        keys[cid] = k
    for r in rows:
        c = canon_of.get(r['rid'], r['rid'])
        if c != r['rid'] and c in by_rid and by_rid[c]['course_id'] is not None:
            r['course_id'], r['course_method'] = by_rid[c]['course_id'], 'cluster'

    bo = series_order.book_order(ctx)
    sp_rank = series_order.speaker_rank(rows)
    hs = ctx.read_json('vocab/hemshechim.json')['hemshechim']
    hidx = {(h['key'], m['key']): i for h in hs for i, m in enumerate(h['maamarim'])}
    hem = {rid: hidx.get((v[0], v[2])) for rid, v in (ctx.state.get('pieces.hemshech') or {}).items()}
    pieces_owner = {s['sid']: s['parent_sid'] for s in subjects if s['facet'] == 'piece'}

    out = []
    for cid, mem in members.items():
        mem = sorted(mem, key=lambda r: (r['part_no'] or 10 ** 6, r['rid']))
        first = mem[0]
        how = first['course_method']
        ck = keys[cid]
        subj, yr_sid = keyed_subject(how, ck)
        name, name_en, name_en_method = course_names(how, ck, label, label_en, ser, classes)
        own = pieces_owner.get(first['piece_sid']) if first['piece_sid'] else None
        own = own if own and own in (first['work'] or []) else deepest_work(first['work'], parent)
        work = top_work(own, parent, facet) if own else None
        place = None
        for x in (first['parsha'] or []) + (first['section'] or []):
            if x in bo.row:
                place = bo.key(x)
                break
        h = hem.get(first['rid'])
        yr = int(first['year'][0].split(':')[1]) if first['year'] else 0
        sp = first['speaker_id']
        okey = ((0, sp_rank[sp]) if sp in sp_rank else (1, 0),
                (0, bo.key(work)) if work and work in bo.row else (1, ()),
                place or (), h if h is not None else 10 ** 6, yr, min(r['rid'] for r in mem))
        sers = sorted({r['series_id'] for r in mem if r['series_id'] is not None})
        cls = sorted({r['class_uid'] for r in mem if r['class_uid'] is not None})
        out.append({'key': cid, 'course_key': ck, 'speaker_id': sp, 'course_method': how, 'name': name,
                    'subject': subj, 'year': yr_sid, 'name_en': name_en, 'name_en_method': name_en_method,
                    'work': work, 'recordings': len(mem),
                    'hours': round(sum(r['duration_s'] or 0 for r in mem) / 3600, 2),
                    'langs': lang_codes(mem),
                    'series_ids': sers or None, 'classes': cls[:MAX_CLASSES] or None,
                    'missing_parts': None, 'missing_method': None,
                    'course_ord': None, 'course_ord_method': 'speaker_work_place', '_k': okey})
        mp = missing_parts(mem)
        if mp is not None:
            out[-1]['missing_parts'], out[-1]['missing_method'] = mp[:100], 'part_numbers'
    for i, c in enumerate(sorted(out, key=lambda c: (c['_k'], c['key'])), 1):
        c['course_ord'] = i
    for c in out:
        del c['_k']
    out.sort(key=lambda c: c['key'])
    ctx.emit('courses', out, 'key')
    by = collections.Counter(c['course_method'] for c in out)
    for m in METHODS:
        ctx.fact(f'courses_{m}', by[m])
    ctx.fact('courses', len(out))
    by_en = collections.Counter(c['name_en_method'] for c in out)
    for m in NAME_EN_METHODS:
        ctx.fact(f'courses_name_en_{m}', by_en[m])
    ctx.fact('recordings_in_course', sum(1 for r in rows if r['course_id'] is not None))
    ctx.fact('courses_with_missing_parts', sum(1 for c in out if c['missing_parts']))
    ctx.log(f'{len(out)} courses {dict(by)}; {ctx.facts["recordings_in_course"]} recordings in one')
    return out
