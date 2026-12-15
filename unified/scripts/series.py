"""Stage `series`: series on both sites and the links between them (SPEC 4.4).

HM series (ser_id = category id):
- a category whose own label is `Series #n` (subject_sources seg_type `series`), or
- a speaker-typed category (seg_type `speaker`) with a work on its path and no Series #n category below it
  (so a speaker node that only groups numbered series is not a series itself).
Its recordings are the audio items in it or any category below it; speaker_id is their majority speaker;
work is the most specific work sid on its path; section_scope the section sids on its path; units the
categories (itself or below) that hold items.

otzer series (ser_id = 1,000,000 + smallest shiur_id): classes grouped by (speaker, most specific work sid,
oz_lang); classes with no speaker or no work are in no series. units = classes.

series_links (key hash of 'series_link|otzer_ser,hm_ser'): for each otzer series, the HM series its tier-A
files land in (an HM item counts for every series category on its categories' paths, nearest first, one per
category). share = files landing there / the series' tier-A files. Tier A when share >= 0.8 and at least
5 files; else B.

Each series row also carries its structure, so no site splits `label`:
- `lang`: the source's language label: the HM category's own `lang` (its library: `en` / `yi`), the
  otzer classes' `lang` (לשון הקודש / אידיש / English).
- `path` (HM): the category path, root first, one {id, label, seg} per category, `seg` the
  subject_sources seg_type of that category (structural, rebbe, work, section, piece, speaker,
  series, ...). null for otzer.
- `series_no`, `series_note` (HM): from the nearest `series` segment on the path (`Series # 9 - סיכום`
  → 9, 'סיכום'), the one text parse here (SERIES_NO below; data/README.md "series"); null when the
  path has none.
- `name`, `name_method`: the series' short display name, the one every site shows (series_name below):
  `hm_path`: the series' own category title, after its parent category's title when the parent is not
  `structural` (an HM series category is `Series #n` or a teacher's name, neither of which names it
  alone: `ויאמר גו' מחר חדש - תשמ"ה / Series #2`, `Kuntres uMayon / Reb Leibel Altein`);
  `otzer_work_lang`: the work's Hebrew label (subjects `label_he`, else `label_en`) and the classes'
  language, `תניא (אידיש)`, the two things the group is keyed on besides its speaker. No text is parsed:
  both are joins of fields.

Team 4 (d1-12) additions, rules in ../docs/classes-courses.md:
- `series_method`: how the members were gathered: hm_series_label, hm_speaker_work, otzer_group (above),
  and three more: `hm_class` (an HM class that is the primary class of >= min_recordings of one person
  speaker's recordings in no series, with a work on its path not under exclude_works;
  data/vocab/class_series.json; ser_id = category id), `hm_shelf` (a hand-listed shelf in that file, one
  series per speaker with >= min_recordings there; ser_id 100,000,000 + cat*10,000 + speaker; name
  method `hm_shelf_speaker`), `otzer_subject` (otzer classes with a speaker and no work, by speaker, sorted
  subject ids and lang, >= 5 classes; name method `otzer_subject_lang` = the shiur's own subject label and
  the language).
- name method `hm_path_work` (series_name_work): a `Series #n` category under a teacher category is named
  by the nearest ancestor that is not structural, a teacher or a series (`תניא - לקוטי אמרים / Series #1`).
- name method `hm_path_less_speaker` (series_name_work, row 24): a teacher's own category under a work,
  section or piece is named by that parent's title alone (`Tanya - Likutei Amarim`, not `… / Reb Yossi
  Jacobson`): the teacher is the series' `speaker_id`.

Row 26 (2026-12-14, ../docs/classes-courses.md "Series membership"):
- `class_series` decides the primary class per class (units.primary_hm with `rank` and `under`), as
  `placements.class_uid` does, so the parts of one class are one class series.
- `class_primary_moves`: a recording whose series only mirrors the series of its primary class (every recording
  of its series is a recording of that one) takes that series (`placements.series_ids_method` `class_primary`).
- `mirror_of`, `mirror_method` (`mirror_marks`): an HM series no recording has as its series, whose recordings
  are all in the series most of them are in: that series, `members_equal` or `members_subset`. Else null.
- data/series_retired.json (`resolve_retired`): the series ids a rule change retired
  (data/vocab/series_retired.json) and the series their recordings are in now.

Emits: series (key ser_id), series_links (key key), series_retired.json.
ctx.state:
  'series.of_hm_item'    {item id: ser_id}  nearest series of its first category that has one
  'series.of_otzer_class' {shiur_id: ser_id}
  'series.otzer_groups'  {ser_id: [shiur_ids]}
  'series.links'         rows of series_links
"""
import collections
import re

