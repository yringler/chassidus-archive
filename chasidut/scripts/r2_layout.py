"""The readable R2 layout of chasidut.net's audio: one key per item, in folders, with English or transliterated names.

    python3 -I chasidut/scripts/r2_layout.py            # data/r2_layout/ + data/r2_layout.json; prints the planned moves
    python3 -I chasidut/scripts/test_r2_layout.py       # tests

Owner decision 2026-12-17: the audio sits in readable folders with readable file names, in our own structure, and a
committed map goes from site id to key. This script writes that map; `upload.py` uploads new items to the mapped key
and `upload.py relocate` moves objects already uploaded to their flat staging keys (`chasidutnet/audio/<id>.mp3`).
Rule, counts and examples: docs/r2-layout.md. Columns: data/README.md "r2_layout".

Key: chasidutnet/audio/<speaker>/<work>/[<section>/][<series>/][<year>/]<file>.mp3

  speaker  unified speakers name_en (`speaker_name_en`); `Various Speakers` for the site's "רבנים שונים" list
           (`various`); `Unknown Speaker` (`unknown`)
  work     the item's leaf work sid, label_en (`work_label`); else a topic its site category maps to
           (topic:halacha, topic:tehillim, topic:tefila: `topic_label`); else the site category's hand name
           (data/layout_names.json `categories`, `category_hand`); `Uncategorized` for the items in no category (`none`)
  section  the item's most specific section of that work: label_en (`section_label`), short_en (`section_short`),
           the hand table (`section_hand`); none when the item has no section of the folder's work
  series   the item's series (the site's subcategory per speaker), named by the hand table by subcategory id (`hand`),
           else by the labels of the subcategory's own sids not already shown above (`sid_label`), else by
           transliterating its Hebrew name (`translit`); skipped when the subcategory's sids are all shown already
           (`repeats`: a Tanya chapter under its chapter folder) or the series is a whole category (`category`)
  year     only in a leaf folder that would hold more than SPLIT_OVER files: the upload year (`upload_year`)
  file     `<series_pos, 3 digits> - <title> (<id>).mp3` (`a<id>` for the site's audio section); the upload day
           instead of the position for an item in no series. The title is transliterated (translit()).

Stability: rows already in data/r2_layout/ are kept as they are (key, layout_version, folder columns); only items with
no row get a key, and a new key reuses an existing folder's spelling (folders compare case-insensitively). A different
layout means a new LAYOUT_VERSION and a deliberate relayout (`--relayout`), then `upload.py relocate`.

Transliteration (translit(), one place): unified's quote rules, then per token: a number after a number word
(פרק, חלק, סימן, ...) or written with quote marks, a bare Hebrew year (archive_rules.bare_year), a lone letter, or an
unknown two-letter numeral -> digits; a word or phrase of the hand table (layout_names.json `words`), of unified's
subject labels (parsha, calendar, topic, work, person, rebbe, genre: label_he -> label_en) or of unified's speakers
(name_he -> name_en without the title); a known word behind a one-letter prefix (ו ה ב ל מ ש כ); else the letter rule
translit_word() (consonants by position, ו and י as vowels between consonants, `a` between two consonants).
"""
from __future__ import annotations

import argparse
import collections
import datetime
import json
import os
import re
import sys
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
MONO = os.path.dirname(PROJ)
DATA = os.path.join(PROJ, 'data')
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(MONO, 'otzer', 'scripts'))
import archive_rules as AR  # noqa: E402
import r2keys  # noqa: E402
import shards  # noqa: E402

BY = 'chasidut/scripts/r2_layout.py'
LAYOUT_VERSION = 1
ROOT = r2keys.PREFIX + 'audio/'
SPLIT_OVER = 500          # a leaf folder with more files than this is split by upload year
MAX_SEG = 80              # characters in one path segment
MAX_KEY = 300             # characters in a whole key
NAMES_PATH = os.path.join(DATA, 'layout_names.json')
LAYOUT_DIR = os.path.join(DATA, 'r2_layout')
SUMMARY_PATH = os.path.join(DATA, 'r2_layout.json')

COLS = ['key', 'kind', 'id', 'r2_key', 'layout_version', 'speaker_folder', 'speaker_method', 'work_folder',
        'work_method', 'section_folder', 'section_method', 'series_folder', 'series_method', 'year_folder',
        'year_method', 'file_name', 'file_prefix_method', 'title_method', 'assigned']

