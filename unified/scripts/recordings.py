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
  cal_role            {cal sid: occasion | delivered | both}
  piece_sid           the first piece sid; piece_method:
                        otzer: dibur_year (HM has a piece with the same owner, year and opening words; an
                               undated work's maamar has year 0, its work standing for the date),
                               dibur_only (same words only; tier C), none (no HM piece)
                        HM: hm_label (from a category) or title (from the item title)
  series_id           ser_id (series stage)
  cluster_id          duplicate cluster, if any
  xmatch_tier         otzer: its match tier; HM: the best tier of any otzer match landing on the item
  flags               flag codes on the recording (added by the flags stage, which re-emits recordings)
                      plus from_title:<facet> for title fills

Override language.json: key 'rid:<rid>' or 'ser:<ser_id>' (every recording in the series), decision a
language code ("yi", "he", "en", ...). rid decisions win over series decisions.

Emits: recordings (key rid).
"""
import collections
import re

import ids
import norm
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
      dibur_year  HM has a piece with the same owner (rebbe or work), year (0 for an undated work's maamar) and
                  opening words
      dibur_only  HM has a piece with the same opening words only
      none        no HM piece
    Words match exactly, or as a prefix of at least two words in either direction."""
    full, words = set(), set()
    for f in ctx.state['subjects.item_facets'].values():
        for o, y, w in _keys(f):
            for v in _variants(w) or [w]:
                full.add((o, y, v))
                words.add(v)
    out = {}
    for sid, f in ctx.state['subjects.otzer_facets'].items():
        if not f['piece']:
            continue
        cand = [(o, y, v) for o, y, w in _keys(f) for v in (_variants(w) or [w])]
        if any(k in full for k in cand):
            m = 'dibur_year'
        elif any(v in words for _o, _y, v in cand):
            m = 'dibur_only'
        else:
            m = 'none'
        out[sid] = (f['piece'][0], m)
    return out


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
        f = oz_f.get(c, None) or dict(EMPTY, cal_role={}, from_title=[], piece=[])
        pc = pieces.get(c)
        d = xref.oz_dur(r)
        row = {'rid': rid, 'src': 'otzer', 'otzer_media_id': oid, 'otzer_shiur_id': c, 'hm_item_id': None,
               'hm_category_ids': None, 'title': r['title'], 'speaker_id': spk, 'speaker_method': sm,
               'lang': r['lang'] or None, 'spoken_lang': None, 'duration_s': None if d is None else round(d, 2),
               'part_no': part_no.get(oid)}
        row.update({k: f[k] for k in FACETS})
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
        row.update({'cal_role': f['cal_role'], 'piece_sid': f['piece'][0] if f['piece'] else None,
                    'piece_method': ('title' if 'piece' in f['from_title'] else 'hm_label') if f['piece'] else None,
                    'series_id': ser_item.get(i), 'cluster_id': cl_of.get(i), 'xmatch_tier': hm_tier.get(i),
                    'flags': sorted(flags[i]) + [f'from_title:{x}' for x in f['from_title']]})
        rows.append(row)
    rows.sort(key=lambda r: r['rid'])
    for r in rows:                              # keep every line under the 2,000-character cap
        for k in ('topics', 'hm_category_ids'):
            while r[k] and len(xref_dump(r)) > 1900:
                r[k] = r[k][:-1]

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
    ctx.fact('recordings_with_work', sum(1 for r in rows if r['work']))
    ctx.fact('recordings_from_title', sum(1 for r in rows if any(x.startswith('from_title') for x in r['flags'])))
    ctx.log(f'{len(rows)} recordings: otzer {len(oz)}, HM {len(hm)}; otzer class pieces {dict(pm)}')


def xref_dump(r):
    import json
    return json.dumps(r, ensure_ascii=False, separators=(',', ':'))
