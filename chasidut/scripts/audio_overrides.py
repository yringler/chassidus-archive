"""Audio checks that write data/overrides/ (read by archive_ids.py `read_overrides`): the spoken language of rows that
have none (part A) and chasidut items that are copies of archive recordings (part B).

    python3 -I chasidut/scripts/audio_overrides.py plan                # A: sample plan + B: pairs -> raw/audio_overrides/
    VENV/bin/python -I chasidut/scripts/audio_overrides.py lid DIR     # A: fetch clips into DIR, language ID (faster-whisper)
    python3 -I chasidut/scripts/audio_overrides.py dups DIR            # B: fetch + compare envelopes (DIR: scratch)
    python3 -I chasidut/scripts/audio_overrides.py build               # write data/overrides/*.json from the caches

Caches (gitignored): raw/audio_overrides/lang_plan.json, lid.json, dup_pairs.json, dups.json. Audio fragments go to DIR,
outside the repository, and are untrusted: they are only decoded by ffmpeg to PCM. Downloads come from our own R2 copy
(data/r2 public_url), at most 2 requests a second per host (audio_check.HostRate) for B, one connection with 0.3 s
gaps for A. Findings and counts: docs/archive-ingest.md "Audio checks (2026-12-18)".

A. Spoken language (method `audio_check`).
  Population: canonical rows (not tier-A copies, not stub/deleted/no_audio) whose spoken_lang is empty or was set by
  audio_check. Decided per series (archive_ids series_key; rows with none are their own series).
  Sample (random.Random(SEED)): a series of 1-2 rows: every row; else one row from each half (by series_pos) and a
  reserve from the rest. Each sampled row: 4 clips of 30 s at 20, 40, 60, 80% of the file (16 kHz mono).
  Language ID: faster-whisper `small` (CTranslate2 int8, CPU), detect_language per clip; probabilities folded into
  he / yi / en (de and nl count as yi: whisper hears Yiddish as German or Dutch); a clip votes when its folded top
  language has p >= CLIP_P. A row is labelled when >= ROW_VOTES clips vote for one language and no clip votes for
  another; else undecided. Calibrated on 105 rows whose language the text or the archive copy states (doc).
  A series is decided when its labelled samples agree and there are >= min(2, rows) of them (the reserve is used when
  a sample is undecided); a series whose samples disagree, or with too few labels, goes to `owner_review`.
B. Duplicates (method `audio_check`).
  Pairs: R' Shlomo Kaplan's (59) canonical chasidut rows against his HM recordings that share a section, parsha, cal
  or piece sid (or the work when neither has one; or both farbrengens of one class year), length ratio 0.7-1.43
  (0.15-1.5 when either is a farbrengen); R' Zalman Gopin's (40) chasidut Shaar HaYichud rows against his otzer rows of
  the same section; c-49i/c-49j against HM 12022/12023 (2 Iyar 5773). One decoy per item (the same speaker's recording
  of another text nearest in length) measures chance.
  Compare: the archive file's whole loudness envelope (audio_check.envelope, 0.25 s frames) against 90 s windows of the
  chasidut file (classes: 5 at 0, 25, 45, 65% and the end; farbrengens: 11, every 10% and the end); each window's best
  Pearson r over every lag of the archive file and its offset (archive time - chasidut time).
  Verdict: same when >= 2 windows reach SAME and their offsets agree within OFFSET_AGREE s (a whole-file search makes
  one strong window by chance: decoys reach 0.72 with one window); unclear when one or more windows reach SAME but no two
  agree; else different (with a whole-file search a different recording's windows still reach 0.4-0.6, so the window
  scan's DIFF = 0.4 is not used here: no decoy and no Gopin pair had two windows above 0.6). An item that is the same as two or more HM parts (one chasidut file holding HM's split farbrengen) joins
  the part with most windows and lists every part.
"""
import json, os, random, subprocess, sys, statistics, time, urllib.parse
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
ROOT = os.path.dirname(PROJ)
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, 'otzer', 'scripts'))
import shards  # noqa: E402