import ids
import xref

OVERRIDES = ()


def best_work(sids):
    works = sorted(s for s in sids if s.startswith('work:'))
    if not works:
        return None
    return sorted(works, key=lambda s: (-s.count('/'), s))[0]


# The number and any words after it in an HM category the classifier typed `series` (subjects.py
# SERIES_RE): 'Series #3', 'Series # 1 נלמד במיוחד להשיעורים בטלפון', 'Series # 9 - סיכום'.
SERIES_NO = re.compile(r'^\s*series\s*#?\s*(\d+)\s*[-–]?\s*(.*?)\s*$', re.I)


def series_name(path):
    """HM `name`: the own category title, after the parent's when the parent is not `structural`."""
    own = path[-1] if path else None
    if own is None:
        return None
    par = path[-2] if len(path) > 1 and path[-2]['seg'] != 'structural' else None
    parts = [x['label'].strip() for x in (par, own) if x is not None and x['label'].strip()]
    return ' / '.join(parts) or None


# ---- team 4 (d1-12): series names, class series, subject series. Begin block. ----
NAME_SKIP = ('structural', 'speaker', 'series')


def series_name_work(path):
    """(name, method) of an HM series. A `Series #n` category under a teacher's category (`ר' חיים שלום דייטש /
    Series #1`) is named by the nearest category above the teacher that is not structural, a teacher or a
    series (its work, section or piece: `תניא - לקוטי אמרים / Series #1`), method `hm_path_work`; any other
    series keeps `series_name`, method `hm_path`. A teacher's category under a work, section or piece
    (`Tanya - Likutei Amarim / Reb Yossi Jacobson`) is named by that parent alone, method `hm_path_less_speaker`:
    the series' `speaker_id` already says whose it is (2026-12-14, integration-todo row 24)."""
    if len(path) > 2 and path[-1]['seg'] == 'series' and path[-2]['seg'] == 'speaker':
        up = next((x for x in reversed(path[:-2]) if x['seg'] not in NAME_SKIP and x['label'].strip()), None)
        if up is not None:
            return f"{up['label'].strip()} / {path[-1]['label'].strip()}", 'hm_path_work'
    if len(path) > 1 and path[-1]['seg'] == 'speaker' and path[-2]['seg'] not in NAME_SKIP \
            and path[-2]['label'].strip():
        return path[-2]['label'].strip(), 'hm_path_less_speaker'
    return series_name(path), 'hm_path'


def ser_id_class(category_id, speaker_id, shared):
    """ser_id of an HM class series: the category id (as every HM series), or, when the category is shared by
    the series of several speakers (a shelf), 100,000,000 + category id * 10,000 + speaker_id."""
    if not shared:
        return ids.ser_id_hm(category_id)
    assert 0 <= speaker_id < 10_000 and category_id < 1_000_000, (category_id, speaker_id)
    return 100_000_000 + category_id * 10_000 + speaker_id


def class_series(ctx, cats, src, of_hm_item, of_item, members, rank, under):
    """The HM classes with no series that become series (vocab/class_series.json): -> [(ser_id, category id,
    speaker_id, method, [item ids])]. Uses the primary class rule of units.py, decided per class (`members`
    from `units.hm_class_members`, `rank` from `units.class_rank`, `under` from `units.class_under`), the rule
    `placements.class_uid` uses, so the parts of one class never become two series (integration-todo row 26)."""
    import units
    conf = ctx.read_json('vocab/class_series.json')
    person = {r['speaker_id'] for r in ctx.rows('speakers') if r['is_person']}
    excl = tuple(conf['exclude_works'])
    shelves = {x['hm_category_id'] for x in conf['shelves']}
    audio = [it for it in ctx.inputs.hm_items if it['audio_url']]
    by = collections.defaultdict(list)
    for it in audio:
        if it['id'] in of_hm_item or of_item[it['id']][0] not in person:
            continue
        c, _how = units.primary_hm(it, members, cats, None, rank, under)
        if c is not None:
            by[(c, of_item[it['id']][0])].append(it['id'])
    out = []
    for (c, sp), its in by.items():
        if len(its) < conf['min_recordings']:
            continue
        if c in shelves:
            out.append([c, sp, 'hm_shelf', sorted(its)])
            continue
        w = best_work(src[c]['path_sids']) if c in src else None
        if w and not any(w == e or w.startswith(e + '/') for e in excl):
            out.append([c, sp, 'hm_class', sorted(its)])
    per_cat = collections.Counter(x[0] for x in out)
    return sorted((ser_id_class(c, sp, per_cat[c] > 1 or m == 'hm_shelf'), c, sp, m, its) for c, sp, m, its in out)


