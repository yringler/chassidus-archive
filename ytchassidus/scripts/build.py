"""Captures + committed data -> data/ for ytchassidus (see data/README.md and docs/resync.md).

  python3 -I ytchassidus/scripts/build.py            # full: a whole listing capture in raw/tabs + raw/playlists (C1, C2)
  python3 -I ytchassidus/scripts/build.py update     # resync: the committed data + raw/update/ (fetch.py update)
  (`--project NAME`: another channel, NAME/data/youtube/; no speakers are derived there. yt_project.py)
  python3 -I ytchassidus/scripts/build.py meta       # no new listing: the committed data + raw/yt_meta (C4)

Every mode starts from the committed data (data/items, playlists, playlist_extra, descriptions, chapters,
audio_pass), so a fresh clone with an empty raw/ can resync, and nothing the committed data holds is lost because a
raw capture is missing. Rules (merge(), tests in scripts/test_build.py):

  Listing (full or update). A video on the Videos or Live tab: title, duration, views, live status and tab from the
    listing; status live, last_seen = this capture. A committed video on neither tab: status removed, removed_seen =
    the first capture that missed it (its other fields stay as last seen; its R2 copy stays). A new video: the next
    n (oldest first), first_seen = this capture, upload_date from the listing's relative date at this capture.
    If the tabs list more than MAX_MISSING fewer videos than the committed live ones, the build stops: a broken
    crawl or a site change, not removals.
  Playlists. A playlist whose listing this capture read gets its membership (items.playlists) and its entries that
    are not channel videos (playlist_extra) from it; any other playlist keeps its committed ones. A committed
    playlist missing from the Playlists tab: status removed, no membership. pn is stable (new playlists get the next
    numbers in tab order); tab_order is the order on this capture's tab.
  Speakers are derived again for every row (derive()): an edited title or a playlist change can move the speaker.
  Watch page (C4, raw/yt_meta/<id>.json.gz, from the audio pass or meta_pass.py): upload_date (method watch_page),
    upload_ts, likes, comments, live_status, yt_language, caption_langs, chapters, the description (rules.strip_donation)
    and meta_seen; a video with no file keeps its committed values. A video with no watch-page file but an exact
    date from the audio pass (audio_pass.yt_upload_date, the same yt-dlp call) gets that date, method watch_page.
"""
import collections, datetime, glob, gzip, json, os, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import yt_project  # noqa: E402
P = yt_project.take(sys.argv) if __name__ == '__main__' else yt_project.Project()
ROOT, MONO, RAW, DATA = P.root, yt_project.MONO, P.raw, P.data
UPDATE = os.path.join(RAW, 'update')
META_DIR = os.path.join(RAW, 'yt_meta')
import shards, rules  # noqa: E402
import ingest_rules  # noqa: E402  (TitleSpeakers: names in a spelling rules.py does not know, and in descriptions)

BUILT_BY = 'ytchassidus/scripts/build.py'
CHANNEL = P.channel
FIRST_CAPTURE = P.first_capture   # the first full capture: first_seen of every video it listed
MAX_MISSING = 300
ITEM_COLS = ['n', 'video_id', 'title', 'duration_s', 'views', 'likes', 'comments', 'upload_date',
             'upload_date_method', 'upload_ts', 'tab', 'live_status', 'status', 'first_seen', 'last_seen',
             'removed_seen', 'speaker_id', 'speaker_method', 'speakers_named', 'new_speaker', 'new_speaker_method',
             'co_speakers', 'co_new_speakers', 'playlists', 'meta_seen', 'yt_language', 'caption_langs', 'chapters', 'has_description']
DESC_PART = 1700   # characters of description text per row at most (lines stay under 2,000 with escapes)


def load_gz(p):
    with gzip.open(p, 'rt', encoding='utf-8') as f:
        return json.load(f)


def committed(name):
    d = os.path.join(DATA, name)
    return shards.read_shards(d) if os.path.exists(os.path.join(d, 'manifest.json')) else []


def read_jsonl_dir(d):
    out = []
    for m in sorted(glob.glob(os.path.join(d, 'ids-*.jsonl'))):
        with open(m, encoding='utf-8') as f:
            out += [json.loads(l) for l in f if l.strip()]
    return out


def day(ts):
    return datetime.datetime.fromtimestamp(ts, datetime.timezone.utc).strftime('%Y-%m-%d') if ts else None


