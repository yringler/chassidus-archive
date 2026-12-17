"""How much of video.chasidut.net the archive may already have. Committed data only, no network.

    python3 -I chasidut/scripts/overlap.py      (after build.py)

Reads chasidut/data/items and unified/data/recordings + speakers; writes chasidut/data/overlap.json.

1. Per speaker: items and hours here (items.unified_speaker_id, hours) against recordings and hours in the
   archive (unified recordings.speaker_id, duration_s). `new_hours_floor` = max(0, here - archive): even if
   every archive recording of the speaker were also here, at least this many hours here are not in the archive.
2. Duration test: for each item with a speaker and a duration >= MIN_DUR s, is there an archive recording of
   the same speaker within TOL s? Run again with every item duration shifted by each CONTROL_SHIFTS s. When the
   real count is no higher than the shifted ones, durations show no shared files (chance alone explains the hits);
   The 2026-12-17 build found exactly that for single durations: no excess over chance.
3. Duration runs, HM only (RUN_SRC): HM's copy of a site recording is the site audio with HM's ~3.8 s spoken intro
   in front (audio check, scripts/audio_check.py: head 3.5-4.2 s, tail and middle unchanged), so its duration is the
   listing duration + 3 or 4 s. An item is a run match when it and an item at most RUN_GAP positions later (same
   speaker, id order) both have an HM recording of that speaker whose duration exceeds theirs by RUN_LO..RUN_HI s,
   and the two recordings' rids are 1-2 apart (consecutive parts). Until 2026-12-17 the rule took otzer and HM
   recordings at +1..+4 s; the audio check found 1 of 25 sampled otzer-only run matches and 17 of 25 HM ones real,
   so otzer runs (chance; otzer's copies of site files are caught by the size test) were dropped. The same count with durations shifted gives the chance
   level; real minus the mean control is the estimate of items the archive already has. Run matches are written
   to data/overlap_items/ (method duration_run) as candidates, not as confirmed duplicates.
4. File size (the main test): otzer re-tags the site's MP3s (ID3 encoded_by "video chasidut.net") and serves
   them with the audio frames unchanged, so its file is the site's mp3 plus a new tag: otzer filesize minus the
   site's mp3 Content-Length falls in SIZE_LO..SIZE_HI bytes (peak at 4,304). A match also needs the otzer
   length_s - listing duration in DUR_LO..DUR_HI s and either the same unified speaker or the otzer file's
   encoded_by naming chasidut. Tier A: difference in SIZE_A_LO..SIZE_A_HI. Control: the same test in bands of the
   same width elsewhere (CONTROL_BANDS) gives the chance count. An HM recording in the same unified cluster as a
   matched otzer recording is the same recording too (`hm_rids`).
5. HM audio pass (data/hm_pass/, built by audio_check.py --hm-pass; skipped when absent): an item with no size match
   whose pass verdict is same is in_archive, method audio_hm; unclear is probably, method audio_hm_unclear; a duration
   run whose every run recording the pass compared and found different is dropped (refuted).
6. Per item (data/overlap_items/) and per teacher / speaker / category (overlap.json `by_*`): in_archive =
   size match or audio_hm; probably = duration run (not refuted) or audio_hm_unclear; new = none of these.
"""
import bisect, json, os, sys
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
ROOT = os.path.dirname(PROJ)
sys.path.insert(0, os.path.join(ROOT, 'otzer', 'scripts'))
import shards  # noqa: E402

MIN_DUR = 120
TOLS = (0, 1, 2)
CONTROL_SHIFTS = (97, -211, 500, 1000)
RUN_LO, RUN_HI, RUN_GAP, RID_GAP = 3, 4, 2, 2
RUN_SRC = ('hm',)
SIZE_LO, SIZE_HI, SIZE_A_LO, SIZE_A_HI = 4100, 4400, 4250, 4360
DUR_LO, DUR_HI = -1, 8
CONTROL_BANDS = ((1000, 1300), (7000, 7300), (11000, 11300), (15000, 15300))