SEED = 20261217
CACHE = os.path.join(PROJ, 'raw', 'audio_overrides')
OUT = os.path.join(PROJ, 'data', 'overrides')
MODEL = 'faster-whisper small (Systran/faster-whisper-small, CTranslate2 int8, CPU)'
CLIPS = (0.2, 0.4, 0.6, 0.8)
CLIP_S = 30
FOLD = {'he': 'he', 'yi': 'yi', 'en': 'en', 'de': 'yi', 'nl': 'yi'}
CLIP_P, ROW_VOTES = 0.5, 3
SAME, OFFSET_AGREE, WIN_S = 0.7, 300.0, 90.0
UA = 'Mozilla/5.0 (compatible; archive-catalog/1.0)'


def b36(n):
    s, o = '0123456789abcdefghijklmnopqrstuvwxyz', ''
    while True:
        n, r = divmod(n, 36)
        o = s[r] + o
        if not n:
            return o


def load(name):
    return shards.read_shards(os.path.join(PROJ, 'data', name))


def canon(r):
    return r['same_as_tier'] != 'A' and not set(r['quality']) & {'stub', 'deleted', 'no_audio', 'duplicate'}


def cache(name, default=None):
    p = os.path.join(CACHE, name)
    return json.load(open(p, encoding='utf-8')) if os.path.exists(p) else default


def save(name, obj):
    os.makedirs(CACHE, exist_ok=True)
    json.dump(obj, open(os.path.join(CACHE, name), 'w', encoding='utf-8'), ensure_ascii=False)


# ---------------------------------------------------------------- plan

def plan():
    ids = {r['key']: r for r in load('archive_ids')}
    r2 = {r['key']: r for r in load('r2')}
    rows = [r for r in ids.values() if canon(r) and r['spoken_lang_method'] in ('', 'audio_check')
            and r2.get(r['key'], {}).get('status') == 'ok']
    ser = defaultdict(list)
    for r in rows:
        ser[r['series_key'] or f"none:{r['unified_speaker_id']}:{r['key']}"].append(r)
    rng = random.Random(SEED)
    out = {}
    for s in sorted(ser):
        rs = sorted(ser[s], key=lambda r: (r['series_pos'] or 0, r['key']))
        ok = [r for r in rs if (r['duration_s'] or 0) >= 90]
        if len(ok) <= 2:
            pick, res = ok, []
        else:
            h = len(ok) // 2
            a, b = rng.choice(ok[:h]), rng.choice(ok[h:])
            pick, res = [a, b], [rng.choice([r for r in ok if r not in (a, b)])]
        out[s] = {'rows': [r['key'] for r in rs], 'sample': [r['key'] for r in pick], 'reserve': [r['key'] for r in res]}
    save('lang_plan.json', out)
    print('series', len(out), 'rows', len(rows))
    save('dup_pairs.json', dup_pairs(ids))


