"""Stage `speakers`: unified speakers (SPEC 4.1), and the speaker of every otzer class and HM item.

Rules (ported from the analyst's speakers.py, on norm.name_key):
- An otzer oz_presenter term and an HM author pair as `exact` (same tokens after titles), `strong` (same
  consonant skeleton, or same surname skeleton and a known first-name variant or nickname), `weak` (same
  surname, first names share a token) or `surname-only`. Each otzer term keeps only its best class.
- Merge on `exact`, and on `strong` only when it is unique on both sides (the term has one strong candidate
  and the author no other exact/strong term). Never on weak, surname-only or transliteration.
- No HM-internal merges (14/70, 217/218) without an override. 217/218 (Reb Chaim Wolosow) are merged by one
  (two HM author ids for one teacher of one course, category 56077; docs/speakers.md).
- `name_en`, `name_en_method`: speaker_names.py (HM author's name, else the otzer files' ID3 artist tag).
- Unmerged otzer terms become otzer-only speakers (term id + 1,000); tier B when a candidate needs review.
- `role`: `rebbe` (the Rebbe), `rebbe_collection` (his own sichos under a program's name: Sicha Yomi), `collection`
  (a name that is no one person: Various, Maros Kodesh) or `teacher`; the hand table ROLES.
- `sites`: the speaker's own places on the web (his website, his YouTube channel), by hand (`sites:<speaker_id>`
  decisions; no source gives them); [] for everyone else. Not where the recordings came from: that is the source.
- Source teachers (source_speakers.py, 2026-12-21): Rabbi Baras and the teachers the @chassidus channel and
  video.chasidut.net name whom otzer and HM do not have. Each becomes a row of its own (method `source_teacher`,
  ids 9,001 / 10,000 + n / 20,000 + n) or is merged into an existing speaker by a decision; `source_ids` lists the
  source teachers of each row.

Emits: speakers (key speaker_id), source_speakers_held.json (the source teachers left for review), speakers_retired.json
(ids and names a decision retired, so an old link to that speaker's page still leads to him: `retired`).
ctx.state:
  'speakers.of_term'    {otzer term id: speaker_id}
  'speakers.of_author'  {HM author id: speaker_id}       (author 0 has none)
  'speakers.of_class'   {shiur_id: (speaker_id or None, method)}   method: term | override | none
  'speakers.of_item'    {HM item id: (speaker_id or None, method)} method: author | folder | override | none
  'speakers.of_media'   {otzer media id no class lists: (speaker_id or None, method)}  method: override | none
  'speakers.hm_authors' {speaker_id: [HM author ids]}    (for match candidates)
  'speakers.pairs'      [(term id, author id, class, why)] every candidate pair, for review rows

Overrides:
  speakers.json      key 'otzer_term:<id>'      decision {"hm_author_ids": [..]}  ([] = otzer-only, no match)
                     key 'hm_authors:<a>,<b>..' decision "merge" | "separate"
                     key 'name_en:<speaker_id>'  decision the English name (name_en_method `override`)
                     key 'name_he:<speaker_id>'  decision the Hebrew name (`name_he_method` `override`; else `source`)
                     key 'sites:<speaker_id>'    decision [{"kind", "url", "name_en", "name_he"}, ..], in the order to
                                                 show them (`check_sites`)
  attributions.json  key 'otzer_class:<shiur_id>' | 'hm_item:<id>'   decision {"speaker_id": <id or null>}
                     key 'otzer_media:<id>'   the same, for a file no otzer class lists (hidden media): its title is
                     the only place its teacher is named
                     optionally with "confirm": true: a reviewed answer that the rules' speaker is right (a
                     file name naming someone else is wrong). When it equals the rules' speaker, the speaker and
                     its method stay as the rules gave them and the decision is not stale; when it does not,
                     it applies like any other decision.
"""
import collections
import re
import urllib.parse

import ids
import norm
import source_speakers
import speaker_names
import xref

