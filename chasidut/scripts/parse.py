"""Parsers for video.chasidut.net pages (PHPmotion V3). Pure functions over page text; no network.

Every captured page is untrusted third-party HTML: these functions only pull fields out with regular
expressions and html.unescape; nothing in a page is executed or followed.
"""
import html, re

ERROR_MARK = 'The item could not be found or has been removed'   # audio pages prefix it with 'Error - '
ITEM_HREF = re.compile(r'href="(videos|audio)/(\d+)/(.*?)">')   # slugs can hold a raw '"', so up to '">'


def clean(s):
    """Tags stripped, entities decoded, whitespace collapsed; None for empty."""
    if s is None:
        return None
    s = re.sub(r'<[^>]+>', ' ', s)
    s = html.unescape(s).replace('\xa0', ' ')
    s = re.sub(r'\s+', ' ', s).strip()
    return s or None


def date_ddmmyy(s):
    """'23-11-26' (day-month-two-digit-year, as the site prints it) -> '2026-11-23'. None if not a date."""
    m = re.fullmatch(r'(\d\d)-(\d\d)-(\d\d)', s or '')
    if not m:
        return None
    d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
    if not (1 <= d <= 31 and 1 <= mo <= 12):
        return None
    return f'20{y:02d}-{mo:02d}-{d:02d}'


def duration_s(s):
    """'01:03:05' / '38:46' / '2:12:20' -> seconds. '00:00' -> 0. None if not a duration."""
    if not s or not re.fullmatch(r'\d+(:\d+){1,2}', s):
        return None
    sec = 0
    for part in s.split(':'):
        sec = sec * 60 + int(part)
    return sec


# ---------------------------------------------------------------- listing pages


def main_column(text):
    i = text.find('id="column-right-2"')
    return text[i:] if i >= 0 else ''


def listing_items(text):
    """Rows of one listing page, in page order: {kind, id, slug, title, description, views, duration, uploaded, tags}.

    Three templates share this parser: the 'recent'/teacher lists (Description:, Views:, Duration:, Uploaded:,
    Tags:), category/subcategory lists (description is the unlabeled <li> after the title; Duration's closing
    parenthesis is printed as '}'), and the audio list (Title:, Played:)."""
    col = main_column(text)
    out = []
    for seg in col.split('<div id="content-list">')[1:]:
        m = ITEM_HREF.search(seg)
        if not m:
            continue
        kind, iid, slug = m.group(1), int(m.group(2)), html.unescape(m.group(3))
        tm = re.search(r'<h[24]>.*?<a href="(?:videos|audio)/\d+/.*?">(.*?)</a>', seg, re.S)
        r = {'kind': 'video' if kind == 'videos' else 'audio', 'id': iid, 'slug': slug,
             'title': clean(tm.group(1)) if tm else None}
        dm = re.search(r'Description:\s*(?:&nbsp;)*\s*</b>(.*?)</li>', seg, re.S) or \
            re.search(r'Description:(?:&nbsp;)*</span>(.*?)</li>', seg, re.S)
        if dm:
            r['description'] = clean(dm.group(1))
        else:
            um = re.search(r'</h2></li>\s*<li>([^<]*)</li>', seg)
            r['description'] = clean(um.group(1)) if um else None
        txt = clean(seg) or ''
        vm = re.search(r'(?:Views|Played):\s*\((\d+)\)', txt)
        r['views'] = int(vm.group(1)) if vm else None
        du = re.search(r'Duration:\s*\(([\d:]+)[)}]', txt)
        r['duration'] = du.group(1) if du else None
        up = re.search(r'Uploaded:\s*(\d\d-\d\d-\d\d)', txt)
        r['uploaded'] = up.group(1) if up else None
        tg = re.search(r'Tags:(?:&nbsp;)*</span>(.*?)</li>', seg, re.S)
        r['tags'] = clean(tg.group(1)) if tg else None
        out.append(r)
    return out


def teacher_links(text):
    """{'deutch': 'הרב חיים שלום דייטש', ...} from the 'הצגת שיעורי הרבנים' sidebar."""
    return {k: clean(v) for k, v in re.findall(r'<li><a href="videos/load/([a-z]+)">([^<]+)</a></li>', text)}


def category_links(text):
    """[(slug, name, count)] from the main-categories sidebar."""
    return [(html.unescape(s), clean(n), int(c)) for s, n, c in
            re.findall(r'<li><a href="category/([^"/]+)">([^<]+)</a>&nbsp;-&nbsp;(\d+)</li>', text)]


def subcategory_links(text):
    """[(sub_id, slug, name)] from a category page's subcategory sidebar."""
    return [(int(i), html.unescape(s), clean(n)) for i, s, n in
            re.findall(r'<a href="subcategory/(\d+)/([^"]*)">([^<]*)</a>', text)]


# ---------------------------------------------------------------- item pages


def item_page(text, kind):
    """Fields of one item page (kind 'video' or 'audio'); {'exists': False} for the site's not-found page."""
    if ERROR_MARK in text:
        return {'exists': False, 'state': 'not_found'}
    if 'Now Playing:' not in text:
        return {'exists': False, 'state': 'unknown_page'}
    r = {'exists': True}
    tm = re.search(r'<title>(.*?)</title>', text, re.S)
    r['title'] = clean(tm.group(1)) if tm else None
    dm = re.search(r'Description:(?:&nbsp;)*</span>(.*?)</li>', text, re.S)
    r['description'] = clean(dm.group(1)) if dm else None
    tg = re.search(r'Tags:(?:&nbsp;)*</span>(.*?)</li>', text, re.S)
    r['tags'] = [clean(t) for t in re.findall(r'<a [^>]*>(.*?)</a>', tg.group(1), re.S)] if tg else []
    r['tags'] = [t for t in r['tags'] if t]
    am = re.search(r'Added:(?:&nbsp;)*</span>\s*([\d-]+)', text)
    r['added'] = am.group(1) if am else None
    vm = re.search(r'Views:(?:&nbsp;)*</span>\s*\((\d+)\)', text)
    r['views'] = int(vm.group(1)) if vm else None
    mm = re.search(r'Connect with(?:&nbsp;)*\s*([^<\s]+)\s*</div>', text)
    r['member'] = html.unescape(mm.group(1)) if mm else None
    pm = re.search(r'make_player\.php\?vid=(\d+)', text)
    r['player_vid'] = int(pm.group(1)) if pm else None
    emb = re.search(r'<!--start of EmbedVideo Addon Player-->(.*?)<!-- end of EmbedVideo Addon Player-->', text, re.S)
    r['embed'] = clean(re.sub(r'<(iframe|embed|object)[^>]*src="([^"]+)"[^>]*>', r' \2 ', emb.group(1))) if emb else None
    if kind == 'audio':
        sm = re.search(r'soundFile:\s*"([^"]+)"', text)
        r['mp3_url'] = sm.group(1) if sm and not sm.group(1).endswith('/') else None
        r['mp4_url'] = r['zip_url'] = None
    else:
        def pick(tag, ext):
            m = re.search(rf'<{tag}>.*?href="(http://video\.chasidut\.net/uploads/[^"]+\.{ext})"', text, re.S)
            return m.group(1) if m else None
        r['mp4_url'] = pick('features_download', r'(?:mp4|flv|wmv|avi|mov|m4v)')
        r['mp3_url'] = pick('features_audio_download', 'mp3')
        r['zip_url'] = pick('features_zip_download', 'zip')
        if not r['mp4_url']:
            fm = re.search(r'flvsource=(http://[^&"]+)', text)
            r['mp4_url'] = fm.group(1) if fm else None
    return r
