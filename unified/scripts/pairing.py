"""Duplicate-pairing rules added for data gap 10 (the speaker mini-sites, 2026-12-14). Not a stage: `clusters` and
`class_matches` call it. Tests: `python3 -I scripts/test_pairing.py`. Rules, counts and examples: `docs/pairing.md`.

Within-site (called by clusters):
  hm_same_name   A  two HM items of one author whose file names hold the same words in any order (case, separators
                    and punctuation ignored: `02-noach_mayim_rabbim_page_8b_2nd_half_..._to177-d` and
                    `02-Noach - Mayim Rabbim, 2nd Half - page 8b - ... - TO177-D`), the name carries a recording code
                    (letters then digits: TO177, LT240, mr478), durations within 5 s, and the bytes differ (else they
                    are already hm_same_md5 / hm_same_url). The publisher's code names one recording, so this is the
                    same audio uploaded twice. It replaces an hm_near edge of the same pair.
  md5 conflict      two otzer files with the same MD5 whose titles name different maamarim (the opening words after
                    ד"ה differ: וישלח יעקב / וישב יעקב). The bytes are one recording, but one of the two rows is a wrong
                    file at the source; they are not merged, and the flags stage lists the pair as
                    `otzer_same_bytes_different_title`.

Cross-site (called by class_matches, after the multi-hit hold; never on a tier-A row or an override):
  part_sum    A  an otzer class cut into more files than its HM class: runs of 1 to 3 consecutive otzer parts align,
                 in order, to the items of one HM category, each run's summed length within the strict window of the
                 HM item (hm - sum in [1.5, 4.5], the offset of a single file), at least 3 runs aligned, at least one
                 of them 2 or more files long, and a run whose first file and HM item agree on the chapter or on the
                 maamar's opening words or section (xref.dibur_match), or else a mean J >= 0.8 over the runs (קונטרס
                 עץ החיים in the HM path): half the title words are not enough (J 0.5 paired קונטרס העבודה with
                 קונטרס ומעין). Every file of a run is matched to the run's HM item;
                 `dd` is then sum - hm of the run.
  title_part  A  one otzer file and one HM item of its speaker that agree on everything a title states: the maamar's
                 opening words (xref.dibur_match; for a title with no ד"ה, every one of its content words, at least 2,
                 is in the HM title or path: בשעה שעלה משה תשכ"ה), the part number (both state one, equal), chapters not
                 contradicted, the year when both state one, and lengths within hm - otzer in [-15, +6.5] (wider than
                 the score window: otzer uploads of a course can run up to ~12 s longer, e.g. Reb Meilich Zwiebel's
                 tags). Only when that HM recording is the file's only such candidate within the window (a
                 title_part_edit pair: the only one in its wider window, with none within 15 s), no tier-A file of another recording claims it, and the class supports it: a class of one
                 timed file, or at least 2 of the class's files (title_part, title_part_edit or tier A) land in one
                 HM category, which then holds the accepted pairs.
  title_part_edit  B  the same title test, but the otzer file is longer by more than 15 s and at most 6% (Reb Meilich
                 Zwiebel's קץ שם לחושך תשכ"ד: every part 20-91 s longer on otzer, in order). Most likely the same
                 recording edited differently (otzer untrimmed), possibly a different recording: not the same audio
                 by any measure the data has, so tier B. It stays out of clusters and is not counted as a duplicate
                 until a person confirms it (matches.json file:<id> {"hm_item_id": n}).

ctx.state: 'pairing.md5_conflicts' [(rid_a, rid_b)] for flags; 'pairing.part_sum_classes' {shiur_id: (cid, runs)};
'pairing.title_part_classes' {shiur_id: (cid, n)}.
"""
import bisect
import collections
import re

import norm
import xref

NAME_DUR = 5                    # s, hm_same_name
CODE = re.compile(r'^[a-z]{1,4}\d{2,4}$')
NOT_CODE = re.compile(r'^(page|part|vol|no|ch|side|sicha|shiur|perek|track|cd|disc|keta)\d')
RUN_WINDOW = (1.5, 4.5)         # hm - sum of a run (class_matches.STRICT)
MAX_RUN = 3
PART_SUM_MIN = 3                # runs aligned
PART_SUM_J = 0.8                # mean J over the runs, when no chapter or opening words match
TP_WINDOW = (-15.0, 6.5)        # hm - otzer, title_part
EDIT_SHARE = 0.06               # title_part_edit: the otzer file up to 6% longer (and more than 15 s)
TP_WORDS = 2                    # title_part without opening words: every one of at least this many otzer title words


# ---------------------------------------------------------------- within-site

