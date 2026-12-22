"""Sections, subject labels, levels and order (team 5, 2026-12-14; data gaps 6, 7 and 17 of
sites/docs/integration-todo.md). Not a stage: the subjects stage calls `refine` on each recording's facets and
`finish_subjects` before it emits; the pieces stage calls `rid_sections` and `finish_subjects` again; the
recordings stage calls `apply` once its rows are built. Rules, counts and examples: ../docs/sections.md.

1. Row sections (`refine`, on the facet dict of one HM item or one otzer class, after the title fills). Each
   section it gives or keeps records its method in `d['section_method']` ({sid: method}), which the recordings
   stage writes to `section_method`:
     title_narrow   a recording filed under a range folder (`פרק א - פרק ז`: every chapter of Kuntres HaAvoda)
                    whose own title names a subset of that range (`פרק ד - 3`) keeps only the chapters its title
                    names. The title is read by subjects.extract_title (`פרק/סימן N`) or, for a work with
                    `section_words`, text_fields.numbered_division. Never adds a chapter the folder lacks, and
                    not applied when the row also carries a named section of the work (front matter: in
                    `תניא סיכום על דף השער – פרק ב'` the number is the class's part, not the chapter).
     title          a division word anywhere in the title of a work with `section_words` (`הדרן ... - סעיף ה`,
                    `Kuntres Inyono ... (Seif 4-6)`), when the opening-word rule found nothing; and a named part
                    of a work listed in works.json `title_sections` (Or HaTorah `ענינים`, `שיר השירים`, `במדבר`)
     file_range     an HM item of a work with Latin `section_words` (Kuntres Inyana `seif`) whose file name gives
                    a range (`…_seif_1-3_…`, file_divisions) that holds every numbered section the row already has
                    (the title's `סעיף א`, or none): the rest of the range is added. A file that disagrees with the
                    title (title טו, file 16) or an ambiguous chain (`seif_14-19-21`) changes nothing
     ls_sicha       Likkutei Sichos (sichos.py): the volume the title names, when the facets carry none or several
                    (`ליקוטי שיחות חלק ב' – ח"י אלול` was read as volumes 2-18)
     hm_file_code   (2026-12-22) an HM item of Torah Or or Likkutei Torah whose file name carries the other sefer's
                    course code (`…_page_3a_…_lt56-t_part_1`; `to<n>` / `lt<n>`): the sections move to the sefer the
                    code names (`sec:torah_or:beshalach` -> `sec:likkutei_torah:beshalach`), and the other work goes.
                    855 of 872 coded items agree with their folders; the 17 that did not were all misfiled
     hm_file_parsha the same file names open with their parsha (`03-vayishlach_…`): when the item's folders name that
                    parsha and another one, the section is the file's (697 agree; 2 changed, both `ויאמר יעקב`)
     mishna_file    row 27: a work with works.json `subsections` (Pirkei Avos): the HM file name's chapter and
                    mishna (`…_chapter_2_mishna_9_…`, `chapter_1,_mishna_6_--_…`, `perek_2,_mishna_1`, a range
                    `mishna_8-9`, a list `mishna_12_&_16`; file_subdivisions) give `sec:<work>:<chapter>:<mishna>`
                    for each mishna, under the chapter section
     mishna_title   the same from the title, when the file name gives none: English `Chapter 2 - Mishna 9`,
                    `Mishnayos 3-4`; Hebrew `משנה ט`, `משנה יב, טז`, `פרק א' משנה ט`, and the abbreviation
                    `פ"ב מ"ג` / `פ"ג מט"ו` / `פ"ד מ"יא` (a מ-token only right after a פ"<n> chapter;
                    title_subdivisions). Declined (nothing added): no mishna number; a chapter the source states
                    that is not the row's chapter; no chapter at all, or more than one; a mishna past the chapter's
                    `counts`. A chapter the source states and the row lacks is added with the same method
   Likkutei Sichos rows also get `work:likkutei_sichos` from their title when the folders gave none, and a parsha
   or day from the title or folder label when the facets have none (flag `from_title:<facet>`); the sicha
   identity goes to the pieces stage in `d['sicha']`.

2. Sections from the recording's piece (`rid_sections`, pieces stage, rid level, like the d1-8 year sections):
     hemshech       a Samach-Vav or Ayin-Beis recording placed on a maamar of data/vocab/hemshechim.json gets that
                    maamar's section `sec:<hemshech work>:<maamar key>` (level `maamar`, label from the vocab).
                    Every maamar of the vocab has its section subject, also one no HM or otzer recording is placed
                    on (2026-12-18: Samach-Vav `vayishlach`, taught only on chasidut.net)
     piece_vocab    a Kuntres Acharon recording whose piece opens with the words works.json `piece_sections` lists
                    gets that siman (`להבין איך הקורא` -> `sec:tanya/kuntres_acharon:1`)
     piece_peer     a recording with no section of its piece's work, where every other recording of the piece that
                    has one has the same single numbered section, gets it

3. Subject columns (`finish_subjects`, every subjects row):
     level          sections only: `volume` (`:v<n>`), `rebbe` / `year` (the Sefer HaMaamarim year sections),
                    `book` (Torah Or / Likkutei Torah `sefer_<chumash>`), `parsha` (their other named sections),
                    `hilchos` (a Rambam hilchos), `maamar` (a hemshech maamar), `front_matter` (works.json
                    `front_matter`), `named` (any other named section), and for a numbered section the work's
                    `section_level` (default `chapter`: Kuntres uMaayan `maamar`, Etz HaChaim `os`, Igeres HaKodesh
                    and Kuntres Acharon `siman`, Kuntres Inyana `seif`), and inside a numbered section of a work
                    with `subsections` that table's level (Pirkei Avos `mishna`, row 27). null on other facets
     ord, ord_method  position among the rows with the same parent_sid, from 1. The sort key and its method:
                    `front_matter` (works.json `front_matter` order, before everything else), `number` (a numbered
                    section's n, a volume, a year), `vocab` (parshiyos, chumashim, works, rebbes, hemshech maamarim,
                    named days in calendar.json order; Torah Or / Likkutei Torah sections in parsha order with each
                    `sefer_<chumash>` before its first parsha), `occasion` (pieces: the day of the year their
                    recordings' parsha or date falls on, ties by the external list's `ext_ord`), `ext_ord` (pieces
                    with no occasion, by the external list), `label` (the rest, by normalized label)
     label_he, label_en, label_method  where the label comes from: `vocab` (a vocabulary or a works.json hand
                    table: `section_labels`, `volume_labels`), `number` (a numbered section, formatted from n and
                    the work's `section_word`: `פרק ד` / `Chapter 4`, `סימן ה` / `Siman 5`), `volume` (a volume:
                    `לקוטי שיחות חלק טז` / `Likkutei Sichos, Vol. 16`), `parsha` (a Torah Or / Likkutei Torah
                    section named after a parsha or chumash: the parsha vocabulary's names), `year_section`,
                    `source` (the commonest source label, as before), `sid` (no label anywhere: from the sid), and
                    for pieces what pieces.py says (`vocab`, `votes`, `title`, `sicha`, `sid`)
     n              also a volume's number now (`sec:likkutei_sichos:v16` -> 16); `level` tells a volume from a
                    chapter
   A named day with one month (calendar.json `month`: Shabbos Shuva -> Tishrei) hangs under that month
   (subjects.parent_of).
"""
import collections
import re

