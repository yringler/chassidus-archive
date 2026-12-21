"""Stage `class_matches`: ordered class alignment (SPEC 4.5 step 3), the matches overrides, and the
cross_site clusters (SPEC 4.6).

Alignment, per otzer class with at least 2 timed audio parts (in the class's part order):
- A strict candidate of a part is an HM item of the class's speaker pool (as in matches) with
  hm_dur - otzer_dur in [1.5, 4.5]. Categories considered: any category of a strict candidate that holds
  strict candidates for at least 2 parts.
- For each, the category's items from the same pool, ordered by category_positions (unknown last), then id,
  are aligned to the parts by a longest common subsequence on the strict test. The category with the most
  aligned parts wins (ties: higher coverage, then lower category id).
- Accepted when aligned >= 3 and coverage >= 0.6, or aligned >= 5, or the class has 2 parts, both align to
  adjacent items, and (mean J >= 0.3 or a perek matches). coverage = aligned / timed parts.
- And only with evidence beyond durations: mean J of the aligned pairs >= 0.2, or a chapter match, or an HM
  credit (courtesy/ID3) on an aligned part, or (not for the no-speaker pool) aligned part durations that are
  not uniform (stdev/mean >= 0.02; tape sides that all run ~2,845 s align with anything).
- Accepted: aligned files become tier A, method seq, matched to the aligned item. The class's other files
  whose current A/B/C match lies outside that category (and outside the item's cluster) become X,
  method rejected_by_seq. Below the gate: aligned files keep their tier, with `seq` filled.
`seq` is the HM category id of the alignment a file is part of.

Overrides matches.json (applied after alignment):
  key 'class:<shiur_id>'  decision "reject" | {"hm_category_id": c, "part_offset": k}
      accept maps the class's i-th timed part to the category's (i+k)-th item (order as above, all authors);
      parts with no item there, and a rejected class's files, become X. decided_by override.
  key 'file:<media_id>'   decision "reject" | {"hm_item_id": n}
Multi-hit hold (after overrides): tier-A rule matches that claim one HM recording for otzer files that are not
duplicates of each other (one within-site cluster, or one upload in two classes: lengths within 1 s and agreeing
opening words) become tier B, method multi_hit (see hold_multi_hits).
Then the gap-10 rules of pairing.py (part_sum, then title_part), hm_credit_offset (2026-12-18) and hm_long_offset
(2026-12-21) pair files the alignment and the score left below A; they never touch a tier-A row or an override.
Then every tier-A match joins its otzer file to the HM item's cluster (cross_site; when two or more tier-A files
of one otzer class are on one HM item, by rule or override, by a `part_sum` edge, so the cluster's `method` says
the HM item is those otzer files joined), and clusters/ is
re-emitted; matches.hm_cluster_id becomes the final cluster of the HM item.
class_matches `method`: `seq` (the ordered alignment above), `part_sum` (a class pairs by pairing.part_sum: the
category of its runs, `aligned` = files in accepted runs), `title_part` (a class with at least 2 title_part or
tier-A files in one HM category: that category, `aligned` = those files). The last two are tier A, accepted.

Emits: class_matches (key uid); re-emits matches and clusters.
ctx.state: 'class_matches.rows', 'matches.multi_hit' (recomputed).
"""
import bisect
import collections
import re

import clusters as clusters_mod
import ids
import matches as m
import pairing
import xref

OVERRIDES = ('matches',)
STRICT = (1.5, 4.5)
EVID_J = 0.2           # mean J over the aligned pairs
EVID_SPREAD = 0.02     # stdev / mean of the aligned parts' durations: below it they look like uniform tape sides


def validate_override(ctx, name, d):
    k, v = d['key'], d['decision']
    if not (isinstance(k, str) and re.fullmatch(r'(class|file):\d+', k)):
        return "key must be 'class:<shiur_id>' or 'file:<media_id>'"
    if v == 'reject':
        return None
    if k.startswith('class:'):
        if not (isinstance(v, dict) and set(v) == {'hm_category_id', 'part_offset'}
                and all(type(v[x]) is int for x in v)):
            return 'decision must be "reject" or {"hm_category_id": int, "part_offset": int}'
    elif not (isinstance(v, dict) and set(v) == {'hm_item_id'} and type(v['hm_item_id']) is int):
        return 'decision must be "reject" or {"hm_item_id": int}'
    return None


