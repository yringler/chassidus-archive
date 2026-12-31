#!/usr/bin/env python3
"""Check unified/ (SPEC section 8). Read-only. Exit 1 on any failure.

    python3 -I scripts/verify.py            # every invariant on the data as committed
    python3 -I scripts/verify.py --twice    # also: build twice and require identical bytes under data/

Each check is a function in CHECKS returning a list of problems ([] = pass) or None (skipped: what it
checks does not exist yet). Add a check by writing a function and listing it in CHECKS.
"""
import argparse
import collections
import glob
import hashlib
import os
import re
import subprocess
import sys
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build  # noqa: E402
import ids  # noqa: E402
import norm  # noqa: E402
import speakers  # noqa: E402
import inputs as inputs_mod  # noqa: E402
from shards import MAX_SHARD_BYTES, check_small_json, read_shards, verify as verify_dataset  # noqa: E402

UNIFIED = build.UNIFIED
DATA = build.DATA


def dataset_dirs():
    """data/ folders holding a manifest.json (relative to data/), sorted."""
    return sorted(os.path.relpath(os.path.dirname(p), DATA)
                  for p in glob.glob(os.path.join(DATA, '**', 'manifest.json'), recursive=True))


def load(name):
    d = os.path.join(DATA, name)
    return read_shards(d) if os.path.exists(os.path.join(d, 'manifest.json')) else None


# ---------------------------------------------------------------- checks

def check_shards():
    errs = []
    for d in dataset_dirs():
        errs += [f'{d}: {e}' for e in verify_dataset(os.path.join(DATA, d))]
    return errs


def check_small_files():
    errs = []
    for p in sorted(glob.glob(os.path.join(DATA, '**', '*.json'), recursive=True)):
        if os.path.basename(p) == 'manifest.json':
            continue
        try:
            check_small_json(os.path.relpath(p, UNIFIED), open(p, encoding='utf-8', newline='').read())
        except ValueError as e:
            errs.append(str(e))
    return errs


def check_file_sizes():
    errs = []
    for root, dirs, files in os.walk(UNIFIED):
        dirs[:] = [d for d in dirs if d not in ('work', '__pycache__')]
        for f in files:
            p = os.path.join(root, f)
            if os.path.getsize(p) > MAX_SHARD_BYTES:
                errs.append(f'{os.path.relpath(p, UNIFIED)}: {os.path.getsize(p)} bytes > {MAX_SHARD_BYTES}')
    return errs


def check_inputs():
    try:
        build.check_inputs(accept=False)
    except build.BuildError as e:
        return [str(e)]
    return []


def check_overrides():
    try:
        build.Overrides(os.path.join(DATA, 'overrides'))
    except build.BuildError as e:
        return [str(e)]
    return []


def check_recordings():
    """8,971 otzer rows; HM rows equal items with audio_url; no rid collision (rid is the shard key)."""
    rec = load('recordings')
    if rec is None:
        return None
    inp = inputs_mod.Inputs()
    n_oz = sum(1 for r in inp.oz_media if (r['mime'] or '').startswith('audio/'))
    n_hm = sum(1 for r in inp.hm_items if r['audio_url'])
    errs = []
    got_oz = sum(1 for r in rec if r['src'] == 'otzer')
    got_hm = sum(1 for r in rec if r['src'] == 'hm')
    if got_oz != n_oz:
        errs.append(f'recordings: {got_oz} otzer rows, expected {n_oz}')
    if got_hm != n_hm:
        errs.append(f'recordings: {got_hm} HM rows, expected {n_hm}')
    # owner 2026-12-22: a niggun has no spoken language (transcripts/scripts/lang_apply.py is_niggun); a talk among
    # the niggunim is a lecture (genre:drasha), so it keeps one
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(HERE)), 'transcripts', 'scripts'))
    from lang_apply import NIGGUN_METHOD, OWNER, is_niggun, settled
    named = {i for i, s in settled('rid').items() if s[1] == NIGGUN_METHOD}    # songs with no genre:niggun (rule 6)
    for r in rec:
        song = is_niggun(r['genre']) or r['rid'] in named
        if song and r['spoken_lang_method'] not in OWNER | {NIGGUN_METHOD}:
            errs.append(f"recordings: rid {r['rid']} is a niggun with spoken_lang_method {r['spoken_lang_method']}")
        if r['spoken_lang_method'] == NIGGUN_METHOD and (not song or r['spoken_lang'] is not None):
            errs.append(f"recordings: rid {r['rid']} has {NIGGUN_METHOD} but is not a niggun or has a language")
        if r['audio_kind'] == 'talk' and 'genre:drasha' not in r['genre']:
            errs.append(f"recordings: rid {r['rid']} is a talk among niggunim with no genre:drasha")
    return errs


def check_clusters():
    """No recording in two clusters; cluster_id is the smallest member."""
    cl = load('clusters')
    if cl is None:
        return None
    errs, seen = [], {}
    for c in cl:
        m = c['member_rids']
        if c['cluster_id'] != min(m):
            errs.append(f'cluster {c["cluster_id"]}: not its smallest member {min(m)}')
        for r in m:
            if r in seen:
                errs.append(f'rid {r} in clusters {seen[r]} and {c["cluster_id"]}')
            seen[r] = c['cluster_id']
    return errs


def _inp():
    if not hasattr(_inp, 'v'):
        _inp.v = inputs_mod.Inputs()
    return _inp.v


