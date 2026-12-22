"""What the @chassidus channel has that the archive's sources don't, from metadata only (no network, no audio).

    python3 -I ytchassidus/scripts/overlap.py      (from the monorepo root, after build.py; about 30 s)

Reads ytchassidus/data/items (+ data/new_speakers.json) and the committed data of every source with per-item durations:
  otzer, hm   unified/data/recordings (src, duration_s, speaker_id, rid, title) + unified/data/recording_dates
  chasidut    chasidut/data/items (duration_s, unified_speaker_id, key, title_he, added) + chasidut/data/overlap_items
              (which chasidut items otzer/HM hold) + chasidut/data/hm_pass (calibration)
  gurari      gurari/data/audio/files source_duration_s (speaker 73) + catalog/files (title, drive_modified)
  mgourarie   mgourarie/data/catalog/files source_duration_s, unified_speaker_id, posted_at
  zichronos   zichronos/data/recordings dur_sec + archive_ids unified_speaker_id, feed_date
  baras       baras/data/audio/files source_duration_s (no unified speaker) + catalog/files
Writes ytchassidus/data/overlap_items/ (one row per video), data/overlap.json and data/overlap_strata.json.
Method, numbers and examples: ytchassidus/docs/overlap.md.

1. Windows. delta = source duration - YouTube duration. A copy of the same recording sits at a fixed delta (WIN, read
   off the histograms in overlap.json `delta_hist`): chasidut -1 s, HM +2..+3 s (HM's spoken intro), otzer 0 s, gurari
   -1 s (decoded float durations: -1.6..-0.4). mgourarie, zichronos and baras show no peak (-1..+1 s, tested anyway).
2. Speakers. A candidate is `same` (both sides the same unified speaker), `compat` (one side has none) or `other`.
   A video's speaker is items.speaker_id, else 'new:<k>' for a teacher the archive lacks (items.new_speaker).
3. Tests per source and mode (same; compat = same or compat; any = all): single_<mode> (a candidate in the window),
   run_<mode> (the video and one at most RUN_GAP later in channel order both have candidates of one speaker whose
   source order numbers are 1..SEQ_GAP apart), title_<mode> (a candidate in the window widened by TITLE_PAD s whose
   title words agree, Dice >= TSIM). Each counted per duration band (BANDS).
4. Control: the same tests with every YouTube duration shifted by each of SHIFTS s (small shifts keep the local
   density of durations; none lands on a peak). A stratum (source, test, band) is `used` when its mode is same or
   compat, it has >= MIN_REAL videos, beats every control and the mean control by SIGMA Poisson sigmas (duration-only
   tests of a speakerless source never). Precision = 1 - mean control / real.
5. Status. Used strata in order of precision; each gets a residual precision against the videos no earlier stratum
   holds. A video's p_dup is the residual precision of its first stratum: likely_dup >= LIKELY, possible >= POSSIBLE,
   weak (in a used stratum, below that: mostly chance), new (in none).
6. Estimate. Tier 1 = strata of precision >= LIKELY, tier 2 = the other used strata on the rest; each tier
   (real - control) / (1 - control / N), the correction for chance hits that land on true copies. [point, low, high]
   from the mean, largest and smallest control. HM and otzer copies the window misses: the chasidut audio checks give
   the share of true copies inside the window (sensitivity()); point and high scale the same-speaker HM/otzer
   detections by it, high also gives the videos with no speaker the known-speaker rate. Floor per unified speaker:
   hours here minus every source's hours of that speaker.
7. Direction (evidence, not proof). upload_date is exact (method watch_page) or relative ("N years ago", floored),
   so each video has a window (yt_window). archive_earlier: a matched copy's date (appearance or ceiling) is before
   the window; youtube_earlier:
   every matched copy first appeared (chasidut `added`, otzer_upload ceilings, Telegram posted_at) after it;
   else undecidable.
"""
import bisect, datetime, json, math, os, re, sys
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
ROOT = os.path.dirname(PROJ)
sys.path.insert(0, HERE)
import shards  # noqa: E402

WIN = {'chasidut': (-1, -1), 'hm': (2, 3), 'otzer': (-0.5, 0.5), 'gurari': (-1.6, -0.4),
       'mgourarie': (-1.5, 1.5), 'zichronos': (-1, 1), 'baras': (-1.5, 1.5)}
SOURCES = list(WIN)
SHIFTS = (-29, -19, -13, -7, 7, 13, 19, 29)
BANDS = (('short', 0, 300), ('mid', 300, 1800), ('long', 1800, 10 ** 9))
RUN_GAP, SEQ_GAP = 3, 3
MIN_REAL, SIGMA, POSSIBLE, LIKELY = 5, 3, 0.5, 0.75
MODES = {'same': {'same'}, 'compat': {'same', 'compat'}, 'any': {'same', 'compat', 'other'}}
USED_MODES = ('same', 'compat')
MAX_CANDS = 3
REPEAT_TOL, REPEAT_TSIM = 1, 1.0   # a repeat inside the channel: length within 1 s, the same title words
TITLE_PAD, TSIM = 1, 0.6           # title tests: the window widened by TITLE_PAD s, title Dice >= TSIM
SPEAKERLESS = ('baras',)           # no unified speaker on any row: only its title tests can decide
STOP = set('הרב רבי ר שנת חלק פרק שיעור ה ב ו ל את על של עם the of and a in rabbi reb part class by'.split())
# Share of true copies whose duration falls in the window, from chasidut's audio-checked pairs (computed in sensitivity()).
SENS_SRC = ('hm', 'otzer')
SPEAKER_ROWS = 22


