#!/usr/bin/env python3
"""Crosswalk: Rabbi Gurari's Google Drive files <-> the same recordings on chassidus.com (HM)
and in unified/.

Stdlib only, deterministic (same inputs give identical bytes). Reads:
  gurari/data/catalog/files/               (shards via manifest.json; files.json if still there)
  gurari/data/audio/files/                  source_duration_s when the sync has decoded a file
  gurari/data/audio/header_survey/          est_duration_s for every file
  chassidus/data/catalog/{items,categories}/, chassidus/data/hosting/media_head/ (upload dates)
  unified/data/{recordings,series,transcript_priority}/
Writes:
  gurari/data/crosswalk/hm/        one row per Drive file with an A or B match
  gurari/data/crosswalk/series/    one row per Drive folder x HM group (plus folder-only, HM-only rows)
  gurari/data/crosswalk/summary.json   counts the doc quotes, incl. the chance-rate runs

Method (details in gurari/docs/hm-crosswalk.md):
 1. HM pool: every item with author 73 (Reb Moshe Eliyohu Gourarie), plus items under any other
    author whose file name names him (`moshe_eli…`, `gourarie`). Link items (no duration) dropped.
 2. Candidates: HM duration - Drive duration inside the window of the HM item's upload batch:
    HM's bulk upload of 2024-06 (`legacy`) +2.3..+4.3 s, everything since (`plain`) -0.7..+0.7 s.
    Drive duration: the decoded one (audio/files source_duration_s) when the sync has it, else the
    header estimate; when both exist either may hit (decoded is tried first).
 3. Sequence (tier A): per Drive folder and numbering scheme, and per HM sequence group (the unified
    series, else the item's main category; the Trending dump split by title), the longest chain
    rising in both Drive part order and HM item-id order, each step at most MAX_GAP places on
    either side. A file in a chain of >= 3 is tier A.
 4. Otherwise a file whose in-window candidates fold to one recording (HM re-uploads: same library,
    same part number, durations within 2 s) is tier B if the titles agree (same Tanya book and
    chapters, or the same maamar/series by heading words, transliteration, Latin file-name words
    or seif range, with no part number or year against it), else C. C is counted, not written.
 5. Chance rate: the same pipeline with every Drive duration shifted by +-45, +-60, +-90 s
    (and +-30..+-180 s in 15 s steps for a tighter bound).

    python3 gurari/scripts/hm_crosswalk.py            build and write
    python3 gurari/scripts/hm_crosswalk.py --check    build, verify the written files are identical
"""
import email.utils
import hashlib
import json
import os
import re
import statistics
import sys
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
MONO = os.path.dirname(PROJ)
OUT = os.path.join(PROJ, 'data', 'crosswalk')
BUILT_BY = 'gurari/scripts/hm_crosswalk.py'

AUTHOR_ID = 73
NAME_RE = re.compile(r'moshe_eli|gourarie', re.I)
# HM duration minus Drive duration, by HM upload batch (see docs/hm-crosswalk.md for why).
# `legacy`: media whose Last-Modified is before LEGACY_BEFORE (HM's bulk upload of 2024-06-03, all of it
# in the Yiddish library): HM's copy runs ~3.3 s longer. `plain`: everything uploaded since: same length.
WINDOWS = {'legacy': (2.3, 4.3), 'plain': (-0.7, 0.7)}
LEGACY_BEFORE = '2024-07-01'
SHIFTS = (-90, -60, -45, 45, 60, 90)
COPY_TOL = 2.0          # HM items with the same part number and durations this close are one recording
MIN_CHAIN = 3
MAX_GAP = 4             # consecutive chain members are at most this many places apart on each side
TRENDING = 56077        # "English Library / Trending": a dump of re-uploads, never a main category

MAX_SHARD_BYTES = 256 * 1024
MAX_LINE_CHARS = 2000
MAX_SMALL_JSON_BYTES = 40 * 1024


# ---------------------------------------------------------------- shard I/O (minimal, otzer format)

def dumps_row(r):
    return json.dumps(r, ensure_ascii=False, separators=(',', ':'))


def key40(s):
    return int(hashlib.sha1(s.encode('utf-8')).hexdigest()[:10], 16)


def dump_small_json(obj, wrap=20):
    def enc(o, ind):
        pad = ' ' * ind
        if isinstance(o, dict):
            if not o:
                return '{}'
            items = [f'{pad} {json.dumps(k, ensure_ascii=False)}:{enc(v, ind + 1)}' for k, v in o.items()]
            return '{\n' + ',\n'.join(items) + '\n' + pad + '}'
        if isinstance(o, list):
            if not o:
                return '[]'
            if all(isinstance(x, dict) for x in o):
                return '[\n' + ',\n'.join(pad + ' ' + dumps_row(x) for x in o) + '\n' + pad + ']'
            if len(o) <= wrap:
                return dumps_row(o)
            chunks = [','.join(dumps_row(x) for x in o[i:i + wrap]) for i in range(0, len(o), wrap)]
            return '[\n' + ',\n'.join(pad + ' ' + c for c in chunks) + '\n' + pad + ']'
        return dumps_row(o)
    text = enc(obj, 0) + '\n'
    if len(text.encode('utf-8')) > MAX_SMALL_JSON_BYTES:
        raise ValueError(f'small JSON of {len(text.encode("utf-8"))} bytes > {MAX_SMALL_JSON_BYTES}')
    for i, line in enumerate(text.split('\n'), 1):
        if len(line) > MAX_LINE_CHARS:
            raise ValueError(f'small JSON line {i} of {len(line)} chars > {MAX_LINE_CHARS}')
    return text


