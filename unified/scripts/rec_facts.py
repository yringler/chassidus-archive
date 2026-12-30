"""Per-recording facts the speaker mini-sites asked for (data gaps 3, 9, 13, 15, 16, 17 of
`sites/docs/integration-todo.md`). Not a stage: the `recordings` stage calls `apply(ctx, rows)` once, from one
marked hook, after its category facts (`hm_event`) and before its language overrides. Every value it sets
comes with a method column; ../docs/recording-facts.md gives each rule with counts and examples.

    python3 -I scripts/test_rec_facts.py        # tests

Corrections to existing columns are made on the recordings rows (`part_no`, `title` and its `title_*` parse,
`rebbe`, and sids added to `work`, `section`, `parsha`, `genre`). `apply` returns the rows of the dataset
`recording_facts/` (key rid; one row per recording with at least one non-null fact), which the hook emits: the
methods of those corrections and the new facts. They are not columns of `recordings/`, which is at its shard and
manifest size limits. Columns, in this order (null where the rule does not apply):

  part_no_method      how `part_no` was read (gap 3). `part_no` itself is corrected here:
                        otzer_title_chelek  every audio part of the otzer class ends its title in a distinct
                                            `חלק <n>`: part_no is that n (otzer's parts list is in the string
                                            order of the titles: א … ט, ט"ו, ט"ז, י …)
                        otzer_parts_list    otherwise: the 1-based position in otzer's parts list (as before)
                        hm_title            HM: the number the title gives as a part (`#3`, `- 2`, `חלק ב`,
                                            `Part 4`, a leading `4 - `), except a range (`Chapters 1-25`) and a
                                            Likkutei Sichos volume (`לקוטי שיחות חלק כ`), which are not parts
  class_ord           otzer: the recording's position (1-based) in its class once the parts are in `part_no`
                      order; null for a class of one and for HM (an HM item's order is per category)
  title_stem, title_part, title_part_method (recordings columns, row 24): `hm_file_part`: HM items with one
                      title and no part marker in it (`קרבן פסח ברוחניות`, twice) whose file names are one stem
                      and `_part_<n>` with distinct n (file_part): title_stem is the title, title_part that n
  title_method, source_title   `transcript` (2026-12-24): the title named another maamar than the transcript reads, and
                      names the right one here (overrides/pieces.json `retitle`; source_title the original); `strip_bidi`: the source title had Unicode bidi controls, removed here
                      (`title` is the cleaned text, source_title the original); `strip_bidi_rlo_part`: also a part
                      marker typed under a right-to-left override (`21#` → `#12`). text_fields.clean_title
  facet_fill_method   {sid: method} for each sid this module added to `work`, `section`, `parsha` or `genre`
                      (gap 9): section_parent, piece_work, piece_rows, cluster, title_work, work_genre,
                      oz_subject_ideas, title_parsha
  rebbe_method, source_rebbe   `piece_owner`: the row named two Rebbeim and its piece's owner is one of
                      them; `rebbe` is now that one, source_rebbe the list before (gap 17)
  class_kind, class_kind_method   `summary` | `supplement` | `course_part` (gap 13); method `title`
                      (סיכום / Summation / Summary, השלמות), `hm_event_label` (a `סיכום` category), `class_parts`
                      (an otzer class of two or more parts, or an HM `#n` / `Part n` title)
  occasion            a farbrengen's occasion, or that of the farbrengen a chazara reviews (gap 15): {label, cal, method}. method `cal`: the row has exactly
                      one day (a `cal` day or named-day sid, whatever its `cal_role`: a farbrengen is held on its
                      occasion); label is that subject's `label_he` (`סוכות`, `י"ט כסלו`), cal its sid. Else `hm_event_label`: the
                      event label less its Hebrew year (`מוצ״ש פרשת נח`, `י״ב-י״ג תמוז`), cal null; never a
                      month alone or a `month_parent` label (`חזרות מהתוועדות רבינו · ניסן`: a shelf, not an
                      occasion). Null otherwise
  lesson              the two sides of one taped lesson (gap 16), from the HM audio file name: {key, no, side,
                      method}; method `hm_file_lesson_side` (`…lesson_149,_side_a`), `hm_file_lead_side`
                      (`149a_…`), `hm_file_part_side` (`3-01c_…_part_2a`); set only when the key (prefixed with
                      the item's first category) has exactly one side a and one side b
  audio_status, audio_status_method   `dead` (HM answers 404 for the file and no member of its duplicate
                      cluster plays) or `dead_has_copy`; method `hm_media_head` (gap 17)

No hand decisions: every case the mini-sites named is fixed by a rule. (A new override kind would need a
name in build.py's frozen OVERRIDE_NAMES; the remainder left open is in ../docs/recording-facts.md.)

Also checks `data/vocab/work_relations.json` (hand-made: works a recording may carry together, gap 17) against
the subjects and counts the rows it covers.

Facts: `rec_facts_*` in summary.json.
"""
import collections
import re