def dup_pairs(ids):
    recs = {r['rid']: r for r in shards.read_shards(os.path.join(ROOT, 'unified', 'data', 'recordings'))}
    rd = {r['rid']: r for r in shards.read_shards(os.path.join(ROOT, 'unified', 'data', 'recording_dates'))}

    def subj(r, ch):
        s = set(r['section']) | set(r['parsha']) | set(r['cal'])
        return s | set(r['piece']) if ch else (s | {r['piece_sid']} if r['piece_sid'] else s)
    pairs = []
    ch = [r for r in ids.values() if r['unified_speaker_id'] == 59 and canon(r)]
    hm = [r for r in recs.values() if r['speaker_id'] == 59 and r['src'] == 'hm' and r['duration_s']]
    for c in ch:
        cf = 'genre:farbrengen' in c['genre']
        for h in hm:
            hf = 'genre:farbrengen' in h['genre']
            sh = subj(c, True) & subj(h, False)
            if not sh and set(c['work']) & set(h['work']) and not (c['section'] or c['piece'] or c['parsha']) \
                    and not (h['section'] or h['piece_sid'] or h['parsha']):
                sh = {'work_only'}
            hy = rd.get(h['rid'], {}).get('taught_year')
            if cf and hf and c['taught_year'] and c['taught_year'] == hy:
                sh |= {'farb_year'}
            rel = h['duration_s'] / c['duration_s']
            if sh and ((0.15 <= rel <= 1.5) if cf or hf else (0.7 <= rel <= 1.43)):
                pairs.append({'set': 'kaplan', 'farb': cf or hf, 'key': c['key'], 'rid': h['rid'], 'ratio': round(rel, 3)})
    g = [r for r in ids.values() if r['unified_speaker_id'] == 40 and 'work:tanya/shaar_hayichud' in r['work'] and canon(r)]
    o = [r for r in recs.values() if r['speaker_id'] == 40 and 'work:tanya/shaar_hayichud' in r['work']]
    for c in g:
        for h in o:
            if set(c['section']) & set(h['section']) or not c['section'] or not h['section']:
                pairs.append({'set': 'gopin_sh', 'farb': False, 'key': c['key'], 'rid': h['rid'],
                              'ratio': round((h['duration_s'] or 0) / c['duration_s'], 3)})
    for k in (5526, 5527):
        for rid in (12022, 12023):
            pairs.append({'set': 'gopin_2iyar', 'farb': True, 'key': k, 'rid': rid, 'ratio': None})

    def decoys(name, pool):
        for k in sorted({p['key'] for p in pairs if p['set'] == name}):
            c, have = ids[k], {p['rid'] for p in pairs if p['key'] == k}
            cand = sorted((h for h in pool if h['rid'] not in have and not subj(h, False) & subj(c, True)
                           and not set(h['work']) & set(c['work']) and h['duration_s']),
                          key=lambda h: abs(h['duration_s'] - c['duration_s']))
            if cand:
                pairs.append({'set': name, 'role': 'decoy', 'farb': 'genre:farbrengen' in c['genre'], 'key': k,
                              'rid': cand[0]['rid'], 'ratio': round(cand[0]['duration_s'] / c['duration_s'], 3)})
    decoys('kaplan', hm)
    decoys('gopin_sh', [r for r in recs.values() if r['speaker_id'] == 40 and r['src'] == 'otzer'])
    for p in pairs:
        p.setdefault('role', 'candidate')
    print('pairs', Counter((p['set'], p['role']) for p in pairs))
    return pairs


# ---------------------------------------------------------------- A: clips and language ID

def fetch_range(url, a, b, path, gap=0.3, _last=[0.0]):
    for wait in (0, 5, 15, 45):
        time.sleep(max(wait, _last[0] + gap - time.time()))
        _last[0] = time.time()
        r = subprocess.run(['curl', '-sS', '-f', '-A', UA, '--max-time', '120', '-r', f'{a}-{b}', '-o', path, url],
                           capture_output=True)
        if r.returncode == 0 and os.path.getsize(path) > 1000:
            return True
    return False


