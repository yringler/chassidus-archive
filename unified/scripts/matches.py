"""Stage `matches`: cross-site file matches before class alignment (SPEC 4.5 steps 1, 2, 4, 5).

One row per otzer audio file (8,971), key rid. Ported from the analyst's near.py and tiers.py.
1. Candidates: HM items (with a file and a duration) of the otzer file's speaker, with hm_dur - otzer_dur in
   [-1.5, +6.5] (WINDOW). HM authors 0 and 211 are candidates only when the otzer class has no speaker.
   Candidates in one HM duplicate cluster count once (the best-scoring member): the target is the cluster.
2. Features and score (near.py): dd = otzer_dur - hm_dur; perek match (title, or the HM item's first category
   title); part match (חלק X vs #X / - X); J = share of the otzer title's content words (title + litwork)
   found in the HM title plus its first category's path. score = dd points (-3 -> 3; -2/-4 -> 2;
   -6..0 -> 1) + perek (+-2) + part (+-1) + 3J.
   Chapters compare as sets (xref.nums: 'פרקים י"ב-י"ד' is {12,13,14}); unequal sets contradict.
   Tiers on the best candidate (tiers.py): A strong (dd in [-4.5,-1.5], perek not contradicted, perek match
   or J >= 0.5 over at least 3 otzer content words, or fewer when the part is not contradicted and the
   maamar's opening words or the section match: xref.dibur_match), part not contradicted, and lead >= 1 over the next candidate or in the class majority
   category; B dd in [-6.5,1.5], perek not contradicted, and (J >= 0.3 or perek match or class majority);
   C dd in [-4.5,-1.5]; else D, written X.
4. hm_credit: courtesy | id3 | both | null. A tier-C file with a credit becomes B, method hm_credit_only.
5. hm_cluster_id: the HM item's duplicate cluster, if any. HM clusters hit by more than one A/B file are
   listed in ctx.state['matches.multi_hit'] for the review stage.

Files with no candidate get tier null and method no_candidate / unmapped (speaker has no HM author) /
no_duration. Emits: matches (key rid).
ctx.state:
  'matches.cands'      {otzer media id: [(feats dict, hm item id), ...]} best first (after cluster dedupe)
  'matches.speaker'    {otzer media id: speaker_id or None}
  'matches.hm_pool'    {speaker_id or None: [HM item rows]} candidate pools by duration
  'matches.multi_hit'  {hm cluster or item rid: [otzer rids]} for A/B matches
"""
import bisect
import collections

import ids
import xref

OVERRIDES = ()
WINDOW = (-1.5, 6.5)          # hm_dur - otzer_dur
NO_SPEAKER_AUTHORS = (0, 211)
DEDUPE_BY_CLUSTER = True     # one candidate per HM duplicate cluster (SPEC 4.5 step 5)


def score(o_title, o_litwork, o_dur, c, ctext, cat_title, dib=False):
    """near.score -> feats dict."""
    dd = o_dur - c['duration_s']
    on = xref.nums(o_title)
    cn = xref.nums(c['title'])
    if 'perek' not in cn and cat_title is not None:
        pn = xref.nums(cat_title)
        if 'perek' in pn:
            cn['perek'] = pn['perek']
    a = xref.toks(o_title + ' ' + (o_litwork or ''))
    b = xref.toks(ctext)
    J = xref.jac_dir(a, b)
    s = 0.0
    r = round(dd)
    s += {-3: 3, -2: 2, -4: 2}.get(r, 1 if -6 <= r <= 0 else 0)
    pm = qm = None
    if 'perek' in on and 'perek' in cn:
        pm = on['perek'] == cn['perek']
        s += 2 if pm else -2
    if 'part' in on and 'part' in cn:
        qm = on['part'] == cn['part']
        s += 1 if qm else -1
    s += 3 * J
    return {'dd': dd, 'J': J, 'pm': pm, 'qm': qm, 's': s, 'n': len(a), 'dib': dib}


STRONG_J_MIN_TOKENS = 3      # J counts as strong evidence only over at least this many otzer content words


