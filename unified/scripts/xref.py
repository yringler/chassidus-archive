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


def nums(s):
    """{'perek': n, 'part': n} found in a title (near.nums)."""
    s = norm.unify_quotes(s or '')
    out = {}
    m = re.search(r'פרק\s+(\S+)', s)
    if m:
        out['perek'] = norm.parse_num(m.group(1))
    m = (re.search(r'חלק\s+(\S+)', s) or re.search(r'#\s*(\d+)', s) or re.search(r'-\s*(\d+)\s*$', s)
         or re.search(r'^(\d+)\s*-', s))
    if m:
        out['part'] = norm.parse_num(m.group(1))
    return out


def jac_dir(a, b):
    """Share of a's words found in b (near.py's J)."""
    return len(a & b) / len(a) if a else 0.0