def rd(path):
    return shards.read_shards(os.path.join(ROOT, path))


def tokens(t):
    """Normalized title words: points, quote marks (gershayim, geresh, ASCII) and punctuation removed, lower case, stop words out."""
    t = re.sub(r'[\u0591-\u05C7]', '', t or '')
    t = re.sub(r'["\'`\u05f3\u05f4\u201c\u201d\u2018\u2019]', '', t)
    t = re.sub(r'[^\w]+', ' ', t.lower())
    return frozenset(w for w in t.split() if w not in STOP)


def dice(a, b):
    return 2 * len(a & b) / (len(a) + len(b)) if a and b else 0.0


def band_of(d):
    for name, lo, hi in BANDS:
        if lo <= d < hi:
            return name
    return BANDS[-1][0]


def load_sources():
    """{src: [cand]} with cand = {id, seq, dur, spk, date, date_kind}; date_kind 'appeared' or 'ceiling'."""
    P = {s: [] for s in SOURCES}
    dates = {r['rid']: (r['date_ceiling'], r['date_ceiling_method']) for r in rd('unified/data/recording_dates')}
    for r in rd('unified/data/recordings'):
        if not r['duration_s']:
            continue
        dc, dm = dates.get(r['rid'], (None, None))
        P[r['src']].append({'id': r['rid'], 'seq': r['rid'], 'dur': r['duration_s'], 'spk': r['speaker_id'], 'tok': tokens(r['title']),
                            'date': dc, 'date_kind': 'appeared' if dm == 'otzer_upload' else ('ceiling' if dc else None),
                            'date_method': dm})
    for r in rd('chasidut/data/items'):
        if r['duration_s']:
            P['chasidut'].append({'id': r['key'], 'seq': r['key'], 'dur': r['duration_s'], 'spk': r['unified_speaker_id'],
                                  'tok': tokens(r['title_he']),
                                  'date': r['added'], 'date_kind': 'appeared' if r['added'] else None,
                                  'date_method': 'chasidut_added'})
    for proj in ('gurari', 'baras'):
        cat = {r['drive_id']: r for r in rd(f'{proj}/data/catalog/files')}
        for r in rd(f'{proj}/data/audio/files'):
            if not r['source_duration_s']:
                continue
            c = cat.get(r['drive_id']) or {}
            P[proj].append({'id': c.get('key', r['key']), 'seq': None, 'dur': r['source_duration_s'],
                            'tok': tokens(c.get('title') or c.get('filename')),
                            'spk': 73 if proj == 'gurari' else None, 'date': c.get('drive_modified') or None,
                            'date_kind': 'ceiling' if c.get('drive_modified') else None, 'date_method': 'drive_modified',
                            '_order': c.get('drive_path') or ''})
    for r in rd('mgourarie/data/catalog/files'):
        if r['source_duration_s']:
            P['mgourarie'].append({'id': r['key'], 'seq': r['message_id'], 'dur': r['source_duration_s'],
                                   'tok': tokens(r['title'] or r['caption']),
                                   'spk': r['unified_speaker_id'], 'date': (r['posted_at'] or '')[:10] or None,
                                   'date_kind': 'appeared' if r['posted_at'] else None, 'date_method': 'telegram_posted_at'})
    zs = {r['id']: r['unified_speaker_id'] for r in rd('zichronos/data/archive_ids')}
    for r in rd('zichronos/data/recordings'):
        if r['dur_sec']:
            P['zichronos'].append({'id': r['key'], 'seq': r['feed_order'], 'dur': r['dur_sec'], 'spk': zs.get(r['id']),
                                   'tok': tokens(r['title']),
                                   'date': r['feed_date'] or None, 'date_kind': 'ceiling' if r['feed_date'] else None,
                                   'date_method': 'feed_date'})
    for proj in ('gurari', 'baras'):     # source order = Drive path order
        for i, c in enumerate(sorted(P[proj], key=lambda c: (c.pop('_order'), c['id']))):
            c['seq'] = i
    for s in SOURCES:
        P[s].sort(key=lambda c: (c['dur'], c['seq']))
    return P