def render_shards(d, rows, key, shard_rows=200):
    """Return {filename: bytes} for the dataset (shards + manifest.json); raise on any cap."""
    fields = list(rows[0].keys())
    assert fields[0] == key
    prev = None
    for r in rows:
        if list(r.keys()) != fields:
            raise ValueError(f'row {r.get(key)}: keys differ')
        if type(r[key]) is not int or (prev is not None and r[key] <= prev):
            raise ValueError(f'key {r[key]!r} not a strictly ascending int')
        prev = r[key]
    files, shards = {}, []
    for i in range(0, len(rows), shard_rows):
        part = rows[i:i + shard_rows]
        lines = [dumps_row(r) for r in part]
        for r, ln in zip(part, lines):
            if len(ln) > MAX_LINE_CHARS:
                raise ValueError(f'row {r[key]}: {len(ln)} chars > {MAX_LINE_CHARS}')
        b = ('\n'.join(lines) + '\n').encode('utf-8')
        if len(b) > MAX_SHARD_BYTES:
            raise ValueError(f'shard of {len(b)} bytes > {MAX_SHARD_BYTES}')
        name = f'ids-{part[0][key]:06d}-{part[-1][key]:06d}.jsonl'
        files[name] = b
        shards.append({'file': name, 'rows': len(part), 'key_min': part[0][key], 'key_max': part[-1][key],
                       'bytes': len(b), 'sha256': hashlib.sha256(b).hexdigest()})
    manifest = {'dataset': os.path.basename(os.path.normpath(d)), 'key': key, 'format': 'jsonl',
                'sorted_by': key, 'shard_rows': shard_rows, 'rows': len(rows),
                'bytes': sum(s['bytes'] for s in shards), 'fields': fields,
                'built_by': BUILT_BY, 'shards': shards}
    files['manifest.json'] = dump_small_json(manifest).encode('utf-8')
    return files


def read_shards(d):
    with open(os.path.join(d, 'manifest.json'), encoding='utf-8') as f:
        m = json.load(f)
    out = []
    for s in m['shards']:
        with open(os.path.join(d, s['file']), encoding='utf-8') as f:
            out.extend(json.loads(line) for line in f)
    return out


def load_table(base):
    """`base`.json if it exists, else the shard folder `base`/ (manifest.json). None if neither."""
    if os.path.exists(base + '.json'):
        with open(base + '.json', encoding='utf-8') as f:
            return json.load(f)
    if os.path.exists(os.path.join(base, 'manifest.json')):
        return read_shards(base)
    return None


# ---------------------------------------------------------------- text features

HEB_VAL = {c: v for c, v in zip('אבגדהוזחטיכלמנסעפצקרשת', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50,
                                                           60, 70, 80, 90, 100, 200, 300, 400])}
HEB_VAL.update({'ך': 20, 'ם': 40, 'ן': 50, 'ף': 80, 'ץ': 90})
QUOTES = '"\'״׳`‘’“”'
STOP = {'דה', 'שיעור', 'שעור', 'פרק', 'פרקים', 'חלק', 'סימן', 'תניא', 'ספר', 'המאמרים', 'מלוקט', 'שיחה',
        'לקוטי', 'שיחות', 'אמרים', 'אדמור', 'הזקן', 'זיע', 'ספרים', 'אידיש', 'ענינא', 'דיומא', 'פרשיות',
        'פרשת', 'נושאים', 'חלקים', 'ר', 'משה', 'אליהו', 'גורארי', 'על', 'של', 'ב', 'א', 'תורה', 'אור',
        'השם', 'ה', 'ענין', 'להבין', 'אגרת', 'שער', 'היחוד', 'והאמונה', 'התשובה', 'הקודש', 'המשך',
        'קונטרס', 'ישיבה', 'אנש', 'גירסא', 'עיון', 'אנגלית', 'רבינו', 'תורת', 'מונסי', 'היכל', 'מנחם'}


def gematria(word):
    return sum(HEB_VAL.get(c, 0) for c in word)


def heb_years(text):
    """Hebrew years written as letters (תשכ"ו -> 5726, תרס"ו -> 5666, תש"ו -> 5706)."""
    out = set()
    for tok in re.findall(r'[א-ת][א-ת' + re.escape(QUOTES) + r']{1,5}', text or ''):
        if not any(q in tok for q in QUOTES):
            continue
        w = ''.join(c for c in tok if c not in QUOTES)
        if w[:1] == 'ת' and w[1:2] in ('ר', 'ש') and 3 <= len(w) <= 4:
            v = gematria(w)
            if 600 <= v <= 799:
                out.add(5000 + v)
    return out


def num_years(text):
    return {int(y) for y in re.findall(r'(?<!\d)(5[67]\d\d)(?!\d)', text or '')}


def heb_tokens(text):
    t = text or ''
    for q in QUOTES:
        t = t.replace(q, '')
    toks = set(re.findall(r'[א-ת]+', t))
    return {w for w in toks if len(w) >= 3 and w not in STOP and not (w[:1] == 'ת' and w[1:2] in ('ר', 'ש')
                                                                       and len(w) <= 4)}