def name_words(file_name):
    """The words of a file name, lowercased, sorted (separators and punctuation dropped)."""
    return tuple(sorted(t for t in re.split(r'[\W_]+', (file_name or '').lower()) if t))


def has_code(words):
    """True when the words hold a recording code: 1-4 letters then 2-4 digits, not a page/part/volume number."""
    return any(CODE.match(w) and not NOT_CODE.match(w) for w in words)


def same_name(a, b):
    """hm_same_name test on two HM item rows (file_name, duration_s): the bytes test is the caller's."""
    wa, wb = name_words(a['file_name']), name_words(b['file_name'])
    return bool(wa) and wa == wb and has_code(wa) and abs(a['duration_s'] - b['duration_s']) <= NAME_DUR


def hm_same_name_edges(items, md5):
    """[('hm_same_name', lo, hi)] over HM item rows with a file and a duration (xref.hm_audio)."""
    by = collections.defaultdict(list)
    for r in items:
        if r['author_id'] and r['file_name']:
            w = name_words(r['file_name'])
            if has_code(w):
                by[(r['author_id'], w)].append(r)
    out = []
    for _k, L in sorted(by.items()):
        L = sorted(L, key=lambda r: r['id'])
        for i, a in enumerate(L):
            for b in L[i + 1:]:
                if a['audio_url'] == b['audio_url'] or (md5.get(a['id']) and md5.get(a['id']) == md5.get(b['id'])):
                    continue
                if same_name(a, b):
                    out.append(('hm_same_name', a['id'], b['id']))
    return out


def titles_conflict(title_a, title_b):
    """Two otzer titles that name different maamarim: both have opening words after ד"ה, and neither is a word
    prefix of the other."""
    a, b = xref._dibur_words(title_a, True), xref._dibur_words(title_b, True)
    if not a or not b:
        return False
    n = min(len(a), len(b))
    return a[:n] != b[:n]


# ---------------------------------------------------------------- part_sum

def runs_dp(P, Q, window=RUN_WINDOW, max_run=MAX_RUN):
    """Align durations P (otzer parts, in order) to Q (HM items, in order): each Q item takes a run of 1..max_run
    consecutive P whose sum s has window[0] <= q - s <= window[1]; either side may skip. Maximizes the runs aligned,
    then the parts covered. Returns [(first P index, run length, Q index)], deterministic."""
    n, k = len(P), len(Q)
    best = [[(0, 0, None)] * (k + 1) for _ in range(n + 1)]
    for i in range(n - 1, -1, -1):
        for j in range(k - 1, -1, -1):
            opts = [(best[i + 1][j][0], best[i + 1][j][1], 'p'), (best[i][j + 1][0], best[i][j + 1][1], 'q')]
            s = 0.0
            for L in range(1, max_run + 1):
                if i + L > n:
                    break
                s += P[i + L - 1]
                if window[0] <= Q[j] - s <= window[1]:
                    b = best[i + L][j + 1]
                    opts.append((b[0] + 1, b[1] + L, L))
            # prefer more runs, then more parts, then the run, then skipping P (stable)
            best[i][j] = max(opts, key=lambda o: (o[0], o[1], isinstance(o[2], int), o[2] == 'p'))
    out, i, j = [], 0, 0
    while i < n and j < k:
        a = best[i][j][2]
        if a is None:
            break
        if a == 'p':
            i += 1
        elif a == 'q':
            j += 1
        else:
            out.append((i, a, j))
            i += a
            j += 1
    return out


def _claims(ctx, rows):
    """{HM target (within-site cluster or item): set of claimant keys} over tier-A rows."""
    of_rid = ctx.state['clusters.of_rid']
    out = collections.defaultdict(set)
    for r in rows:
        if r['tier'] == 'A' and r['hm_item_id'] is not None:
            out[of_rid.get(r['hm_item_id'], r['hm_item_id'])].add(of_rid.get(r['rid'], r['rid']))
    return out


