"""Build zichronos/data/ from the captures in zichronos/raw/ (see raw/README.md). Stdlib only.

    python3 -I zichronos/scripts/build.py

Writes five sharded JSONL datasets (recordings, installments, subjects, subject_refs, archive_ids), summary.json
and sync_state.json (the capture it read, added to the list of captures).
Columns are defined in data/README.md. Every text-derived field comes from scripts/rules.py and has a *_method column.
Deterministic: the same captures give byte-identical output.
"""
import hashlib, json, os, re, sys
from collections import Counter, OrderedDict

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
RAW = os.path.join(PROJ, 'raw')
DATA = os.path.join(PROJ, 'data')
sys.path.insert(0, os.path.join(os.path.dirname(PROJ), 'otzer', 'scripts'))
sys.path.insert(0, HERE)
import rules as R  # noqa: E402
sys.path.insert(0, os.path.join(os.path.dirname(PROJ), 'transcripts', 'scripts'))
import lang_apply as LA  # noqa: E402  (the audio's spoken language, one rule for every build)
import shards  # noqa: E402

SITE = 'https://zichronos.app'
SPEAKER = 'Rabbi Michoel A. Seligson'
REBBE = 'The Lubavitcher Rebbe'
AT_TOLERANCE = 20      # seconds; see docs/derived-fields.md
LONG = 15 * 60          # app.js LONG: a recording this long counts as a full recording
ROUTE = re.compile(r'^(\d+(?:-he)?)(?:-(\d+))?$')   # app.js: /(\d+(?:-he)?)(?:-(\d+))?


def hash_key(s):
    """40-bit key: int(sha1(utf-8 s)[:10], 16), the rule of unified/scripts/ids.py and drive-sync/scripts/tables.py."""
    return int(hashlib.sha1(s.encode('utf-8')).hexdigest()[:10], 16)


def load(name):
    with open(os.path.join(RAW, name), encoding='utf-8') as f:
        return json.load(f)


def capture_time():
    """UTC time of the last 200 capture of episodes.json, from raw/manifest.jsonl."""
    last = ''
    with open(os.path.join(RAW, 'manifest.jsonl'), encoding='utf-8') as f:
        for line in f:
            e = json.loads(line)
            if e.get('path') == 'episodes.json' and e.get('status') == 200:
                last = e['fetched']
    return last


def capture_date():
    return capture_time()[:10]


def record_capture():
    """data/sync_state.json, the scrape point (INGESTING.md §7): the capture this build read."""
    shards.record_capture(
        os.path.join(DATA, 'sync_state.json'),
        {'captured': capture_time(), 'kind': 'full',
         'what': 'C1 site files (episodes.json, subjects.json: the whole catalog) and C2 a HEAD of every audio file',
         'source': 'raw/manifest.jsonl fetched of the last 200 episodes.json'},
        project='zichronos', site=SITE,
        resync='full recapture only: fetch.py all (5 requests, then 916 HEADs, about 50 minutes), then build.py; '
               'raw/README.md',
        written_by='zichronos/scripts/build.py (record_capture in otzer/scripts/shards.py); captures before '
                   '2026-12-20 were added by hand from the evidence in their `source`')


def is_full(e):
    return bool(e.get('parts') or e['dur'] >= LONG)


def listing(e):
    """Where the site lists a recording (app.js load()): pieces and twins are not listed on their own."""
    if e.get('in'):
        return 'in_full'
    if 'same' in e:
        return 'same_as'
    if e.get('lang') == 'he':
        return 'hebrew'
    return 'full' if is_full(e) else 'short'


def unified_ids():
    """The committed unified subjects and speaker ids (unified/data/), which the archive-id columns must name:
    (set of sids, set of speaker ids, the exact-name index of rules.exact_index)."""
    root = os.path.dirname(PROJ)
    subjects = shards.read_shards(os.path.join(root, 'unified', 'data', 'subjects'))
    sids = {r['sid'] for r in subjects}
    speakers = {r['speaker_id'] for r in shards.read_shards(os.path.join(root, 'unified', 'data', 'speakers'))}
    return sids, speakers, R.exact_index(subjects)