import norm as N
import text_fields

LEVELS = ('volume', 'rebbe', 'year', 'book', 'parsha', 'hilchos', 'maamar', 'front_matter', 'named', 'chapter',
          'os', 'siman', 'seif', 'mishna')
ROW_METHODS = ('hm_file_code', 'hm_file_parsha', 'piece_volume', 'title_narrow', 'title', 'file_range', 'ls_sicha', 'mishna_file', 'mishna_title', 'hemshech',
               'piece_vocab', 'piece_peer')
ORD_METHODS = ('front_matter', 'number', 'vocab', 'occasion', 'ext_ord', 'label')
COLUMNS = ('key', 'sid', 'facet', 'label_he', 'label_en', 'label_method', 'parent_sid', 'n', 'level', 'ord',
           'ord_method', 'label_year', 'cal_kind', 'aliases', 'otzer_sources', 'hm_sources', 'otzer_recordings',
           'hm_recordings', 'short_he', 'short_en', 'short_method')
TOLT = ('torah_or', 'likkutei_torah', 'to_lt')
_VOL = re.compile(r'^sec:([^:]+):v(\d+)$')
_NUMBERED = re.compile(r'^sec:(.+):(\d+)$')


def _subjects():
    import subjects
    return subjects


def heb(n):
    """A number as plain Hebrew letters, the subjects' label style (`פרק כז`): 16 -> טז."""
    return _subjects().heb_num(n)


# ------------------------------------------------------------------ 1. row sections

def numbers_named(V, title, work):
    """The section numbers a title names for `work`: its division word (the work's `section_words`, else פרק /
    פרקים / סימן / סימנים) anywhere in the title, then Hebrew numerals (`פרק ד - 3` -> [4]: a digit is the class's
    part; `מאמר ג וד` -> [3, 4]; `(Seif 4-6)` -> [4, 5, 6]). [] when it names none."""
    w = V.works.get(work) or {}
    words = list(w.get('section_words') or []) + ['פרק', 'פרקים', 'סימן', 'סימנים']
    return division_anywhere(title, words)


def division_anywhere(title, words):
    """A division word anywhere in a title, then its numbers: `הדרן ... - סעיף ה - #2` -> [5], `(Seif 12-13)` ->
    [12, 13], `סעיף יד וטו` -> [14, 15]. Hebrew numerals up to the first digit or other word; English digits with an
    optional `-` range (at most 20)."""
    t = N.unify_quotes(N.strip_marks(title or ''))
    alt = '|'.join(re.escape(w) for w in sorted(words, key=len, reverse=True))
    m = re.search(r'(?:^|[\s(\-–])(%s)\s+([^#()]*)' % alt, t, re.I)
    if not m:
        return []
    rest = m.group(2)
    if re.search(r'[A-Za-z]', m.group(1)):
        mm = re.match(r'\s*(\d{1,3})(?:\s*-\s*(\d{1,3}))?', rest)
        if not mm:
            return []
        a, b = int(mm.group(1)), int(mm.group(2) or mm.group(1))
        return list(range(a, b + 1)) if a <= b <= a + 20 else [a]
    out = []
    parts = re.split(r'(\s*[-–]\s*|\s+)', rest)
    sep = ''
    for tok in parts:
        if not tok or not tok.strip():
            sep = sep or (tok and ' ')
            continue
        if re.fullmatch(r'\s*[-–]\s*', tok):
            sep = '-'
            continue
        if re.match(r'\d', tok):
            break
        if not out:
            n = N.gem(tok, maxlen=3)
        elif tok.startswith('ו') and len(tok) > 1:
            n = N.gem(tok[1:], maxlen=3)          # `ג וד`: and 4
        elif sep == '-':
            n = N.gem(tok, maxlen=3)              # `י"ב-י"ד`: a range
        else:
            n = None                              # `פרק ד' "הוי גולה`: a word, not a number
        if n is None or n > 400:
            break
        if sep == '-' and out and out[-1] < n <= out[-1] + 20:
            out.extend(range(out[-1] + 1, n + 1))
        elif sep == '-' and out:
            break
        else:
            out.append(n)
        sep = ''
    return out