OVERRIDES = ('speakers', 'attributions')
REBBE = 87
REBBE_STORIES = 479          # HM category סיפורים under קול רבינו
NOT_PERSON = {87, 211, 215, 205}          # הרבי, שונים, שיחה יומי, מראות קודש
# `role`, by hand (owner, 2026-12-24; docs/speakers.md "The Rebbe is not one of the speakers"): HM author id -> role; everyone
# else is `teacher`. The Rebbe is never ranked, counted or listed among the teachers, and Sicha Yomi is his own sichos.
ROLES = {87: 'rebbe', 215: 'rebbe_collection', 211: 'collection', 205: 'collection'}


def role(r):
    return next((ROLES[a] for a in r['hm_author_ids'] if a in ROLES), 'teacher')


SITE_KINDS = ('website', 'youtube')
YOUTUBE_HOSTS = ('www.youtube.com', 'youtube.com')


def check_sites(v):
    """What is wrong with a `sites` list, or None. Each entry: `kind` (SITE_KINDS), `url` (absolute http(s), lower-case
    host, a path: `https://host/`), `name_en`, `name_he` (what to call it), nothing else; no address twice."""
    if not (isinstance(v, list) and v):
        return 'sites must be a non-empty list'
    seen = set()
    for i, x in enumerate(v):
        if not (isinstance(x, dict) and set(x) == {'kind', 'url', 'name_en', 'name_he'}
                and all(isinstance(t, str) and t and t == t.strip() for t in x.values())):
            return f'sites[{i}] must have kind, url, name_en, name_he, each a non-empty trimmed string'
        if x['kind'] not in SITE_KINDS:
            return f'sites[{i}].kind must be one of {", ".join(SITE_KINDS)}'
        try:
            u = urllib.parse.urlsplit(x['url'])
        except ValueError:
            u = None
        if not u or u.scheme not in ('http', 'https') or not re.fullmatch(r'[a-z0-9-]+(\.[a-z0-9-]+)+', u.netloc) \
                or not u.path.startswith('/') or re.search(r'\s', x['url']):
            return f'sites[{i}].url must be absolute, as https://host/'
        if (x['kind'] == 'youtube') != (u.netloc in YOUTUBE_HOSTS):
            return f'sites[{i}]: kind youtube is for youtube.com, and only for it'
        if max(len(x['name_en']), len(x['name_he'])) > 60:
            return f'sites[{i}]: a name is at most 60 characters'
        if x['url'] in seen:
            return f'sites[{i}].url is listed twice'
        seen.add(x['url'])
    return None


RANK = {'exact': 0, 'strong': 1, 'weak': 2, 'surname-only': 3}
HM_COURTESY = 'היכל מנחם'


def pair_class(o, c):
    """(class, why) of an otzer name key vs an HM name key (speakers.score)."""
    if not o['toks'] or not c['toks']:
        return None, ''
    if o['toks'] == c['toks']:
        return 'exact', 'identical Hebrew after stripping titles'
    if o['sk'] == c['sk']:
        return 'strong', 'same consonant skeleton (%s vs %s)' % (' '.join(o['toks']), ' '.join(c['toks']))
    if o['sk'][-1] == c['sk'][-1]:
        of, cf = ' '.join(o['sk'][:-1]), ' '.join(c['sk'][:-1])
        names = (' '.join(o['toks'][:-1]), ' '.join(c['toks'][:-1]))
        if cf in norm.first_variants(of) or of in norm.first_variants(cf):
            return 'strong', 'same surname, first name is a known variant (%s / %s)' % names
        for al in c['alias']:
            if norm.skel_token(al) in {norm.skel_token(x) for x in o['toks'][:-1]}:
                return 'strong', 'same surname, first name matches author nickname (%s)' % al
        if set(o['sk'][:-1]) & set(c['sk'][:-1]):
            return 'weak', 'same surname, first names overlap partly (%s / %s)' % names
        return 'surname-only', 'same surname, different first name (%s / %s)' % names
    return None, ''