def build():
    eps = load('episodes.json')
    known_sids, known_speakers, exact = unified_ids()
    assert set(R.UNIFIED_SPEAKERS.values()) <= known_speakers, 'UNIFIED_SPEAKERS names a speaker unified does not have'
    assert R.REBBE_VOICE_GENRE in known_sids and R.STORY_GENRE in known_sids
    subs = load('subjects.json')
    heads = load('audio_head.json') if os.path.exists(os.path.join(RAW, 'audio_head.json')) else {}
    for e in eps:
        e['id'] = str(e['id'])
    ids = [e['id'] for e in eps]
    assert len(set(ids)) == len(ids), 'duplicate ids'
    by_num = {}
    for e in eps:                       # app.js: the first recording with a number owns it
        if e.get('n') and e['n'] not in by_num:
            by_num[e['n']] = e
    n_count = Counter(e.get('n') for e in eps if e.get('n'))

    # ---- subjects and their references
    subj_rows, ref_rows, subj_of, subj_ids = [], [], {}, {}
    for i, s in enumerate(subs, 1):
        name = s['s']
        skey = hash_key('subject:' + name)
        p = R.parse_subject(name)
        cal_sids, cal_method = R.subject_cal(name, p)
        year_sids = R.subject_years(p)
        t_sids, t_spk, t_method = R.topic_ids(name, p['kind'], exact)
        missing = [x for x in cal_sids + year_sids + t_sids if x not in known_sids]
        assert not missing, f'subject {name}: {missing} are not unified subjects'
        assert set(t_spk) <= known_speakers, f'subject {name}: {t_spk} are not unified speakers'
        subj_ids[skey] = (cal_sids, year_sids, t_sids, t_spk)
        rec_ids = []
        for pos, (n, label) in enumerate(s['r'], 1):
            tgt = by_num.get(n)
            rid = tgt['id'] if tgt else ''
            if rid and rid not in rec_ids:
                rec_ids.append(rid)
            if rid:
                subj_of.setdefault(rid, [])
                if skey not in subj_of[rid]:
                    subj_of[rid].append(skey)
            ref_rows.append(OrderedDict([
                ('key', hash_key(f'subject:{name}#{pos}')), ('subject_key', skey), ('subject_no', i), ('pos', pos),
                ('n', n), ('label', label), ('recording_id', rid), ('n_matches', n_count.get(n, 0)),
                ('label_parts', R.label_parts(label)), ('label_minutes', R.label_minutes(label)),
                ('label_heb_years', R.heb_years_in(label)), ('label_method', 'derived_label_regex'),
            ]))
        mk = p['month_key']
        subj_rows.append(OrderedDict([
            ('key', skey), ('subject_no', i), ('name', name), ('kind', p['kind']),
            ('month_key', mk or ''), ('month_name', R.MONTH_NAMES.get(mk, '')), ('month_order', R.MONTH_ORDER.get(mk)),
            ('day', p['day']), ('end_month_key', p['end_month_key'] or ''), ('end_day', p['end_day']),
            ('heb_year', p['heb_year']), ('heb_year_end', p['heb_year_end']),
            ('calendar_method', ('derived_' + p['calendar_method']) if p['calendar_method'] else ''),
            ('ref_count', len(s['r'])), ('recording_ids', rec_ids),
            ('cal_sids', cal_sids), ('cal_sids_method', cal_method),
            ('year_sids', year_sids), ('year_sids_method', 'derived_year_number' if year_sids else ''),
            ('topic_sids', t_sids), ('topic_speaker_ids', t_spk), ('topic_sids_method', t_method),
        ]))

    # ---- recordings
    rec_rows, inst_rows, arch_rows = [], [], []
    # Which installment of its full recording each piece is: the installment starting at the piece's `at`
    # (exact), else the nearest start within AT_TOLERANCE seconds. See docs/derived-fields.md.
    piece_of = {}                       # piece id -> (full id, installment i, method)
    for e in eps:
        tgt = by_num.get(e['in']) if e.get('in') else None
        if not tgt or tgt['id'] == e['id'] or not tgt.get('topics') or e.get('at') is None:
            continue
        starts = [(abs(t['at'] - e['at']), i) for i, t in enumerate(tgt['topics'], 1)]
        d, i = min(starts)
        if d == 0:
            piece_of[e['id']] = (tgt['id'], i, 'derived_exact_at')
        elif d <= AT_TOLERANCE:
            piece_of[e['id']] = (tgt['id'], i, 'derived_nearest_at')
    pieces = {}                         # (full id, i) -> [(piece id, method)]
    for pid, (fid, i, m) in piece_of.items():
        pieces.setdefault((fid, i), []).append((pid, m))
    for order, e in enumerate(eps, 1):
        n = e.get('n') or ''
        mk, dord, ymethod = R.year_place(e['title'], e.get('month'), e.get('day'))
        route = ROUTE.match(n) if n else None
        opens = by_num.get(route.group(1)) if route else None
        h = heads.get(e['id']) or {}
        same = e.get('same')
        in_t = by_num.get(e['in']) if e.get('in') else None
        same_t = by_num.get(same) if same else None
        speaker = REBBE if e.get('voice') == 'rebbe' else SPEAKER
        ycal = R.year_cal_sid(mk, dord, known_sids)
        skeys = subj_of.get(e['id'], [])
        s_cal = list(dict.fromkeys(x for k in skeys for x in subj_ids[k][0]))
        s_year = list(dict.fromkeys(x for k in skeys for x in subj_ids[k][1]))
        s_topic = list(dict.fromkeys(x for k in skeys for x in subj_ids[k][2]))
        s_spk = list(dict.fromkeys(x for k in skeys for x in subj_ids[k][3]))
        g_sids, g_method = R.genre_ids(e.get('voice'))
        rec_rows.append(OrderedDict([
            ('key', hash_key(e['id'])), ('id', e['id']), ('n', n), ('title', e['title']), ('desc', e.get('desc', '')),
            ('speaker', speaker), ('voice', e.get('voice', '')),
            ('lang', e.get('lang') or 'en'), ('lang_method', 'source' if e.get('lang') else 'default_en'),
            ('listing', listing(e)), ('is_full', is_full(e)),
            ('page_url', f'{SITE}/{n}' if n else ''), ('page_opens_id', opens['id'] if opens else ''),
            ('page_part', int(route.group(2)) if route and route.group(2) else None),
            ('dur_sec', e['dur']), ('audio_url', e['url']), ('audio_host', e['url'].split('/')[2]),
            ('audio_bytes', h.get('bytes')), ('audio_content_type', h.get('content_type', '')),
            ('audio_head_ok', h.get('ok')),
            ('spotify_url', e.get('link', '')), ('feed_date', e.get('date', '')),
            ('parts', e.get('parts')), ('installments', len(e.get('topics') or [])),
            ('in_n', e.get('in', '')), ('in_id', in_t['id'] if in_t else ''), ('at_sec', e.get('at')),
            ('in_installment', piece_of[e['id']][1] if e['id'] in piece_of else None),
            ('in_installment_method', piece_of[e['id']][2] if e['id'] in piece_of else ''),
            ('same_n', same or ''), ('same_id', same_t['id'] if same_t else ''),
            ('shelf', e.get('shelf', '')), ('shelf_group', e.get('group', '')), ('shelf_order', e.get('order')),
            ('cover', e.get('cover', '')), ('cover_sub', e.get('coverSub', '')),
            ('year_month_key', mk or ''), ('year_month_name', R.MONTH_NAMES.get(mk, '')),
            ('year_month_order', R.MONTH_ORDER.get(mk)),
            ('year_day', dord if dord and 1 <= dord <= 30 else None), ('year_day_order', dord),
            ('year_method', {'source': 'source', 'title_rule': 'derived_title_site_rule'}.get(ymethod, '')),
            ('title_heb_years', R.heb_years_in(e['title'])), ('title_greg_years', R.greg_years_in(e['title'])),
            ('title_years_method', 'derived_title_regex'),
            ('subject_keys', skeys), ('feed_order', order),
        ]))
        # The archive's ids for this recording (a table of its own: recordings/ lines are near the 2,000-character cap)
        arch_rows.append(OrderedDict([
            ('key', hash_key(e['id'])), ('id', e['id']),
            ('unified_speaker_id', R.UNIFIED_SPEAKERS[speaker]), ('unified_speaker_method', 'hand_table'),
            ('year_cal_sid', ycal), ('year_cal_method', 'derived_calendar_key' if ycal else ''),
            ('subject_cal_sids', s_cal), ('subject_year_sids', s_year),
            ('genre_sids', g_sids), ('genre_method', g_method),
            ('subject_topic_sids', s_topic), ('subject_speaker_ids', s_spk),
        ]))
        topics = e.get('topics') or []
        for i, t in enumerate(topics, 1):
            end = topics[i]['at'] if i < len(topics) else e['dur']
            got = sorted(pieces.get((e['id'], i), []))
            pid = [p for p, _ in got]
            inst_rows.append(OrderedDict([
                ('key', hash_key(f"{e['id']}#{i}")), ('recording_id', e['id']), ('i', i), ('of', len(topics)),
                ('title', t['t']), ('at_sec', t['at']), ('end_sec', end), ('dur_sec', end - t['at']),
                ('piece_ids', pid),
                ('piece_method', ('derived_exact_at' if all(m == 'derived_exact_at' for _, m in got) else 'derived_nearest_at') if got else ''),
            ]))

    # the spoken language heard in the audio (transcripts/data/lang/, source `zi`): it wins over the source's `lang`
    # and the English default (transcripts/scripts/lang_apply.py), which are kept in archive_ids/ `lang_catalog`
    # (recordings/ lines are at the cap)
    print('language from the audio:', dict(LA.apply_rows(rec_rows, 'zi', field='lang', empty='')))
    trace = {r['key']: [(c, r.pop(c)) for c in ('lang_catalog', 'lang_catalog_method', 'lang_held')] for r in rec_rows}
    for a in arch_rows:
        a.update(trace[a['key']])
    for rows in (rec_rows, inst_rows, subj_rows, ref_rows, arch_rows):
        rows.sort(key=lambda r: r['key'])
        assert len({r['key'] for r in rows}) == len(rows), 'hash key collision'
    by = 'zichronos/scripts/build.py'
    shards.write_shards(os.path.join(DATA, 'recordings'), rec_rows, 'key', shard_rows=100, built_by=by)
    shards.write_shards(os.path.join(DATA, 'installments'), inst_rows, 'key', built_by=by)
    shards.write_shards(os.path.join(DATA, 'subjects'), subj_rows, 'key', built_by=by)
    shards.write_shards(os.path.join(DATA, 'subject_refs'), ref_rows, 'key', built_by=by)
    shards.write_shards(os.path.join(DATA, 'archive_ids'), arch_rows, 'key', built_by=by)
    shards.write_small_json(os.path.join(DATA, 'summary.json'), summary(eps, rec_rows, inst_rows, subj_rows, ref_rows, arch_rows))
    record_capture()


