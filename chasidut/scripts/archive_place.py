"""Which maamar (piece) and which hemshech maamar a chasidut.net item studies (2026-12-17), for archive_ids.py.

The site files a maamar class under its sefer and parsha (Torah Or, Likkutei Torah), under the Rebbe and year
(מאמרי הרבי, מאמרי חסידות) or under a hemshech (המשך תרסו); the maamar itself is named only in the subcategory or the
title ('תורה אור פרשת נח דה ויאמר ה חלק ג'). These joins read those names and place the item on unified's pieces
(unified/data/pieces) and on the hemshech maamar list (unified/data/vocab/hemshechim.json, by unified's own rule
unified/scripts/hemshech.py `Placer`, the rule HM, otzer and gurari rows are placed by). Each sid they add records
its method in `subject_methods`; the item's `piece_method` column names the one its piece came from.

Methods (rules and counts: docs/archive-ingest.md "Maamarim, hemshechim, Likkutei Sichos"):
  dibur_subcategory   the subcategory names the maamar ('מגילת אסתר דה חייב אינש', 'אני לדודי'): its words open one
                      existing piece of the item's work in its section (Torah Or, Likkutei Torah), or of its Rebbe in
                      its year (archive_rules.dibur_words, words_agree)
  dibur_title         the title's ד"ה does
  dibur_subcategory_variant, dibur_title_variant
                      (2026-12-18) the same, when no piece agrees exactly but one agrees word for word as a spelling
                      variant (archive_rules.words_variant: 'תפד' / 'תפדה', 'נחש' / 'נחשת', 'תהי' / 'תהיה',
                      'תורה' / 'תורת'), so a mistyped title no longer mints a second piece
  dibur_title_speaker, dibur_subcategory_speaker
                      (2026-12-18, owner) several pieces fit the words equally (Likkutei Torah Tzav's three ששת ימים
                      for a title that says only 'ששת ימים'), and of those the item's speaker has recordings on
                      exactly one (unified recordings `piece_sid`): that one. A speaker who teaches one of them, the
                      same maamar again; with none or two, the item stays unplaced as before
  dibur_title_other_section
                      (2026-12-18) Torah Or, Likkutei Torah: no piece of the item's section agrees, and exactly one
                      piece of another section of the work does, where the site files the maamar under a holiday
                      (its section is no parsha: 'מאמרי ראש השנה' for Likkutei Torah Nitzavim's שוש אשיש), or the
                      title names the piece's section ('לקוטי תורה לפסח שיר השירים דה קול דודי'), or the two are
                      neighbouring parshiyos (Kedoshim / Emor). That piece, and its section in place of the site's
                      (`piece_section`); otherwise a maamar of the same opening in a far section is a maamar of its
                      own (Likkutei Torah Tazria's שוש אשיש stays apart from Nitzavim's)
  dibur_title_new     the title's ד"ה names a maamar no piece of that section (or Rebbe and year) has: a new piece,
                      `piece:<work or rebbe>:<year or 0>:<first three words>` (unified subjects.piece_sid), shared by
                      every item of that section whose ד"ה agrees; written to data/pieces.json
  ls_title            Likkutei Sichos: the title's volume ('חלק טו') and sicha number ('שיחה ג') with the item's one
                      parsha (archive_rules.ls_title): `piece:likkutei_sichos:0:v<vol>_<parsha>[_<n>]`, unified's
                      sicha id (unified/scripts/sichos.py); its volume section `sec:likkutei_sichos:v<vol>`
  hemshech            the hemshech placement put the item on a maamar with a piece: that piece (as unified gives HM
                      and otzer rows of a hemshech the maamar's piece)
  hemshech_maamar     (a section) the hemshech maamar's own section, `sec:<hemshech work>:<maamar key>`
  piece_section       (a section) the section of the existing piece the item was placed on, for an item the site
                      filed under no section of its work, or under another section (dibur_title_other_section)
Or HaTorah (2026-12-18, series site data gap 2) is read like Torah Or and Likkutei Torah, without a year: within the
item's Or HaTorah section when it has one (archive_ids `title_section`: unified works.json `title_sections`), else
over the whole work.
"""
from __future__ import annotations

import collections
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import archive_rules as AR  # noqa: E402