def heb_number(word):
    w = ''.join(c for c in (word or '') if c not in QUOTES)
    return gematria(w) if w and all(c in HEB_VAL for c in w) else None


def hm_part(item):
    t, fn = item['title'] or '', item['file_name'] or ''
    for rx, s in ((r'#\s*(\d+)', t), (r'_part_(\d+)$', fn), (r'^shiur_(\d+)_', fn), (r'^0(\d)-', fn),
                  (r'^(\d\d)-', fn), (r'^(\d+)-[A-Za-z]', t), (r'part (\d+)', t.lower()),
                  (r'-\s*(\d+)$', t.strip())):
        m = re.search(rx, s)
        if m:
            return int(m.group(1))
    return None


def perek_range(a, b=None):
    return frozenset(range(a, (b if b and b >= a else a) + 1)) if a else None


def heb_range(text):
    """'פרקים יח-כה' -> {18..25}; 'פרק ז' -> {7}."""
    m = re.search(r'פרקים\s+([א-ת"\'״׳]+)\s*-\s*([א-ת"\'״׳]+)', text or '')
    if m:
        return perek_range(heb_number(m.group(1)), heb_number(m.group(2)))
    m = re.match(r'פרק\s+([א-ת"\'״׳]+)$', (text or '').strip())
    return perek_range(heb_number(m.group(1))) if m else None


def hm_perek(item, cat_title):
    """The chapters an HM item covers, as a set (None when unknown)."""
    fn = item['file_name'] or ''
    m = re.search(r'perek_(\d+)_', fn) or re.search(r'chapter_(\d+)(?:-(\d+))?', fn)
    if m:
        return perek_range(int(m.group(1)), int(m.group(2)) if m.lastindex and m.lastindex > 1 and m.group(2) else None)
    return heb_range(cat_title)


def hm_ref(item):
    """`shiur_5_10-11_` -> '10-11' (the seif range the English re-uploads keep from the Drive name)."""
    m = re.match(r'^shiur_\d+_(?:perek_\d+_\d+_|(.+?)_)', item['file_name'] or '')
    return m.group(1).replace('__mp3cut.net', '').rstrip('_') if m and m.group(1) else None


def drive_perek(f):
    """The chapters a Drive file covers: `Perek 4 (2)`, `Perokim 1-12`, or a `פרקים ד-ה` folder/file name."""
    ps = [int(x) for x in re.findall(r'Perek (\d+)', f['part_ref'] or '')]
    m = re.match(r'Perek (\d+)', f['filename'])
    if ps or m:
        return frozenset(ps or [int(m.group(1))])
    m = re.search(r'Perokim (\d+)-(\d+)', f['filename'])
    if m:
        return perek_range(int(m.group(1)), int(m.group(2)))
    return heb_range(f['filename']) or heb_range(f['series']) or heb_range(f['book'])


WORKS = (('la', ('לקוטי אמרים', 'likkutei amorim', 'likutei_amarim', 'tanya shiur', 'תניא - סיכום', 'סיכום תניא')),
         ('shy', ('שער היחוד', 'shaar_hayichud', 'shaar hayichud')),
         ('it', ('אגרת התשובה', 'igeres_hateshuva', 'igeres hateshuva')),
         ('ik', ('אגרת הקודש', 'igeres_hakodesh')))
LATIN_STOP = {'shiur', 'perek', 'part', 'reb', 'moshe', 'eliyohu', 'eliyahu', 'gourarie', 'page', 'chapter',
              'tanya', 'with', 'from', 'the', 'and', 'mp3', 'wav', 'chelek', 'sicha', 'series'}


def work_keys(text):
    t = (text or '').lower()
    return {k for k, needles in WORKS if any(n in t for n in needles)}


def latin_tokens(text):
    return {w for w in re.findall(r'[a-z]{4,}', (text or '').lower()) if w not in LATIN_STOP}


HEB_CLS = {'ב': 'B', 'ג': 'G', 'ד': 'D', 'ז': 'Z', 'ח': 'X', 'ט': 'T', 'כ': 'KX', 'ך': 'X', 'ל': 'L', 'מ': 'M',
           'ם': 'M', 'נ': 'N', 'ן': 'N', 'ס': 'S', 'פ': 'P', 'ף': 'P', 'צ': 'C', 'ץ': 'C', 'ק': 'K', 'ר': 'R',
           'ש': 'S', 'ת': 'TS'}
LAT_CLS = {'b': 'B', 'v': 'B', 'g': 'G', 'd': 'D', 'z': 'Z', 'x': 'X', 't': 'T', 'k': 'K', 'c': 'K', 'q': 'K',
           'l': 'L', 'm': 'M', 'n': 'N', 's': 'S', 'p': 'P', 'f': 'P', 'r': 'R', 'C': 'C', 'X': 'X', 'S': 'S'}


def heb_skeleton(heading):
    """Consonant classes of a Hebrew heading (each a set of letters: ת is T or S), years and ד"ה dropped."""
    t = re.sub(r'ד["\'״׳]+ה', ' ', heading or '')
    out = []
    for w in re.findall(r'[א-ת"\'״׳]+', t):
        if heb_years(w) or not re.search(r'[א-ת]', w):
            continue
        w = ''.join(c for c in w if c not in QUOTES)
        for i, c in enumerate(w):
            if c == 'ו' and i == 0:
                out.append('B')
            elif c in HEB_CLS:
                out.append(HEB_CLS[c])
    return out


