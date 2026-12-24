"""Stage `subjects`: subject concepts, their sources and the otzer term tree (SPEC 4.2). Owned by the Subjects agent.

Emits:
    subjects/             one row per concept (key = ids.subject_key(sid))
    subject_sources/      one row per source label: otzer term (id + 1,000,000), HM category (id), HM topic
                          (id + 2,000,000)
    otzer_term_tree.json  the otzer litwork/topic hierarchy recovered from term order plus counts (hier.py)
Reads: data/vocab/*.json (hand-edited), data/mappings/label_map/ (only `accepted` rows), overrides/subjects*.json.

ctx.state (the hand-off; shape documented in scripts/README.md, "Subjects hand-off"):
    subjects.item_facets     {hm item id: facet dict}
    subjects.otzer_facets    {otzer shiur_id: facet dict}
    subjects.title_work      {hm item id: work id its title names} (row 24, rec_facts `title_work`)
    subjects.label_queue     [label dict]  labels for the LLM pass (label_queue.py export)
    subjects.candidates      {list name: [[sid, he, en], ...]}  candidate lists the queue refers to
    subjects.known_sids      set of every sid in subjects/
    subjects.label_review    [label_map row]  rows with status needs_review (for the review stage)
    subjects.unmapped_labels [label dict]  queued labels with no label_map row (unmapped_label review rows)
    subjects.piece_sid       piece_sid(rebbe_or_work, year, dibur_text) -> sid, for piece matching downstream

overrides/subjects.json decisions: key `otzer_term:<id>`, `hm_category:<id>`, `hm_topic:<id>` (one source) or
`lk:<label key>` (every source queued under that label key); decision a sid, a list of sids, "ignore" (no sid), or
{"sid", "label_he", "label_en", "parent_sid", "aliases"} for a new concept. It replaces the source's own sids, and
its descendants fold from the new sids.

overrides/recordings.json decisions (2026-12-22): key `hm_item:<id>` or `otzer_class:<shiur id>`; decision an object
that replaces whole facets of that one recording or class, `{"parsha": ["parsha:tazria"], ...}` (any of FACETS; an
empty list clears one), and / or `"sicha": {"volume", "occasion", "number"}`, the Likkutei Sichos sicha it is
(sichos.py). For a recording its own source filed or titled wrongly, where no rule can tell. Applied after the title
rules, before sections.refine. A `piece` given here also wins over the piece of the recording's HM folder.

Rules: subjects.md 5.2 (TO/LT split, a parsha or chumash under TO/LT is a section, סימן folds into פרק, ranges
expand, compound labels) with the fixes of subjects.md 6 (Tes-Yud Kislev is 9-10, `29-30 Cheshvan` parses,
קונטרס עץ חיים is an alias, ליקוטי שיחות ד' without חלק is a volume).

Facets: `rebbe` is the author of a text; `persons` (person:<id>, data/vocab/persons.json plus every rebbe under its
rebbes.json id) is who a recording is about. An HM topic naming a rebbe, or a rebbe under a stories branch, gives
person:<rebbe>; other people come from the label map (docs/llm-label-mapping.md, the person rule).
"""
import re
from collections import Counter, defaultdict

import ids
import norm as N
import pieces
import sections
import text_fields

OVERRIDES = ('subjects', 'recordings')

FACETS = ('rebbe', 'work', 'section', 'parsha', 'chumash', 'cal', 'year', 'genre', 'topics', 'persons', 'piece')
PREFIX_FACET = {'rebbe': 'rebbe', 'work': 'work', 'sec': 'section', 'parsha': 'parsha', 'chumash': 'chumash',
                'cal': 'cal', 'year': 'year', 'genre': 'genre', 'topic': 'topics', 'tag': 'topics', 'person': 'persons',
                'piece': 'piece'}
SUBJECT_FACET = {'rebbe': 'rebbe', 'work': 'work', 'sec': 'section', 'parsha': 'parsha', 'chumash': 'chumash',
                 'cal': 'calendar', 'year': 'year', 'topic': 'topic', 'tag': 'tag', 'genre': 'genre', 'person': 'person',
                 'piece': 'piece'}
SEG_OF_PREFIX = {'rebbe': 'rebbe', 'work': 'work', 'sec': 'section', 'parsha': 'parsha', 'chumash': 'chumash',
                 'cal': 'date', 'year': 'year', 'genre': 'structural', 'topic': 'topic', 'tag': 'topic',
                 'person': 'person', 'piece': 'piece'}
SID_RE = re.compile(r'(rebbe|work|sec|parsha|chumash|cal|year|topic|tag|genre|person|piece):\S.*')
TOLT = ('torah_or', 'likkutei_torah', 'to_lt')
CHUMASH_IDS = ('bereishis', 'shemos', 'vayikra', 'bamidbar', 'devarim')
MAX_LIST = 120          # cap on source-id lists in subjects rows (2,000-character line cap)
# label kinds whose null answer means "no counterpart, keep the rule sid" (for the others: "not a subject")
KEEP_ON_NULL = ('otzer_term', 'rambam_hilchos', 'en_named')


def slug(s):
    return re.sub(r'\s+', '_', s.strip())


def heb_num(n):
    """1..999 -> Hebrew numeral letters without quotes (15 -> טו, 16 -> טז)."""
    out = ''
    for v, c in ((400, 'ת'), (300, 'ש'), (200, 'ר'), (100, 'ק')):
        while n >= v:
            out += c
            n -= v
    if n == 15:
        return out + 'טו'
    if n == 16:
        return out + 'טז'
    for v, c in ((90, 'צ'), (80, 'פ'), (70, 'ע'), (60, 'ס'), (50, 'נ'), (40, 'מ'), (30, 'ל'), (20, 'כ'), (10, 'י'),
                 (9, 'ט'), (8, 'ח'), (7, 'ז'), (6, 'ו'), (5, 'ה'), (4, 'ד'), (3, 'ג'), (2, 'ב'), (1, 'א')):
        while n >= v:
            out += c
            n -= v
    return out


def is_heb(s):
    return bool(re.search('[א-ת]', s or ''))


def num_tok(tok, maxlen=3):
    """'12' or a Hebrew numeral token -> int, else None."""
    t = N.strip_quotes(tok or '')
    if t.isdigit() and len(t) <= 3:
        return int(t)
    return N.gem(t, maxlen=maxlen)


def tag_key(label):
    """Safe label key for tags: norm, and a lone ה (ה') becomes השם. No skeleton (it over-merges)."""
    n = N.norm(label)
    n = re.sub(r'(^| )ה( |$)', r'\1השם\2', n)
    return n


# ------------------------------------------------------------------ vocabulary

class Vocab:
    def __init__(self, ctx):
        def need(name):
            v = ctx.read_json('vocab/' + name)
            assert v is not None, f'data/vocab/{name} is missing'
            return v
        W = need('works.json')['works']
        P = need('parshiyos.json')
        C = need('calendar.json')
        R = need('rebbes.json')['rebbes']
        G = need('genres.json')
        T = need('topics.json')['topics']
        PE = need('persons.json')['persons']

        self.works = {w['id']: w for w in W}
        self.work_alias = {}
        for w in W:
            for a in [w['he'], w['en']] + w['aliases']:
                if a:
                    self.work_alias.setdefault(N.norm(a), w['id'])
        self.parsha = {p['id']: p for p in P['parshiyos']}
        self.parsha_alias = {}
        for p in P['parshiyos']:
            for a in [p['he'], p['en']] + p['aliases']:
                self.parsha_alias.setdefault(N.norm(a), p['id'])
        self.combined_parsha = {N.norm(a): c['ids'] for c in P['combined'] for a in c['labels']}
        self.chumash = {c['id']: c for c in P['chumashim']}
        self.chumash_alias = {}
        for c in P['chumashim']:
            for a in [c['he'], c['en']] + c['aliases']:
                self.chumash_alias.setdefault(N.norm(a), c['id'])
        self.months = {m['id']: m for m in C['months']}
        self.month_alias = {}
        for m in C['months']:
            for a in [m['he'], m['en']] + m['aliases']:
                self.month_alias.setdefault(N.norm(a), m['id'])
        self.days = {d['id']: d for d in C['days']}
        self.day_alias = {}
        for d in C['days']:
            for a in [d['he'], d['en']] + d['aliases']:
                self.day_alias.setdefault(N.norm(a), d['id'])
        self.combined_days = {N.norm(a): c['ids'] for c in C.get('combined', []) for a in c['labels']}
        self.en_letters = C['en_letters']
        self.rebbes = {r['id']: r for r in R}
        self.rebbe_alias = {}
        for r in R:
            for a in [r['he'], r['en']] + r['aliases']:
                self.rebbe_alias.setdefault(N.norm(a), r['id'])
        # people a recording is about (person:<id>): persons.json plus every rebbe (same id, kind rebbe)
        self.persons = {r['id']: dict(r, kind='rebbe') for r in R}
        for p in PE:
            assert p['id'] not in self.persons, f'persons.json: id {p["id"]} is taken (a rebbes.json id?)'
            self.persons[p['id']] = p
        self.genres = {g['id']: g for g in G['genres']}
        self.genre_label = {}
        for g in G['genres']:
            for a in g['labels']:
                self.genre_label.setdefault(N.norm(a), g['id'])
        self.structural = {N.norm(x) for x in G['structural']}
        self.oz_subject = {N.norm(x['label']): x['sids'] for x in G['oz_subject']}
        self.topic_parents = {N.norm(x) for x in G['topic_parents']}
        self.topics = {t['id']: t for t in T}
        self.topic_alias = {}
        for t in T:
            for a in [t['he'], t['en']] + t['aliases']:
                if a:
                    self.topic_alias.setdefault(tag_key(a), t['id'])
        # longest first, for title extraction
        self.work_alias_sorted = sorted(self.work_alias.items(), key=lambda x: (-len(x[0]), x[0]))
        self.parsha_alias_sorted = sorted(self.parsha_alias.items(), key=lambda x: (-len(x[0]), x[0]))
        self.day_alias_sorted = sorted(((k, v) for k, v in self.day_alias.items() if is_heb(k)),
                                       key=lambda x: (-len(x[0]), x[0]))
        self.heb_months = sorted((k for k in self.month_alias if is_heb(k)), key=lambda x: (-len(x), x))

    # --- sids
    def cal_day(self, month, day):
        return f'cal:{self.months[month]["num"]:02d}-{day:02d}'

    def cal_month(self, month):
        return f'cal:{self.months[month]["num"]:02d}'

    def day_sid(self, did):
        d = self.days[did]
        return ('cal:' + d['date']) if d['date'] else ('cal:' + did)

    def rebbe_of_year(self, y):
        if y is None:
            return None
        for r in self.rebbes.values():
            if r['years'] and r['years'][0] <= y <= r['years'][1]:
                return r['id']
        return 'rebbe' if y > 5710 else None

    def parent_work(self, wid):
        w = self.works.get(wid)
        if w:
            return w.get('parent')
        return wid.split('/')[0] if '/' in wid else None


# ------------------------------------------------------------------ context-free classifier

REWRITES = [(r'^(מוצ"ש|מוצש"ק|מוצאי שבת|מוציא שבת|מוצאי ש"ק) (פרשת |פ\' )?', ''),
            (r'^דרושים ל(שבת שובה)', r'\1'), (r'^דרושים ל', ''), (r'^שבת לפני ', ''), (r'^סיכום על ', '')]
