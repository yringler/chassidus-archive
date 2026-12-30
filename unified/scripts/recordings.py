"""Stage `recordings`: the cohesive view, one row per recording on either site (SPEC 4.3).

Rows: every otzer audio attachment (mime audio/*, rid = media id + 1,000,000) and every HM item with an
audio_url (rid = item id).

Columns:
  src                 otzer | hm
  hm_category_ids     HM: the item's categories; otzer: null
  title               otzer attachment title; HM item title
  speaker_id, speaker_method   otzer: the class's speaker (term | override | none); orphans: by presenter
                      name (presenter) or by its title (override); HM: the item's author's speaker (author | folder | override | none)
  lang                the SITE's label: otzer oz_lang (לשון הקודש / אידיש / English); HM library (en / yi)
  spoken_lang, spoken_lang_method   the spoken language (`yi`, `he`, `en`) and how it is known: `otzer_lang`,
                      `hm_library_en`, `otzer_match` (spoken_lang.py, data-gaps gap 14), `override`
                      (overrides/language.json), or the audio: `audio_lid`, `audio_tiebreak`, `audio_lid_v3`, `transcript_he_yi`, `transcript_read`
                      (transcripts/data/lang/, which wins over the source labels: owner 2026-12-21); both null
                      when not established. `lang` stays the site label
  spoken_lang_catalog, spoken_lang_catalog_method, spoken_lang_held   the value the source labels give
                      before the audio (as spoken_lang was before 2026-12-22), and held: true where the source's
                      own Yiddish (otzer_lang, otzer_match) stands against audio Hebrew until a transcript
                      settles it (transcripts/scripts/lang_apply.py)
  duration_s          otzer length_s or the MP3-header estimate; HM duration_s
  part_no             otzer: position in the class's part list (1-based); HM: the part number in the title.
                      Corrected by rec_facts.py (data gap 3; method in recording_facts.part_no_method)
  rebbe, work, section, parsha, cal, year, genre, topics   lists of sids (subjects facets; otzer: the class's)
  section_method      (d1-8) {section sid: method} for a section the subjects facets did not give: the Sefer
                      HaMaamarim year section (`piece`: the recording's piece hangs under it; `work_year`: tagged
                      with the work and one year; pieces.year_sections); null otherwise
  persons             the people the recording is about (Subjects' `person` facet, sids), not the speaker;
                      null while the subjects stage does not provide the facet
  cal_role            {cal sid: occasion | delivered | both}
  piece_sid, piece_method, piece_raw_sid   the maamar the recording studies, from the `pieces` stage
                      (pieces.py, pipeline d1-6): piece_sid is the canonical piece (one per maamar across both
                      sites), piece_raw_sid the sid its own evidence names, piece_method that evidence:
                        otzer: dibur_year / dibur_only / none (its class's title ד"ה against HM's pieces), hemshech
                        HM: hm_label, hm_title, hemshech, title, folder_ambiguous (piece_sid null)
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
  study_mode, study_mode_method   (d1-7) `girsa` / `iyun` when the title (method `title`) or else the piece sid its
                      evidence names (`piece_raw_sid`, from a folder label or title) says לגירסא / לעיונא
                      (text_fields.study_mode); null otherwise. The two classes share one piece (owner decision 3)
  audio_kind, audio_kind_method   `talk` on a niggun (genre:niggun) whose title says it is a talk
                      ('מקורות …', 'SPEACH 2'; text_fields.is_talk), method `title` (such a row also has
                      genre:drasha, subjects.py); or that overrides/recordings.json gave genre:drasha (narrated
                      tracks of Nichoach #9 and #10, checked by transcript), method `override`; null otherwise
  tanya_cycle         HM daily-Tanya rows (work:tanya/daily): {cycle: regular | leap, method, hm_category_id},
                      from the titles of the item's categories (hm_category_facts.tanya_cycle); else null
  hm_event            HM rows: {label, label_method, name, hm_category_id}: the item's category name as an
                      event label and what it says beyond its date and year (hm_category_facts.hm_event);
                      otzer rows and HM rows without categories: null
  tanya_portion, tanya_portion_method   (d1-10) HM daily-Tanya rows: {tyid, chapters: [{sid, unit, part}]},
                      the Tanya chapters the day's portion covers, from the Tanya Yomi schedule keyed by
                      (tanya_cycle.cycle, the row's cal day sids) (tanya_yomi.py; tyid is its tanya_yomi/ row);
                      method `tanya_yomi_schedule`; null otherwise and when the key is not in the schedule

Override language.json: key 'rid:<rid>' or 'ser:<ser_id>' (every recording in the series), decision a
language code ("yi", "he", "en", ...). rid decisions win over series decisions.

Emits: recordings (key rid); recording_dates (key rid, gap 1, team 2; d1-13): taught_year, recorded_date,
recorded_cal, date_precision, date_method, date_ceiling, date_ceiling_method from dates.py, when the class was
given (the Hebrew year / ISO day a source states, how it was read, and an upper bound kept apart), one row per
recording with a date or a ceiling; recording_facts (key rid, data gaps 3/9/13/15/16/17, team 3): the methods of the
corrections rec_facts.py makes to part_no, title, rebbe and the facets, and the new per-recording facts; hemshech_maamarim (key rid), from hemshech.py (pipeline d1-6): which maamar of
a hemshech each recording of one studies, with the method; tanya_yomi (key tyid, d1-10): one row per Tanya
Yomi portion with the chapters it covers and the daily-Tanya recordings of it (tanya_yomi.py). Re-emits series (key ser_id), from
series_order.py (pipeline d1-9): each series' span in its work (from its members' `section`) and its rank.
"""
import collections
import re