def lat_skeleton(title):
    t = re.sub(r'\(.*?\)|\d+|#', ' ', (title or '').lower())
    t = t.replace('ch', 'X').replace('kh', 'X').replace('sh', 'S').replace('tz', 'C').replace('ts', 'C')
    return [LAT_CLS[c] for c in t if c in LAT_CLS]


def skeleton_match(heb, lat, n=3):
    k = min(n, len(heb), len(lat))
    return k >= 2 and all(b in a for a, b in zip(heb[:k], lat[:k]))


def drive_scheme(fn):
    stem = re.sub(r'\.[A-Za-z0-9]+$', '', fn)
    return re.sub(r'\d.*$', '', stem).strip().lower().replace('שעור', 'שיעור')


# ---------------------------------------------------------------- inputs

def load_inputs():
    files = load_table(os.path.join(PROJ, 'data', 'catalog', 'files'))
    if files is None:
        sys.exit('gurari catalog not found (data/catalog/files.json or data/catalog/files/)')
    audio = load_table(os.path.join(PROJ, 'data', 'audio', 'files')) or []
    hs = load_table(os.path.join(PROJ, 'data', 'audio', 'header_survey'))
    hs_rows = hs['files'] if isinstance(hs, dict) else (hs or [])
    decoded = {a['drive_id']: a['source_duration_s'] for a in audio if a.get('source_duration_s')}
    est = {h['drive_id']: h.get('est_duration_s') for h in hs_rows
           if h.get('project', 'gurari') == 'gurari' and h.get('est_duration_s')}
    ch = os.path.join(MONO, 'chassidus', 'data')
    items = read_shards(os.path.join(ch, 'catalog', 'items'))
    cats = {c['id']: c for c in read_shards(os.path.join(ch, 'catalog', 'categories'))}
    uploaded = {}
    for m in read_shards(os.path.join(ch, 'hosting', 'media_head')):
        if m.get('last_modified'):
            uploaded[m['id']] = email.utils.parsedate_to_datetime(m['last_modified']).strftime('%Y-%m-%d')
    un = os.path.join(MONO, 'unified', 'data')
    recs = {r['rid']: r for r in read_shards(os.path.join(un, 'recordings'))}
    series = {s['ser_id']: s for s in read_shards(os.path.join(un, 'series'))}
    tp = read_shards(os.path.join(un, 'transcript_priority'))
    files = sorted(files, key=lambda f: (natural_key(f['drive_path']), f['drive_id']))
    return files, decoded, est, items, cats, uploaded, recs, series, tp


def natural_key(s):
    return tuple((0, int(p), '') if p.isdigit() else (1, 0, p.casefold()) for p in re.split(r'(\d+)', s) if p)


def cat_path(cats, cid):
    c = cats.get(cid)
    if not c:
        return str(cid)
    return ' / '.join(cats[p]['title'].strip() if p in cats else str(p) for p in c['path_ids'])


GENERIC = ('ענינא דיומא', 'נושאים', 'פרשיות', 'פרשת השבוע', 'Trending', 'התוועדות')


def main_category(item, cats):
    def score(cid):
        p = cat_path(cats, cid)
        return (cid == TRENDING, any(g in p for g in GENERIC), not ('ספרים' in p or 'Seforim' in p),
                -(cats[cid]['depth'] if cid in cats else 0), cid)
    return min(item['category_ids'], key=score) if item['category_ids'] else None


def build_pool(items, cats, uploaded, recs):
    pool = []
    for it in items:
        if not it['duration_s']:
            continue
        if it['author_id'] != AUTHOR_ID and not NAME_RE.search(it['file_name'] or ''):
            continue
        cid = main_category(it, cats)
        lang = cats[cid]['lang'] if cid in cats else None
        rec = recs.get(it['id'])
        ser = rec['series_id'] if rec else None
        ctitle = cats[cid]['title'] if cid in cats else ''
        up = uploaded.get(it['id'])
        batch = ('legacy' if up < LEGACY_BEFORE else 'plain') if up else ('legacy' if lang == 'yi' else 'plain')
        pool.append({
            'id': it['id'], 'title': (it['title'] or '').strip(), 'author_id': it['author_id'],
            'dur': it['duration_s'], 'lang': lang, 'uploaded': up, 'batch': batch,
            'cat': cid, 'cat_path': cat_path(cats, cid),
            'group': ser if ser else cid, 'group_kind': 'unified_series' if ser else 'hm_category',
            'part': hm_part(it), 'perek': hm_perek(it, ctitle), 'ref': hm_ref(it),
            'years': num_years(it['file_name']) | num_years(it['title']) | heb_years(it['title'])
                     | heb_years(cat_path(cats, cid)),
            'tokens': heb_tokens(it['title']) | heb_tokens(cat_path(cats, cid)),
            'file_name': it['file_name'] or '', 'rec': rec,
            'works': work_keys(cat_path(cats, cid) + ' ' + (it['title'] or '') + ' ' + (it['file_name'] or '')),
            'latin': latin_tokens(it['file_name']) | latin_tokens(it['title']),
            'lat_skel': lat_skeleton(re.sub(r'^\d+-', '', it['title'] or '')) if re.search(r'[A-Za-z]{3}', it['title'] or '') else [],
        })
    pool.sort(key=lambda h: h['id'])
    # sequence group: the HM group, except that the Trending dump is split by series title
    ranks = defaultdict(int)
    for h in pool:
        h['seq_group'] = f'{h["group"]}:{trending_key(h["title"])}' if h['cat'] == TRENDING else str(h['group'])
        h['hrank'] = ranks[h['seq_group']]
        ranks[h['seq_group']] += 1
    return pool