def lcs(P, Q, ok):
    """Longest common subsequence of P and Q under ok(i, j) -> [(i, j)], deterministic."""
    n, k = len(P), len(Q)
    L = [[0] * (k + 1) for _ in range(n + 1)]
    for i in range(n - 1, -1, -1):
        Li, L1 = L[i], L[i + 1]
        for j in range(k - 1, -1, -1):
            if ok(i, j):
                Li[j] = L1[j + 1] + 1
            else:
                Li[j] = Li[j + 1] if Li[j + 1] >= L1[j] else L1[j]
    out, i, j = [], 0, 0
    while i < n and j < k:
        if ok(i, j) and L[i][j] == L[i + 1][j + 1] + 1:
            out.append((i, j))
            i += 1
            j += 1
        elif L[i + 1][j] >= L[i][j + 1]:
            i += 1
        else:
            j += 1
    return out


def cat_order(items_in_cat, cid):
    def pos(r):
        p = r['category_positions']
        if p is None:
            return None
        try:
            return p[r['category_ids'].index(cid)]
        except (ValueError, IndexError):
            return None
    return sorted(items_in_cat, key=lambda r: (pos(r) is None, pos(r) if pos(r) is not None else 0, r['id']))


def feats(ctx, o, dur, c):
    cats = ctx.inputs.by_key('hm_categories')
    cids = c['category_ids'] or []
    ct = cats[cids[0]]['title'] if cids and cids[0] in cats else None
    return m.score(o['title'], o['litwork'], dur, c, xref.hm_ctext(ctx, c), ct, xref.dibur_match(ctx, o, c['id']))


def evidence(ctx, media, durs, al, credit):
    """What supports an alignment besides durations: mean J of the aligned pairs, a chapter match, an HM credit
    on any aligned part, and the spread of the aligned parts' durations (stdev / mean)."""
    items = ctx.inputs.by_key('hm_items')
    fs = [feats(ctx, media[p], durs[p], items[c]) for p, c, _i, _j in al]
    ds = [durs[p] for p, _c, _i, _j in al]
    mean = sum(ds) / len(ds)
    sd = (sum((d - mean) ** 2 for d in ds) / len(ds)) ** 0.5
    return {'j': sum(f['J'] for f in fs) / len(fs), 'perek': any(f['pm'] for f in fs),
            'credit': any(credit.get(p) for p, _c, _i, _j in al), 'spread': sd / mean if mean else 0.0}


def align_all(ctx, credit):
    media = ctx.inputs.by_key('oz_media')
    pools = ctx.state['matches.hm_pool']
    speaker = ctx.state['matches.speaker']
    durs = ctx.state['matches.durs']
    hm_authors = ctx.state['speakers.hm_authors']
    by_cat = {}                                     # (pool key, cat) -> ordered items
    out = {}
    for s in ctx.inputs.oz_shiurim:
        parts = [p for p in s['part_ids'] if p in media and (media[p]['mime'] or '').startswith('audio/')
                 and durs.get(p) is not None]
        if len(parts) < 2:
            continue
        spk = speaker.get(parts[0])
        key = '__none__' if spk is None else spk if hm_authors.get(spk) else None
        if key is None or key not in pools:
            continue
        items, keys = pools[key]
        holds = collections.defaultdict(set)
        for i, p in enumerate(parts):
            d = durs[p]
            lo = bisect.bisect_left(keys, d + STRICT[0])
            hi = bisect.bisect_right(keys, d + STRICT[1])
            for c in items[lo:hi]:
                for cid in c['category_ids'] or []:
                    holds[cid].add(i)
        best = None
        for cid in sorted(c for c, v in holds.items() if len(v) >= 2):
            k = (key, cid)
            if k not in by_cat:
                by_cat[k] = cat_order([r for r in items if cid in (r['category_ids'] or [])], cid)
            Q = by_cat[k]
            al = lcs(parts, Q, lambda i, j: STRICT[0] <= Q[j]['duration_s'] - durs[parts[i]] <= STRICT[1])
            cand = (len(al), len(al) / len(parts), -cid)
            if best is None or cand > best[0]:
                best = (cand, cid, [(parts[i], Q[j]['id'], i, j) for i, j in al])
        if best is None:
            continue
        (_n, cov, _c), cid, al = best
        n = len(al)
        ok = (n >= 3 and cov >= 0.6) or n >= 5
        if not ok and len(parts) == 2 and n == 2 and al[1][3] == al[0][3] + 1:
            fs = [feats(ctx, media[p], durs[p], ctx.inputs.by_key('hm_items')[c]) for p, c, _i, _j in al]
            ok = sum(f['J'] for f in fs) / 2 >= 0.3 or any(f['pm'] for f in fs)
        ev = evidence(ctx, media, durs, al, credit) if ok else None
        if ok and not (ev['j'] >= EVID_J or ev['perek'] or ev['credit'] or
                       (key != '__none__' and ev['spread'] >= EVID_SPREAD)):
            ok = False                              # duration alone: no title, chapter or credit support
        offs = collections.Counter(j - i for _p, _c, i, j in al)
        off = sorted(offs.items(), key=lambda kv: (-kv[1], abs(kv[0]), kv[0]))[0][0]
        out[s['shiur_id']] = dict(cid=cid, parts=parts, aligned=al, coverage=cov, offset=off, accepted=ok, evidence=ev)
    return out