def check_speakers():
    """Each otzer term in at most one speaker; merges only by exact, unique strong or override; id rule."""
    sp = load('speakers')
    if sp is None:
        return None
    inp = _inp()
    terms = {t['id'] for t in inp.oz_terms['oz_presenter']}
    authors = inp.by_key('hm_authors')
    errs, seen_t, seen_a, seen_src = [], {}, {}, {}
    for r in sp:
        for x in r.get('source_ids') or []:
            if x in seen_src:
                errs.append(f'source teacher {x} in speakers {seen_src[x]} and {r["speaker_id"]}')
            seen_src[x] = r['speaker_id']
        if r['method'] == 'source_teacher':
            # the row was made for one of its teachers; another source's teacher may be merged into it
            own = [x for x in r['source_ids'] for src, _, local in [x.partition(':')]
                   if local.isdigit() and ids.speaker_id_source(src, int(local)) == r['speaker_id']]
            if r['otzer_term_ids'] or r['hm_author_ids'] or len(own) != 1 or not r['is_person']:
                errs.append(f'speaker {r["speaker_id"]}: source teacher {r["source_ids"]} breaks the id rule')
            continue
        for t in r['otzer_term_ids']:
            if t not in terms:
                errs.append(f'speaker {r["speaker_id"]}: unknown otzer term {t}')
            if t in seen_t:
                errs.append(f'otzer term {t} in speakers {seen_t[t]} and {r["speaker_id"]}')
            seen_t[t] = r['speaker_id']
        for a in r['hm_author_ids']:
            if a not in authors:
                errs.append(f'speaker {r["speaker_id"]}: unknown HM author {a}')
            if a in seen_a:
                errs.append(f'HM author {a} in speakers {seen_a[a]} and {r["speaker_id"]}')
            seen_a[a] = r['speaker_id']
        if r['otzer_term_ids'] and r['hm_author_ids'] and r['method'] not in ('exact', 'strong', 'override'):
            errs.append(f'speaker {r["speaker_id"]}: merged by {r["method"]}')
        if len(r['hm_author_ids']) > 1 and r['method'] != 'override':
            errs.append(f'speaker {r["speaker_id"]}: HM authors {r["hm_author_ids"]} merged without override')
        want = min(r['hm_author_ids']) if r['hm_author_ids'] else 1000 + r['otzer_term_ids'][0]
        if r['speaker_id'] != want:
            errs.append(f'speaker {r["speaker_id"]}: id should be {want}')
        if r['is_person'] == bool(set(r['hm_author_ids']) & {87, 211, 215, 205}):
            errs.append(f'speaker {r["speaker_id"]}: is_person wrong')
        want = {87: 'rebbe', 215: 'rebbe_collection', 211: 'collection', 205: 'collection'}.get(r['speaker_id'], 'teacher')
        if r['role'] != want:
            errs.append(f'speaker {r["speaker_id"]}: role {r["role"]}, should be {want}')
    for r in sp:
        why = r['sites'] and speakers.check_sites(r['sites'])
        if why:
            errs.append(f'speaker {r["speaker_id"]}: {why}')
    # no two speakers share a name or a URL slug (the sites' slug rule, sites/packages/data/src/slug.ts)
    for col in ('name_he', 'name_en', 'slug'):
        c = collections.Counter(re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFKD', r['name_en'] or '')
                                       .replace("'", '').replace('’', '').lower()).strip('-')
                                if col == 'slug' else r[col] for r in sp)
        dup = sorted(k for k, n in c.items() if k and n > 1)
        if dup:
            errs.append(f'speakers share a {col}: {dup[:5]}')
    if set(authors) - set(seen_a):
        errs.append(f'HM authors with no speaker row: {sorted(set(authors) - set(seen_a))[:10]}')
    if terms - set(seen_t):
        errs.append(f'otzer terms with no speaker row: {sorted(terms - set(seen_t))[:10]}')
    return errs


def check_source_ids():
    """Every source id in matches, class_matches, clusters and flags exists in its source dataset."""
    if load('matches') is None:
        return None
    inp = _inp()
    media, items = inp.by_key('oz_media'), inp.by_key('hm_items')
    shiurim, cats = inp.by_key('oz_shiurim'), inp.by_key('hm_categories')

    def rid_ok(rid):
        return (rid - 1_000_000 in media) if rid >= 1_000_000 else rid in items
    errs = []
    for r in load('matches'):
        if r['otzer_media_id'] not in media or r['rid'] != r['otzer_media_id'] + 1_000_000:
            errs.append(f'matches {r["rid"]}: bad otzer_media_id')
        if r['otzer_shiur_id'] is not None and r['otzer_shiur_id'] not in shiurim:
            errs.append(f'matches {r["rid"]}: unknown shiur {r["otzer_shiur_id"]}')
        if r['hm_item_id'] is not None and r['hm_item_id'] not in items:
            errs.append(f'matches {r["rid"]}: unknown HM item {r["hm_item_id"]}')
    for r in load('class_matches') or []:
        if r['otzer_shiur_id'] not in shiurim or r['hm_category_id'] not in cats:
            errs.append(f'class_matches {r["uid"]}: unknown shiur or category')
    for r in load('clusters') or []:
        errs += [f'clusters {r["cluster_id"]}: unknown rid {x}' for x in r['member_rids'] if not rid_ok(x)]
    for r in load('flags') or []:
        if not rid_ok(r['rid']):
            errs.append(f'flags {r["key"]}: unknown rid {r["rid"]}')
    return errs


def check_matches():
    """One row per otzer audio file; tiers valid; every A/B/C/X row names an HM item; every A match shares
    a cluster with its HM item (cross_site edges come only from tier A, so no C/X match feeds a cluster)."""
    ma = load('matches')
    if ma is None:
        return None
    inp = _inp()
    n_oz = sum(1 for r in inp.oz_media if (r['mime'] or '').startswith('audio/'))
    errs = []
    if len(ma) != n_oz:
        errs.append(f'matches: {len(ma)} rows, expected one per otzer audio file ({n_oz})')
    of = {}
    for c in load('clusters') or []:
        for x in c['member_rids']:
            of[x] = c['cluster_id']
    for r in ma:
        if r['tier'] not in (None, 'A', 'B', 'C', 'X'):
            errs.append(f'matches {r["rid"]}: tier {r["tier"]!r}')
        if (r['tier'] is None) != (r['hm_item_id'] is None):
            errs.append(f'matches {r["rid"]}: tier and hm_item_id disagree')
        if r['hm_item_id'] is None:
            continue
        same = of.get(r['rid']) is not None and of.get(r['rid']) == of.get(r['hm_item_id'])
        if r['tier'] == 'A' and not same:
            errs.append(f'matches {r["rid"]}: tier A but not in the cluster of HM item {r["hm_item_id"]}')
        if r['tier'] == 'A' and r['hm_cluster_id'] != of.get(r['hm_item_id']):
            errs.append(f'matches {r["rid"]}: hm_cluster_id {r["hm_cluster_id"]} != {of.get(r["hm_item_id"])}')
    return errs


# Checker round 2 anchors. Tier A (otzer rid: HM item): correct matches the strong-J token minimum had dropped, and
# duplicate uploads (Ki HaMitzvah 4423/6303, 6629/6659, DM Tzitzis/Ahavas Yisrael) the multi-hit hold had parked.
# 1002719 (Tanya דף השער) is not listed: its two best HM candidates tie (lead 0), so it stays B by rule.
RECALL_A = {1001620: 760, 1001641: 1325, 1001663: 1339, 1001762: 1178, 1001763: 1179, 1001975: 788,
            1005578: 683, 1005677: 5436, 1006181: 6218, 1006182: 877, 1006186: 2347, 1006187: 2593,
            1007521: 742, 1007546: 891, 1007547: 892, 1008334: 2016, 1008342: 653, 1008347: 657, 1008348: 658,
            1009445: 5749, 1009612: 1138, 1009614: 89, 1011690: 6764, 1008149: 5971, 1009310: 5957,
            1009336: 518, 1009352: 560,
            1004424: 1000, 1004425: 1001, 1004426: 1002, 1004427: 1004, 1006304: 1000, 1006305: 1001,
            1006306: 1002, 1006307: 1004, 1006649: 3311, 1006651: 3314, 1006654: 3317, 1006655: 3318,
            1006660: 3311, 1006663: 3314, 1006666: 3317, 1006667: 3318}
