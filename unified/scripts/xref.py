"""Helpers shared by the Core stages (speakers, clusters, matches, class_matches, flags). Not a stage.

Everything is computed from ctx.inputs and cached in ctx.state under 'xref.*', so each helper does its work
once per build. Ported from the analyst code (common.py, near.py, tiers.py), on norm.py.
"""
import re
import urllib.parse

import norm

# ---------------------------------------------------------------- otzer side

AUDIO = 'audio/'


def _cache(ctx, name, fn):
    k = 'xref.' + name
    if k not in ctx.state:
        ctx.state[k] = fn()
    return ctx.state[k]


def oz_audio(ctx):
    """otzer audio attachments (mime audio/*; 8,971), in id order, as the input rows."""
    return _cache(ctx, 'oz_audio', lambda: [r for r in ctx.inputs.oz_media if (r['mime'] or '').startswith(AUDIO)])


def oz_dur(r):
    """Seconds: WordPress length_s, else the MP3-header estimate; None if neither."""
    v = r['length_s'] if r['length_s'] != '' else r['length_s_probe']
    return float(v) if v not in ('', None) else None


def oz_class_of(r):
    """shiur_id of a media row, or None for an orphan."""
    return r['head_id'] if r['head_id'] != '' else None


def oz_filename(url):
    """Decoded last path segment of an otzer file URL, without .mp3."""
    f = urllib.parse.unquote((url or '').rsplit('/', 1)[-1])
    return re.sub(r'\.mp3$', '', f, flags=re.I)


def oz_term_by_name(ctx):
    """oz_presenter name -> term id."""
    return _cache(ctx, 'oz_term_by_name',
                  lambda: {t['name']: t['id'] for t in ctx.inputs.oz_terms['oz_presenter']})


def oz_credit(ctx):
    """{media id: 'courtesy'|'id3'|'both'} for otzer files carrying a Heichal Menachem credit.
    courtesy: the class courtesy names היכל מנחם, or its courtesy_url is chassidus.com.
    id3: any of the nine media_id3 fields contains heichal/hichel/heichel/היכל/zirkind (case-insensitive)."""
    def build():
        sh = ctx.inputs.by_key('oz_shiurim')
        cls = {s['shiur_id'] for s in sh.values()
               if 'היכל מנחם' in s['courtesy'].replace('מנחםב', 'מנחם ב') or 'chassidus.com' in s['courtesy_url']}
        rx = re.compile('heichal|hichel|heichel|היכל|zirkind', re.I)
        id3 = {r['id'] for r in ctx.inputs.oz_media_id3
               if any(rx.search(v or '') for k, v in r.items() if k != 'id')}
        out = {}
        for r in oz_audio(ctx):
            c = oz_class_of(r) in cls
            i = r['id'] in id3
            if c or i:
                out[r['id']] = 'both' if c and i else 'courtesy' if c else 'id3'
        return out
    return _cache(ctx, 'oz_credit', build)


# ---------------------------------------------------------------- HM side

def hm_audio(ctx):
    """HM items with a file (audio_url) and a duration, in id order."""
    return _cache(ctx, 'hm_audio', lambda: [r for r in ctx.inputs.hm_items if r['audio_url'] and r['duration_s']])


def hm_cat_titles(ctx, cid):
    """Titles of a category's path, root first ([] for an unknown category)."""
    cats = ctx.inputs.by_key('hm_categories')
    c = cats.get(cid)
    return [cats[x]['title'] or '' for x in c['path_ids'] if x in cats] if c else []


def hm_path(ctx, cid):
    return ' / '.join(hm_cat_titles(ctx, cid))


def hm_ctext(ctx, item):
    """Item title plus the path titles of its first category (near.ctext)."""
    cids = item['category_ids'] or []
    return (item['title'] or '') + ' ' + (' '.join(hm_cat_titles(ctx, cids[0])) if cids else '')


def hm_langs(ctx, item):
    cats = ctx.inputs.by_key('hm_categories')
    return sorted({cats[c]['lang'] for c in item['category_ids'] or [] if c in cats})


def hm_md5(ctx):
    return _cache(ctx, 'hm_md5', lambda: {r['id']: r['md5'] for r in ctx.inputs.hm_media_head if r['md5']})


# ---------------------------------------------------------------- titles (near.py)

STOP = frozenset(norm.strip_quotes(w) for w in 'פרק חלק ד"ה דה ספר המאמרים של על את the of - – # שיעור'.split())


def toks(s):
    """Content words of a title (near.toks): no numerals, digits, 1-letter words or STOP words."""
    return norm.title_words(s, STOP)


_NUM = r'[0-9]+|[\u05d0-\u05ea"\']{1,5}'
_END = r'(?=$|[\s\-–#,.:;)])'
_PEREK = re.compile(r'פרק(?:ים)?\s+(' + _NUM + r')' + _END + r'(?:\s*[-–]\s*(' + _NUM + r')' + _END + ')?')