UNKNOWN_SPEAKER = 'Unknown Speaker'
VARIOUS_SPEAKERS = 'Various Speakers'
UNCATEGORIZED = 'Uncategorized'

# ---------------------------------------------------------------- safe names

SAFE = re.compile(r"[^A-Za-z0-9 \-_.,()']")


def safe_segment(s, maxlen=MAX_SEG):
    """One path segment: ASCII letters, digits, space and - _ . , ( ) ' only; no '/'; whitespace collapsed; no
    leading or trailing dots, spaces or dashes; at most maxlen characters (cut at a word where possible).
    Builds on gurari/baras build_catalog.sanitize_segment + key_segment (control characters out, '/' and '\\' to
    '-', whitespace collapsed, trailing dots and spaces off), narrowed to ASCII."""
    s = ''.join(ch for ch in (s or '') if unicodedata.category(ch) != 'Cc')
    s = s.replace('\\', '-').replace('/', '-').replace('–', '-').replace('—', '-').replace('"', "'")
    s = s.replace('’', "'").replace('‘', "'").replace('׳', "'").replace('״', "'")
    s = unicodedata.normalize('NFKD', s)
    s = ''.join(ch for ch in s if not unicodedata.combining(ch))
    s = SAFE.sub(' ', s)
    s = re.sub(r'\s+', ' ', s)
    s = re.sub(r'(\s*-\s*)+', lambda m: ' - ' if m.group(0).strip() == '-' and ' ' in m.group(0) else m.group(0), s)
    s = re.sub(r'\(\s*\)', ' ', s)
    s = re.sub(r'\s+', ' ', s).strip(' .-,')
    if len(s) > maxlen:
        cut = s[:maxlen + 1].rsplit(' ', 1)[0] if ' ' in s[:maxlen + 1] else s[:maxlen]
        s = cut[:maxlen].strip(' .-,')
    return s


# ---------------------------------------------------------------- transliteration

HEB = re.compile(r'[\u05d0-\u05ea]')
TOKEN = re.compile(r"[\u05d0-\u05ea]+(?:[\"'][\u05d0-\u05ea]+)*['\"]?|[A-Za-z0-9]+(?:'[A-Za-z]+)?|[-()]")
NUMBER_WORDS = {'פרק', 'פרקים', 'חלק', 'סימן', 'אות', 'שיעור', 'מאמר', 'פסוק', 'דף', 'טור', 'עמוד', 'שיחה', 'סעיף',
                'סיעף', 'מזמור', 'קפיטל', 'אגרת', 'מכתב'}
PREFIX_LAT = {'ו': "V'", 'ה': 'Ha', 'ב': "B'", 'ל': "L'", 'מ': "M'", 'ש': "Sh'", 'כ': "K'", 'ד': "D'"}
FINALS = str.maketrans('ךםןףץ', 'כמנפצ')
CONS = {'ב': ('b', 'v'), 'ג': ('g', 'g'), 'ד': ('d', 'd'), 'ה': ('h', 'h'), 'ז': ('z', 'z'), 'ח': ('ch', 'ch'),
        'ט': ('t', 't'), 'כ': ('k', 'ch'), 'ל': ('l', 'l'), 'מ': ('m', 'm'), 'נ': ('n', 'n'), 'ס': ('s', 's'),
        'פ': ('p', 'f'), 'צ': ('tz', 'tz'), 'ק': ('k', 'k'), 'ר': ('r', 'r'), 'ש': ('sh', 'sh'), 'ת': ('t', 's')}


def translit_word(w):
    """Letter rule for a Hebrew word no table knows (deterministic, unvocalized text, Ashkenazi consonants):
    ב כ פ ת are b k p t at the start of the word and v ch f s after it; א and ע are `a` (silent before ו or י);
    ו is `v` at the start, doubled or after a vowel, else `o`; י is `y` at the start or after a vowel, `ei` doubled,
    else `i`; a final ה after a consonant is `ah`; two consonants in a row get an `a` between them.
    'גופין' -> 'Gofin', 'שלום' -> 'Shalom', 'פרקש' -> 'Parakash' (the hand table has the real spellings)."""
    w = (w or '').translate(FINALS)
    w = re.sub(r"[\"']", '', w)
    out, prev_vowel, i = [], True, 0
    while i < len(w):
        ch, nxt, first = w[i], w[i + 1] if i + 1 < len(w) else '', i == 0
        if ch in 'אע':
            out.append('' if nxt in ('ו', 'י') else 'a')
            prev_vowel = True
        elif ch == 'ו':
            if nxt == 'ו':
                out.append(('a' if not prev_vowel else '') + 'v')
                i += 1
                prev_vowel = False
            elif first or prev_vowel:
                out.append('v')
                prev_vowel = False
            else:
                out.append('o')
                prev_vowel = True
        elif ch == 'י':
            if nxt == 'י':
                out.append('ei')
                i += 1
                prev_vowel = True
            elif first or prev_vowel:
                out.append('y')
                prev_vowel = False
            else:
                out.append('i')
                prev_vowel = True
        elif ch == 'ה' and i == len(w) - 1 and not first:
            out.append('ah' if not prev_vowel else 'h')
            prev_vowel = False
        elif ch in CONS:
            c = CONS[ch][0 if first else 1]
            if not prev_vowel and not first:
                out.append('a')
            out.append(c)
            prev_vowel = False
        i += 1
    s = ''.join(out)
    return s[:1].upper() + s[1:]