def trending_key(title):
    t = re.sub(r"new!|מאמר|ד''ה|ד\"ה", ' ', title.lower())
    m = re.search(r'[a-zא-ת]+', t)
    return m.group(0) if m else ''


def drive_rows(files, decoded, est):
    out = []
    for idx, f in enumerate(files):
        if not f.get('r2_audio_key'):
            continue
        durs = [(float(v), src) for v, src in ((decoded.get(f['drive_id']), 'decoded'),
                                               (est.get(f['drive_id']), 'header_estimate')) if v]
        if not durs:
            continue
        out.append({'f': f, 'durs': durs, 'idx': idx,
                    'years': heb_years(f['book']) | heb_years(f['series']) | num_years(f['filename']),
                    'tokens': heb_tokens(f['book']) | heb_tokens(f['series']),
                    'perek': drive_perek(f), 'scheme': drive_scheme(f['filename']),
                    'works': work_keys(f['folder_path'] + ' ' + f['filename']), 'latin': latin_tokens(f['filename']),
                    'heb_skel': heb_skeleton(f['book'])})
    # rank inside (folder, numbering scheme), in part-number order (unnumbered files: path order)
    seq = defaultdict(list)
    for d in out:
        f = d['f']
        d['dkey'] = (f['part_number'] if f['part_number'] is not None else 0, d['idx'])
        seq[(f['folder_path'], d['scheme'])].append(d)
    for ds in seq.values():
        for r, d in enumerate(sorted(ds, key=lambda d: d['dkey'])):
            d['drank'] = r
    return out


# ---------------------------------------------------------------- matching

def are_copies(a, b):
    return a['lang'] == b['lang'] and abs(a['dur'] - b['dur']) <= COPY_TOL and a['part'] == b['part']


def mid(h):
    lo, hi = WINDOWS[h['batch']]
    return (lo + hi) / 2


def agreement(d, h):
    """Title evidence that this Drive file and HM item are the same shiur.

    Returns (evidence strings, strong). `strong` (enough for tier B): the same work and perek, or the
    same maamar/series (shared Hebrew heading words, a transliterated heading that matches, shared
    Latin file-name words, or the same seif range) with no part number against it. A different year
    on the two sides cancels everything; a year alone is never enough."""
    f, ev = d['f'], []
    part_eq = f['part_number'] is not None and h['part'] is not None and f['part_number'] == h['part']
    part_ne = f['part_number'] is not None and h['part'] is not None and f['part_number'] != h['part']
    if part_eq:
        ev.append(f'part {h["part"]}')
    # same work, and the same chapters (or one chapter inside a Drive range of at most 3)
    perek = bool(d['perek'] and h['perek'] and d['works'] & h['works']
                 and (d['perek'] == h['perek'] or (len(h['perek']) == 1 and len(d['perek']) <= 3
                                                   and h['perek'] <= d['perek'])))
    if perek:
        ps = sorted(h['perek'])
        ev.append(f'perek {ps[0]}{"-" + str(ps[-1]) if len(ps) > 1 else ""} of '
                  f'{"/".join(sorted(d["works"] & h["works"]))}')
    series = []
    if h['ref'] and f['part_ref'] and h['ref'] == f['part_ref'].replace(' ', ''):
        series.append(f'ref {h["ref"]}')
    toks = d['tokens'] & h['tokens']
    if toks:
        series.append('words ' + ' '.join(sorted(toks)))
    if h['lat_skel'] and skeleton_match(d['heb_skel'], h['lat_skel']):
        series.append('transliterated heading')
    lat = d['latin'] & h['latin']
    if lat:
        series.append('latin ' + ' '.join(sorted(lat)))
    ev += series
    yrs = d['years'] & h['years']
    if yrs:
        ev.append('year ' + ','.join(str(y) for y in sorted(yrs)))
    if part_ne:
        ev.append(f'part {f["part_number"]}!={h["part"]}')
    year_ne = bool(d['years'] and h['years'] and not yrs)
    if year_ne:
        ev.append('year differs')
    strong = not year_ne and (perek or (bool(series) and not part_ne))
    return ev, strong


def best_chain(pairs):
    """pairs: (drive rank, HM rank, cost, payload). Longest chain rising in both ranks, each step at most
    MAX_GAP places on each side (so a chain cannot hop across a long folder or a big HM series);
    ties -> lower total cost."""
    pairs = sorted(pairs, key=lambda p: (p[0], p[1]))
    n = len(pairs)
    best = [(1, -p[2]) for p in pairs]
    prev = [-1] * n
    for i in range(n):
        for j in range(i):
            if 0 < pairs[i][0] - pairs[j][0] <= MAX_GAP and 0 < pairs[i][1] - pairs[j][1] <= MAX_GAP:
                cand = (best[j][0] + 1, best[j][1] - pairs[i][2])
                if cand > best[i]:
                    best[i], prev[i] = cand, j
    if not n:
        return []
    i = max(range(n), key=lambda k: (best[k], -k))
    chain = []
    while i >= 0:
        chain.append(pairs[i])
        i = prev[i]
    return chain[::-1]