def run():
    items = shards.read_shards(os.path.join(PROJ, 'data', 'items'))
    recs = shards.read_shards(os.path.join(ROOT, 'unified', 'data', 'recordings'))
    names = {r['speaker_id']: (r['name_he'], r['name_en']) for r in shards.read_shards(os.path.join(ROOT, 'unified', 'data', 'speakers'))}

    a_n, a_h, a_src = Counter(), defaultdict(float), defaultdict(Counter)
    durs = defaultdict(list)
    for r in recs:
        s = r['speaker_id']
        a_n[s] += 1
        a_h[s] += (r['duration_s'] or 0) / 3600
        a_src[s][r['src']] += 1
        if r['duration_s']:
            durs[s].append(round(r['duration_s']))
    for v in durs.values():
        v.sort()

    c_n, c_h, c_meth = Counter(), defaultdict(float), defaultdict(Counter)
    for it in items:
        s = it['unified_speaker_id']
        c_n[s] += 1
        c_h[s] += it['hours'] or 0
        c_meth[s][it['speaker_method'] or 'none'] += 1

    speakers = []
    for s in sorted(c_n, key=lambda s: -c_h[s]):
        if s is None:
            continue
        speakers.append({'unified_speaker_id': s, 'name_he': names[s][0], 'name_en': names[s][1],
                         'items': c_n[s], 'hours': round(c_h[s], 1), 'speaker_methods': dict(sorted(c_meth[s].items())),
                         'archive_recordings': a_n[s], 'archive_hours': round(a_h[s], 1),
                         'archive_by_source': dict(sorted(a_src[s].items())),
                         'new_hours_floor': round(max(0.0, c_h[s] - a_h[s]), 1)})
    no_spk = {'items': c_n[None], 'hours': round(c_h[None], 1), 'speaker_methods': dict(sorted(c_meth[None].items()))}

    cand = [it for it in items if it['unified_speaker_id'] is not None and (it['duration_s'] or 0) >= MIN_DUR]

    def count(tol, shift):
        n = 0
        for it in cand:
            L = durs.get(it['unified_speaker_id'], [])
            d = it['duration_s'] + shift
            n += bisect.bisect_right(L, d + tol) > bisect.bisect_left(L, d - tol)
        return n
    test = {'items_tested': len(cand),
            'by_tolerance_s': {str(t): {'real': count(t, 0), **{f'shift_{s}': count(t, s) for s in CONTROL_SHIFTS}} for t in TOLS}}

    # 3. duration runs
    by = defaultdict(list)
    src_of = {}
    for r in recs:
        if r['duration_s'] and r['src'] in RUN_SRC:
            by[r['speaker_id']].append((round(r['duration_s']), r['rid']))
            src_of[r['rid']] = r['src']
    for v in by.values():
        v.sort()
    seq = sorted(cand, key=lambda it: (it['unified_speaker_id'], it['id']))

    def run_matches(shift):
        C = []
        for it in seq:
            L = by.get(it['unified_speaker_id'], [])
            d = it['duration_s'] + shift
            a, b = bisect.bisect_left(L, (d + RUN_LO, -1)), bisect.bisect_right(L, (d + RUN_HI, 1 << 60))
            C.append({rid for _, rid in L[a:b]})
        hit = defaultdict(set)
        for i in range(len(seq)):
            for k in range(1, RUN_GAP + 1):
                j = i + k
                if j >= len(seq) or seq[j]['unified_speaker_id'] != seq[i]['unified_speaker_id']:
                    break
                for x in C[i]:
                    for y in C[j]:
                        if 0 < abs(x - y) <= RID_GAP:
                            hit[i].add(x)
                            hit[j].add(y)
        return hit
    real = run_matches(0)
    ctrl = {s_: len(run_matches(s_)) for s_ in CONTROL_SHIFTS}
    mean_ctrl = sum(ctrl.values()) / len(ctrl)
    run_rows = []
    for i, rids in sorted(real.items(), key=lambda kv: seq[kv[0]]['key']):
        it = seq[i]
        run_rows.append({'key': it['key'], 'kind': it['kind'], 'id': it['id'], 'unified_speaker_id': it['unified_speaker_id'],
                         'duration_s': it['duration_s'], 'rids': sorted(rids)[:6], 'srcs': sorted({src_of[x] for x in rids}),
                         'method': 'duration_run'})
    runs = {'rule': f'{"/".join(RUN_SRC)} duration - item duration in [{RUN_LO},{RUN_HI}] s for two items <= {RUN_GAP} apart whose recordings are <= {RID_GAP} rids apart',
            'real': len(real), 'control': {str(k): v for k, v in ctrl.items()}, 'control_mean': round(mean_ctrl, 1),
            'estimated_true_matches': round(len(real) - mean_ctrl),
            'real_hours': round(sum(seq[i]['duration_s'] for i in real) / 3600, 1),
            'real_by_src': dict(Counter('+'.join(r['srcs']) for r in run_rows)),
            'real_by_speaker': dict(Counter(str(r['unified_speaker_id']) for r in run_rows).most_common())}

    by_key_h = {it['key']: it['hours'] or 0 for it in items}

    # 4. file size against otzer media
    size_res, size_ctrl = size_match(items, recs)
    size_test = {'rule': f'otzer filesize - site mp3 bytes in [{SIZE_LO},{SIZE_HI}] (tier A [{SIZE_A_LO},{SIZE_A_HI}]); '
                         f'otzer length_s - duration_s in [{DUR_LO},{DUR_HI}]; same unified speaker or encoded_by chasidut',
                 'items_matched': len(size_res), 'tier_A': sum(1 for v in size_res.values() if v['tier'] == 'A'),
                 'control_per_band': size_ctrl, 'control_mean': round(sum(size_ctrl.values()) / len(size_ctrl), 1),
                 'estimated_true_matches': round(len(size_res) - sum(size_ctrl.values()) / len(size_ctrl)),
                 'hours': round(sum((it['hours'] or 0) for it in items if it['key'] in size_res), 1),
                 'with_hm_copy': sum(1 for v in size_res.values() if v['hm_rids'])}

    # 5. per item, with the HM audio pass (data/hm_pass/, audio_check.py --hm-pass) where it has been built
    run_by_key = {r['key']: r for r in run_rows}
    hmp = hm_pass()
    rows, refuted = [], 0
    for it in items:
        sm, rr, hp = size_res.get(it['key']), run_by_key.get(it['key']), hmp.get(it['key'])
        if hp and not sm and hp['verdict'] == 'same':
            rows.append({'key': it['key'], 'kind': it['kind'], 'id': it['id'], 'unified_speaker_id': it['unified_speaker_id'],
                         'status': 'in_archive', 'method': 'audio_hm', 'otzer_media_id': None, 'rids': hp['rids'][:6],
                         'hm_rids': hp['rids'][:6], 'size_diff': None, 'dur_diff': hp['dur_diff'], 'audio_score': hp['score']})
            continue
        if hp and not sm and hp['verdict'] == 'unclear':
            rows.append({'key': it['key'], 'kind': it['kind'], 'id': it['id'], 'unified_speaker_id': it['unified_speaker_id'],
                         'status': 'probably', 'method': 'audio_hm_unclear', 'otzer_media_id': None, 'rids': hp['rids'][:6],
                         'hm_rids': hp['rids'][:6], 'size_diff': None, 'dur_diff': hp['dur_diff'], 'audio_score': hp['score']})
            continue
        if rr and not sm and hp and hp['verdict'] == 'different' and set(rr['rids']) <= hp['compared']:
            refuted += 1          # every run recording was compared by audio and none is the same
            continue
        if not sm and not rr:
            continue
        rows.append({'key': it['key'], 'kind': it['kind'], 'id': it['id'], 'unified_speaker_id': it['unified_speaker_id'],
                     'status': 'in_archive' if sm else 'probably',
                     'method': ('size_otzer_' + sm['tier']) if sm else 'duration_run',
                     'otzer_media_id': sm['otzer_media_id'] if sm else None,
                     'rids': (sm['rids'] if sm else rr['rids'])[:6],
                     'hm_rids': sm['hm_rids'][:6] if sm else [],
                     'size_diff': sm['size_diff'] if sm else None, 'dur_diff': sm['dur_diff'] if sm else None,
                     'audio_score': None})
    runs['refuted_by_hm_pass'] = refuted
    hm_test = {'rule': 'audio_check.py --hm-pass: items with no size match (not R\' Deitsch) against their speaker\'s HM '
                       'recordings by loudness envelope; audio_hm = a pair scored same (r >= 0.7 over two of three windows)',
               'items_compared': len(hmp),
               'audio_hm': sum(1 for r in rows if r['method'] == 'audio_hm'),
               'audio_hm_hours': round(sum(by_key_h.get(r['key'], 0) for r in rows if r['method'] == 'audio_hm'), 1),
               'audio_hm_unclear': sum(1 for r in rows if r['method'] == 'audio_hm_unclear'),
               'duration_runs_refuted': refuted} if hmp else None
    shards.write_shards(os.path.join(PROJ, 'data', 'overlap_items'), rows, 'key', shard_rows=1000,
                        built_by='chasidut/scripts/overlap.py')
    status = {r['key']: r['status'] for r in rows}

    def table(keyf):
        t = defaultdict(lambda: {'items': 0, 'hours': 0.0, 'in_archive_items': 0, 'in_archive_hours': 0.0,
                                 'probably_items': 0, 'probably_hours': 0.0, 'new_items': 0, 'new_hours': 0.0})
        for it in items:
            for k in keyf(it):
                e, h = t[k], it['hours'] or 0
                st = status.get(it['key'], 'new')
                e['items'] += 1; e['hours'] += h
                e[st + '_items'] += 1; e[st + '_hours'] += h
        return [{'group': k, **{x: (round(y, 1) if isinstance(y, float) else y) for x, y in v.items()}}
                for k, v in sorted(t.items(), key=lambda kv: -kv[1]['hours'])]
    by_teacher = table(lambda it: it['teacher_lists'] or ['(no list: ' + (it['member'] or '?') + ')'])
    by_speaker = table(lambda it: [names[it['unified_speaker_id']][1] if it['unified_speaker_id'] is not None
                                   else (it['speaker_he'] or '(unknown)')])
    by_category = table(lambda it: it['categories'] or ['(none)'])
    total = table(lambda it: ['all'])[0]

    estimate = held_estimate(items, rows) if hmp else None

    out = {'built_by': 'chasidut/scripts/overlap.py',
           'note': 'new_hours_floor is a lower bound per speaker; duration_test real vs shifted counts show whether durations reveal shared files',
           'totals': {'hours_here': round(sum(c_h.values()), 1),
                      'hours_here_with_speaker': round(sum(v for k, v in c_h.items() if k is not None), 1),
                      'new_hours_floor_sum': round(sum(x['new_hours_floor'] for x in speakers), 1),
                      'hours_here_no_speaker': no_spk['hours'],
                      'speakers_here': len(speakers),
                      'speakers_not_in_archive_recordings': sum(1 for x in speakers if x['archive_recordings'] == 0)},
           'no_speaker': no_spk,
           'duration_test': test,
           'duration_runs': runs,
           'size_test': size_test,
           'hm_audio_pass': hm_test,
           'estimate': estimate,
           'total': total,
           'by_teacher_list': by_teacher,
           'by_category': by_category,

           'speakers': 'see overlap_speakers.json'}
    shards.write_small_json(os.path.join(PROJ, 'data', 'overlap_speakers.json'),
                            {'by_speaker': by_speaker, 'floor_by_unified_speaker': speakers})
    shards.write_small_json(os.path.join(PROJ, 'data', 'overlap.json'), out)
    print(json.dumps(out['totals'], ensure_ascii=False), json.dumps(runs), json.dumps(size_test), json.dumps(total))