def apply_alignment(ctx, rows, al):
    items = ctx.inputs.by_key('hm_items')
    media = ctx.inputs.by_key('oz_media')
    durs = ctx.state['matches.durs']
    cl_of = ctx.state['clusters.of_rid']
    edges = ctx.state['clusters.edges']
    members = collections.defaultdict(set)
    for k, a, b in edges:
        members[a].add(b)
        members[b].add(a)
    by_oid = {r['otzer_media_id']: r for r in rows}
    stats = collections.Counter()
    for sid, a in sorted(al.items()):
        aligned = {p: c for p, c, _i, _j in a['aligned']}
        for p in a['parts']:
            r = by_oid[p]
            if p in aligned:
                r['seq'] = a['cid']
                if a['accepted']:
                    c = items[aligned[p]]
                    old = r['tier'] or 'none'
                    stats[('aligned', old, 'same' if r['hm_item_id'] == c['id'] else 'other')] += 1
                    f = feats(ctx, media[p], durs[p], c)
                    r.update({'hm_item_id': c['id'], 'hm_cluster_id': cl_of.get(c['id']), 'dd': round(f['dd'], 2),
                              'perek_match': f['pm'], 'part_match': f['qm'], 'j': round(f['J'], 3),
                              'score': round(f['s'], 3), 'lead': None, 'in_class_majority': None,
                              'tier': 'A', 'method': 'seq'})
            elif a['accepted'] and r['tier'] in ('A', 'B', 'C') and r['hm_item_id'] is not None:
                group = {r['hm_item_id']} | members[r['hm_item_id']]
                if not any(a['cid'] in (items[x]['category_ids'] or []) for x in group if x in items):
                    stats[('rejected', r['tier'])] += 1
                    r['tier'], r['method'] = 'X', 'rejected_by_seq'
    return stats


def _same_upload(ctx, a, b):
    """Two otzer files in different classes that are one recording uploaded twice: lengths within 1 s and, when
    both classes name a maamar, opening words that agree (one a prefix of the other, at least 2 words). Two parts
    of one class are never one recording (1002864/1002865, parts 3 and 4 of one length)."""
    media = ctx.inputs.by_key('oz_media')
    durs = ctx.state['matches.durs']
    ma, mb = media[a['otzer_media_id']], media[b['otzer_media_id']]
    ca, cb = xref.oz_class_of(ma), xref.oz_class_of(mb)
    if ca is None or cb is None or ca == cb:
        return False
    da, db = durs.get(ma['id']), durs.get(mb['id'])
    if da is None or db is None or abs(da - db) > 1:
        return False
    oz = ctx.state['subjects.otzer_facets']
    wa, wb = xref.piece_words(oz.get(ca)), xref.piece_words(oz.get(cb))
    if wa and wb:
        return any(x == y or (len(min(x, y, key=len).split()) >= 2 and
                              (x.startswith(min(x, y, key=len)) and y.startswith(min(x, y, key=len))))
                   for x in wa for y in wb)
    return True


def hold_multi_hits(ctx, rows):
    """Tier-A rule matches that claim one HM recording (an HM item, or its within-site cluster) for otzer files that
    are not duplicates of each other cannot all be right: each becomes tier B, method multi_hit, until a person
    decides (a match_multi_hit review row; matches.json file:<id> {"hm_item_id": n} restores one). They do not
    feed cross_site. Duplicates are files in one within-site otzer cluster, or the same upload in two classes
    (_same_upload). Override matches are never held."""
    of_rid = ctx.state['clusters.of_rid']          # within-site clusters here
    by_tgt = collections.defaultdict(list)
    for r in rows:
        if r['tier'] == 'A' and r['hm_item_id'] is not None:
            by_tgt[of_rid.get(r['hm_item_id'], r['hm_item_id'])].append(r)
    held = 0
    for tgt, rs in by_tgt.items():
        if len(rs) < 2:
            continue
        grp = {r['rid']: of_rid.get(r['rid'], r['rid']) for r in rs}
        for i, x in enumerate(rs):                 # join same uploads into one group
            for y in rs[i + 1:]:
                if grp[x['rid']] != grp[y['rid']] and _same_upload(ctx, x, y):
                    old, new = grp[y['rid']], grp[x['rid']]
                    grp = {k: (new if v == old else v) for k, v in grp.items()}
        if len(set(grp.values())) < 2:
            continue
        for r in rs:
            if r['decided_by'] != 'override':
                r['tier'], r['method'] = 'B', 'multi_hit'
                held += 1
    return held