def load_capture(d, kind):
    """A listing capture (raw/ for a full one, raw/update/ for a resync) -> dict, or exit if it is not there."""
    vp = os.path.join(d, 'tabs', 'videos.json.gz')
    if not os.path.exists(vp):
        sys.exit(f'no listing capture in {d}: run fetch.py {"all" if kind == "full" else "update"} first')
    vids = load_gz(vp)
    sp = os.path.join(d, 'tabs', 'streams.json.gz')
    hp = os.path.join(d, 'tabs', 'shorts.json.gz')
    pp = os.path.join(d, 'tabs', 'playlists.json.gz')
    pl_tab = [{'id': e['id'], 'title': e.get('title')} for e in load_gz(pp)['entries'] if e and e.get('id')] \
        if os.path.exists(pp) else None
    fetched = {}
    for e in pl_tab or []:
        p = os.path.join(d, 'playlists', e['id'] + '.json.gz')
        if os.path.exists(p):
            pd = load_gz(p)
            fetched[e['id']] = {'title': pd.get('title'),
                                'ids': [x['id'] for x in pd.get('entries') or [] if x and x.get('id')]}
    return {'kind': kind, 'captured': vids['_captured'], 'videos': [e for e in vids['entries'] if e and e.get('id')],
            'shorts': [e for e in (load_gz(hp)['entries'] if os.path.exists(hp) else []) if e and e.get('id')],
            'streams': [e for e in (load_gz(sp)['entries'] if os.path.exists(sp) else []) if e and e.get('id')],
            'pl_tab': pl_tab, 'fetched': fetched}