def _key(name):
    toks, sk = norm.name_key(name)
    return dict(toks=toks, sk=sk, alias=norm.paren_aliases(name))


def retired(ov, by_spk, term_name, tags_of_term, authors, was):
    """speakers_retired.json rows: the speaker an otzer term or HM author would have had without its merge decision, under
    the English name he had, and the rule's English name a `name_en` decision replaced."""
    out = []
    for d in ov.decisions('speakers'):
        k, v, by = d['key'], d['decision'], d['by']
        kind, n = k.split(':')
        gone = []
        if kind == 'otzer_term' and v['hm_author_ids']:
            t = int(n)
            name = speaker_names.name_en(None, [t], term_name.get(t), tags_of_term)[0]
            gone = [(ids.speaker_id_otzer(t), name, ids.speaker_id_hm(v['hm_author_ids']), 'merged')]
        elif kind == 'hm_authors' and v == 'merge':
            aids = sorted(map(int, n.split(',')))
            gone = [(a, authors[a]['name_en'], ids.speaker_id_hm(aids), 'merged') for a in aids[1:] if a in authors]
        elif kind == 'name_en' and int(n) in by_spk and was[int(n)] and was[int(n)] != v:
            gone = [(int(n), was[int(n)], int(n), 'renamed')]
        for sid, name, to, reason in gone:
            if to in by_spk and (reason == 'renamed' or sid not in by_spk):
                out.append({'speaker_id': sid, 'name_en': name, 'to': to, 'reason': reason, 'decision': k, 'by': by})
    return sorted(out, key=lambda r: (r['speaker_id'], r['name_en'] or ''))


def validate_override(ctx, name, d):
    k, v = d['key'], d['decision']
    if not isinstance(k, str):
        return 'key must be a string'
    if name == 'speakers':
        if k.startswith('otzer_term:'):
            if not (isinstance(v, dict) and set(v) == {'hm_author_ids'} and isinstance(v['hm_author_ids'], list)):
                return 'decision must be {"hm_author_ids": [...]}'
        elif k.startswith('hm_authors:'):
            if v not in ('merge', 'separate'):
                return 'decision must be "merge" or "separate"'
        elif k.startswith(('name_en:', 'name_he:')):
            if not re.fullmatch(r'name_(en|he):\d+', k) or not (isinstance(v, str) and v.strip() == v and v):
                return "key must be 'name_en:<speaker_id>' or 'name_he:<speaker_id>', decision a non-empty trimmed string"
        elif k.startswith('sites:'):
            return check_sites(v) if re.fullmatch(r'sites:\d+', k) else "key must be 'sites:<speaker_id>'"
        else:
            return "key must start with 'otzer_term:', 'hm_authors:', 'name_en:', 'name_he:' or 'sites:'"
    else:
        if not re.fullmatch(r'(otzer_class|otzer_media|hm_item):\d+', k):
            return "key must be 'otzer_class:<shiur_id>', 'otzer_media:<id>' or 'hm_item:<id>'"
        if not (isinstance(v, dict) and (set(v) == {'speaker_id'} or (set(v) == {'speaker_id', 'confirm'}
                                                                       and v['confirm'] is True))):
            return 'decision must be {"speaker_id": <id or null>} or {"speaker_id": <id or null>, "confirm": true}'
    return None


