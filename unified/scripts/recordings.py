"""Stage `recordings`: the cohesive view, one row per recording on either site (SPEC 4.3).

Rows: every otzer audio attachment (mime audio/*, rid = media id + 1,000,000) and every HM item with an
audio_url (rid = item id).

Columns:
  src                 otzer | hm
  hm_category_ids     HM: the item's categories; otzer: null
  title               otzer attachment title; HM item title
  speaker_id, speaker_method   otzer: the class's speaker (term | override | none); orphans: by presenter
                      name (presenter); HM: the item's author's speaker (author | override | none)
  lang                the SITE's label: otzer oz_lang (לשון הקודש / אידיש / English); HM library (en / yi)
  spoken_lang         the spoken language, set only by overrides/language.json (null = not established).
                      This is where spoken language lives: `lang` stays the site label
  duration_s          otzer length_s or the MP3-header estimate; HM duration_s
  part_no             otzer: position in the class's part list (1-based); HM: the part number in the title
  rebbe, work, section, parsha, cal, year, genre, topics   lists of sids (subjects facets; otzer: the class's)
  persons             the people the recording is about (Subjects' `person` facet, sids), not the speaker;
                      null while the subjects stage does not provide the facet
  cal_role            {cal sid: occasion | delivered | both}
  piece_sid           the first piece sid; piece_method:
                        otzer: dibur_year (HM has exactly one piece with the same owner, year and opening
                               words; an undated work's maamar has year 0; piece_sid is then the HM sid),
                               dibur_only (same words only, or several HM pieces; tier C), none (no HM piece)
                        HM: hm_label (from a category) or title (from the item title)
  series_id           ser_id (series stage)
  cluster_id          duplicate cluster, if any
  xmatch_tier         otzer: its match tier; HM: the best tier of any otzer match landing on the item
  flags               flag codes on the recording (added by the flags stage, which re-emits recordings)
                      plus from_title:<facet> for title fills
  title_stem, title_part, title_part_method   a title ending in a part marker (text_fields.title_part):
                      the title without it, the number, and `hash` ('… #2') or `part_word` ('… - Part 2');
                      all null otherwise
  mitzvos, mitzvos_method   Sefer HaMitzvos (work:sefer_hamitzvos) only: {p: [...], n: [...]} from the
                      title ('P159, N323'; text_fields.mitzvos), method `title`; null otherwise
  audio_kind, audio_kind_method   `talk` on a niggun (genre:niggun) whose title says it is a talk
                      ('מקורות …', 'SPEACH 2'; text_fields.is_talk), method `title`; null otherwise
  tanya_cycle         HM daily-Tanya rows (work:tanya/daily): {cycle: regular | leap, method, hm_category_id},
                      from the titles of the item's categories (hm_category_facts.tanya_cycle); else null
  hm_event            HM rows: {label, label_method, name, hm_category_id}: the item's category name as an
                      event label and what it says beyond its date and year (hm_category_facts.hm_event);
                      otzer rows and HM rows without categories: null

Override language.json: key 'rid:<rid>' or 'ser:<ser_id>' (every recording in the series), decision a
language code ("yi", "he", "en", ...). rid decisions win over series decisions.

Emits: recordings (key rid); hemshech_maamarim (key rid), from hemshech.py (pipeline d1-6): which maamar of
a hemshech each recording of one studies, with the method.
"""
import collections
import re

import hemshech
import hm_category_facts as hcf
import ids
import norm
import class_titles
import text_fields
import xref

OVERRIDES = ('language',)
FACETS = ('rebbe', 'work', 'section', 'parsha', 'cal', 'year', 'genre', 'topics')
EMPTY = {k: [] for k in FACETS}
TIER_RANK = {'A': 0, 'B': 1, 'C': 2, 'X': 3}


def validate_override(ctx, name, d):
    if not (isinstance(d['key'], str) and re.fullmatch(r'(rid|ser):\d+', d['key'])):
        return "key must be 'rid:<rid>' or 'ser:<ser_id>'"
    if not (isinstance(d['decision'], str) and re.fullmatch(r'[a-z]{2,3}(\+[a-z]{2,3})*', d['decision'])):
        return 'decision must be a language code such as "yi", "he", "en" (or "yi+he")'
    return None


def persons(f):
    """The people a recording is about (Subjects' `persons` facet key: a list of `person:` sids), distinct from
    its speaker. None while the subjects stage does not hand the facet over (a facet dict without 'persons')."""
    p = f.get('persons')
    return None if p is None else list(p)