SEC_KIND = {'פרק': 'n', 'פרקים': 'n', 'סימן': 'n', 'סימנים': 'n', 'שער': 'n', 'chapter': 'n', 'chapters': 'n',
            'perek': 'n', 'siman': 'n', 'ch': 'n', 'חלק': 'v', 'חלקים': 'v', 'chelek': 'v', 'vol': 'v',
            'volume': 'v'}
SERIES_RE = re.compile(r'^series ?\d+')


class Classifier:
    def __init__(self, vocab, authors):
        self.v = vocab
        sp = {}
        for a in authors:
            for k in ('name_en', 'name_he', 'name_yi'):
                nm = a.get(k)
                if nm and nm != 'None':
                    sp.setdefault(N.norm(nm), a['id'])
                    sp.setdefault(N.norm(re.sub(r"^(ר'|ר׳|הרב|Reb|Rabbi) ", '', nm)), a['id'])
        self.spk = sp
        self._cache = {}

    def speaker_of(self, n):
        if n in self.spk:
            return self.spk[n]
        n2 = re.sub(r'^(ר|הרב|reb|rabbi|rav|harav) ', '', n)
        return self.spk.get(n2)

    def section_of(self, label):
        """-> (kind 'n'|'v', [numbers]) or None. סימן folds into פרק (n); ranges expand."""
        toks = N.norm(label).split()
        if len(toks) < 2 or toks[0] not in SEC_KIND:
            return None
        kind = SEC_KIND[toks[0]]
        a = num_tok(toks[1])
        if a is None or not 1 <= a <= 999:
            return None
        if toks[0] == 'שער' and (len(toks) > 2 or not N.is_heb_num_token(toks[1], 2)):
            return None
        j = 2
        if j < len(toks) and toks[j] in ('עד', 'to', 'ו', 'and'):
            j += 1
        if j < len(toks) and toks[j] in SEC_KIND:
            j += 1
        b = None
        if j < len(toks):
            t = toks[j]
            b = num_tok(t)
            if b is None and t.startswith('ו') and len(t) > 1:
                b = num_tok(t[1:])
        if b is not None and a < b <= a + 60:
            return (kind, list(range(a, b + 1)))
        return (kind, [a])

    def dates_of(self, label):
        """-> [(month, day)] or None. Handles day ranges ('ט-י כסלו', '29-30 Cheshvan') and Tes-Yud Kislev (9-10)."""
        v = self.v
        raw = N.unify_quotes(N.strip_marks(label or '')).strip()
        m = re.match(r'^(\S{1,4}?)\s*[-–]\s*(\S{1,4}?)\s*[-–]?\s+(.+?)$', raw)
        if m:
            a, b = num_tok(m.group(1), 2), num_tok(m.group(2), 2)
            mo = v.month_alias.get(N.norm(m.group(3)))
            rest = N.norm(m.group(3)).split(' ')
            mo = mo or v.month_alias.get(' '.join(rest[:2])) or v.month_alias.get(rest[0])
            if a and b and mo and 1 <= a < b <= 30 and b - a <= 2:
                return [(mo, d) for d in range(a, b + 1)]
        n = N.norm(label)
        m = re.match(r'^(\d{1,2}) ([a-z]+(?: i{1,2})?)\b', n)
        if m and m.group(2) in v.month_alias and 1 <= int(m.group(1)) <= 30:
            return [(v.month_alias[m.group(2)], int(m.group(1)))]
        m = re.match(r'^([a-z]+(?: i{1,2})?) (\d{1,2})$', n)
        if m and m.group(1) in v.month_alias and 1 <= int(m.group(2)) <= 30:
            return [(v.month_alias[m.group(1)], int(m.group(2)))]
        toks = n.split(' ')
        if len(toks) >= 2 and N.is_heb_num_token(toks[0], 2):
            d = N.gem(toks[0])
            for k in (2, 1):
                mm = ' '.join(toks[1:1 + k])
                if mm in v.month_alias and 1 <= d <= 30:
                    return [(v.month_alias[mm], d)]
        # English letter names: descending letters sum (Yud Tes = 19), ascending consecutive = range (Tes Yud = 9-10)
        if len(toks) >= 2 and toks[-1] in v.month_alias:
            vals = [v.en_letters.get(t) for t in toks[:-1]]
            if all(x is not None for x in vals):
                mo = v.month_alias[toks[-1]]
                if len(vals) == 2 and vals[1] == vals[0] + 1:
                    return [(mo, vals[0]), (mo, vals[1])]
                if all(vals[i] >= vals[i + 1] for i in range(len(vals) - 1)):
                    s = sum(vals)
                    if 1 <= s <= 30:
                        return [(mo, s)]
        return None

    def days_of(self, label):
        """-> [day id] for named days, incl. compounds 'X - Y'; with a trailing year dropped."""
        v = self.v
        n = N.norm(label)
        n2 = re.sub(r' ?(ה)?ת[א-ת]{1,3}$', '', n)
        for x in (n, n2):
            if x in v.combined_days:
                return list(v.combined_days[x])
            if x in v.day_alias:
                return [v.day_alias[x]]
        parts = [p.strip() for p in re.split(r'\s[-–]\s', N.unify_quotes(N.strip_marks(label)))]
        if len(parts) == 2:
            got = [v.day_alias.get(N.norm(p)) for p in parts]
            if all(got):
                return got
        return None

    def parsha_of(self, label):
        v = self.v
        n = N.norm(label)
        n = re.sub(r'^(פרשת|פ|parshas|parsha|parshat) ', '', n)
        if n in v.combined_parsha:
            return list(v.combined_parsha[n])
        n1 = re.sub(r' [א-ת]$', '', n)
        for x in (n, n1):
            if x in v.parsha_alias:
                return [v.parsha_alias[x]]
        parts = n.split(' ')
        if len(parts) == 2 and all(p in v.parsha_alias for p in parts):
            return [v.parsha_alias[p] for p in parts]
        return None

    def work_of(self, label):
        """-> (work id, year or None, section or None)."""
        v = self.v
        n = N.norm(label)
        if n in v.work_alias:
            return (v.work_alias[n], None, None)
        # fix (subjects.md 6): 'ליקוטי שיחות ד'' without חלק is a volume; a work alias plus one quoted numeral
        toks = n.split(' ')
        if len(toks) >= 2:
            head, last = ' '.join(toks[:-1]), toks[-1]
            raw_last = N.unify_quotes(label.strip()).split(' ')[-1] if label.strip() else ''
            if head in v.work_alias and ("'" in raw_last or '"' in raw_last or last.isdigit()):
                k = num_tok(last)
                if k and k < 100:
                    return (v.work_alias[head], None, ('v', [k]))
        # 'ספר המאמרים מלוקט - חלק ג - אדר-סיון': a work alias, חלק and a numeral, then anything, is that volume
        m = re.match(r'^(.+?) (?:חלק|volume) ([א-ת]{1,2}|\d{1,2})(?: .*)?$', n)
        if m and m.group(1) in v.work_alias:
            k = num_tok(m.group(2), 2)
            if k:
                return (v.work_alias[m.group(1)], None, ('v', [k]))
        m = re.match(r'^(ספר המאמרים|ספר השיחות|המשך|sefer hamaamarim|sefer hamaamorim|sefer hasichos) (.+)$', n)
        if m:
            y = N.find_year(label)
            w = {'ספר השיחות': 'sefer_hasichos', 'sefer hasichos': 'sefer_hasichos'}.get(m.group(1), 'sefer_hamaamarim')
            if y:
                return (w, y, None)
            if w == 'sefer_hamaamarim' and m.group(1) != 'המשך':
                return (w, None, None)
        if n.startswith('קונטרס '):
            return ('kuntresim/' + slug(n[7:]), N.find_year(label), None)
        return None

    def classify(self, label):
        """-> (type, value) for one label without context. Cached."""
        if label in self._cache:
            return self._cache[label]
        r = self._classify(label)
        self._cache[label] = r
        return r

    def _classify(self, label):
        v = self.v
        t = N.unify_quotes(N.strip_marks(label or '')).strip()
        m = re.match(r'^(לקוטי שיחות|ליקוטי שיחות|likkutei sichos|likutei sichos) [-–] (.+)$', t, re.I)
        if m:
            s = self.section_of(m.group(2))
            if s:
                return ('work_section', ('likkutei_sichos', s))
        for a, b in REWRITES:
            t2 = re.sub(a, b, t)
            if t2 != t:
                t = t2.strip()
                break
        n = N.norm(t)
        if not n:
            return ('other', None)
        if n in v.structural or n in v.genre_label:
            return ('struct', v.genre_label.get(n))
        if SERIES_RE.match(n):
            return ('series', None)
        s = self.section_of(t)
        if s:
            return ('section', s)
        d = self.dates_of(t)
        if d:
            return ('date', d)
        if n in v.month_alias:
            return ('month', v.month_alias[n])
        m = re.match(r'^(ראש חודש|רח|אדר ח|אדרח) (.+)$', n)
        if m and m.group(2) in v.month_alias:
            return ('date', [(v.month_alias[m.group(2)], 1)])
        m = re.match(r'^(שבת מברכים|מברכים|שבת מברכין) (.+)$', n)
        if m and m.group(2) in v.month_alias:
            return ('holiday', ['shabbos_mevarchim'])
        if n in v.chumash_alias:
            return ('chumash', v.chumash_alias[n])
        p = self.parsha_of(t)
        if p:
            return ('parsha', p)
        h = self.days_of(t)
        if h:
            return ('holiday', h)
        w = self.work_of(t)
        if w:
            return ('work', w)
        rb = v.rebbe_alias.get(n) or v.rebbe_alias.get(re.sub(r'^the ', '', n))
        if rb:
            return ('rebbe', rb)
        sp = self.speaker_of(n)
        if sp:
            return ('speaker', sp)
        y = N.find_year(t)
        if y and len(N.strip_quotes(n).replace(' ', '')) <= 5:
            return ('year', y)
        if y:
            return ('titled_with_year', y)
        return ('other', None)


# ------------------------------------------------------------------ path state

class State:
    __slots__ = ('f', 'work', 'year', 'rebbe', 'chumash', 'named_ok', 'base', 'delivered', 'topic_parent',
                 'role', 'after_work', 'month_seg')

    def __init__(self):
        self.f = {k: [] for k in FACETS}
        self.work = None          # current work id
        self.year = None
        self.rebbe = None
        self.chumash = None
        self.named_ok = False     # a free-text label here is a named section of `work`
        self.base = None          # named-section sid a following section number hangs from
        self.delivered = False    # under a by-year/by-month farbrengen branch
        self.topic_parent = False
        self.role = {}            # cal sid -> occasion | delivered
        self.after_work = False
        self.month_seg = None     # the cal month sid a month segment on this path added (Adar I refinement)

    def copy(self):
        s = State()
        s.f = {k: list(v) for k, v in self.f.items()}
        for a in self.__slots__[1:]:
            setattr(s, a, getattr(self, a))
        s.role = dict(self.role)
        return s

    def add(self, sid, role=None):
        fac = PREFIX_FACET[sid.split(':', 1)[0]]
        if sid not in self.f[fac]:
            self.f[fac].append(sid)
        if fac == 'cal':
            self.role.setdefault(sid, role or 'occasion')