def held_estimate(items, rows):
    """Hours the archive holds / are new, [point, low, high]: each overlap method times its audio-checked rate
    (audio_checks.json: size_otzer_A stratum a, size_otzer_B stratum b, R' Deitsch's no-match items from the sample's
    0 of 49; 95% Wilson intervals), audio_hm items at 1 (every pair checked), probably items at 0.5 (0..1), and the
    other no-match items at 0: the HM pass compared them all, so what it cannot see is left out of the range (docs)."""
    ac = json.load(open(os.path.join(PROJ, 'data', 'audio_checks.json'), encoding='utf-8'))
    st = ac['strata']
    rate = {'size_otzer_A': [st['a']['same_rate']] + st['a']['same_rate_95'],
            'size_otzer_B': [st['b']['same_rate']] + st['b']['same_rate_95'],
            'audio_hm': [1, 1, 1], 'duration_run': [0.5, 0, 1], 'audio_hm_unclear': [0.5, 0, 1],
            'new_deitsch': [0] + ac['estimate']['new_by_speaker']['deitsch']['held_rate_95'], 'new_other': [0, 0, 0]}
    meth = {r['key']: r['method'] for r in rows}
    groups = defaultdict(lambda: [0, 0.0])
    for it in items:
        m = meth.get(it['key']) or ('new_deitsch' if it['unified_speaker_id'] == 58 else 'new_other')
        groups[m][0] += 1
        groups[m][1] += it['hours'] or 0
    out, held = {}, [0.0, 0.0, 0.0]
    for m, (n, h) in sorted(groups.items()):
        out[m] = {'items': n, 'hours': round(h, 1), 'held_rate': rate[m], 'held_hours': [round(h * x, 1) for x in rate[m]]}
        for i in range(3):
            held[i] += h * rate[m][i]
    tot = sum(h for _, h in groups.values())
    out['total'] = {'hours': round(tot, 1), 'held_hours': [round(x, 1) for x in held],
                    'new_hours': [round(tot - held[0], 1), round(tot - held[2], 1), round(tot - held[1], 1)],
                    'note': 'held [point, low, high]; new [point, low, high]. Each group at its interval end together'}
    return out