import norm
import text_fields

COLUMNS = ('part_no_method', 'class_ord', 'title_method', 'source_title', 'facet_fill_method', 'rebbe_method',
           'source_rebbe', 'class_kind', 'class_kind_method', 'occasion', 'lesson', 'audio_status',
           'audio_status_method')
FILL_FACETS = ('work', 'section', 'parsha', 'genre')
MAX_SECTION_FILL = 3     # a wider section set (a summary of chapters 35-53) is not copied to another row


# ---------------------------------------------------------------- gap 3: part numbers

_HEB = {'א': 1, 'ב': 2, 'ג': 3, 'ד': 4, 'ה': 5, 'ו': 6, 'ז': 7, 'ח': 8, 'ט': 9, 'י': 10, 'כ': 20, 'ל': 30,
        'מ': 40, 'נ': 50, 'ס': 60, 'ע': 70, 'פ': 80, 'צ': 90, 'ק': 100, 'ר': 200, 'ש': 300, 'ת': 400}


def heb_num(tok):
    """A Hebrew numeral written the canonical way (letters in descending value, ט"ו / ט"ז), quotes optional,
    or digits -> int; anything else (a word such as `בכל`) -> None."""
    t = re.sub('[\'"׳״`]', '', tok or '')
    if t.isdigit():
        return int(t)
    if t in ('טו', 'טז'):
        return 15 if t == 'טו' else 16
    if not t or len(t) > 4 or any(c not in _HEB for c in t):
        return None
    v = [_HEB[c] for c in t]
    if any(a < b for a, b in zip(v, v[1:])) or t.endswith(('יה', 'יו')):
        return None
    return sum(v)


# '… – חלק י"א', '… - חלק ב׳ – סיכום': the last `- חלק <n>` of the title (a short tag may follow it).
OZ_CHELEK = re.compile(r'[-–—]\s*חלק\s+([א-ת]{1,3}[\'"׳״]{0,2}[א-ת]?[\'"׳״]?|\d+)(?=\s*(?:$|[-–—(]))')


def oz_chelek(title):
    """The part number an otzer part's title ends with (`– חלק ט"ו` -> 15), else None."""
    ms = list(OZ_CHELEK.finditer(norm.unify_quotes(title or '')))
    return heb_num(ms[-1].group(1)) if ms else None


def otzer_parts(members):
    """members: the audio rows of one otzer class in otzer's parts-list order (each with `title`).
    -> ([part_no ...], method): the title numbers when every part has one and they are distinct, else the
    list positions."""
    nums = [oz_chelek(r['title']) for r in members]
    if len(members) >= 2 and None not in nums and len(set(nums)) == len(nums):
        return nums, 'otzer_title_chelek'
    return None, 'otzer_parts_list'


SICHOS = re.compile(r'שיחות|לקו"ש|לקו\'\'ש|לקו״ש')
RANGE_END = re.compile(r'\d+\s*-\s*\d+\s*$')


def hm_part(title):
    """The part number an HM title gives, else None. As xref.nums (`חלק n`, `#n`, `- n` at the end, a leading
    `n -`), except: a `חלק` that is a Likkutei Sichos volume or not a canonical numeral (`יש חלק בכל`) is skipped,
    and a trailing range (`Chapters 1-25`, `5576-7`) is not a part (the leading number then is)."""
    s = norm.unify_quotes(title or '').strip()
    m = re.search(r'חלק\s+(\S+)', s)
    if m and not SICHOS.search(s):
        n = heb_num(m.group(1))
        if n is not None:
            return n
    m = re.search(r'#\s*(\d+)', s)
    if m:
        return int(m.group(1))
    m = re.search(r'\bpart\s*(\d+)\s*$', s, re.I)
    if m:
        return int(m.group(1))
    if not RANGE_END.search(s):
        m = re.search(r'-\s*(\d+)\s*$', s)
        if m:
            return int(m.group(1))
    m = re.search(r'^(\d+)\s*-', s)
    return int(m.group(1)) if m else None


