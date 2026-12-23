"""Stage `transcripts`: which recordings a transcript would settle the most taxonomy questions for (SPEC 7).

Each open question is put on ONE representative recording (an otzer class's first part, a pair's first rid, a
series' first file); the recordings it settles go in `refs` and are counted in that reason's leverage.

Reasons (weight, need):
  dup_ambiguous        5 both  a tier-B cross-site question: per otzer class with tier-B files (leverage = the
                               class's tier-B files), or per class-less tier-B file
  hm_credit_no_match   4 2min  per otzer class with credited files (courtesy/ID3 names HM) and no A/B match
  speaker_conflict     5 2min  attribution flags (file name, ID3, same bytes); otzer ones per class
  speaker_unknown      2 2min  otzer classes with no presenter (per class); HM author-0 items that are not a
                               niggun (lang_apply.is_niggun: a song has no speaker a transcript could name)
  speaker_identity     4 both  one person or two: HM authors with the same name (14/70 Piekarski) and the
                               ambiguous otzer term's candidates; on the first item of the lowest author
  piece_dibur_only     3 2min  otzer class whose maamar matched by opening words but not year
  piece_unmatched      3 2min  otzer class whose maamar title matched no piece
  no_work / no_section 2/1 2min  otzer class heads and HM items with no work (no section) and no genre among
                               farbrengen, niggun, story, rebbe_voice, yechidus
  lang_suspect         3 2min  lang_conflict flags; language_series review rows (leverage = series files)
  series_unplaced      4 2min  otzer series (speaker, work, lang) of >= 3 classes with no tier-A file and no
                               tier-A series link, whose speaker has >= 3 HM recordings on that work (so there
                               is an HM series it might belong to): YK's 6718-6756 Tanya set is one
  near_dup_within      2 both  within-site near pairs (not possible_mislabel)
  possible_mislabel    3 full  near pairs filed in two places

Per reason r: W_r (the weight above), T_r (TRUST: how far a transcript settles it; 0.25 lang_suspect, 0.5
speaker_* and series_unplaced, 0.8 near_dup_within and hm_credit_no_match, 0.3 piece_* when the title has a
ד"ה, else 1) and lev_r (the recordings that reason settles). score = sum_r W_r * T_r * (1 + log2 lev_r), so a
big reason no longer multiplies the small ones. gain = sum_r W_r * T_r; leverage = max lev_r;
reason_leverage = {r: lev_r}. Dropped before scoring: series_unplaced when the representative file already
has a work and a section or piece (its title places it); no_section when the file has a piece or a ד"ה.
need = the strongest need (full > first_2min_both > first_2min); rank by score desc, then rid.
Emits: transcript_priority (key rid).
"""
import collections
import math
import re

import os
import sys

import ids
import norm

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
                                'transcripts', 'scripts'))
from lang_apply import is_niggun  # noqa: E402  (one rule for what a niggun is)

OVERRIDES = ()

WEIGHTS = {'dup_ambiguous': 5, 'hm_credit_no_match': 4, 'speaker_conflict': 5, 'speaker_unknown': 2,
           'speaker_identity': 4, 'piece_dibur_only': 3, 'piece_unmatched': 3, 'no_work': 2, 'no_section': 1,
           'lang_suspect': 3, 'series_unplaced': 4, 'near_dup_within': 2, 'possible_mislabel': 3}
NEED = {'dup_ambiguous': 'first_2min_both', 'speaker_identity': 'first_2min_both',
        'near_dup_within': 'first_2min_both', 'possible_mislabel': 'full'}
NEED_RANK = {'first_2min': 0, 'first_2min_both': 1, 'full': 2}
NO_SUBJECT_GENRES = {'genre:farbrengen', 'genre:chazara', 'genre:niggun', 'genre:story', 'genre:rebbe_voice', 'genre:yechidus'}
SERIES_MIN = 3
# how far a transcript's first minutes are trusted to settle each reason (the checker's proposal)
TRUST = {'lang_suspect': 0.25, 'speaker_conflict': 0.5, 'speaker_unknown': 0.5, 'speaker_identity': 0.5,
         'series_unplaced': 0.5, 'near_dup_within': 0.8, 'hm_credit_no_match': 0.8}
TRUST_PIECE_WITH_DH = 0.3      # piece_* when the title already names the maamar by its ד"ה
DH_RE = re.compile(r'ד"ה|\bד ה\b')


def trust(reason, dh):
    if reason in ('piece_dibur_only', 'piece_unmatched') and dh:
        return TRUST_PIECE_WITH_DH
    return TRUST.get(reason, 1.0)