def numeral(tok, u):
    """1..999 when tok (quotes ignored) is a Hebrew numeral in canonical letter order (יב, ט"ו, קעח), else None."""
    t = u.N.unfinal(u.N.strip_quotes(tok))
    v = u.N.gem(t)
    if not v or v > 999 or u.S.heb_num(v) != t:
        return None
    return v


class Translit:
    """Hebrew text -> Latin, with the tables loaded once. Call .text(s) -> (latin, method); method is
    `translit_dict` (every Hebrew word from a table or a number), `translit_letters` (some by the letter rule),
    `latin` (no Hebrew), `none` (empty)."""

    def __init__(self, words, subject_rows=(), speaker_rows=()):
        self.u = AR.unified()
        self.table = {}          # key (quotes stripped, tokens joined by one space) -> (latin, source)
        facets = ['parsha', 'calendar', 'topic', 'work', 'person', 'rebbe', 'genre', 'chumash']
        for r in sorted(subject_rows, key=lambda r: (facets.index(r['facet']) if r['facet'] in facets else 99, r['sid'])):
            if r['facet'] in facets and r.get('label_en') and r.get('label_he'):
                k = self.key(r['label_he'])
                if len(k) > 1 and k not in self.table:
                    self.table[k] = (r['label_en'], 'subject')
        for k, (en, src) in list(self.table.items()):     # 'ג אדר ב': a day of Adar II ('ג אדר' alone is Adar)
            if src == 'subject' and re.fullmatch(r'\S+ אדר', k) and f'{k} ב' not in self.table:
                self.table[f'{k} ב'] = (f'{en} II', 'subject')
        for r in sorted(speaker_rows, key=lambda r: r['speaker_id']):
            he = re.sub(r"^(ר'|הרב|רבי|הרה\"ח|הרה\"ת)\s+", '', self.u.N.unify_quotes(r.get('name_he') or ''))
            en = re.sub(r'^(Reb|Rabbi|Rav|R\.)\s+', '', r.get('name_en') or '')
            k = self.key(he)
            if ' ' in k and en and k not in self.table:
                self.table[k] = (en, 'speaker')
        for he, en in words.items():
            self.table[self.key(he)] = (en, 'hand')
        self.maxlen = max([k.count(' ') + 1 for k in self.table] or [1])

    def key(self, s):
        s = self.u.N.strip_quotes(self.u.N.unify_quotes(s or ''))
        return re.sub(r'\s+', ' ', s).strip()

    def text(self, s):
        s = self.u.N.unify_quotes(self.u.N.strip_marks(s or '')).replace('–', '-').replace('—', '-')
        toks = TOKEN.findall(s)
        if not toks:
            return '', 'none'
        out, letters, heb, i = [], 0, 0, 0
        prev_he = ''
        while i < len(toks):
            t = toks[i]
            if not HEB.search(t):
                out.append(t)
                prev_he = ''
                i += 1
                continue
            heb += 1
            bare = self.key(t)
            # a number after a number word, or written with quote marks (ט"ו, תשמ"ה)
            if prev_he in NUMBER_WORDS and numeral(t, self.u):
                out.append(str(numeral(t, self.u)))
                prev_he, i = bare, i + 1
                continue
            # the longest phrase of the tables starting here
            hit = None
            for n in range(min(self.maxlen, len(toks) - i), 1, -1):
                k = ' '.join(self.key(x) for x in toks[i:i + n])
                if k in self.table:
                    hit = (n, self.table[k][0])
                    break
            if hit:
                if hit[1] != '-':
                    out.append(hit[1])
                heb += hit[0] - 1
                prev_he, i = self.key(toks[i + hit[0] - 1]), i + hit[0]
                continue
            num = None
            if '"' in t:
                num = AR.bare_year(t) or numeral(t, self.u)
            elif len(bare) == 1 and not t.endswith("'") and bare != 'ר':      # a lone ר is Reb, not 200
                num = numeral(t, self.u)
            if num:
                out.append(str(num))
            elif bare in self.table:
                if self.table[bare][0] != '-':
                    out.append(self.table[bare][0])
            elif AR.bare_year(t):
                out.append(str(AR.bare_year(t)))
            elif len(bare) == 2 and (numeral(t, self.u) or 100) < 100:
                out.append(str(numeral(t, self.u)))
            elif len(bare) >= 3 and bare[0] in PREFIX_LAT and bare[1:] in self.table and self.table[bare[1:]][0] != '-':
                rest = self.table[bare[1:]][0]
                out.append(PREFIX_LAT[bare[0]] + (rest if bare[0] == 'ה' else rest[:1].upper() + rest[1:]))
            elif len(bare) >= 4 and bare[0] in PREFIX_LAT and bare[1] == 'ה' and bare[2:] in self.table \
                    and self.table[bare[2:]][0] != '-':
                rest = self.table[bare[2:]][0]
                out.append(PREFIX_LAT[bare[0]] + 'Ha' + rest[:1].upper() + rest[1:])
            else:
                out.append(translit_word(t))
                letters += 1
            prev_he, i = bare, i + 1
        latin = ' '.join(x for x in out if x)
        if latin.count('(') != latin.count(')'):
            latin = latin.replace('(', ' ').replace(')', ' ')
        latin = re.sub(r'\(\s+', '(', re.sub(r'\s+\)', ')', latin))
        latin = re.sub(r'\s+', ' ', latin).strip(' -')
        latin = latin[:1].upper() + latin[1:]
        if not heb:
            return latin, 'latin' if latin else 'none'
        return latin, 'translit_letters' if letters else 'translit_dict'