def piece_key(sid):
    """'piece:<owner>:<year>:<words>' -> (owner, year, words skeleton). The skeleton (norm.label_skel) folds the
    plene/defective spellings that differ between the sites (ויהיה/ויהי is not folded; ו/י inside words is)."""
    _p, owner, year, words = sid.split(':', 3)
    return owner, int(year), norm.label_skel(words.replace('_', ' '))


def _keys(f):
    """(owner, year, words) keys of a facet dict's pieces. A dated piece is keyed by its own year and every year
    facet; an undated piece (a maamar of Torah Or, Likkutei Torah, ...: its work is its date) by year 0."""
    years = {int(y.split(':')[1]) for y in f['year']}
    out = set()
    for p in f['piece']:
        o, y, w = piece_key(p)
        for yy in ({y} | years) if y else {0}:
            out.add((o, yy, w))
    return out


def _variants(w):
    """The words key and its prefixes of at least two words (a two-word label matches a longer one)."""
    parts = w.split(' ')
    return [' '.join(parts[:k]) for k in range(2, len(parts) + 1)]


def piece_methods(ctx):
    """{shiur_id: (piece_sid, method)} for otzer classes with a piece:
      dibur_year  HM has exactly one piece with the same owner (rebbe or work), year (0 for an undated work's
                  maamar) and opening words: the class takes that HM piece sid
      dibur_only  HM has pieces with the same opening words only, or several pieces with the same owner, year
                  and words (e.g. חייב אינש (א) / (ב)): the class keeps its own sid
      none        no HM piece
    Words match exactly, or as a prefix of at least two words in either direction."""
    full, words = collections.defaultdict(set), set()
    audio = {r['id'] for r in ctx.inputs.hm_items if r['audio_url']}
    for i, f in ctx.state['subjects.item_facets'].items():
        if i not in audio:
            continue                              # an item with no audio is not a recording
        for p in f['piece'][:1]:                  # the sid its recording row carries
            o, y, w = piece_key(p)
            for yy in ({y} | {int(x.split(':')[1]) for x in f['year']}) if y else {0}:
                for v in _variants(w) or [w]:
                    full[(o, yy, v)].add(p)
                    words.add(v)
    out = {}
    for sid, f in ctx.state['subjects.otzer_facets'].items():
        if not f['piece']:
            continue
        cand = [(o, y, v) for o, y, w in _keys(f) for v in (_variants(w) or [w])]
        hits = set().union(*(full[k] for k in cand if k in full)) if any(k in full for k in cand) else set()
        if len(hits) == 1:
            out[sid] = (next(iter(hits)), 'dibur_year')
        elif hits or any(v in words for _o, _y, v in cand):
            out[sid] = (f['piece'][0], 'dibur_only')
        else:
            out[sid] = (f['piece'][0], 'none')
    return out


def classes(ctx, rows):
    """Classes of two or more recordings, with their titles (data/README.md "classes").

    otzer: a shiur (uid 1,000,000 + shiur_id) whose site parts list (`part_ids`) holds two or more
    recordings, parts in that order. HM: a catalog category holding two or more recordings, parts in
    the category's own order (`category_positions`), then part_no, then rid. The title is the otzer
    display_title (else part 1's title) or the HM category title, put through class_titles.class_title.
    """
    inp = ctx.inputs
    cats = inp.by_key('hm_categories')
    items = inp.by_key('hm_items')
    by_rid = {r['rid']: r for r in rows}
    out = []
    for s in inp.oz_shiurim:
        mem = [by_rid[ids.rid_otzer(p)] for p in s['part_ids'] if ids.rid_otzer(p) in by_rid]
        if len(mem) < 2:
            continue
        src_title = (s['display_title'] or '').strip() or mem[0]['title']
        out.append(('otzer', ids.rid_otzer(s['shiur_id']), src_title, mem))
    members = collections.defaultdict(list)
    for r in rows:
        for c in r['hm_category_ids'] or []:
            members[c].append(r)
    for c, mem in members.items():
        if len(mem) < 2 or c not in cats:
            continue

        def pos(r, c=c):
            it = items.get(r['hm_item_id']) or {}
            cs = it.get('category_ids') or []
            ps = it.get('category_positions') or []
            i = cs.index(c) if c in cs else -1
            return ps[i] if 0 <= i < len(ps) and ps[i] is not None else 10 ** 9
        mem = sorted(mem, key=lambda r: (pos(r), r['part_no'] or 0, r['rid']))
        out.append(('hm', c, cats[c]['title'] or str(c), mem))
    res = []
    for src, uid, src_title, mem in sorted(out, key=lambda x: x[1]):
        title, method = class_titles.class_title(src_title, [r['title'] or '' for r in mem])
        res.append({'uid': uid, 'src': src, 'title': title, 'title_method': method,
                    'source_title': src_title if title != src_title else None, 'parts': len(mem)})
    return res


