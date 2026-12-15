"""Stage `clusters`: within-site duplicate clusters (SPEC 4.6). cross_site is added by class_matches.

Edges between recordings (rids), then connected components:
  hm_same_url     A  HM items with the same audio_url (folder pointers)
  hm_same_md5     A  HM items with the same MD5 (media_head) and different URLs
  otzer_same_md5  A  otzer files with the same MD5
  hm_near         B  same author (not 0), duration within 1 s, same normalized file_name (> 6 chars)
  hm_near_weak    C  same author, within 1 s, same title numbers (non-empty), title+path Jaccard >= 0.6, and not
                     filed under different works (Tanya ch. 5 #1 is not Shaar Hayichud ch. 5 #1)
  otzer_near      B  same speaker, within 1.5 s, same chapter set and part, the same numbers in the title
                     (xref.title_numbers: dates, years, shiur and English part numbers), title Jaccard >= 0.8
  hm_same_name   A  same author, same file-name words in any order with a recording code, within 5 s
                     (pairing.py, gap 10); replaces the pair's hm_near edge
Near edges only join recordings whose bytes differ. A and B edges are applied: they union components.
A C edge never joins two existing clusters: it forms its own cluster only when both ends are still
unclustered; otherwise it is dropped (and counted). A cluster's tier is its weakest joining edge: an edge
whose ends are already in one component (joined by stronger edges, which are applied first) joins nothing
and does not lower the tier (gap 10: 6053 / 1007755 / 1011250, two tier-A cross_site edges and a redundant
otzer_near, was tier B and so not a cluster for the sites). `kind` is the kind of the weakest joining edge
(exact kinds: hm_same_md5 over hm_same_url), `method` every edge kind in it, redundant ones included.
Two otzer files with one MD5 whose titles name different maamarim are not joined (pairing.titles_conflict;
baruch-wilhelm 1013259 / 1013273, a wrong file at the source): they go to ctx.state['pairing.md5_conflicts']
for flags.

Emits: clusters (key cluster_id).
ctx.state:
  'clusters.of_rid'  {rid: cluster_id}
  'clusters.edges'   [(kind, rid_a, rid_b)] every edge found (near pairs included), sorted
  'clusters.dropped_weak'  [(rid_a, rid_b)] C edges that touched an existing cluster

Override clusters.json: key 'pair:<rid_a>,<rid_b>' (sorted) decision "confirm" | "split".
confirm replaces the pair's edge with an `override` edge of tier A (the cluster keeps the near kind
as its `kind`, `method` lists override); split removes the edge.
"""
import collections
import re

import ids
import pairing
import xref

OVERRIDES = ('clusters',)
RANK = {'A': 0, 'B': 1, 'C': 2}
EDGE_TIER = {'hm_same_url': 'A', 'hm_same_md5': 'A', 'otzer_same_md5': 'A', 'cross_site': 'A',
             'hm_near': 'B', 'otzer_near': 'B', 'hm_near_weak': 'C', 'override': 'A',
             'hm_same_name': 'A', 'part_sum': 'A'}
KIND_ORDER = ['hm_same_url', 'hm_same_md5', 'otzer_same_md5', 'hm_same_name', 'cross_site', 'part_sum',
              'override', 'otzer_near', 'hm_near', 'hm_near_weak']


def validate_override(ctx, name, d):
    if not (isinstance(d['key'], str) and re.fullmatch(r'pair:\d+,\d+', d['key'])):
        return "key must be 'pair:<rid_a>,<rid_b>'"
    if d['decision'] not in ('confirm', 'split'):
        return 'decision must be "confirm" or "split"'
    return None


class UF:
    def __init__(self):
        self.p = {}

    def find(self, x):
        p = self.p
        p.setdefault(x, x)
        while p[x] != x:
            p[x] = p[p[x]]
            x = p[x]
        return x

    def union(self, a, b):
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            self.p[max(ra, rb)] = min(ra, rb)