def strong(f):
    # the token minimum is waived when the part is not contradicted and the maamar's opening words (or the
    # section) match (xref.dibur_match)
    short_ok = f['n'] >= STRONG_J_MIN_TOKENS or (f['qm'] is not False and f.get('dib'))
    return -4.5 <= f['dd'] <= -1.5 and f['pm'] is not False and bool(f['pm'] or (f['J'] >= 0.5 and short_ok))


def tier_of(f, lead, inmaj):
    if strong(f) and f['qm'] is not False and (lead is None or lead >= 1 or inmaj):
        return 'A'
    if -6.5 <= f['dd'] <= 1.5 and f['pm'] is not False and (f['J'] >= 0.3 or f['pm'] or inmaj):
        return 'B'
    if -4.5 <= f['dd'] <= -1.5:
        return 'C'
    return 'X'


def oz_speaker(ctx, r):
    of_class = ctx.state['speakers.of_class']
    c = xref.oz_class_of(r)
    if c is not None and c in of_class:
        return of_class[c][0]
    t = xref.oz_term_by_name(ctx).get(r['presenter'])
    return ctx.state['speakers.of_term'].get(t) if t else None


def hm_pools(ctx):
    """{speaker_id: items sorted by duration}; key None holds the no-speaker pool (authors 0 and 211)."""
    of_item = ctx.state['speakers.of_item']
    of_author = ctx.state['speakers.of_author']
    pools = collections.defaultdict(list)
    nospk = {of_author.get(a) for a in NO_SPEAKER_AUTHORS if a}
    for r in xref.hm_audio(ctx):
        if not r['file_name']:
            continue
        s = of_item[r['id']][0]
        pools[s].append(r)
        if s is None or s in nospk:
            pools['__none__'].append(r)
    out = {}
    for k, v in pools.items():
        v.sort(key=lambda r: (r['duration_s'], r['id']))
        out[k] = (v, [r['duration_s'] for r in v])
    return out


def candidates(ctx, o, dur, pool, cl_of, cache):
    """[(feats, item id)] best first, one per HM cluster."""
    items, keys = pool
    lo = bisect.bisect_left(keys, dur + WINDOW[0])
    hi = bisect.bisect_right(keys, dur + WINDOW[1])
    out = []
    for c in items[lo:hi]:
        if c['id'] not in cache:
            cids = c['category_ids'] or []
            cats = ctx.inputs.by_key('hm_categories')
            cat_title = cats[cids[0]]['title'] if cids and cids[0] in cats else None
            cache[c['id']] = (xref.hm_ctext(ctx, c), cat_title)
        ctext, cat_title = cache[c['id']]
        out.append((score(o['title'], o['litwork'], dur, c, ctext, cat_title, xref.dibur_match(ctx, o, c['id'])),
                    c['id']))
    out.sort(key=lambda x: (-x[0]['s'], abs(x[0]['dd'] + 3), x[1]))
    seen, ded = set(), []
    for f, cid in out:
        k = cl_of.get(cid, cid) if DEDUPE_BY_CLUSTER else cid
        if k not in seen:
            seen.add(k)
            ded.append((f, cid))
    return ded