# Must not be tier A: wrong matches, and the classes of duration-only alignments (Adon Olam 2131; the no-speaker
# Tanya classes 12935/12974 that aligned to niggunim).
# 1006683 / 1006684 left this list on 2026-12-18: hm_credit_offset pairs them with HM 2839 / 2853, which an audio
# comparison found the same recording (CREDIT_A below). 1006684's old best candidate, 2813, was wrong.
NOT_A = [1002864, 1002865, 1006596, 1006625, 1009620, 1005904, 1013686, 1006244, 1012934]
NOT_A_CLASSES = [2131, 12935, 12974]
# --- gap 10 (pairing.py, team 6): title_part (Reb Meilich ויולך 5741, בשעה שעלה 12743), part_sum (Reb Leibel נר חנוכה
# halves 1727+1740 -> 1032), a hand override (Etz HaChaim 1944+1955 -> 1244); class 3877 (קונטרס העבודה) is not
# Kuntres UMaayan 4488 (J 0.5 alone is no evidence); clusters: 6053 tier A with 1007755 and 1011250 (a redundant
# otzer_near edge), the Reb Fishel second upload 19975/47606 one cluster, baruch-wilhelm 1013259/1013273 not merged.
GAP10_A = {1005741: 5355, 1012743: 5276, 1001727: 1032, 1001740: 1032, 1001944: 1244, 1001955: 1244}
GAP10_NOT_A_CLASSES = [3877]
GAP10_SAME_CLUSTER = [(6053, 1007755, 1011250), (19975, 47606), (1032, 1001727, 1001740)]
GAP10_APART = [(1013259, 1013273)]
# --- hm_credit_offset (pairing.py, 2026-12-18): HM-credited otzer copies at otzer's -3 s offset. Tier A: pairs the
# audio check found the same recording (Charitonov's parsha shiurim, Altein's Pirkei Avos, the two Yoel Kahn shiurim
# once in NOT_A). Not tier A: 1006318 (12 Sivan shiur; the one HM item in the window is a Lag BaOmer shiur, audio
# different) and 1008943 (Haazinu; the one HM item in the window is a Chanuka maamar): a lone candidate in the
# window is not enough without agreeing facets.
CREDIT_A = {1006683: 2839, 1006684: 2853, 1008954: 2587, 1008961: 2591, 1009068: 2673, 1008279: 3177,
            1008881: 2695, 1009295: 2441}
CREDIT_NOT_A = [1006318, 1008943]
# --- hm_long_offset (pairing.py, 2026-12-21): Reb Noson Gurary's Tanya ch. 1 parts 2-4, HM 11-12 s longer (owner: "yeah,
# same"); Gopin's חייב אינש part 1 (+15 s) and R' Yaakov Landau's Tanya ch. 1 part 1 (+7 s) (owner: "pair them").
# Not tier A: Reb Yoel Kahn's Shaar HaYichud ch. 8 part 1 (1004863, +14 s): another recording of his agrees too.
LONG_A = {1009312: 5959, 1009313: 5960, 1009314: 5961, 1007498: 6528, 1006229: 6238}
LONG_NOT_A = [1004863]


def check_anchors():
    """SPEC 8 anchors on matches (the series_links form of the YK anchor is checked once series_links lands)."""
    ma = load('matches')
    if ma is None:
        return None
    inp = _inp()
    items, cats = inp.by_key('hm_items'), inp.by_key('hm_categories')
    M = {r['otzer_media_id']: r for r in ma}
    errs = []
    for o, h in [(2957, 9491), (11402, 6210), (9799, 6603), (5594, 6769)]:
        if (M[o]['hm_item_id'], M[o]['tier']) != (h, 'A'):
            errs.append(f'{o}->{h} should be tier A; got {M[o]["hm_item_id"]} tier {M[o]["tier"]}')
    for o, h in [(5919, 4512), (2438, 1414)]:
        if M[o]['hm_item_id'] == h and M[o]['tier'] == 'A':
            errs.append(f'{o}->{h} must not be accepted')

    # checker round 2: correct matches that must be tier A (otzer rid -> HM item), and matches that must not be
    by_rid = {r['rid']: r for r in ma}
    for rid, h in RECALL_A.items():
        if (by_rid[rid]['hm_item_id'], by_rid[rid]['tier']) != (h, 'A'):
            errs.append(f'{rid}->{h} should be tier A; got {by_rid[rid]["hm_item_id"]} tier {by_rid[rid]["tier"]}')
    shiur_files = collections.defaultdict(list)
    for r in ma:
        shiur_files[r['otzer_shiur_id']].append(r['rid'])
    for rid in NOT_A + [x for s in NOT_A_CLASSES for x in shiur_files[s]]:
        if by_rid[rid]['tier'] == 'A':
            errs.append(f'{rid} must not be tier A (-> {by_rid[rid]["hm_item_id"]})')
    # --- gap 10 anchors
    for rid, h in GAP10_A.items():
        if (by_rid[rid]['hm_item_id'], by_rid[rid]['tier']) != (h, 'A'):
            errs.append(f'gap 10: {rid}->{h} should be tier A; got {by_rid[rid]["hm_item_id"]} tier {by_rid[rid]["tier"]}')
    for rid in [x for s in GAP10_NOT_A_CLASSES for x in shiur_files[s]]:
        if by_rid[rid]['tier'] == 'A':
            errs.append(f'gap 10: {rid} must not be tier A (-> {by_rid[rid]["hm_item_id"]})')
    for rid, h in CREDIT_A.items():
        if (by_rid[rid]['hm_item_id'], by_rid[rid]['tier'], by_rid[rid]['method']) != (h, 'A', 'hm_credit_offset'):
            errs.append(f'hm_credit_offset: {rid}->{h} should be tier A by hm_credit_offset; got '
                        f'{by_rid[rid]["hm_item_id"]} tier {by_rid[rid]["tier"]} {by_rid[rid]["method"]}')
    for rid in CREDIT_NOT_A:
        if by_rid[rid]['tier'] == 'A':
            errs.append(f'hm_credit_offset: {rid} must not be tier A (-> {by_rid[rid]["hm_item_id"]})')
    for rid, h in LONG_A.items():
        if (by_rid[rid]['hm_item_id'], by_rid[rid]['tier'], by_rid[rid]['method']) != (h, 'A', 'hm_long_offset'):
            errs.append(f'hm_long_offset: {rid}->{h} should be tier A by hm_long_offset; got '
                        f'{by_rid[rid]["hm_item_id"]} tier {by_rid[rid]["tier"]} {by_rid[rid]["method"]}')
    for rid in LONG_NOT_A:
        if by_rid[rid]['tier'] == 'A':
            errs.append(f'hm_long_offset: {rid} must not be tier A (-> {by_rid[rid]["hm_item_id"]})')
    cl = load('clusters') or []
    of = {x: c for c in cl for x in c['member_rids']}
    for grp in GAP10_SAME_CLUSTER:
        cs = {of.get(x, {}).get('cluster_id') for x in grp}
        if len(cs) != 1 or None in cs or of[grp[0]]['tier'] != 'A':
            errs.append(f'gap 10: {grp} should be one tier-A cluster')
    for a, b in GAP10_APART:
        if a in of and of[a] is of.get(b):
            errs.append(f'gap 10: {a} and {b} must not be one cluster (same bytes, different maamarim)')

    def anc(i):
        return {x for c in items[i]['category_ids'] or [] if c in cats for x in cats[c]['path_ids']}
    want = {'תניא פרק': 717, 'שער היחוד': 690, 'אגרת התשובה': 664, 'אגרת הקודש': 651}
    land = collections.defaultdict(collections.Counter)
    for s in inp.oz_shiurim:
        if s['presenter_ids'] != [763] or 'סיכום' in s['display_title'] or 6718 <= s['shiur_id'] <= 6756:
            continue
        book = next((k for k in want if k in s['display_title']), None)
        for p in s['part_ids'] if book else []:
            r = M.get(p)
            if r and r['tier'] == 'A':
                a = anc(r['hm_item_id'])
                land[book][next((c for c in want.values() if c in a), 'other')] += 1
    for book, cat in want.items():
        top = land[book].most_common(1)
        if not top or top[0][0] != cat:
            errs.append(f'YK Tanya {book}: tier-A files land mostly in {top}, expected {cat}')
    if land['תניא פרק'][717] < 274:
        errs.append(f'YK Tanya main series: {land["תניא פרק"][717]} tier-A files in 717, expected >= 274')
    return errs