def merge(base, base_pls, base_extra, cap):
    """Committed items / playlists / playlist_extra + a listing capture -> (rows, playlists, extras, sync record).
    rows carry every ITEM_COLS field except the speaker fields, which derive() fills. cap None: no listing."""
    rows = {r['n']: {c: r.get(c) for c in ITEM_COLS} for r in base}
    for r in rows.values():   # committed before the history columns existed (the first capture)
        r['status'] = r['status'] or 'live'
        r['first_seen'] = r['first_seen'] or FIRST_CAPTURE
        r['last_seen'] = r['last_seen'] or FIRST_CAPTURE
    pls = {}
    for p in base_pls:
        pls[p['playlist_id']] = {'pn': p['pn'], 'playlist_id': p['playlist_id'], 'title': p['title'],
                                 'tab_order': p['tab_order'], 'videos': p['videos'], 'captured': p['captured'],
                                 'fetched': p.get('fetched') or (FIRST_CAPTURE if p['captured'] else None),
                                 'status': p.get('status') or 'live'}
    pn_pid = {p['pn']: pid for pid, p in pls.items()}
    member = collections.defaultdict(list)       # video_id -> [[pid, pos], ...]
    for r in rows.values():
        for pid, pos in r['playlists'] or []:
            member[r['video_id']].append([pid, pos])
    extras = collections.defaultdict(list)       # pid -> [(pos, video_id)]
    for x in base_extra:
        extras[pn_pid[x['pn']]].append((x['position'], x['video_id']))
    sync = None
    if cap:
        cd = cap['captured'][:10]
        by_vid = {r['video_id']: r for r in rows.values()}
        on_videos = {e['id'] for e in cap['videos']}
        entries = list(cap['videos']) + [e for e in cap['streams'] if e['id'] not in on_videos]
        stream_ids = {e['id'] for e in cap['streams']}
        short_ids = {e['id'] for e in cap.get('shorts') or []} - on_videos - stream_ids
        entries += [e for e in cap.get('shorts') or [] if e['id'] in short_ids]
        listed = {e['id'] for e in entries}
        live_before = sum(r['status'] == 'live' for r in rows.values())
        gone = [r for r in rows.values() if r['status'] == 'live' and r['video_id'] not in listed]
        if len(gone) > (MAX_MISSING if P.own else max(20, live_before // 10)):
            sys.exit(f'the tabs list {len(listed)} videos and miss {len(gone)} of the {live_before} committed live '
                     f'ones (more than {MAX_MISSING}): a broken crawl or a site change; nothing written')
        nxt = max(rows, default=0)
        s = collections.Counter()
        for e in reversed(entries):   # the listing is newest first: the oldest new video gets the smallest n
            r = by_vid.get(e['id'])
            if r is None:
                nxt += 1
                r = {c: None for c in ITEM_COLS}
                r.update(n=nxt, video_id=e['id'], first_seen=cd, status='live',
                         upload_date=day(e.get('timestamp')),
                         upload_date_method='listing_relative' if e.get('timestamp') else None)
                rows[nxt] = r
                s['new'] += 1
            else:
                title = (e.get('title') or '').strip()
                if title and title != r['title']:
                    s['title_edits'] += 1
                if r['status'] == 'removed':
                    s['returned'] += 1
            r['title'] = (e.get('title') or '').strip() or r['title']
            r['duration_s'] = e.get('duration') if e.get('duration') is not None else r['duration_s']
            r['views'] = e.get('view_count') if e.get('view_count') is not None else r['views']
            r['tab'] = 'streams' if e['id'] in stream_ids and e['id'] not in on_videos else \
                'shorts' if e['id'] in short_ids else 'videos'
            if r['upload_date_method'] != 'watch_page':
                r['live_status'] = e.get('live_status')
            r.update(status='live', last_seen=cd, removed_seen=None)
        for r in gone:
            r.update(status='removed', removed_seen=r['removed_seen'] or cd)
        s['removed'] = len(gone)
        sync = {'captured': cap['captured'], 'kind': cap['kind'], 'videos_listed': len(listed), **s}
        if cap['pl_tab'] is not None:
            vids = {r['video_id'] for r in rows.values()}
            on_tab = [e['id'] for e in cap['pl_tab']]
            nxt_pn = max((p['pn'] for p in pls.values()), default=0)
            for order, e in enumerate(cap['pl_tab'], 1):
                p = pls.get(e['id'])
                if p is None:
                    nxt_pn += 1
                    p = pls[e['id']] = {'pn': nxt_pn, 'playlist_id': e['id'], 'title': e['title'], 'tab_order': order,
                                        'videos': None, 'captured': False, 'fetched': None, 'status': 'live'}
                    sync['playlists_new'] = sync.get('playlists_new', 0) + 1
                p.update(tab_order=order, status='live', title=e['title'] or p['title'])
            tab_set = set(on_tab)
            dropped = [pid for pid, p in pls.items() if p['status'] == 'live' and pid not in tab_set]
            for pid in dropped:
                pls[pid].update(status='removed', tab_order=None)
            replace = set(cap['fetched']) | set(dropped)
            for v in member:
                member[v] = [m for m in member[v] if m[0] not in replace]
            for pid in replace:
                extras.pop(pid, None)
            for pid, f in cap['fetched'].items():
                pls[pid].update(title=f['title'] or pls[pid]['title'], videos=len(f['ids']), captured=True, fetched=cd)
                for pos, v in enumerate(f['ids'], 1):
                    if v in vids:
                        member[v].append([pid, pos])
                    else:
                        extras[pid].append((pos, v))
            sync.update(playlists_on_tab=len(on_tab), playlists_fetched=len(cap['fetched']),
                        playlists_removed=len(dropped))
    # an entry that was not a channel video and now is one becomes a membership
    vids = {r['video_id'] for r in rows.values()}
    for pid in list(extras):
        keep = []
        for pos, v in extras[pid]:
            if v in vids:
                if [pid, pos] not in member[v]:
                    member[v].append([pid, pos])
            else:
                keep.append((pos, v))
        extras[pid] = keep
    for r in rows.values():
        r['playlists'] = sorted(member.get(r['video_id']) or [], key=lambda m: (pls[m[0]]['pn'] if m[0] in pls else 10**9, m[1])) or None
    return [rows[n] for n in sorted(rows)], sorted(pls.values(), key=lambda p: p['pn']), extras, sync


def meta_files():
    return {os.path.basename(p)[:-len('.json.gz')]: p for p in glob.glob(os.path.join(META_DIR, '*.json.gz'))}


def split_text(text, limit=DESC_PART):
    """Description text -> parts of at most `limit` characters, cut at a line end where one is near."""
    parts = []
    while len(text) > limit:
        cut = text.rfind('\n', limit // 2, limit)
        cut = cut if cut > 0 else limit
        parts.append(text[:cut])
        text = text[cut:].lstrip('\n')
    return parts + [text]


def apply_meta(rows, base_desc, base_chap, pass_dates):
    """Watch-page fields onto rows; -> (descriptions rows, chapters rows, count of files applied)."""
    desc = collections.defaultdict(list)
    for d in base_desc:
        desc[d['n']].append(d)
    chap = collections.defaultdict(list)
    for c in base_chap:
        chap[c['n']].append(c)
    files = meta_files()
    applied = 0
    for r in rows:
        p = files.get(r['video_id'])
        if p is None:
            if r['upload_date_method'] != 'watch_page' and pass_dates.get(r['n']):
                r.update(upload_date=pass_dates[r['n']], upload_date_method='watch_page')
            continue
        rec = load_gz(p)
        m = rec['meta']
        applied += 1
        up = m.get('upload_date') or ''
        if len(up) == 8 and up.isdigit():
            r.update(upload_date=f'{up[:4]}-{up[4:6]}-{up[6:]}', upload_date_method='watch_page')
        r.update(upload_ts=m.get('timestamp'), likes=m.get('like_count'), comments=m.get('comment_count'),
                 live_status=m.get('live_status') or r['live_status'], yt_language=m.get('language'),
                 caption_langs=m.get('subtitle_langs') or None, meta_seen=rec['captured'][:10])
        text, dropped = rules.strip_donation(m.get('description'))
        r['has_description'] = text is not None
        desc[r['n']] = [{'n': r['n'], 'part': i, 'text': t,
                         'text_method': 'watch_page_donation_removed' if dropped else 'watch_page'}
                        for i, t in enumerate(split_text(text), 1)] if text else []
        chap[r['n']] = [{'n': r['n'], 'i': i, 'start_s': c.get('start_time'), 'end_s': c.get('end_time'),
                         'title': (c.get('title') or '').strip()}
                        for i, c in enumerate(m.get('chapters') or [], 1)]
        r['chapters'] = len(chap[r['n']]) or None
    out_d = [{**d, 'dn': k} for k, d in enumerate((d for n in sorted(desc) for d in desc[n]), 1)]
    out_c = [{**c, 'cn': k} for k, c in enumerate((c for n in sorted(chap) for c in chap[n]), 1)]
    out_d = [{c: d[c] for c in ('dn', 'n', 'part', 'text', 'text_method')} for d in out_d]
    out_c = [{c: x[c] for c in ('cn', 'n', 'i', 'start_s', 'end_s', 'title')} for x in out_c]
    return out_d, out_c, applied


def derive(rows, playlists, variants, desc_text=None, names=None, unified_of=None):
    """Speakers, in this order (docs/speakers.md): a video a person decided (ingest_rules.VIDEO_SPEAKERS, `video_map`);
    the title rule; then, for a video it leaves with nobody, a name in the title in another spelling (`title_name_*`,
    ingest_rules.TitleSpeakers) and, where the title credits nobody, in the video's own description (`desc_*`); last the
    teacher its playlists agree on (`playlist`), unless the title or description credits somebody else
    (TitleSpeakers.other_than) or it is a panel. `desc_text`: {n: text}; `names`: a TitleSpeakers, or a function of the
    credited pairs that makes one; `unified_of`: {unified id: new_speaker} of the channel's own teachers."""
    desc_text, unified_of = desc_text or {}, unified_of or {}
    for r in rows:
        sid, named = rules.speaker_from_text(r['title'] or '', variants)
        nsid = rules.new_speaker_from_text(r['title'] or '', variants)
        r.update(speaker_id=sid, speaker_method='title_rule' if sid else None,
                 speakers_named=named if len(named) > 1 else None,
                 new_speaker=nsid, new_speaker_method='title_rule' if nsid else None)

    def own_key(r):
        if r['speaker_id']:
            return ('u', r['speaker_id'])
        return ('n', r['new_speaker']) if r['new_speaker'] else None
    if callable(names):       # a bare surname as the channel uses it: the videos of playlists named for one teacher
        titled = {p['playlist_id']: rules.playlist_speaker(p['title'], [], variants)[0] for p in playlists}
        names = names([(r['title'] or '', titled[pid][1]) for r in rows if not own_key(r) and not r['speakers_named']
                       for pid, _ in (r['playlists'] or [])[:1] if (titled.get(pid) or ('',))[0] == 'u'])
    by_video = ingest_rules.VIDEO_SPEAKERS if names else {}

    def credit(r, sid, method):
        if sid in unified_of:
            r.update(speaker_id=None, speaker_method=None, new_speaker=unified_of[sid], new_speaker_method=method)
        else:
            r.update(speaker_id=sid, speaker_method=method if sid is not None else None, new_speaker=None,
                     new_speaker_method=None)
    why, later = {}, {}
    for r in rows:
        if r['video_id'] in by_video:
            credit(r, by_video[r['video_id']][0], 'video_map')
            r['speakers_named'] = None
        elif names and not own_key(r) and not r['speakers_named']:
            sid, how, _left, why[r['n']] = names.find(r['title'] or '', desc_text.get(r['n'], ''))
            if how == 'title_surname_channel':
                later[r['n']] = sid             # after the playlists, which name him in full
            elif sid is not None:
                credit(r, sid, how)
    by_pl = collections.defaultdict(list)
    for r in rows:
        for pid, _ in r['playlists'] or []:
            by_pl[pid].append(own_key(r))
    verdict = {p['playlist_id']: rules.playlist_speaker(p['title'], by_pl[p['playlist_id']], variants)
               for p in playlists}
    for r in rows:
        if own_key(r) or r['speakers_named'] or r['video_id'] in by_video:
            continue
        ks = {verdict[pid][0] for pid, _ in r['playlists'] or [] if verdict.get(pid, (None,))[0]}
        if len(ks) == 1:
            kind, val = ks.pop()
            sid = val if kind == 'u' else next((u for u, n in unified_of.items() if n == val), None)
            if names and (why.get(r['n']) == 'panel' or names.other_than(f"{r['title']} | {desc_text.get(r['n'], '')}", sid)):
                continue
            if kind == 'u':
                r['speaker_id'], r['speaker_method'] = val, 'playlist'
            else:
                r['new_speaker'], r['new_speaker_method'] = val, 'playlist'
    for r in rows:
        if r['n'] in later and not own_key(r):
            credit(r, later[r['n']], 'title_surname_channel')
    # last, so a joint video never counts toward a playlist's teacher: several speakers (rules.py 4d)
    for r in rows:
        several = [] if r['video_id'] in by_video else rules.several_from_text(r['title'], variants)
        if several and not own_key(r):
            kind, val = several[0]
            r.update({'speaker_id': val, 'speaker_method': 'title_first_of_several'} if kind == 'u' else
                     {'new_speaker': val, 'new_speaker_method': 'title_first_of_several'})
        # a speaker TitleSpeakers found had the other names weighed already (the title's subjects)
        joint = own_key(r) in several and (r['speaker_method'] or r['new_speaker_method']) in ('title_first_of_several',
                                                                                                'playlist')
        others = [w for w in several if w != own_key(r)] if joint else []
        if r['video_id'] in by_video:
            others = [('n', unified_of[x]) if x in unified_of else ('u', x)
                      for x in ingest_rules.VIDEO_CO.get(r['video_id'], [])]
        r['co_speakers'] = [v for k, v in others if k == 'u'] or None
        r['co_new_speakers'] = [v for k, v in others if k == 'n'] or None
    return verdict


def top5(counter):
    """{id: videos} of the 5 most common, ties by id (so a rebuild does not reorder them)."""
    return {str(k): c for k, c in sorted(counter.items(), key=lambda kc: (-kc[1], kc[0]))[:5]} or None


def hrs(rs):
    return round(sum(r['duration_s'] or 0 for r in rs) / 3600, 1)


def write_all(rows, playlists, extras, verdict, desc, chap, sync, applied):
    shards.write_shards(os.path.join(DATA, 'items'), rows, 'n', built_by=BUILT_BY)
    live = [r for r in rows if r['status'] == 'live']

    by_new = collections.defaultdict(list)
    for r in live:
        if r['new_speaker']:
            by_new[r['new_speaker']].append(r)
    new_sp = []
    for s in rules.new_speakers_table():
        rs = by_new.get(s['new_speaker'], [])
        dates = sorted(r['upload_date'] for r in rs if r['upload_date'])
        new_sp.append({**s, 'items': len(rs), 'hours': hrs(rs),
                       'first_upload': dates[0] if dates else None, 'last_upload': dates[-1] if dates else None})
    if P.own:
        shards.write_shards(os.path.join(DATA, 'new_speakers'), new_sp, 'new_speaker', built_by=BUILT_BY)

    # membership lives on items (`playlists`: [playlist_id, position]); a playlist row holds its totals, and the
    # entries that are not channel videos go to playlist_extra/ (one row per such entry)
    mem = collections.defaultdict(list)
    for r in live:
        for pid, _ in r['playlists'] or []:
            mem[pid].append(r)
    prow, extra = [], []
    for p in playlists:
        ms = mem[p['playlist_id']]
        out = sorted(extras.get(p['playlist_id']) or [])
        sp = collections.Counter(r['speaker_id'] for r in ms if r['speaker_id'])
        nsp = collections.Counter(r['new_speaker'] for r in ms if r['new_speaker'])
        v = verdict.get(p['playlist_id'], (None, None))
        prow.append({**p, 'on_videos_tab': len(ms), 'not_on_videos_tab': len(out), 'hours': hrs(ms),
                     'speaker_ids': top5(sp), 'new_speakers': top5(nsp),
                     'speaker': ':'.join(map(str, v[0])) if v[0] else None, 'speaker_method': v[1]})
        for pos, vid in out:
            extra.append({'xn': len(extra) + 1, 'pn': p['pn'], 'position': pos, 'video_id': vid})
    if prow:
        shards.write_shards(os.path.join(DATA, 'playlists'), prow, 'pn', built_by=BUILT_BY)
    if extra:
        shards.write_shards(os.path.join(DATA, 'playlist_extra'), extra, 'xn', built_by=BUILT_BY)
    if desc:
        shards.write_shards(os.path.join(DATA, 'descriptions'), desc, 'dn', built_by=BUILT_BY)
    if chap:
        shards.write_shards(os.path.join(DATA, 'chapters'), chap, 'cn', built_by=BUILT_BY)

    sp_names = {s['speaker_id']: s['name_he'] for s in read_jsonl_dir(os.path.join(MONO, 'unified', 'data', 'speakers'))}
    by_sp, by_year = collections.defaultdict(list), collections.defaultdict(list)
    for r in live:
        by_sp[r['speaker_id']].append(r)
        by_year[(r['upload_date'] or '????')[:4]].append(r)
    state_path = os.path.join(DATA, 'sync_state.json')
    state = json.load(open(state_path, encoding='utf-8')) if os.path.exists(state_path) else None
    old_summary = json.load(open(os.path.join(DATA, 'summary.json'), encoding='utf-8')) \
        if os.path.exists(os.path.join(DATA, 'summary.json')) else {}
    if state is None and not P.own:
        state = {'channel': CHANNEL, 'syncs': []}
    if state is None:   # the first capture, built before sync_state existed
        state = {'channel': CHANNEL, 'syncs': [{'captured': old_summary.get('captured', FIRST_CAPTURE), 'kind': 'full',
                                                'videos_listed': old_summary.get('items'),
                                                'playlists_fetched': old_summary.get('playlists_captured')}]}
    if sync:
        state['syncs'].append(sync)
    last = state['syncs'][-1]['captured']
    # the scrape point every source project shares (INGESTING.md section 7): last_capture and captures
    state.update(last_capture=last, captures=[
        {'captured': x['captured'], 'kind': x['kind'],
         'what': f"Videos, Live and Playlists tabs ({x.get('videos_listed')} videos), "
                 f"{x.get('playlists_fetched') or 0} playlists read",
         'source': 'fetch.py ' + ('all' if x['kind'] == 'full' else 'update')} for x in state['syncs']])
    state.update(last_listing=last, items=len(rows), live=len(live), removed=len(rows) - len(live),
                 max_n=max(r['n'] for r in rows), playlists=len(playlists),
                 with_watch_page=sum(r['meta_seen'] is not None for r in rows),
                 watch_page_dates=sum(r['upload_date_method'] == 'watch_page' for r in rows))
    shards.write_small_json(state_path, state)

    summ = {
        'captured': last, 'items': len(live), 'hours': hrs(live), 'items_removed': len(rows) - len(live),
        'streams_tab_only': sum(r['tab'] == 'streams' for r in live),
        'with_speaker': sum(r['speaker_id'] is not None for r in live),
        'with_new_speaker': sum(r['new_speaker'] is not None for r in live),
        'hours_with_new_speaker': hrs([r for r in live if r['new_speaker']]),
        'no_speaker': sum(r['speaker_id'] is None and r['new_speaker'] is None for r in live),
        'hours_no_speaker': hrs([r for r in live if r['speaker_id'] is None and r['new_speaker'] is None]),
        'speaker_methods': dict(collections.Counter(r['speaker_method'] or 'none' for r in live)),
        'new_speaker_methods': dict(collections.Counter(r['new_speaker_method'] or 'none' for r in live)),
        'hours_with_speaker': hrs([r for r in live if r['speaker_id']]),
        'ambiguous_speaker': sum(r['speakers_named'] is not None for r in live),
        'playlists': sum(p['status'] == 'live' for p in playlists),
        'playlists_captured': sum(p['captured'] and p['status'] == 'live' for p in playlists),
        'items_in_a_playlist': sum(r['playlists'] is not None for r in live),
        'upload_date_methods': dict(collections.Counter(r['upload_date_method'] or 'none' for r in live)),
        'with_watch_page': sum(r['meta_seen'] is not None for r in live),
        'with_description': sum(bool(r['has_description']) for r in live),
        'with_chapters': sum(bool(r['chapters']) for r in live),
        'by_upload_year': {y: {'items': len(v), 'hours': hrs(v)} for y, v in sorted(by_year.items())},
        'by_speaker': [{'speaker_id': k, 'name_he': sp_names.get(k), 'items': len(v), 'hours': hrs(v)}
                       for k, v in sorted(by_sp.items(), key=lambda kv: -hrs(kv[1]))],
    }
    shards.write_small_json(os.path.join(DATA, 'summary.json'), summ)
    print(json.dumps({'sync': sync, 'watch_page_files_applied': applied,
                      **{k: v for k, v in summ.items() if k not in ('by_speaker', 'by_upload_year')}},
                     ensure_ascii=False))


def build(mode='full'):
    if mode == 'update':
        run = os.path.join(UPDATE, 'run.json')
        if not os.path.exists(run) or not json.load(open(run, encoding='utf-8')).get('finished'):
            sys.exit('raw/update/ holds no finished update: run fetch.py update first')
        if os.path.exists(os.path.join(UPDATE, 'built.json')):
            sys.exit('raw/update/ is already built into data/; the next fetch.py update starts a new one')
    cap = load_capture(RAW, 'full') if mode == 'full' else load_capture(UPDATE, 'update') if mode == 'update' else None
    speakers = read_jsonl_dir(os.path.join(MONO, 'unified', 'data', 'speakers')) if P.own else []
    variants = rules.speaker_variants(speakers)
    rows, playlists, extras, sync = merge(committed('items'), committed('playlists'), committed('playlist_extra'), cap)
    pass_dates = {r['n']: r['yt_upload_date'] for r in committed('audio_pass') if r.get('yt_upload_date')}
    desc, chap, applied = apply_meta(rows, committed('descriptions'), committed('chapters'), pass_dates)
    if not P.own:   # the title and playlist rules are @chassidus's: no speakers here
        os.makedirs(DATA, exist_ok=True)
        write_all(rows, playlists, extras, {}, desc, chap, sync, applied)
        return mark_built(mode, sync)
    text = collections.defaultdict(str)
    for d in sorted(desc, key=lambda d: (d['n'], d['part'])):
        text[d['n']] += d['text'] + '\n'
    corpus = [r['title'] or '' for r in rows] + [t for it in read_jsonl_dir(os.path.join(MONO, 'chasidut', 'data', 'items'))
                                                 for t in (it['title_he'], it['description'])]
    unified_of = {s['speaker_id']: int(x.split(':', 1)[1]) for s in speakers if s['method'] == 'source_teacher'
                  for x in s.get('source_ids') or [] if x.startswith('ytchassidus:')}
    verdict = derive(rows, playlists, variants, text,
                     lambda credited: ingest_rules.TitleSpeakers(speakers, corpus, credited), unified_of)
    write_all(rows, playlists, extras, verdict, desc, chap, sync, applied)
    mark_built(mode, sync)


def mark_built(mode, sync):
    if mode == 'update':
        with open(os.path.join(UPDATE, 'built.json'), 'w', encoding='utf-8', newline='\n') as f:
            json.dump({'built': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'sync': sync}, f)


if __name__ == '__main__':
    mode = sys.argv[1] if len(sys.argv) > 1 else 'full'
    if mode not in ('full', 'update', 'meta'):
        sys.exit(__doc__)
    build(mode)
