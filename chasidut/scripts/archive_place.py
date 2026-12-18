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
                      filed under no section of its work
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
REBBE_FIRST_YEAR = 5711                               # the Rebbe's first maamar (Basi LeGani 5711)
PART_SUFFIX = re.compile(r'\d+|[א-ט]|ה[א-ט]')                 # unified's part suffix on a piece sid
AMBIGUOUS = ('', [], None)                            # several pieces fit equally
REBBE_OWNERS = ('rebbe', 'rayatz', 'rashab', 'maharash', 'tzemach_tzedek', 'admur_haemtzai', 'admur_hazaken')


class Placer:
    """State for one build: unified's pieces indexed by owner, the minted pieces, the hemshech rule."""

    def __init__(self, U, subject_rows, piece_rows, known, parent_sid, hemshech_vocab):
        self.U = U
        self.known = known
        self.parent_sid = parent_sid
        self.label = {r['sid']: r['label_he'] for r in subject_rows}
        self.alias = {}
        self.by_owner = collections.defaultdict(list)       # (owner, year) -> [(sid, words, section)]
        for p in piece_rows:
            for a in p.get('alias_sids') or []:
                self.alias[a] = p['sid']
            _, owner, year, w = p['sid'].split(':', 3)
            if owner == 'likkutei_sichos':
                continue
            lab = AR.dibur_words(p['label_he'] or '', marked=False)
            words = lab if len(lab) >= len(w.split('_')) else w.split('_')
            if len(words) > 1 and PART_SUFFIX.fullmatch(words[-1]):
                words = words[:-1]          # 'חייב_אינש_א', '_2': a part of the maamar, not a word of its opening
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
    def dibur(self, key, title, sub_name, works, sections, rebbes, years):
        """[(sid, method)]: the item's maamar by the words of its subcategory, else of its title's ד"ה, within its
        section (Torah Or, Likkutei Torah) or its Rebbe's year (a maamarim category), else a new piece."""
        leaf = [w[5:] for w in works if w[5:] in DIBUR_WORKS]
        if leaf:
            owner, year = leaf[0], 0
            secs = [s for s in sections if s.startswith(f'sec:{owner}:')]
            scope = secs[0] if len(secs) == 1 else None
            # pieces filed in the item's section first, then those unified files under no parsha (a sefer section
            # or none): 'שבת שבתון' is under sec:likkutei_torah:sefer_devarim, 'מים רבים' under sefer_bereishis
            cands = [c for c in self.by_owner[(owner, 0)] if scope is None or c[2] == scope]
            wider = [c for c in self.by_owner[(owner, 0)]
                     if scope is not None and (c[2] is None or c[2].startswith(f'sec:{owner}:sefer_'))]
            parent = scope
        else:
            rs = [r[6:] for r in rebbes if r[6:] in REBBE_OWNERS]
            ys = sorted({int(y[5:]) for y in years if y[5:].isdigit() and int(y[5:]) <= AR.LATE_YEAR})
            if len(rs) != 1 or len(ys) != 1:
                return []
            owner, year, scope = rs[0], ys[0], None
            if owner == 'rebbe' and year < REBBE_FIRST_YEAR:
                owner = 'rayatz'    # 'ספר המאמרים תשא' filed under the Rebbe on the site: before 5711 a year's
                #                     Sefer HaMaamarim is the Rebbe Rayatz's
            cands, wider = self.by_owner[(owner, year)], []
            ysec = f'sec:sefer_hamaamarim:{owner}:{year}'
            parent = ysec if ysec in self.known else f'rebbe:{owner}'
        for text, marked, how in ((sub_name, True, 'dibur_subcategory'), (sub_name, False, 'dibur_subcategory'),
                                  (title, True, 'dibur_title')):
            ws = AR.dibur_words(text, marked=marked)
            if not marked:
                ws = [w for w in ws if not AR.bare_year(w)]
                if not leaf or len(ws) < 2 or self.U.c.parsha_of(' '.join(ws)) or self.U.c.classify(' '.join(ws))[0]:
                    continue        # a subcategory named for its parsha or day names no maamar
            if not ws:
                continue
            hit = self._match(ws, cands)
            if hit is None and wider:
                hit = self._match(ws, wider)
            if hit == AMBIGUOUS:
                return []           # several pieces fit and none is plainly the maamar: neither place nor mint
            if hit:
                out = [(hit[0], how)]
                if leaf and scope is None and hit[2]:
                    out.append((hit[2], 'piece_section'))
                return out
            if how == 'dibur_title' and (scope or not leaf) and len(ws) >= 2:
                return [(self._mint_words(owner, year, scope, parent, ws, key), 'dibur_title_new')]
        return []

    def _match(self, ws, cands):
        best, top = [], 0
        for c in cands:
            k = AR.words_agree(ws, c[1])
            if k > top:
                best, top = [c], k
            elif k and k == top:
                best.append(c)
        if len(best) > 1:
            # unified splits some maamarim into parts ('אני לדודי (א)', '(ב)', 'חייב אינש (2) סיכום'): of the tied
            # pieces, the one whose sid is its own words with no part suffix is the maamar
            plain = [c for c in best if c[0].split(':', 3)[3] == '_'.join(c[1])]
            if len(plain) == 1:
                return plain[0]
            return AMBIGUOUS
        return best[0] if best else None

    def _mint_words(self, owner, year, scope, parent, ws, key):
        for sid in self.mint_scope[(owner, year, scope)]:
            if AR.words_agree(ws, self.minted[sid]['words_first']):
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

    def minted_rows(self):
        """data/pieces.json rows: one per new piece, its label the most common wording of its items' ד"ה."""
        out = []
        for sid in sorted(self.minted):
            m = self.minted[sid]
            lab = sorted(m['labels'].items(), key=lambda x: (-x[1], -len(x[0]), x[0]))[0][0]
            out.append({'sid': sid, 'label_he': lab, 'owner': m['owner'], 'year': m['year'], 'section': m['section'],
                        'parent_sid': m['parent_sid'], 'method': m['method'], 'items': m['items']})
        return out