# ---------------------------------------------------------------- gap 9: a parsha named in a title

def title_parshas(title, vocab):
    """The parsha sids a title names after the word פרשת (`לקוטי שיחות חלק ט"ז פרשת וארא שיחה ה'` ->
    ['parsha:vaera']; `פרשת ויקהל-פקודי` -> both); a special Shabbos (`פרשת זכור`, `פרשת החודש`) is not a
    parsha and names none."""
    t = norm.unify_quotes(title or '')
    names = sorted(((n, 'parsha:' + p['id']) for p in vocab.get('parshiyos', [])
                    for n in [p['he']] + [a for a in p.get('aliases', []) if re.search('[א-ת]', a)]),
                   key=lambda x: -len(x[0]))

    def at(rest):
        return next(((n, sid) for n, sid in names if re.match(re.escape(n) + r'(?![א-ת])', rest)), None)
    out = set()
    for m in re.finditer(r'(?:^|[\s(\-–,])פרשת\s+', t):
        rest = t[m.end():]
        hit = at(rest)
        if hit:
            out.add(hit[1])
            m2 = re.match(r'\s*-\s*', rest[len(hit[0]):])
            hit2 = at(rest[len(hit[0]) + m2.end():]) if m2 else None
            if hit2:
                out.add(hit2[1])
    return sorted(out)


# ---------------------------------------------------------------- gap 13: class kind

SUMMARY_T = re.compile(r'סיכום|\bsummation\b|\bsummary\b', re.I)
SUPPLEMENT_T = re.compile(r'השלמות')


def class_kind(title, event_label, in_class, title_part):
    """(kind, method) or (None, None)."""
    t = title or ''
    if SUPPLEMENT_T.search(t):
        return 'supplement', 'title'
    if SUMMARY_T.search(t):
        return 'summary', 'title'
    if event_label and 'סיכום' in [x.strip() for x in event_label.split('·')]:
        return 'summary', 'hm_event_label'
    if in_class or title_part is not None:
        return 'course_part', 'class_parts'
    return None, None


# ---------------------------------------------------------------- gap 15: occasion

YEAR_RE = re.compile(r'(^|\s)ה?\'?ת[א-ת]*"[א-ת](?=\s|$)')
EDGE_RE = re.compile(r'^[\s\-–·,]+|[\s\-–·,]+$')


def occasion_from_label(label):
    """The event label less its Hebrew year (`סוכות ה'תשפ"ד` -> `סוכות`), in the label's own spelling;
    None when nothing but the year (or 2 letters or fewer) is left."""
    if not label:
        return None
    rest = label
    for m in reversed(list(YEAR_RE.finditer(norm.unify_quotes(label)))):
        rest = rest[:m.start()] + m.group(1) + rest[m.end():]
    rest = EDGE_RE.sub('', re.sub(r'\s*·\s*(?=·|$)', '', re.sub(r'\s+', ' ', rest))).strip()
    rest = re.sub(r'^·\s*', '', rest)
    return rest if len(re.sub('[\'"׳״\\s·]', '', rest)) > 2 else None


# ---------------------------------------------------------------- gap 16: lesson and side

LESSON_SIDE = re.compile(r'lesson_(\d+),?_side_([ab])(?:_|$)', re.I)
LEAD_SIDE = re.compile(r'^(\d{1,3})([ab])_', re.I)
PART_SIDE = re.compile(r'^(\d+(?:-\d+)*)[a-z]?([_-].*_part_(\d+))([ab])$', re.I)


def lesson_of(file_name):
    """(key, lesson_no, side, method) from an HM audio file name, else None. The key is what the two sides
    share; the caller prefixes the item's category."""
    f = (file_name or '').strip()
    m = LESSON_SIDE.search(f)
    if m:
        lead = LEAD_SIDE.match(f)
        if lead and (int(lead.group(1)) != int(m.group(1)) or lead.group(2).lower() != m.group(2).lower()):
            return None
        return f'l{int(m.group(1))}', int(m.group(1)), m.group(2).lower(), 'hm_file_lesson_side'
    m = LEAD_SIDE.match(f)
    if m:
        return f'l{int(m.group(1))}', int(m.group(1)), m.group(2).lower(), 'hm_file_lead_side'
    m = PART_SIDE.match(f)
    if m:
        return f'{m.group(1)}{m.group(2)}', int(m.group(3)), m.group(4).lower(), 'hm_file_part_side'
    return None