def class_primary_moves(items, primary, cats, hm_ser, ser_members, of_item_ser):
    """Rule `class_primary` (integration-todo row 26): the recordings of one class take the series of their
    main class when their own series only mirrors it. HM files a course twice (by parsha and by volume), each
    copy a series holding the same recordings, and an item's series is the nearest series of the category it
    lists first, so the parts of one class land in both copies.

    `items`: HM item ids; `primary(item id)` -> the item's primary class (units.primary_hm, per class) or None;
    `hm_ser`: the HM series categories; `ser_members` {series category: set of item ids under it};
    `of_item_ser` {item id: its series (nearest rule)}. An item moves from its series `s` to `main`, the nearest
    series on its primary class's category path, when `s` is an HM series other than `main` and every recording
    of `s` is a recording of `main` (the same members, or fewer). -> {item id: (s, main, class)}."""
    moves = {}
    for i in items:
        s = of_item_ser.get(i)
        if s is None or s not in hm_ser:
            continue
        c = primary(i)
        if c is None:
            continue
        main = next((x for x in reversed(cats[c]['path_ids']) if x in hm_ser), None)
        if main is None or main == s:
            continue
        if ser_members.get(s, set()) <= ser_members.get(main, set()):
            moves[i] = (s, main, c)
    return moves


def mirror_marks(hm_ser, ser_members, of_item_ser, held):
    """{series: (mirror_of, method)} for each HM series in `hm_ser` that no recording has as its series (`held`:
    the set of series some item's `series_id` names) and whose recordings all belong to the series most of them
    are in: `members_equal` (the same recordings) or `members_subset` (fewer). A series with no recordings, or
    whose recordings are spread over series it does not mirror, is not marked."""
    out = {}
    for s in sorted(hm_ser):
        if s in held or not ser_members.get(s):
            continue
        where = collections.Counter(of_item_ser[i] for i in ser_members[s] if of_item_ser.get(i) is not None)
        if not where:
            continue
        t = sorted(where.items(), key=lambda x: (-x[1], x[0]))[0][0]
        mine, theirs = ser_members[s], ser_members.get(t, set())
        if mine <= theirs:
            out[s] = (t, 'members_equal' if mine == theirs else 'members_subset')
    return out


def subject_groups(ctx, of_class, facets):
    """otzer classes with a speaker and no work, grouped by (speaker, otzer subject terms, lang) with at least
    min_recordings classes: -> {(speaker, subject ids, lang): [shiur ids]} (series_method `otzer_subject`)."""
    conf = ctx.read_json('vocab/class_series.json')
    groups = collections.defaultdict(list)
    for s in ctx.inputs.oz_shiurim:
        spk = of_class[s['shiur_id']][0]
        if spk is None or best_work(facets.get(s['shiur_id'], {}).get('work', [])) or not s.get('subject_ids'):
            continue
        groups[(spk, tuple(sorted(s['subject_ids'])), s['lang'])].append(s['shiur_id'])
    return {k: v for k, v in groups.items() if len(v) >= conf['min_recordings']}
# ---- team 4: end block. ----


def resolve_retired(entries, live, series_of_rid):
    """Row 26: each retired series id (vocab/series_retired.json) -> where its recordings are now. `live`: the
    current ser_ids; `series_of_rid(rid)` -> the recording's series or None. `to` is the series most of the
    listed recordings are in (ties: the lowest id), `to_method` `members_most`; null when none is in a series.
    A listed id that is a series again fails the build."""
    out = []
    for e in entries:
        assert e['ser_id'] not in live, f"series_retired: {e['ser_id']} is a series again"
        c = collections.Counter(x for x in map(series_of_rid, e['rids']) if x is not None)
        to = sorted(c.items(), key=lambda x: (-x[1], x[0]))[0][0] if c else None
        out.append({'ser_id': e['ser_id'], 'to': to, 'to_method': 'members_most' if to is not None else None,
                    'to_share': round(c[to] / len(e['rids']), 3) if to is not None else None,
                    'since': e['since'], 'rule': e['rule']})
    return out