def match(drives, pool, shift=0.0):
    """Return {drive_id: result} with tier A/B/C for every Drive file that has an in-window candidate."""
    cands = {}
    for d in drives:
        cs, used = [], {}
        for h in pool:
            lo, hi = WINDOWS[h['batch']]
            for v, src in d['durs']:
                if lo <= h['dur'] - (v + shift) <= hi:
                    cs.append(h)
                    used[h['id']] = (v + shift, src)
                    break
        if cs:
            cands[d['f']['drive_id']] = (d, cs, used)

    # tier A: chains per (folder, numbering scheme) x HM sequence group
    seqs = defaultdict(list)
    for did, (d, cs, used) in cands.items():
        f = d['f']
        for h in cs:
            cost = abs(h['dur'] - used[h['id']][0] - mid(h))
            seqs[(f['folder_path'], d['scheme'], h['seq_group'])].append((d['drank'], h['hrank'], cost, (did, h)))
    chain_of = defaultdict(list)  # drive_id -> [(h, chain_len, group)]
    for (folder, scheme, group), pairs in sorted(seqs.items()):
        remaining = pairs
        while True:
            ch = best_chain(remaining)
            if len(ch) < MIN_CHAIN:
                break
            taken = {p[3][0] for p in ch}
            for p in ch:
                chain_of[p[3][0]].append((p[3][1], len(ch), group))
            remaining = [p for p in remaining if p[3][0] not in taken]

    res = {}
    for did, (d, cs, used) in cands.items():
        if did in chain_of:
            hits = sorted(chain_of[did], key=lambda x: (-x[1], x[0]['cat'] == TRENDING, x[0]['id']))
            h, n, group = hits[0]
            copies = [x[0] for x in hits[1:] if x[0]['id'] != h['id']]
            others = [c for c in cs if c['id'] != h['id'] and are_copies(c, h) and c not in copies]
            ev, _ = agreement(d, h)
            note = [f'chain of {n} in HM sequence {group}'] + ev
            bad = [x[0]['id'] for x in hits[1:] if not are_copies(x[0], h)]
            if bad:
                note.append('also chained to non-copies ' + ','.join(map(str, bad)))
            res[did] = {'d': d, 'h': h, 'dur': used[h['id']], 'tier': 'A', 'method': 'seq_chain',
                        'copies': sorted({c['id'] for c in copies + others}), 'evidence': '; '.join(note),
                        'chain': n}
            continue
        # collapse re-uploads, then B/C
        groups = []
        for c in sorted(cs, key=lambda c: (c['cat'] == TRENDING, c['id'])):
            for g in groups:
                if are_copies(g[0], c):
                    g.append(c)
                    break
            else:
                groups.append([c])
        if len(groups) == 1:
            h = groups[0][0]
            ev, strong = agreement(d, h)
            tier = 'B' if strong else 'C'
            note = ['unique candidate'] + ev
            res[did] = {'d': d, 'h': h, 'dur': used[h['id']], 'tier': tier,
                        'method': 'unique_titled' if tier == 'B' else 'window_only',
                        'copies': sorted(c['id'] for c in groups[0][1:]), 'evidence': '; '.join(note),
                        'chain': 0}
        else:
            # several distinct recordings in the window: keep the one with title evidence if exactly one has it
            scored = []
            for g in groups:
                ev, strong = agreement(d, g[0])
                scored.append((strong, g, ev))
            good = [s for s in scored if s[0]]
            if len(good) == 1:
                _, g, ev = good[0]
                res[did] = {'d': d, 'h': g[0], 'dur': used[g[0]['id']], 'tier': 'B',
                            'method': 'titled_among_several',
                            'copies': sorted(c['id'] for c in g[1:]),
                            'evidence': '; '.join([f'{len(groups)} candidates, only this one titled'] + ev),
                            'chain': 0}
            else:
                g = min(groups, key=lambda g: (abs(g[0]['dur'] - used[g[0]['id']][0] - mid(g[0])), g[0]['id']))
                res[did] = {'d': d, 'h': g[0], 'dur': used[g[0]['id']], 'tier': 'C', 'method': 'ambiguous',
                            'copies': sorted(c['id'] for c in g[1:]),
                            'evidence': f'{len(groups)} candidates: ' + ','.join(str(x[0]['id']) for x in groups),
                            'chain': 0}
    return res


# ---------------------------------------------------------------- outputs

