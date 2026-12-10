"""Validate the podcast feeds of a built mini-site as RSS 2.0 with iTunes tags.

python3 -I feeds.py <dist/mini/<slug>> <audio host>
Checks every feed.xml: well-formed XML; <rss version="2.0"> with the iTunes namespace; channel
title, link, description, language, itunes:author, itunes:image (a file that exists in the build),
itunes:category, itunes:explicit, itunes:type; each item's title, guid, enclosure (https URL on the
audio host, integer length > 0, audio type), RFC 822 pubDate when present, integer itunes:duration.
"""
import os, sys, email.utils, urllib.parse
import xml.etree.ElementTree as ET

root_dir, host = sys.argv[1], sys.argv[2]
IT = '{http://www.itunes.com/dtds/podcast-1.0.dtd}'
problems, feeds, items = [], 0, 0
for d, _, fs in os.walk(root_dir):
    for f in fs:
        if f != 'feed.xml':
            continue
        p = os.path.join(d, f)
        rel = p[len(root_dir):]
        feeds += 1
        raw = open(p, 'rb').read()
        if b'xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"' not in raw:
            problems.append(f'{rel}: no iTunes namespace')
        try:
            rss = ET.fromstring(raw)
        except ET.ParseError as e:
            problems.append(f'{rel}: not well-formed: {e}')
            continue
        if rss.tag != 'rss' or rss.get('version') != '2.0':
            problems.append(f'{rel}: root is not <rss version="2.0">')
        ch = rss.find('channel')
        if ch is None:
            problems.append(f'{rel}: no channel'); continue
        for t in ['title', 'link', 'description', 'language', IT + 'author', IT + 'explicit', IT + 'type']:
            e = ch.find(t)
            if e is None or not (e.text or '').strip():
                problems.append(f'{rel}: channel has no {t}')
        if (ch.findtext(IT + 'explicit') or '') not in ('true', 'false'):
            problems.append(f'{rel}: itunes:explicit must be true/false')
        if ch.find(IT + 'category') is None or not ch.find(IT + 'category').get('text'):
            problems.append(f'{rel}: no itunes:category')
        img = ch.find(IT + 'image')
        if img is None or not img.get('href'):
            problems.append(f'{rel}: no itunes:image')
        else:
            u = urllib.parse.urlparse(img.get('href'))
            local = os.path.join(os.path.dirname(root_dir.rstrip('/')), u.path.lstrip('/'))
            if not os.path.exists(local):
                problems.append(f'{rel}: artwork {u.path} not in the build')
        its = ch.findall('item')
        if not its:
            problems.append(f'{rel}: no items')
        guids = set()
        for i, it in enumerate(its):
            items += 1
            w = f'{rel} item {i + 1}'
            if not (it.findtext('title') or '').strip():
                problems.append(f'{w}: no title')
            g = it.findtext('guid')
            if not g or g in guids:
                problems.append(f'{w}: missing or repeated guid')
            guids.add(g)
            enc = it.find('enclosure')
            if enc is None:
                problems.append(f'{w}: no enclosure'); continue
            u = urllib.parse.urlparse(enc.get('url', ''))
            if u.scheme != 'https' or u.netloc != host:
                problems.append(f'{w}: enclosure not on https://{host}: {enc.get("url")}')
            if not (enc.get('length') or '').isdigit() or int(enc.get('length')) <= 0:
                problems.append(f'{w}: enclosure length {enc.get("length")!r}')
            if not (enc.get('type') or '').startswith('audio/'):
                problems.append(f'{w}: enclosure type {enc.get("type")!r}')
            pd = it.findtext('pubDate')
            if pd is not None:
                try:
                    email.utils.parsedate_to_datetime(pd)
                except Exception:
                    problems.append(f'{w}: pubDate {pd!r} is not RFC 822')
            du = it.findtext(IT + 'duration')
            if du is not None and not du.isdigit():
                problems.append(f'{w}: itunes:duration {du!r}')
print(f'{feeds} feeds, {items} items, {len(problems)} problems')
for p in problems[:30]:
    print('  ', p)
sys.exit(1 if problems or not feeds else 0)