DIBUR_WORKS = ('torah_or', 'likkutei_torah')     # works whose maamarim are placed within the item's section
UNDATED_WORKS = ('or_hatorah',)                       # works read the same way, within the section when there is one
REBBE_FIRST_YEAR = 5711                               # the Rebbe's first maamar (Basi LeGani 5711)
PART_SUFFIX = re.compile(r'\d+|[א-דו-ט]|ה[א-ט]')              # unified's part suffix on a piece sid ('וידבר_ה' is ה')
LABEL_TAIL = re.compile(r'\(([^()]*)\)\s*$')
_NTH = {'א': 1, 'ב': 2, 'ג': 3, 'הראשון': 1, 'השני': 2, 'השלישי': 3}
TITLE_NTH = re.compile(r"\(\s*(ה?[אבג]|הראשון|השני|השלישי)'?\s*\)|(?<![א-ת])מאמר\s+(ה?[אבג])(?![א-ת\"])|"
                       r"(?<![א-ת])(ה[בג])'|(?<![א-ת])(השני|השלישי)(?![א-ת])")
AMBIGUOUS = ('', [], None)                            # several pieces fit equally
REBBE_OWNERS = ('rebbe', 'rayatz', 'rashab', 'maharash', 'tzemach_tzedek', 'admur_haemtzai', 'admur_hazaken')


def ordinal(text):
    """1, 2 or 3 for a maamar's number: 'ב', "הב'", 'השני'; else None."""
    t = (text or '').strip().rstrip("'")
    return _NTH.get(t) or (_NTH.get(t[1:]) if len(t) == 2 and t[0] == 'ה' else None)


def title_ordinal(title):
    """The number a title gives its maamar among those of one opening: '(ב)', "הב'", 'מאמר ב', 'השני'. A bare letter
    is not read: 'חלק ב' and 'שיעור ב' number the class."""
    m = TITLE_NTH.search((title or '').replace('׳', "'"))
    return ordinal(next(g for g in m.groups() if g)) if m else None


