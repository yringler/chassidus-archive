#!/usr/bin/env python3
"""The catalog of the chazaras: one row per file, from the captures in raw/ -> data/items/ (columns: data/README.md).

    python -I -X utf8 yoelchazara/scripts/catalog.py        # needs raw/: site, feed, drive, youtube, heads, probe, audio

Every origin the index lists, plus what its own two sources hold and it does not (2 episodes, 2 tapes):
  podcast     the podcast "Yoel Kahn Chazara" (feed of anchor.fm)
  gdrive      the Google Drive folder "006-chzoroh"
  r2_archive  21 files in the index's own bucket
  heichal     Heichal Menachem's chazaras (chassidus.com), which the archive already has: kept as links to those rows
  youtube     the 25 videos the index lists of the channel "Yoel Kahn Chazara", the podcast's twin

`n` numbers the files for good: a rebuild keeps every number it finds in data/items/ and gives new files the next ones;
a file that is gone from a later capture keeps its row, with `status` `removed` and `removed_seen`.
"""
from __future__ import annotations

import datetime, html, json, os, re, sys, xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
ROOT = os.path.dirname(PROJ)
sys.path[:0] = [HERE, os.path.join(ROOT, 'otzer', 'scripts')]
import fetch, rules, shards  # noqa: E402

DATA = os.path.join(PROJ, 'data')
BY = 'yoelchazara/scripts/catalog.py'
SHARE = 'https://otzar-reb-yoel.vercel.app/share?shiur='
ORIGINS = ['podcast', 'gdrive', 'r2_archive', 'youtube', 'heichal']


def raw(rel):
    with open(os.path.join(fetch.RAW, rel), encoding='utf8') as f:
        return json.load(f)


def day(s):
    """An HTTP or RFC 822 date as YYYY-MM-DD, '' for none."""
    return parsedate_to_datetime(s).date().isoformat() if s else ''


def plain(d):
    """A feed description as text; a link whose words are not its address keeps the address in brackets."""
    d = re.sub(r'<a [^>]*href="([^"]*)"[^>]*>(.*?)</a>', lambda m: m[2] if html.unescape(m[1]).strip() == html.unescape(m[2]).strip() else f'{m[2]} ({m[1]})', d, flags=re.S)
    d = html.unescape(re.sub(r'<[^>]+>', '', re.sub(r'</p>|<br\s*/?>', '\n', d)))
    return re.sub(r'\n\s*\n+', '\n', d).strip()


def audio_uploaded(url):
    """The day the podcast host stored the audio: the staging path of its address, whose months count from 0
    (all 271 agree with the file's Last-Modified)."""
    from urllib.parse import unquote
    m = re.search(r'/staging/(\d{4})-(\d+)-(\d+)/', unquote(url))
    return datetime.date(int(m[1]), int(m[2]) + 1, int(m[3])).isoformat() if m else ''


def rows():
    chunk = fetch.load_chunk('chazaros')
    site = {}
    for r in chunk:
        k = {'podcast_chazara': 'podcast', 'gdrive': 'gdrive', 'r2_archive': 'r2_archive', 'youtube': 'youtube', 'heichal': 'heichal'}[r['src']]
        site[k, r['au'] if k == 'podcast' else re.sub(r'^(gd|r2|yt|ha)_', '', r['id'])] = r
    heads, probe = fetch.lines('heads.jsonl'), fetch.lines('probe.jsonl')
    yt = raw('youtube.json')
    vids = {}
    for v in yt['videos'] if isinstance(yt, dict) else yt:
        if v.get('title'):
            vids.setdefault(v['title'].strip(), []).append(v)
    out = []

    def add(origin, key, title, url, page, s, **more):
        h, p = heads.get(f'{origin}:{key}') or {}, probe.get(f'{origin}:{key}') or {}
        out.append({'n': None, 'origin': origin, 'id': key, 'title': title, 'path': '', 'audio_url': url, 'page_url': page,
                    'site_id': s['id'] if s else '', 'site_url': SHARE + s['id'] if s else '', 'site_title': s['t'] if s else '',
                    'site_lang': (s.get('l') or [None])[0] if s else None,
                    'bytes': h.get('bytes'), 'mime': (h.get('type') or '').split(';')[0], 'duration_s': round(p['decoded_s'], 1) if p.get('decoded_s') else (s or {}).get('d'),
                    'duration_method': 'decoded' if p.get('decoded_s') else 'listed', 'codec': p.get('codec') or '', 'bitrate': p.get('bitrate'),
                    'sample_rate': p.get('rate'), 'channels': p.get('channels'), 'modified': day(h.get('modified')), 'published': '', 'audio_uploaded': '',
                    'description': '', 'provided_by': '', 'youtube_ids': [], 'site_dup_of': (s or {}).get('dupOf') or '', 'status': 'live' if h.get('ok', True) else 'dead', **more})

    items = ET.parse(os.path.join(fetch.RAW, 'feed.xml')).findall('channel/item')
    for it in reversed(items):
        url, guid, t = it.find('enclosure').get('url'), it.findtext('guid').strip(), it.findtext('title').strip()
        d = plain(it.findtext('description') or '')
        add('podcast', guid, t, url, (it.findtext('link') or '').strip(), site.get(('podcast', url)), published=day(it.findtext('pubDate')), audio_uploaded=audio_uploaded(url),
            description=d, provided_by='RebbeDrive' if re.search(r'provided\s*by\s*Rebbe?\s*Drive', d, re.I) else '',
            youtube_ids=sorted(v['id'] for v in vids.get(t, [])))
    for f in sorted(raw('drive.json'), key=lambda f: (f['path'].rpartition('/')[0], *natural(f['path']), f['id'])):
        if not f['path'].lower().endswith('.mp3'):
            continue
        rk = f"?resourcekey={f['resourcekey']}" if f.get('resourcekey') else ''
        add('gdrive', f['id'], f['name'], fetch.drive_url(f['id'], f.get('resourcekey')), f"https://drive.google.com/file/d/{f['id']}/view{rk}",
            site.get(('gdrive', f['id'])), path=f['path'], modified=us_day(f.get('modified')))
    for (o, k), s in sorted(site.items()):
        if o == 'r2_archive':
            add(o, k, s['t'], s['au'], '', s)
    for (o, k), s in sorted(site.items()):
        if o == 'youtube':
            add(o, k, s['t'], '', s['pg'], s, youtube_ids=[k])
    for (o, k), s in sorted(site.items(), key=lambda x: (x[0][0], int(x[0][1]) if x[0][0] == 'heichal' else 0)):
        if o == 'heichal':
            add(o, k, s['t'], s['au'], s['pg'], s)
    return out