def check_series():
    """SPEC 8 YK anchor on series_links: otzer YK (term 763) series link to HM 717, 690, 664, 651 as tier A;
    every link names an otzer series and an HM series."""
    ser, links = load('series'), load('series_links')
    if ser is None or links is None:
        return None
    S = {r['ser_id']: r for r in ser}
    errs = []
    for l in links:
        if S.get(l['otzer_ser_id'], {}).get('src') != 'otzer' or S.get(l['hm_ser_id'], {}).get('src') != 'hm':
            errs.append(f'series_links {l["key"]}: bad series ids {l["otzer_ser_id"]} -> {l["hm_ser_id"]}')
        if (l['tier'] == 'A') != (l['share'] >= 0.8 and l['files_matched'] >= 5):
            errs.append(f'series_links {l["key"]}: tier {l["tier"]} breaks the share rule')
    yk = 8                                      # speaker_id of otzer term 763 = HM author 8
    got = {l['hm_ser_id'] for l in links if l['tier'] == 'A' and S[l['otzer_ser_id']]['speaker_id'] == yk}
    miss = [c for c in (717, 690, 664, 651) if c not in got]
    if miss:
        errs.append(f'YK series_links: no tier-A link to HM series {miss}')
    # `name` (series.py series_name / otzer_series_name): every series has one, made by its source's rule.
    import series as SR
    for r in ser:
        want = (SR.series_name(r['path']), 'hm_path') if r['src'] == 'hm' else (r['name'], 'otzer_work_lang')
        # team 4 (d1-12): Series #n under a teacher named by its work (hm_path_work); shelf and subject series
        if r['src'] == 'hm' and r['series_method'] in ('hm_series_label', 'hm_speaker_work'):
            want = SR.series_name_work(r['path'])
        elif r['series_method'] == 'hm_shelf':
            want = (r['name'], 'hm_shelf_speaker')
        elif r['series_method'] == 'otzer_subject':
            want = (r['name'], 'otzer_subject_lang')
        if r['name_method'] == 'transcript':    # 2026-12-24: every recording refiled (overrides/pieces.json `retitle`)
            want = (r['name'] if r['name'] != SR.series_name(r['path']) else None, 'transcript')
        if not r['name'] or (r['name'], r['name_method']) != want:
            errs.append(f'series {r["ser_id"]}: name {r["name"]!r} / {r["name_method"]} breaks its rule')
    for path, want in (([{'label': 'אידיש', 'seg': 'structural'}, {'label': 'ונחה עליו - תשכ"ה', 'seg': 'piece'},
                         {'label': 'Series #1', 'seg': 'series'}], 'ונחה עליו - תשכ"ה / Series #1'),
                       ([{'label': 'Seforim', 'seg': 'structural'}, {'label': 'Reb Leibel Altein', 'seg': 'speaker'}],
                        'Reb Leibel Altein')):
        if SR.series_name(path) != want:
            errs.append(f'series_name({[x["label"] for x in path]}) = {SR.series_name(path)!r}, expected {want!r}')
    if SR.otzer_series_name('תניא', 'אידיש') != 'תניא (אידיש)':
        errs.append('otzer_series_name: expected "תניא (אידיש)"')
    # span and rank (series_order.py, pipeline d1-9): the five span columns are all set or all null, start
    # and end are sections of the series' work; series_ord is 1..N once each.
    for r in ser:
        span = (r['start_section'], r['end_section'], r['sections_covered'], r['span_method'])
        if (r['span_method'] is None) != all(x is None for x in span) or \
                r['span_method'] not in (None, 'members', 'scope') or \
                (r['span_recordings'] is None) != (r['span_method'] != 'members'):
            errs.append(f'series {r["ser_id"]}: span columns inconsistent {span}')
        for x in (r['start_section'], r['end_section']):
            if x is not None and not x.startswith('sec:' + r['work'][len('work:'):]):
                errs.append(f'series {r["ser_id"]}: span section {x} not under {r["work"]}')
        if r['series_ord_method'] != 'speaker_work_span':
            errs.append(f'series {r["ser_id"]}: series_ord_method {r["series_ord_method"]!r}')
    if sorted(r['series_ord'] for r in ser) != list(range(1, len(ser) + 1)):
        errs.append('series_ord is not 1..N once each')
    return errs