def build(check=False):
    files, decoded, est, items, cats, uploaded, recs, series, tp = load_inputs()
    pool = build_pool(items, cats, uploaded, recs)
    drives = drive_rows(files, decoded, est)
    res = match(drives, pool)

    # chance runs
    chance = {}
    for s in SHIFTS:
        r = match(drives, pool, shift=float(s))
        chance[str(s)] = dict(sorted(Counter(x['tier'] for x in r.values()).items()))
    tiers = Counter(x['tier'] for x in res.values())
    ext = Counter()
    ext_shifts = [s for s in range(-180, 181, 15) if abs(s) >= 30]
    for s in ext_shifts:
        ext.update(x['tier'] for x in match(drives, pool, shift=float(s)).values())
    chance_ext = {'shifts': f'+-30..+-180 s step 15 ({len(ext_shifts)} runs)',
                  'total': {t: ext.get(t, 0) for t in 'ABC'},
                  'mean': {t: round(ext.get(t, 0) / len(ext_shifts), 2) for t in 'ABC'}}
    chance_mean = {t: round(sum(c.get(t, 0) for c in chance.values()) / len(SHIFTS), 2) for t in 'ABC'}

    # Tier C is counted (summary, series table) but not written: the chance runs give more C rows than
    # the real run, so a C row says nothing about the file.
    ab_groups = {(x['d']['f']['folder_path'], x['h']['group']) for x in res.values() if x['tier'] in 'AB'}

    rows = []
    for did, x in res.items():
        if x['tier'] == 'C':
            continue
        d, h = x['d'], x['h']
        rec = h['rec']
        rows.append({
            'key': key40(did),
            'drive_id': did,
            'drive_path': d['f']['drive_path'],
            'hm_item_id': h['id'],
            'hm_title': h['title'],
            'hm_category_id': h['cat'],
            'hm_category_path': h['cat_path'],
            'hm_author_id': h['author_id'],
            'hm_copy_item_ids': x['copies'],
            'unified_rid': rec['rid'] if rec else None,
            'unified_series_id': rec['series_id'] if rec else None,
            'unified_speaker_id': rec['speaker_id'] if rec else None,
            'drive_duration_s': round(x['dur'][0], 1),
            'drive_duration_source': x['dur'][1],
            'hm_duration_s': h['dur'],
            'hm_upload_batch': h['batch'],
            'delta_s': round(h['dur'] - x['dur'][0], 1),
            'tier': x['tier'],
            'method': x['method'],
            'evidence': x['evidence'],
        })
    rows.sort(key=lambda r: r['key'])

    # series table: one row per (Drive folder, HM sequence group) with an A/B match, one per Drive
    # folder with none, one per HM sequence group no Drive folder matched
    all_matched = set()
    for x in res.values():
        if x['tier'] in 'AB':
            all_matched.add(x['h']['id'])
            all_matched.update(x['copies'])
    drive_by_folder = defaultdict(list)
    for d in drives:
        drive_by_folder[d['f']['folder_path']].append(d)
    folder_meta = {}
    for f in files:
        folder_meta.setdefault(f['folder_path'], f)
    seq_items = defaultdict(list)
    for h in pool:
        seq_items[h['seq_group']].append(h)
    cell = defaultdict(Counter)
    cell_items = defaultdict(set)
    deltas = defaultdict(list)
    for x in res.values():
        k = (x['d']['f']['folder_path'], x['h']['seq_group'])
        cell[k][x['tier']] += 1
        if x['tier'] in 'AB':
            deltas[k].append(x['h']['dur'] - x['dur'][0])
            cell_items[k].add(x['h']['id'])
            cell_items[k].update(x['copies'])

    def srow(fp, sg):
        meta = folder_meta.get(fp) if fp else None
        gi = seq_items.get(sg, []) if sg else []
        h = gi[0] if gi else None
        c = cell.get((fp, sg), Counter())
        if h is None:
            label = None
        elif h['group_kind'] == 'unified_series':
            label = series[h['group']]['label'] if h['group'] in series else h['cat_path']
        else:
            label = h['cat_path'] + (f' [{h["title"]}]' if h['cat'] == TRENDING else '')
        ids = {i['id'] for i in gi}
        dl = deltas.get((fp, sg))
        if c['A'] + c['B']:
            status = 'matched'
        elif sg is None:
            status = 'drive_only'
        else:
            status = 'hm_copies_only' if ids <= all_matched else 'hm_only'
        return {
            'key': key40(f'{fp}|{sg}'),
            'folder_path': fp,
            'collection': meta['collection'] if meta else None,
            'language': meta['language'] if meta else None,
            'drive_audio_files': len(drive_by_folder.get(fp, [])) if fp else None,
            'hm_group_id': h['group'] if h else None,
            'hm_group_kind': h['group_kind'] if h else None,
            'hm_group_label': label,
            'hm_lang': h['lang'] if h else None,
            'unified_series_id': h['group'] if h and h['group_kind'] == 'unified_series' else None,
            'hm_group_items': len(gi) if gi else None,
            'hm_group_items_matched': len(ids & cell_items[(fp, sg)]) if fp and gi else (
                len(ids & all_matched) if gi else None),
            'tier_a': c['A'],
            'tier_b': c['B'],
            'tier_c': c['C'],
            'median_delta_s': round(statistics.median(dl), 1) if dl else None,
            'status': status,
        }
    srows, seen_folders, seen_groups = [], set(), set()
    for (fp, sg), c in sorted(cell.items()):
        if c['A'] + c['B']:
            srows.append(srow(fp, sg))
            seen_folders.add(fp)
            seen_groups.add(sg)
    srows += [srow(fp, None) for fp in sorted(drive_by_folder) if fp not in seen_folders]
    srows += [srow(None, sg) for sg in sorted(seq_items) if sg not in seen_groups]
    srows.sort(key=lambda r: r['key'])

    # summary: HM items never matched, unified gains
    hm_unmatched = [h for h in pool if h['id'] not in all_matched]
    um_by_group = Counter((h['group'], h['cat_path'] if h['group_kind'] == 'hm_category'
                           else (series[h['group']]['label'] if h['group'] in series else h['cat_path']))
                          for h in hm_unmatched)
    spk = [r for r in recs.values() if r['speaker_id'] == AUTHOR_ID]
    no_work = {r['rid'] for r in spk if not r['work']}
    no_sec = {r['rid'] for r in spk if r['work'] and not r['section']}
    tp_rows = {t['rid']: t for t in tp}
    tp_spk = {rid for rid in tp_rows if rid in recs and (recs[rid]['speaker_id'] == AUTHOR_ID
                                                          or any(h['id'] == rid for h in pool))}
    ab_rows = [r for r in rows if r['tier'] in 'AB']
    ab_rids = set()
    for r in ab_rows:
        ab_rids.add(r['hm_item_id'])
        ab_rids.update(r['hm_copy_item_ids'])
    misattr = sorted({i for i in ab_rids if any(h['id'] == i and h['author_id'] != AUTHOR_ID for h in pool)})
    a_d = defaultdict(list)
    for r in ab_rows:
        if r['tier'] == 'A':
            a_d[r['hm_upload_batch']].append(r['delta_s'])
    coll = defaultdict(Counter)
    for d in drives:
        x = res.get(d['f']['drive_id'])
        t = x['tier'] if x else '-'
        coll[d['f']['collection']]['files'] += 1
        coll[d['f']['collection']][t] += 1
    summary = {
        'built_by': BUILT_BY,
        'windows_s': {k: list(v) for k, v in WINDOWS.items()},
        'legacy_before': LEGACY_BEFORE,
        'min_chain': MIN_CHAIN,
        'max_gap': MAX_GAP,
        'drive_audio_files_with_duration': len(drives),
        'drive_duration_sources': dict(sorted(Counter(d['durs'][0][1] for d in drives).items())),
        'hm_pool_items': len(pool),
        'hm_pool_by_author': {str(k): v for k, v in sorted(Counter(h['author_id'] for h in pool).items())},
        'hm_pool_by_lang_batch': dict(sorted(Counter(f'{h["lang"]}/{h["batch"]}' for h in pool).items())),
        'tiers': {t: tiers.get(t, 0) for t in 'ABC'},
        'rows_written': dict(sorted(Counter(r['tier'] for r in rows).items())),
        'chance_by_shift': chance,
        'chance_mean': chance_mean,
        'chance_extended': chance_ext,
        'chance_rate': {t: (round(chance_mean[t] / tiers[t], 3) if tiers.get(t) else None) for t in 'ABC'},
        'delta_s_tier_a': {k: {'n': len(v), 'median': round(statistics.median(v), 2),
                               'min': min(v), 'max': max(v)} for k, v in sorted(a_d.items())},
        'by_collection': {k: dict(sorted(v.items())) for k, v in sorted(coll.items())},
        'hm_items_matched_incl_copies': len(all_matched),
        'hm_items_unmatched': len(hm_unmatched),
        'hm_unmatched_by_group': [{'group': g, 'label': lab, 'items': n}
                                  for (g, lab), n in sorted(um_by_group.items(), key=lambda kv: (-kv[1], str(kv[0][0])))],
        'unified': {
            'speaker_recordings': len(spk),
            'no_work': len(no_work), 'no_work_matched': len(no_work & ab_rids),
            'no_section': len(no_sec), 'no_section_matched': len(no_sec & ab_rids),
            'transcript_priority_rows': len(tp_spk),
            'transcript_priority_resolved': len(tp_spk & ab_rids),
            'transcript_priority_resolved_by_reason': dict(sorted(Counter(
                '+'.join(tp_rows[r]['reasons']) for r in tp_spk & ab_rids).items())),
            'misattributed_matched_rids': misattr,
        },
    }

    outputs = {}
    for name, rws in (('hm', rows), ('series', srows)):
        for fn, b in render_shards(os.path.join(OUT, name), rws, 'key').items():
            outputs[os.path.join(OUT, name, fn)] = b
    outputs[os.path.join(OUT, 'summary.json')] = dump_small_json(summary).encode('utf-8')

    if check:
        bad = [p for p, b in outputs.items() if not os.path.exists(p) or open(p, 'rb').read() != b]
        for name in ('hm', 'series'):
            d = os.path.join(OUT, name)
            if os.path.isdir(d):
                bad += [os.path.join(d, fn) for fn in os.listdir(d) if os.path.join(d, fn) not in outputs]
        if bad:
            print('differs:', *bad, sep='\n  ')
            return 1
        print('OK: outputs are up to date')
        return 0
    for name in ('hm', 'series'):
        d = os.path.join(OUT, name)
        os.makedirs(d, exist_ok=True)
        for fn in os.listdir(d):
            if fn.startswith('ids-') and fn.endswith('.jsonl'):
                os.remove(os.path.join(d, fn))
    for p, b in sorted(outputs.items()):
        with open(p, 'wb') as f:
            f.write(b)
    print(json.dumps({'tiers': summary['tiers'], 'rows_written': summary['rows_written'],
                      'chance_mean': chance_mean, 'chance_rate': summary['chance_rate'],
                      'series_rows': len(srows)}, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(build(check='--check' in sys.argv))