def adar_i_refine(S, day_sids):
    """HM files Adar I days ("יד אדר א") under a month category named plain "אדר" / "Adar", which
    resolves to Adar (`cal:06`). A day of Adar I (`cal:13-DD`) under it means that branch is Adar I:
    replace the inherited `cal:06` month tag with `cal:13`, and an inherited Adar day of the same
    date (`א - אדר` above `א אדר א׳ תשנ"ב`: `cal:06-01` -> `cal:13-01`), keeping their roles.
    Only that refinement: any other month/day disagreement is left as filed.
    docs/method.md "Adar I under a plain Adar"."""
    if S.month_seg != 'cal:06' or not any(d.startswith('cal:13-') for d in day_sids):
        return
    if any(d.startswith('cal:06-') for d in day_sids):
        return
    swap = {'cal:06': 'cal:13'}
    swap.update({'cal:06-' + d[7:]: d for d in day_sids if d.startswith('cal:13-')})
    cal = S.f['cal']
    for a, b in swap.items():
        if a in cal:
            cal[cal.index(a)] = b
            role = S.role.pop(a, 'occasion')
            S.role.setdefault(b, role)
    cal[:] = list(dict.fromkeys(cal))
    S.month_seg = 'cal:13'


def is_leap(y):
    """A Hebrew leap year (13 months, Adar I and Adar II)."""
    return (7 * y + 1) % 19 < 7


def adar_i_from_topics(d, sts, topic_cal):
    """An HM item whose topics give it an Adar I day (the topic פורים קטן: `cal:13-14`) while its category
    path puts it under a plain "אדר" month (`cal:06`, adar_i_refine's month_seg), in a leap year. The path's
    Adar is then Adar I where the topic says so:
      - the month `cal:06` -> `cal:13` (kept beside it if a plain Adar day of another date stays);
      - a path day of the same date (`cal:06-14` under the topic's `cal:13-14`) -> dropped into the topic's day;
      - a path day of another date (`יב - אדר` above a sicha about Purim Katan) stays as filed: neither the
        path nor the topic says which Adar its 12th was.
    Only items whose every year is a leap year: outside one, Purim Katan is a reference, not a date.
    docs/method.md "Adar I under a plain Adar"."""
    adar_i = [s for s in topic_cal if s.startswith('cal:13-')]
    if not adar_i or 'cal:06' not in d['cal'] or not any(S.month_seg == 'cal:06' for S in sts):
        return False
    years = [int(y[5:]) for y in d['year']]
    if not years or not all(is_leap(y) for y in years):
        return False
    role = d['cal_role']
    same = {'cal:06-' + s[7:]: s for s in adar_i}
    for a, b in same.items():
        if a in d['cal']:
            r = role.pop(a)
            role[b] = r if role.get(b, r) == r else 'both'
    cal = [s for s in d['cal'] if s not in same] + ['cal:13']
    if not any(s.startswith('cal:06-') for s in cal):
        cal.remove('cal:06')
        role.setdefault('cal:13', role.pop('cal:06'))
    else:
        role.setdefault('cal:13', role.get('cal:06', 'occasion'))
    d['cal'] = sorted(set(cal))
    d['cal_role'] = {s: role.get(s, 'occasion') for s in d['cal']}
    return True


class Folder:
    """Folds a path of labels into facets, one segment at a time (subjects.md 5.2)."""

    def __init__(self, vocab, cls):
        self.v = vocab
        self.c = cls
        self.named_reg = {}       # (work, skeleton) -> slug
        self.tag_reg = {}         # tag key -> slug
        self.not_piece = Counter()  # reason -> leaf labels that name no piece (pieces.not_a_piece)
        self.last_rule = None     # the rule of the last fold whose source method is its own (section_word)

    # --- concept ids that need a registry
    def named_sid(self, work, label, base=None):
        n = tag_key(label)
        n = re.sub(r'^(מצות|מצוות|מצוה|איסור|שער|דה|ד ה|הלכות|hilchos|hilchot) ', '', n)
        n = re.sub(r' [א-ת]$', '', n).replace('ומחיית', 'מחיית').replace('זכירת ', '').strip() or N.norm(label)
        sk = N.label_skel(n)
        key = (work, sk)
        if key not in self.named_reg:
            hit = None
            words = set(sk.split())
            if len(words) >= 2:
                # same section worded longer or shorter: every word of the shorter, 2+ words, is in the longer
                for (w2, s2), sl in sorted(self.named_reg.items()):
                    w2s = set(s2.split())
                    if w2 == work and len(w2s) >= 2 and (words <= w2s or w2s <= words):
                        hit = sl
                        break
            self.named_reg[key] = hit or slug(n)
        return f'sec:{work}:{self.named_reg[key]}'

    def tag_sid(self, label):
        k = tag_key(label)
        if not k:
            return None
        tid = self.v.topic_alias.get(k)
        if tid:
            return 'topic:' + tid
        self.tag_reg.setdefault(k, slug(k))
        return 'tag:' + self.tag_reg[k]

    def piece_sid(self, owner, year, text):
        return piece_sid(owner, year, text)

    def resolve_tolt(self, S, label=None, chumash=None):
        if S.work in TOLT and label and 'מגילת אסתר' in label:
            return 'torah_or'
        if S.work != 'to_lt':
            return S.work
        if chumash:
            return 'torah_or' if chumash in ('bereishis', 'shemos') else 'likkutei_torah'
        if label and 'מגילת אסתר' in label:
            return 'torah_or'
        if label and ('ימים טובים' in label or 'שיר השירים' in label):
            return 'likkutei_torah'
        return 'to_lt'

    def move_tolt(self, S, wid):
        """set_work between Torah Or, Likkutei Torah and the unresolved pair, taking the book sections the path
        already gave (`sec:torah_or:sefer_shemos`) along."""
        old = S.work
        self.set_work(S, wid)
        if old in TOLT and old != wid:
            pre = f'sec:{old}:'
            S.f['section'] = [f'sec:{wid}:{s[len(pre):]}' if s.startswith(pre) else s for s in S.f['section']]

    def set_work(self, S, wid):
        if S.work and S.work != 'to_lt' and S.work in TOLT and wid == 'to_lt':
            return
        if wid == 'to_lt' and S.chumash:
            wid = 'torah_or' if S.chumash in ('bereishis', 'shemos') else 'likkutei_torah'
            if S.f['parsha'] == ['parsha:pekudei']:
                wid = 'likkutei_torah'                 # 2026-12-22: Torah Or ends at Vayakhel; Pekudei is LT's
        if S.work in TOLT and wid in TOLT and wid != S.work and 'work:' + S.work in S.f['work']:
            S.f['work'].remove('work:' + S.work)       # to_lt resolved, or a TO section under an LT grouping
        S.work = wid
        S.add('work:' + wid)
        p = self.v.parent_work(wid)
        if p and p in self.v.works:
            S.add('work:' + p)
        w = self.v.works.get(wid) or (self.v.works.get(p) if p else None)
        rb = w.get('rebbe') if w else None
        if rb and not S.rebbe:
            S.rebbe = rb
            S.add('rebbe:' + rb)
        if w and w.get('genre'):
            g = 'genre:' + w['genre']
            if not S.f['genre']:
                S.add(g)
        S.named_ok = bool(w and w.get('named_sections'))
        S.base = None

    def fold(self, P, label, is_leaf, topic_ctx=False, forced=None):
        """-> (seg_type, own sids, new State). `last_rule` names a rule whose source method is its own."""
        v, c = self.v, self.c
        self.last_rule = None
        S = P.copy()
        in_topic = P.topic_parent or topic_ctx
        n = N.norm(label)
        S.topic_parent = n in v.topic_parents
        t, val = c.classify(label)
        own = []
        seg = 'unknown'
        named_ok_next = False
        if forced is not None:
            seg = {'struct': 'structural', 'titled_with_year': 'piece', 'other': None, 'work_section': 'section',
                   'series': 'series'}.get(t, t) or (SEG_OF_PREFIX[forced[0].split(':')[0]] if forced else 'unknown')
            for s in forced:
                if s.startswith('work:'):
                    self.set_work(S, s[5:])
            for s in forced:
                if not s.startswith('work:'):
                    S.add(s)
            # a forced named section is the base its numbered children hang from (English Rambam chapters)
            named = [s for s in forced if s.startswith('sec:') and
                     not re.fullmatch(r'v?\d+|sefer_\w+', s.rsplit(':', 1)[1])]
            if len(named) == 1:
                S.base = named[0]
            S.named_ok = named_ok_next
            return seg, list(forced), S
        if in_topic and t in ('other', 'titled_with_year'):
            sid = self.tag_sid(label)
            seg, own = 'topic', [sid] if sid else []
        elif t == 'struct' and S.work and S.work != 'to_lt' and \
                ((v.works.get(S.work) or {}).get('section_aliases') or {}).get(n):
            # row 24: a label the structural list holds (`הקדמה`, `Introduction`) that the path's work lists in
            # its section_aliases is that work's section (Likkutei Amarim `הקדמה` -> הקדמת_המלקט)
            seg = 'section'
            own = [f'sec:{S.work}:{v.works[S.work]["section_aliases"][n]}']
        elif t == 'struct':
            seg = 'structural'
            if val:
                own = ['genre:' + val]
                if val in ('farbrengen', 'chazara', 'rebbe_voice'):
                    S.add(own[0])
                else:
                    S.f['genre'] = [own[0]] + [g for g in S.f['genre'] if g != own[0]]
            if n in ('לפי שנים', 'לפי חדשים') and (('genre:farbrengen' in S.f['genre']) or ('genre:chazara' in S.f['genre']) or
                                                  ('genre:rebbe_voice' in S.f['genre'])):
                S.delivered = True
            named_ok_next = P.named_ok and n not in ('פרשיות', 'ענינא דיומא')
            S.named_ok = named_ok_next
            return seg, own, S
        elif t == 'series':
            seg = 'series'
            S.named_ok = P.named_ok
            return seg, own, S
        elif t == 'section':
            seg = 'section'
            kind, nums = val
            work = self.resolve_tolt(S)
            sec_aliases = (v.works.get(work) or {}).get('section_aliases') or {}
            if work:
                base = S.base or f'sec:{work}'
                own = [f'{base}:{"v" if kind == "v" else ""}{k}' for k in nums]
        elif t in ('date', 'holiday'):
            seg = t
            work = self.resolve_tolt(S, label)
            if t == 'date':
                cal = [(v.cal_day(mo, d), f'{v.months[mo]["num"]:02d}-{d:02d}') for mo, d in val]
            else:
                cal = [(v.day_sid(d), d) for d in val]
            y = N.find_year(label)
            role = 'delivered' if (S.delivered or y) else 'occasion'
            adar_i_refine(S, [sid for sid, _ in cal])
            for sid, _ in cal:
                S.add(sid, role)
            if y:
                S.add(f'year:{y}')
                S.year = y
            if work in TOLT and [sl for _, sl in cal] == ['parshas_zachor']:
                # 2026-12-22: `זכור את אשר` is Torah Or's, daf 84, printed in Tetzaveh; HM's folder of it stands
                # under Likkutei Torah's ימים טובים
                self.move_tolt(S, 'torah_or')
                own = ['sec:torah_or:tetzaveh']
                named_ok_next = False
            elif work in TOLT:
                own = [f'sec:{work}:{sl}' for _, sl in cal]
                named_ok_next = False
            else:
                own = [sid for sid, _ in cal]
        elif t == 'month':
            seg = 'month'
            own = [v.cal_month(val)]
            S.add(own[0], 'delivered' if S.delivered else 'occasion')
            S.month_seg = own[0]
        elif t == 'chumash' or (t == 'parsha' and S.work in TOLT and not S.chumash and len(val) == 1
                                and val[0] in CHUMASH_IDS and P.after_work):
            ch = val if t == 'chumash' else val[0]
            seg = 'chumash'
            if S.work in TOLT:
                # a chumash name under TO/LT is a book volume (subjects.md 5.2), never the weekly parsha
                w = self.resolve_tolt(S, chumash=ch)
                if S.work == 'to_lt':
                    self.set_work(S, w)
                own = [f'sec:{w}:sefer_{ch}']
                named_ok_next = True
            else:
                own = ['chumash:' + ch]
            S.chumash = ch
            S.add('chumash:' + ch)
        elif t == 'parsha':
            seg = 'parsha'
            for p in val:
                S.add('parsha:' + p)
                S.add('chumash:' + v.parsha[p]['chumash'])
            S.chumash = S.chumash or v.parsha[val[0]]['chumash']
            if S.work in TOLT:
                w = self.resolve_tolt(S, chumash=v.parsha[val[0]]['chumash'])
                if list(val) == ['pekudei']:           # 2026-12-22: Pekudei is printed in Likkutei Torah
                    w = 'likkutei_torah'
                if w != S.work:
                    self.move_tolt(S, w)
                own = [f'sec:{w}:{p}' for p in val]
            else:
                own = ['parsha:' + p for p in val]
        elif t == 'work':
            wid, y, sec = val
            seg = 'work'
            self.set_work(S, wid)
            own = ['work:' + wid]
            named_ok_next = S.named_ok
            if y:
                S.year = y
                S.add(f'year:{y}')
                own.append(f'year:{y}')
                rb = v.rebbe_of_year(y)
                if rb and (not S.rebbe or wid in ('sefer_hamaamarim', 'sefer_hasichos')):
                    S.rebbe = rb
                    S.add('rebbe:' + rb)
            if sec:
                seg = 'section'
                own = [f'sec:{wid}:v{k}' for k in sec[1]]
            S.after_work = True
            for s in own:
                if not s.startswith('work:'):
                    S.add(s)
            S.named_ok = named_ok_next
            return seg, own, S
        elif t == 'work_section':
            wid, (kind, nums) = val
            seg = 'section'
            self.set_work(S, wid)
            own = [f'sec:{wid}:{"v" if kind == "v" else ""}{k}' for k in nums]
        elif t == 'rebbe' and (in_topic or 'genre:story' in S.f['genre']):
            # a topic or a story branch about a rebbe: the person, not the author (person rule)
            seg = 'person'
            own = ['person:' + val]
        elif t == 'rebbe':
            seg = 'rebbe'
            S.rebbe = val
            own = ['rebbe:' + val]
        elif t == 'speaker':
            seg = 'speaker'
            S.named_ok = P.named_ok
            S.after_work = P.after_work
            return seg, own, S
        elif t == 'year':
            seg = 'year'
            S.year = val
            own = [f'year:{val}']
        elif t == 'other' and S.work and text_fields.division_label(
                label, (v.works.get(S.work) or {}).get('section_words') or []):
            # 2026-12-18: under a work with works.json `section_words`, a label that is only the division word and
            # its numbers is that numbered section (HM `Mamar 3` under Kuntres uMaayan; method `section_word`)
            seg = 'section'
            own = [f'sec:{S.work}:{k}' for k in text_fields.division_label(label, v.works[S.work]['section_words'])]
            self.last_rule = 'section_word'
        elif t in ('titled_with_year', 'other'):
            work = self.resolve_tolt(S, label)
            sec_aliases = dict((v.works.get(S.work) or {}).get('section_aliases') or {})
            sec_aliases.update((v.works.get(work) or {}).get('section_aliases') or {})
            if work and n in sec_aliases:
                if work == 'to_lt':
                    work = 'torah_or' if sec_aliases[n] == 'megillas_esther' else 'likkutei_torah'
                if work != S.work:
                    self.set_work(S, work)
                if sec_aliases[n]:
                    seg = 'section'
                    own = [f'sec:{work}:{sec_aliases[n]}']
                else:
                    seg = 'structural'          # a grouping of sections, not a section (LT ימים טובים - שיר השירים)
                named_ok_next = work in TOLT
            elif work and P.named_ok and t == 'other':
                w = self.resolve_tolt(S, label)
                if S.work == 'to_lt' and w != 'to_lt':
                    self.set_work(S, w)
                seg = 'section'
                own = [self.named_sid(w, label)]
                S.base = own[0]
            elif is_leaf or t == 'titled_with_year':
                y = val if t == 'titled_with_year' else S.year
                owner = (v.rebbe_of_year(y) if y else None) or self.resolve_tolt(S) or S.rebbe or 'none'
                # a niggun album, a story shelf, a sicha excerpt, a series label: a `title`, no piece (pieces.py)
                why = pieces.not_a_piece(owner, owner in v.works or owner == 'to_lt', S.f['genre'], label)
                seg = 'piece' if why is None else 'title'
                if why:
                    self.not_piece[why] += 1
                # an English label is a title, not a dibur: no piece id (it could never meet its Hebrew sibling)
                own = [self.piece_sid(owner, y, label)] if is_heb(label) and why is None else []
                if y:
                    S.add(f'year:{y}')
                    S.year = y
                x = extract_dates(v, c, label)
                if x:
                    # the label's own date wins over a by-month parent it does not fall in (ר"ח מנחם אב under תמוז)
                    months = {d[:6] for d in x}
                    for m in [m for m in S.f['cal'] if re.fullmatch(r'cal:\d\d', m) and m not in months]:
                        S.f['cal'].remove(m)
                        S.role.pop(m, None)
                for d in x:
                    S.add(d, 'delivered' if y else 'occasion')
            else:
                seg = 'unknown'
        for s in own:
            if s.startswith('work:'):
                continue
            S.add(s)
        S.after_work = (t == 'work')
        S.named_ok = named_ok_next
        return seg, own, S