_TOLT_CODE = re.compile(r'[_-](to|lt)\d{1,3}(?=[-_]|$)')
_TOLT_OF = {'to': 'torah_or', 'lt': 'likkutei_torah'}


def tolt_code(file_name):
    """The sefer an HM file name's course code names: `…_lt56-t_part_1` -> likkutei_torah; None without one."""
    m = _TOLT_CODE.search((file_name or '').lower().replace(' ', '_'))
    return _TOLT_OF[m.group(1)] if m else None


def tolt_file(V, d, file_name):
    """hm_file_code and hm_file_parsha (module docstring): the file name settles the sefer and the parsha of a
    Torah Or / Likkutei Torah item. Changes d in place; a facet an override fixed is left alone."""
    w = tolt_code(file_name)
    if not w or not {f'work:{w}', 'work:torah_or', 'work:likkutei_torah'} & set(d['work']) or \
            {'work', 'section'} & set(d.get('fixed') or ()):
        return
    import sichos
    other = 'likkutei_torah' if w == 'torah_or' else 'torah_or'
    sm = dict(d.get('section_method') or {})
    moved = [s for s in d['section'] if s.startswith(f'sec:{other}:')]
    if moved:
        new = [f'sec:{w}:' + s.split(':', 2)[2] for s in moved]
        d['section'] = sorted((set(d['section']) - set(moved)) | set(new))
        sm.update({s: 'hm_file_code' for s in new})
    if f'work:{other}' in d['work']:
        d['work'] = sorted((set(d['work']) - {f'work:{other}'}) | {f'work:{w}'})
        d['tolt_code'] = w
    m = re.match(r'\d\d[a-z]?[-_]+([a-z-]+)_', (file_name or '').lower().replace(' ', '_'))
    p = sichos._parsha_en(V, m.group(1).replace('-', ' ')) if m else None
    here = [s for s in d['section'] if s.startswith(f'sec:{w}:') and s.split(':')[2] in V.parsha]
    if p and len(here) == 1 and here[0] != f'sec:{w}:{p}' and f'parsha:{p}' in d['parsha']:
        d['section'] = sorted((set(d['section']) - set(here)) | {f'sec:{w}:{p}'})
        d['parsha'] = [x for x in d['parsha'] if x != 'parsha:' + here[0].split(':')[2]]
        sm.pop(here[0], None)
        sm[f'sec:{w}:{p}'] = 'hm_file_parsha'
    d['section_method'] = sm or None


def drop_title_volume(d, otzer):
    """Melukat (2026-12-22): Sefer HaMaamarim Melukat was printed in six volumes, then in four by month. HM's
    folders are the four (`חלק א - תשרי-חשון`); a title's `חלק ה` (every otzer class, two HM items) is of the six.
    One section cannot be both, so a volume a title gave goes; the pieces stage puts back the volume of the
    maamar in the four (`piece_volume`)."""
    if not otzer and 'section' not in d['from_title']:
        return
    keep = [s for s in d['section'] if not re.fullmatch(r'sec:sefer_hamaamarim_melukat:v\d+', s)]
    if len(keep) != len(d['section']):
        d['section'] = keep
        d['work'] = sorted(set(d['work']) | {'work:sefer_hamaamarim_melukat'})
        if not keep and 'section' in d['from_title']:
            d['from_title'].remove('section')