def match(yt, P, shift, ytok):
    """{src: {n: [(cand index, class, in_core_window, title dice)]}} for durations shifted by `shift`."""
    out = {}
    for src in SOURCES:
        L = P[src]
        ds = [c['dur'] for c in L]
        lo, hi = WIN[src]
        m = {}
        for y in yt:
            d = y['duration_s'] + shift
            a, b = bisect.bisect_left(ds, d + lo - TITLE_PAD - 1e-6), bisect.bisect_right(ds, d + hi + TITLE_PAD + 1e-6)
            if a == b:
                continue
            c = []
            yt_t = ytok[y['n']]
            ys = yspk(y)
            for i in range(a, b):
                s = L[i]['spk']
                cls = 'same' if (s is not None and s == ys) else ('compat' if (s is None or ys is None) else 'other')
                core = d + lo - 1e-6 <= L[i]['dur'] <= d + hi + 1e-6
                c.append((i, cls, core, dice(yt_t, L[i]['tok'])))
            m[y['n']] = c
        out[src] = m
    return out


def tests(M, P):
    """{(src, test): set of n}: single_<mode>, run_<mode>, title_<mode> for every mode."""
    T = {}
    for src in SOURCES:
        L, m = P[src], M[src]
        for mode, allowed in MODES.items():
            single = {n for n, c in m.items() if any(cls in allowed and core for _, cls, core, _ in c)}
            T[(src, 'single_' + mode)] = single
            T[(src, 'title_' + mode)] = {n for n, c in m.items() if any(cls in allowed and ts >= TSIM for _, cls, _, ts in c)}
            run = set()
            for n in single:
                c1 = [i for i, cls, core, _ in m[n] if cls in allowed and core]
                for g in range(1, RUN_GAP + 1):
                    if n + g not in single:
                        continue
                    c2 = [i for i, cls, core, _ in m[n + g] if cls in allowed and core]
                    if any(0 < abs(L[i]['seq'] - L[j]['seq']) <= SEQ_GAP and L[i]['spk'] == L[j]['spk']
                           for i in c1 for j in c2):
                        run.add(n)
                        run.add(n + g)
            T[(src, 'run_' + mode)] = run
    return T


def run_partners(M, P, n, src, allowed):
    """Candidate indexes of video n that form a run with a neighbour's candidate."""
    L, m = P[src], M[src]
    out = set()
    c1 = [i for i, cls, core, _ in m.get(n, []) if cls in allowed and core]
    for g in list(range(-RUN_GAP, 0)) + list(range(1, RUN_GAP + 1)):
        c2 = [j for j, cls, core, _ in m.get(n + g, []) if cls in allowed and core]
        out |= {i for i in c1 for j in c2 if 0 < abs(L[i]['seq'] - L[j]['seq']) <= SEQ_GAP and L[i]['spk'] == L[j]['spk']}
    return out


def sensitivity():
    """Share of chasidut's audio-confirmed copies (HM pass `same`; otzer size tier A) whose duration difference falls in
    the window this script uses (shifted by YouTube = chasidut + 1 s). Wilson 95% interval."""
    def wilson(k, n):
        if not n:
            return [0.0, 0.0, 1.0]
        p, z = k / n, 1.96
        c = (p + z * z / (2 * n)) / (1 + z * z / n)
        h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / (1 + z * z / n)
        return [round(p, 3), round(c - h, 3), round(c + h, 3)]
    out = {}
    hp = [r for r in rd('chasidut/data/hm_pass') if r['verdict'] == 'same' and r['dur_diff'] is not None]
    lo, hi = WIN['hm']
    k = sum(1 for r in hp if lo + 1 <= r['dur_diff'] <= hi + 1)  # HM - site; site = YouTube - 1
    out['hm'] = {'confirmed_pairs': len(hp), 'in_window': k, 'rate': wilson(k, len(hp)),
                 'rule': f'chasidut hm_pass verdict same: HM - site duration in [{lo + 1},{hi + 1}] s (YouTube = site + 1)'}
    ov = [r for r in rd('chasidut/data/overlap_items') if r['method'] == 'size_otzer_A' and r['dur_diff'] is not None]
    lo, hi = WIN['otzer']
    k = sum(1 for r in ov if lo + 1 <= r['dur_diff'] <= hi + 1)
    out['otzer'] = {'confirmed_pairs': len(ov), 'in_window': k, 'rate': wilson(k, len(ov)),
                    'rule': f'chasidut overlap_items size_otzer_A (90% audio-confirmed): otzer - site in [{lo + 1},{hi + 1}] s'}
    return out


def yt_window(date, captured, method=None, first_seen=None):
    """(lo, hi) ISO dates the video was uploaded within. method watch_page: the exact day (+-1 for time zones). Else
    the listing's relative date (unit by age), read at the capture that first listed the video (items.first_seen;
    every later listing keeps that date), or at `captured` for rows from before first_seen existed."""
    if not date:
        return None, None
    d = datetime.date.fromisoformat(date)
    if method == 'watch_page':
        return (d - datetime.timedelta(days=1)).isoformat(), (d + datetime.timedelta(days=1)).isoformat()
    if first_seen:
        captured = datetime.date.fromisoformat(first_seen)
    age = (captured - d).days
    # YouTube floors: "3 years ago" is 3 to 4 years back. The chasidut copies confirm it: the listing date minus the
    # site's `added` day falls in 0..365 days for nearly all of them (docs/overlap.md), so the window ends at the date.
    back, fwd = (366, 2) if age >= 365 else (31, 2) if age >= 28 else (7, 1) if age >= 7 else (1, 1)
    return (d - datetime.timedelta(days=back)).isoformat(), min(captured, d + datetime.timedelta(days=fwd)).isoformat()