# ---------------------------------------------------------------- the folder levels

def ancestors(sid, S):
    out = []
    p = S.get(sid, {}).get('parent_sid')
    while p and p not in out:
        out.append(p)
        p = S.get(p, {}).get('parent_sid')
    return out


def leaf(sids, S):
    """The sids of the list that are no other listed sid's ancestor, sorted by (ord, sid)."""
    above = {a for s in sids for a in ancestors(s, S)}
    return sorted((s for s in sids if s not in above), key=lambda s: (S.get(s, {}).get('ord') or 0, s))


def speaker_level(row, item, SP):
    sid = row['unified_speaker_id']
    if sid and SP.get(sid, {}).get('name_en'):
        return SP[sid]['name_en'], 'speaker_name_en'
    if item.get('speaker_method') == 'site_teacher_list_various':
        return VARIOUS_SPEAKERS, 'various'
    return UNKNOWN_SPEAKER, 'unknown'


def work_level(row, item, S, names, tr):
    """(folder, method, the sid it shows or None)."""
    works = leaf(row['work'], S)
    if works:
        w = works[0]
        if S[w].get('label_en'):
            return S[w]['label_en'], 'work_label', w
        return tr.text(S[w]['label_he'])[0], 'work_translit', w
    topics = sorted(t for t in row['topics'] if row['subject_methods'].get(t) == 'category_map'
                    and S.get(t, {}).get('label_en'))
    if topics:
        return S[topics[0]]['label_en'], 'topic_label', topics[0]
    cats = item.get('categories') or []
    if cats:
        name = names['categories'].get(cats[0])
        if name:
            return name, 'category_hand', None
        return tr.text(cats[0])[0], 'category_translit', None
    return UNCATEGORIZED, 'none', None


def section_level(row, work_sid, S, names, tr):
    """The item's most specific section under the work folder's work: (folder, method, sid), or ('', 'none', None)."""
    if not work_sid or not work_sid.startswith('work:'):
        return '', 'none', None
    secs = [s for s in leaf(row['section'], S) if work_sid in ancestors(s, S)]
    if not secs:
        return '', 'none', None
    s = secs[0]
    r = S[s]
    if r.get('label_en'):
        return r['label_en'], 'section_label', s
    if r.get('short_en'):
        return r['short_en'], 'section_short', s
    if s in names['sections']:
        return names['sections'][s], 'section_hand', s
    return tr.text(r['label_he'])[0], 'section_translit', s