def refine(V, d, title, labels=(), file_name=None):
    """Apply the row-section rules (module docstring, 1) to one facet dict in place. labels: the HM folder labels
    of the item (leaf first) or the otzer class's topic names; file_name: the HM item's `file_name` (None for
    otzer). Sets d['section_method'] and d['sicha']."""
    import sichos
    tolt_file(V, d, file_name)
    sm = dict(d.get('section_method') or {})
    secs = set(d['section'])
    # Likkutei Sichos
    fx = d.get('sicha_fixed')            # overrides/recordings.json names the sicha
    if fx:
        occ = fx['occasion']
        ps = [p for p in occ.split('-') if p in V.parsha]
        s = sichos.Sicha(fx['volume'], occ, fx['number'], {'volume': 'title', 'occasion': 'override'})
        d['parsha'] = sorted('parsha:' + p for p in ps)
        if not ps and not occ.startswith('avos_'):
            d['cal'] = ['cal:' + occ]
            d['cal_role'] = {'cal:' + occ: 'occasion'}
    else:
        s = sichos.identity(V, d, title, labels)
    if s is not None:
        if sichos.WORK_SID not in d['work']:
            d['work'] = sorted(set(d['work']) | {sichos.WORK_SID})
            d['from_title'].append('work')
        vols = {x for x in secs if sichos.VOL_RE.match(x)}
        if s.vol and s.how.get('volume') == 'title':
            want = f'sec:likkutei_sichos:v{s.vol}'
            secs = (secs - vols) | {want}
            sm[want] = 'ls_sicha'
            if 'section' not in d['from_title']:
                d['from_title'].append('section')
        if s.parsha and not d['parsha']:
            d['parsha'] = [s.parsha]
            d['from_title'].append('parsha')
        if s.cal and not d['cal']:
            d['cal'] = [s.cal]
            d['cal_role'] = {s.cal: 'occasion'}
            d['from_title'].append('cal')
    d['sicha'] = s
    # title_narrow: a range folder, a title naming part of it
    by_work = collections.defaultdict(set)
    for x in secs:
        m = _NUMBERED.match(x)
        if m:
            by_work[m.group(1)].add(int(m.group(2)))
    for w, have in sorted(by_work.items()):
        if len(have) < 2 or '/' in w and w.split('/')[0] == 'rambam':
            continue
        if any(x.startswith(f'sec:{w}:') and not _NUMBERED.match(x) for x in secs):
            continue                     # front matter too (`סיכום על דף השער – פרק ב'`): the number is the class's part
        # a work with section_words reads its opening division the same way subjects.fill_from_title did
        # (`מאמר ה פרק ג - מאמר ו` is 5 and 6, not 5: 2026-12-18), else a division word anywhere
        sw = (V.works.get(w) or {}).get('section_words')
        nums = set(text_fields.numbered_division(title, sw) if sw else []) or set(numbers_named(V, title, w))
        if nums and nums < have:
            secs = {x for x in secs if not (x.startswith(f'sec:{w}:') and _NUMBERED.match(x) and
                                           int(x.rsplit(':', 1)[1]) not in nums)}
            for k in sorted(nums):
                sm[f'sec:{w}:{k}'] = 'title_narrow'
    # title: a division word anywhere (works with section_words), a named part (title_sections)
    works = [x[5:] for x in d['work']]
    for w in works:
        wv = V.works.get(w) or {}
        if wv.get('section_words') and not any(x.startswith(f'sec:{w}:') for x in secs):
            for k in division_anywhere(title, wv['section_words']):
                secs.add(f'sec:{w}:{k}')
                sm[f'sec:{w}:{k}'] = 'title'
        ts = wv.get('title_sections')
        if ts and not any(x.startswith(f'sec:{w}:') for x in secs):
            nt = ' ' + N.norm(title) + ' '
            for phrase, slug in sorted(ts.items(), key=lambda kv: (-len(kv[0]), kv[0])):
                if ' ' + N.norm(phrase) + ' ' in nt:
                    secs.add(f'sec:{w}:{slug}')
                    sm[f'sec:{w}:{slug}'] = 'title'
                    break
    # file_range: the HM file name's division range (`…_seif_1-3_…`) widens the title's sections
    for w in works:
        wv = V.works.get(w) or {}
        latin = [x for x in wv.get('section_words') or [] if re.fullmatch(r'[a-z]+', x)]
        fnums = file_divisions(file_name, latin) if latin else []
        if not fnums:
            continue
        have = {int(x.rsplit(':', 1)[1]) for x in secs if x.startswith(f'sec:{w}:') and _NUMBERED.match(x)}
        if any(x.startswith(f'sec:{w}:') and not _NUMBERED.match(x) for x in secs) or not have <= set(fnums):
            continue                     # a named section, or a title that disagrees with the file: keep the title
        for k in fnums:
            if k not in have:
                secs.add(f'sec:{w}:{k}')
                sm[f'sec:{w}:{k}'] = 'file_range'
    # mishna_file / mishna_title: a numbered division inside a chapter (works.json `subsections`)
    # (a row's work can come later, from the title: rec_facts `title_work`; its section is here already)
    for w in sorted(set(works) | {x.split(':')[1] for x in secs if x.startswith('sec:')}):
        how, why = subsections(V, w, secs, sm, title, file_name)
        if why:
            d.setdefault('subsection_declined', {})[w] = why
    d['section'] = sorted(secs)
    d['section_method'] = {k: v for k, v in sorted(sm.items()) if k in secs} or None
    return d


def subsections(V, work, secs, sm, title, file_name):
    """Row 27: add `sec:<work>:<chapter>:<n>` for the mishnayos the file name (else the title) states, to `secs`
    and `sm` in place. Returns (method, None) when it added some, (None, reason) when the source states a number it
    declines (`chapter_conflict`, `no_chapter`, `chapters`, `out_of_range`), (None, None) when it states none."""
    sub = (V.works.get(work) or {}).get('subsections')
    if not sub:
        return None, None
    counts = {int(k): v for k, v in sub['counts'].items()}
    if any(x.startswith(f'sec:{work}:') and not _NUMBERED.match(x) for x in secs):
        return None, None               # front matter (the Introduction): its numbers are not mishnayos
    have = sorted(int(x.rsplit(':', 1)[1]) for x in secs if re.fullmatch(r'sec:%s:\d+' % re.escape(work), x))
    how = 'mishna_file'
    ch, nums = file_subdivisions(file_name)
    if not nums:
        how = 'mishna_title'
        ch, nums = title_subdivisions(title)
    if not nums:
        return None, None
    if ch is not None and have and have != [ch]:
        return None, 'chapter_conflict'
    if ch is None:
        if len(have) != 1:
            return None, 'no_chapter' if not have else 'chapters'
        ch = have[0]
    if ch not in counts or any(not 1 <= n <= counts[ch] for n in nums):
        return None, 'out_of_range'
    if not have:
        secs.add(f'sec:{work}:{ch}')
        sm[f'sec:{work}:{ch}'] = how
    for n in nums:
        secs.add(f'sec:{work}:{ch}:{n}')
        sm[f'sec:{work}:{ch}:{n}'] = how
    return how, None


_FILE_SUB = re.compile(r'(?:^|_)(?:chapter|perek)_(\d{1,2}),?_mishn(?:a|ah|ayos)_(\d{1,2}(?:-\d{1,2})?(?:_&_\d{1,2})*)'
                       r'(?:_|,|$)')