def hm_edges(ctx):
    items = xref.hm_audio(ctx)
    md5 = xref.hm_md5(ctx)
    out = []
    by_url = collections.defaultdict(list)
    for r in ctx.inputs.hm_items:
        if r['audio_url']:
            by_url[r['audio_url']].append(r['id'])
    for u, v in by_url.items():
        for x in v[1:]:
            out.append(('hm_same_url', v[0], x))
    by_md5 = collections.defaultdict(list)
    url = {r['id']: r['audio_url'] for r in ctx.inputs.hm_items}
    for i, m in md5.items():
        by_md5[m].append(i)
    for m, v in by_md5.items():
        v = sorted(v)
        for x in v[1:]:
            if url.get(x) != url.get(v[0]):
                out.append(('hm_same_md5', v[0], x))
    # near pairs (nearw2.py)
    by_a = collections.defaultdict(list)
    for r in items:
        if r['author_id']:
            by_a[r['author_id']].append(r)
    feat = {}
    for r in items:
        if r['author_id']:
            feat[r['id']] = (xref.toks(xref.hm_ctext(ctx, r)), xref.nums(r['title']),
                             re.sub(r'\W', '', (r['file_name'] or '').lower()))
    facets = ctx.state.get('subjects.item_facets', {})

    def works_differ(a, b):
        wa, wb = (set((facets.get(x) or {}).get('work') or []) for x in (a, b))
        return bool(wa and wb and wa != wb)
    for a, L in by_a.items():
        L.sort(key=lambda r: (r['duration_s'], r['id']))
        for i, o in enumerate(L):
            j = i + 1
            while j < len(L) and L[j]['duration_s'] - o['duration_s'] <= 1:
                p = L[j]
                j += 1
                if o['audio_url'] == p['audio_url'] or (md5.get(o['id']) and md5.get(o['id']) == md5.get(p['id'])):
                    continue
                ta, na, fa = feat[o['id']]
                tb, nb, fb = feat[p['id']]
                J = len(ta & tb) / max(1, len(ta | tb))
                lo, hi = sorted((o['id'], p['id']))
                if pairing.same_name(o, p):
                    continue                    # hm_same_name (below) takes the pair at tier A
                if fa == fb and len(fa) > 6:
                    out.append(('hm_near', lo, hi))
                elif J >= 0.6 and na == nb and na and not works_differ(o['id'], p['id']):
                    out.append(('hm_near_weak', lo, hi))
    return out + pairing.hm_same_name_edges(items, md5)


def oz_edges(ctx):
    au = xref.oz_audio(ctx)
    of_class = ctx.state['speakers.of_class']
    out = []
    by_md5 = collections.defaultdict(list)
    for r in au:
        if r['md5']:
            by_md5[r['md5']].append(r['id'])
    title = {r['id']: r['title'] for r in au}
    conflicts = []
    for v in by_md5.values():
        for x in v[1:]:
            if pairing.titles_conflict(title[v[0]], title[x]):
                conflicts.append((ids.rid_otzer(v[0]), ids.rid_otzer(x)))
                continue
            out.append(('otzer_same_md5', ids.rid_otzer(v[0]), ids.rid_otzer(x)))
    ctx.state['pairing.md5_conflicts'] = sorted(conflicts)
    # near: same speaker (the class's; orphans by their presenter name), within 1.5 s
    term = xref.oz_term_by_name(ctx)
    of_term = ctx.state['speakers.of_term']

    def spk(r):
        c = xref.oz_class_of(r)
        if c is not None and c in of_class:
            return of_class[c][0]
        t = term.get(r['presenter'])
        return of_term.get(t) if t else None
    by = collections.defaultdict(list)
    for r in au:
        d = xref.oz_dur(r)
        if d is not None:
            by[spk(r)].append((d, r))
    feat = {r['id']: (xref.toks(r['title']), (xref.nums(r['title']), xref.title_numbers(r['title']))) for r in au}
    for s, L in by.items():
        L.sort(key=lambda x: (x[0], x[1]['id']))
        for i, (d, o) in enumerate(L):
            j = i + 1
            while j < len(L) and L[j][0] - d <= 1.5:
                q = L[j][1]
                j += 1
                a, na = feat[o['id']]
                b, nb = feat[q['id']]
                if o['md5'] and o['md5'] == q['md5']:
                    continue
                if len(a & b) / max(1, len(a | b)) >= 0.8 and na == nb:
                    lo, hi = sorted((o['id'], q['id']))
                    out.append(('otzer_near', ids.rid_otzer(lo), ids.rid_otzer(hi)))
    return out