def check_label_year():
    """subjects `label_year` (subjects.py label_year): a bool on every piece with a year, null elsewhere; the rule
    on known labels (a reordered year spelling, a year with no quote mark, a label with no year)."""
    import subjects as SJ
    errs = []
    for sid, label, want in (('piece:rebbe:5744:פדה_בשלום', 'פדה בשלום - י"ב תמוז תשד"מ', True),
                             ('piece:rebbe:5700:בלילה_ההוא', 'בלילה ההוא התש', True),
                             ('piece:rebbe:5712:כימי_צאתך_לעיונא', 'כימי צאתך לעיונא', False),
                             ('piece:rebbe:5715:x', 'ויקח - תשט"ו', True),
                             ('piece:none:0:x', 'x', None), ('work:tanya', 'תניא', None)):
        if SJ.label_year(sid, label) != want:
            errs.append(f'label_year({sid}, {label}) != {want}')
    subj = load('subjects')
    if subj is None:
        return errs
    for r in subj:
        has_year = r['sid'].startswith('piece:') and r['sid'].split(':')[2] != '0'
        if has_year != isinstance(r['label_year'], bool):
            errs.append(f'subjects {r["sid"]}: label_year {r["label_year"]!r}')
    return errs


def check_review():
    """Every open review row names its override file and key; the file is one of the six override names."""
    rv = load('review')
    if rv is None:
        return None
    names = {f'data/overrides/{n}.json' for n in build.OVERRIDE_NAMES} | {'data/vocab/hemshechim.json'}
    errs = []
    for r in rv:
        if r['status'] not in ('open', 'decided'):
            errs.append(f'review {r["key"]}: status {r["status"]!r}')
        if r['override_file'] == 'data/vocab/hemshechim.json' and r['kind'] != 'hemshech_source_diff':
            errs.append(f'review {r["key"]}: only hemshech_source_diff rows name hemshechim.json')
        if r['status'] == 'open' and (r['override_file'] not in names or not r['override_key']):
            errs.append(f'review {r["key"]} ({r["kind"]}): open but names no override file/key')
    return errs


def check_transcripts():
    """rank is 1..n by score; score = sum W*T*(1 + log2 lev) over the row's reasons; the YK 6718-6756 set is in an
    unplaced otzer series (summary.json series_unplaced). It is no longer a transcript reason: its titles
    already give work and chapter (the checker's rule), so which series it is stays a review question."""
    import json
    import math
    tp, rec = load('transcript_priority'), load('recordings')
    p = os.path.join(DATA, 'summary.json')
    if tp is None or rec is None or not os.path.exists(p):
        return None
    import transcripts
    errs = []
    order = sorted(tp, key=lambda r: (-r['score'], r['rid']))
    if [r['rank'] for r in order] != list(range(1, len(tp) + 1)):
        errs.append('transcript_priority: rank is not 1..n by score desc, then rid')
    R = {r['rid']: r for r in rec}
    for r in tp:
        dh = bool(transcripts.DH_RE.search(norm.unify_quotes(R[r['rid']]['title'] or '')))
        want = sum(transcripts.WEIGHTS[k] * transcripts.trust(k, dh) * (1 + math.log2(lev))
                   for k, lev in r['reason_leverage'].items())
        if abs(want - r['score']) > 0.01 or sorted(r['reason_leverage']) != r['reasons']:
            errs.append(f'transcript_priority {r["rid"]}: score {r["score"]} != {want:.3f}')
    unplaced = set(json.load(open(p, encoding='utf-8')).get('series_unplaced', []))
    yk = {r['series_id'] for r in rec if r['src'] == 'otzer' and r['otzer_shiur_id'] is not None
          and 6718 <= r['otzer_shiur_id'] <= 6756}
    if not yk or not yk <= unplaced:
        errs.append(f'YK 6718-6756: series {sorted(yk)} not all in series_unplaced')
    return errs[:50]


def check_pieces():
    """Every otzer dibur_year recording carries a piece sid some HM recording has."""
    rec = load('recordings')
    if rec is None:
        return None
    hm = {r['piece_sid'] for r in rec if r['src'] == 'hm' and r['piece_sid']}
    bad = [r['rid'] for r in rec if r['src'] == 'otzer' and r['piece_method'] == 'dibur_year'
           and r['piece_sid'] not in hm]
    return [f'{len(bad)} dibur_year recordings carry a piece sid no HM recording has, e.g. {bad[:5]}'] if bad else []


def check_piece_layer():
    """pieces/ (pipeline d1-6): one row per piece a recording carries, the same set as the subjects' pieces, counts
    that match the recordings, aliases that are no piece's own sid, known methods."""
    rec, pcs, subj, src = load('recordings'), load('pieces'), load('subjects'), load('subject_sources')
    if rec is None or pcs is None or subj is None:
        return None
    errs = []
    sids = {p['sid'] for p in pcs}
    if sids != {s['sid'] for s in subj if s['facet'] == 'piece'}:
        errs.append('pieces/ and the piece rows of subjects/ differ')
    n = collections.Counter((r['piece_sid'], r['src']) for r in rec if r['piece_sid'])
    for p in pcs:
        if (p['hm_recordings'], p['otzer_recordings']) != (n[(p['sid'], 'hm')], n[(p['sid'], 'otzer')]):
            errs.append(f'pieces {p["sid"]}: counts differ from recordings')
        if not p['hm_recordings'] + p['otzer_recordings']:
            errs.append(f'pieces {p["sid"]}: no recording carries it')
    aliases = [a for p in pcs for a in p['alias_sids']]
    if len(aliases) != len(set(aliases)) or set(aliases) & sids:
        errs.append('pieces: an alias sid is listed twice or is a piece of its own')
    methods = {'dibur_year', 'dibur_only', 'none', 'hemshech', 'hm_label', 'hm_title', 'title', 'folder_ambiguous',
               # pipeline d1-7 (ext_sources.py)
               'chabadorg_title_year', 'chabadorg_toc_parsha', 'cl_opening_year', 'cl_heading', 'toc_number',
               'hb_opening', 'chabadorg_translit_year', 'hm_lehavin',
               'ls_sicha',                      # team 5 (sichos.py): a Likkutei Sichos sicha
               'split', 'override',             # 2026-12-22: overrides/pieces.json, overrides/recordings.json
               'transcript'}                    # 2026-12-24: overrides/pieces.json, a maamar the transcript reads
    for r in rec:
        if r['piece_method'] is not None and r['piece_method'] not in methods:
            errs.append(f'recordings {r["rid"]}: piece_method {r["piece_method"]}')
        if r['piece_sid'] and r['piece_sid'] not in sids:
            errs.append(f'recordings {r["rid"]}: piece_sid {r["piece_sid"]} not in pieces/')
        if bool(r['piece_sid']) != bool(r['piece_raw_sid']) or (r['piece_sid'] is None) != \
                (r['piece_method'] in (None, 'folder_ambiguous')):
            errs.append(f'recordings {r["rid"]}: piece_sid, piece_raw_sid and piece_method disagree')
    for r in src or []:
        bad = [s for s in r['sids'] if s.startswith('piece:') and s not in sids]
        if bad:
            errs.append(f'subject_sources {r["key"]}: piece sids not in pieces/ {bad[:2]}')
    return errs[:50]