def file_subdivisions(file_name):
    """(chapter, [mishnayos]) an HM file name states: `02-09_pirkei_avos_chapter_2_mishna_9_reb_…` -> (2, [9]);
    `chapter_5,_mishna_12_&_16_--_…` -> (5, [12, 16]); `…_chapter_5_mishna_8-9_…` -> (5, [8, 9]);
    `01-pirkei_avos,_perek_2,_mishna_1_chelek_4_…` -> (2, [1]). (None, []) when it states none."""
    m = _FILE_SUB.search((file_name or '').lower())
    if not m:
        return None, []
    out = []
    for part in m.group(2).split('_&_'):
        a, _, b = part.partition('-')
        a, b = int(a), int(b or a)
        if not a <= b <= a + 5:
            return None, []
        out.extend(range(a, b + 1))
    return int(m.group(1)), sorted(set(out))


_HNUM = r'([יכ]"?[א-ט]|ט"?[וז]|[א-כ])(?![א-ת"])\'?'      # 1-29 in plain letters: `זו` is a word, not 13
_EN_CH = re.compile(r'\b(?:chapter|perek|ch\.)\s*(\d{1,2})\b', re.I)
_EN_MI = re.compile(r'\bmishn(?:a|ah|ayos|ayot|as)\s*(\d{1,2})(?:\s*(-|–|&|,|and)\s*(\d{1,2}))?\b', re.I)
_HE_CH = re.compile(r'(?:^|[\s(\-–])(?:פרק\s+%s|פ"([א-ו])(?=\s))' % _HNUM)
_HE_MI = re.compile(r'(?:^|[\s(\-–])משנ(?:ה|יות)\s+%s(?:(\s*[,\-–]\s*|\s+ו)%s)?' % (_HNUM, _HNUM))
_HE_ABBR = re.compile(r'(?:^|[\s(\-–])פ"([א-ו])\s+מ([א-כ"\']{1,4})(?=[\s,.:]|$)')


def title_subdivisions(title):
    """(chapter or None, [mishnayos]) a title states, the last resort (module docstring, mishna_title):
    `Chapter 2 - Mishna 9` -> (2, [9]); `Mishnayos 3-4` -> (None, [3, 4]); `משנה יב, טז- מהר לשמוע` -> (None, [12, 16]);
    `פרק א' משנה ט הוי מרבה` -> (1, [9]); `פרק"א פ"ג מט"ו הכל צפוי` -> (3, [15]). A range runs to at most 5."""
    t = N.unify_quotes(N.strip_marks(title or ''))
    m = _EN_MI.search(t)
    if m:
        a, sep, b = int(m.group(1)), m.group(2), m.group(3)
        nums = [a] if b is None else (list(range(a, int(b) + 1)) if sep in ('-', '–') else [a, int(b)])
        c = _EN_CH.search(t)
        return (int(c.group(1)) if c else None), _checked(nums)
    m = _HE_ABBR.search(t)
    if m:
        n = N.gem(m.group(2), maxlen=2)
        return (N.gem(m.group(1)), [n]) if n else (None, [])
    m = _HE_MI.search(t)
    if m:
        a = N.gem(m.group(1), maxlen=2)
        b = N.gem(m.group(3), maxlen=2) if m.group(3) else None
        sep = (m.group(2) or '').strip()
        if a is None:
            return None, []
        nums = [a] if b is None else (list(range(a, b + 1)) if sep in ('-', '–') else [a, b])
        c = _HE_CH.search(t[:m.start() + 1])
        ch = N.gem(c.group(1) or c.group(2), maxlen=1) if c else None
        return ch, _checked(nums)
    return None, []


def _checked(nums):
    """A number list read from a title: [] when it runs backward, repeats or spans more than 6."""
    if not nums or nums != sorted(set(nums)) or len(nums) > 6:
        return []
    return nums


def file_divisions(file_name, words):
    """The division numbers an HM file name gives after one of `words` (lower-case Latin section words):
    `01-kuntres_…_seif_1-3_reb_…` -> [1, 2, 3]; `…_seif_18-19,_21_…` -> [18, 19, 21]; `…_seif_4_footnote_30_…` -> [4].
    A chain of three numbers (`seif_14-19-21`: is it 14 and 19-21?) and a backward or long range give []."""
    if not file_name or not words:
        return []
    alt = '|'.join(re.escape(w) for w in sorted(words, key=len, reverse=True))
    m = re.search(r'(?:^|_)(?:%s)_(\d{1,3}(?:-\d{1,3})*(?:,_\d{1,3}(?:-\d{1,3})*)*)(?:_|$)' % alt, file_name.lower())
    if not m:
        return []
    out = []
    for part in m.group(1).split(',_'):
        ns = [int(x) for x in part.split('-')]
        if len(ns) > 2:
            return []
        a, b = ns[0], ns[-1]
        if not a <= b <= a + 20:
            return []
        out.extend(range(a, b + 1))
    return sorted(set(out)) if len(set(out)) == len(out) else []


_NOT_OPENING = re.compile(r'ביאור|הדרן|ספר|קונטרס|פרק|חלק|שער|הקדמה|שיחה|שיחות|סיכום|לקוטי|ליקוטי|תורה אור|רשימ|מאמר')