def direction(lo, hi, cand):
    if not cand['date'] or not lo:
        return 'undecidable'
    cd = cand['date'] if len(cand['date']) == 10 else cand['date'] + '-12-31'
    if cd < lo:
        return 'archive_earlier'
    if cand['date_kind'] == 'appeared' and hi < cd:
        return 'youtube_earlier'
    return 'undecidable'


def yspk(y):
    """The video's speaker: a unified speaker id, 'new:<k>' for a teacher the archive has no speaker for
    (items.new_speaker, data/new_speakers.json), or None."""
    if y['speaker_id'] is not None:
        return y['speaker_id']
    return f"new:{y['new_speaker']}" if y.get('new_speaker') is not None else None


def first_src(c, idx):
    for src, d in idx.items():
        if d.get(c['id']) is c:
            return src
    return None


def run():
    yt = rd('ytchassidus/data/items')
    summ = json.load(open(os.path.join(PROJ, 'data', 'summary.json'), encoding='utf-8'))
    captured = datetime.date.fromisoformat(summ['captured'][:10])
    P = load_sources()
    idx = {src: {c['id']: c for c in P[src]} for src in SOURCES}
    names = {r['speaker_id']: r['name_en'] for r in rd('unified/data/speakers')}
    nsp = os.path.join(PROJ, 'data', 'new_speakers.json')
    if os.path.exists(nsp):
        for r in json.load(open(nsp, encoding='utf-8')):
            names[f"new:{r['new_speaker']}"] = (r['name_en'] or r['name_he']) + ' (not in the archive)'
    ch_status = {r['key']: r for r in rd('chasidut/data/overlap_items')}
    by_n = {y['n']: y for y in yt}
    hrs = {y['n']: y['duration_s'] / 3600 for y in yt}
    bandn = {y['n']: band_of(y['duration_s']) for y in yt}

    # delta histograms (same speaker, >= 300 s), for the window choice
    hist = {}
    for src in SOURCES:
        L = P[src]
        ds = [c['dur'] for c in L]
        H = Counter()
        for y in yt:
            if y['speaker_id'] is None or y['duration_s'] < 300:
                continue
            a, b = bisect.bisect_left(ds, y['duration_s'] - 12.5), bisect.bisect_right(ds, y['duration_s'] + 12.5)
            for c in L[a:b]:
                if c['spk'] == y['speaker_id']:
                    H[int(math.floor(c['dur'] - y['duration_s'] + 0.5))] += 1
        hist[src] = [H[k] for k in range(-12, 13)]

    ytok = {y['n']: tokens(y['title']) for y in yt}
    real_M = match(yt, P, 0, ytok)
    real_T = tests(real_M, P)
    ctl_T = {sh: tests(match(yt, P, sh, ytok), P) for sh in SHIFTS}

    # strata
    strata, used = [], {}
    for (src, test), S in sorted(real_T.items()):
        mode = test.split('_')[1]
        for bname, _, _ in BANDS:
            r_items = [n for n in S if bandn[n] == bname]
            c_items = [sum(1 for n in ctl_T[sh][(src, test)] if bandn[n] == bname) for sh in SHIFTS]
            c_hours = [sum(hrs[n] for n in ctl_T[sh][(src, test)] if bandn[n] == bname) for sh in SHIFTS]
            real_n = len(r_items)
            mean_c = sum(c_items) / len(c_items)
            prec = max(0.0, 1 - mean_c / real_n) if real_n else 0.0
            ok = (mode in USED_MODES and real_n >= MIN_REAL and real_n > max(c_items)
                  and not (src in SPEAKERLESS and not test.startswith('title_'))
                  and real_n - mean_c >= SIGMA * math.sqrt(max(mean_c, 1)))
            if ok:
                used[(src, test, bname)] = prec
            strata.append({'source': src, 'test': test, 'band': bname, 'real': real_n,
                           'real_hours': round(sum(hrs[n] for n in r_items), 1),
                           'control_mean': round(mean_c, 1), 'control_min': min(c_items), 'control_max': max(c_items),
                           'excess': round(real_n - mean_c, 1), 'precision': round(prec, 3), 'used': ok})

    # residual precision: strata in order of precision; each one's chance count against the videos no earlier
    # (more precise) stratum holds. A video's p_dup is the residual precision of the first stratum it is in.
    band_n = Counter(bandn.values())
    cmean = {(x['source'], x['test'], x['band']): x['control_mean'] for x in strata}
    order = sorted(used, key=lambda k: (-used[k], k))
    higher, resid, rank = set(), {}, {}
    for i, k in enumerate(order):
        S = {n for n in real_T[k[:2]] if bandn[n] == k[2]}
        new = S - higher
        frac = 1 - sum(1 for n in higher if bandn[n] == k[2]) / band_n[k[2]]
        resid[k] = max(0.0, 1 - cmean[k] * frac / len(new)) if new else 0.0
        rank[k] = i
        higher |= S
    for x in strata:
        x['residual_precision'] = round(resid.get((x['source'], x['test'], x['band']), 0.0), 3) if x['used'] else None

    def sets(T, srcs):
        """(strong, weak): videos in a used stratum of these sources with precision >= LIKELY, and in any used stratum."""
        strong, weak = set(), set()
        for (src, test, bname) in used:
            if src in srcs:
                S = {n for n in T[(src, test)] if bandn[n] == bname}
                weak.update(S)
                if used[(src, test, bname)] >= LIKELY:
                    strong.update(S)
        return strong, weak
    src_sets = {}

    def all_sets(srcs):
        k = tuple(srcs)
        if k not in src_sets:
            src_sets[k] = (sets(real_T, srcs), [sets(ctl_T[sh], srcs) for sh in SHIFTS])
        return src_sets[k]

    def tiered(pop, srcs=SOURCES):
        """Duplicates among the videos `pop`: strong tier (strata of precision >= LIKELY) plus the weaker strata on the
        rest, each real minus control corrected for chance hits on true copies: (R - C) / (1 - C / N). [point, low,
        high] from the mean, largest and smallest control."""
        (R1, W), ctl = all_sets(srcs)
        R1 = R1 & pop
        R2 = (W & pop) - R1
        rest = pop - R1
        N2, N2h = len(rest), sum(hrs[n] for n in rest)
        c1 = [len(st & pop) for st, _ in ctl]
        c1h = [sum(hrs[n] for n in st & pop) for st, _ in ctl]
        c2 = [len((w & pop) - R1) for _, w in ctl]
        c2h = [sum(hrs[n] for n in (w & pop) - R1) for _, w in ctl]
        r1h, r2h = sum(hrs[n] for n in R1), sum(hrs[n] for n in R2)

        def corr(r, c, n):
            return max(0.0, (r - c) / (1 - c / n)) if n and c < n else 0.0
        mean = lambda v: sum(v) / len(v)
        N1, N1h = len(pop), sum(hrs[n] for n in pop)
        items = [corr(len(R1), f(c1), N1) + corr(len(R2), f(c2), N2) for f in (mean, max, min)]
        hours = [corr(r1h, f(c1h), N1h) + corr(r2h, f(c2h), N2h) for f in (mean, max, min)]
        return {'items': len(pop), 'hours': round(sum(hrs[n] for n in pop), 1),
                'strong': len(R1), 'strong_hours': round(r1h, 1), 'strong_control_mean': round(mean(c1), 1),
                'single_only': len(R2), 'single_only_hours': round(r2h, 1), 'single_only_control_mean': round(mean(c2), 1),
                'dup_items': [round(x) for x in items], 'dup_hours': [round(x, 1) for x in hours]}

    ALL = set(by_n)

    # repeats inside the channel: an earlier video of the same length (+-REPEAT_TOL s) and title (Dice >= REPEAT_TSIM)
    def repeats(shift):
        order = sorted(yt, key=lambda y: y['duration_s'])
        ds = [y['duration_s'] for y in order]
        out = {}
        for y in yt:
            d = y['duration_s'] + shift
            a, b = bisect.bisect_left(ds, d - REPEAT_TOL), bisect.bisect_right(ds, d + REPEAT_TOL)
            prev = [o['n'] for o in order[a:b] if o['n'] < y['n'] and dice(ytok[y['n']], ytok[o['n']]) >= REPEAT_TSIM]
            if prev:
                out[y['n']] = min(prev)
        return out
    repeat_of = repeats(0)
    repeat_ctl = [len(repeats(sh)) for sh in SHIFTS]

    # cross-check: the same title (identical normalized word set, 3+ words) in a source, whatever the duration
    title_exact = {}
    for src in SOURCES:
        byt = defaultdict(list)
        for c in P[src]:
            if len(c['tok']) >= 3:
                byt[c['tok']].append(c)
        hit = in_win = 0
        lo, hi = WIN[src]
        for y in yt:
            cs = byt.get(ytok[y['n']])
            if cs:
                hit += 1
                in_win += any(lo - TITLE_PAD <= c['dur'] - y['duration_s'] <= hi + TITLE_PAD for c in cs)
        title_exact[src] = {'videos': hit, 'in_window': in_win}

    # per-item rows
    sens = sensitivity()
    rows = []
    status_of = {}
    for y in yt:
        n = y['n']
        best, best_p = None, 0.0
        matches = []
        for src in SOURCES:
            src_tests = [(t, b) for (s, t, b) in used if s == src and b == bandn[n] and n in real_T[(s, t)]]
            if not src_tests:
                continue
            tbest = min(src_tests, key=lambda tb: rank[(src, tb[0], bandn[n])])[0]
            p = resid[(src, tbest, bandn[n])]
            allowed = MODES[tbest.split('_')[1]]
            partners = run_partners(real_M, P, n, src, allowed) if tbest.startswith('run_') else set()
            if tbest.startswith('title_'):
                c = [x for x in real_M[src][n] if x[1] in allowed and x[3] >= TSIM]
            else:
                c = [x for x in real_M[src][n] if x[1] in allowed and x[2]]
            mid = sum(WIN[src]) / 2
            c.sort(key=lambda x: (x[0] not in partners, -round(x[3], 2), x[1] != 'same',
                                  abs(P[src][x[0]]['dur'] - y['duration_s'] - mid), P[src][x[0]]['seq']))
            for i, cls, _, ts in c[:MAX_CANDS if p >= POSSIBLE else 1]:
                cand = P[src][i]
                matches.append({'src': src, 'id': cand['id'], 'delta': round(cand['dur'] - y['duration_s'], 1),
                                'same_speaker': True if cls == 'same' else None, 'title_sim': round(ts, 2),
                                'in_run': i in partners, 'test': tbest, 'p': round(p, 2)})
            if best is None or rank[(src, tbest, bandn[n])] < rank[(best[0], best[1], bandn[n])]:
                best, best_p = (src, tbest), p
        status = 'likely_dup' if best_p >= LIKELY else 'possible' if best_p >= POSSIBLE else 'weak' if best else 'new'
        status_of[n] = status
        lo, hi = yt_window(y['upload_date'], captured, y.get('upload_date_method'), y.get('first_seen'))
        # direction: the first candidate of each source whose p is the item's best tier (p >= POSSIBLE, else the best
        # source only), plus the otzer/HM copies of a matched chasidut item (chasidut overlap_items rids)
        via = None
        dated = []
        top = {}
        for mt in matches:
            if mt['src'] not in top and (mt['p'] >= POSSIBLE or (best and mt['src'] == best[0])):
                top[mt['src']] = mt
        for mt in top.values():
            dated.append(idx[mt['src']][mt['id']])
            if mt['src'] == 'chasidut' and mt['id'] in ch_status:
                cs = ch_status[mt['id']]
                if cs['status'] == 'in_archive':
                    via = cs['method']
                    dated += [idx[sx][rid] for rid in (cs['rids'] or []) + (cs['hm_rids'] or [])
                              for sx in ('otzer', 'hm') if rid in idx[sx]]
        dirs = Counter(direction(lo, hi, c) for c in dated)
        first = min(((c['date'], c) for c in dated if c['date']), key=lambda t: t[0], default=(None, None))[1]
        if not dated:
            dirv = None
        elif dirs['archive_earlier']:
            dirv = 'archive_earlier'
        elif dirs['youtube_earlier'] == len(dated):
            dirv = 'youtube_earlier'
        else:
            dirv = 'undecidable'
        first = [first_src(first, idx), first['date'], first['date_method']] if first else None
        rows.append({'n': n, 'video_id': y['video_id'], 'duration_s': y['duration_s'], 'speaker_id': y['speaker_id'],
                     'new_speaker': y.get('new_speaker'),
                     'band': bandn[n], 'status': status, 'p_dup': round(best_p, 2),
                     'best': f'{best[0]}:{best[1]}' if best else None,
                     'sources': sorted({m['src'] for m in matches}) or None,
                     'matches': matches or None, 'chasidut_in_archive': via,
                     'yt_window': [lo, hi] if lo else None, 'source_first_date': first,
                     'direction': dirv, 'repeat_of': repeat_of.get(n), 'method': 'duration_window+control'})
    shards.write_shards(os.path.join(PROJ, 'data', 'overlap_items'), rows, 'n', shard_rows=500,
                        built_by='ytchassidus/scripts/overlap.py')

    # estimate
    tot = tiered(ALL)
    known_pop = {n for n in ALL if by_n[n]['speaker_id'] is not None}
    new_pop = {n for n in ALL if by_n[n]['speaker_id'] is None and yspk(by_n[n]) is not None}
    known = {'known': tiered(known_pop), 'new_speaker': tiered(new_pop), 'unknown': tiered(ALL - known_pop - new_pop)}
    by_src = {}
    for src in SOURCES:
        t = tiered(ALL, (src,))
        t.update({'window_s': list(WIN[src]), 'pool': len(P[src]),
                  'likely_dup': sum(1 for r in rows if r['best'] and r['best'].startswith(src + ':') and r['status'] == 'likely_dup'),
                  'possible': sum(1 for r in rows if r['best'] and r['best'].startswith(src + ':') and r['status'] == 'possible'),
                  'weak': sum(1 for r in rows if r['best'] and r['best'].startswith(src + ':') and r['status'] == 'weak')})
        by_src[src] = t
    # only-in: duplicates of this source among videos no other source's strong test claims
    for src in SENS_SRC:
        others = set()
        for o in SOURCES:
            if o != src:
                others |= all_sets((o,))[0][0]
        by_src[src]['excluding_other_sources'] = {k: v for k, v in tiered(known_pop - others, (src,)).items()
                                                   if k in ('items', 'hours', 'dup_items', 'dup_hours')}
    # extrapolation for copies the duration window misses (HM, otzer; same speaker only), in items and in hours
    kn, unk = known.get('known'), known.get('unknown')
    ext_detail = {}
    held, held_low_high = {}, {}
    for unit, key in (('items', 'dup_items'), ('hours', 'dup_hours')):
        extra_p = extra_h = 0.0
        for src in SENS_SRC:
            dh = by_src[src]['excluding_other_sources'][key]
            r = sens[src]['rate']
            e_point = max(0.0, dh[0]) * (1 / r[0] - 1) if r[0] else 0.0
            e_high = max(0.0, dh[2]) * (1 / r[1] - 1) if r[1] else 0.0
            ext_detail.setdefault(src, {'sensitivity': r})
            ext_detail[src].update({'detected_' + unit: dh, 'missed_' + unit: [round(e_point, 1), 0, round(e_high, 1)]})
            extra_p += e_point
            extra_h += e_high
        # high: detected at the smallest control, misses at the low sensitivity, and the known-speaker HM/otzer rate
        # (detected + missed, per known-speaker unit) applied to the videos with no speaker at all
        hmo_known = sum(max(0.0, by_src[s_]['excluding_other_sources'][key][2]) for s_ in SENS_SRC) + extra_h
        allow = hmo_known / (kn[unit] or 1) * (unk[unit] if unk else 0)
        total_u = tot[unit]
        pt, lo_, hi_ = tot[key][0] + extra_p, max(0.0, tot[key][1]), min(total_u, tot[key][2] + extra_h + allow)
        held[unit] = [round(pt, 1), round(lo_, 1), round(hi_, 1)]
        held_low_high[unit] = [round(total_u - pt, 1), round(total_u - hi_, 1), round(total_u - lo_, 1)]
        ext_detail['unknown_speaker_allowance_' + unit] = round(allow, 1)
    # hard floor per speaker: hours here minus every source's hours of that speaker
    src_h = defaultdict(float)
    for src in SOURCES:
        for c in P[src]:
            if c['spk'] is not None:
                src_h[c['spk']] += c['dur'] / 3600
    yt_h = defaultdict(float)
    for y in yt:
        if y['speaker_id'] is not None:
            yt_h[y['speaker_id']] += hrs[y['n']]
    floor = sum(max(0.0, h - src_h[s]) for s, h in yt_h.items())
    estimate = {
        'hours': tot['hours'], 'items': tot['items'],
        'detected_dup_items': tot['dup_items'], 'detected_dup_hours': tot['dup_hours'],
        'missed_copies': ext_detail,
        'held_items': held['items'], 'new_items': held_low_high['items'],
        'held_hours': held['hours'], 'new_hours': held_low_high['hours'],
        'new_hours_floor_by_speaker': round(floor, 1),
        'note': '[point, low, high]. held low = detected at the largest control; point = detected at the mean control + '
                'HM/otzer copies the window misses at the calibrated rate; high = detected at the smallest control + '
                'misses at the low end of the rate + the known-speaker HM/otzer rate applied to unknown-speaker hours'}

    # on the archive sites (otzer/HM) vs only on chasidut, among likely and possible duplicates
    site = Counter()
    for r in rows:
        if r['status'] in ('likely_dup', 'possible'):
            srcs = {m['src'] for m in r['matches'] if m['p'] >= POSSIBLE}
            k = 'otzer_or_hm' if srcs & {'otzer', 'hm'} else 'via_chasidut_' + r['chasidut_in_archive'] if r['chasidut_in_archive'] \
                else 'chasidut_only' if 'chasidut' in srcs else 'other_source'
            site[k + '_items'] += 1
            site[k + '_hours'] += r['duration_s'] / 3600
    archive_sites = tiered(ALL, ('otzer', 'hm'))
    archive_sites = {k: archive_sites[k] for k in ('dup_items', 'dup_hours')}
    archive_sites['likely_possible_by_route'] = {k: round(v, 1) for k, v in sorted(site.items())}
    rep_h = sum(hrs[n] for n in repeat_of)
    repeat_summary = {'videos': len(repeat_of), 'hours': round(rep_h, 1), 'control_mean': round(sum(repeat_ctl) / len(repeat_ctl), 1),
                      'control_max': max(repeat_ctl), 'rule': f'an earlier video (smaller n) within {REPEAT_TOL} s and title Dice >= {REPEAT_TSIM}'}

    # by speaker
    sp_groups = defaultdict(set)
    for y in yt:
        sp_groups[yspk(y)].add(y['n'])
    sp_est = {k: tiered(v) for k, v in sp_groups.items()}
    stat_by = defaultdict(Counter)
    for r in rows:
        k = yspk(by_n[r['n']])
        stat_by[k][r['status'] + '_items'] += 1
        stat_by[k][r['status'] + '_hours'] += r['duration_s'] / 3600
    sp_rows = []
    for s, e in sorted(sp_est.items(), key=lambda kv: -kv[1]['hours']):
        st = stat_by[s]
        sp_rows.append({'speaker': s, 'name': names.get(s) if s is not None else '(no speaker)',
                        'items': e['items'], 'hours': e['hours'],
                        'likely_dup': [st['likely_dup_items'], round(st['likely_dup_hours'], 1)],
                        'possible': [st['possible_items'], round(st['possible_hours'], 1)],
                        'new': [st['new_items'], round(st['new_hours'], 1)],
                        'dup_hours_est': e['dup_hours'],
                        'new_hours_est': [round(e['hours'] - e['dup_hours'][0], 1), round(e['hours'] - e['dup_hours'][2], 1),
                                          round(e['hours'] - e['dup_hours'][1], 1)],
                        'source_hours': round(src_h.get(s, 0.0), 1) if isinstance(s, int) else None,
                        'new_hours_floor': round(max(0.0, e['hours'] - src_h.get(s, 0.0)), 1) if isinstance(s, int) else None})
    top = sp_rows[:SPEAKER_ROWS]
    rest = sp_rows[SPEAKER_ROWS:]
    rest_row = {'speaker': None, 'name': f'(other {len(rest)} speakers)', 'items': sum(r['items'] for r in rest),
                'hours': round(sum(r['hours'] for r in rest), 1),
                'likely_dup': [sum(r['likely_dup'][0] for r in rest), round(sum(r['likely_dup'][1] for r in rest), 1)],
                'possible': [sum(r['possible'][0] for r in rest), round(sum(r['possible'][1] for r in rest), 1)],
                'new': [sum(r['new'][0] for r in rest), round(sum(r['new'][1] for r in rest), 1)],
                'dup_hours_est': [round(sum(r['dup_hours_est'][i] for r in rest), 1) for i in range(3)],
                'new_hours_est': [round(sum(r['new_hours_est'][i] for r in rest), 1) for i in range(3)],
                'source_hours': None, 'new_hours_floor': round(sum(r['new_hours_floor'] or 0 for r in rest), 1)}

    # direction counts
    dcount = {}
    for st in ('likely_dup', 'possible', 'weak'):
        c = Counter(r['direction'] for r in rows if r['status'] == st)
        by = defaultdict(Counter)
        for r in rows:
            if r['status'] == st:
                by[r['best'].split(':')[0]][r['direction']] += 1
        dcount[st] = {'all': dict(sorted(c.items())), 'by_best_source': {k: dict(sorted(v.items())) for k, v in sorted(by.items())}}
    dcount['by_upload_year_likely'] = {}
    yy = defaultdict(Counter)
    for r in rows:
        if r['status'] == 'likely_dup':
            yy[(by_n[r['n']]['upload_date'] or '')[:4]][r['direction']] += 1
    dcount['by_upload_year_likely'] = {k: dict(sorted(v.items())) for k, v in sorted(yy.items())}

    status_tot = defaultdict(lambda: [0, 0.0])
    for r in rows:
        status_tot[r['status']][0] += 1
        status_tot[r['status']][1] += r['duration_s'] / 3600
    by_band = {b: tiered({n for n in ALL if bandn[n] == b}) for b, _, _ in BANDS}
    years = defaultdict(set)
    for y in yt:
        years[(y['upload_date'] or '?')[:4]].add(y['n'])
    by_year = {}
    for k in sorted(years):
        t = tiered(years[k])
        by_year[k] = {'items': t['items'], 'hours': t['hours'], 'dup_hours': t['dup_hours'],
                      'likely_dup_hours': round(sum(hrs[n] for n in years[k] if status_of[n] == 'likely_dup'), 1)}

    out = {'built_by': 'ytchassidus/scripts/overlap.py', 'doc': 'ytchassidus/docs/overlap.md',
           'params': {'windows_s': {k: list(v) for k, v in WIN.items()}, 'shifts_s': list(SHIFTS),
                      'bands_s': [[b, lo, hi if hi < 10 ** 9 else None] for b, lo, hi in BANDS],
                      'run_gap': RUN_GAP, 'seq_gap': SEQ_GAP, 'min_real': MIN_REAL, 'sigma': SIGMA, 'possible_precision': POSSIBLE,
                      'likely_precision': LIKELY},
           'status': {k: {'items': v[0], 'hours': round(v[1], 1)} for k, v in sorted(status_tot.items())},
           'estimate': estimate,
           'total': tot, 'by_speaker_known': known, 'by_band': by_band, 'by_upload_year': by_year, 'by_source': by_src,
           'archive_sites': archive_sites, 'channel_repeats': repeat_summary, 'title_exact': title_exact,
           'sensitivity': sens,
           'direction': dcount,
           'delta_hist': {'note': 'source - YouTube duration, -12..+12 s, same speaker, videos >= 300 s; pairs counted',
                          **{k: v for k, v in hist.items()}},
           'by_speaker': top + [rest_row],
           'strata': 'see overlap_strata.json'}
    shards.write_small_json(os.path.join(PROJ, 'data', 'overlap_strata.json'),
                            {'built_by': 'ytchassidus/scripts/overlap.py',
                             'note': 'one row per (source, test, duration band): videos matched (real), the same test with '
                                     'durations shifted by each of params.shifts_s (control), precision 1 - control_mean / '
                                     'real, residual_precision (against videos no more precise stratum holds), used',
                             'strata': [s for s in strata if s['real'] or s['control_max']]})
    shards.write_small_json(os.path.join(PROJ, 'data', 'overlap.json'), out)
    print(json.dumps({'status': out['status'], 'estimate': estimate}, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    run()