def check_tolt_pieces():
    """2026-12-22 (../texts/docs/data-errors.md): a Torah Or / Likkutei Torah maamar is printed in one place, so its
    recordings name one parsha's section and one number (`(א)`, `הב'`, `השני`). Two mean that two maamarim with the same
    opening share a sid (split them in overrides/pieces.json) or that a recording is misfiled."""
    rec, subj = load('recordings'), load('subjects')
    if rec is None or subj is None:
        return None
    places = {s['sid'].split(':', 1)[1] for s in subj if s['facet'] == 'parsha'} | {'sukkos', 'shmini_atzeres'}
    secs, nums = collections.defaultdict(set), collections.defaultdict(set)
    which = {'א': 1, 'הא': 1, 'הראשון': 1, 'ב': 2, 'הב': 2, 'השני': 2, 'ג': 3, 'הג': 3, 'השלישי': 3}
    for r in rec:
        s = r['piece_sid'] or ''
        if s.split(':')[1:2] not in (['torah_or'], ['likkutei_torah']):
            continue
        secs[s] |= {x for x in r['section'] if x.split(':')[1] in ('torah_or', 'likkutei_torah') and x.split(':')[2] in places}
        m = re.search(r"\((%s)'?\)" % '|'.join(which), r['title'] or '')
        if m:
            nums[s].add(which[m.group(1)])
    return [f'{s}: recordings of {sorted(v)}' for s, v in sorted(secs.items()) if len(v) > 1] + \
           [f'{s}: recordings numbered {sorted(v)}' for s, v in sorted(nums.items()) if len(v) > 1]


def check_recording_ids():
    """recordings: source ids exist; speaker, series and cluster ids exist in their datasets."""
    rec = load('recordings')
    if rec is None:
        return None
    inp = _inp()
    media, items = inp.by_key('oz_media'), inp.by_key('hm_items')
    spk = {r['speaker_id'] for r in load('speakers') or []}
    ser = {r['ser_id'] for r in load('series') or []}
    cl = {r['cluster_id'] for r in load('clusters') or []}
    errs = []
    for r in rec:
        if r['src'] == 'otzer':
            ok = r['otzer_media_id'] in media and r['rid'] == r['otzer_media_id'] + 1_000_000
        else:
            ok = r['hm_item_id'] in items and r['rid'] == r['hm_item_id']
        if not ok:
            errs.append(f'recordings {r["rid"]}: bad source id')
        for col, have in (('speaker_id', spk), ('series_id', ser), ('cluster_id', cl)):
            if r[col] is not None and r[col] not in have:
                errs.append(f'recordings {r["rid"]}: {col} {r[col]} unknown')
    return errs[:50]