def opening_before_year(title):
    """Team 5 (data gap 11): a maamar class titled by its opening words and year with no ד"ה (`זאת חוקת תשכ"ט מסלול
    אחרת`): the two or more words before the first Hebrew year, when none of them is a work or division word, a
    digit or a Latin letter. None otherwise. The subjects stage mints the piece from them (from_title piece) only on
    otzer classes with genre:maamar and no piece."""
    t = N.unify_quotes(N.strip_marks(title or '')).strip()
    toks = t.split()
    k = next((i for i, x in enumerate(toks) if N.find_year(x)), None)
    if not k or k < 2:
        return None
    pre = ' '.join(toks[:k])
    if _NOT_OPENING.search(pre) or re.search(r'[A-Za-z\d]', pre):
        return None
    return pre


# ------------------------------------------------------------------ 2. sections from the piece (rid level)

def hemshech_section(work, maamar_key):
    return f'sec:{work}:{maamar_key.replace("-", "_")}'


def rid_sections(placed, vocab, out, rec_sections, works, agree, words_of):
    """{rid: [(section sid, method)]} and {section sid: (label_he, label_en, parent, position)} for new sections.
      placed: pieces.hemshech {rid: (hemshech key, work, maamar key, how, matched)}; vocab: hemshechim.json;
      out: {rid: (piece sid, raw, method)}; rec_sections: {rid: [section sids the facets gave]};
      works: works.json by id; agree(a, b) and words_of(sid): pieces.py's word comparison."""
    adds = collections.defaultdict(list)
    new = {}
    pos = {}
    for h in vocab['hemshechim']:
        w = h['work'][5:]
        for i, m in enumerate(h['maamarim'], 1):
            pos[(h['key'], m['key'])] = (w, m, i)
    for rid, (hk, work, mk, _how, _m) in sorted(placed.items()):
        if not mk or (hk, mk) not in pos:
            continue
        w, m, i = pos[(hk, mk)]
        sid = hemshech_section(w, mk)
        new[sid] = (m['he'], m.get('en'), f'work:{w}', i)
        adds[rid].append((sid, 'hemshech'))
    # every maamar of the vocab has its section, whether or not an HM or otzer recording is placed on it: a maamar
    # only another source teaches (Samach-Vav וישלח יעקב: three chasidut.net classes, none here) still needs its
    # section and `ord` (2026-12-18, hemshechim site data gap 1)
    for (_hk, mk), (w, m, i) in sorted(pos.items(), key=lambda kv: (kv[1][0], kv[1][2])):
        new.setdefault(hemshech_section(w, mk), (m['he'], m.get('en'), f'work:{w}', i))
    # piece_vocab: works.json piece_sections (opening words -> number)
    table = []
    for wid, x in works.items():
        for phrase, n in (x.get('piece_sections') or {}).items():
            table.append((wid, words_of(phrase), n))
    by_piece = collections.defaultdict(list)
    for rid, (p, _raw, _how) in out.items():
        if p:
            by_piece[p].append(rid)
    for p, rids in sorted(by_piece.items()):
        owner = p.split(':')[1]
        ws = p.split(':', 3)[3].split('_')
        hits = sorted({(wid, n) for wid, tw, n in table if wid == owner and agree(ws, tw) and len(tw) >= 2})
        if len(hits) != 1:
            continue
        wid, n = hits[0]
        sid = f'sec:{wid}:{n}'
        for rid in rids:
            if not any(s.startswith(f'sec:{wid}:') for s in rec_sections.get(rid, ())):
                adds[rid].append((sid, 'piece_vocab'))
    # piece_peer: every other recording of the piece with a numbered section of its work has the same one
    for p, rids in sorted(by_piece.items()):
        owner = p.split(':')[1]
        if owner not in works:
            continue
        have = {}
        for rid in rids:
            secs = [s for s in rec_sections.get(rid, ()) if s.startswith(f'sec:{owner}:') and _NUMBERED.match(s)]
            secs += [s for s, _m in adds.get(rid, ()) if s.startswith(f'sec:{owner}:')]
            if secs:
                have[rid] = tuple(sorted(set(secs)))
        vals = set(have.values())
        if len(vals) != 1 or len(next(iter(vals))) != 1:
            continue
        sid = next(iter(vals))[0]
        for rid in rids:
            if rid not in have and not any(s.startswith(f'sec:{owner}:') for s in rec_sections.get(rid, ())):
                adds[rid].append((sid, 'piece_peer'))
    return dict(adds), new


# ------------------------------------------------------------------ 3. subject columns

def occasion_day(parsha_index, sid):
    """The day of the year (Tishrei 1 = 1) a parsha or a cal sid falls on, for ordering pieces within a year:
    a date by its month and day (Adar I before Adar), a parsha read about `23 + 7 * index` (Bereishis after
    Simchas Torah), a named day by its vocabulary month when it has one. None when unknown."""
    if sid.startswith('parsha:'):
        i = parsha_index.get(sid[7:])
        return None if i is None else 23 + 7 * i
    m = re.fullmatch(r'cal:(\d\d)(?:-(\d\d))?', sid)
    if m:
        mo = int(m.group(1))
        mo = 5.5 if mo == 13 else mo
        return int((mo - 1) * 30 + int(m.group(2) or 15))
    return None