def apply_overrides(ctx, rows):
    ov = ctx.overrides
    items = ctx.inputs.by_key('hm_items')
    media = ctx.inputs.by_key('oz_media')
    cats = ctx.inputs.by_key('hm_categories')
    shiurim = ctx.inputs.by_key('oz_shiurim')
    durs = ctx.state['matches.durs']
    cl_of = ctx.state['clusters.of_rid']
    by_oid = {r['otzer_media_id']: r for r in rows}

    def set_match(r, c):
        before = (r['tier'], r['hm_item_id'])
        if c is None:
            r.update({'tier': 'X', 'method': 'override', 'decided_by': 'override'})
        else:
            f = feats(ctx, media[r['otzer_media_id']], durs[r['otzer_media_id']] or 0, c)
            r.update({'hm_item_id': c['id'], 'hm_cluster_id': cl_of.get(c['id']), 'dd': round(f['dd'], 2),
                      'perek_match': f['pm'], 'part_match': f['qm'], 'j': round(f['J'], 3),
                      'score': round(f['s'], 3), 'tier': 'A', 'method': 'override', 'decided_by': 'override'})
        return before != (r['tier'], r['hm_item_id'])

    for d in ov.decisions('matches'):
        k, v = d['key'], d['decision']
        kind, n = k.split(':')
        n = int(n)
        if kind == 'file':
            r = by_oid.get(n)
            if r is None or (v != 'reject' and v['hm_item_id'] not in items):
                ov.missing('matches', k, 'unknown otzer audio file or HM item')
                continue
            ov.applied('matches', k, changed=set_match(r, None if v == 'reject' else items[v['hm_item_id']]))
            continue
        s = shiurim.get(n)
        if s is None or (v != 'reject' and v['hm_category_id'] not in cats):
            ov.missing('matches', k, 'unknown otzer class or HM category')
            continue
        parts = [p for p in s['part_ids'] if p in by_oid]
        changed = False
        if v == 'reject':
            for p in parts:
                changed |= set_match(by_oid[p], None)
        else:
            cid = v['hm_category_id']
            Q = cat_order([r for r in items.values() if cid in (r['category_ids'] or []) and r['audio_url']], cid)
            for i, p in enumerate(parts):
                j = i + v['part_offset']
                changed |= set_match(by_oid[p], Q[j] if 0 <= j < len(Q) else None)
                by_oid[p]['seq'] = cid
        ov.applied('matches', k, changed=changed)