def lid(clipdir):
    import numpy as np
    from faster_whisper import WhisperModel
    r2 = {r['key']: r for r in load('r2')}
    ids = {r['key']: r for r in load('archive_ids')}
    pl = cache('lang_plan.json')
    res = cache('lid.json', {})
    m = WhisperModel('small', device='cpu', compute_type='int8', cpu_threads=4)
    keys = [k for p in pl.values() for k in p['sample']] + [k for p in pl.values() for k in p['reserve']]
    os.makedirs(clipdir, exist_ok=True)
    for n, k in enumerate(keys):
        q, d = r2[k], r2[k].get('duration_s') or ids[k]['duration_s']
        for i, pos in enumerate(CLIPS, 1):
            cid = f'{k}_w{i}'
            if cid in res:
                continue
            bps = q['bytes'] / d
            a = int(max(0, d * pos - CLIP_S / 2) * bps)
            tmp = os.path.join(clipdir, cid + '.mp3')
            if not fetch_range(q['public_url'], a, int(min(q['bytes'] - 1, a + (CLIP_S + 2) * bps)), tmp):
                print('FAIL', cid, flush=True)
                continue
            p = subprocess.run(['ffmpeg', '-v', 'quiet', '-i', tmp, '-ac', '1', '-ar', '16000', '-t', str(CLIP_S),
                                '-f', 'f32le', '-'], capture_output=True)
            os.remove(tmp)
            x = np.frombuffer(p.stdout, dtype=np.float32)
            if len(x) < 16000 * 10:
                continue
            lang, prob, allp = m.detect_language(audio=x)
            res[cid] = {'top': [[l, round(v, 4)] for l, v in sorted(allp, key=lambda t: -t[1])[:5]],
                        'chunks': [[lang, round(prob, 3)]]}
        if n % 20 == 0:
            save('lid.json', res)
            print(n, len(keys), flush=True)
    save('lid.json', res)


def row_label(res, k):
    """(lang or None, votes, clips, why) for one sampled row."""
    votes, n, clips = Counter(), 0, []
    for i in range(1, len(CLIPS) + 1):
        r = res.get(f'{k}_w{i}')
        if not r:
            continue
        n += 1
        p = Counter()
        for l, q in r['top']:
            if l in FOLD:
                p[FOLD[l]] += q
        if p:
            l, q = p.most_common(1)[0]
            clips.append([l, round(q, 2)])
            if q >= CLIP_P:
                votes[l] += 1
    if not n:
        return None, 0, clips, 'no_clips'
    if len(votes) > 1:
        return None, 0, clips, 'clips_disagree'
    if votes and max(votes.values()) >= ROW_VOTES:
        l = votes.most_common(1)[0][0]
        return l, votes[l], clips, ''
    return None, 0, clips, 'too_few_confident_clips'


# ---------------------------------------------------------------- B: envelopes

def dups(workdir):
    import numpy as np
    import audio_check as A
    items, ov, recs, media, hm, head = A.load()
    r2 = {r['key']: r for r in load('r2')}
    pairs = cache('dup_pairs.json')
    res = cache('dups.json', {})
    envs = {}

    def full_env(rid):
        if rid in envs:
            return envs[rid]
        url, size, dur = A.rec_audio(recs[rid], media, hm, head)
        q = urllib.parse.quote(url, safe=':/%?=&~+')
        tmp = os.path.join(workdir, f'r{rid}.part')
        for wait in (0, 5, 15, 45):
            time.sleep(wait)
            A.HostRate.wait(q)
            r = subprocess.run(['curl', '-s', '-f', '-L', '--max-time', '900', '-A', UA, '-o', tmp, q], capture_output=True)
            if r.returncode == 0 and os.path.getsize(tmp) > 10000:
                break
        else:
            raise RuntimeError('fetch failed')
        data = open(tmp, 'rb').read()
        os.remove(tmp)
        envs[rid] = A.envelope(data)
        return envs[rid]

    def windows(key, farb):
        q = r2[key]
        d = q.get('duration_s') or items[key]['duration_s']
        fr = [i / 10 for i in range(10)] + [None] if farb else [0, 0.25, 0.45, 0.65, None]
        out, bps = [], q['bytes'] / d
        for f in fr:
            t = max(0.0, d - 30 - WIN_S) if f is None else (f * d if f else 5.0)
            A.HostRate.wait(q['public_url'])
            r = subprocess.run(['curl', '-s', '-f', '-A', UA, '-r', f'{int(t * bps)}-{int(min(q["bytes"] - 1, (t + WIN_S) * bps))}',
                                q['public_url']], capture_output=True)
            out.append((round(t, 1), A.envelope(r.stdout)))
        return out
    os.makedirs(workdir, exist_ok=True)
    sw = {}
    for p in pairs:
        pid = f"{p['key']}:{p['rid']}"
        if pid in res:
            continue
        try:
            sk = (p['key'], p['farb'])
            if sk not in sw:
                sw[sk] = windows(*sk)
            renv = full_env(p['rid'])
            w = []
            for t, x in sw[sk]:
                b = A.best_lag(x, renv) if len(x) >= 100 else None
                w.append({'t': t, 'score': None if b is None else round(b[0], 3),
                          'offset_s': None if b is None else round(b[1] * A.FRAME_S - t, 1)})
            res[pid] = {'windows': w, 'rec_env_s': round(len(renv) * A.FRAME_S, 1)}
        except Exception as e:  # not cached: retried on the next run
            print('ERR', pid, e, flush=True)
        if len(res) % 20 == 0:
            save('dups.json', res)
    save('dups.json', res)