def us_day(s):
    """The folder listing's date, month/day/year: '12/21/14' -> '2014-12-21'."""
    m = re.fullmatch(r'(\d+)/(\d+)/(\d\d)', s or '')
    return f'20{m[3]}-{int(m[1]):02d}-{int(m[2]):02d}' if m else ''


def natural(path):
    f = path.rpartition('/')[2]
    m = re.match(r'(\d+)\s*(b?)', f)
    return (0, int(m[1]), m[2]) if m else (1, 0, f.lower())


def main():
    sys.stdout.reconfigure(encoding='utf8')
    new = rows()
    d = os.path.join(DATA, 'items')
    old = {(r['origin'], r['id']): r for r in shards.read_shards(d)} if os.path.exists(os.path.join(d, 'manifest.json')) else {}
    seen = (raw('capture.json').get('site') or {}).get('captured', '')[:10]
    nxt = max((r['n'] for r in old.values()), default=0) + 1
    for r in new:
        o = old.pop((r['origin'], r['id']), None)
        r['n'] = o['n'] if o else nxt
        nxt += 0 if o else 1
        r.update(first_seen=o['first_seen'] if o else seen, last_seen=seen, removed_seen=None)
    for o in old.values():
        new.append({**o, 'status': 'removed', 'removed_seen': o['removed_seen'] or seen})
    new.sort(key=lambda r: r['n'])
    shards.write_shards(d, new, 'n', shard_rows=150, built_by=BY)
    counts = {o: {'files': len(s), 'hours': round(sum(r['duration_s'] or 0 for r in s) / 3600, 1), 'gb': round(sum(r['bytes'] or 0 for r in s) / 1e9, 2),
                  'not_on_the_index': sum(not r['site_id'] for r in s), 'removed': sum(r['status'] == 'removed' for r in s)}
              for o in ORIGINS for s in [[r for r in new if r['origin'] == o]]}
    shards.write_small_json(os.path.join(DATA, 'summary.json'), {'built_by': BY, 'items': len(new), 'origins': counts})
    cap = raw('capture.json')
    path = os.path.join(DATA, 'sync_state.json')
    first = not os.path.exists(path) or json.load(open(path, encoding='utf8'))['captures'][0]['captured'] == cap['site']['captured']
    shards.record_capture(path, {'captured': cap['site']['captured'], 'kind': 'full' if first else 'update',
                                 'what': 'the index (chunk chazaros), the podcast feed, the Drive folder, the YouTube channel listing', 'source': 'fetch.py site (raw/capture.json)'},
                          project='yoelchazara', site='https://otzar-reb-yoel.vercel.app/', resync='docs/resync.md', written_by=BY)
    for o in ORIGINS:
        s = [r for r in new if r['origin'] == o]
        print(o, len(s), 'not on the site', sum(not r['site_id'] for r in s), 'h', round(sum(r['duration_s'] or 0 for r in s) / 3600, 1), 'GB', round(sum(r['bytes'] or 0 for r in s) / 1e9, 2))


if __name__ == '__main__':
    main()