def build_rows(ctx, cands, speaker, durs):
    """Tier every otzer file from its candidates (shared with class_matches)."""
    items = ctx.inputs.by_key('hm_items')
    cl_of = ctx.state['clusters.of_rid']
    credit = xref.oz_credit(ctx)
    media = ctx.inputs.by_key('oz_media')
    hm_authors = ctx.state['speakers.hm_authors']
    maj = collections.defaultdict(collections.Counter)
    for oid, b in cands.items():
        f, cid = b[0]
        if strong(f) and items[cid]['category_ids']:
            maj[xref.oz_class_of(media[oid]) or oid][items[cid]['category_ids'][0]] += 1
    rows = []
    for r in xref.oz_audio(ctx):
        oid = r['id']
        row = {'rid': ids.rid_otzer(oid), 'otzer_media_id': oid, 'otzer_shiur_id': xref.oz_class_of(r),
               'hm_item_id': None, 'hm_cluster_id': None, 'dd': None, 'perek_match': None,
               'part_match': None, 'j': None, 'score': None, 'lead': None, 'in_class_majority': None,
               'seq': None, 'hm_credit': credit.get(oid), 'tier': None, 'method': None, 'decided_by': 'rule'}
        b = cands.get(oid)
        if not b:
            spk = speaker.get(oid)
            if durs.get(oid) is None:
                row['method'] = 'no_duration'
            elif spk is not None and not hm_authors.get(spk):
                row['method'] = 'unmapped'
            else:
                row['method'] = 'no_candidate'
            rows.append(row)
            continue
        f, cid = b[0]
        lead = f['s'] - b[1][0]['s'] if len(b) > 1 else None
        m = maj.get(xref.oz_class_of(r) or oid)
        cats = items[cid]['category_ids']
        inmaj = bool(m) and bool(cats) and cats[0] == m.most_common(1)[0][0]
        t = tier_of(f, lead, inmaj)
        method = 'score'
        if t == 'C' and row['hm_credit']:
            t, method = 'B', 'hm_credit_only'
        row.update({'hm_item_id': cid, 'hm_cluster_id': cl_of.get(cid), 'dd': round(f['dd'], 2),
                    'perek_match': f['pm'], 'part_match': f['qm'], 'j': round(f['J'], 3),
                    'score': round(f['s'], 3), 'lead': None if lead is None else round(lead, 3),
                    'in_class_majority': inmaj, 'tier': t, 'method': method})
        rows.append(row)
    return rows


def multi_hit(rows):
    """{HM cluster or item: [otzer rids]} hit by more than one A/B file. The files of one part_sum class (halves of
    one HM item, pairing.py) are one claimant."""
    hit = collections.defaultdict(list)
    who = collections.defaultdict(set)
    for r in rows:
        if r['tier'] in ('A', 'B') and r['hm_item_id'] is not None:
            k = r['hm_cluster_id'] or r['hm_item_id']
            hit[k].append(r['rid'])
            who[k].add(('class', r['otzer_shiur_id']) if r['method'] == 'part_sum' else r['rid'])
    return {k: v for k, v in sorted(hit.items()) if len(who[k]) > 1}


def report(ctx, rows, prefix):
    t = collections.Counter(r['tier'] or r['method'] for r in rows)
    m = collections.Counter(r['method'] for r in rows)
    ctx.log(f'{prefix}: ' + ', '.join(f'{k} {t[k]}' for k in ('A', 'B', 'C', 'X', 'no_candidate', 'unmapped',
                                                             'no_duration')) +
            f'; methods {dict(sorted(m.items()))}')
    return t


def run(ctx):
    pools = hm_pools(ctx)
    cl_of = ctx.state['clusters.of_rid']
    hm_authors = ctx.state['speakers.hm_authors']
    cands, speaker, durs, cache = {}, {}, {}, {}
    for r in xref.oz_audio(ctx):
        oid = r['id']
        d = xref.oz_dur(r)
        durs[oid] = d
        spk = oz_speaker(ctx, r)
        speaker[oid] = spk
        if d is None:
            continue
        if spk is None:
            pool = pools.get('__none__')
        elif hm_authors.get(spk):
            pool = pools.get(spk)
        else:
            pool = None
        if not pool:
            continue
        b = candidates(ctx, r, d, pool, cl_of, cache)
        if b:
            cands[oid] = b
    rows = build_rows(ctx, cands, speaker, durs)
    ctx.emit('matches', rows, 'rid')
    ctx.state['matches.cands'] = cands
    ctx.state['matches.speaker'] = speaker
    ctx.state['matches.durs'] = durs
    ctx.state['matches.hm_pool'] = pools
    ctx.state['matches.multi_hit'] = multi_hit(rows)
    t = report(ctx, rows, 'before alignment')
    credit_c = sum(1 for r in rows if r['method'] == 'hm_credit_only')
    for k in ('A', 'C', 'X', 'no_candidate', 'unmapped', 'no_duration'):
        ctx.fact(f'matches_pre_{k}', t[k])
    ctx.fact('matches_pre_B', t['B'] - credit_c)             # B by score, before the credit rule
    ctx.fact('matches_pre_C', t['C'] + credit_c)             # C by score, credited ones included
    ctx.fact('matches_pre_hm_credit_C', credit_c)
    ctx.log(f"HM clusters/items hit by more than one A/B file: {len(ctx.state['matches.multi_hit'])}")