def part_sum(ctx, rows, al, feats):
    """Apply the part_sum rule to matches rows in place. al: class_matches.align_all output. Returns the count."""
    import class_matches as cm
    media = ctx.inputs.by_key('oz_media')
    pools = ctx.state['matches.hm_pool']
    speaker = ctx.state['matches.speaker']
    durs = ctx.state['matches.durs']
    hm_authors = ctx.state['speakers.hm_authors']
    cands = ctx.state['matches.cands']
    of_rid = ctx.state['clusters.of_rid']
    by_oid = {r['otzer_media_id']: r for r in rows}
    claims = _claims(ctx, rows)
    by_cat = {}
    done = {}
    n_files = 0
    for s in ctx.inputs.oz_shiurim:
        sid = s['shiur_id']
        if al.get(sid, {}).get('accepted'):
            continue
        parts = [p for p in s['part_ids'] if p in by_oid and durs.get(p) is not None]
        if len(parts) < 2:
            continue
        spk = speaker.get(parts[0])
        key = '__none__' if spk is None else spk if hm_authors.get(spk) else None
        if key is None or key not in pools:
            continue
        items, _keys = pools[key]
        cats = set()
        for p in parts:
            for _f, c in cands.get(p, []):
                cats.update(ctx.inputs.by_key('hm_items')[c]['category_ids'] or [])
        orders = [parts]
        by_title = sorted(parts, key=lambda p: (xref.nums(media[p]['title']).get('part') or 10 ** 6, p))
        if by_title != parts:
            orders.append(by_title)
        best = None
        for cid in sorted(cats):
            k = (key, cid)
            if k not in by_cat:
                by_cat[k] = cm.cat_order([r for r in items if cid in (r['category_ids'] or [])], cid)
            Q = by_cat[k]
            if not Q:
                continue
            for oi, P in enumerate(orders):
                runs = runs_dp([durs[p] for p in P], [q['duration_s'] for q in Q])
                multi = sum(1 for _i, L, _j in runs if L > 1)
                cand = (len(runs), multi, -oi, -cid)
                if best is None or cand > best[0]:
                    best = (cand, cid, [([P[x] for x in range(i, i + L)], Q[j]) for i, L, j in runs])
        if best is None:
            continue
        (n, multi, _o, _c), cid, runs = best
        if n < PART_SUM_MIN or multi < 1:
            continue
        fs = [feats(media[ps[0]], durs[ps[0]], q) for ps, q in runs]
        if not (any(f['pm'] or f['dib'] for f in fs) or sum(f['J'] for f in fs) / len(fs) >= PART_SUM_J):
            continue                            # half the title words are not enough (קונטרס העבודה / קונטרס ומעין)
        accepted = []
        for ps, q in runs:
            tgt = of_rid.get(q['id'], q['id'])
            mine = {of_rid.get(by_oid[p]['rid'], by_oid[p]['rid']) for p in ps}
            rs = [by_oid[p] for p in ps]
            if any(r['decided_by'] == 'override' or (r['tier'] == 'A' and r['hm_item_id'] is not None and
                                                     of_rid.get(r['hm_item_id'], r['hm_item_id']) != tgt)
                   for r in rs):
                continue
            if claims.get(tgt, set()) - mine:
                continue
            tot = sum(durs[p] for p in ps)
            for r in rs:
                f = feats(media[r['otzer_media_id']], durs[r['otzer_media_id']], q)
                r.update({'hm_item_id': q['id'], 'hm_cluster_id': of_rid.get(q['id']), 'dd': round(tot - q['duration_s'], 2),
                          'perek_match': f['pm'], 'part_match': f['qm'], 'j': round(f['J'], 3),
                          'score': round(f['s'], 3), 'lead': None, 'in_class_majority': None, 'seq': cid,
                          'tier': 'A', 'method': 'part_sum'})
                n_files += 1
            claims[tgt] |= mine
            accepted.append((ps, q['id']))
        if accepted:
            done[sid] = (cid, accepted)
    ctx.state['pairing.part_sum_classes'] = done
    return n_files


# ---------------------------------------------------------------- title_part

def years_agree(a, b):
    return a is None or b is None or a == b


def window(d):
    """(lo, hi) of hm - otzer for title_part and title_part_edit together, for an otzer file of d seconds."""
    return (min(TP_WINDOW[0], -EDIT_SHARE * d), TP_WINDOW[1])


def title_ok(f, year_o, year_h, d=None):
    """The title test of title_part on a feats dict (matches.score) and the two titles' years: 'A' (title_part,
    within TP_WINDOW), 'B' (title_part_edit: the otzer file of d seconds longer by more than 15 s and at most 6%),
    or None."""
    words = bool(f['dib']) or (f['J'] >= 1.0 and f['n'] >= TP_WORDS)
    if not (f['qm'] is True and f['pm'] is not False and words and years_agree(year_o, year_h)):
        return None
    x = -f['dd']
    if TP_WINDOW[0] <= x <= TP_WINDOW[1]:
        return 'A'
    if d is not None and window(d)[0] <= x < TP_WINDOW[0]:
        return 'B'
    return None