def pair_verdict(w):
    good = [x for x in w if x['score'] is not None and x['score'] >= SAME]
    best = []
    for g in good:
        grp = [x for x in good if abs(x['offset_s'] - g['offset_s']) <= OFFSET_AGREE]
        if len(grp) > len(best):
            best = grp
    if len(best) >= 2:
        return 'same', best
    return ('unclear' if good else 'different'), best


# ---------------------------------------------------------------- build

def build():
    ids = {r['key']: r for r in load('archive_ids')}
    out = {}
    pl, lres = cache('lang_plan.json'), cache('lid.json', {})
    if pl:
        out['lang'] = build_lang(ids, pl, lres)
    pairs, dres = cache('dup_pairs.json'), cache('dups.json', {})
    if pairs:
        out['dups'] = build_dups(ids, pairs, dres)
    print(json.dumps(out, indent=1))


def build_lang(ids, pl, res):
    items, series, stats = {}, [], Counter()
    for s, p in pl.items():
        labels, samples = [], []
        for k in p['sample'] + p['reserve']:
            if k in p['reserve'] and len([x for x in labels if x]) >= min(2, len(p['rows'])):
                break
            l, v, clips, why = row_label(res, k)
            labels.append(l)
            samples.append({'id': f'c-{b36(k)}', 'lang': l, 'votes': f'{v}/{len(clips)}', 'clips': clips,
                            **({'why': why} if why else {})})
        got = [x for x in labels if x]
        need = min(2, len(p['rows']))
        e = {'series': s, 'speaker': ids[p['rows'][0]]['unified_speaker_id'], 'rows': len(p['rows']),
             'hours': round(sum(ids[k]['duration_s'] or 0 for k in p['rows']) / 3600, 1)}
        if got and len(set(got)) == 1 and len(got) >= need:
            lang = got[0]
            e.update(lang=lang, conf=round(statistics.mean(c[1] for sm in samples if sm['lang']
                                                           for c in sm['clips'] if c[0] == lang), 2))
            for k in p['rows']:
                items[str(k)] = {'lang': lang, 'method': 'audio_check', 'series': s}
            stats[('series', lang)] += 1
            stats[('rows', lang)] += len(p['rows'])
        else:
            e.update(lang=None, owner_review='samples_disagree' if len(set(got)) > 1 else
                     'too_few_labelled_samples' if p['sample'] else 'no_audio')
            stats[('series', 'owner_review')] += 1
            stats[('rows', 'owner_review')] += len(p['rows'])
        e['samples'] = samples
        series.append(e)
    # sharded (AGENTS.md: a lookup file stays under 40 KB): data/overrides/spoken_lang/ one row per item, and
    # data/overrides/spoken_lang_series/ one row per series (key = rank: owner-review series first, by hours).
    # The owner's own decisions go in data/overrides/spoken_lang.json (method owner_override), which wins.
    rows = [{'key': int(k), 'lang': v['lang'], 'method': v['method'], 'series': v['series']}
            for k, v in sorted(items.items(), key=lambda t: int(t[0]))]
    shards.write_shards(os.path.join(OUT, 'spoken_lang'), rows, 'key', built_by='scripts/audio_overrides.py build')
    ordered = sorted(series, key=lambda r: (r['lang'] is not None, -r['hours'], r['series']))
    srows = [{'key': i, **{f: r.get(f) for f in ('series', 'speaker', 'rows', 'hours', 'lang', 'conf', 'owner_review')},
              'samples': r['samples']} for i, r in enumerate(ordered, 1)]
    shards.write_shards(os.path.join(OUT, 'spoken_lang_series'), srows, 'key', built_by='scripts/audio_overrides.py build')
    return {f'{a}_{b}': v for (a, b), v in sorted(stats.items())}