def piece_sid(owner, year, text):
    """piece:<work-or-rebbe>:<year or 0>:<first three normalized dibur words joined by _>."""
    raw = N.unify_quotes(N.strip_marks(text or ''))
    raw = re.sub(r'\(\s*5\d{3}\s*\)', ' ', raw)
    m = re.search(r'(?:^|\s)(?:ד"ה|ד\'\'ה|דה)\s+(.+)$', raw)
    if m:
        raw = m.group(1)
    raw = re.split(r'\s[-–]\s', raw)[0]
    parts = raw.split()
    toks = [t for k, t in enumerate(parts)            # drop year tokens, judged with the next word (ת"ר מצות ...)
            if N.find_year(' '.join(parts[k:k + 2])) is None or not N.find_year(t)]
    words = [w for w in N.norm(' '.join(toks)).split() if is_heb(w) or w.isdigit()][:3]
    if not words:
        words = ['x']
    return f'piece:{owner or "none"}:{year or 0}:{"_".join(words)}'


_HEB_UNITS = ((400, 'ת'), (300, 'ש'), (200, 'ר'), (100, 'ק'), (90, 'צ'), (80, 'פ'), (70, 'ע'), (60, 'ס'),
              (50, 'נ'), (40, 'מ'), (30, 'ל'), (20, 'כ'), (10, 'י'), (9, 'ט'), (8, 'ח'), (7, 'ז'), (6, 'ו'),
              (5, 'ה'), (4, 'ד'), (3, 'ג'), (2, 'ב'), (1, 'א'))


def heb_letters(n):
    """745 -> 'תשמה' (15 and 16 as טו / טז), no quote marks."""
    out = ''
    for v, c in _HEB_UNITS:
        if n % 100 in (15, 16) and v < 100:
            return out + ('טו' if n % 100 == 15 else 'טז')
        while n >= v:
            out += c
            n -= v
    return out


def label_year(sid, label):
    """Piece `label_year`: does the label already spell the piece's year (the year in its sid)? True when the
    label's first Hebrew year (N.find_year: any letter order, ה' prefix, תשד"מ) is that year, or when the year's
    letters appear in the label once quotes and marks are dropped ('בלילה ההוא התש'). null for other facets and
    for a piece with no year. Sites show a year mark beside a piece label only when this is false."""
    if not sid.startswith('piece:'):
        return None
    y = int(sid.split(':')[2] or 0)
    if not y:
        return None
    text = label or ''
    if N.find_year(text) == y:
        return True
    flat = re.sub(r'\s+', ' ', N.strip_quotes(N.unify_quotes(N.strip_marks(text))))
    return heb_letters(y % 1000) in flat


def extract_dates(v, c, text):
    """cal sids of the first day+month in a text, incl. a dash range ('ט-י כסלו'), ר"ח X (X 1) and ער"ח X (29 of the
    month before X; before ניסן that is אדר)."""
    nc = ' ' + N.norm(text) + ' '
    months = '|'.join(re.escape(m) for m in v.heb_months)
    m = re.search(r' (ראש חודש|רח|ערב ראש חודש|ערח) (' + months + ') ', nc)
    if m:
        mo = v.month_alias[m.group(2)]
        if not m.group(1).startswith('ער'):
            return [v.cal_day(mo, 1)]
        num = v.months[mo]['num']
        prev = {13: 5, 6: 5}.get(num, num - 1 if num > 1 else 12)
        return [v.cal_day(next(k for k, x in sorted(v.months.items()) if x['num'] == prev), 29)]
    m = re.search(r' ([א-ת]{1,2}|\d{1,2}) ([א-ת]{1,2}|\d{1,2}) (' + months + ') ', nc)
    if m:
        a, b = num_tok(m.group(1), 2), num_tok(m.group(2), 2)
        if a and b and 1 <= a < b <= 30 and b == a + 1:
            mo = v.month_alias[m.group(3)]
            return [v.cal_day(mo, a), v.cal_day(mo, b)]
    # 2026-12-22: a number set off by a spaced dash is not the month's day (`ליקוטי שיחות י"ט – אלול א'`: volume 19,
    # Elul); a dash without spaces can be (`ח"י-אלול`)
    apart = {(N.norm(a), N.norm(b)) for a, b in re.findall(r'(\S+)\s+[-–—]\s+(\S+)', N.unify_quotes(text or ''))}
    for mm in re.finditer(r' ([א-ת]{1,2}|\d{1,2}) (' + months + ') ', nc):
        d = num_tok(mm.group(1), 2)
        if (mm.group(1), mm.group(2).split(' ')[0]) in apart:
            continue
        if d and 1 <= d <= 30:
            return [v.cal_day(v.month_alias[mm.group(2)], d)]
    return []


def years_in(text):
    """Every Hebrew year in text, in order (N.find_year on each token, with its next token as context)."""
    toks = [t for t in re.split(r'[\s\-–,()\[\]/]+', N.unify_quotes(N.strip_marks(text or ''))) if t]
    out = []
    for k, t in enumerate(toks):
        if N.find_year(t):
            y = N.find_year(' '.join(toks[k:k + 2]))
            if y:
                out.append(y)
    return out