def components(edges, ctx=None):
    """Apply edges (kind, a, b) in tier order; returns {root: {'members', 'kinds', 'tier'}} and dropped C edges."""
    uf = UF()
    kinds = collections.defaultdict(set)
    tier = {}
    dropped = []
    for kind, a, b in sorted(edges, key=lambda e: (RANK[EDGE_TIER[e[0]]], e)):
        t = EDGE_TIER[kind]
        if t == 'C' and (a in uf.p or b in uf.p):
            dropped.append((a, b))
            continue
        if a in uf.p and b in uf.p and uf.find(a) == uf.find(b):
            kinds[uf.find(a)].add(kind)         # redundant: joins nothing, keeps the tier
            continue
        ka, kb = kinds.pop(uf.find(a), set()), kinds.pop(uf.find(b), set())
        ta, tb = tier.pop(uf.find(a), 'A'), tier.pop(uf.find(b), 'A')
        uf.union(a, b)
        r = uf.find(a)
        kinds[r] = ka | kb | {kind}
        tier[r] = max(ta, tb, t, key=lambda x: RANK[x])
    members = collections.defaultdict(list)
    for x in uf.p:
        members[uf.find(x)].append(x)
    return {r: {'members': sorted(m), 'kinds': kinds[r], 'tier': tier[r]} for r, m in members.items()}, dropped


def cluster_rows(ctx, comps):
    """Rows of clusters/ from components (shared with class_matches, which adds cross_site edges)."""
    items = ctx.inputs.by_key('hm_items')
    media = ctx.inputs.by_key('oz_media')
    of_item = ctx.state['speakers.of_item']
    of_class = ctx.state['speakers.of_class']
    rows = []
    for r, c in sorted(comps.items()):
        m = c['members']
        hm = [x for x in m if not ids.is_otzer(x)]
        oz = [ids.split_rid(x)[1] for x in m if ids.is_otzer(x)]
        scope = 'cross' if hm and oz else 'hm' if hm else 'otzer'
        weakest = [k for k in KIND_ORDER if k in c['kinds'] and EDGE_TIER[k] == c['tier']]
        exact = [k for k in ('hm_same_md5', 'otzer_same_md5', 'hm_same_url', 'hm_same_name') if k in c['kinds']]
        near = [k for k in ('otzer_near', 'hm_near', 'hm_near_weak') if k in c['kinds']]
        if scope == 'cross':
            kind = 'cross_site'
        elif c['tier'] != 'A':
            kind = weakest[-1]
        else:                       # exact, or a near pair an override confirmed
            kind = (exact or near or ['override'])[0]
        spk = set()
        for x in hm:
            if of_item.get(x, (None,))[0] is not None:
                spk.add(of_item[x][0])
        for x in oz:
            cl = xref.oz_class_of(media[x])
            if cl is not None and of_class.get(cl, (None,))[0] is not None:
                spk.add(of_class[cl][0])
        langs = set()
        for x in hm:
            langs |= {'yi' if l == 'yi' else l for l in xref.hm_langs(ctx, items[x])}
        oz_langs = {media[x]['lang'] for x in oz if media[x]['lang']}
        lang_map = {'אידיש': 'yi', 'English': 'en', 'לשון הקודש': 'he'}
        all_l = langs | {lang_map.get(l, l) for l in oz_langs}
        # canonical: HM folder owner (file_path names its own id), else an otzer file in a class, else smallest
        canon = None
        for x in hm:
            fp = items[x]['file_path'] or ''
            mm = re.match(r'^\d+/(\d+)/$', fp)
            if mm and int(mm.group(1)) == x:
                canon = x
                break
        if canon is None:
            inclass = [x for x in oz if xref.oz_class_of(media[x]) is not None]
            canon = min(hm) if hm else ids.rid_otzer(min(inclass or oz))
        rows.append({
            'cluster_id': ids.cluster_id(m), 'kind': kind, 'scope': scope, 'member_rids': m,
            'canonical_rid': canon, 'method': '+'.join(k for k in KIND_ORDER if k in c['kinds']),
            'tier': c['tier'], 'authors_differ': len(spk) > 1, 'langs_differ': len(all_l) > 1,
        })
    return rows