def finish_subjects(V, rows, piece_hints=None, ext=None):
    """Every subjects row with the team-5 columns (COLUMNS order): label fixes, level, n of volumes, ord and
    ord_method. piece_hints: {piece sid: (occasion day or None, ext_ord or None)}. ext: {sid: (label_he, label_en,
    label_method)} labels decided elsewhere (pieces). Returns new row dicts; the input rows are not changed."""
    piece_hints = piece_hints or {}
    ext = ext or {}
    works = V.works
    parsha_index = {p: i for i, p in enumerate(V.parsha)}
    chumash_first = {}
    for p, x in V.parsha.items():
        chumash_first.setdefault(x['chumash'], parsha_index[p])
    work_index = {w: i for i, w in enumerate(works)}
    rebbe_index = {r: i for i, r in enumerate(V.rebbes)}
    chumash_index = {c: i for i, c in enumerate(V.chumash)}
    day_index = {d: i for i, d in enumerate(V.days)}
    hlabels = hemshech_labels()
    out = []
    for r0 in rows:
        r = {k: r0.get(k) for k in COLUMNS}
        sid = r['sid']
        lm = r0.get('label_method')
        if sid in ext:
            r['label_he'], r['label_en'], lm = ext[sid]
        if r['facet'] == 'section':
            _section_labels(V, r, hlabels)
            lm = r.pop('_lm', None) or lm
        r['label_method'] = lm or ('source' if r['label_he'] or r['label_en'] else 'sid')
        r['level'] = section_level(V, r) if r['facet'] == 'section' else None
        out.append(r)
    by_parent = collections.defaultdict(list)
    for r in out:
        by_parent[r['parent_sid'] or ''].append(r)
    for _p, kids in by_parent.items():
        keyed = []
        for r in kids:
            k, how = _sort_key(V, r, parsha_index, chumash_first, work_index, rebbe_index, chumash_index,
                               day_index, hlabels, piece_hints)
            keyed.append(((r['facet'] == 'piece',) + k, r['sid'], r, how))     # sections before pieces
        keyed.sort(key=lambda x: (x[0], x[1]))
        for i, (_k, _s, r, how) in enumerate(keyed, 1):
            r['ord'], r['ord_method'] = i, how
    return out


_HLABELS = None


def hemshech_labels():
    """{section sid: (label_he, label_en, position)} of every hemshech maamar in data/vocab/hemshechim.json."""
    global _HLABELS
    if _HLABELS is None:
        import json
        import os
        p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'vocab', 'hemshechim.json')
        vocab = json.load(open(p, encoding='utf-8'))
        _HLABELS = {}
        for h in vocab['hemshechim']:
            for i, m in enumerate(h['maamarim'], 1):
                _HLABELS[hemshech_section(h['work'][5:], m['key'])] = (m['he'], m.get('en'), i)
    return _HLABELS


def _work_of_section(sid):
    return sid.split(':')[1]


def section_level(V, r):
    sid = r['sid']
    parts = sid.split(':')
    work = parts[1]
    w = V.works.get(work) or {}
    if _VOL.match(sid):
        return 'volume'
    if w.get('year_series') and len(parts) in (3, 4) and parts[2] in V.rebbes:
        return 'rebbe' if len(parts) == 3 else 'year'
    if sid in hemshech_labels():
        return 'maamar'
    if r['n'] is not None and _NUMBERED.match(sid):
        parent_work = r['parent_sid'] or ''
        if parent_work.startswith('sec:rambam'):
            return 'chapter'
        if _subsection(w, sid):
            return w['subsections']['level']
        return w.get('section_level') or 'chapter'
    tail = parts[-1]
    groups = w.get('section_groups') or {}
    if len(parts) == 3 and any(g['slug'] == tail for g in groups.get('groups', [])):
        return groups['level']          # chasidut ingest: Tehillim's books (works.json section_groups)
    if work in TOLT and len(parts) == 3:
        return 'book' if tail.startswith('sefer_') else 'parsha'
    if work.startswith('rambam') and len(parts) == 3:
        return 'hilchos'
    if tail in (w.get('front_matter') or []):
        return 'front_matter'
    return 'named'


def _subsection(w, sid):
    """Whether sid is a numbered division inside a numbered section of a work with `subsections`
    (`sec:pirkei_avos:2:9`)."""
    return bool(w.get('subsections')) and re.fullmatch(r'sec:[^:]+:\d+:\d+', sid) is not None


def _section_labels(V, r, hlabels):
    """Fix a section row's labels in place (module docstring, 3); sets r['_lm'] when it changed them."""
    sid = r['sid']
    parts = sid.split(':')
    work = parts[1]
    w = V.works.get(work) or {}
    tail = parts[-1]
    hand = (w.get('section_labels') or {}).get(tail) if len(parts) == 3 else None
    old = (r['label_he'], r['label_en'])
    if hand:
        r['label_he'], r['label_en'] = hand.get('he') or r['label_he'], hand.get('en') or r['label_en']
        r['_lm'] = 'vocab'
        return
    if sid in hlabels:
        he, en, _i = hlabels[sid]
        r['label_he'], r['label_en'], r['_lm'] = he, en, 'vocab'
        return
    m = _VOL.match(sid)
    if m:
        n = int(m.group(2))
        r['n'] = n
        months = (w.get('volume_labels') or {}).get(str(n)) or {}
        he = f"{w.get('he', work)} חלק {heb(n)}" + (f" - {months['he']}" if months.get('he') else '')
        en = f"{w.get('en', work)}, Vol. {n}" + (f": {months['en']}" if months.get('en') else '')
        r['label_he'], r['label_en'] = he, en
        r['short_he'] = f'חלק {heb(n)}' + (f" - {months['he']}" if months.get('he') else '')
        r['short_en'] = f'Vol. {n}' + (f": {months['en']}" if months.get('en') else '')
        r['short_method'] = 'volume'
        r['_lm'] = 'vocab' if months else 'volume'
        return
    if r['n'] is not None and _NUMBERED.match(sid):
        n = r['n']
        word = w.get('section_word') or ['פרק', 'Chapter']
        if (r['parent_sid'] or '').startswith('sec:rambam'):
            word = ['פרק', 'Chapter']
        if _subsection(w, sid):
            word = w['subsections']['word']           # row 27: `משנה ט` / `Mishna 9`
        he, en = f'{word[0]} {heb(n)}', f'{word[1]} {n}'
        if (he, en) != old:
            r['label_he'], r['label_en'] = he, en
            r['_lm'] = 'number'
            if old[0] and old[0] != he and old[0] not in (r['aliases'] or []):
                r['aliases'] = ([old[0]] + list(r['aliases'] or []))[:12]
        return
    if work in TOLT and len(parts) == 3:
        if tail.startswith('sefer_') and tail[6:] in V.chumash:
            c = V.chumash[tail[6:]]
            # the chumash vocabulary's names already say 'ספר ויקרא' / 'Sefer Vayikra' (2026-12-21: these were
            # 'Sefer Sefer Vayikra'); the prefix is added only to a name without it
            he = c['he'] if c['he'].startswith('ספר ') else f"ספר {c['he']}"
            en = c['en'] if c['en'].startswith('Sefer ') else f"Sefer {c['en']}"
        elif tail in V.parsha:
            he, en = r['label_he'] or V.parsha[tail]['he'], V.parsha[tail]['en']
        elif tail in V.days:
            he, en = r['label_he'] or V.days[tail]['he'], V.days[tail]['en']
        else:
            return
        if (he, en) != old:
            r['label_he'], r['label_en'] = he, en
            r['_lm'] = 'parsha'