FILE_PART = re.compile(r'^(.+)_part_(\d{1,3})$', re.I)


def file_part(file_name):
    """(stem, n) of an HM file name ending in `_part_<n>` (`01-15_pesach_…_id078_part_2` -> (`01-15_pesach_…_id078`,
    2)), else None. The caller uses it only for items whose titles have no part marker, two or more of one title
    and one stem with distinct numbers (`title_part_method` `hm_file_part`)."""
    m = FILE_PART.match((file_name or '').strip())
    return (m.group(1), int(m.group(2))) if m else None


# ---------------------------------------------------------------- the hook

def _ancestors(sid, parent):
    out = []
    seen = set()
    while sid and sid not in seen:
        seen.add(sid)
        out.append(sid)
        sid = parent.get(sid)
    return out


def _consensus(vals, min_rows=1):
    """vals: list of frozensets from the tagged rows; the one set they all share, else None."""
    vals = [v for v in vals if v]
    if len(vals) < min_rows or len(set(vals)) != 1:
        return None
    return vals[0]


def cluster_sources(r, mates, moved=frozenset()):
    """The members of r's duplicate cluster whose facets may fill r's (rule 4, `cluster`): all of them, except a
    member of another speaker (both rows have one, and they differ) whose title differs (whitespace collapsed).
    Two speakers' items with the same audio and different titles mean one of them is filed under the wrong item,
    and the other row's title-derived facets say what its own title says, not this row's (HM 20178, a weekly
    parsha shiur, and 20179, a maamarim class). A row with no speaker still takes its copy's facets.
    `moved` holds the rids of HM items whose speaker an attribution override moved off their HM author (the
    listing names one speaker, the file is another's: HM 19648, Oster's listing with Berel Korf's file). Its title
    describes the listing, not the shared file, so it fills only a row with the same title, even once the override
    has made the two speakers one (docs/speakers.md, 2026-12-18)."""
    def t(x):
        return ' '.join((x.get('title') or '').split())
    a = r.get('speaker_id')
    return [m for m in mates if t(m) == t(r) or (m.get('rid') not in moved and
                                                 (a is None or m.get('speaker_id') in (None, a)))]