def run(ctx):
    recs = ctx.index('recordings')
    reasons = collections.defaultdict(dict)       # rid -> {reason: (leverage, refs)}

    def put(reason, rid, settles):
        settles = sorted(set(settles) | {rid})
        prev = reasons[rid].get(reason)
        if prev is None or len(settles) > prev[0]:
            reasons[rid][reason] = (len(settles), [x for x in settles if x != rid])

    # classes: shiur -> rids by part
    parts = collections.defaultdict(list)
    for r in recs.values():
        if r['src'] == 'otzer' and r['otzer_shiur_id'] is not None:
            parts[r['otzer_shiur_id']].append(r)
    for v in parts.values():
        v.sort(key=lambda r: (r['part_no'] or 0, r['rid']))
    head = {sh: v[0]['rid'] for sh, v in parts.items()}
    class_rids = {sh: [r['rid'] for r in v] for sh, v in parts.items()}
    of_rid = ctx.state['clusters.of_rid']
    members = collections.defaultdict(list)
    for x, c in of_rid.items():
        members[c].append(x)

    def hm_settles(rid):
        return members.get(of_rid.get(rid), [rid])

    # matches
    ms = ctx.rows('matches')
    byc = collections.defaultdict(list)
    credited = collections.defaultdict(list)
    for m in ms:
        if m['tier'] == 'B':
            if m['otzer_shiur_id'] is None:
                put('dup_ambiguous', m['rid'], [m['rid'], m['hm_item_id']])
            else:
                byc[m['otzer_shiur_id']].append(m['rid'])
        elif m['hm_credit'] and m['tier'] not in ('A', 'B'):
            credited[m['otzer_shiur_id']].append(m['rid'])
    for sh, rr in byc.items():
        put('dup_ambiguous', min(rr, key=lambda x: (recs[x]['part_no'] or 0, x)), rr)
    for sh, rr in credited.items():
        if sh is None:
            for x in rr:
                put('hm_credit_no_match', x, [x])
        else:
            put('hm_credit_no_match', min(rr, key=lambda x: (recs[x]['part_no'] or 0, x)), rr)

    # flags
    frefs = ctx.state['flags.refs']
    mislabel = set()
    for f in ctx.rows('flags'):
        c, rid = f['code'], f['rid']
        if c in ('hm_filename_names_other_speaker', 'same_bytes_different_author'):
            put('speaker_conflict', rid, frefs[f['key']] + hm_settles(rid))
        elif c in ('otzer_filename_names_other_speaker', 'otzer_id3_artist_conflict'):
            sh = recs[rid]['otzer_shiur_id']
            put('speaker_conflict', head.get(sh, rid), class_rids.get(sh, [rid]))
        elif c == 'lang_conflict':
            sh = recs[rid]['otzer_shiur_id']
            put('lang_suspect', rid, class_rids.get(sh, [rid]))
        elif c == 'possible_mislabel':
            a, b = sorted(frefs[f['key']])
            mislabel.add((a, b))
            put('possible_mislabel', a, [a, b])
    for kind, a, b in ctx.state['clusters.edges']:
        if kind in ('hm_near', 'hm_near_weak', 'otzer_near') and (a, b) not in mislabel:
            put('near_dup_within', a, [a, b])

    # speakers
    for sh, (spk, _m) in ctx.state['speakers.of_class'].items():
        if spk is None and sh in head:
            put('speaker_unknown', head[sh], class_rids[sh])
    for i, (spk, _m) in ctx.state['speakers.of_item'].items():
        # a niggun (genre:niggun, no genre of speech; lang_apply.is_niggun) has no speaker to hear: no transcript
        # names the singers (owner 2026-12-22: a niggun has no spoken language)
        if spk is None and i in recs and not is_niggun(recs[i]['genre']):
            put('speaker_unknown', i, hm_settles(i))
    hm_items = ctx.inputs.by_key('hm_items')
    by_author = collections.defaultdict(list)
    for r in recs.values():
        if r['src'] == 'hm':
            by_author[hm_items[r['rid']]['author_id']].append(r['rid'])
    of_term = ctx.state['speakers.of_term']
    groups = []                                   # (HM author ids, otzer speaker ids)
    for rv in ctx.rows('review'):
        if rv['kind'] == 'speaker_hm_duplicate':
            groups.append(([int(x.split(':')[1]) for x in rv['refs']], set()))
        elif rv['kind'] == 'speaker_ambiguous':
            t = int(rv['refs'][0].split(':')[1])
            groups.append(([a for (tid, a, cls, _w) in ctx.state['speakers.pairs'] if tid == t
                            and cls in ('exact', 'strong')], {of_term[t]}))
    for aids, spks in groups:
        aids = sorted(a for a in set(aids) if by_author[a])
        if len(aids) < 2:
            continue
        settles = [x for a in aids for x in by_author[a]]
        settles += [x for sh, (spk, _m) in ctx.state['speakers.of_class'].items() if spk in spks
                    for x in class_rids.get(sh, [])]
        put('speaker_identity', min(by_author[aids[0]]), settles)

    # pieces, work, section (otzer per class head; HM per item)
    for sh, v in parts.items():
        h = v[0]
        pm = h['piece_method']
        if pm == 'dibur_only':
            put('piece_dibur_only', h['rid'], class_rids[sh])
        elif pm == 'none':
            put('piece_unmatched', h['rid'], class_rids[sh])
    for r in recs.values():
        if r['src'] == 'otzer' and head.get(r['otzer_shiur_id']) != r['rid']:
            continue
        if set(r['genre'] or []) & NO_SUBJECT_GENRES:
            continue
        settles = class_rids[r['otzer_shiur_id']] if r['src'] == 'otzer' else hm_settles(r['rid'])
        if not r['work']:
            put('no_work', r['rid'], settles)
        elif not r['section']:
            put('no_section', r['rid'], settles)

    # language series, unplaced series
    ser = ctx.index('series')
    first_rec_of_ser = {}
    ser_rids = collections.defaultdict(list)
    for r in recs.values():
        if r['src'] == 'otzer' and r['series_id'] is not None:
            ser_rids[r['series_id']].append(r['rid'])
    for sid, rr in ser_rids.items():
        rr.sort(key=lambda x: (recs[x]['otzer_shiur_id'], recs[x]['part_no'] or 0, x))
        first_rec_of_ser[sid] = rr[0]
    for rv in ctx.rows('review'):
        if rv['kind'] == 'language_series':
            sid = int(rv['refs'][0])
            if sid in ser_rids:
                put('lang_suspect', first_rec_of_ser[sid], ser_rids[sid])
    linked_A = {l['otzer_ser_id'] for l in ctx.rows('series_links') if l['tier'] == 'A'}
    has_hm = set(ctx.state['speakers.hm_authors'])
    tierA = {m['rid'] for m in ms if m['tier'] == 'A'}
    hm_work = collections.Counter((r['speaker_id'], w) for r in recs.values() if r['src'] == 'hm'
                                  for w in (r['work'] or []))
    unplaced = []
    for sid, s in ser.items():
        if s['src'] != 'otzer' or s['units'] < SERIES_MIN or sid in linked_A or sid not in ser_rids:
            continue
        if s['speaker_id'] is None or s['speaker_id'] >= 1000 or s['speaker_id'] not in has_hm:
            continue
        if any(x in tierA for x in ser_rids[sid]):
            continue
        if hm_work[(s['speaker_id'], s['work'])] < SERIES_MIN:
            continue                              # HM has nothing of this speaker on this work to place it in
        unplaced.append(sid)
        put('series_unplaced', first_rec_of_ser[sid], ser_rids[sid])
    ctx.state['transcripts.series_unplaced'] = unplaced

    rows = []
    for rid, rs in reasons.items():
        r0 = recs[rid]
        dh = bool(DH_RE.search(norm.unify_quotes(r0['title'] or '')))
        rs = dict(rs)
        if 'series_unplaced' in rs and r0['work'] and (r0['section'] or r0['piece_sid']):
            del rs['series_unplaced']             # the title already places the file
        if 'no_section' in rs and (r0['piece_sid'] or dh):
            del rs['no_section']                  # a maamar named by its ד"ה needs no section
        if not rs:
            continue
        terms = {k: WEIGHTS[k] * trust(k, dh) for k in rs}
        score = sum(t * (1 + math.log2(rs[k][0])) for k, t in terms.items())
        need = max((NEED.get(k, 'first_2min') for k in rs), key=NEED_RANK.get)
        refs = sorted({x for v in rs.values() for x in v[1]})
        rows.append({'rid': rid, 'rank': 0, 'score': round(score, 3), 'reasons': sorted(rs), 'need': need,
                     'leverage': max(v[0] for v in rs.values()), 'gain': round(sum(terms.values()), 3),
                     'reason_leverage': {k: rs[k][0] for k in sorted(rs)},
                     'refs': refs[:150], 'refs_total': len(refs)})
    rows.sort(key=lambda r: (-r['score'], r['rid']))
    for i, r in enumerate(rows, 1):
        r['rank'] = i
    ctx.state['transcripts.top'] = rows[:100]
    rows.sort(key=lambda r: r['rid'])
    ctx.emit('transcript_priority', rows, 'rid')

    cnt = collections.Counter(k for r in rows for k in r['reasons'])
    hours = collections.Counter()
    for r in rows:
        for k in r['reasons']:
            hours[k] += (recs[r['rid']]['duration_s'] or 0) / 3600
    ctx.state['transcripts.hours'] = {k: round(v, 1) for k, v in hours.items()}
    for k in WEIGHTS:
        ctx.fact(f'transcripts_{k}', cnt.get(k, 0))
    ctx.fact('transcripts_rows', len(rows))
    ctx.fact('transcripts_series_unplaced_series', len(unplaced))
    ctx.log(f'{len(rows)} rows; reasons {dict(sorted(cnt.items()))}; series_unplaced {len(unplaced)} series')