def run(ctx):
    inp = ctx.inputs
    ov = ctx.overrides
    terms = inp.oz_terms['oz_presenter']
    term_name = {t['id']: t['name'] for t in terms}
    authors = inp.by_key('hm_authors')
    shiurim = inp.oz_shiurim

    otz = {t['id']: _key(t['name']) for t in terms}
    chs = {a['id']: _key(a['name_he'] or '') for a in authors.values()}

    pairs = []
    for tid in sorted(otz):
        for aid in sorted(chs):
            cls, why = pair_class(otz[tid], chs[aid])
            if cls:
                pairs.append((tid, aid, cls, why))
    by_term = collections.defaultdict(list)
    for p in pairs:
        by_term[p[0]].append(p)
    best = {}
    for tid, ps in by_term.items():
        r = min(RANK[p[2]] for p in ps)
        best[tid] = [p for p in ps if RANK[p[2]] == r]
    # authors claimed by an exact/strong best class of some term
    claim = collections.defaultdict(set)
    for tid, ps in best.items():
        for p in ps:
            if p[2] in ('exact', 'strong'):
                claim[p[1]].add(tid)

    # term -> (author ids, method, tier, evidence)
    plan = {}
    for tid in sorted(term_name):
        ps = best.get(tid, [])
        cls = ps[0][2] if ps else None
        if cls == 'exact' and len(ps) == 1 and claim[ps[0][1]] == {tid}:
            plan[tid] = ([ps[0][1]], 'exact', 'A', ps[0][3])
        elif cls == 'strong' and len(ps) == 1 and claim[ps[0][1]] == {tid}:
            plan[tid] = ([ps[0][1]], 'strong', 'A', ps[0][3])
        elif cls in ('exact', 'strong'):
            ev = 'not unique: ' + '; '.join(f'{p[2]} -> HM {p[1]} {authors[p[1]]["name_en"]}' for p in ps)
            plan[tid] = ([], 'ambiguous', 'B', ev)
        elif ps:
            ev = 'no merge; candidates: ' + '; '.join(f'{p[2]} -> HM {p[1]} {authors[p[1]]["name_en"]}' for p in ps)
            plan[tid] = ([], 'otzer_only', 'B', ev)
        else:
            plan[tid] = ([], 'otzer_only', 'A', 'no HM author shares the surname')

    # speakers.json overrides
    hm_groups = {a: {a} for a in authors}            # HM-internal merges
    term_ov = {}
    name_ov = []
    for d in ov.decisions('speakers'):
        k, v = d['key'], d['decision']
        if k.startswith(('name_en:', 'name_he:', 'sites:')):
            name_ov.append(d)                         # applied once the rows exist
            continue
        if k.startswith('otzer_term:'):
            tid = int(k.split(':')[1]) if k.split(':')[1].isdigit() else None
            bad = [a for a in v['hm_author_ids'] if a not in authors]
            if tid not in term_name or bad:
                ov.missing('speakers', k, f'unknown otzer term or HM author ids {bad}')
                continue
            term_ov[tid] = d
        else:
            aids = [int(x) for x in k.split(':')[1].split(',') if x.isdigit()]
            if len(aids) < 2 or any(a not in authors for a in aids):
                ov.missing('speakers', k, 'needs at least two known HM author ids')
                continue
            if v == 'merge':
                g = set().union(*(hm_groups[a] for a in aids))
                for a in g:
                    hm_groups[a] = g
            ov.applied('speakers', k, changed=(v == 'merge'))
    for tid, d in term_ov.items():
        new = sorted(d['decision']['hm_author_ids'])
        old = plan[tid][0]
        plan[tid] = (new, 'override', 'A', f'override {ov.where("speakers", d["key"])}: {d["note"]}')
        ov.applied('speakers', d['key'], changed=(sorted(old) != new))

    # assemble speaker groups: union of HM author groups joined through terms
    group_of = {}                                     # author -> frozenset of authors
    for a in sorted(authors):
        g = set(hm_groups[a])
        for tid, (aids, *_rest) in plan.items():
            if set(aids) & g:
                g |= set(aids)
        group_of[a] = g
    # close transitively
    changed = True
    while changed:
        changed = False
        for a in sorted(authors):
            g = set().union(*(group_of[x] for x in group_of[a]))
            if g != group_of[a]:
                group_of[a] = g
                changed = True
    of_author = {a: ids.speaker_id_hm(g) for a, g in group_of.items()}
    of_term = {}
    for tid, (aids, *_rest) in plan.items():
        of_term[tid] = of_author[aids[0]] if aids else ids.speaker_id_otzer(tid)

    # per-class and per-item speakers
    of_class = {}
    for s in shiurim:
        p = s['presenter_ids']
        of_class[s['shiur_id']] = (of_term[p[0]], 'term') if p else (None, 'none')
    of_item = {r['id']: ((of_author[r['author_id']], 'author') if r['author_id'] else (None, 'none'))
               for r in inp.hm_items}
    # HM names no author on the stories it files under קול רבינו ("the Rebbe's voice"): the folder says who speaks
    folder = {c['id']: c['path_ids'] or [] for c in inp.hm_categories}
    for r in inp.hm_items:
        if not r['author_id'] and any(REBBE_STORIES in [c] + folder.get(c, []) for c in r['category_ids'] or []):
            of_item[r['id']] = (REBBE, 'folder')
    speaker_ids = set(of_term.values()) | set(of_author.values())
    of_media = {r['id']: (None, 'none') for r in xref.oz_audio(ctx) if xref.oz_class_of(r) not in of_class}
    sh_by_id = inp.by_key('oz_shiurim')
    for d in ov.decisions('attributions'):
        k, v = d['key'], d['decision']
        kind, n = k.split(':')
        n = int(n)
        target = {'otzer_class': of_class, 'otzer_media': of_media}.get(kind, of_item)
        sid = v['speaker_id']
        if n not in target or (sid is not None and sid not in speaker_ids):
            ov.missing('attributions', k, f'unknown {kind} {n} or speaker_id {sid}')
            continue
        old = target[n][0]
        if v.get('confirm') and old == sid:
            ov.applied('attributions', k)       # answers the review row; the rules' speaker and method stand
            continue
        target[n] = (sid, 'override')
        ov.applied('attributions', k, changed=(old != sid))

    # rows
    classes = collections.Counter()
    courtesy = collections.Counter()
    for s in shiurim:
        spk = of_class[s['shiur_id']][0]
        if spk is not None:
            classes[spk] += 1
            if HM_COURTESY in s['courtesy']:
                courtesy[spk] += 1
    items = collections.Counter(v[0] for v in of_item.values() if v[0] is not None)
    del sh_by_id
    tags_of_term = speaker_names.otzer_tags(inp)
    rows = []
    for spk in sorted(speaker_ids):
        aids = sorted(a for a, x in of_author.items() if x == spk)
        tids = sorted(t for t, x in of_term.items() if x == spk)
        if aids:
            a0 = authors[min(aids)]
            name_he, name_en = a0['name_he'], a0['name_en']
            meth = sorted({plan[t][1] for t in tids})
            if not tids:
                method, tier, ev = 'hm_only', 'A', 'no otzer term matches'
                if len(aids) > 1:
                    method, ev = 'override', 'HM authors merged by override'
            else:
                method = meth[0] if len(meth) == 1 else 'override'
                tier = 'A'
                ev = ' | '.join(f'term {t}: {plan[t][3]}' for t in tids)
        else:
            t = tids[0]
            name_he, name_en = term_name[t], None
            method, tier, ev = plan[t][1], plan[t][2], plan[t][3]
        name_en, name_en_method = speaker_names.name_en(name_en, tids, name_he, tags_of_term)
        rows.append({
            'speaker_id': spk, 'name_he': name_he, 'name_en': name_en, 'name_en_method': name_en_method,
            'otzer_term_ids': tids, 'hm_author_ids': aids, 'method': method, 'tier': tier,
            'evidence': ev[:600], 'otzer_classes': classes[spk], 'otzer_hm_courtesy_classes': courtesy[spk],
            'hm_items': items[spk], 'is_person': not (set(aids) & NOT_PERSON),
        })
    hm_authors_of = {r['speaker_id']: r['hm_author_ids'] for r in rows}

    # source teachers (source_speakers.py): rows of their own, or a decision merges them into a speaker above
    tl = source_speakers.teachers(inp.baras_sync, inp.yt_new_speakers, inp.ch_new_speakers, inp.dr_new_speakers)
    src_rows, merged, held = source_speakers.plan(rows, tl)
    for r in rows + src_rows:
        r['source_ids'] = sorted(set(r.get('source_ids', [])) | set(merged.get(r['speaker_id'], [])))
    rows = sorted(rows + src_rows, key=lambda r: r['speaker_id'])
    by_spk = {r['speaker_id']: r for r in rows}
    was = {n: r['name_en'] for n, r in by_spk.items()}
    for r in rows:
        r['name_he_method'] = 'source'
        r['role'] = role(r)
        r['sites'] = []
    for d in name_ov:
        kind, n = d['key'].split(':')
        n = int(n)
        if n not in by_spk:
            ov.missing('speakers', d['key'], f'no speaker {n}')
            continue
        r = by_spk[n]
        ov.applied('speakers', d['key'], changed=(r[kind] != d['decision']))
        r[kind] = d['decision']
        if kind != 'sites':                       # a site has no other method: it is always by hand
            r[kind + '_method'] = 'override'
    ctx.emit('speakers', rows, 'speaker_id')
    ctx.emit_json('speakers_retired.json', {
        'about': 'speaker ids and English names (the page address) a decision in overrides/speakers.json retired, with '
                 'the speaker who has them now (`to`), so old links can follow him. `reason`: merged (the id is gone) or '
                 'renamed (docs/speakers.md)',
        'retired': retired(ov, by_spk, term_name, tags_of_term, authors, was)})
    ctx.emit_json('source_speakers_held.json', {
        'about': 'source teachers with no speaker row: decision review, or a screen hit with no decision '
                 '(scripts/source_speakers.py; docs/speakers.md "Source teachers")',
        'held': [{'source_id': f"{h['source']}:{h['local']}", 'name_he': h['name_he'], 'name_en': h['name_en'],
                  'reason': h['reason'], 'candidates': h['candidates'], 'note': h['note_decision'][:400]}
                 for h in held]})

    ctx.state['speakers.of_term'] = of_term
    ctx.state['speakers.of_author'] = of_author
    ctx.state['speakers.of_class'] = of_class
    ctx.state['speakers.of_item'] = of_item
    ctx.state['speakers.of_media'] = of_media
    ctx.state['speakers.hm_authors'] = hm_authors_of          # otzer/HM speakers only, as before source teachers
    ctx.state['speakers.pairs'] = pairs
    m = collections.Counter(r['method'] for r in rows if r['otzer_term_ids'])
    ctx.fact('speakers', len(rows))
    ctx.fact('speakers_merged_exact', m['exact'])
    ctx.fact('speakers_merged_strong', m['strong'])
    ctx.fact('speakers_otzer_only', sum(1 for r in rows if r['otzer_term_ids'] and not r['hm_author_ids']))
    nm = collections.Counter(r['name_en_method'] for r in rows)
    for k in ('hm_author', 'id3_artist', 'override', 'source', 'transliteration'):
        ctx.fact(f'speakers_name_en_{k}', nm[k])
    ctx.fact('speakers_source_teacher', len(src_rows))
    ctx.fact('speakers_source_merged', sum(len(v) for v in merged.values()))
    ctx.fact('speakers_source_held', len(held))
    ctx.fact('speakers_name_en_null', nm[None])
    ctx.fact('speakers_hm_only', sum(1 for r in rows if r['hm_author_ids'] and not r['otzer_term_ids']))
    ctx.log(f'{len(rows)} speakers: ' + ', '.join(f'{k} {v}' for k, v in sorted(m.items())) +
            f"; otzer-only {ctx.facts['speakers_otzer_only']}, HM-only {ctx.facts['speakers_hm_only']}"
            f"; source teachers {len(src_rows)} rows, {ctx.facts['speakers_source_merged']} merged, {len(held)} held")