def extract_title(v, c, title):
    """Title extraction (titlex.py) -> {work, year, section: (kind, [n]), parsha, cal, dh, part}."""
    out = {}
    raw = N.unify_quotes(N.strip_marks(title or ''))
    m = re.search(r'[-–]\s*(?:חלק|שיעור)\s+([א-ת]{1,3})[\'"]?\s*\)?\s*$', raw)
    core = raw
    if m:
        out['part'] = N.gem(m.group(1))
        core = raw[:m.start()]
    else:
        m = re.search(r'#\s?(\d+)\s*$', raw)
        if m:
            out['part'] = int(m.group(1))
            core = raw[:m.start()]
    nc = ' ' + N.norm(core) + ' '
    for a, w in v.work_alias_sorted:
        if a and ' ' + a + ' ' in nc:
            out['work'] = w
            # fix (subjects.md 6): 'ליקוטי שיחות ד'' (no חלק) names the volume
            mm = re.search(r' ' + re.escape(a) + r' ([א-ת]{1,2}|\d{1,2}) ', nc)
            if mm and w in ('likkutei_sichos', 'sefer_hamaamarim_melukat'):
                rawm = re.search(r'(?:ליקוטי|לקוטי) שיחות\s+([א-ת]{1,2}[\'"]|\d{1,2})(?:\s|$)', core)
                k = num_tok(mm.group(1), 2)
                if k and (rawm or mm.group(1).isdigit()):
                    out['section'] = ('v', [k])
            break
    # the dibur starts at ד"ה: a year after it is the maamar's (המשך תרס"ו ד"ה ... תרס"ז is 5667); else the first
    # year (a range 5643-5657 starts at its first)
    dh = re.search(r'(?:^|\s)(?:ד"ה|ד\'\'ה)\s', core)
    ys_dh = years_in(core[dh.end():]) if dh else []
    ys = ys_dh or years_in(core)
    if ys:
        out['year'] = ys[0]
        out['dh_year'] = bool(ys_dh)           # team 5: the year after the ד"ה is the maamar's (piece_sid)
    if 'section' not in out:
        # a section number names the text before the dibur; after it, חלק is the recording's part
        nc_pre = ' ' + N.norm(core[:dh.start()] if dh else core) + ' '
        m = re.search(r' (פרק|פרקים|סימן|חלק|siman|chapter|perek) ([א-ת]{1,3}|\d{1,3})(?: ([א-ת]{1,3}|\d{1,3}))? ',
                      nc_pre)
        if m:
            a = num_tok(m.group(2))
            if a:
                b = num_tok(m.group(3)) if m.group(3) and m.group(3) != 'דה' else None
                nxt = nc_pre[m.end():].split(' ')[0]
                if b and nxt in v.month_alias:
                    b = None                   # team 5: `חלק ב' – ח"י אלול` is volume 2 and a date, not 2-18
                nums = list(range(a, b + 1)) if (b and a < b <= a + 20) else [a]
                out['section'] = ('v' if m.group(1) == 'חלק' else 'n', nums)
    for a, p in v.parsha_alias_sorted:
        if re.search(r' (פרשת|פ|parshas|parsha) ' + re.escape(a) + ' ', nc):
            out['parsha'] = p
            break
    cal = extract_dates(v, c, core)
    if not cal:
        for a, d in v.day_alias_sorted:
            if len(a) > 2 and ' ' + a + ' ' in nc:
                cal = [v.day_sid(d)]
                break
    if cal:
        out['cal'] = cal
    if re.search(r'(^|\s)(ד"ה|ד\'\'ה)\s', core) or ' דה ' in nc:
        out['dh'] = True
    return out


# ------------------------------------------------------------------ the otzer term tree (hier.py)

def otzer_tree(inp):
    terms = inp.oz_terms
    cnt = {r['id']: r for r in inp.oz_term_counts}
    cls = defaultdict(set)
    for s in inp.oz_shiurim:
        for i in s['litwork_ids'] + s['topic_ids']:
            cls[i].add(s['shiur_id'])
    parent, status, order = {}, {}, []

    def parse(tl, i, par):
        x = tl[i]
        tid = x['id']
        parent[tid] = par
        order.append(tid)
        R = cnt[tid]['results_count']
        U = set(cls[tid])
        j = i + 1
        if R > cnt[tid]['catalog_count']:
            while j < len(tl) and len(U) < R:
                j, sub = parse(tl, j, tid)
                U |= sub
            status[tid] = ('exact' if len(U) == R else 'over' if len(U) > R else 'short', R, len(U))
        return j, U

    for tax in ('oz_litwork', 'oz_topic'):
        tl = terms[tax]
        i = 0
        while i < len(tl):
            i, _ = parse(tl, i, None)
    return parent, status, order


# ------------------------------------------------------------------ overrides

def _decision_sids(d):
    """A subjects decision -> (sids list, new concept dict or None) or raises ValueError."""
    if d == 'ignore':
        return [], None
    if isinstance(d, str):
        return [d], None
    if isinstance(d, list) and all(isinstance(x, str) for x in d):
        return list(d), None
    if isinstance(d, dict) and isinstance(d.get('sid'), str) and set(d) <= {'sid', 'label_he', 'label_en',
                                                                            'parent_sid', 'aliases'}:
        return [d['sid']], d
    raise ValueError('decision must be a sid, a list of sids, "ignore", or {"sid", "label_he", "label_en", '
                     '"parent_sid", "aliases"} for a new concept')


KEY_RE = re.compile(r'(otzer_term|hm_category|hm_topic):(\d+)|lk:(\d+)')


ROW_KEY_RE = re.compile(r'(hm_item|otzer_class):(\d+)')


def validate_row_override(decision):
    k, d = decision['key'], decision['decision']
    if not isinstance(k, str) or not ROW_KEY_RE.fullmatch(k):
        return 'key must be hm_item:<id> or otzer_class:<shiur id>'
    if not isinstance(d, dict) or not d or not set(d) <= set(FACETS) | {'sicha'}:
        return f'decision must be an object with keys of {", ".join(FACETS)} or sicha'
    for f, v in d.items():
        if f == 'sicha':
            if not isinstance(v, dict) or set(v) != {'volume', 'occasion', 'number'}:
                return 'sicha must be {"volume", "occasion", "number"}'
        elif not isinstance(v, list) or any(not SID_RE.fullmatch(s) or PREFIX_FACET[s.split(':')[0]] != f for s in v):
            return f'{f} must be a list of {f} sids'
    return None


def apply_row_override(d, dec):
    """Replace facets of one row's facet dict by an overrides/recordings.json decision. True when it changed."""
    changed = False
    for f, v in dec.items():
        if f == 'sicha':
            continue
        if d[f] != sorted(v):
            changed = True
        d[f] = sorted(v)
        if f == 'cal':
            d['cal_role'] = {s: d['cal_role'].get(s, 'occasion') for s in d['cal']}
        if f not in d.setdefault('fixed', []):
            d['fixed'].append(f)
    return changed


def validate_override(ctx, name, decision):
    if name == 'recordings':
        return validate_row_override(decision)
    k = decision['key']
    if not isinstance(k, str) or not KEY_RE.fullmatch(k):
        return 'key must be otzer_term:<id>, hm_category:<id>, hm_topic:<id> or lk:<label key>'
    try:
        sids, _ = _decision_sids(decision['decision'])
    except ValueError as e:
        return str(e)
    bad = [s for s in sids if not SID_RE.fullmatch(s)]
    if bad:
        return f'not a sid: {bad}'
    return None


# ------------------------------------------------------------------ the stage