class Placer:
    """State for one build: unified's pieces indexed by owner, the minted pieces, the hemshech rule."""

    def __init__(self, U, subject_rows, piece_rows, known, parent_sid, hemshech_vocab, speaker_pieces=None):
        self.U = U
        self.speaker_pieces = speaker_pieces or {}   # unified speaker id -> {piece sid: recordings}
        self.tied = []                               # _match's tied candidates when it answers AMBIGUOUS
        self.known = known
        self.parent_sid = parent_sid
        self.label = {r['sid']: r['label_he'] for r in subject_rows}
        self.sec_ord = {r['sid']: r.get('ord') for r in subject_rows if r['facet'] == 'section'}
        self.parshiyos = {r['sid'][7:] for r in subject_rows if r['facet'] == 'parsha'}
        self.alias = {}
        self.nth = {}                                       # piece sid -> 1, 2, 3: '(ב)' in its label or its sid
        self.split = set()                                  # pieces unified split off by hand (label_method override)
        self.want = None                                    # the number the item's title gives the maamar
        self.by_owner = collections.defaultdict(list)       # (owner, year) -> [(sid, words, section)]
        for p in piece_rows:
            for a in p.get('alias_sids') or []:
                self.alias[a] = p['sid']
            _, owner, year, w = p['sid'].split(':', 3)
            if owner == 'likkutei_sichos':
                continue
            lab = AR.dibur_words(p['label_he'] or '', marked=False)
            m = LABEL_TAIL.search(p['label_he'] or '')
            # 'מים רבים (תולדות)': the bracket tells the piece apart (unified overrides/pieces.json), no word of it
            words = lab if len(lab) >= len(w.split('_')) or m and p.get('label_method') == 'override' else w.split('_')
            if len(words) > 1 and PART_SUFFIX.fullmatch(words[-1]):
                words = words[:-1]          # 'חייב_אינש_א', '_2': a part of the maamar, not a word of its opening
            n = ordinal(m.group(1)) if m else ordinal(w.rsplit('_', 1)[-1]) if '_' in w else None
            if n:
                self.nth[p['sid']] = n
            if p.get('label_method') == 'override':
                self.split.add(p['sid'])
            self.by_owner[(owner, int(year))].append((p['sid'], words, p.get('section') or None))
        self.minted = {}                     # sid -> {sid, owner, year, section, parent_sid, words: Counter, items}
        self.mint_scope = collections.defaultdict(list)     # (owner, year, section) -> [sid]
        hm = AR._load('hemshech')
        self.H = hm.Placer(hemshech_vocab)
        self.hem_piece = {}
        for h in hemshech_vocab['hemshechim']:
            for m in h['maamarim']:
                ps = [self.alias.get(x, x) for x in m.get('pieces') or []]
                ps = [x for x in ps if x in known]
                self.hem_piece[(h['key'], m['key'])] = ps[0] if ps else None
        self.hem_work = {h['key']: h['work'] for h in hemshech_vocab['hemshechim']}
        self.sichos = AR._load('sichos')

    # ------------------------------------------------------------ hemshech
    def hemshech(self, title, works):
        """(hemshech key, maamar key or None, method, matched) or None when the item is in no hemshech's work. The
        item's year facets are not passed: on chasidut.net 'שנת תשעט' in such a title is the class's year, not the
        maamar's (hemshechim replan §5)."""
        hs = self.H.of_work(works)
        if len(hs) != 1:
            return None
        h = hs[0]
        key, method, matched = self.H.place(h, title, [], None, [])
        return h['key'], key, method, matched or ''

    def hemshech_sids(self, hkey, maamar):
        """The maamar's section and piece sids, those unified has."""
        out = []
        sec = f'sec:{self.hem_work[hkey][5:]}:{maamar.replace("-", "_")}'
        if sec in self.known:
            out.append((sec, 'hemshech_maamar'))
        p = self.hem_piece.get((hkey, maamar))
        if p:
            out.append((p, 'hemshech'))
        return out

    # ------------------------------------------------------------ Likkutei Sichos
    def ls_sicha(self, title, parsha):
        """[(sid, method)]: the volume section and the sicha piece of a Likkutei Sichos class (ls_title)."""
        vol, num, _part = AR.ls_title(title)
        if not vol:
            return []
        out = []
        sec = f'sec:likkutei_sichos:v{vol}'
        if sec in self.known:
            out.append((sec, 'ls_title'))
        if len(parsha) == 1:
            occ = parsha[0][7:]
            base = f'piece:likkutei_sichos:0:v{vol}_{occ}'
            sid = f'{base}_{num}' if num else base
            sid = self.alias.get(sid, sid)
            if sid in self.known:
                out.append((sid, 'ls_title'))
            elif sec in self.known:
                he = self.label.get(parsha[0]) or occ
                lab = f'חלק {self.sichos.heb(vol)} - {he}' + (f' - שיחה {self.sichos.heb(num)}' if num else '')
                self._mint(sid, 'likkutei_sichos', 0, sec, sec, [lab], 'ls_title')
                out.append((sid, 'ls_title'))
        return out

    # ------------------------------------------------------------ dibur: Torah Or, Likkutei Torah, the Rebbeim's maamarim
    def dibur(self, key, title, sub_name, works, sections, rebbes, years, speaker=None):
        """([(sid, method)], [sid to drop]): the item's maamar by the words of its subcategory, else of its title's
        ד"ה, within its section (Torah Or, Likkutei Torah, Or HaTorah) or its Rebbe's year (a maamarim category), else
        in another section of the work (dibur_title_other_section, which drops the site's section), else a new piece."""
        leaf = [w[5:] for w in works if w[5:] in DIBUR_WORKS + UNDATED_WORKS]
        if leaf:
            owner, year = leaf[0], 0
            secs = [s for s in sections if s.startswith(f'sec:{owner}:')]
            scope = secs[0] if len(secs) == 1 else None
            # pieces filed in the item's section first, then those unified files under no parsha (a sefer section
            # or none): 'שבת שבתון' is under sec:likkutei_torah:sefer_devarim, 'מים רבים' under sefer_bereishis
            # (a numbered piece with no section too: 'אלה מסעי (א)' has none, and beside only (ג) a title that gives no
            # number would seem to name (ג))
            cands = [c for c in self.by_owner[(owner, 0)]
                     if scope is None or c[2] == scope or c[2] is None and c[0] in self.nth]
            wider = [c for c in self.by_owner[(owner, 0)]
                     if scope is not None and (c[2] is None or c[2].startswith(f'sec:{owner}:sefer_'))]
            parent = scope or (f'work:{owner}' if owner in UNDATED_WORKS else None)
        else:
            rs = [r[6:] for r in rebbes if r[6:] in REBBE_OWNERS]
            ys = sorted({int(y[5:]) for y in years if y[5:].isdigit() and int(y[5:]) <= AR.LATE_YEAR})
            if len(rs) != 1 or len(ys) != 1:
                return [], []
            owner, year, scope = rs[0], ys[0], None
            if owner == 'rebbe' and year < REBBE_FIRST_YEAR:
                owner = 'rayatz'    # 'ספר המאמרים תשא' filed under the Rebbe on the site: before 5711 a year's
                #                     Sefer HaMaamarim is the Rebbe Rayatz's
            cands, wider = self.by_owner[(owner, year)], []
            ysec = f'sec:sefer_hamaamarim:{owner}:{year}'
            parent = ysec if ysec in self.known else f'rebbe:{owner}'
        self.want = title_ordinal(title)
        mint = None
        for text, marked, how in ((sub_name, True, 'dibur_subcategory'), (sub_name, False, 'dibur_subcategory'),
                                  (title, True, 'dibur_title')):
            ws = AR.dibur_words(text, marked=marked)
            if not marked:
                ws = [w for w in ws if not AR.bare_year(w)]
                if not leaf or owner in UNDATED_WORKS or len(ws) < 2 or self.U.c.parsha_of(' '.join(ws)) or \
                        self.U.c.classify(' '.join(ws))[0]:
                    continue        # a subcategory named for its parsha or day names no maamar
            if not ws:
                continue
            for agree, suffix in ((AR.words_agree, ''), (AR.words_variant, '_variant')):
                hit = self._match(ws, cands, agree)
                if hit is None and wider:
                    hit = self._match(ws, wider, agree)
                if hit == AMBIGUOUS:
                    # several pieces fit and none is plainly the maamar: the one the speaker teaches, else neither
                    # place nor mint
                    used = [c for c in self.tied if self.speaker_pieces.get(speaker, {}).get(c[0])]
                    if speaker is not None and len(used) == 1:
                        return [(used[0][0], how + '_speaker')], []
                    return [], []
                if hit:
                    out = [(hit[0], how + suffix)]
                    if leaf and scope is None and hit[2]:
                        out.append((hit[2], 'piece_section'))
                    return out, []
            if how == 'dibur_title' and (scope or not leaf or owner in UNDATED_WORKS) and len(ws) >= 2:
                mint = ws
        if mint is None:
            return [], []
        if leaf and scope and owner in DIBUR_WORKS:
            other = self._other_section(owner, scope, mint, title)
            if other:
                return [(other[0], 'dibur_title_other_section'), (other[2], 'piece_section')], [scope]
        return [(self._mint_words(owner, year, scope, parent, mint, key), 'dibur_title_new')], []

    def _other_section(self, owner, scope, ws, title):
        """The one piece of another section of the work whose words agree (exactly, else as a spelling variant), when
        the item's section is no parsha (the site's holiday drushim), the title names the piece's section, or the
        two sections are neighbouring parshiyos; else None (dibur_title_other_section)."""
        far = [c for c in self.by_owner[(owner, 0)]
               if c[2] and c[2] != scope and not c[2].startswith(f'sec:{owner}:sefer_')]
        for agree in (AR.words_agree, AR.words_variant):
            hit = self._match(ws, far, agree)
            if hit == AMBIGUOUS:
                return None
            if hit:
                break
        if not hit:
            return None
        target = hit[2]
        holiday = scope.rsplit(':', 1)[1] not in self.parshiyos
        sk = self.U.N.label_skel
        # before the ד"ה: in 'פרשת כי תבוא דה ויקרא אל משה' ויקרא is the maamar's word, not its parsha
        before = AR.DIBUR_MARK.split(self.U.N.unify_quotes(title or ''))[0]
        named = f' {sk(self.label.get(target) or "")} ' in f' {sk(before)} ' and len(sk(self.label.get(target) or '')) >= 2
        a, b = self.sec_ord.get(scope), self.sec_ord.get(target)
        near = target.rsplit(':', 1)[1] in self.parshiyos and not holiday and a is not None and b is not None and \
            abs(a - b) == 1
        return hit if holiday or named or near else None

    def _match(self, ws, cands, agree=None):
        agree = agree or AR.words_agree
        best, top = [], 0
        for c in cands:
            k = agree(ws, c[1])
            if k > top:
                best, top = [c], k
            elif k and k == top:
                best.append(c)
        if len(best) > 1:
            # 2026-12-22: two maamarim of one section open alike and unified has each as its own piece: the title's
            # number decides ('אלה מסעי מאמר ב', 'צו את בני ישראל (הב')'); without one, the piece unified leaves the
            # unnumbered recordings on, that is, the one not split off by hand
            nth = [c for c in best if self.want and self.nth.get(c[0]) == self.want]
            if len(nth) == 1:
                return nth[0]
            base = [c for c in best if c[0] not in self.split]
            if len(base) == 1 and not self.want:
                return base[0]
            # unified splits some maamarim into parts ('אני לדודי (א)', '(ב)', 'חייב אינש (2) סיכום'): of the tied
            # pieces, the one whose sid is its own words with no part suffix is the maamar
            plain = [c for c in best if c[0].split(':', 3)[3] == '_'.join(c[1])]
            # of two such, the one with no word the title lacks ('אני לדודי', not 'אני לדודי השני'); 'ששת ימים' fits
            # neither 'ששת ימים תאכל' nor 'ששת ימים השלישי' better, so it stays ambiguous
            exact = [c for c in plain if len(c[1]) <= top]
            if len(exact) == 1:
                return exact[0]
            if len(plain) == 1 and not ordinal(plain[0][1][-1]):
                return plain[0]
            self.tied = best
            return AMBIGUOUS
        return best[0] if best else None

    def _mint_words(self, owner, year, scope, parent, ws, key):
        for sid in self.mint_scope[(owner, year, scope)]:
            if AR.words_agree(ws, self.minted[sid]['words_first']) or \
                    AR.words_variant(ws, self.minted[sid]['words_first']):
                self.minted[sid]['labels'][' '.join(ws)] += 1
                self.minted[sid]['items'] += 1
                return sid
        sid = self.U.S.piece_sid(owner, year, ' '.join(ws))
        n = 2
        base = sid
        while sid in self.known:
            sid = f'{base}_{n}'
            n += 1
        self._mint(sid, owner, year, scope, parent, [' '.join(ws)], 'dibur_title_new', ws)
        return sid

    def _mint(self, sid, owner, year, section, parent, labels, method, words=None):
        if sid in self.minted:
            self.minted[sid]['items'] += 1
            for x in labels:
                self.minted[sid]['labels'][x] += 1
            return
        self.minted[sid] = {'sid': sid, 'owner': owner, 'year': year or None, 'section': section, 'parent_sid': parent,
                            'method': method, 'labels': collections.Counter(labels), 'items': 1, 'words_first': words}
        self.mint_scope[(owner, year, section)].append(sid)
        self.known.add(sid)
        self.parent_sid[sid] = parent

    def by_hand(self, key, d):
        """The piece data/overrides/pieces.json gives an item (its transcript reads this maamar). A piece unified does
        not have comes with its `new` (owner, section, label_he, chabadorg_aid) and is minted."""
        sid, new = d['piece'], d.get('new')
        if new and (sid not in self.known or sid in self.minted):
            sec = new['section']
            self._mint(sid, new['owner'], 0, sec, sec, [new['label_he']], d['method'])
            self.minted[sid]['chabadorg_aid'] = new['chabadorg_aid']
        elif sid not in self.known:
            raise ValueError(f'overrides/pieces.json: item {key}: no piece {sid}')
        return sid

    def canonical_sids(self):
        """{minted sid: sid}: a dibur_title_new piece is named after the wording most of its items give, not after the
        first item's ('ובהגיע תור אסתר' six times, 'וובהגיע' once). Renames the minted pieces; archive_ids applies the
        map to the rows."""
        ren = {}
        for sid in sorted(self.minted):
            m = self.minted[sid]
            if m['method'] != 'dibur_title_new':
                continue
            top = sorted(m['labels'].items(), key=lambda x: (-x[1], -len(x[0]), x[0]))[0][0]
            base = self.U.S.piece_sid(m['owner'], m['year'] or 0, top)
            if base == sid or base.split(':', 3)[3] == sid.split(':', 3)[3].rsplit('_', 1)[0] and \
                    sid.rsplit('_', 1)[1].isdigit():
                continue
            new, n = base, 2
            while new in self.known or new in ren.values():
                new, n = f'{base}_{n}', n + 1
            ren[sid] = new
        for old, new in ren.items():
            m = self.minted.pop(old)
            m['sid'] = new
            self.minted[new] = m
            self.known.add(new)
            self.parent_sid[new] = self.parent_sid.get(old)
        return ren

    def minted_rows(self):
        """data/pieces.json rows: one per new piece, its label the most common wording of its items' ד"ה."""
        out = []
        for sid in sorted(self.minted):
            m = self.minted[sid]
            lab = sorted(m['labels'].items(), key=lambda x: (-x[1], -len(x[0]), x[0]))[0][0]
            out.append({'sid': sid, 'label_he': lab, 'owner': m['owner'], 'year': m['year'], 'section': m['section'],
                        'parent_sid': m['parent_sid'], 'method': m['method'], 'items': m['items'],
                        'chabadorg_aid': m.get('chabadorg_aid')})
        return out