SERIES_FACET_ORDER = ['piece', 'section', 'parsha', 'calendar', 'topic', 'person', 'work', 'tag', 'year']


def series_label(row, ser, shown, S):
    """Labels of the subcategory's own sids (set by subcategory_map / subcategory_rule, not by the category) that the
    folders above do not show. Returns (label, 'sid_label'), ('', 'repeats') when all of them are shown, or
    ('', 'no_sids') when the subcategory has none of its own."""
    own = [s for s in ser['sids'] if row['subject_methods'].get(s) in ('subcategory_map', 'subcategory_rule')
           and S.get(s, {}).get('facet') not in ('rebbe', 'genre')]
    own = leaf(own, S)
    if not own:
        return '', 'no_sids'
    seen = set(shown)
    for s in shown:
        seen.update(ancestors(s, S))
    rest = [s for s in own if s not in seen]
    if not rest:
        return '', 'repeats'
    rest = [s for s in rest if not (s.startswith('year:') and any(f':{s[5:]}:' in o for o in rest))]
    labels = []
    for s in sorted(rest, key=lambda s: (SERIES_FACET_ORDER.index(S[s]['facet']) if S[s]['facet'] in SERIES_FACET_ORDER
                                         else 50, S[s].get('ord') or 0, s)):
        lab = S[s].get('label_en') or S[s].get('short_en')
        if not lab:
            return '', 'no_label'
        labels.append(lab)
    return ' '.join(labels), 'sid_label'


def file_name(row, item, title):
    """`<series_pos:03d> - <title> (<id>).mp3`, the upload day instead of the position outside a series; the title cut
    at a word so the name fits MAX_SEG."""
    idt = f"a{item['id']}" if item['kind'] == 'audio' else str(item['id'])
    if row.get('series_pos'):
        prefix, pm = f"{row['series_pos']:03d}", 'series_pos'
    else:
        prefix, pm = item.get('added') or '0000-00-00', 'upload_date'
    tail = f' ({idt}).mp3'
    room = MAX_SEG - len(prefix) - 3 - len(tail)
    t = safe_segment(title, room) if title else ''
    name = f'{prefix} - {t}{tail}' if t else f'{prefix}{tail}'
    return name, pm


# ---------------------------------------------------------------- build

def load_inputs():
    items = shards.read_shards(os.path.join(DATA, 'items'))
    ids = {r['key']: r for r in shards.read_shards(os.path.join(DATA, 'archive_ids'))}
    series = {r['series_key']: r for r in shards.read_shards(os.path.join(DATA, 'series'))}
    subs = {r['sub_id']: r for r in shards.read_shards(os.path.join(DATA, 'subcategories'))}
    S = {r['sid']: r for r in shards.read_shards(os.path.join(MONO, 'unified', 'data', 'subjects'))}
    SP = {r['speaker_id']: r for r in shards.read_shards(os.path.join(MONO, 'unified', 'data', 'speakers'))}
    with open(NAMES_PATH, encoding='utf-8') as f:
        names = json.load(f)
    return items, ids, series, subs, S, SP, names


def read_existing(d=LAYOUT_DIR):
    if not os.path.exists(os.path.join(d, 'manifest.json')):
        return {}
    return {r['key']: r for r in shards.read_shards(d)}


class Folders:
    """Folder spellings per parent, compared case-insensitively: the first spelling seen wins, so the same folder never
    appears twice in two cases (existing keys are registered first)."""

    def __init__(self):
        self.seen = {}

    def register_key(self, key):
        parts = key[len(ROOT):].split('/')[:-1]
        parent = ''
        for p in parts:
            self.seen.setdefault((parent.casefold(), p.casefold()), p)
            parent = f'{parent}/{self.seen[(parent.casefold(), p.casefold())]}'

    def name(self, parent, p):
        return self.seen.setdefault((parent.casefold(), p.casefold()), p)


def sub_label(name):
    """A subcategory name ready to transliterate: archive_rules.clean_label, less its last word when the site cut the
    name short (archive_rules.truncated: 'גדול יהיה כבוד הבית הזה ת...' loses the 'ת')."""
    s = AR.clean_label(name)
    if AR.truncated(name) and ' ' in s:
        s = s.rsplit(' ', 1)[0]
    return s