def run(ctx):
    inp = ctx.inputs
    ov = ctx.overrides
    media = inp.by_key('oz_media')
    of_class = ctx.state['speakers.of_class']
    of_item = ctx.state['speakers.of_item']
    oz_f = ctx.state['subjects.otzer_facets']
    hm_f = ctx.state['subjects.item_facets']
    cl_of = ctx.state['clusters.of_rid']
    ser_item = ctx.state['series.of_hm_item']
    ser_class = ctx.state['series.of_otzer_class']
    pieces = piece_methods(ctx)
    no_person = {'persons': []} if any('persons' in f for f in hm_f.values()) else {}
    flags = collections.defaultdict(set)         # filled in by the flags stage, which runs next
    match = {m['rid']: m for m in ctx.rows('matches')}
    hm_tier = {}
    for m in match.values():
        if m['tier'] in ('A', 'B', 'C'):
            h = m['hm_item_id']
            if h not in hm_tier or TIER_RANK[m['tier']] < TIER_RANK[hm_tier[h]]:
                hm_tier[h] = m['tier']
    part_no = {}
    for s in inp.oz_shiurim:
        for i, p in enumerate(s['part_ids'], 1):
            part_no[p] = i

    rows = []
    for r in xref.oz_audio(ctx):
        oid = r['id']
        rid = ids.rid_otzer(oid)
        c = xref.oz_class_of(r)
        if c is not None and c in of_class:
            spk, sm = of_class[c]
        else:
            spk = ctx.state['matches.speaker'].get(oid)
            sm = 'presenter' if spk is not None else 'none'
        f = oz_f.get(c, None) or dict(EMPTY, cal_role={}, from_title=[], piece=[], **no_person)
        pc = pieces.get(c)
        d = xref.oz_dur(r)
        row = {'rid': rid, 'src': 'otzer', 'otzer_media_id': oid, 'otzer_shiur_id': c, 'hm_item_id': None,
               'hm_category_ids': None, 'title': r['title'], 'speaker_id': spk, 'speaker_method': sm,
               'lang': r['lang'] or None, 'spoken_lang': None, 'duration_s': None if d is None else round(d, 2),
               'part_no': part_no.get(oid)}
        row.update({k: f[k] for k in FACETS})
        row['persons'] = persons(f)
        row.update({'cal_role': f['cal_role'], 'piece_sid': pc[0] if pc else None,
                    'piece_method': pc[1] if pc else None,
                    'series_id': ser_class.get(c), 'cluster_id': cl_of.get(rid),
                    'xmatch_tier': match[rid]['tier'],
                    'flags': sorted(flags[rid]) + [f'from_title:{x}' for x in f['from_title']]})
        rows.append(row)
    for it in inp.hm_items:
        if not it['audio_url']:
            continue
        i = it['id']
        f = hm_f[i]
        langs = xref.hm_langs(ctx, it)
        nm = xref.nums(it['title'])
        row = {'rid': ids.rid_hm(i), 'src': 'hm', 'otzer_media_id': None, 'otzer_shiur_id': None, 'hm_item_id': i,
               'hm_category_ids': it['category_ids'], 'title': it['title'], 'speaker_id': of_item[i][0],
               'speaker_method': of_item[i][1], 'lang': '+'.join(langs) or None, 'spoken_lang': None,
               'duration_s': it['duration_s'], 'part_no': nm.get('part')}
        row.update({k: f[k] for k in FACETS})
        row['persons'] = persons(f)
        row.update({'cal_role': f['cal_role'], 'piece_sid': f['piece'][0] if f['piece'] else None,
                    'piece_method': ('title' if 'piece' in f['from_title'] else 'hm_label') if f['piece'] else None,
                    'series_id': ser_item.get(i), 'cluster_id': cl_of.get(i), 'xmatch_tier': hm_tier.get(i),
                    'flags': sorted(flags[i]) + [f'from_title:{x}' for x in f['from_title']]})
        rows.append(row)
    for r in rows:                              # the title parses (text_fields.py), each with its method
        stem, n, how = text_fields.title_part(r['title'])
        r.update({'title_stem': stem, 'title_part': n, 'title_part_method': how})
        mz = text_fields.mitzvos(r['title']) if 'work:sefer_hamitzvos' in r['work'] else None
        r.update({'mitzvos': mz, 'mitzvos_method': 'title' if mz else None})
        talk = 'genre:niggun' in r['genre'] and text_fields.is_talk(r['title'])
        r.update({'audio_kind': 'talk' if talk else None, 'audio_kind_method': 'title' if talk else None})
    rows.sort(key=lambda r: r['rid'])
    full_cats = {ids.rid_hm(it['id']): it['category_ids'] for it in inp.hm_items if it['audio_url']}
    for r in rows:                              # keep every line under the 2,000-character cap
        for k in ('topics', 'hm_category_ids'):
            while r[k] and len(xref_dump(r)) > 1900:
                r[k] = r[k][:-1]

    # Category facts, from the item's full category list (before the cap above trims it).
    cats = inp.by_key('hm_categories')
    subj_he = {s['sid']: s['label_he'] for s in ctx.rows('subjects')}
    months_he = {h for sid, h in subj_he.items() if h and re.fullmatch(r'cal:\d\d', sid)}
    cycles = collections.Counter()
    events = collections.Counter()
    for r in rows:
        r['tanya_cycle'] = r['hm_event'] = None
        if r['src'] != 'hm':
            continue
        paths = []
        for c in full_cats[r['rid']] or []:
            cat = cats.get(c)
            if cat:
                paths.append([(i, (cats[i]['title'] or '').strip() if i in cats else '') for i in cat['path_ids']])
        if 'work:tanya/daily' in (r['work'] or []):
            r['tanya_cycle'] = hcf.tanya_cycle(paths)
            if r['tanya_cycle']:
                cycles[r['tanya_cycle']['cycle']] += 1
        cal = sorted(r['cal'] or [], key=lambda s: (hcf.cal_sort_key(s), s))
        r['hm_event'] = hcf.hm_event(paths, months_he, [subj_he[s] for s in cal if subj_he.get(s)])
        if r['hm_event']:
            events[r['hm_event']['label_method']] += 1
            events['named'] += r['hm_event']['name'] is not None

    # language overrides: series first, then single recordings
    by_rid = {r['rid']: r for r in rows}
    sers = {s['ser_id'] for s in ctx.rows('series')}
    decs = sorted(ov.decisions('language'), key=lambda d: d['key'].startswith('rid:'))
    for d in decs:
        kind, n = d['key'].split(':')
        n = int(n)
        if kind == 'rid':
            if n not in by_rid:
                ov.missing('language', d['key'], 'no such recording')
                continue
            targets = [by_rid[n]]
        else:
            if n not in sers:
                ov.missing('language', d['key'], 'no such series')
                continue
            targets = [r for r in rows if r['series_id'] == n]
        changed = any(r['spoken_lang'] != d['decision'] for r in targets)
        for r in targets:
            r['spoken_lang'] = d['decision']
        ov.applied('language', d['key'], changed=changed)

    ctx.emit('recordings', rows, 'rid')
    ctx.emit('classes', classes(ctx, rows), 'uid')
    hemshech.emit(ctx, rows)
    oz = [r for r in rows if r['src'] == 'otzer']
    hm = [r for r in rows if r['src'] == 'hm']
    pm = collections.Counter(m for _p, m in pieces.values())
    ctx.state['recordings.piece_methods'] = pieces
    ctx.fact('recordings_otzer', len(oz))
    ctx.fact('recordings_hm', len(hm))
    ctx.fact('recordings_otzer_hours', round(sum(r['duration_s'] or 0 for r in oz) / 3600, 1))
    ctx.fact('recordings_hm_hours', round(sum(r['duration_s'] or 0 for r in hm) / 3600, 1))
    for k in ('dibur_year', 'dibur_only', 'none'):
        ctx.fact(f'piece_method_{k}', pm[k])
    for k in ('regular', 'leap'):
        ctx.fact(f'tanya_cycle_{k}', cycles[k])
    for k in ('leaf', 'month_parent', 'parent_tail', 'named'):
        ctx.fact(f'hm_event_{k}', events[k])
    ctx.fact('recordings_with_work', sum(1 for r in rows if r['work']))
    ctx.fact('recordings_from_title', sum(1 for r in rows if any(x.startswith('from_title') for x in r['flags'])))
    for k in ('hash', 'part_word'):
        ctx.fact(f'title_part_{k}', sum(1 for r in rows if r['title_part_method'] == k))
    ctx.fact('recordings_mitzvos', sum(1 for r in rows if r['mitzvos']))
    ctx.fact('recordings_talk', sum(1 for r in rows if r['audio_kind'] == 'talk'))
    ctx.log(f'{len(rows)} recordings: otzer {len(oz)}, HM {len(hm)}; otzer class pieces {dict(pm)}')


def xref_dump(r):
    import json
    return json.dumps(r, ensure_ascii=False, separators=(',', ':'))