def build_dups(ids, pairs, res):
    byk = defaultdict(list)
    dec = Counter()
    for p in pairs:
        r = res.get(f"{p['key']}:{p['rid']}")
        if not r:
            continue
        v, best = pair_verdict(r['windows'])
        if p['role'] == 'decoy':
            dec[v] += 1
            continue
        byk[(p['set'], p['key'])].append((v, p['rid'], best, len(r['windows'])))
    items, diff, unclear = {}, defaultdict(list), []
    for (s, k), L in sorted(byk.items(), key=lambda t: t[0][1]):
        same = [x for x in L if x[0] == 'same']
        if not same:
            (unclear.append(f'c-{b36(k)}') if any(x[0] == 'unclear' for x in L) else diff[s].append(f'c-{b36(k)}'))
            continue
        parts = sorted(({'rid': rid, 'r': round(sorted((x['score'] for x in b), reverse=True)[1], 3),
                         'offset_s': round(statistics.median(x['offset_s'] for x in b), 1), 'windows': f'{len(b)}/{n}'}
                        for _, rid, b, n in same), key=lambda x: (-int(x['windows'].split('/')[0]), -x['r']))
        e = {'rid': parts[0]['rid'], 'method': 'audio_check', 'r': parts[0]['r'], 'offset_s': parts[0]['offset_s'],
             'windows': parts[0]['windows'], 'check': s,
             'reason': ("one file holding HM's parts " + ' + '.join(str(x['rid']) for x in sorted(parts, key=lambda x: x['rid']))
                        + '; joins the part with most windows') if len(parts) > 1 else
             'same recording as the archive file; offset_s = archive time - chasidut time'}
        if len(parts) > 1:
            e['parts'] = parts
        items[str(k)] = e
    about = ('chasidut items that are the same recording as an archive recording, by audio; read by '
             'scripts/archive_ids.py read_overrides (rid: a tier-A copy, the archive recording stays canonical). r = '
             'second-best agreeing window Pearson r of loudness envelopes (same: two windows >= 0.7 agreeing on the '
             'offset within 300 s; unclear: one window >= 0.7; else different); offset_s = median archive time minus chasidut time (+ = the archive '
             'copy has more before, e.g. the HM intro); windows = agreeing / searched. Rule: scripts/audio_overrides.py; '
             'counts: docs/archive-ingest.md "Audio checks (2026-12-18)".')
    lines = ['{', '"about":' + json.dumps(about) + ',', '"items":{',
             ',\n'.join(f'"{k}":' + json.dumps(v, ensure_ascii=False) for k, v in items.items()), '},',
             '"checked_different":' + json.dumps(dict(diff)) + ',', '"unclear":' + json.dumps(unclear) + ',',
             '"decoys":' + json.dumps(dict(dec)), '}']
    write(os.path.join(OUT, 'duplicates.json'), '\n'.join(lines) + '\n')
    return {'same': Counter(e['check'] for e in items.values()), 'different': {s: len(v) for s, v in diff.items()},
            'unclear': len(unclear), 'decoys': dict(dec)}


def write(path, txt):
    json.loads(txt)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(txt)


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'build'
    if cmd == 'plan':
        plan()
    elif cmd == 'lid':
        lid(sys.argv[2])
    elif cmd == 'dups':
        dups(sys.argv[2])
    else:
        build()