import hemshech
import hm_category_facts as hcf
import ids
import norm
import pieces as pieces_mod
import authors
import class_titles
import courses
import dates
import rec_facts  # data gaps 3, 9, 13, 15, 16, 17 (team 3)
import sections
import series_order
import spoken_lang
import tanya_yomi
import text_fields
import units
import xref

OVERRIDES = ('language',)
FACETS = ('rebbe', 'work', 'section', 'parsha', 'cal', 'year', 'genre', 'topics')
EMPTY = {k: [] for k in FACETS}
TIER_RANK = {'A': 0, 'B': 1, 'C': 2, 'X': 3}


def tanya_portions(ctx, rows):
    """Set tanya_portion / tanya_portion_method on every row (null off work:tanya/daily) and return the
    tanya_yomi/ rows, each with the rids of its daily recordings. Counts go to summary facts."""
    S = tanya_yomi.Schedule.load(ctx.path('data', 'vocab', 'tanya_yomi.json'))
    trows = S.rows()
    sids = {s['sid'] for s in ctx.rows('subjects')}
    for u in S.units:
        sid = tanya_yomi.unit_sid(u)
        if sid is not None and sid not in sids:
            raise ValueError(f'tanya_yomi: unit {u} maps to {sid}, which is not a subject')
    by_key = {tanya_yomi.row_key(t['cycle'], t['cal']): t for t in trows}
    for t in trows:
        t['rids'] = []
    c = collections.Counter()
    for r in rows:
        r['tanya_portion'] = r['tanya_portion_method'] = None
        if 'work:tanya/daily' not in (r['work'] or []):
            continue
        c['daily'] += 1
        cd = tanya_yomi.cal_days(r['cal'] or [])
        t = None
        if r['tanya_cycle'] and cd:
            t = by_key.get(tanya_yomi.row_key(r['tanya_cycle']['cycle'], [f'{cd[0]}-{d:02d}' for d in cd[1]]))
        if t is None:
            c['unresolved'] += 1
            continue
        t['rids'].append(r['rid'])
        r['tanya_portion'] = {'tyid': t['tyid'], 'chapters': t['chapters']}
        r['tanya_portion_method'] = tanya_yomi.METHOD
        c['resolved'] += 1
        c['spans'] += len(t['chapters']) > 1
        c['two_days'] += len(t['cal']) > 1
        c['null_sid'] += any(x['sid'] is None for x in t['chapters'])
        for x in t['chapters']:
            c['part_' + x['part']] += 1
        chk = tanya_yomi.title_check(r['title'], t['chapters'])
        if chk:
            c[f'title_{chk[0]}_{"agree" if chk[1] else "disagree"}'] += 1
    for k in ('daily', 'resolved', 'unresolved', 'spans', 'two_days', 'null_sid', 'part_whole', 'part_start',
              'part_middle', 'part_end', 'title_opens_agree', 'title_opens_disagree', 'title_names_agree',
              'title_names_disagree'):
        ctx.fact(f'tanya_portion_{k}', c[k])
    ctx.fact('tanya_yomi_portions', len(trows))
    ctx.fact('tanya_yomi_portions_with_recordings', sum(1 for t in trows if t['rids']))
    ctx.log(f'tanya_portion: {dict(c)}')
    return trows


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
    of_media = ctx.state['speakers.of_media']
    oz_f = ctx.state['subjects.otzer_facets']
    hm_f = ctx.state['subjects.item_facets']
    cl_of = ctx.state['clusters.of_rid']
    ser_item = ctx.state['series.of_hm_item']
    ser_class = ctx.state['series.of_otzer_class']
    pieces = ctx.state['pieces.class_methods']        # otzer class -> (HM sid, method), pieces.py rule 3
    piece_of = ctx.state['pieces.of_rid']            # rid -> (piece sid, raw sid, method), pieces.py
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
        elif of_media.get(oid, (None, 'none'))[1] == 'override':
            spk, sm = of_media[oid]
        else:
            spk = ctx.state['matches.speaker'].get(oid)
            sm = 'presenter' if spk is not None else 'none'
        f = oz_f.get(c, None) or dict(EMPTY, cal_role={}, from_title=[], piece=[], **no_person)
        d = xref.oz_dur(r)
        row = {'rid': rid, 'src': 'otzer', 'otzer_media_id': oid, 'otzer_shiur_id': c, 'hm_item_id': None,
               'hm_category_ids': None, 'title': r['title'], 'speaker_id': spk, 'speaker_method': sm,
               'lang': r['lang'] or None, 'spoken_lang': None, 'duration_s': None if d is None else round(d, 2),
               'part_no': part_no.get(oid)}
        row.update({k: f[k] for k in FACETS})
        row['persons'] = persons(f)
        ps, praw, pm = piece_of[rid]
        row.update({'cal_role': f['cal_role'], 'piece_sid': ps, 'piece_method': pm, 'piece_raw_sid': praw,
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
        ps, praw, pm = piece_of[ids.rid_hm(i)]
        row.update({'cal_role': f['cal_role'], 'piece_sid': ps, 'piece_method': pm, 'piece_raw_sid': praw,
                    'series_id': ser_item.get(i), 'cluster_id': cl_of.get(i), 'xmatch_tier': hm_tier.get(i),
                    'flags': sorted(flags[i]) + [f'from_title:{x}' for x in f['from_title']]})
        rows.append(row)
    # 2026-12-24: a maamar the transcript reads (overrides/pieces.json `method` `transcript`): the title names it, and
    # the section is its own; rec_facts gives the title's method and the source's title
    refiled = ctx.state['pieces.refiled']
    for r in rows:
        x = refiled.get(r['rid'])
        if x:
            x['source_title'] = r['title']
            r['title'] = pieces_mod.retitle(r['title'], x.get('retitle'), must=True)
            r.update(x.get('facets') or {})
    for r in rows:                              # the title parses (text_fields.py), each with its method
        stem, n, how = text_fields.title_part(r['title'])
        r.update({'title_stem': stem, 'title_part': n, 'title_part_method': how})
        mz = text_fields.mitzvos(r['title']) if 'work:sefer_hamitzvos' in r['work'] else None
        r.update({'mitzvos': mz, 'mitzvos_method': 'title' if mz else None})
        # a talk among the niggunim: the title says so (subjects.py then adds genre:drasha), or a hand decision in
        # overrides/recordings.json gave the niggun genre:drasha (a narrated track whose title names the niggun)
        talk = 'genre:niggun' in r['genre'] and (text_fields.is_talk(r['title']) or 'genre:drasha' in r['genre'])
        how = ('title' if text_fields.is_talk(r['title']) else 'override') if talk else None
        r.update({'audio_kind': 'talk' if talk else None, 'audio_kind_method': how})
        # owner decision 3 (d1-7): לגירסא / לעיונא classes of one maamar share its piece; the mode is a column
        sm, smh = text_fields.study_mode(r['title']), 'title'
        if not sm and r['piece_sid']:
            sm, smh = text_fields.study_mode(r['piece_raw_sid']), 'piece_raw_sid'
        r.update({'study_mode': sm, 'study_mode_method': smh if sm else None})
    # d1-8: the Sefer HaMaamarim year section (pieces.year_sections), added to `section` with its method
    ysec = ctx.state.get('pieces.year_sections') or {}
    for r in rows:
        y = ysec.get(r['rid'])
        if y and y[0] not in r['section']:
            r['section'] = r['section'] + [y[0]]
        r['section_method'] = {y[0]: y[1]} if y else None
    # >>> gap 1 (class dates, team 2): taught_year, recorded_date, recorded_cal, date_precision, date_method,
    # date_ceiling, date_ceiling_method (rules and doc in dates.py, ../docs/class-dates.md)
    dates.apply(ctx, rows)
    # d1-13 (merge): the date columns go to their own dataset, recording_dates/ (recordings/ is at its size limits)
    date_rows = dates.split(rows)
    # <<< gap 1
    # ---- team 5 (sections.py): sections from the piece (hemshech maamar, Kuntres Acharon siman, piece peers) and
    # the methods of the sections the row rules gave or narrowed (title_narrow, title, ls_sicha), in section_method
    sections.apply(ctx, rows)
    for r in rows:                              # 2026-12-24: the refiled recordings' sections (facets, above)
        for s in (refiled.get(r['rid']) or {}).get('facets', {}).get('section', ()):
            r['section_method'] = {**(r['section_method'] or {}), s: 'transcript'}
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
                rt = (refiled.get(r['rid']) or {}).get('retitle')
                paths.append([(i, pieces_mod.retitle((cats[i]['title'] or '').strip(), rt) if i in cats else '')
                              for i in cat['path_ids']])
        if 'work:tanya/daily' in (r['work'] or []):
            r['tanya_cycle'] = hcf.tanya_cycle(paths)
            if r['tanya_cycle']:
                cycles[r['tanya_cycle']['cycle']] += 1
        cal = sorted(r['cal'] or [], key=lambda s: (hcf.cal_sort_key(s), s))
        r['hm_event'] = hcf.hm_event(paths, months_he, [subj_he[s] for s in cal if subj_he.get(s)])
        if r['hm_event'] and 'work:hayom_yom' in (r['work'] or []) and any(s.startswith('cal:06-') for s in cal):
            which = hcf.adar(paths)         # Hayom Yom has 1-29 Adar twice, for a regular year and for Adar II
            cycles['adar_' + (which or 'none')] += 1
            if which:
                r['hm_event']['adar'] = which
        if r['hm_event']:
            events[r['hm_event']['label_method']] += 1
            events['named'] += r['hm_event']['name'] is not None

    # d1-10: the Tanya chapters of each daily-Tanya portion, from the schedule (never the title)
    ty_rows = tanya_portions(ctx, rows)

    # ---- data gaps 3, 9, 13, 15, 16, 17 (team 3): per-recording facts, each with its method (rec_facts.py)
    facts = rec_facts.apply(ctx, rows)
    # ---- end team 3
    # 2026-12-30: whose Sefer HaMaamarim, Sefer HaSichos and kuntresim (authors.py): the Rebbe's own work on every row,
    # before classes, courses and series spans read it
    authors.apply(ctx, rows, facts)
    ctx.emit('recording_facts', facts, 'rid')
    # ---- team 4 (d1-12): classes and primary class (units.py), series positions and mirrored-course series
    # (series_order.positions), courses (courses.py).
    # After team 3's rec_facts: classes order otzer parts by its corrected part_no. Begin block. ----
    class_rows = units.apply(ctx, rows)
    series_order.positions(ctx, rows)
    courses.apply(ctx, rows, class_rows)
    units.emit_placements(ctx, rows)
    for r in rows:                              # the chelek title parse lengthens rows: keep the 2,000 cap
        for k in ('topics', 'hm_category_ids'):
            while r[k] and len(xref_dump(r)) > 1900:
                r[k] = r[k][:-1]
    # ---- team 4: end block. ----
    # --- data-gaps team 1 (gap 14): spoken language from the source labels (spoken_lang.py) ---
    rows = spoken_lang.fill(ctx, rows)
    # --- end data-gaps team 1 ---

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
            r['spoken_lang_method'] = 'override'      # data-gaps team 1 (gap 14)
        ov.applied('language', d['key'], changed=changed)
    # then the audio (transcripts/data/lang/), which wins over the source labels but not over an override
    spoken_lang.apply_audio(ctx, rows)

    ctx.emit('recordings', rows, 'rid')
    ctx.emit('recording_dates', date_rows, 'rid')   # gap 1 (team 2), split off in d1-13
    ctx.emit('classes', class_rows, 'uid')      # team 4 (d1-12): built by units.py (was classes() above)
    ctx.emit('tanya_yomi', ty_rows, 'tyid')
    hemshech.emit(ctx, rows, ctx.state['pieces.hemshech'])
    series_order.emit(ctx, rows)
    oz = [r for r in rows if r['src'] == 'otzer']
    hm = [r for r in rows if r['src'] == 'hm']
    pm = collections.Counter(m for _p, m in pieces.values())
    ctx.fact('recordings_otzer', len(oz))
    ctx.fact('recordings_hm', len(hm))
    ctx.fact('recordings_otzer_hours', round(sum(r['duration_s'] or 0 for r in oz) / 3600, 1))
    ctx.fact('recordings_hm_hours', round(sum(r['duration_s'] or 0 for r in hm) / 3600, 1))
    for k in ('dibur_year', 'dibur_only', 'none'):
        ctx.fact(f'piece_method_{k}', pm[k])
    for k in ('regular', 'leap'):
        ctx.fact(f'tanya_cycle_{k}', cycles[k])
    for k in ('regular', 'second', 'none'):
        ctx.fact(f'hayom_yom_adar_{k}', cycles['adar_' + k])
    for k in ('leaf', 'month_parent', 'parent_tail', 'named'):
        ctx.fact(f'hm_event_{k}', events[k])
    ctx.fact('recordings_with_work', sum(1 for r in rows if r['work']))
    ctx.fact('recordings_from_title', sum(1 for r in rows if any(x.startswith('from_title') for x in r['flags'])))
    for k in ('hash', 'part_word'):
        ctx.fact(f'title_part_{k}', sum(1 for r in rows if r['title_part_method'] == k))
    for k in ('girsa', 'iyun'):
        ctx.fact(f'study_mode_{k}', sum(1 for r in rows if r['study_mode'] == k))
    ctx.fact('recordings_mitzvos', sum(1 for r in rows if r['mitzvos']))
    ctx.fact('recordings_talk', sum(1 for r in rows if r['audio_kind'] == 'talk'))
    ctx.log(f'{len(rows)} recordings: otzer {len(oz)}, HM {len(hm)}; otzer class pieces {dict(pm)}')


def xref_dump(r):
    import json
    return json.dumps(r, ensure_ascii=False, separators=(',', ':'))