def run(ctx):
    inp = ctx.inputs
    V = Vocab(ctx)
    C = Classifier(V, inp.hm_authors)
    F = Folder(V, C)
    HK = ids.HashKeys('subjects')
    LK = ids.HashKeys('label keys')

    def lk_of(kind, label):
        k = N.norm(label).replace('|', ' ').replace(',', ' ').strip() or '_'
        return LK.canon_key('label', [kind, re.sub(r'\s+', ' ', k)])

    # ---- the otzer tree
    parent, status, order = otzer_tree(inp)
    bad = {t: s for t, s in status.items() if s[0] != 'exact'}
    assert len(status) == 38 and not bad, f'otzer term tree: {len(status)} groups, not exact: {bad}'
    oz_name = {x['id']: x['name'] for tax in ('oz_litwork', 'oz_topic') for x in inp.oz_terms[tax]}
    oz_tax = {x['id']: tax for tax in ('oz_litwork', 'oz_topic') for x in inp.oz_terms[tax]}
    oz_kids = Counter(p for p in parent.values() if p)
    ctx.emit_json('otzer_term_tree.json', {
        'about': 'otzer oz_litwork and oz_topic hierarchy, recovered from terms.json order plus results_count '
                 '(term and descendants) and catalog_count (the term alone); built by scripts/subjects.py. '
                 'parent: term id -> parent term id (null for a root), in terms.json order. groups: every term '
                 'with descendants -> [status, results_count, classes under it]; all must be exact.',
        'parent': {str(t): parent[t] for t in order},
        'groups': {str(t): list(status[t]) for t in sorted(status)}})

    # ---- forced sids: accepted label_map rows, then overrides (applied last)
    lm = ctx.read_dataset('mappings/label_map', default=[]) or []
    lm_accepted = {r['lk']: r for r in lm if r['status'] == 'accepted'}
    review_rows = [r for r in lm if r['status'] != 'accepted']
    ov = {d['key']: d for d in ctx.overrides.decisions('subjects')}

    cats = inp.hm_categories
    cat_by = {c['id']: c for c in cats}
    has_kids = {c['parent_id'] for c in cats if c['parent_id'] is not None}
    topics = inp.hm_topics

    kids = defaultdict(list)
    for c in cats:
        if c['parent_id'] is not None and c['parent_id'] in cat_by and c['parent_id'] != c['id']:
            kids[c['parent_id']].append(c['id'])
    cat_order, stack = [], sorted((c['id'] for c in cats if c['parent_id'] is None or c['parent_id'] not in cat_by
                                   or c['parent_id'] == c['id']), reverse=True)
    while stack:
        i = stack.pop()
        cat_order.append(cat_by[i])
        stack.extend(sorted(kids[i], reverse=True))
    assert len(cat_order) == len(cats), f'HM category tree: {len(cats) - len(cat_order)} categories unreachable'

    def run_pass(forced):
        """Fold every source; forced: {(src_kind, id): sids}. -> sources dict, states."""
        F.named_reg.clear()
        F.tag_reg.clear()
        F.not_piece.clear()
        src = {}
        oz_state = {}
        for tid in order:
            p = parent[tid]
            P = oz_state[p] if p else State()
            topic_ctx = oz_tax[tid] == 'oz_topic' and p is None
            seg, own, S = F.fold(P, oz_name[tid], oz_kids[tid] == 0, topic_ctx=topic_ctx,
                                 forced=forced.get(('otzer_term', tid)))
            oz_state[tid] = S
            src[('otzer_term', tid)] = dict(label=oz_name[tid], parent=p, seg=seg, own=own, state=S, rule=F.last_rule)
        cat_state = {}
        for c in cat_order:
            if c['parent_id'] is None or c['parent_id'] not in cat_by or c['parent_id'] == c['id']:
                cat_state[c['id']] = State()       # library root: אידיש / English Library / לשון קודש
                src[('hm_category', c['id'])] = dict(label=c['title'], parent=c['parent_id'], seg='structural',
                                                     own=[], state=cat_state[c['id']])
                continue
            P = cat_state[c['parent_id']]
            seg, own, S = F.fold(P, c['title'], c['id'] not in has_kids, forced=forced.get(('hm_category', c['id'])))
            cat_state[c['id']] = S
            src[('hm_category', c['id'])] = dict(label=c['title'], parent=c['parent_id'], seg=seg, own=own, state=S,
                                                 rule=F.last_rule)
        # A plain "אדר" / "Adar" month category whose dated children are all Adar I days is Adar I
        # (the leap-year daily Tanya trees, beside an "אדר ב׳" / "Adar II" sibling): adar_i_refine.
        kids_days = defaultdict(list)
        for (kind, cid), x in src.items():
            if kind == 'hm_category' and x['seg'] in ('date', 'holiday'):
                kids_days[x['parent']].extend(o for o in x['own'] if o.startswith('cal:') and o[6:7] == '-')
        for (kind, cid), x in src.items():
            if kind == 'hm_category' and x['seg'] == 'month' and x['own'] == ['cal:06']:
                ds = kids_days.get(cid) or []
                if ds and all(d.startswith('cal:13-') for d in ds):
                    adar_i_refine(x['state'], ds)
                    x['own'] = ['cal:13']
        for t in topics:
            lab = t['title_he'] if t['title_he'] not in (None, '', 'None') else t['title_en']
            P = State()
            f = forced.get(('hm_topic', t['id']))
            ty, _ = C.classify(lab)
            if f is None and ty in ('other', 'titled_with_year', 'struct', 'series', 'year') and \
                    t['title_en'] not in (None, '', 'None'):
                ty2, _ = C.classify(t['title_en'])
                if ty2 not in ('other', 'titled_with_year', 'struct', 'series', 'year', 'speaker'):
                    lab = t['title_en']
                    ty = ty2
            tt = F.v.topic_alias.get(tag_key(lab)) if f is None and ty == 'work' else None
            if tt:
                # chasidut ingest (2026-12-18): an HM topic says what an item is about, so a topic that is also a
                # work's name (תהילים, since work:tehillim) stays the topic here
                seg, own, S = 'topic', ['topic:' + tt], State()
                S.add(own[0])
            elif f is None and ty == 'speaker':
                seg, own, S = 'speaker', [], P
            else:
                seg, own, S = F.fold(P, lab, True, topic_ctx=(ty in ('other', 'titled_with_year', 'struct',
                                                                       'series', 'year', 'rebbe')), forced=f)
            if f is None and seg == 'topic' and own and own[0].startswith('tag:') and t['title_en'] not in (None, '', 'None'):
                alt = F.v.topic_alias.get(tag_key(t['title_en']))
                if alt:
                    own = ['topic:' + alt]
                    S = State()
                    S.add(own[0])
            src[('hm_topic', t['id'])] = dict(label=lab, parent=None, seg=seg, own=own, state=S)
        return src, oz_state, cat_state

    src, oz_state, cat_state = run_pass({})
    rule_own = {k: list(s['own']) for k, s in src.items()}

    # ---- label queue (computed on the rule pass)
    hm_lang = {c['id']: c['lang'] for c in cats}
    own_by_site = defaultdict(set)
    for (kind, i), s in src.items():
        site = 'otzer' if kind == 'otzer_term' else ('en' if kind == 'hm_category' and hm_lang[i] == 'en' else 'he')
        for sid in s['own']:
            own_by_site[site].add(sid)

    def ctx_path(kind, i):
        if kind == 'otzer_term':
            out, p = [], parent[i]
            while p:
                out.append(oz_name[p])
                p = parent[p]
            return ' > '.join(out[::-1])
        if kind == 'hm_category':
            c = cat_by[i]
            return ' > '.join(cat_by[p]['title'] for p in c['path_ids'][1:-1] if p in cat_by)
        return ''

    queue_of = {}     # (kind, id) -> (lk, qkind)
    for (kind, i), s in sorted(src.items()):
        qk = None
        own = s['own']
        if kind == 'hm_topic' and s['seg'] == 'topic' and own and own[0].startswith('tag:'):
            qk = 'hm_topic'
        elif kind == 'hm_category' and (s['seg'] == 'unknown' or (s['seg'] == 'topic' and own and own[0].startswith('tag:'))):
            qk = 'hm_category'
        elif kind == 'hm_category' and hm_lang[i] == 'en' and s['seg'] == 'section' and own and \
                not re.fullmatch(r'sec:[^:]+:v?\d+', own[0]) and not (set(own) & (own_by_site['he'] | own_by_site['otzer'])):
            qk = 'rambam_hilchos' if own[0].startswith('sec:rambam') else 'en_named'
        elif kind == 'otzer_term' and own and ((s['seg'] == 'topic') or
                                              (s['seg'] == 'section' and not re.fullmatch(r'sec:[^:]+:v?\d+', own[0]))) \
                and not (set(own) & (own_by_site['he'] | own_by_site['en'])) and not own[0].startswith('topic:'):
            qk = 'otzer_term'
        if qk:
            queue_of[(kind, i)] = (lk_of(qk, s['label']), qk)

    # ---- forced sids: accepted label_map rows by label key, then overrides by source or label key
    forced, how = {}, {}
    for k, (lk, qk) in queue_of.items():
        r = lm_accepted.get(lk)
        if r is not None:
            how[k] = 'llm'
            if r['sid'] is None and qk in KEEP_ON_NULL:
                continue          # no counterpart: the source keeps its own rule sid
            forced[k] = [r['sid']] if r['sid'] else []
    ov_sources = {}
    for key, d in ov.items():
        m = KEY_RE.fullmatch(key)
        if m.group(3):
            tgt = [k for k, (lk, _) in queue_of.items() if lk == int(m.group(3))]
        else:
            k = (m.group(1), int(m.group(2)))
            tgt = [k] if k in src else []
        ov_sources[key] = tgt
        if tgt:
            sids, _ = _decision_sids(d['decision'])
            for k in tgt:
                forced[k] = sids
                how[k] = 'override'
    if forced:
        src, oz_state, cat_state = run_pass(forced)

    # ---- per-recording facets
    def finish(S):
        d = {f: sorted(set(S.f[f])) for f in FACETS}
        d['cal_role'] = {s: S.role.get(s, 'occasion') for s in d['cal']}
        d['from_title'] = []
        return d

    def merge(states):
        d = {f: set() for f in FACETS}
        role = {}
        for S in states:
            for f in FACETS:
                d[f].update(S.f[f])
            for s, r in S.role.items():
                role[s] = r if role.get(s, r) == r else 'both'
        out = {f: sorted(d[f]) for f in FACETS}
        out['cal_role'] = {s: role.get(s, 'occasion') for s in out['cal']}
        out['from_title'] = []
        return out

    def most_specific_work(works):
        ws = [w[5:] for w in works]
        leaf = [w for w in ws if not any(o != w and V.parent_work(o) == w for o in ws)]
        return leaf[0] if len(leaf) == 1 else None

    # works whose sections are numbered: labels give them numbered sections, or works.json says so
    numbered = {m.group(1) for s in src.values() for sid in s['own']
                for m in [re.fullmatch(r'sec:([^:]+):v?\d+', sid)] if m}
    numbered |= {w for w, x in V.works.items() if x.get('numbered')}

    def fill_from_title(d, title, base=None):
        x = extract_title(V, C, title)
        if 'year' in x and not d['year']:
            d['year'] = [f'year:{x["year"]}']
            d['from_title'].append('year')
        if 'cal' in x and not d['cal']:
            d['cal'] = sorted(set(x['cal']))
            d['cal_role'] = {s: ('delivered' if x.get('year') else 'occasion') for s in d['cal']}
            d['from_title'].append('cal')
        # pipeline d1-7 (owner decision 5): a work whose titles open with a division word before the number
        # (works.json section_words: Kuntres uMaayan `מאמר ב`, Etz HaChaim `אות ט - י`). It runs before the
        # generic פרק rule (2026-12-18): in `Mamar 7 Perek 1-2` the opening word names the section and the later
        # פרק / Perek is a part of it, so the generic rule must not read the perek as the section.
        if not any(re.fullmatch(r'sec:.+:v?\d+', s) for s in d['section']):
            w = most_specific_work(d['work'])
            sw = (V.works.get(w) or {}).get('section_words') if w else None
            nums = text_fields.numbered_division(title, sw) if sw else []
            if nums:
                d['section'] = sorted(set(d['section']) | {f'sec:{w}:{k}' for k in nums})
                d['from_title'].append('section')
        if 'section' in x and not any(re.fullmatch(r'sec:.+:v?\d+', s) for s in d['section']):
            kind, nums = x['section']
            w = most_specific_work(d['work']) or x.get('work')
            if w and x.get('work') and V.parent_work(x['work']) == w:
                w = x['work']           # the title names a part of the path's work (תניא אגה"ק פרק כז)
            # a number hangs from the named section the path is in, else from a numbered work (works.json
            # `numbered`); never from a work whose sections are named (Rambam hilchos) or unnumbered (the daily Tanya)
            b = base or (f'sec:{w}' if w in numbered else None)
            if b:
                d['section'] = sorted(set(d['section']) | {f'{b}:{"v" if kind == "v" else ""}{k}' for k in nums})
                d['from_title'].append('section')
        if x.get('dh') and not d['piece']:
            y = int(d['year'][0][5:]) if len(d['year']) == 1 else x.get('year')
            if x.get('dh_year') and x.get('year') != y:
                y = x['year']           # team 5: `ד"ה באתי לגני תשל"א` filed under ספר המאמרים תשי"א is 5731
            owner = (V.rebbe_of_year(y) if y else None) or most_specific_work(d['work']) or x.get('work') or \
                (d['rebbe'][0][6:] if len(d['rebbe']) == 1 else None)
            if owner:           # a piece with no owner could match any maamar of that name
                d['piece'] = [piece_sid(owner, y, title)]
                d['from_title'].append('piece')
        return d

    row_ov = {d['key']: d for d in ctx.overrides.decisions('recordings')}
    row_ov_seen = {}

    def refine_row(key, d, title, labels, file_name=None):
        """sections.refine with the row's overrides/recordings.json decision around it."""
        o = row_ov.get(key)
        ch = apply_row_override(d, o['decision']) if o else False
        if o and 'sicha' in o['decision']:
            d['sicha_fixed'] = o['decision']['sicha']
        sections.drop_title_volume(d, key.startswith('otzer_class:'))
        sections.refine(V, d, title, labels, file_name)
        if o:
            row_ov_seen[key] = ch or 'sicha' in o['decision']

    oz_sub_ids = {r['id']: r['name'] for r in inp.oz_term_counts if r['tax'] == 'oz_subject'}
    otzer_facets = {}
    for s in inp.oz_shiurim:
        d = merge([oz_state[t] for t in s['litwork_ids'] + s['topic_ids'] if t in oz_state])
        for sj in s['subject_ids']:
            for sid in V.oz_subject.get(N.norm(oz_sub_ids.get(sj, '')), []):
                fac = PREFIX_FACET[sid.split(':')[0]]
                if sid not in d[fac]:
                    d[fac] = sorted(d[fac] + [sid])
        otzer_facets[s['shiur_id']] = fill_from_title(d, s['display_title'])
        op = sections.opening_before_year(s['display_title']) if not d['piece'] and 'genre:maamar' in d['genre'] \
            else None
        if op:              # team 5: a maamar titled by its opening words and year, with no ד"ה
            y = years_in(s['display_title'])[0]
            d['piece'] = [piece_sid(V.rebbe_of_year(y) or most_specific_work(d['work']), y, op)]
            d['from_title'].append('piece')
        # team 5 (sections.py): row sections, Likkutei Sichos identity
        refine_row(f'otzer_class:{s["shiur_id"]}', d, s['display_title'] or '', [x for x in (s.get('topic') or '').split(' | ') if x])

    topic_src = {t['id']: src[('hm_topic', t['id'])] for t in topics}
    item_facets = {}
    title_work = {}
    adar_i_topic = 0
    talk_niggun = 0
    for it in inp.hm_items:
        sts = [cat_state[c] for c in it['category_ids'] if c in cat_state]
        d = merge(sts)
        topic_cal = []
        for tid in it['topic_ids'] or []:
            ts = topic_src.get(tid)
            if ts:
                topic_cal += [s for s in ts['state'].f['cal'] if s not in d['cal']]
                # an HM topic says what the item is about, not whose text it is: no rebbe (author) from a topic
                for sid in ts['state'].f['topics'] + [x for f in FACETS if f not in ('topics', 'rebbe')
                                                      for x in ts['state'].f[f]]:
                    if sid == 'genre:niggun':
                        # the topic ניגונים says the item is about niggunim, not that it is one (a sicha on
                        # whistling in a niggun, a story): no genre:niggun from a topic (owner 2026-12-22)
                        continue
                    fac = PREFIX_FACET[sid.split(':')[0]]
                    if sid not in d[fac]:
                        d[fac] = sorted(d[fac] + [sid])
                        if fac == 'cal':
                            d['cal_role'][sid] = 'occasion'
        bases = {S.base for S in sts if S.base}
        title = (it['title'] or '') + ' ' + (it['subtitle'] if it['subtitle'] not in (None, 'None') else '')
        item_facets[it['id']] = fill_from_title(d, title, base=next(iter(bases)) if len(bases) == 1 else None)
        if 'genre:niggun' in d['genre'] and 'genre:drasha' not in d['genre'] and text_fields.is_talk(it['title']):
            # a talk among the niggunim (Heichal Negina's 'מקורות …' lectures, Nichoach's 'SPEACH n'): a lecture
            # about niggunim, so it keeps a spoken language (transcripts/scripts/lang_apply.py is_niggun)
            d['genre'] = sorted(d['genre'] + ['genre:drasha'])
            d['from_title'].append('genre')            # the flag from_title:genre marks it
            talk_niggun += 1
        tw = extract_title(V, C, title).get('work')
        if tw in V.works:           # row 24: the work the title names, for rec_facts' `title_work` fill
            title_work[it['id']] = tw
        # team 5 (sections.py): row sections, Likkutei Sichos identity; the leaf folder labels first
        refine_row(f'hm_item:{it["id"]}', d, title,
                   [cat_by[c]['title'] or '' for c in reversed(it['category_ids']) if c in cat_by], it.get('file_name'))
        if adar_i_from_topics(d, sts, topic_cal):
            adar_i_topic += 1
    ctx.fact('cal_adar_i_from_topic', adar_i_topic)
    ctx.fact('genre_drasha_talk_among_niggunim', talk_niggun)
    for key in row_ov:
        if key in row_ov_seen:
            ctx.overrides.applied('recordings', key, row_ov_seen[key])
        else:
            ctx.overrides.missing('recordings', key, f'no recording or class {key}')

    # ---- overrides: report
    for key, d in ov.items():
        tgt = ov_sources[key]
        if not tgt:
            ctx.overrides.missing('subjects', key, f'no source {key}')
            continue
        sids, new = _decision_sids(d['decision'])
        changed = any(sorted(rule_own[k]) != sorted(sids) for k in tgt)
        ctx.overrides.applied('subjects', key, changed)

    # ---- cross-site exact keys
    hm_sets = defaultdict(list)
    hm_union = set()
    year_maamar = set()
    for (kind, i), s in src.items():
        if kind != 'otzer_term':
            if s['own']:
                fs = frozenset(s['own'])
                for sid in fs:
                    hm_sets[sid].append(fs)
                hm_union |= fs
            S = s['state']
            if 'genre:maamar' in S.f['genre']:
                for y in S.f['year']:
                    year_maamar.add(y)
    oz_union = set()
    for (kind, i), s in src.items():
        if kind == 'otzer_term':
            oz_union |= set(s['own'])

    def oz_matches(own):
        if not own:
            return False
        o = set(own)
        for fs in hm_sets.get(own[0], ()):
            if o <= fs:
                return True
        if len(own) == 2 and own[0] == 'work:sefer_hamaamarim' and own[1] in year_maamar:
            return True
        return False

    # ---- subject_sources rows
    rows = []
    n_oz_match = 0
    for (kind, i), s in src.items():
        if kind == 'otzer_term':
            key = ids.src_key_otzer_term(i)
            site = 'otzer'
            other = oz_matches(s['own'])
            n_oz_match += other
        elif kind == 'hm_category':
            key = ids.src_key_hm_category(i)
            site = 'hm'
            other = bool(set(s['own']) & oz_union)
        else:
            key = ids.src_key_hm_topic(i)
            site = 'hm'
            other = bool(set(s['own']) & oz_union)
        q = queue_of.get((kind, i))
        if (kind, i) in how:
            method = how[(kind, i)]
        elif s['seg'] in ('unknown', 'title') or q or (s['seg'] == 'piece' and not s['own']):
            method = 'none'
        elif s.get('rule'):
            method = s['rule']          # section_word (2026-12-18)
        elif other:
            method = 'exact_key'
        else:
            method = 'rule'
        tier = {'rule': 'A', 'exact_key': 'A', 'override': 'A', 'llm': 'B', 'section_word': 'A'}.get(method)
        S = s['state']
        path = sorted({x for f in FACETS for x in S.f[f]} | set(s['own']))
        rows.append({'key': key, 'src': site, 'src_kind': kind, 'src_id': i, 'label': s['label'],
                     'parent_src_id': s['parent'], 'seg_type': s['seg'], 'sids': list(s['own']),
                     'path_sids': path, 'method': method, 'tier': tier, 'label_key': q[0] if q else None,
                     # HM categories: the label's script and its leading number (text_fields.py; README)
                     'label_script': text_fields.label_script(s['label']) if kind == 'hm_category' else None,
                     'label_no': text_fields.label_no(s['label']) if kind == 'hm_category' else None})
    rows.sort(key=lambda r: r['key'])

    # ---- the otzer oz_subject terms (9) as sources too
    for tid, nm in sorted(oz_sub_ids.items()):
        sids = V.oz_subject.get(N.norm(nm), [])
        rows.append({'key': ids.src_key_otzer_term(tid), 'src': 'otzer', 'src_kind': 'otzer_subject', 'src_id': tid,
                     'label': nm, 'parent_src_id': None, 'seg_type': 'structural', 'sids': sids, 'path_sids': sids,
                     'method': 'rule', 'tier': 'A', 'label_key': None, 'label_script': None, 'label_no': None})
    rows.sort(key=lambda r: r['key'])
    ids.assert_unique([r['key'] for r in rows], 'subject_sources')

    # ---- subjects rows
    labels = defaultdict(Counter)
    oz_src, hm_src = defaultdict(set), defaultdict(set)
    for r in rows:
        for sid in r['sids']:
            if r['src'] == 'otzer':
                oz_src[sid].add(r['src_id'])
            else:
                hm_src[sid].add(r['key'])
            labels[sid][r['label']] += 1
    oz_rec, hm_rec = Counter(), Counter()
    audio_hm = {it['id'] for it in inp.hm_items if it['audio_url'] not in (None, '', 'None')}
    for s in inp.oz_shiurim:
        d = otzer_facets[s['shiur_id']]
        n_files = len(s['part_ids'])
        for f in FACETS:
            for sid in d[f]:
                oz_rec[sid] += n_files
    for iid, d in item_facets.items():
        if iid in audio_hm:
            for f in FACETS:
                for sid in d[f]:
                    hm_rec[sid] += 1

    all_sids = set(labels) | set(oz_rec) | set(hm_rec)
    for w in V.works:
        all_sids.add('work:' + w)
        # chasidut ingest (2026-12-18): a work whose numbered sections works.json counts (Tehillim 1-150) has each
        # of them, and its section groups (the five books), even before an otzer or HM row names one
        all_sids |= {f'sec:{w}:{k}' for k in range(1, (V.works[w].get('section_count') or 0) + 1)}
        all_sids |= {f'sec:{w}:{g["slug"]}' for g in (V.works[w].get('section_groups') or {}).get('groups', [])}
        # 2026-12-24: and each named section works.json labels by hand (Derech Mitzvosecha's ספירת העומר, which only
        # chasidut.net and the @chassidus channel have classes on)
        all_sids |= {f'sec:{w}:{k}' for k in V.works[w].get('section_labels') or {}}
    all_sids |= {'parsha:' + p for p in V.parsha} | {'chumash:' + c for c in V.chumash}
    all_sids |= {V.cal_month(m) for m in V.months} | {V.day_sid(d) for d in V.days}
    all_sids |= {'rebbe:' + r for r in V.rebbes} | {'genre:' + g for g in V.genres}
    all_sids |= {'topic:' + t for t in V.topics} | {'person:' + p for p in V.persons}
    new_concepts = {}
    for key, d in ov.items():
        if ov_sources[key]:
            sids, new = _decision_sids(d['decision'])
            if new:
                new_concepts[new['sid']] = new
            all_sids |= set(sids)

    day_by_date = defaultdict(list)
    for d in V.days.values():
        if d['date']:
            day_by_date['cal:' + d['date']].append(d)
    month_by_num = {f'{m["num"]:02d}': m for m in V.months.values()}

    def vocab_labels(sid):
        pre, rest = sid.split(':', 1)
        if pre == 'work' and rest in V.works:
            w = V.works[rest]
            return w['he'], w['en'], w['aliases']
        if pre == 'parsha':
            p = V.parsha[rest]
            return p['he'], p['en'], p['aliases']
        if pre == 'chumash':
            c = V.chumash[rest]
            return c['he'], c['en'], c['aliases']
        if pre == 'rebbe' and rest in V.rebbes:
            r = V.rebbes[rest]
            return r['he'], r['en'], r['aliases']
        if pre == 'genre' and rest in V.genres:
            g = V.genres[rest]
            return g['he'], g['en'], g['labels']
        if pre == 'person' and rest in V.persons:
            x = V.persons[rest]
            return x['he'], x['en'], x['aliases']
        if pre == 'topic' and rest in V.topics:
            t = V.topics[rest]
            return t['he'], t['en'], t['aliases']
        if pre == 'cal':
            m = re.fullmatch(r'(\d\d)(?:-(\d\d))?', rest)
            if m and m.group(1) in month_by_num:
                mo = month_by_num[m.group(1)]
                if m.group(2):
                    dd = int(m.group(2))
                    named = day_by_date.get(sid, [])
                    he = f'{heb_num(dd)} {mo["he"]}'
                    return (named[0]['he'] if named else he, named[0]['en'] if named else f'{dd} {mo["en"]}',
                            [he, f'{dd} {mo["en"]}'] + [a for x in named for a in [x['he'], x['en']] + x['aliases']])
                return mo['he'], mo['en'], mo['aliases']
            if rest in V.days:
                d = V.days[rest]
                return d['he'], d['en'], d['aliases']
        if pre == 'year':
            y = int(rest)
            return heb_num(y - 5000), str(y), []
        if sid in new_concepts:
            nc = new_concepts[sid]
            return nc.get('label_he'), nc.get('label_en'), nc.get('aliases') or []
        return None, None, []

    def parent_of(sid):
        if sid in new_concepts and 'parent_sid' in new_concepts[sid]:
            return new_concepts[sid]['parent_sid']
        pre, rest = sid.split(':', 1)
        if pre == 'sec':
            parts = rest.split(':')
            if len(parts) == 2 and parts[1].isdigit():
                # a numbered section inside a works.json section group (Tehillim 23 is in the first book)
                for g in ((V.works.get(parts[0]) or {}).get('section_groups') or {}).get('groups', []):
                    if g['first'] <= int(parts[1]) <= g['last']:
                        return f'sec:{parts[0]}:{g["slug"]}'
            return 'sec:' + ':'.join(parts[:-1]) if len(parts) > 2 else 'work:' + parts[0]
        if pre == 'work':
            p = V.parent_work(rest)
            if p:
                return 'work:' + p
            rb = (V.works.get(rest) or {}).get('rebbe')
            return 'rebbe:' + rb if rb else None
        if pre == 'parsha':
            return 'chumash:' + V.parsha[rest]['chumash'] if rest in V.parsha else None
        if pre == 'cal':
            m = re.fullmatch(r'(\d\d)-\d\d', rest)
            if not m and rest in V.days and V.days[rest].get('month'):
                # team 5: a named day with one month (calendar.json `month`, hand) hangs under it
                return f"cal:{V.months[V.days[rest]['month']]['num']:02d}"
            return 'cal:' + m.group(1) if m else None
        if pre == 'piece':
            owner = rest.split(':')[0]
            if owner in V.rebbes:
                return 'rebbe:' + owner
            return 'work:' + owner if owner != 'none' else None
        return None

    def section_number(sid):
        # A numbered section's sid ends in its number (`sec:tanya/likkutei_amarim:27`), as the
        # classifier built it from the parsed chapter (`section_of`); volumes end in `v<n>`, named
        # sections in a slug. Sites read `n`, never the sid or the label.
        if not sid.startswith('sec:'):
            return None
        tail = sid.rsplit(':', 1)[1]
        return int(tail) if tail.isdigit() else None

    def cal_kind(sid):
        # What a cal: subject is, from the calendar vocabulary, so a site tells a named day from a plain date
        # without reading its label: `month` (cal:03), `date` (cal:03-05: labelled with the date, `5 Kislev`),
        # `named_date` (cal:03-25 Chanuka: a fixed date the vocabulary names, labelled with the name), `named` (a
        # named day with no fixed date, cal:shabbos_shuva). Other facets: null.
        if not sid.startswith('cal:'):
            return None
        m = re.fullmatch(r'cal:(\d\d)(-\d\d)?', sid)
        if m and m.group(1) in month_by_num:
            return ('named_date' if day_by_date.get(sid) else 'date') if m.group(2) else 'month'
        return 'named' if sid[4:] in V.days else None

    def cap(xs):
        xs = sorted(xs)
        return xs[:MAX_LIST]

    subj = []
    for sid in sorted(all_sids):
        he, en, al = vocab_labels(sid)
        lmeth = 'vocab' if he or en else None
        seen = labels.get(sid, Counter())
        heb = sorted((l for l in seen if is_heb(l)), key=lambda l: (-seen[l], l))
        lat = sorted((l for l in seen if not is_heb(l)), key=lambda l: (-seen[l], l))
        if not he and heb:
            he = heb[0]
        if not en and lat:
            en = lat[0]
        lmeth = lmeth or ('source' if he or en else None)
        if not he and not en:
            lmeth = 'sid'
            pre, rest = sid.split(':', 1)
            en = rest.split(':')[-1].replace('_', ' ')
            if is_heb(en):
                he, en = en, None
        aliases = []
        for a in list(al) + heb + lat:
            if a and a != he and a != en and a not in aliases:
                aliases.append(a)
        aliases = aliases[:12]
        subj.append({'key': HK.key(sid), 'sid': sid, 'facet': SUBJECT_FACET[sid.split(':')[0]],
                     'label_he': he, 'label_en': en, 'label_method': lmeth, 'parent_sid': parent_of(sid), 'n': section_number(sid),
                     'label_year': label_year(sid, he), 'cal_kind': cal_kind(sid), 'aliases': aliases,
                     'otzer_sources': cap(oz_src.get(sid, ())), 'hm_sources': cap(hm_src.get(sid, ())),
                     'otzer_recordings': oz_rec.get(sid, 0), 'hm_recordings': hm_rec.get(sid, 0)})
    # short labels: a curated one in works.json (short_he / short_en), else a section label that repeats its
    # work's name loses it ('ספר המאמרים מלוקט - חלק א - …' -> 'חלק א - …'; text_fields.strip_work)
    by_sid = {r['sid']: r for r in subj}

    def work_of(r):
        p = by_sid.get(r['parent_sid'])
        while p is not None and not p['sid'].startswith('work:'):
            p = by_sid.get(p['parent_sid'])
        return p

    for r in subj:
        pre, rest = r['sid'].split(':', 1)
        w = V.works.get(rest) if pre == 'work' else None
        he = en = how = None
        if w and (w.get('short_he') or w.get('short_en')):
            he, en, how = w.get('short_he'), w.get('short_en'), 'vocab'
        elif pre == 'sec':
            wk = work_of(r)
            if wk:
                he = text_fields.strip_work(r['label_he'], wk['label_he'])
                en = text_fields.strip_work(r['label_en'], wk['label_en'])
                how = 'work_prefix' if he or en else None
        r.update({'short_he': he, 'short_en': en, 'short_method': how})
    subj = sections.finish_subjects(V, subj)        # team 5: label fixes, level, ord (sections.py)
    subj.sort(key=lambda r: r['key'])
    ctx.state['subjects.vocab'] = V
    ctx.fact('subjects_short_vocab', sum(1 for r in subj if r['short_method'] == 'vocab'))
    ctx.fact('subjects_short_work_prefix', sum(1 for r in subj if r['short_method'] == 'work_prefix'))
    ctx.emit('subjects', subj, 'key')
    ctx.emit('subject_sources', rows, 'key')
    known = {r['sid'] for r in subj}

    # ---- the label queue
    cand = {'topics': sorted([['topic:' + t['id'], t['he'], t['en']] for t in V.topics.values()]),
            'works': sorted([['work:' + w['id'], w['he'], w['en']] for w in V.works.values()]),
            'persons': sorted([['person:' + x['id'], x['he'], x['en']] for x in V.persons.values()])}
    named_by_work = defaultdict(set)
    for (kind, i), s in src.items():
        if s['seg'] == 'section':
            for sid in s['own']:
                if not re.fullmatch(r'sec:[^:]+:v?\d+', sid) and (kind != 'hm_category' or hm_lang[i] != 'en'):
                    named_by_work[sid.split(':')[1]].add((sid, s['label']))
    queue = {}
    for (kind, i), (lk, qk) in sorted(queue_of.items()):
        s = src[(kind, i)]
        if qk in ('rambam_hilchos', 'en_named', 'otzer_term') and s['own'] and s['own'][0].startswith('sec:'):
            w = s['own'][0].split(':')[1]
            cl = 'named:' + w
            if cl not in cand:
                cand[cl] = sorted([sid, lab if is_heb(lab) else None, None if is_heb(lab) else lab]
                                  for sid, lab in named_by_work.get(w, ()))
        elif qk == 'hm_category':
            cl = 'topics+works+persons'
        else:
            cl = 'topics+persons'
        if lk not in queue:
            queue[lk] = {'lk': lk, 'kind': qk, 'label': s['label'], 'norm': N.norm(s['label']), 'contexts': [],
                         'sources': 0, 'items': 0, 'candidates': cl, 'rule_sids': list(rule_own[(kind, i)])}
        q = queue[lk]
        q['sources'] += 1
        cp = ctx_path(kind, i)
        if cp and cp not in q['contexts'] and len(q['contexts']) < 3:
            q['contexts'].append(cp)
        if kind == 'hm_category':
            q['items'] += cat_by[i]['items_found'] or 0
        elif kind == 'hm_topic':
            q['items'] += next(t['item_count'] for t in topics if t['id'] == i) or 0
    cand['topics+works+persons'] = cand['topics'] + cand['works'] + cand['persons']
    cand['topics+persons'] = cand['topics'] + cand['persons']
    qlist = sorted(queue.values(), key=lambda q: (q['kind'], q['norm'], q['lk']))
    mapped = {r['lk'] for r in lm}
    ctx.state['subjects.label_queue'] = qlist
    ctx.state['subjects.candidates'] = cand
    ctx.state['subjects.known_sids'] = known
    ctx.state['subjects.label_review'] = review_rows
    ctx.state['subjects.unmapped_labels'] = [q for q in qlist if q['lk'] not in mapped]
    ctx.state['subjects.item_facets'] = item_facets
    ctx.state['subjects.title_work'] = title_work           # row 24: {HM item id: work id its title names}
    ctx.state['subjects.otzer_facets'] = otzer_facets
    ctx.state['subjects.piece_sid'] = piece_sid
    ctx.state['subjects.rebbe_of_year'] = V.rebbe_of_year
    ctx.state['subjects.not_piece'] = dict(F.not_piece)

    # ---- facts and log
    oz_rows = [r for r in rows if r['src_kind'] == 'otzer_term']
    cat_rows = [r for r in rows if r['src_kind'] == 'hm_category']
    unk = [r for r in cat_rows if r['seg_type'] == 'unknown']
    unk_internal = [r for r in unk if r['src_id'] in has_kids]
    facts = {
        'subjects.concepts': len(subj),
        'subjects.sources': len(rows),
        'subjects.otzer_terms': len(oz_rows),
        'subjects.otzer_terms_untyped': sum(1 for r in oz_rows if r['seg_type'] == 'unknown'),
        'subjects.otzer_terms_hm_key': n_oz_match,
        'subjects.otzer_groups_exact': sum(1 for s in status.values() if s[0] == 'exact'),
        'subjects.hm_categories_unknown': len(unk),
        'subjects.hm_category_labels_unknown': len({r['label'] for r in unk}),
        'subjects.hm_categories_piece': sum(1 for r in cat_rows if r['seg_type'] == 'piece'),
        'subjects.label_queue': len(qlist),
        'subjects.label_map_accepted': len(lm_accepted),
    }
    for k, val in facts.items():
        ctx.fact(k, val)
    ctx.log(f'otzer: {len(oz_rows)} terms, {facts["subjects.otzer_terms_untyped"]} untyped, {n_oz_match} match an '
            f'HM key; 38 groups exact')
    ctx.log(f'HM categories: {len(unk)} unknown ({len(unk_internal)} internal), '
            f'{facts["subjects.hm_category_labels_unknown"]} labels; seg types '
            + ', '.join(f'{k} {v}' for k, v in Counter(r['seg_type'] for r in cat_rows).most_common()))
    ctx.log(f'{len(subj)} concepts, {len(rows)} sources, label queue {len(qlist)} '
            + str(dict(Counter(q['kind'] for q in qlist))))