def apply_overrides(ctx, edges):
    ov = ctx.overrides
    have = {(a, b): k for k, a, b in edges}
    out = list(edges)
    for d in ov.decisions('clusters'):
        a, b = sorted(int(x) for x in d['key'].split(':')[1].split(','))
        k = have.get((a, b))
        if d['decision'] == 'split':
            if k is None:
                ov.missing('clusters', d['key'], 'no such pair among the cluster edges')
                continue
            out = [e for e in out if (e[1], e[2]) != (a, b)]
            ov.applied('clusters', d['key'], changed=True)
        else:
            known = all((ids.is_otzer(x) and ids.split_rid(x)[1] in ctx.inputs.by_key('oz_media')) or
                        (not ids.is_otzer(x) and x in ctx.inputs.by_key('hm_items')) for x in (a, b))
            if not known:
                ov.missing('clusters', d['key'], 'unknown rid')
                continue
            out = [e for e in out if (e[1], e[2]) != (a, b)] + [('override', a, b)]
            ov.applied('clusters', d['key'], changed=(k is None or EDGE_TIER[k] != 'A'))
    return out


def run(ctx):
    edges = sorted(set(hm_edges(ctx) + oz_edges(ctx)), key=lambda e: (e[1], e[2], e[0]))
    edges = apply_overrides(ctx, edges)
    comps, dropped = components(edges)
    rows = cluster_rows(ctx, comps)
    ctx.emit('clusters', rows, 'cluster_id')
    ctx.state['clusters.edges'] = edges
    ctx.state['clusters.dropped_weak'] = dropped
    ctx.state['clusters.of_rid'] = {x: r['cluster_id'] for r in rows for x in r['member_rids']}
    ek = collections.Counter(k for k, a, b in edges)
    ck = collections.Counter(r['kind'] for r in rows)
    url_groups = len({ctx.inputs.by_key('hm_items')[a]['audio_url'] for k, a, b in edges if k == 'hm_same_url'})
    md5_items = {x for k, a, b in edges if k == 'hm_same_md5' for x in (a, b)}
    for k, v in ck.items():
        ctx.fact(f'clusters_within_{k}', v)
    ctx.fact('clusters_hm_shared_urls', url_groups)
    ctx.fact('clusters_hm_same_md5_groups', sum(1 for r in rows if 'hm_same_md5' in r['method']))
    ctx.fact('clusters_hm_same_md5_items', len(md5_items))
    ctx.fact('clusters_otzer_same_md5_groups', sum(1 for r in rows if 'otzer_same_md5' in r['method']))
    for k in ('hm_near', 'hm_near_weak', 'otzer_near', 'hm_same_name'):
        ctx.fact(f'clusters_{k}_pairs', ek[k])
    ctx.fact('clusters_otzer_md5_title_conflicts', len(ctx.state['pairing.md5_conflicts']))
    ctx.fact('clusters_weak_pairs_dropped', len(dropped))
    ctx.log(f'edges {dict(sorted(ek.items()))}; shared URLs {url_groups}; md5 items {len(md5_items)}; '
            f'C edges dropped {len(dropped)}')
    ctx.log(f'{len(rows)} clusters: {dict(sorted(ck.items()))}')