def _sort_key(V, r, parsha_index, chumash_first, work_index, rebbe_index, chumash_index, day_index, hlabels,
              piece_hints):
    sid, facet = r['sid'], r['facet']
    tail = sid.split(':', 1)[1]
    label = N.norm(r['label_he'] or r['label_en'] or sid)
    if facet == 'parsha':
        return (1, parsha_index.get(tail, 999), ''), 'vocab'
    if facet == 'chumash':
        return (1, chumash_index.get(tail, 999), ''), 'vocab'
    if facet == 'work':
        return (1, work_index.get(tail, 999), ''), 'vocab'
    if facet == 'rebbe':
        return (1, rebbe_index.get(tail, 999), ''), 'vocab'
    if facet == 'calendar':
        m = re.fullmatch(r'(\d\d)(?:-(\d\d))?', tail)
        if m:
            return (1, int(m.group(1)) * 100 + int(m.group(2) or 0), ''), 'vocab'
        if tail in day_index:
            return (2, day_index[tail], ''), 'vocab'
        return (3, 0, label), 'label'
    if facet == 'year':
        return (1, int(tail), ''), 'number'
    if facet == 'piece':
        occ, eo = piece_hints.get(sid, (None, None))
        if occ is not None:
            return (1, occ, '%06d' % (eo if eo is not None else 999999) + label), 'occasion'
        if eo is not None:
            return (2, eo, label), 'ext_ord'
        return (3, 0, label), 'label'
    if facet == 'section':
        parts = sid.split(':')
        work = parts[1]
        w = V.works.get(work) or {}
        fm = w.get('front_matter') or []
        if parts[-1] in fm and len(parts) == 3:
            return (0, fm.index(parts[-1]), ''), 'front_matter'
        m = _VOL.match(sid)
        if m:
            return (1, int(m.group(2)), ''), 'number'
        if r['n'] is not None:
            return (1, r['n'], ''), 'number'
        if sid in hlabels:
            return (1, hlabels[sid][2], ''), 'vocab'
        if w.get('year_series') and len(parts) == 4 and parts[3].isdigit():
            return (1, int(parts[3]), ''), 'number'
        if w.get('year_series') and len(parts) == 3 and parts[2] in rebbe_index:
            return (1, rebbe_index[parts[2]], ''), 'vocab'
        if work in TOLT and len(parts) == 3:
            t = parts[2]
            if t.startswith('sefer_') and t[6:] in chumash_first:
                return (1, chumash_first[t[6:]] * 2 - 1, ''), 'vocab'
            if t in parsha_index:
                return (1, parsha_index[t] * 2, ''), 'vocab'
            if t in day_index:
                return (2, day_index[t], ''), 'vocab'
        order = w.get('section_order') or []
        if parts[-1] in order and len(parts) == 3:
            return (1, order.index(parts[-1]), ''), 'vocab'
    return (3, 0, label), 'label'


# ------------------------------------------------------------------ the recordings hook

def apply(ctx, rows):
    """Recordings stage: add the rid-level sections (pieces stage, `sections.of_rid`) and write every section
    method (`refine`'s from the facets, the rid-level ones, and the year sections already there) to
    `section_method`."""
    hm_f = ctx.state['subjects.item_facets']
    oz_f = ctx.state['subjects.otzer_facets']
    of_rid = ctx.state.get('sections.of_rid') or {}
    n = collections.Counter()
    for r in rows:
        f = hm_f.get(r['hm_item_id']) if r['src'] == 'hm' else oz_f.get(r['otzer_shiur_id'])
        sm = dict(r['section_method'] or {})
        for s, how in ((f or {}).get('section_method') or {}).items():
            if s in r['section']:
                sm[s] = how
        for s, how in of_rid.get(r['rid'], ()):
            if s not in r['section']:
                r['section'] = r['section'] + [s]
            sm[s] = how
        r['section_method'] = dict(sorted(sm.items())) or None
        for how in set(sm.values()):
            n[how] += 1
    for k in ROW_METHODS:
        ctx.fact(f'section_method_{k}', n[k])
