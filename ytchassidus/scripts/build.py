"""raw/ -> data/ for ytchassidus (see data/README.md).

  python3 -I ytchassidus/scripts/build.py
"""
import collections, datetime, glob, gzip, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
MONO = os.path.dirname(ROOT)
RAW, DATA = os.path.join(ROOT, 'raw'), os.path.join(ROOT, 'data')
sys.path.insert(0, HERE)
import shards, rules  # noqa: E402

BUILT_BY = 'ytchassidus/scripts/build.py'


def load_gz(p):
    with gzip.open(p, 'rt', encoding='utf-8') as f:
        return json.load(f)


def read_jsonl_dir(d):
    out = []
    for m in sorted(glob.glob(os.path.join(d, 'ids-*.jsonl'))):
        with open(m, encoding='utf-8') as f:
            out += [json.loads(l) for l in f if l.strip()]
    return out


def baseline_keys():
    """video_id -> n from the committed items (keys are stable across rebuilds and resyncs)."""
    d = os.path.join(DATA, 'items')
    if not os.path.exists(os.path.join(d, 'manifest.json')):
        return {}
    return {r['video_id']: r['n'] for r in read_jsonl_dir(d)}


def day(ts):
    return datetime.datetime.fromtimestamp(ts, datetime.timezone.utc).strftime('%Y-%m-%d') if ts else None


def build():
    vids = load_gz(os.path.join(RAW, 'tabs', 'videos.json.gz'))
    streams = load_gz(os.path.join(RAW, 'tabs', 'streams.json.gz'))
    captured = vids['_captured']
    entries = list(vids['entries'])
    on_videos = {e['id'] for e in entries}
    entries += [e for e in streams['entries'] if e['id'] not in on_videos]
    stream_ids = {e['id'] for e in streams['entries']}

    pl_tab = os.path.join(RAW, 'tabs', 'playlists.json.gz')
    playlists, member = [], collections.defaultdict(list)
    if os.path.exists(pl_tab):
        tab = load_gz(pl_tab)
        for order, pe in enumerate(tab['entries'], 1):
            p = os.path.join(RAW, 'playlists', pe['id'] + '.json.gz')
            d = load_gz(p) if os.path.exists(p) else None
            ids = [e['id'] for e in (d or {}).get('entries') or [] if e and e.get('id')]
            for pos, vid in enumerate(ids, 1):
                member[vid].append([pe['id'], pos])
            playlists.append({'playlist_id': pe['id'], 'title': (d or pe).get('title') or pe.get('title'),
                              'tab_order': order, 'videos': len(ids) if d else None,
                              'captured': d is not None, 'video_ids': ids})

    variants = rules.speaker_variants(read_jsonl_dir(os.path.join(MONO, 'unified', 'data', 'speakers')))

    base = baseline_keys()
    nxt = max(base.values(), default=0)
    # listing order is newest first: oldest gets the smallest new key
    rows = []
    for e in reversed(entries):
        vid = e['id']
        if vid in base:
            n = base[vid]
        else:
            nxt += 1
            n = nxt
        sid, named = rules.speaker_from_text(e.get('title') or '', variants)
        nsid = rules.new_speaker_from_text(e.get('title') or '', variants)
        rows.append({
            'n': n, 'video_id': vid, 'title': (e.get('title') or '').strip(),
            'duration_s': e.get('duration'), 'views': e.get('view_count'),
            'upload_date': day(e.get('timestamp')),
            'upload_date_method': 'listing_relative' if e.get('timestamp') else None,
            'tab': 'streams' if vid in stream_ids and vid not in on_videos else 'videos',
            'live_status': e.get('live_status'),
            'speaker_id': sid, 'speaker_method': 'title_rule' if sid else None,
            'speakers_named': named if len(named) > 1 else None,
            'new_speaker': nsid, 'new_speaker_method': 'title_rule' if nsid else None,
            'playlists': member.get(vid) or None,
        })
    rows.sort(key=lambda r: r['n'])
    shards.write_shards(os.path.join(DATA, 'items'), rows, 'n', built_by=BUILT_BY)

    by_new = collections.defaultdict(list)
    for r in rows:
        if r['new_speaker']:
            by_new[r['new_speaker']].append(r)
    hours = lambda rs: round(sum(r['duration_s'] or 0 for r in rs) / 3600, 1)
    new_sp = []
    for s in rules.new_speakers_table():
        rs = by_new.get(s['new_speaker'], [])
        dates = sorted(r['upload_date'] for r in rs if r['upload_date'])
        new_sp.append({**s, 'items': len(rs), 'hours': hours(rs),
                       'first_upload': dates[0] if dates else None, 'last_upload': dates[-1] if dates else None})
    shards.write_small_json(os.path.join(DATA, 'new_speakers.json'), new_sp)

    if playlists:
        idx = {r['video_id']: r['n'] for r in rows}
        prow = []
        for i, p in enumerate(playlists, 1):
            ns = [idx.get(v) for v in p['video_ids']]
            prow.append({'pn': i, 'playlist_id': p['playlist_id'], 'title': p['title'], 'tab_order': p['tab_order'],
                         'videos': p['videos'], 'captured': p['captured'],
                         'items': [x for x in ns if x is not None],
                         'not_on_videos_tab': [v for v, x in zip(p['video_ids'], ns) if x is None] or None})
        shards.write_shards(os.path.join(DATA, 'playlists'), prow, 'pn', shard_rows=50, built_by=BUILT_BY)

    hrs = lambda rs: round(sum(r['duration_s'] or 0 for r in rs) / 3600, 1)
    by_sp = collections.defaultdict(list)
    for r in rows:
        by_sp[r['speaker_id']].append(r)
    sp_names = {s['speaker_id']: s['name_he'] for s in read_jsonl_dir(os.path.join(MONO, 'unified', 'data', 'speakers'))}
    by_year = collections.defaultdict(list)
    for r in rows:
        by_year[(r['upload_date'] or '????')[:4]].append(r)
    summ = {
        'captured': captured, 'items': len(rows), 'hours': hrs(rows),
        'streams_tab_only': sum(r['tab'] == 'streams' for r in rows),
        'with_speaker': sum(r['speaker_id'] is not None for r in rows),
        'hours_with_speaker': hrs([r for r in rows if r['speaker_id']]),
        'ambiguous_speaker': sum(r['speakers_named'] is not None for r in rows),
        'playlists': len(playlists), 'playlists_captured': sum(p['captured'] for p in playlists),
        'items_in_a_playlist': sum(r['playlists'] is not None for r in rows),
        'by_upload_year': {y: {'items': len(v), 'hours': hrs(v)} for y, v in sorted(by_year.items())},
        'by_speaker': [{'speaker_id': k, 'name_he': sp_names.get(k), 'items': len(v), 'hours': hrs(v)}
                       for k, v in sorted(by_sp.items(), key=lambda kv: -hrs(kv[1]))],
    }
    shards.write_small_json(os.path.join(DATA, 'summary.json'), summ)
    print(json.dumps({k: v for k, v in summ.items() if k not in ('by_speaker', 'by_upload_year')}, ensure_ascii=False))
    for s in summ['by_speaker'][:25]:
        print(s)


if __name__ == '__main__':
    build()
