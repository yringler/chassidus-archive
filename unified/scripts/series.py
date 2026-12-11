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

Emits: series (key ser_id), series_links (key key).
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
        rows.append({'ser_id': ids.ser_id_hm(c), 'src': 'hm', 'speaker_id': spk[0][0] if spk else None,
                     'work': best_work(r['path_sids']),
                     'section_scope': sorted(s for s in r['path_sids'] if s.startswith('sec:')) or None,
                     'label': xref.hm_path(ctx, c)[-300:], 'hm_category_id': c, 'otzer_shiur_ids_count': None,
                     'units': len(units), 'recordings': len(its),
                     'hours': round(sum(items[i]['duration_s'] for i in its) / 3600, 2),
                     'lang': cats[c]['lang'] or None, 'path': path, 'series_no': no, 'series_note': note,
                     'name': series_name(path), 'name_method': 'hm_path'})

    # otzer groups
    groups = collections.defaultdict(list)
    for s in inp.oz_shiurim:
        spk = of_class[s['shiur_id']][0]
        w = best_work(facets.get(s['shiur_id'], {}).get('work', []))
        if spk is None or w is None:
            continue
        groups[(spk, w, s['lang'])].append(s['shiur_id'])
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
        rows.append({'ser_id': sid, 'src': 'otzer', 'speaker_id': spk, 'work': w,
                     'section_scope': None, 'label': f'{w} | {lang} | {len(sids)} classes', 'hm_category_id': None,
                     'otzer_shiur_ids_count': len(sids), 'units': len(sids), 'recordings': len(files),
                     'hours': round(sum(xref.oz_dur(f) or 0 for f in files) / 3600, 2),
                     'lang': lang or None, 'path': None, 'series_no': None, 'series_note': None,
                     'name': otzer_series_name(subj_label.get(w), lang or None), 'name_method': 'otzer_work_lang'})
        del secs
    rows.sort(key=lambda r: r['ser_id'])
    ctx.emit('series', rows, 'ser_id')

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