def summary(eps, recs, insts, subjs, refs, arch):
    hrs = lambda rows: round(sum(r['dur_sec'] for r in rows) / 3600, 1)
    listed = [r for r in recs if r['listing'] in ('full', 'short', 'hebrew')]
    listed_ids = {r['id'] for r in listed}
    nums = sorted({int(m.group()) for r in recs if r['n'] for m in [re.match(r'\d+', r['n'])] if m})
    dated = sorted(r['feed_date'] for r in recs if r['feed_date'])
    heads = [r for r in recs if r['audio_head_ok'] is not None]
    return OrderedDict([
        ('captured', capture_date()),
        ('recordings', len(recs)),
        ('by_listing', dict(sorted(Counter(r['listing'] for r in recs).items()))),
        ('hours_all', hrs(recs)), ('hours_listed', hrs(listed)),
        ('hours_by_listing', {k: hrs([r for r in recs if r['listing'] == k]) for k in sorted({r['listing'] for r in recs})}),
        ('with_n', sum(1 for r in recs if r['n'])), ('distinct_n', len({r['n'] for r in recs if r['n']})),
        ('distinct_base_numbers', len(nums)), ('highest_number', nums[-1] if nums else None),
        ('by_lang', dict(sorted(Counter(r['lang'] for r in recs).items()))),
        ('by_speaker', dict(sorted(Counter(r['speaker'] for r in recs).items()))),
        ('by_audio_host', dict(sorted(Counter(r['audio_host'] for r in recs).items()))),
        ('with_parts', sum(1 for r in recs if r['parts'])), ('with_installments', sum(1 for r in recs if r['installments'])),
        ('installments', len(insts)), ('installments_with_piece', sum(1 for t in insts if t['piece_ids'])),
        ('pieces_in_full', sum(1 for r in recs if r['in_id'])),
        ('pieces_by_installment_method', dict(sorted(Counter(r['in_installment_method'] or 'none' for r in recs if r['in_id']).items()))),
        ('with_feed_date', len(dated)), ('feed_date_range', [dated[0], dated[-1]] if dated else []),
        ('year_method', dict(sorted(Counter(r['year_method'] or 'none' for r in recs).items()))),
        ('listed_by_month', {k: sum(1 for r in listed if r['year_month_key'] == k) for k in R.MONTH_KEYS}),
        ('listed_no_month', sum(1 for r in listed if not r['year_month_key'])),
        ('with_title_heb_year', sum(1 for r in recs if r['title_heb_years'])),
        ('audio_head', {'probed': len(heads), 'ok': sum(1 for r in heads if r['audio_head_ok']),
                        'bytes': sum(r['audio_bytes'] or 0 for r in heads)}),
        ('subjects', len(subjs)), ('subjects_by_kind', dict(sorted(Counter(s['kind'] for s in subjs).items()))),
        ('subject_refs', len(refs)), ('subject_refs_resolved', sum(1 for r in refs if r['recording_id'])),
        ('recordings_in_a_subject', len({r['recording_id'] for r in refs if r['recording_id']})),
        ('subjects_with_cal_sids', dict(sorted(Counter(s['cal_sids_method'] or 'none' for s in subjs).items()))),
        ('subjects_with_year_sids', sum(1 for s in subjs if s['year_sids'])),
        ('topic_subjects_by_method', dict(sorted(Counter(s['topic_sids_method'] or 'none' for s in subjs if s['kind'] == 'topic').items()))),
        ('topic_subjects_with_ids', sum(1 for s in subjs if s['topic_sids'] or s['topic_speaker_ids'])),
        ('topic_sids_by_facet', dict(sorted(Counter(x.split(':')[0] for s in subjs for x in s['topic_sids']).items()))),
        ('with_year_cal_sid', sum(1 for r in arch if r['year_cal_sid'])),
        ('with_subject_cal_sids', sum(1 for r in arch if r['subject_cal_sids'])),
        ('with_any_cal_sid', sum(1 for r in arch if r['year_cal_sid'] or r['subject_cal_sids'])),
        ('listed_with_any_cal_sid', sum(1 for r in arch if r['id'] in listed_ids and (r['year_cal_sid'] or r['subject_cal_sids']))),
        ('with_subject_year_sids', sum(1 for r in arch if r['subject_year_sids'])),
        ('with_genre_sids', sum(1 for r in arch if r['genre_sids'])),
        ('by_genre_method', dict(sorted(Counter(r['genre_method'] for r in arch).items()))),
        ('with_subject_topic_sids', sum(1 for r in arch if r['subject_topic_sids'])),
        ('listed_with_subject_topic_sids', sum(1 for r in arch if r['id'] in listed_ids and r['subject_topic_sids'])),
        ('with_subject_speaker_ids', sum(1 for r in arch if r['subject_speaker_ids'])),
        ('by_unified_speaker', {str(k): v for k, v in sorted(Counter(r['unified_speaker_id'] for r in arch).items())}),
    ])


if __name__ == '__main__':
    build()
    print(open(os.path.join(DATA, 'summary.json'), encoding='utf-8').read())