def title_part(ctx, rows, al, feats):
    """Apply the title_part rule to matches rows in place. Returns the count."""
    media = ctx.inputs.by_key('oz_media')
    items = ctx.inputs.by_key('hm_items')
    pools = ctx.state['matches.hm_pool']
    speaker = ctx.state['matches.speaker']
    durs = ctx.state['matches.durs']
    hm_authors = ctx.state['speakers.hm_authors']
    of_rid = ctx.state['clusters.of_rid']
    shiurim = ctx.inputs.by_key('oz_shiurim')
    claims = _claims(ctx, rows)
    found = {}
    for r in rows:
        oid = r['otzer_media_id']
        cls = r['otzer_shiur_id']
        if r['tier'] == 'A' or r['decided_by'] == 'override' or r['method'] == 'multi_hit':
            continue
        if cls is not None and al.get(cls, {}).get('accepted'):
            continue
        d = durs.get(oid)
        if d is None:
            continue
        spk = speaker.get(oid)
        key = '__none__' if spk is None else spk if hm_authors.get(spk) else None
        if key is None or key not in pools:
            continue
        pool, keys = pools[key]
        o = media[oid]
        yo = norm.find_year(o['title'])
        w = window(d)
        lo = bisect.bisect_left(keys, d + w[0])
        hi = bisect.bisect_right(keys, d + w[1])
        hit = {}
        for c in pool[lo:hi]:
            f = feats(o, d, c)
            t = title_ok(f, yo, norm.find_year(xref.hm_ctext(ctx, c)), d)
            if t:
                hit.setdefault(of_rid.get(c['id'], c['id']), (c, f, t))
        a_hits = {k: v for k, v in hit.items() if v[2] == 'A'}
        if len(a_hits) == 1 or (not a_hits and len(hit) == 1):   # the only one within 15 s, else in the edit window
            (tgt, (c, f, t)), = (a_hits or hit).items()
            found[oid] = (tgt, c, f, t)
    # class support
    rows_by_oid = {r['otzer_media_id']: r for r in rows}
    by_cls = collections.defaultdict(list)
    for oid in sorted(found):
        by_cls[rows_by_oid[oid]['otzer_shiur_id']].append(oid)
    keep = {}
    support = {}
    for cls, oids in sorted(by_cls.items(), key=lambda kv: (kv[0] is None, kv[0] or 0)):
        if cls is None:
            for oid in oids:
                keep[oid] = found[oid]
            continue
        timed = [p for p in shiurim[cls]['part_ids'] if p in rows_by_oid and durs.get(p) is not None]
        if len(timed) == 1:
            keep[oids[0]] = found[oids[0]]
            continue
        cnt = collections.Counter()
        for oid in oids:
            for x in found[oid][1]['category_ids'] or []:
                cnt[x] += 1
        for p in timed:                                 # tier-A files of the class count too
            r = rows_by_oid[p]
            if r['tier'] == 'A' and r['hm_item_id'] in items:
                for x in items[r['hm_item_id']]['category_ids'] or []:
                    cnt[x] += 1
        if not cnt:
            continue
        cid, n = sorted(cnt.items(), key=lambda kv: (-kv[1], kv[0]))[0]
        if n < 2:
            continue
        support[cls] = (cid, n)
        for oid in oids:
            if cid in (found[oid][1]['category_ids'] or []):
                keep[oid] = found[oid]
    # one claimant per HM recording
    n_edit = 0
    by_tgt = collections.defaultdict(list)
    for oid, (tgt, _c, _f, _t) in keep.items():
        by_tgt[tgt].append(oid)
    n_files = 0
    for tgt, oids in sorted(by_tgt.items()):
        mine = {of_rid.get(rows_by_oid[o]['rid'], rows_by_oid[o]['rid']) for o in oids}
        if len(mine) > 1 or claims.get(tgt, set()) - mine:
            continue
        if all(keep[o][3] == 'B' for o in oids) and len(oids) > 1:
            continue
        for oid in oids:
            _g, c, f, t = keep[oid]
            rows_by_oid[oid].update({'hm_item_id': c['id'], 'hm_cluster_id': of_rid.get(c['id']), 'dd': round(f['dd'], 2),
                                     'perek_match': f['pm'], 'part_match': f['qm'], 'j': round(f['J'], 3),
                                     'score': round(f['s'], 3), 'lead': None, 'in_class_majority': None,
                                     'tier': t, 'method': 'title_part' if t == 'A' else 'title_part_edit'})
            n_files += t == 'A'
            n_edit += t == 'B'
        claims[tgt] |= mine
    ctx.state['pairing.title_part_classes'] = {c: v for c, v in support.items()
                                               if any(rows_by_oid[o]['method'] == 'title_part' for o in by_cls[c])}
    ctx.state['pairing.title_part_edit'] = n_edit
    return n_files