def apply(ctx, rows):
    """Correct part_no, title, rebbe and the filled facets on `rows` (the recordings stage's rows, before its
    language overrides) and return the `recording_facts/` rows."""
    inp = ctx.inputs
    subj = {s['sid']: s for s in ctx.rows('subjects')}
    parent = {s['sid']: s['parent_sid'] for s in subj.values() if s['parent_sid']}
    pieces = {p['sid']: p for p in ctx.rows('pieces')} if ctx.has('pieces') else {}
    items = inp.by_key('hm_items')
    head = inp.by_key('hm_media_head')
    shiurim = inp.by_key('oz_shiurim')
    c = collections.Counter()
    for r in rows:
        for k in COLUMNS:
            r[k] = None

    # gap 17: titles with bidi controls, cleaned before anything reads them again
    for r in rows:
        x = ctx.state['pieces.refiled'].get(r['rid'])
        if x and x['source_title'] != r['title']:       # 2026-12-24: retitled by recordings (overrides/pieces.json)
            r['source_title'], r['title_method'] = x['source_title'], 'transcript'
            c['title_transcript'] += 1
            t, how = text_fields.clean_title(r['title'])
            if how:                                     # 2026-12-28: and its bidi controls go too
                r['title'] = t
                stem, n, pm = text_fields.title_part(t)
                r.update({'title_stem': stem, 'title_part': n, 'title_part_method': pm})
            continue
        t, how = text_fields.clean_title(r['title'])
        if how:
            r['source_title'] = r['title']
            r['title'], r['title_method'] = t, how
            stem, n, pm = text_fields.title_part(t)
            r.update({'title_stem': stem, 'title_part': n, 'title_part_method': pm})
            c['title_' + how] += 1

    # row 24: the parts of an HM talk whose titles carry no part marker, from the file names' `_part_<n>`
    groups = collections.defaultdict(list)
    for r in rows:
        if r['src'] == 'hm' and r['title_part'] is None and r['hm_item_id'] in items:
            fp = file_part(items[r['hm_item_id']]['file_name'])
            if fp:
                groups[(fp[0], ' '.join((r['title'] or '').split()))].append((fp[1], r))
    for mem in groups.values():
        if len(mem) >= 2 and len({n for n, _ in mem}) == len(mem):
            for n, r in mem:
                r.update({'title_stem': ' '.join(r['title'].split()), 'title_part': n,
                          'title_part_method': 'hm_file_part'})
                c['title_part_hm_file_part'] += 1

    # gap 3: part numbers (otzer by class, HM from the title) and the otzer class order
    by_class = collections.defaultdict(list)
    for r in rows:
        if r['src'] == 'otzer' and r['otzer_shiur_id'] is not None:
            by_class[r['otzer_shiur_id']].append(r)
    for sid_, mem in by_class.items():
        order = {p: i for i, p in enumerate(shiurim[sid_]['part_ids'])} if sid_ in shiurim else {}
        mem.sort(key=lambda r: (order.get(r['otzer_media_id'], 10 ** 6), r['rid']))
        nums, how = otzer_parts(mem)
        before = [r['part_no'] for r in mem]
        for i, r in enumerate(mem):
            if nums:
                r['part_no'] = nums[i]
            r['part_no_method'] = how if r['part_no'] is not None else None
        if len(mem) >= 2:
            ranked = sorted(mem, key=lambda r: (r['part_no'] if r['part_no'] is not None else 10 ** 6,
                                                order.get(r['otzer_media_id'], 10 ** 6), r['rid']))
            for i, r in enumerate(ranked, 1):
                r['class_ord'] = i
        if nums:
            c['otzer_chelek_classes'] += 1
            if nums != sorted(nums):
                c['otzer_reordered_classes'] += 1
                c['otzer_reordered_rows'] += len(mem)
            c['otzer_part_changed'] += sum(1 for a, r in zip(before, mem) if a != r['part_no'])
    for r in rows:
        if r['src'] != 'hm':
            continue
        old = r['part_no']
        r['part_no'] = hm_part(r['title'])
        r['part_no_method'] = 'hm_title' if r['part_no'] is not None else None
        if old != r['part_no']:
            c['hm_part_changed'] += 1

    # gap 9: work, section, parsha, genre from the section's parent, the piece and its other rows, the cluster,
    # the work's genre, otzer's subject
    snap = {r['rid']: {k: frozenset(r[k] or []) for k in FILL_FACETS} for r in rows}
    fills = collections.defaultdict(dict)

    def add(r, facet, sids, method):
        for s in sids:
            if s not in r[facet]:
                r[facet] = sorted(set(r[facet]) | {s})
                fills[r['rid']][s] = method
                c[f'fill_{facet}_{method}'] += 1

    def add_work(r, w, method):
        add(r, 'work', [a for a in _ancestors(w, parent) if a.startswith('work:')], method)

    by_piece = collections.defaultdict(list)
    by_cluster = collections.defaultdict(list)
    for r in rows:
        if r['piece_sid']:
            by_piece[r['piece_sid']].append(r['rid'])
        if r['cluster_id'] is not None:
            by_cluster[r['cluster_id']].append(r['rid'])
    work_genre = collections.defaultdict(collections.Counter)
    for r in rows:
        ws = set(r['work'])
        leaf = [w for w in ws if not any(parent.get(x) == w for x in ws)]
        for w in leaf:
            work_genre[w][frozenset(r['genre'])] += 1

    def genre_of_work(w):
        cnt = work_genre.get(w)
        if not cnt:
            return None
        tagged = {g: n for g, n in cnt.items() if g}
        tot, tg = sum(cnt.values()), sum(tagged.values())
        if not tagged or tg * 2 < tot:
            return None
        g, n = max(tagged.items(), key=lambda x: (x[1], sorted(x[0])))
        return g if n >= 0.95 * tg else None

    ideas_subjects = {'פרשה ומועדים', 'נושאים בחסידות'}
    by_rid = {r['rid']: r for r in rows}
    of_author = ctx.state.get('speakers.of_author') or {}
    moved = {r['rid'] for r in rows if r['src'] == 'hm' and r['speaker_method'] == 'override'
             and of_author.get((items.get(r['hm_item_id']) or {}).get('author_id')) not in (None, r['speaker_id'])}
    title_work = ctx.state.get('subjects.title_work') or {}

    def section_parent(r):
        for s in list(r['section']):
            for a in _ancestors(parent.get(s), parent):
                if a.startswith('work:') and a not in r['work']:
                    add_work(r, a, 'section_parent')
                    break

    for r in rows:
        section_parent(r)                                        # 1. a section's parent works
        p = pieces.get(r['piece_sid'])                           # 2. the piece's work
        if not r['work'] and p and p.get('work'):
            add_work(r, 'work:' + p['work'], 'piece_work')
        others = [by_rid[x] for x in by_cluster.get(r['cluster_id'], []) if x != r['rid']]
        same = [x['rid'] for x in cluster_sources(r, others, moved)]
        if len(same) < len(others):
            c['fill_cluster_other_author_rows'] += 1
        for k in FILL_FACETS:                                    # 3. the other rows of the piece, 4. the cluster
            if r[k]:
                continue
            for grp, method in ((by_piece.get(r['piece_sid']), 'piece_rows'),
                                (same, 'cluster')):
                if not grp:
                    continue
                v = _consensus([snap[x][k] for x in grp if x != r['rid']])
                if v and k == 'section' and len(v) > MAX_SECTION_FILL:
                    c['fill_section_skipped_wide'] += 1
                    break
                if v:
                    if k == 'work':
                        for w in sorted(v):
                            add_work(r, w, method)
                    else:
                        add(r, k, sorted(v), method)
                    break
        tw = title_work.get(r['hm_item_id']) if r['src'] == 'hm' else None
        if tw and not r['work'] and not r['genre']:              # 4b. the work the title names
            add_work(r, 'work:' + tw, 'title_work')
        section_parent(r)                                        # 1 again, for a section 3 or 4 added
        if not r['genre'] and r['work']:                          # 5. the genre of its work's rows
            ws = set(r['work'])
            leaf = sorted(w for w in ws if not any(parent.get(x) == w for x in ws))
            gs = {genre_of_work(w) for w in leaf}
            if len(gs) == 1 and None not in gs:
                add(r, 'genre', sorted(gs.pop()), 'work_genre')
        if (r['src'] == 'otzer' and not r['genre'] and not r['work']
                and r['otzer_shiur_id'] in shiurim):            # 6. otzer subject: parsha / topics in chassidus
            subs = {x.strip() for x in (shiurim[r['otzer_shiur_id']]['subject'] or '').split('|') if x.strip()}
            if subs and subs <= ideas_subjects:
                add(r, 'genre', ['genre:ideas'], 'oz_subject_ideas')
    # 7. a parsha the title names (`… פרשת וארא שיחה ה'`): the recording's own title, else its otzer class title
    pv = ctx.read_json('vocab/parshiyos.json') or {}
    for r in rows:
        if r['parsha']:
            continue
        texts = [r['title']]
        if r['src'] == 'otzer' and r['otzer_shiur_id'] in shiurim:
            texts.append(shiurim[r['otzer_shiur_id']]['display_title'])
        for t in texts:
            ps = title_parshas(t, pv)
            if 1 <= len(ps) <= 2:
                add(r, 'parsha', ps, 'title_parsha')
                break
    for r in rows:
        r['facet_fill_method'] = dict(sorted(fills[r['rid']].items())) if fills.get(r['rid']) else None

    # gap 17: two Rebbeim on a row whose piece one of them owns
    for r in rows:
        if len(r['rebbe']) > 1 and r['piece_sid']:
            own = 'rebbe:' + r['piece_sid'].split(':')[1]
            if own in r['rebbe']:
                r['source_rebbe'] = r['rebbe']
                r['rebbe'], r['rebbe_method'] = [own], 'piece_owner'
                c['rebbe_piece_owner'] += 1

    # gap 17: works a recording carries together (vocab/work_relations.json): check and count
    for rel in (ctx.read_json('vocab/work_relations.json') or {}).get('relations', []):
        for k in ('work', 'also_in', 'also_in_section', 'rebbe'):
            if rel.get(k) and rel[k] not in subj:
                raise ValueError(f"vocab/work_relations.json: {rel[k]} is not a subject")
        # until `authors` runs (next), a row still has the name several Rebbeim's sefarim share (works.json by_rebbe)
        also = {rel['also_in']} | {f"work:{w['id']}" for w in (ctx.read_json('vocab/works.json') or {}).get('works', [])
                                   if rel['also_in'][5:] in (w.get('by_rebbe') or {}).values()}
        both = [r for r in rows if rel['work'] in r['work'] and also & set(r['work'])]
        c['work_relation_rows'] += len(both)
        c['work_relation_other_rebbe'] += sum(1 for r in both if r['rebbe'] and rel['rebbe'] not in r['rebbe'])

    # gap 13: class kind
    for r in rows:
        in_class = r['class_ord'] is not None
        lab = (r['hm_event'] or {}).get('label')
        r['class_kind'], r['class_kind_method'] = class_kind(r['title'], lab, in_class, r['title_part'])
        if r['class_kind']:
            c[f"class_kind_{r['class_kind']}_{r['class_kind_method']}"] += 1

    # gap 15: a farbrengen's occasion; on a chazara, the occasion of the farbrengen it reviews
    months = {v['label_he'] for k, v in subj.items() if re.fullmatch(r'cal:\d\d', k) and v['label_he']}
    for r in rows:
        if not {'genre:farbrengen', 'genre:chazara'} & set(r['genre']):
            continue
        cal = [s for s in r['cal'] or [] if re.fullmatch(r'cal:\d\d-\d\d|cal:[a-z_]+', s)]
        oc = cal[0] if len(cal) == 1 else None
        lab = (r['hm_event'] or {}).get('label')
        name = occasion_from_label(lab)
        if oc and (subj.get(oc) or {}).get('label_he'):
            r['occasion'] = {'label': subj[oc]['label_he'], 'cal': oc, 'method': 'cal'}
        elif name and (r['hm_event'] or {}).get('label_method') != 'month_parent' and name not in months:
            r['occasion'] = {'label': name, 'cal': None, 'method': 'hm_event_label'}
        c['occasion_' + (r['occasion']['method'] if r['occasion'] else 'none')] += 1

    # gap 16: lesson and side, from the HM file name
    cand = collections.defaultdict(list)
    for r in rows:
        if r['src'] != 'hm':
            continue
        it = items.get(r['hm_item_id']) or {}
        lo = lesson_of(it.get('file_name'))
        cats = it.get('category_ids') or []
        if lo and cats:
            cand[(cats[0], lo[0])].append((r, lo))
    for (cat, key), mem in cand.items():
        sides = sorted(lo[2] for _r, lo in mem)
        if sides != ['a', 'b']:
            c['lesson_unpaired'] += len(mem)
            continue
        for r, lo in mem:
            r['lesson'] = {'key': f'{cat}:{key}', 'no': lo[1], 'side': lo[2], 'method': lo[3]}
            c['lesson_' + lo[3]] += 1

    # gap 17: dead HM audio
    by_rid = {r['rid']: r for r in rows}
    for r in rows:
        if r['src'] != 'hm' or (head.get(r['hm_item_id']) or {}).get('status') != 404:
            continue
        mates = [by_rid[m] for m in by_cluster.get(r['cluster_id'], []) if m != r['rid'] and m in by_rid]
        live = any(m['src'] == 'otzer' or (head.get(m['hm_item_id']) or {}).get('status') != 404 for m in mates)
        r['audio_status'], r['audio_status_method'] = ('dead_has_copy' if live else 'dead'), 'hm_media_head'
        c['audio_' + r['audio_status']] += 1

    out = []
    for r in rows:
        f = {k: r.pop(k) for k in COLUMNS}
        if any(v is not None for v in f.values()):
            out.append(dict(rid=r['rid'], **f))
    _cap(rows)
    out.sort(key=lambda f: f['rid'])
    c['rows'] = len(out)
    for k in sorted(c):
        ctx.fact('rec_facts_' + k, c[k])
    ctx.log(f'rec_facts: {dict(sorted(c.items()))}')
    return out


def _cap(rows):
    """Keep every line under the shard cap (recordings.py trims the same two lists to 1,900 characters)."""
    import json
    for r in rows:
        for k in ('topics', 'hm_category_ids'):
            while r[k] and len(json.dumps(r, ensure_ascii=False, separators=(',', ':'))) > 1900:
                r[k] = r[k][:-1]