def run(ctx):
    rows = [dict(r) for r in ctx.rows('matches')]
    before = {r['otzer_media_id']: r['tier'] for r in rows}
    al = align_all(ctx, {r['otzer_media_id']: r['hm_credit'] for r in rows})
    stats = apply_alignment(ctx, rows, al)
    apply_overrides(ctx, rows)
    held = hold_multi_hits(ctx, rows)
    # gap 10 (pairing.py): halves of an HM class, and title-confirmed pairs
    pf = lambda o, d, c: feats(ctx, o, d, c)       # noqa: E731
    n_ps = pairing.part_sum(ctx, rows, al, pf)
    n_tp = pairing.title_part(ctx, rows, al, pf)
    n_hc = len(pairing.hm_credit_offset(ctx, rows, al))
    n_lo = len(pairing.hm_long_offset(ctx, rows, al, pf))     # 2026-12-21: HM about 12 s longer, titles agree

    # cross_site clusters from tier-A matches
    # two or more tier-A files of one otzer class on one HM item are its parts (part_sum, by rule or override)
    edges = list(ctx.state['clusters.edges'])
    per = collections.Counter((r['otzer_shiur_id'], r['hm_item_id']) for r in rows
                              if r['tier'] == 'A' and r['hm_item_id'] is not None and r['otzer_shiur_id'] is not None)
    for r in rows:
        if r['tier'] == 'A' and r['hm_item_id'] is not None:
            ps = per[(r['otzer_shiur_id'], r['hm_item_id'])] > 1
            edges.append(('part_sum' if ps else 'cross_site', r['hm_item_id'], r['rid']))
    comps, _dropped = clusters_mod.components(edges)
    crows = clusters_mod.cluster_rows(ctx, comps)
    ctx.emit('clusters', crows, 'cluster_id')
    of_rid = {x: c['cluster_id'] for c in crows for x in c['member_rids']}
    ctx.state['clusters.of_rid'] = of_rid
    for r in rows:
        r['hm_cluster_id'] = of_rid.get(r['hm_item_id']) if r['hm_item_id'] is not None else None
    ctx.emit('matches', rows, 'rid')
    ctx.state['matches.multi_hit'] = m.multi_hit(rows)

    crs = {}
    for sid, a in sorted(al.items()):
        crs[sid] = {'uid': ids.uid_otzer(sid), 'otzer_shiur_id': sid, 'hm_category_id': a['cid'],
                    'parts': len(a['parts']), 'aligned': len(a['aligned']), 'coverage': round(a['coverage'], 3),
                    'part_offset': a['offset'], 'accepted': a['accepted'], 'tier': 'A' if a['accepted'] else 'B',
                    'method': 'seq'}
    durs = ctx.state['matches.durs']
    shiurim = ctx.inputs.by_key('oz_shiurim')
    media = ctx.inputs.by_key('oz_media')
    for method, done in (('part_sum', ctx.state['pairing.part_sum_classes']),
                         ('title_part', ctx.state['pairing.title_part_classes'])):
        for sid, (cid, x) in sorted(done.items()):
            if crs.get(sid, {}).get('accepted') or (sid in crs and crs[sid]['method'] != 'seq'):
                continue
            timed = [p for p in shiurim[sid]['part_ids'] if p in media and durs.get(p) is not None
                     and (media[p]['mime'] or '').startswith('audio/')]
            n = sum(len(ps) for ps, _q in x) if method == 'part_sum' else x
            crs[sid] = {'uid': ids.uid_otzer(sid), 'otzer_shiur_id': sid, 'hm_category_id': cid, 'parts': len(timed),
                        'aligned': n, 'coverage': round(n / len(timed), 3) if timed else 0.0, 'part_offset': 0,
                        'accepted': True, 'tier': 'A', 'method': method}
    crs = [crs[k] for k in sorted(crs)]
    ctx.emit('class_matches', crs, 'uid')
    ctx.state['class_matches.rows'] = crs

    acc = [a for a in al.values() if a['accepted']]
    nfiles = sum(len(a['aligned']) for a in acc)
    lifted = collections.Counter(before[p] for a in acc for p, _c, _i, _j in a['aligned'] if before[p] != 'A')
    ctx.log(f'classes aligned {len(al)}, accepted {len(acc)} ({nfiles} files); '
            f'lifted to A from {dict(sorted((k or "none", v) for k, v in lifted.items()))}')
    ctx.log(f'multi-hit: {held} tier-A files held at B (one HM recording, otzer files not duplicates)')
    ctx.fact('matches_multi_hit_held', held)
    ctx.log(f'pairing: part_sum {n_ps} files in {len(ctx.state["pairing.part_sum_classes"])} classes, '
            f'title_part {n_tp} files, title_part_edit {ctx.state["pairing.title_part_edit"]} (tier B)')
    ctx.fact('matches_title_part_edit_files', ctx.state['pairing.title_part_edit'])
    ctx.fact('matches_part_sum_files', n_ps)
    ctx.fact('matches_part_sum_classes', len(ctx.state['pairing.part_sum_classes']))
    ctx.fact('matches_title_part_files', n_tp)
    ctx.fact('matches_hm_credit_offset_files', n_hc)
    ctx.log(f'pairing: hm_credit_offset {n_hc} files (credited otzer copies at otzer\'s -3 s offset)')
    ctx.fact('matches_hm_long_offset_files', n_lo)
    ctx.log(f'pairing: hm_long_offset {n_lo} files (titles agree, HM 9.5-14.5 s longer)')
    ctx.log('alignment vs previous match: ' + ', '.join(f'{k}: {v}' for k, v in sorted(stats.items(), key=str)))
    t = m.report(ctx, rows, 'after alignment')
    ck = collections.Counter(c['kind'] for c in crows)
    ctx.log(f'{len(crows)} clusters: {dict(sorted(ck.items()))}; HM targets hit by more than one A/B file: '
            f"{len(ctx.state['matches.multi_hit'])}")
    for k in ('A', 'B', 'C', 'X'):
        ctx.fact(f'matches_{k}', t[k])
    ctx.fact('class_matches_accepted', len(acc))
    ctx.fact('class_matches_files', nfiles)
    ctx.fact('clusters_cross_site', ck['cross_site'])
