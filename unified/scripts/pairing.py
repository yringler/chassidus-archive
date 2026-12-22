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

  hm_credit_offset  A  (2026-12-18, after title_part) an otzer file that credits HM (matches.hm_credit), left below A
                 by the score (method score or hm_credit_only), of a speaker with HM authors, in a class no alignment
                 accepted: of its candidates (the speaker's HM items, one per within-site cluster), those with
                 dd = otzer - hm in CREDIT_WINDOW [-4.5, -1.5] (otzer's usual offset: every tier-A dd by alignment
                 is in [-4, -2]). One alone is taken unless its chapter or part number or its facets (work, section,
                 parsha) contradict the file's; of several, the only one whose facets (section, parsha, a piece's
                 opening words) agree. Never when another tier-A file of a different recording claims the HM item,
                 or two such files pick it. The credit says the file came from HM; the offset and the facets say
                 which item. Control and audio check in docs/pairing.md.

  hm_long_offset  A  (2026-12-21, after hm_credit_offset) an otzer file left below A whose titles agree with one HM
                 recording of its speaker (titles_agree: title_part's test without the lengths) at hm - otzer in
                 LONG_WINDOW [4.5, 15.5] s: some uploaders' HM copies run 5-15 s longer than otzer's (owner,
                 2026-12-21: otzer 1009312-1009314 = HM 5959-5961, "yeah, same"; then Gopin's +15 s and R' Landau's
                 +5-7 s Tanya, "pair them"). Only when no other recording of
                 the speaker agrees anywhere from title_part_edit's floor to the band's top, its class supports it
                 (_class_support) and no other tier-A file claims the HM recording. Counts in docs/pairing.md.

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


def titles_agree(f, year_o, year_h):
    """The title test of title_part (and hm_long_offset) on a feats dict (matches.score) and the two titles'
    years: the same opening words (or every content word, at least TP_WORDS), the same part number, chapters not
    contradicted, the years equal when both state one. Lengths are not looked at."""
    words = bool(f['dib']) or (f['J'] >= 1.0 and f['n'] >= TP_WORDS)
    return f['qm'] is True and f['pm'] is not False and words and years_agree(year_o, year_h)


def title_ok(f, year_o, year_h, d=None):
    """The title test of title_part on a feats dict (matches.score) and the two titles' years: 'A' (title_part,
    within TP_WINDOW), 'B' (title_part_edit: the otzer file of d seconds longer by more than 15 s and at most 6%),
    or None."""
    if not titles_agree(f, year_o, year_h):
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



# ---------------------------------------------------------------- hm_credit_offset

CREDIT_WINDOW = (-4.5, -1.5)    # otzer - hm (dd), hm_credit_offset: otzer's -3 s offset (docs/pairing.md)
CREDIT_METHODS = ('score', 'hm_credit_only')
CONTRA_FACETS = ('work', 'section', 'parsha', 'cal', 'year')   # both stated, none compatible: not taken alone
AGREE_FACETS = ('section', 'parsha')
MONTHS = {f'cal:{m:02d}' for m in range(1, 14)}    # a shared month alone is not agreement; a day is


def _compat(a, b):
    """Two sids that name the same thing or one inside the other (work:tanya / work:tanya/likkutei_amarim,
    sec:pirkei_avos:1 / sec:pirkei_avos:1:17, cal:08 / cal:08-18)."""
    return a == b or any(x.startswith(y + s) for x, y in ((a, b), (b, a)) for s in ('/', ':', '-'))


def facets_vs(of, hf):
    """'contradict' when an otzer class's and an HM item's facet dicts (subjects.otzer_facets / item_facets) both
    state a work, section, parsha, date (cal) or year and none of them is compatible; 'agree' when they share a
    section, a parsha or a piece's opening words; else None. A contradiction is weak evidence (on tier-A pairs the
    sections of the two sites disagree in 355 of 1,809, the dates in 53 of 673, the years in 27 of 692), so it only
    ever withholds a pick."""
    of, hf = of or {}, hf or {}
    agree = bool(xref.piece_words(of) & xref.piece_words(hf))
    for k in CONTRA_FACETS:
        a, b = of.get(k) or [], hf.get(k) or []
        if a and b:
            if not any(_compat(x, y) for x in a for y in b):
                return 'contradict'
            agree |= k in AGREE_FACETS or (k == 'cal' and bool(set(a) & set(b) - MONTHS))
    return 'agree' if agree else None


def credit_pick(cands, of, ifac, window=CREDIT_WINDOW):
    """The hm_credit_offset choice among one otzer file's candidates [(feats, HM item id)] (matches.cands: the
    speaker's HM items, one per within-site cluster): of those with dd in `window`, the only one whose facets
    (section, parsha, a day, a piece's opening words) or opening words agree with the file's, provided its chapter
    and part numbers do not contradict the file's. A candidate that agrees but whose numbers contradict still
    counts as a rival (otzer and HM number parts differently), so it never makes another unique by dropping out.
    Returns (feats, item id) or None."""
    agree = []
    for f, cid in cands:
        if window[0] <= f['dd'] <= window[1]:
            fv = facets_vs(of, ifac.get(cid))
            if fv == 'agree' or (f['dib'] and fv != 'contradict'):
                agree.append((f, cid))
    if len(agree) != 1 or agree[0][0]['pm'] is False or agree[0][0]['qm'] is False:
        return None
    return agree[0]


def _class_support(ctx, rows, by_oid, picks):
    """Keep the picks of a class of one timed file, and of a longer class those in the HM category that holds at
    least 2 of the class's files (picks or tier-A matches): the files of one class are one course, so their HM
    copies sit together (a lone chance hit lands anywhere; Jacobson's קריעת ים סוף part 1 on a Tanya lesson)."""
    items = ctx.inputs.by_key('hm_items')
    shiurim = ctx.inputs.by_key('oz_shiurim')
    durs = ctx.state['matches.durs']
    by_cls = collections.defaultdict(list)
    for oid in picks:
        by_cls[by_oid[oid]['otzer_shiur_id']].append(oid)
    keep = {}
    for cls, oids in by_cls.items():
        if cls is None:
            keep.update({o: picks[o] for o in oids})
            continue
        timed = [p for p in shiurim[cls]['part_ids'] if p in by_oid and durs.get(p) is not None]
        if len(timed) <= 1:
            keep.update({o: picks[o] for o in oids})
            continue
        cnt = collections.Counter()
        for p in timed:
            r = by_oid[p]
            c = picks[p][2] if p in picks else r['hm_item_id'] if r['tier'] == 'A' else None
            for x in (items[c]['category_ids'] or []) if c in items else []:
                cnt[x] += 1
        good = {x for x, n in cnt.items() if n >= 2}
        keep.update({o: picks[o] for o in oids if good & set(items[picks[o][2]]['category_ids'] or [])})
    return keep


def hm_credit_offset(ctx, rows, al, window=CREDIT_WINDOW, apply=True):
    """Apply the hm_credit_offset rule to matches rows in place (apply=False: only return the picks).
    An otzer file that credits HM (hm_credit), is below tier A by the score (method score or hm_credit_only, not an
    override, a multi-hit hold or a rejection by an accepted class), has a speaker with HM authors, and whose class
    no alignment accepted, is paired with credit_pick's HM item when its class supports it (_class_support), no
    tier-A file of another recording claims it and no other such file picks it. Returns {otzer media id: (target, feats, item id)} of the pairs made."""
    cands = ctx.state['matches.cands']
    speaker = ctx.state['matches.speaker']
    hm_authors = ctx.state['speakers.hm_authors']
    of_rid = ctx.state['clusters.of_rid']
    ofac = ctx.state.get('subjects.otzer_facets', {})
    ifac = ctx.state.get('subjects.item_facets', {})
    claims = _claims(ctx, rows)
    picks = {}
    for r in rows:
        if (not r['hm_credit'] or r['tier'] == 'A' or r['decided_by'] != 'rule'
                or r['method'] not in CREDIT_METHODS):
            continue
        cls = r['otzer_shiur_id']
        if cls is not None and al.get(cls, {}).get('accepted'):
            continue
        oid = r['otzer_media_id']
        spk = speaker.get(oid)
        if spk is None or not hm_authors.get(spk):
            continue
        p = credit_pick(cands.get(oid, []), ofac.get(cls) if cls is not None else None, ifac, window)
        if p:
            picks[oid] = (of_rid.get(p[1], p[1]),) + p
    by_oid = {r['otzer_media_id']: r for r in rows}
    picks = _class_support(ctx, rows, by_oid, picks)
    by_tgt = collections.defaultdict(list)
    for oid, (tgt, _f, _c) in picks.items():
        by_tgt[tgt].append(oid)
    done = {}
    for tgt, oids in sorted(by_tgt.items()):
        mine = {of_rid.get(by_oid[o]['rid'], by_oid[o]['rid']) for o in oids}
        if len(mine) > 1 or claims.get(tgt, set()) - mine:
            continue
        for oid in oids:
            done[oid] = picks[oid]
            if apply:
                _t, f, cid = picks[oid]
                by_oid[oid].update({'hm_item_id': cid, 'hm_cluster_id': of_rid.get(cid), 'dd': round(f['dd'], 2),
                                    'perek_match': f['pm'], 'part_match': f['qm'], 'j': round(f['J'], 3),
                                    'score': round(f['s'], 3), 'lead': None, 'in_class_majority': None,
                                    'tier': 'A', 'method': 'hm_credit_offset'})
        claims[tgt] |= mine
    ctx.state['pairing.hm_credit_offset'] = len(done) if apply else ctx.state.get('pairing.hm_credit_offset', 0)
    return done


# ---------------------------------------------------------------- hm_long_offset (2026-12-21)

LONG_WINDOW = (4.5, 15.5)       # hm - otzer, hm_long_offset: HM 5-15 s longer (owner, 2026-12-21; was 9.5-14.5 the same
                                # day; the control pairs nothing else: docs/pairing.md)


def long_pick(hits, band=LONG_WINDOW):
    """The hm_long_offset choice among one otzer file's title-agreeing HM candidates [(x = hm - otzer, target,
    payload)], searched over title_part's whole window and this one: the target when it is the only one, and its
    x is in `band`. A file whose titles also agree with another recording, nearer or farther, gets none."""
    tgts = {t for _x, t, _p in hits}
    if len(tgts) != 1 or not all(band[0] <= x <= band[1] for x, _t, _p in hits):
        return None
    return min(hits, key=lambda h: (abs(h[0] - sum(band) / 2), str(h[2][1])))


def hm_long_offset(ctx, rows, al, feats, band=LONG_WINDOW, apply=True):
    """Apply the hm_long_offset rule to matches rows in place (apply=False: only return the picks). An otzer file
    below tier A (not an override, a multi-hit hold or a title_part_edit pair), whose class no alignment accepted,
    of a speaker with HM authors, is paired with the one HM recording whose titles agree with its own (titles_agree:
    opening words, part number, chapters, year) when that recording is HM 4.5-15.5 s longer and no other recording
    of the speaker within title_part's window or this one agrees (HM 4.5-15.5 s longer). Then, as for title_part and hm_credit_offset: its
    class supports it (_class_support), no tier-A file of another recording claims the HM recording and no two such
    files pick it. Returns {otzer media id: (target, feats, item id)} of the pairs made."""
    media = ctx.inputs.by_key('oz_media')
    pools = ctx.state['matches.hm_pool']
    speaker = ctx.state['matches.speaker']
    durs = ctx.state['matches.durs']
    hm_authors = ctx.state['speakers.hm_authors']
    of_rid = ctx.state['clusters.of_rid']
    claims = _claims(ctx, rows)
    picks = {}
    for r in rows:
        if (r['tier'] == 'A' or r['decided_by'] == 'override'
                or r['method'] in ('multi_hit', 'title_part_edit')):
            continue
        cls = r['otzer_shiur_id']
        if cls is not None and al.get(cls, {}).get('accepted'):
            continue
        oid = r['otzer_media_id']
        d = durs.get(oid)
        spk = speaker.get(oid)
        if d is None or spk is None or not hm_authors.get(spk) or spk not in pools:
            continue
        pool, keys = pools[spk]
        o = media[oid]
        yo = norm.find_year(o['title'])
        lo = bisect.bisect_left(keys, d + min(window(d)[0], band[0]))   # title_part(_edit)'s window and the band
        hi = bisect.bisect_right(keys, d + max(band[1], TP_WINDOW[1]))
        hits = []
        for c in pool[lo:hi]:
            f = feats(o, d, c)
            if titles_agree(f, yo, norm.find_year(xref.hm_ctext(ctx, c))):
                hits.append((-f['dd'], of_rid.get(c['id'], c['id']), (f, c['id'])))
        p = long_pick(hits, band)
        if p:
            picks[oid] = (p[1],) + p[2]
    by_oid = {r['otzer_media_id']: r for r in rows}
    picks = _class_support(ctx, rows, by_oid, picks)
    by_tgt = collections.defaultdict(list)
    for oid, (tgt, _f, _c) in picks.items():
        by_tgt[tgt].append(oid)
    done = {}
    for tgt, oids in sorted(by_tgt.items()):
        mine = {of_rid.get(by_oid[o]['rid'], by_oid[o]['rid']) for o in oids}
        if len(mine) > 1 or claims.get(tgt, set()) - mine:
            continue
        for oid in oids:
            done[oid] = picks[oid]
            if apply:
                _t, f, cid = picks[oid]
                by_oid[oid].update({'hm_item_id': cid, 'hm_cluster_id': of_rid.get(cid), 'dd': round(f['dd'], 2),
                                    'perek_match': f['pm'], 'part_match': f['qm'], 'j': round(f['J'], 3),
                                    'score': round(f['s'], 3), 'lead': None, 'in_class_majority': None,
                                    'tier': 'A', 'method': 'hm_long_offset'})
        claims[tgt] |= mine
    ctx.state['pairing.hm_long_offset'] = len(done) if apply else ctx.state.get('pairing.hm_long_offset', 0)
    return done


# ---------------------------------------------------------------- event_parts (2026-12-21)
# Called by ../../chasidut/scripts/archive_ids.py and ../../ytchassidus/scripts/archive_ids.py (they load this module
# read-only), not by a unified stage: no farbrengen is in parts on one of otzer and HM and whole on the other.

EVENT_TOL = 0.05                # |sum of targets - sum of copies| / the larger sum
EVENT_NEAR = 0.10               # groups between EVENT_TOL and this are listed (notes), not paired
# Events the owner left open (2026-12-21: no listening; to settle later with transcripts): never paired by the rule,
# always listed. (speaker, day, class year) -> why.
EVENT_OPEN = {
    (47, 'cal:08-18', 5777): "Reb Noson Gurary, Lag BaOmer 5777: c-89l (7,780 s) against HM 12029-12031 (11,763 s), "
                             "34% apart; HM #1 + #2 (7,937 s) is within 2% of it, so it may be the first two parts only",
    (66, 'cal:10-12', 5781): "Reb Yosef Klyne, Yud-Beis Tammuz 5781: y-433 + y-434 (13,773 s) against HM 12259-12263 "
                             "(15,417 s), 10.7% apart",
    (8, 'cal:08-18', 5773): "Reb Yoel Kahn, Lag BaOmer 5773: y-3xb (8,879 s) fits HM 12056-12057 (8,997 s) and chasidut "
                            "c-4az + c-4b0 (8,629 s), which an audio check found different from HM's",
}
EVENT_OPEN[(66, 'cal:10-13', 5781)] = EVENT_OPEN[(66, 'cal:10-12', 5781)]     # the videos are dated 12-13 Tammuz
EVENT_DAY = re.compile(r'^cal:\d\d-\d\d$')


def event_keys(speaker, cal, year):
    """The events a farbrengen row belongs to: (speaker, day, Hebrew year) for each day sid (`cal:MM-DD`) in `cal`.
    None without a speaker or a year."""
    if speaker is None or not year:
        return []
    return [(speaker, c, int(year)) for c in cal or [] if EVENT_DAY.match(c)]


def _order(ids, rows):
    return sorted(ids, key=lambda i: (rows[i].get('part') is None, rows[i].get('part') or 0, str(i)))


def assign_parts(q, p, rows_q, rows_p):
    """Each copy row's target row: the one its span overlaps most, both sides laid end to end in part order (then
    id) and scaled to the same total (so a trim at either end shifts nothing). {copy id: target id}."""
    def spans(ids, rows):
        tot = float(sum(rows[i]['dur'] for i in ids))
        out, t = [], 0.0
        for i in ids:
            out.append((i, t / tot, (t + rows[i]['dur']) / tot))
            t += rows[i]['dur']
        return out
    sp = spans(_order(p, rows_p), rows_p)
    out = {}
    for qi, a, b in spans(_order(q, rows_q), rows_q):
        best = max(sp, key=lambda s: (min(b, s[2]) - max(a, s[1]), -s[1]))
        out[qi] = best[0]
    return out


def b36(n):
    """A chasidut key or a YouTube n as the sites write it (c-<b36>, y-<b36>)."""
    d, o = '0123456789abcdefghijklmnopqrstuvwxyz', ''
    while True:
        n, r = divmod(n, 36)
        o = d[r] + o
        if not n:
            return o


LONGER = 'event_audio_longer'       # the method of a copy that is the main one of its cluster (event_pairs)


def settle_note(n, src, cid, tid, paired):
    """An event_pairs note as archive_ids.json `event_parts.to_settle` lists it: ids as the sites write them (cid,
    tid: the copy and target sources' id functions), or None when the group is no longer open (a near or event_day
    group whose copies were all paired in another group). `paired`: event_pairs' result, by copy."""
    if n['why'] in ('near', 'event_day') and all(q in paired for q in n['copies']):
        return None
    if n['why'] == 'extra_audio' and not all(paired.get(q, {}).get('main') for q in n['copies']):
        return None             # it joined a longer recording of another source instead
    out = {'why': n['why'], 'event': '|'.join(f'{k[0]}:{k[1]}:{k[2]}' for k in n['keys']),
            'copies': [cid(q) for q in n['copies']], 'copy_s': n['copy_s'], 'target_src': src,
            'targets': [tid(t) for t in n['targets']], 'target_s': n['target_s'],
            'diff_s': round(n['target_s'] - n['copy_s']), 'pct': round(100 * n['rel'], 1), 'note': n['note'],
            'audio': n.get('audio', '')}
    if n.get('extra'):
        out['extra'] = n['extra']           # [start, end] s in the copy (the longer file)
    return out


def met_by(au, take, ps):
    """The targets an audio check found the copies `take` in (`copy_met`; else every target it met), within ps."""
    cm = au.get('copy_met')
    met = frozenset().union(*(cm.get(q, ()) for q in take)) if cm else au.get('met', ps)
    ps = frozenset(ps) | (au.get('gap') or frozenset())
    return ps & met or ps


def event_pairs(copies, targets, tol=EVENT_TOL, apart=frozenset(), notes=None, audio=None, day_notes=False):
    """The event_parts rule. copies, targets: {id: {'keys': event_keys(...), 'dur': seconds, 'part': n or None}},
    the farbrengen rows of two sources that are still counted and not yet the same as each other (the caller drops
    rows already a tier-A copy, and targets a copy of this source already joins). Under each event key the copies
    and the targets met there are one evening in two shapes (parts and whole, or parts cut differently); they are
    the same recording when the two sums of lengths are within `tol` of the larger. A row met under two keys with
    different company is ambiguous: none of its groups is taken. `apart`: (copy id, target id) pairs an audio check
    found different, and copy ids found different from every recording; a group holding one is not taken.
    Returns {copy id: {'target': the target it overlaps most, 'targets': every target of the group (sorted),
    'copies': n, 'diff_s': sum of targets - sum of copies, 'rel': |diff| / larger sum}}.
    `notes` (a list, optional) gets the groups left for later (owner, 2026-12-21: to settle with transcripts):
    `near`, sums apart by more than `tol` and at most EVENT_NEAR; `owner_open`, a group under an EVENT_OPEN key.
    Each: {'why', 'keys', 'copies', 'targets', 'copy_s', 'target_s', 'rel', 'note', 'audio'}.
    `audio` (optional): {frozenset copies: [{'verdict', 'take', 'targets', 'met', 'target_of', 'fuller'}]}, the
    audio checks of groups (chasidut event_audio.py; owner, 2026-12-22: audio evidence over metadata). A check
    applies to a group with the same copies whose targets hold every target the audio met (`met`) and none it did
    not check (`targets`): pairing elsewhere may have taken targets the copies' audio never met. It comes before
    the lengths, the owner-open list and the older 1:1 audio guard:
      same       the group is paired whatever its lengths (method `event_audio`);
      partial    the copies the other side's audio covers (`take`) are paired (method `event_audio`) with the targets
                 the audio met; when the copy side holds more (`fuller` 'copy'), the rest is noted
                 `audio_partial_copy_fuller` for the owner;
      different  never paired; noted `audio_different` (not the same recording: a transcript may still find the
                 same evening, recorded on another device);
      unclear    the copies the check covered whole (`take`) are paired as in `partial`: each is inside what it met,
                 whatever the rest of the group is (2026-12-22); the rest stays listed (`event_day`). With none covered,
                 no change: the lengths decide as before, and a paired group is noted `audio_unclear`;
      not_checked   no change.
    A group within EVENT_NEAR that the older guard (`apart`) blocks, with no check yet, is noted `audio_guard`.
    Each result carries 'method': `event_audio` (decided by the audio) or `event_parts` (by the lengths).
    The longer version (owner, 2026-12-22: pair them and make the longer one the main one; "yes for now", with a TODO to
    see from transcripts what the extra minutes are): a check's `longer` {copy: {'targets', 'extra'}} (a copy that holds
    every target it met whole, and more) pairs that copy with those targets, method LONGER, whatever the group's verdict:
    the result's `main` is True and `extra` its own stretches ([start, end] s), and the group is noted `extra_audio`.
    The group's other copies and targets go on as before. `gap` (in a check): targets of another speaker that fill a hole
    in the group's part numbers; they count as the group's when the audio met them.
    `day_notes`: also note, as `event_day`, a group whose sums are further apart than EVENT_NEAR and that no check has
    decided: one speaker, day and year in two sources. Its lengths say nothing; the audio check decides (owner's rule:
    never from the dates)."""
    by_key = collections.defaultdict(lambda: (set(), set()))
    for side, rows in ((0, copies), (1, targets)):
        for i, r in rows.items():
            for k in r['keys']:
                by_key[k][side].add(i)
    groups = collections.defaultdict(set)
    for k, (qs, ps) in by_key.items():
        if qs and ps:
            groups[(frozenset(qs), frozenset(ps))].add(k)
    ok = []
    for qs, ps in sorted(groups, key=lambda g: (sorted(map(str, g[0])), sorted(map(str, g[1])))):
        sq = sum(copies[i]['dur'] for i in qs)
        sp = sum(targets[i]['dur'] for i in ps)
        rel = abs(sp - sq) / max(sp, sq)
        keys = sorted(groups[(qs, ps)])
        opened = [EVENT_OPEN[k] for k in keys if k in EVENT_OPEN]
        fits = [a for a in (audio or {}).get(qs, ())
                if a.get('met', frozenset()) - (a.get('gap') or frozenset()) <= ps <= a.get('targets', ps)]
        fits.sort(key=lambda a: not (a.get('gap') and a.get('verdict') in ('same', 'partial') and a['gap'] & a['met']))
        au = fits[0] if fits else {}
        v = au.get('verdict', '')

        def note(why, text, take=None, extra=None, of=None):
            take = qs if take is None else take         # qs and ps as they stand: a longer copy is taken out first
            if notes is not None:
                cs, ts = (sum(copies[i]['dur'] for i in take), sum(targets[i]['dur'] for i in of)) if of else (sq, sp)
                notes.append({'why': why, 'keys': keys, 'copies': sorted(take, key=str),
                              'targets': sorted(of or ps, key=str), 'copy_s': round(cs, 1), 'target_s': round(ts, 1),
                              'rel': round(abs(ts - cs) / max(ts, cs), 4), 'note': text,
                              'audio': v, 'extra': extra})
        longer = {q: x for q, x in (au.get('longer') or {}).items() if q in qs and x['targets'] <= ps}
        for q, x in sorted(longer.items(), key=lambda kv: str(kv[0])):
            tp = sum(targets[i]['dur'] for i in x['targets'])
            ok.append((frozenset([q]), x['targets'], tp - copies[q]['dur'], abs(tp - copies[q]['dur']) / copies[q]['dur'],
                       LONGER, dict(au, extra=x['extra'])))
            note('extra_audio', 'paired, the longer version is the main one (owner, 2026-12-22); TODO, pending '
                 'transcripts: what the extra audio is', [q], x['extra'], x['targets'])
        if longer:
            qs, ps = qs - set(longer), ps - frozenset().union(*(x['targets'] for x in longer.values()))
            if not qs or not ps:
                continue
            sq, sp = sum(copies[i]['dur'] for i in qs), sum(targets[i]['dur'] for i in ps)
            rel = abs(sp - sq) / max(sp, sq)
        if v == 'same':
            ok.append((qs, met_by(au, qs, ps), sp - sq, rel, 'event_audio', au))
            continue
        if v == 'partial':
            take = frozenset(au['take']) & qs
            if au.get('fuller') == 'copy' and (qs - take or not take):
                rest = qs - take or qs
                apart_ = frozenset(q for q in rest if 'copy_met' in au and not au['copy_met'].get(q))
                if rest - apart_:
                    note('audio_partial_copy_fuller', 'the same recording, and the copy side holds audio the other '
                         'side lacks: its uncovered files stay counted', rest - apart_)
                if apart_:
                    note('audio_different', 'these copies share no audio with the other side, though others of the group '
                         'do; not paired', apart_)
            if take:
                ok.append((take, met_by(au, take, ps), sp - sq, rel, 'event_audio', au))
            continue
        if v == 'unclear' and frozenset(au.get('take') or ()) & qs:
            take = frozenset(au['take']) & qs
            ok.append((take, met_by(au, take, ps), sp - sq, rel, 'event_audio', au))
            if qs - take:
                note('event_day', 'some of the evening is paired by the audio; these copies are not settled', qs - take)
            continue
        if v == 'different':
            note('audio_different', 'the audio is not the same recording (it may still be the same evening on '
                 'another device: a transcript would say); not paired')
            continue
        guarded = any(q in apart for q in qs) or any((q, p) in apart for q in qs for p in ps)
        if opened:
            note('owner_open', opened[0])
        elif guarded and rel <= EVENT_NEAR:
            note('audio_guard', 'an older one-file-to-one-file audio check found a pair of this group different; '
                 'the event_audio check (whole files) decides')
        elif tol < rel <= EVENT_NEAR:
            note('near', 'sums 5-10% apart: to settle later, e.g. with transcripts (owner, 2026-12-21)')
        elif rel > EVENT_NEAR and day_notes:
            note('event_day', 'one speaker, day and year in two sources, sums more than 10% apart: only the audio, or a '
                 'transcript, can say whether they share a recording')
        if opened or guarded or longer:
            continue
        if rel <= tol:
            if v == 'unclear':
                note('audio_unclear', 'paired by the event and lengths; the audio check could not confirm it')
            ok.append((qs, ps, sp - sq, rel, 'event_parts', au))
    seen = collections.Counter()
    for qs, ps, *_ in ok:
        for i in qs:
            seen[('q', i)] += 1
        for i in ps:
            seen[('p', i)] += 1
    out = {}
    for qs, ps, d, rel, method, au in ok:
        if any(seen[('q', i)] > 1 for i in qs) or any(seen[('p', i)] > 1 for i in ps):
            continue
        tgt = assign_parts(qs, [i for i in ps if i in targets], copies, targets)
        tgt.update({q: t for q, t in (au.get('target_of') or {}).items() if q in qs and t in ps})
        for qi in qs:
            out[qi] = {'target': tgt[qi], 'targets': sorted(ps, key=str), 'copies': len(qs),
                       'diff_s': round(d, 1), 'rel': round(rel, 4), 'method': method, 'audio': au.get('verdict', ''),
                       'main': method == LONGER, 'extra': au.get('extra') if method == LONGER else None}
    return out