# SPEC section 4 expectations: (fact in summary.json, expected). A difference over 2% fails unless EXPLAINED
# names it (the explanation moves to docs/method.md with the docs).
EXPECTED = [
    ('speakers_merged_exact', 28), ('speakers_merged_strong', 14), ('speakers_otzer_only', 15),
    ('speakers_hm_only', 150),
    ('clusters_hm_shared_urls', 845), ('clusters_hm_same_md5_groups', 255), ('clusters_hm_same_md5_items', 535),
    ('clusters_otzer_same_md5_groups', 6), ('clusters_hm_near_pairs', 17), ('clusters_hm_near_weak_pairs', 68),
    ('clusters_otzer_near_pairs', 43), ('clusters_cross_site', 1930),
    ('matches_pre_A', 1939), ('matches_pre_B', 561), ('matches_pre_C', 1268), ('matches_pre_X', 849),
    ('matches_pre_no_candidate', 3213), ('matches_pre_unmapped', 1141), ('matches_pre_hm_credit_C', 288),
    ('class_matches_accepted', 377), ('class_matches_files', 1850),
    ('flags_hm_filename_names_other_speaker', 28), ('flags_otzer_filename_names_other_speaker', 4),
    ('flags_otzer_no_speaker', 15), ('flags_otzer_id3_artist_conflict', 7),
    ('flags_same_bytes_different_author', 10),
    ('recordings_otzer', 8971), ('piece_method_dibur_year', 721), ('piece_method_dibur_only', 392),
    ('piece_method_none', 302),
    ('subjects.otzer_terms', 509), ('subjects.otzer_terms_untyped', 0), ('subjects.otzer_groups_exact', 38),
    ('subjects.otzer_terms_hm_key', 429), ('subjects.hm_categories_unknown', 359),
    ('subjects.hm_category_labels_unknown', 250),
]
EXPLAINED = {
    'speakers_otzer_only': 'Piekarski (term 884) is a 16th unmerged otzer row, method ambiguous, tier B; '
                           'the 15 are the no-match terms',
    'clusters_cross_site': 'class alignment lifts about 200 more files to tier A than the pre-alignment '
                           'estimate, and each tier-A file joins one cross-site cluster; gap 10 (pairing.py) adds '
                           'the title_part and part_sum pairs (about 250 files, docs/pairing.md)',
    'clusters_hm_near_pairs': 'gap 10 (pairing.py): 11 near pairs that share a file name with a recording code are '
                              'hm_same_name (tier A) instead',
    'clusters_otzer_same_md5_groups': 'gap 10 (pairing.py): baruch-wilhelm 1013259/1013273 share bytes but name '
                                      'different maamarim, a wrong file at the source; left unmerged and flagged',
    'matches_pre_A': '30 of the 35 Piekarski files were analyst tier A and now have no candidates (Piekarski is not merged, '
                     'SPEC 4.1); J counts as strong only over >= 3 otzer content words, and chapter ranges must '
                     'match as sets (checker B4), unless the part is not contradicted and the maamar\'s opening words or the '
                     'section match: about 30 files move from A to B',
    'matches_pre_B': 'pre-alignment B before the credit rule',
    'matches_pre_C': 'SPEC window hm-otzer in [-1.5, 6.5] instead of the analyst [-2, 8]; ties broken toward '
                     'dd = -3 move about 54 analyst-D files into C',
    'matches_pre_X': 'the SPEC window [-1.5, 6.5] drops the candidates the analyst window [-2, 8] admitted '
                     'outside B range; those files become no_candidate',
    'matches_pre_no_candidate': 'the narrower SPEC window (see matches_pre_X), partly offset by the 218 '
                                'no-speaker files that now get author 0/211 candidates',
    'matches_pre_unmapped': 'the 218 no-speaker files now get author 0/211 candidates (SPEC 4.5 step 1); the '
                            '35 Piekarski files are unmapped',
    'matches_pre_hm_credit_C': 'more tier-C files under the SPEC window and tie-break (see matches_pre_C)',
    'class_matches_accepted': 'prototype figures; same-speaker category items, strict LCS, gate as SPEC',
    'class_matches_files': 'prototype figures (see class_matches_accepted)',
    'clusters_otzer_near_pairs': 'a near pair must also state the same numbers in its titles (dates, years, shiur and '
                                 'English part numbers) and the same chapter set (checker B9): the 20 dropped pairs '
                                 'were different shiurim of one length (Ha\'Chodesh Hazeh 2 vs 6, י"ד טבת vs כ"ה אדר)',
    'clusters_hm_near_weak_pairs': 'pairs, before C pairs touching an existing cluster are dropped; chapter ranges compare as sets and '
                                   'pairs filed under different works are not near (Tanya ch. 5 #1 vs Shaar Hayichud ch. 5 #1)',
    'flags_hm_filename_names_other_speaker': '34 slug conflicts minus 4 memorial (seudas shloshim) = 30; '
                                             'the analyst also set aside 2 more as memorial-like; since '
                                             '2026-12-18 the file-name name table (flags.filename_names) also '
                                             'knows short forms such as moshe_gourarie: +7 (Kaplan mr504, '
                                             'docs/speakers.md)',
    'flags_same_bytes_different_author': 'counts a group when author_id differs (9) or the author named in '
                                         'a file name differs (the 10 Zwiebel/Yoel Kahn groups incl. '
                                         '5252/48928); overlap 0',
    'piece_method_dibur_year': 'classes; a class takes the HM piece sid when exactly one HM piece shares its owner, year (0 for an '
                               'undated work\'s maamar) and opening words; when several do (e.g. חייב אינש (א)/(ב)) it is '
                               'dibur_only',
    'piece_method_dibur_only': 'the other side of piece_method_dibur_year: undated-work maamarim count as dibur_year, ambiguous '
                               'HM pieces as dibur_only',
    'piece_method_none': 'prefix matching (>= 2 skeleton words, either direction) places about 40 more classes than the '
                         'analyst three-word rule',
    'subjects.otzer_terms_hm_key': 'more otzer terms match an HM key than the analyst 429 (it moves as '
                                   'the Subjects vocabulary grows); the Subjects agent confirms the reason in '
                                   'docs/method.md',
    'subjects.hm_categories_unknown': 'SPEC 359 counts categories before the rule fixes; the build types all '
                                      'but 9, all internal (see the subjects log line)',
    'subjects.hm_category_labels_unknown': 'the same rule fixes (see subjects.hm_categories_unknown); 8 labels '
                                           'remain and are in the label queue',
}

# Counts of HM's own rows. The figures are of the catalog of 2026-12-09, and HM adds classes every week
# (chassidus/docs/resync.md), so a rise up to GROWTH is the catalog growing. A fall over 2% still fails.
GROWING = {'speakers_hm_only', 'clusters_hm_shared_urls', 'clusters_hm_same_md5_groups', 'clusters_hm_same_md5_items'}
GROWTH = 0.25


def check_counts():
    p = os.path.join(DATA, 'summary.json')
    if not os.path.exists(p):
        return None
    import json
    facts = json.load(open(p, encoding='utf-8'))['facts']
    errs = []
    for k, want in EXPECTED:
        if k not in facts:
            errs.append(f'{k}: not in summary.json')
            continue
        got = facts[k]
        off = (got - want) / want if want else float(got != want)
        line = f'{k}: {got} vs expected {want} ({off:+.1%})'
        if abs(off) > 0.02:
            if k in GROWING and 0 < off <= GROWTH:
                print(f'     grown {line}')
            elif k in EXPLAINED:
                print(f'     explained {line}: {EXPLAINED[k]}')
            else:
                errs.append(line)
    return errs


# ---- Subjects agent: subject invariants (SPEC 4.2 and 8)
def check_subjects():
    """All 38 otzer group terms reconcile exact; 0 of the 509 litwork+topic terms untyped; every subjects key is
    hash_key(sid) with no collision; every subject_sources key follows the id rule; every sid a source names is a
    subject."""
    import json
    import ids
    sub, src = load('subjects'), load('subject_sources')
    p = os.path.join(DATA, 'otzer_term_tree.json')
    if sub is None or src is None or not os.path.exists(p):
        return None
    errs = []
    groups = json.load(open(p, encoding='utf-8'))['groups']
    bad = {k: v for k, v in groups.items() if v[0] != 'exact'}
    if len(groups) != 38 or bad:
        errs.append(f'otzer term tree: {len(groups)} groups (expected 38), not exact: {bad}')
    oz = [r for r in src if r['src_kind'] == 'otzer_term']
    untyped = [r['src_id'] for r in oz if r['seg_type'] in (None, 'unknown')]
    if len(oz) != 509 or untyped:
        errs.append(f'otzer terms: {len(oz)} rows (expected 509), untyped {untyped[:10]}')
    sids = {}
    for r in sub:
        if r['key'] != ids.hash_key(r['sid']):
            errs.append(f'subjects: key {r["key"]} is not hash_key({r["sid"]!r})')
        if r['sid'] in sids:
            errs.append(f'subjects: sid {r["sid"]!r} twice')
        sids[r['sid']] = r['key']
    if len(set(sids.values())) != len(sids):
        errs.append('subjects: key collision')
    rule = {'otzer_term': ids.src_key_otzer_term, 'otzer_subject': ids.src_key_otzer_term,
            'hm_category': ids.src_key_hm_category, 'hm_topic': ids.src_key_hm_topic}
    for r in src:
        if r['key'] != rule[r['src_kind']](r['src_id']):
            errs.append(f'subject_sources: key {r["key"]} breaks the id rule for {r["src_kind"]} {r["src_id"]}')
        miss = [s for s in r['sids'] + r['path_sids'] if s not in sids]
        if miss:
            errs.append(f'subject_sources {r["key"]}: sids not in subjects {miss[:3]}')
    return errs[:50]