def split_leaves(size, flat_existing=(), split_existing=()):
    """Leaf folders whose files go into upload-year subfolders: over SPLIT_OVER files, unless the committed layout
    already has files directly in it (their keys never move: such a folder stays flat and is reported), plus every
    folder the committed layout already split."""
    return {leaf for leaf, n in size.items() if n > SPLIT_OVER and leaf not in set(flat_existing)} | set(split_existing)


def plan_row(it, row, ser, ctx):
    """The levels of one item before the year split: dict of the COLS folder fields and the leaf parts."""
    S, SP, names, tr = ctx['S'], ctx['SP'], ctx['names'], ctx['tr']
    spk, spm = speaker_level(row, it, SP)
    work, wm, wsid = work_level(row, it, S, names, tr)
    sec, sm, ssid = section_level(row, wsid, S, names, tr)
    sname, serm = '', 'none'
    if ser and ser.get('sub_id') is not None:
        sub_id = ser['sub_id']
        hand = names['subcategories'].get(str(sub_id))
        if hand:
            sname, serm = hand, 'hand'
        else:
            shown = [x for x in (wsid, ssid) if x]
            lab, how = series_label(row, ser, shown, S)
            if how == 'sid_label':
                sname, serm = lab, 'sid_label'
            elif how == 'repeats':
                sname, serm = '', 'repeats'
            else:
                sname, serm = tr.text(sub_label(ser['sub_name']))[0], 'translit'
    elif ser:
        serm = 'category'
    title, tm = tr.text(it['title_he'])
    return {'speaker_folder': safe_segment(spk) or UNKNOWN_SPEAKER, 'speaker_method': spm,
            'work_folder': safe_segment(work) or UNCATEGORIZED, 'work_method': wm,
            'section_folder': safe_segment(sec), 'section_method': sm,
            'series_folder': safe_segment(sname), 'series_method': serm if safe_segment(sname) or serm in ('repeats', 'category', 'none') else 'empty',
            'title': title, 'title_method': tm,
            'sub_id': ser.get('sub_id') if ser else None}


def build(relayout=False, existing=None, today=None, write=True):
    items, ids, series, subs, S, SP, names = load_inputs()
    tr = Translit(names['words'], S.values(), SP.values())
    ctx = {'S': S, 'SP': SP, 'names': names, 'tr': tr}
    existing = {} if relayout else (read_existing() if existing is None else existing)
    today = today or datetime.date.today().isoformat()

    # every item is planned (the series-name clash check below looks at all of them, so an item gets the same name
    # whether or not its siblings are already assigned); only items with no committed row are assigned
    every = {}
    for it in items:
        row = ids[it['key']]
        every[it['key']] = plan_row(it, row, series.get(row['series_key']), ctx)

    # series folders named by sid labels: two subcategories under one parent with the same name fall back to
    # transliterating their own names (a sid label must not merge two of the site's series)
    groups = collections.defaultdict(set)
    for k, p in every.items():
        if p['series_method'] == 'sid_label':
            groups[(p['speaker_folder'], p['work_folder'], p['section_folder'], p['series_folder'].casefold())].add(p['sub_id'])
    clash = {g for g, v in groups.items() if len(v) > 1}
    plans = {k: p for k, p in every.items() if k not in existing}
    merged = []
    for k, p in plans.items():
        g = (p['speaker_folder'], p['work_folder'], p['section_folder'], p['series_folder'].casefold())
        if p['series_method'] == 'sid_label' and g in clash:
            ser = series[ids[k]['series_key']]
            name = safe_segment(tr.text(sub_label(ser['sub_name']))[0])
            merged.append((k, p['series_folder'], name))
            p['series_folder'], p['series_method'] = name, 'translit_clash'

    # case-insensitive folder spellings: existing keys first, then new items in key order
    F = Folders()
    for r in sorted(existing.values(), key=lambda r: r['key']):
        F.register_key(r['r2_key'])
    for k in sorted(plans):
        p = plans[k]
        parent = ''
        for f in ('speaker_folder', 'work_folder', 'section_folder', 'series_folder'):
            if p[f]:
                p[f] = F.name(parent, p[f])
                parent = f'{parent}/{p[f]}'
        p['leaf'] = parent

    # leaf folder sizes (existing + new); a leaf over SPLIT_OVER splits by upload year, and one already split in the
    # committed layout keeps splitting
    size = collections.Counter()
    split_existing, flat_existing = set(), set()
    for r in existing.values():
        rel = '/' + r['r2_key'][len(ROOT):].rsplit('/', 1)[0]
        if r.get('year_folder'):
            rel = rel.rsplit('/', 1)[0]
            split_existing.add(rel)
        else:
            flat_existing.add(rel)
        size[rel] += 1
    for p in plans.values():
        size[p['leaf']] += 1
    by_item = {it['key']: it for it in items}
    split = split_leaves(size, flat_existing, split_existing)

    out = dict(existing)
    used = {r['r2_key'].casefold() for r in existing.values()}
    collisions = []
    for k in sorted(plans):
        p, it, row = plans[k], by_item[k], ids[k]
        yf, ym = '', 'none'
        if p['leaf'] in split:
            yf, ym = F.name(p['leaf'], (it.get('added') or '0000')[:4]), 'upload_year'
        fname, pm = file_name(row, it, p['title'])
        parts = [x for x in (p['speaker_folder'], p['work_folder'], p['section_folder'], p['series_folder'], yf) if x]
        key = ROOT + '/'.join(parts) + '/' + fname
        while len(key) > MAX_KEY:
            room = len(fname) - (len(key) - MAX_KEY) - 1
            fname = file_name(row, it, safe_segment(p['title'], max(0, room - 20)))[0]
            key = ROOT + '/'.join(parts) + '/' + fname
            if room <= 20:
                break
        n = 2
        base = key
        while key.casefold() in used:
            collisions.append((k, base))
            key = base[:-4] + f' ({n}).mp3'
            n += 1
        used.add(key.casefold())
        r2keys.check_key(key)
        out[k] = {'key': k, 'kind': it['kind'], 'id': it['id'], 'r2_key': key, 'layout_version': LAYOUT_VERSION,
                  'speaker_folder': p['speaker_folder'], 'speaker_method': p['speaker_method'],
                  'work_folder': p['work_folder'], 'work_method': p['work_method'],
                  'section_folder': p['section_folder'], 'section_method': p['section_method'],
                  'series_folder': p['series_folder'], 'series_method': p['series_method'],
                  'year_folder': yf, 'year_method': ym, 'file_name': fname, 'file_prefix_method': pm,
                  'title_method': p['title_method'], 'assigned': today}

    rows = [out[k] for k in sorted(out)]
    check_rows(rows, {it['key'] for it in items})
    summary = summarize(rows, split, names, by_item)
    run = {'assigned': len(plans), 'series_name_clashes': len(merged), 'key_collisions': len(collisions)}
    if write:
        shards.write_shards(LAYOUT_DIR, rows, 'key', shard_rows=200, built_by=BY)
        shards.write_small_json(SUMMARY_PATH, summary)
    return rows, summary, run