def hm_pass():
    """{item key: {verdict, rids (same pairs, else best), score, dur_diff, compared rids}} from data/hm_pass/, or {}."""
    d = os.path.join(PROJ, 'data', 'hm_pass')
    if not os.path.exists(os.path.join(d, 'manifest.json')):
        return {}
    out = {}
    for r in shards.read_shards(d):
        if r['rid'] is None or r['verdict'] == 'not_compared':
            continue
        e = out.setdefault(r['key'], {'verdict': r['item_verdict'], 'rids': [], 'score': None, 'dur_diff': None,
                                      'compared': set()})
        e['compared'].add(r['rid'])
        if r['verdict'] == e['verdict'] and r['verdict'] in ('same', 'unclear'):
            e['rids'].append(r['rid'])
            if e['score'] is None or (r['score'] or 0) > e['score']:
                e['score'], e['dur_diff'] = r['score'], r['dur_diff']
    return out


def size_match(items, recs):
    """{item key: {tier, otzer_media_id, rids, hm_rids, size_diff, dur_diff}} plus {band: matched count} controls."""
    media = shards.read_shards(os.path.join(ROOT, 'otzer', 'data', 'catalog', 'media'))
    enc = {r['id']: r['id3_encoded_by'] or '' for r in shards.read_shards(os.path.join(ROOT, 'otzer', 'data', 'catalog', 'media_id3'))}
    by_media = defaultdict(list)
    cluster = defaultdict(list)
    for r in recs:
        if r['otzer_media_id']:
            by_media[r['otzer_media_id']].append(r)
        if r['cluster_id'] is not None:
            cluster[r['cluster_id']].append(r)
    by_key = {it['key']: it for it in items}
    S = sorted((it['mp3_bytes'], it['key']) for it in items if it['mp3_bytes'])

    def band(lo, hi):
        best = {}
        for m in media:
            fs = m['filesize'] or m['size_http']
            if not fs:
                continue
            spk = {r['speaker_id'] for r in by_media.get(m['id'], [])}
            ch = 'chasidut' in enc.get(m['id'], '')
            a, b = bisect.bisect_left(S, (fs - hi, -1)), bisect.bisect_right(S, (fs - lo, 1 << 62))
            for size, k in S[a:b]:
                it = by_key[k]
                dd = (m['length_s'] or 0) - (it['duration_s'] or 0)
                if not (DUR_LO <= dd <= DUR_HI):
                    continue
                if not (ch or (it['unified_speaker_id'] is not None and it['unified_speaker_id'] in spk)):
                    continue
                diff = fs - size
                score = abs(diff - 4304)
                if k not in best or score < best[k][0]:
                    best[k] = (score, m['id'], diff, round(dd, 2))
        return best
    real = band(SIZE_LO, SIZE_HI)
    out = {}
    for k, (_, mid, diff, dd) in real.items():
        rids = sorted(r['rid'] for r in by_media.get(mid, []))
        hm = sorted({x['rid'] for r in by_media.get(mid, []) if r['cluster_id'] is not None
                     for x in cluster[r['cluster_id']] if x['src'] == 'hm'})
        out[k] = {'tier': 'A' if SIZE_A_LO <= diff <= SIZE_A_HI else 'B', 'otzer_media_id': mid, 'rids': rids,
                  'hm_rids': hm, 'size_diff': diff, 'dur_diff': dd}
    ctrl = {f'{lo}-{hi}': len(band(lo, hi)) for lo, hi in CONTROL_BANDS}
    return out, ctrl


if __name__ == '__main__':
    run()