def perek_set(s):
    """Chapters a title names after פרק / פרקים, as a frozenset: 'פרק כ"ג' -> {23}, 'פרקים ד'-ה'' and 'פרק א-ה'
    -> {4, 5} / {1..5}; None when there is no parsable chapter."""
    m = _PEREK.search(norm.unify_quotes(s or ''))
    if not m:
        return None
    a = norm.parse_num(m.group(1).strip("'"))
    if a is None:
        return None
    b = norm.parse_num(m.group(2).strip("'")) if m.group(2) else None
    if b is not None and a < b <= a + 30:
        return frozenset(range(a, b + 1))
    return frozenset([a])


def nums(s):
    """{'perek': frozenset of chapters, 'part': n} found in a title (near.nums, with chapter ranges). Compare
    'perek' values as sets: equal sets match, anything else conflicts."""
    s = norm.unify_quotes(s or '')
    out = {}
    ps = perek_set(s)
    if ps is not None:
        out['perek'] = ps
    m = (re.search(r'חלק\s+(\S+)', s) or re.search(r'#\s*(\d+)', s) or re.search(r'-\s*(\d+)\s*$', s)
         or re.search(r'^(\d+)\s*-', s))
    if m:
        out['part'] = norm.parse_num(m.group(1))
    return out


_ABBREV = frozenset('הגה"ח ד"ה וד"ה ז"ל ע"ה ב"ה נ"ע זצ"ל הגה"צ ר"ח אדה"ז'.split())


def title_numbers(s):
    """Every number a title states, as a sorted tuple: digit runs ('Ha'Chodesh Hazeh 2' -> 2) and Hebrew numerals
    written with a geresh or gershayim, or right after חלק (dates, years, chapter, part and shiur numbers:
    'י"ד טבת תשפ"ד' -> 14, 784; 'חלק י' -> 10). A trailing '(n)' (a re-upload suffix) is ignored.
    Two recordings whose titles state different numbers are different recordings."""
    out = []
    s = re.sub(r'\(\d+\)\s*$', '', norm.unify_quotes(norm.strip_marks(s or '')))   # '7(1)': a re-upload suffix
    prev = ''
    for tok in re.split(r'[\s\-–—_/,.:;()#]+', s):
        tok = tok.strip()
        if not tok:
            continue
        if tok in _ABBREV:
            prev = tok
            continue
        if tok.isdigit():
            out.append(int(tok))
        elif prev == 'חלק' or (('"' in tok or tok.endswith("'")) and not tok.startswith("'")):
            v = norm.gem(tok.lstrip('ו'), maxlen=4) if tok[0] == 'ו' and len(tok) > 2 else norm.gem(tok, maxlen=4)
            if v is not None:
                out.append(v)
        prev = tok
    return tuple(sorted(out))


def piece_words(f):
    """The opening-words keys (norm.label_skel of the words part) of a facet dict's piece sids."""
    out = set()
    for p in (f or {}).get('piece') or []:
        parts = p.split(':', 3)
        if len(parts) == 4 and parts[3]:
            out.add(norm.label_skel(parts[3].replace('_', ' ')))
    return out


def _dibur_words(title, need_dh):
    """Skeleton words of a title's opening phrase: the words after ד"ה (otzer), or the title's leading words
    (HM, need_dh False), up to a dash, '(', '#', פרק or a year."""
    t = norm.unify_quotes(norm.strip_marks(title or ''))
    m = re.search(r'ד"ה\s+(.*)', t)
    if m:
        t = m.group(1)
    elif need_dh:
        return []
    t = re.split(r'\s[-–]\s|[(#]|\sפרק\s|\sחלק\s', ' ' + t + ' ')[0]
    out = []
    for w in t.split():
        if norm.find_year(w) or w.isdigit():
            break
        out.append(norm.label_skel(w))
    return [w for w in out if w]


def dibur_match(ctx, oz_media_row, item_id):
    """True when the otzer file names a maamar (its title has ד"ה) by the same opening words as the HM item: the
    pieces' words are equal, or the title words of one are a word-prefix of the other's. Also True when the
    class and the item carry the same section sid (e.g. Tanya דף השער)."""
    of = ctx.state.get('subjects.otzer_facets', {}).get(oz_class_of(oz_media_row)) or {}
    hf = ctx.state.get('subjects.item_facets', {}).get(item_id) or {}
    if piece_words(of) & piece_words(hf):
        return True
    if set(of.get('section') or []) & set(hf.get('section') or []):
        return True
    a = _dibur_words(oz_media_row['title'], True)
    if not a:
        return False
    item = ctx.inputs.by_key('hm_items').get(item_id)
    b = _dibur_words(item['title'] if item else '', False)
    n = min(len(a), len(b))
    return n >= 1 and a[:n] == b[:n]


def jac_dir(a, b):
    """Share of a's words found in b (near.py's J)."""
    return len(a & b) / len(a) if a else 0.0