SAFE_KEY = re.compile(r"[A-Za-z0-9 \-_.,()'/]+")


def check_rows(rows, item_keys):
    """Every item has a row; keys are unique (also ignoring case), ASCII-safe, within the caps, pass r2keys.check_key."""
    assert {r['key'] for r in rows} >= item_keys, 'an item has no layout row'
    seen = set()
    for r in rows:
        k = r['r2_key']
        r2keys.check_key(k)
        assert k.startswith(ROOT), k
        assert SAFE_KEY.fullmatch(k), f'unsafe character in {k!r}'
        assert len(k) <= MAX_KEY, f'key over {MAX_KEY}: {k!r}'
        for seg in k.split('/'):
            assert seg and len(seg) <= MAX_SEG and seg == seg.strip() and not seg.endswith('.') and '  ' not in seg, \
                f'bad segment {seg!r} in {k!r}'
        assert k.casefold() not in seen, f'key used twice: {k!r}'
        seen.add(k.casefold())
        assert list(r) == COLS, list(r)


def summarize(rows, split, names, by_item):
    C = collections.Counter
    leaf = C(r['r2_key'].rsplit('/', 1)[0][len(ROOT):] for r in rows)
    folders = {lvl: len({'/'.join(r['r2_key'][len(ROOT):].split('/')[:i + 1]) for r in rows
                         if len(r['r2_key'][len(ROOT):].split('/')) > i + 1})
               for i, lvl in enumerate(['speaker', 'work', 'level3', 'level4', 'level5'])}
    ser_names = {}
    for r in rows:
        if r['series_folder']:
            ser_names[(r['speaker_folder'], r['work_folder'], r['section_folder'], r['series_folder'])] = r['series_method']
    sizes = sorted(leaf.values(), reverse=True)
    return {
        'built_by': BY,
        'layout_version': LAYOUT_VERSION,
        'root': ROOT,
        'rule': 'chasidutnet/audio/<speaker>/<work>/[<section>/][<series>/][<upload year>/]<series_pos 3 digits> - '
                '<title> (<id>).mp3; docs/r2-layout.md',
        'items': len(rows),
        'by_layout_version': dict(sorted(C(str(r['layout_version']) for r in rows).items())),
        'speaker_method': dict(sorted(C(r['speaker_method'] for r in rows).items())),
        'work_method': dict(sorted(C(r['work_method'] for r in rows).items())),
        'section_method': dict(sorted(C(r['section_method'] for r in rows).items())),
        'series_method': dict(sorted(C(r['series_method'] for r in rows).items())),
        'year_method': dict(sorted(C(r['year_method'] for r in rows).items())),
        'file_prefix_method': dict(sorted(C(r['file_prefix_method'] for r in rows).items())),
        'title_method': dict(sorted(C(r['title_method'] for r in rows).items())),
        'folders_by_depth': {'1_speaker': folders['speaker'], '2_work': folders['work'], '3': folders['level3'],
                             '4': folders['level4'], '5': folders['level5'], 'leaf': len(leaf)},
        'series_folder_names': dict(sorted(C(ser_names.values()).items())),
        'hand_tables': {'categories': len(names['categories']), 'sections': len(names['sections']),
                        'subcategories': len(names['subcategories']), 'words': len(names['words'])},
        'leaf_folder_files': {'max': sizes[0], 'median': sizes[len(sizes) // 2], 'over_200': sum(1 for x in sizes if x > 200),
                              'over_500': sum(1 for x in sizes if x > SPLIT_OVER)},
        'largest_leaf_folders': [[f, n] for f, n in leaf.most_common(15)],
        'split_by_year': sorted(split),
        'over_split_size_unsplit': [[f, n] for f, n in leaf.items() if n > SPLIT_OVER and '/' + f not in split],
        'removed_items': sum(1 for r in rows if by_item.get(r['key'], {}).get('status') == 'removed'),
        'max_key_chars': max(len(r['r2_key']) for r in rows),
        'max_segment_chars': max(len(s) for r in rows for s in r['r2_key'].split('/')),
    }


def planned_moves(rows):
    """[(item key, current key, layout key)] for every copy already in R2 whose key differs from its layout key:
    data/r2/ when built, else raw/r2_upload/progress.jsonl (the last line per item)."""
    lay = {r['key']: r['r2_key'] for r in rows}
    cur = {}
    if os.path.exists(os.path.join(DATA, 'r2', 'manifest.json')):
        for r in shards.read_shards(os.path.join(DATA, 'r2')):
            if r['status'] == 'ok' and r['r2_key']:
                cur[r['key']] = r['r2_key']
        src = 'data/r2'
    else:
        src = 'raw/r2_upload/progress.jsonl'
    prog = os.path.join(PROJ, 'raw', 'r2_upload', 'progress.jsonl')
    pcur = {}
    if os.path.exists(prog):
        with open(prog, encoding='utf-8') as f:
            for line in f:
                try:
                    r = json.loads(line)
                except ValueError:
                    continue
                if r.get('status') == 'ok' and r.get('r2_key'):
                    pcur[r['key']] = r['r2_key']
                elif r.get('key') in pcur and r.get('status') != 'ok':
                    pcur.pop(r['key'], None)
    return ([(k, v, lay[k]) for k, v in sorted(cur.items()) if k in lay and lay[k] != v], src,
            [(k, v, lay[k]) for k, v in sorted(pcur.items()) if k in lay and lay[k] != v])


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--relayout', action='store_true', help='ignore the committed map and assign every key again '
                    '(only with a new LAYOUT_VERSION; then upload.py relocate)')
    ap.add_argument('--dry-run', action='store_true', help='build and print, write nothing')
    a = ap.parse_args(argv)
    rows, summary, run = build(relayout=a.relayout, write=not a.dry_run)
    print(json.dumps(summary, ensure_ascii=False, indent=1))
    print(f"this run: {run['assigned']} keys assigned, {run['series_name_clashes']} series names fell back to "
          f"transliteration (sid labels clashed), {run['key_collisions']} key collisions resolved")
    moves, src, pmoves = planned_moves(rows)
    print(f'planned moves (staging key -> layout key) from {src}: {len(moves)}; '
          f'from raw/r2_upload/progress.jsonl: {len(pmoves)}')
    for k, a_, b in (pmoves or moves)[:5]:
        print(f'  {a_} -> {b}')


if __name__ == '__main__':
    main()