def retired_series(ctx, rows, of_hm_item, of_otzer_class):
    conf = ctx.read_json('vocab/series_retired.json', {'retired': []})
    rid_ser = {ids.rid_hm(i): s for i, s in of_hm_item.items()}
    res = resolve_retired(conf['retired'], {r['ser_id'] for r in rows}, rid_ser.get)
    ctx.fact('series_retired', len(res))
    return {'about': 'Series ids no build makes any more, and the series their recordings are in now (series.py '
                     'resolve_retired; input data/vocab/series_retired.json; data/README.md "series_retired").',
            'retired': res}


def otzer_series_name(work_label, lang):
    """otzer `name`: the work's label, then the classes' language in brackets."""
    if not work_label:
        return lang or None
    return f'{work_label} ({lang})' if lang else work_label


def series_no(label):
    m = SERIES_NO.match(label or '')
    return (int(m.group(1)), m.group(2) or None) if m else (None, None)


def run(ctx):
    inp = ctx.inputs
    cats = inp.by_key('hm_categories')
    items = inp.by_key('hm_items')
    media = inp.by_key('oz_media')
    src = {r['src_id']: r for r in ctx.rows('subject_sources') if r['src_kind'] == 'hm_category'}
    of_item = ctx.state['speakers.of_item']
    of_class = ctx.state['speakers.of_class']
    facets = ctx.state['subjects.otzer_facets']
    subj_label = {r['sid']: r['label_he'] or r['label_en'] for r in ctx.rows('subjects')}

    is_series_label = {c for c, r in src.items() if r['seg_type'] == 'series'}
    has_series_below = set()
    for c in is_series_label:
        for a in cats[c]['path_ids'][:-1]:
            has_series_below.add(a)
    hm_ser = set(is_series_label)
    for c, r in src.items():
        if r['seg_type'] == 'speaker' and best_work(r['path_sids']) and c not in has_series_below:
            hm_ser.add(c)

    # items under each series; nearest series per item
    under = collections.defaultdict(set)
    of_hm_item = {}
    for it in xref.hm_audio(ctx):
        for k, cid in enumerate(it['category_ids'] or []):
            if cid not in cats:
                continue
            path = cats[cid]['path_ids']
            near = [x for x in reversed(path) if x in hm_ser]
            for x in near:
                under[x].add(it['id'])
            if near and it['id'] not in of_hm_item:
                of_hm_item[it['id']] = near[0]
    rows = []
    for c in sorted(hm_ser):
        its = sorted(under.get(c, ()))
        spk = collections.Counter(of_item[i][0] for i in its if of_item[i][0] is not None).most_common(1)
        r = src[c]
        units = {cid for i in its for cid in items[i]['category_ids'] or []
                 if cid in cats and c in cats[cid]['path_ids']}
        path = [{'id': x, 'label': cats[x]['title'] or '', 'seg': src[x]['seg_type'] if x in src else None}
                for x in cats[c]['path_ids'] if x in cats]
        no, note = next((series_no(p['label']) for p in reversed(path) if p['seg'] == 'series'), (None, None))
        name, name_how = series_name_work(path)          # team 4 (d1-12): hm_path_work
        rows.append({'ser_id': ids.ser_id_hm(c), 'src': 'hm', 'speaker_id': spk[0][0] if spk else None,
                     'work': best_work(r['path_sids']),
                     'section_scope': sorted(s for s in r['path_sids'] if s.startswith('sec:')) or None,
                     'label': xref.hm_path(ctx, c)[-300:], 'hm_category_id': c, 'otzer_shiur_ids_count': None,
                     'units': len(units), 'recordings': len(its),
                     'hours': round(sum(items[i]['duration_s'] for i in its) / 3600, 2),
                     'lang': cats[c]['lang'] or None, 'path': path, 'series_no': no, 'series_note': note,
                     'name': name, 'name_method': name_how,
                     'series_method': 'hm_series_label' if c in is_series_label else 'hm_speaker_work'})

    # ---- team 4 (d1-12): HM classes with no series become series (vocab/class_series.json). Begin block. ----
    spk_name = {r['speaker_id']: r['name_he'] or r['name_en'] for r in ctx.rows('speakers')}
    # row 26: the primary class decided per class (units.py, data gap 19), as placements.class_uid has it
    import units as units_mod
    audio = [it for it in inp.hm_items if it['audio_url']]
    members = units_mod.hm_class_members(audio, cats, lambda it: xref.nums(it['title']).get('part'))
    rank = units_mod.class_rank(members, items)
    ser_cat = {ids.ser_id_hm(c): c for c in hm_ser}
    under0 = units_mod.class_under(members, cats, lambda i: ser_cat.get(of_hm_item.get(i)))
    class_members = {}
    for sid, c, sp, how, its in class_series(ctx, cats, src, of_hm_item, of_item, members, rank, under0):
        class_members[sid] = set(its)
        ser_cat[sid] = c
        for i in its:
            of_hm_item[i] = sid
        r = src.get(c) or {'path_sids': []}
        path = [{'id': x, 'label': cats[x]['title'] or '', 'seg': src[x]['seg_type'] if x in src else None}
                for x in cats[c]['path_ids'] if x in cats]
        name = series_name(path) if how == 'hm_class' else f"{(cats[c]['title'] or '').strip()} / {spk_name.get(sp)}"
        rows.append({'ser_id': sid, 'src': 'hm', 'speaker_id': sp, 'work': best_work(r['path_sids']),
                     'section_scope': sorted(s for s in r['path_sids'] if s.startswith('sec:')) or None,
                     'label': xref.hm_path(ctx, c)[-300:], 'hm_category_id': c, 'otzer_shiur_ids_count': None,
                     'units': 1, 'recordings': len(its),
                     'hours': round(sum(items[i]['duration_s'] or 0 for i in its) / 3600, 2),
                     'lang': cats[c]['lang'] or None, 'path': path, 'series_no': None, 'series_note': None,
                     'name': name, 'name_method': 'hm_path' if how == 'hm_class' else 'hm_shelf_speaker',
                     'series_method': how})
    # ---- team 4: end block. ----

    # ---- row 26: mirrored series take the series of their main class (class_primary_moves, mirror_marks) ----
    under1 = units_mod.class_under(members, cats, lambda i: ser_cat.get(of_hm_item.get(i)))
    ser_members = {**{c: under.get(c, set()) for c in hm_ser}, **class_members}

    def primary(i):
        return units_mod.primary_hm(items[i], members, cats, None, rank, under1)[0]
    moves = class_primary_moves(sorted(of_hm_item), primary, cats, hm_ser, ser_members, of_hm_item)
    for i, (_s, main, _c) in moves.items():
        of_hm_item[i] = main
    marks = mirror_marks(hm_ser, ser_members, of_hm_item, set(of_hm_item.values()))
    for r in rows:
        r['mirror_of'], r['mirror_method'] = marks.get(r['ser_id'], (None, None))
    groups = collections.Counter((c, s) for _i, (s, _m, c) in moves.items())
    ctx.fact('series_class_primary_recordings', len(moves))
    ctx.fact('series_class_primary_groups', len(groups))
    ctx.fact('series_class_primary_classes', len({c for c, _s in groups}))
    ctx.fact('series_class_primary_emptied', sum(1 for s in {s for _c, s in groups} if s in marks))
    ctx.fact('series_mirror_marked', len(marks))
    ctx.fact('series_empty_unmarked', sum(1 for c in hm_ser if c not in set(of_hm_item.values()) and c not in marks))
    ctx.state['series.class_primary'] = {i: c for i, (_s, _m, c) in moves.items()}
    ctx.log(f'class_primary: {len(moves)} recordings of {ctx.facts["series_class_primary_classes"]} classes '
            f'moved to their main class\'s series; {len(marks)} series marked mirror_of')
    # ---- row 26: end block. ----

    # otzer groups
    groups = collections.defaultdict(list)
    for s in inp.oz_shiurim:
        spk = of_class[s['shiur_id']][0]
        w = best_work(facets.get(s['shiur_id'], {}).get('work', []))
        if spk is None or w is None:
            continue
        groups[(spk, w, s['lang'])].append(s['shiur_id'])
    # team 4 (d1-12): otzer classes with no work, grouped by their otzer subject terms (series_method otzer_subject)
    subj_name = {tuple(sorted(s['subject_ids'] or [])): (s['subject'] or '').strip() for s in inp.oz_shiurim}
    for (spk, subj, lang), sids in subject_groups(ctx, of_class, facets).items():
        groups[(spk, subj, lang)] = sids
    of_otzer_class, otzer_groups = {}, {}
    by_class_files = collections.defaultdict(list)
    for r in xref.oz_audio(ctx):
        c = xref.oz_class_of(r)
        if c is not None:
            by_class_files[c].append(r)
    for (spk, w, lang), sids in groups.items():
        sid = ids.ser_id_otzer(sids)
        otzer_groups[sid] = sorted(sids)
        for s in sids:
            of_otzer_class[s] = sid
        files = [f for s in sids for f in by_class_files[s]]
        secs = sorted({x for s in sids for x in facets[s]['section']})
        subj = w if isinstance(w, tuple) else None       # team 4: an otzer_subject group (no work)
        w = None if subj else w
        wl = (subj_name.get(subj) or None) if subj else subj_label.get(w)      # otzer's own subject label
        rows.append({'ser_id': sid, 'src': 'otzer', 'speaker_id': spk, 'work': w,
                     'section_scope': None, 'label': f'{w or wl} | {lang} | {len(sids)} classes', 'hm_category_id': None,
                     'otzer_shiur_ids_count': len(sids), 'units': len(sids), 'recordings': len(files),
                     'hours': round(sum(xref.oz_dur(f) or 0 for f in files) / 3600, 2),
                     'lang': lang or None, 'path': None, 'series_no': None, 'series_note': None,
                     'name': otzer_series_name(wl, lang or None),
                     'name_method': 'otzer_subject_lang' if subj else 'otzer_work_lang',
                     'series_method': 'otzer_subject' if subj else 'otzer_group',
                     'mirror_of': None, 'mirror_method': None})
        del secs
    rows.sort(key=lambda r: r['ser_id'])
    ctx.emit('series', rows, 'ser_id')
    ctx.emit_json('series_retired.json', retired_series(ctx, rows, of_hm_item, of_otzer_class))

    # links
    matches = ctx.rows('matches')
    hk = ids.HashKeys('series_links')
    land = collections.defaultdict(collections.Counter)
    total = collections.Counter()
    for m in matches:
        if m['tier'] != 'A' or m['otzer_shiur_id'] not in of_otzer_class:
            continue
        o = of_otzer_class[m['otzer_shiur_id']]
        total[o] += 1
        hit = set()
        for cid in items[m['hm_item_id']]['category_ids'] or []:
            if cid in cats:
                near = [x for x in reversed(cats[cid]['path_ids']) if x in hm_ser]
                if near:
                    hit.add(near[0])
        for h in hit:
            land[o][h] += 1
    links = []
    for o in sorted(land):
        for h, n in sorted(land[o].items()):
            share = n / total[o]
            links.append({'key': hk.canon_key('series_link', [o, h]), 'otzer_ser_id': o, 'hm_ser_id': h,
                          'files_matched': n, 'share': round(share, 3), 'method': 'share',
                          'tier': 'A' if share >= 0.8 and n >= 5 else 'B'})
    links.sort(key=lambda r: r['key'])
    ctx.emit('series_links', links, 'key')
    ctx.state['series.of_hm_item'] = of_hm_item
    ctx.state['series.of_otzer_class'] = of_otzer_class
    ctx.state['series.otzer_groups'] = otzer_groups
    ctx.state['series.links'] = links
    n_hm = sum(1 for r in rows if r['src'] == 'hm')
    ctx.fact('series_hm', n_hm)
    ctx.fact('series_hm_numbered', len(is_series_label))
    ctx.fact('series_otzer', len(rows) - n_hm)
    ctx.fact('series_links', len(links))
    ctx.fact('series_links_A', sum(1 for r in links if r['tier'] == 'A'))
    ctx.log(f'{n_hm} HM series ({len(is_series_label)} numbered), {len(rows) - n_hm} otzer series, '
            f'{len(links)} links ({ctx.facts["series_links_A"]} tier A)')