def check_adar_i():
    """subjects.adar_i_refine and adar_i_from_topics (test_adar_i.py): no recording carries an Adar I day
    (`cal:13-DD`) beside the Adar month tag (`cal:06`) without `cal:13`."""
    import test_adar_i
    errs = []
    try:
        test_adar_i._test()
    except AssertionError as e:
        errs.append(f'adar_i_refine self-tests: {e!r}')
    rec = load('recordings')
    if rec is None:
        return None
    bad = [r['rid'] for r in rec if 'cal:06' in (r['cal'] or []) and 'cal:13' not in r['cal']
           and any(c.startswith('cal:13-') for c in r['cal'])]
    daily = [r['rid'] for r in rec if 'work:tanya/daily' in (r['work'] or []) and
             any(c.startswith('cal:13-') for c in r['cal'] or []) and 'cal:06' in r['cal']]
    if bad:
        errs.append(f'{len(bad)} rows have an Adar I day under cal:06 without cal:13: {bad[:10]}')
    if daily:
        errs.append(f'daily-Tanya rows with an Adar I day still tagged cal:06: {daily[:10]}')
    return errs


def check_tanya_portion():
    """recordings tanya_portion (d1-10, tanya_yomi.py): set with its method on every daily-Tanya row with a
    cycle and on no other row; its tyid is a tanya_yomi/ row that lists the rid and has the same chapters; every
    chapter sid is a subject; the schedule's self-tests pass."""
    import tanya_yomi as TY
    rec, ty, subj = load('recordings'), load('tanya_yomi'), load('subjects')
    if rec is None or ty is None or subj is None:
        return None
    errs = []
    try:
        TY._test()
    except AssertionError as e:
        errs.append(f'tanya_yomi self-tests: {e!r}')
    T = {t['tyid']: t for t in ty}
    sids = {s['sid'] for s in subj}
    listed = {rid for t in ty for rid in t['rids']}
    for t in ty:
        for c in t['chapters']:
            if c['sid'] is not None and c['sid'] not in sids:
                errs.append(f'tanya_yomi {t["tyid"]}: {c["sid"]} is not a subject')
            if c['part'] not in ('whole', 'start', 'middle', 'end'):
                errs.append(f'tanya_yomi {t["tyid"]}: part {c["part"]!r}')
    for r in rec:
        tp = r['tanya_portion']
        daily = 'work:tanya/daily' in (r['work'] or []) and r['tanya_cycle'] is not None
        if (tp is None) != (r['tanya_portion_method'] is None) or (tp is not None and not daily):
            errs.append(f'recording {r["rid"]}: tanya_portion on a row that is not daily Tanya, or no method')
            continue
        if tp is None:
            if r['rid'] in listed:
                errs.append(f'recording {r["rid"]}: listed in tanya_yomi but has no tanya_portion')
            continue
        t = T.get(tp['tyid'])
        if t is None or r['rid'] not in t['rids'] or t['chapters'] != tp['chapters'] or \
                t['cycle'] != r['tanya_cycle']['cycle']:
            errs.append(f'recording {r["rid"]}: tanya_portion {tp["tyid"]} disagrees with tanya_yomi')
    return errs


CHECKS = [
    ('subjects: 38 groups exact, 509 terms typed, keys', check_subjects),
    ('shards.py verify on every dataset', check_shards),
    ('small JSON files at most 40 KB', check_small_files),
    ('no committed file over 256 KB', check_file_sizes),
    ('inputs match raw/SHA256SUMS', check_inputs),
    ('override files are well formed', check_overrides),
    ('speakers: one speaker per term/author, merge methods, id rule', check_speakers),
    ('source ids resolve', check_source_ids),
    ('matches: one row per otzer file, tiers, clusters', check_matches),
    ('anchors (SPEC 8)', check_anchors),
    ('recordings: row counts', check_recordings),
    ('recordings: source, speaker, series and cluster ids resolve', check_recording_ids),
    ('series_links: share rule, YK anchor 717/690/664/651 tier A; series name rule; span and rank columns', check_series),
    ('subjects label_year: a bool on every piece with a year', check_label_year),
    ('review: every open row names its override file and key', check_review),
    ('transcript_priority: ranks, scores, YK 6718-6756 series_unplaced', check_transcripts),
    ('recordings: dibur_year pieces are HM pieces', check_pieces),
    ('pieces: one per carried piece, counts, aliases, methods', check_piece_layer),
    ('Torah Or / Likkutei Torah maamarim: one parsha section, one number each', check_tolt_pieces),
    ('clusters: disjoint, id = smallest member', check_clusters),
    ('recordings tanya_portion: daily-Tanya rows only, agrees with tanya_yomi/', check_tanya_portion),
    ('cal: an Adar I day under a plain Adar month is Adar I (adar_i_refine)', check_adar_i),
    ('counts within 2% of SPEC 4, or explained', check_counts),
]


def tree_hash():
    h = {}
    for p in sorted(glob.glob(os.path.join(DATA, '**', '*'), recursive=True)):
        rel = os.path.relpath(p, DATA)
        if os.path.isfile(p) and rel.split(os.sep)[0] not in build.PROTECTED:    # hand-edited: not build output
            h[rel] = hashlib.sha256(open(p, 'rb').read()).hexdigest()
    return h


def check_twice():
    cmd = [sys.executable, '-I', os.path.join(HERE, 'build.py')]
    hashes = []
    for _ in range(2):
        r = subprocess.run(cmd, capture_output=True, text=True)
        if r.returncode:
            return [f'build failed: {r.stderr.strip()[-500:]}']
        hashes.append(tree_hash())
    a, b = hashes
    return [f'{p}: differs between two builds' for p in sorted(set(a) | set(b)) if a.get(p) != b.get(p)]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--twice', action='store_true', help='build twice and compare bytes under data/')
    a = ap.parse_args(argv)
    checks = list(CHECKS) + ([('two builds give identical bytes', check_twice)] if a.twice else [])
    bad = 0
    for name, fn in checks:
        errs = fn()
        if errs is None:
            print(f'SKIP {name} (not built yet)')
        elif errs:
            bad += 1
            print(f'FAIL {name}')
            for e in errs[:50]:
                print('  ' + e)
            if len(errs) > 50:
                print(f'  ... {len(errs) - 50} more')
        else:
            print(f'OK   {name}')
    print(f'{bad} check(s) failed' if bad else 'all checks passed')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
