"""data/items/ -> data/archive_ids/, data/series/, data/archive_review/, data/archive_ids.json: the archive's ids
for every item of video.chasidut.net, so the sites' data build can carry the site in without reading any text.

    python3 -I chasidut/scripts/archive_ids.py

Reads (all committed): data/items, data/subcategories, data/overlap_items, data/archive_map.json (hand-made),
data/r2/ when the audio copy has written it; unified/data/subjects, pieces, recordings, clusters and vocab; unified's
norm, subjects and dates modules (read-only, through archive_rules.unified()). Writes nothing outside data/.

What each column is and how it was derived: data/README.md "archive_ids"; the decisions (why the site enters at the
sites' data build, which overlaps cluster) and the counts: docs/archive-ingest.md. The rules are in
archive_rules.py; tests: python3 -I chasidut/scripts/test_archive_ids.py.
"""
from __future__ import annotations

import collections
import datetime
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
MONO = os.path.dirname(PROJ)
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(MONO, 'otzer', 'scripts'))
import shards  # noqa: E402
import archive_rules as AR  # noqa: E402
import archive_place  # noqa: E402

BY = 'chasidut/scripts/archive_ids.py'
DATA = os.path.join(PROJ, 'data')
UDATA = os.path.join(MONO, 'unified', 'data')

PREFIX_FACET = {'rebbe': 'rebbe', 'work': 'work', 'sec': 'section', 'parsha': 'parsha', 'cal': 'cal', 'year': 'year',
                'genre': 'genre', 'topic': 'topics', 'tag': 'topics', 'person': 'persons', 'piece': 'piece'}
FACETS = ['rebbe', 'work', 'section', 'parsha', 'cal', 'year', 'genre', 'topics', 'persons', 'piece']
# strongest first: the item's subject_method is the strongest method among its sids
METHOD_RANK = ['transcript', 'item_map', 'subcategory_map', 'subcategory_rule', 'category_map', 'title_classifier', 'title_day',
               'title_section', 'dibur_subcategory', 'dibur_title', 'dibur_subcategory_variant', 'dibur_title_variant',
               'dibur_title_speaker', 'dibur_subcategory_speaker', 'dibur_title_other_section', 'dibur_title_new', 'ls_title', 'hemshech', 'hemshech_maamar',
               'piece_section', 'title_genre_word', 'title_topic_class_on', 'subject_parent', 'work_parent', 'work_rebbe',
               'work_genre', 'category_genre', 'farbrengen_class_year']
# speaker matches made by the 2026-12-18 name rules (archive_rules.SpeakerNames); review kind speaker_name_match, with
# every match outside farbrengens (rows the title rule did not read before 2026-12-18)
NEW_NAME_METHODS = ('title_name_hand', 'title_name_normalised', 'title_surname_unique', 'title_first_name_alias')
CLUSTER_METHODS = ('size_otzer_A', 'audio_hm')      # tier A: joined to the archive recording's cluster
PROBABLE_METHODS = ('size_otzer_B', 'duration_run', 'audio_hm_unclear')   # tier B: recorded, not clustered
LANG_MIN_ROWS, LANG_MIN_SHARE = 20, 0.9
SERIES_LANG_MIN_ROWS = 5      # rows with a language a series needs before its language fills its other rows
SHAPES = ('course', 'section', 'topic', 'occasion', 'recurring', 'collection')   # Series.shape (archive_map.json)
RUN_MIN_ROWS = 3            # a numbered run of titles this long becomes its own series (title_numbered_run)

COLS = ['key', 'kind', 'id', 'unified_speaker_id', 'speaker_method', 'co_speakers', 'speaker_title', 'speaker_title_method',
        'speaker_name', 'speaker_name_method'] + FACETS + [
    'subject_methods', 'subject_method', 'piece_method', 'hemshech_key', 'hemshech_maamar', 'hemshech_method',
    'hemshech_matched', 'area', 'area_method', 'series_key', 'series_method', 'series_pos', 'part_no', 'part_no_method',
    'taught_year', 'recorded_date', 'recorded_cal', 'date_precision', 'date_method', 'date_ceiling',
    'date_ceiling_method', 'spoken_lang', 'spoken_lang_method', 'spoken_lang_catalog', 'spoken_lang_catalog_method',
    'spoken_lang_held', 'duration_s', 'quality', 'audio_status',
    'audio_url_method', 'audio_bytes', 'same_as_rid', 'same_as_rids', 'same_as_method', 'same_as_tier', 'main_method',
    'pass_key', 'pass_year', 'pass_pos', 'pass_method', 'pass_work', 'pass_cycle', 'pass_course', 'pass_name',
    'pass_name_en', 'course', 'course_key', 'course_method', 'course_join', 'course_name', 'event_key', 'event_method']
SERIES_COLS = ['key', 'series_key', 'name', 'name_method', 'category', 'sub_id', 'sub_name', 'sub_label', 'speaker_id', 'sids',
               'members', 'hours', 'first_added', 'last_added', 'order_method']
REVIEW_COLS = ['key', 'kind', 'item_key', 'detail', 'rids']


def read_json(path, default=None):
    if not os.path.exists(path):
        return default
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def load_map(known, subs=None):
    """archive_map.json, checked: every sid is unified's; every subcategory of a category with `areas` names one of
    them (`area`), and an item entry's area is one of its category's."""
    m = read_json(os.path.join(DATA, 'archive_map.json'))
    m.setdefault('items', {})
    bad = []
    for where in ('categories', 'subcategories', 'items'):
        for k, e in m[where].items():
            for s in e.get('sids', []) + e.get('drop', []):
                if s not in known or s.split(':', 1)[0] not in PREFIX_FACET:
                    bad.append(f'{where}[{k}]: {s}')
    if bad:
        raise SystemExit('archive_map.json: sids unified does not have:\n  ' + '\n  '.join(bad))
    areas = {c: set(e['areas']) for c, e in m['categories'].items() if e.get('areas')}
    for sid_, s in (subs or {}).items():
        c = s['categories'][0]
        a = m['subcategories'].get(str(sid_), {}).get('area')
        if c in areas and a not in areas[c]:
            bad.append(f'subcategory {sid_} ({s["name"]}) of {c}: area {a!r} is not one of {sorted(areas[c])}')
        elif c not in areas and a:
            bad.append(f'subcategory {sid_}: area {a!r} but its category {c} has no areas')
    for k, e in m['items'].items():
        if e.get('area') and not any(e['area'] in v for v in areas.values()):
            bad.append(f'items[{k}]: area {e["area"]!r} is no category\'s')
    for c, e in m['categories'].items():
        if e.get('shape') not in SHAPES:
            bad.append(f'categories[{c}]: shape {e.get("shape")!r} is not one of {SHAPES}')
    for k, e in m.get('series_shapes', {}).items():
        if not k.startswith('_') and e.get('shape') not in SHAPES:
            bad.append(f'series_shapes[{k}]: shape {e.get("shape")!r} is not one of {SHAPES}')
    if bad:
        raise SystemExit('archive_map.json:\n  ' + '\n  '.join(bad))
    return m


def series_lang(mem, stats):
    """The series' language: the `spoken_lang` of more than half its rows (rows_majority, as unified gives HM series
    the language of their rows), else none. A row of the series with no language takes it (series_majority) when at
    least SERIES_LANG_MIN_ROWS rows have a language and LANG_MIN_SHARE of them have this one (Gopin's
    Samach-Vav course is Yiddish: hemshechim replan item 6)."""
    c = collections.Counter(r['spoken_lang'] for r in mem if r['spoken_lang'])
    if c:
        lang, n = c.most_common(1)[0]
        if n >= SERIES_LANG_MIN_ROWS and n >= LANG_MIN_SHARE * sum(c.values()):
            for r in mem:
                if not r['spoken_lang']:
                    r['spoken_lang'], r['spoken_lang_method'] = lang, 'series_majority'
                    stats['lang_series_majority'] += 1
    return rows_majority(mem)


def rows_majority(mem):
    """{'lang', 'lang_method'}: the `spoken_lang` of more than half of `mem` (rows_majority), else none."""
    c = collections.Counter(r['spoken_lang'] for r in mem if r['spoken_lang'])
    if c:
        lang, n = c.most_common(1)[0]
        if n * 2 > len(mem):
            return {'lang': lang, 'lang_method': 'rows_majority'}
    return {'lang': None, 'lang_method': ''}


def apply_audio_lang(rows, series, src, stats):
    """The audio's spoken language (transcripts/data/lang/, `src` cn or yt, keyed by the row's `key`) over every rule
    and the audio check, not over owner_override (transcripts/scripts/lang_apply.py: audio wins, owner 2026-12-21;
    the rules' value kept in spoken_lang_catalog). Then each series' language again from its rows."""
    sys.path.insert(0, os.path.join(MONO, 'transcripts', 'scripts'))
    import lang_apply
    for k, v in lang_apply.apply_rows(rows, src, id_field='key', empty='').items():
        stats['langaudio_' + k] += v
    by_sk = collections.defaultdict(list)
    for r in rows:
        by_sk[r['series_key']].append(r)
    for s in series:
        s.update(rows_majority(by_sk.get(s['series_key'], [])))


def deepest_work(sids):
    """The work sid of `sids` no other work sid of them lies under ('work:tanya/likkutei_amarim' over 'work:tanya'),
    when there is exactly one; else ''."""
    ws = [x for x in sids if x.startswith('work:')]
    leaf = [w for w in ws if not any(o != w and o.startswith(w + '/') for o in ws)]
    return leaf[0] if len(leaf) == 1 else ''


OVERRIDE_METHODS = ('owner_override', 'audio_check')
DUPLICATE_METHODS = OVERRIDE_METHODS + ('transcript_check',)


def read_overrides():
    """data/overrides/ (written by hand or by the audio-check pass; absent until then): spoken_lang/ (shards, the audio
    check's rows: key, lang, method audio_check, series) and spoken_lang.json (the owner's hand rows, which win) -> {item key:
    (lang, method)}, duplicates.json and transcript_duplicates.json (the pairs transcript_check.py found the same and the
    owner approved) -> {item key: {rid, of, method, reason}}. Each file is a JSON object with an `items`
    object keyed by item key, or a list of rows with `key`. A language row: `lang` (or `spoken_lang`) and `method`
    (owner_override, audio_check; default owner_override). A duplicate row: `rid` (the archive recording it is the same
    as: it joins that recording's cluster, tier A) or `of` (the chasidut item key it repeats: this item is flagged
    `duplicate` and counted nowhere, as a stub), `method`, `reason`."""
    def rows_of(name):
        path = os.path.join(DATA, 'overrides', name)
        if not os.path.exists(path):
            return []
        d = read_json(path)
        if isinstance(d, dict):
            d = [dict(v, key=k) for k, v in (d.get('items') or {}).items()]
        return [r for r in d if isinstance(r, dict) and str(r.get('key', '')).lstrip('-').isdigit()]
    lang = {}
    sd = os.path.join(DATA, 'overrides', 'spoken_lang')     # the audio check's rows (sharded); spoken_lang.json wins
    for r in (shards.read_shards(sd) if os.path.exists(os.path.join(sd, 'manifest.json')) else []):
        if r.get('lang') and r.get('method') in OVERRIDE_METHODS:
            lang[int(r['key'])] = (r['lang'], r['method'])
    for r in rows_of('spoken_lang.json'):
        v = r.get('lang') or r.get('spoken_lang')
        m = r.get('method') or 'owner_override'
        if v and m in OVERRIDE_METHODS:
            lang[int(r['key'])] = (v, m)
    dup = {}
    for r in rows_of('duplicates.json') + rows_of('transcript_duplicates.json'):
        m = r.get('method') or 'owner_override'
        rid = r.get('rid', r.get('same_as_rid'))
        if m in DUPLICATE_METHODS and (rid is not None or r.get('of') is not None):
            dup[int(r['key'])] = {'rid': int(rid) if rid is not None else None, 'of': r.get('of'), 'method': m,
                                  'reason': r.get('reason') or r.get('note') or ''}
    return lang, dup


def read_piece_overrides(data=DATA):
    """data/overrides/pieces.json (2026-12-24): an item whose transcript reads another maamar than the site's title or
    subcategory names -> {item key: {piece, section, method transcript, retitle, reason, new}}. `piece` is the maamar it
    reads; `section` the section, where it is another than the site's or the site gives none (Derech Mitzvosecha, whose
    mitzvos are sections and not pieces, has only this); one of the two is needed;
    `retitle` (optional) the pairs [words of the site's title that name the wrong one, the right words]; `new` the
    entry of `new_pieces` for a piece unified does not have. A key no item has, or words not in its title, fail.
    `replaces` (optional, 2026-12-28): the section of another sefer the site gave ("סימן כה" of Igeres Hakodesh under
    Likkutei Amarim), which goes, with its sefer; a section of the same sefer goes by itself.
    `data`: the project's data folder (ytchassidus/scripts/archive_ids.py reads its own file with this). The files are
    pieces.json, pieces-02.json, … (40 KB each); an item is in one of them."""
    new, items = {}, {}
    for path in sorted(glob.glob(os.path.join(data, 'overrides', 'pieces.json')) +
                       glob.glob(os.path.join(data, 'overrides', 'pieces-[0-9][0-9].json'))):
        d = read_json(path)
        twice = set(items) & set(d.get('items') or {})
        if twice:
            raise ValueError(f'overrides/{os.path.basename(path)}: decided twice: {sorted(twice)}')
        new.update(d.get('new_pieces') or {})
        items.update(d.get('items') or {})
    out = {}
    for k, v in items.items():
        if v.get('method') != 'transcript' or not (v.get('piece') or v.get('section')) or not v.get('reason') or \
                not v.get('piece', 'piece:').startswith('piece:') or not v.get('section', 'sec:').startswith('sec:') or \
                ('replaces' in v and not ('section' in v and v['replaces'].startswith('sec:'))):
            raise ValueError(f'overrides/pieces.json: item {k}: needs piece or section, method transcript and reason')
        out[int(k)] = dict(v, new=new.get(v.get('piece')))
    return out


def write_refiled(refiled, data=DATA, by=BY):
    with open(os.path.join(data, 'refiled.json'), 'w', encoding='utf-8') as f:
        f.write('{"built_by":"%s","items":{\n' % by + ',\n'.join(
            f'"{k}":{json.dumps(v, ensure_ascii=False, separators=(",", ":"))}' for k, v in sorted(refiled.items())) + '\n}}\n')


def retitle(title, pairs):
    """The title with each pair's words changed; '' without pairs."""
    if not pairs:
        return ''
    for old, right in pairs:
        if title.count(old) != 1:
            raise ValueError(f'overrides/pieces.json: {old!r} is not once in the title {title!r}')
        title = title.replace(old, right)
    return title


def refile(key, source_title, pov, sm, known, piece_sid=None):
    """Puts what an item's transcript reads (`pov`, its entry of overrides/pieces.json) in `sm` {sid: method}, over what
    the site's words name, and returns its row of refiled.json, which keeps what the site said ('' where it said
    nothing). `piece_sid`: the piece's sid when it is a new one (archive_place Placer.by_hand)."""
    row = {}
    for facet, sid, own in (('piece', piece_sid or pov.get('piece'), 'piece:'),
                            ('section', pov.get('section'), (pov.get('section') or ':').rsplit(':', 1)[0] + ':')):
        if not sid:
            continue
        if sid not in known:
            raise ValueError(f'overrides/pieces.json: item {key}: no {facet} {sid}')
        named = sorted(s for s in sm if s.startswith(own))      # a section: those of its own work
        if facet == 'section' and pov.get('replaces'):
            if pov['replaces'] not in sm:
                raise ValueError(f'overrides/pieces.json: item {key} is not on {pov["replaces"]}')
            named.append(pov['replaces'])
            sm.pop('work:' + pov['replaces'].split(':')[1], None)
        for s in named:
            del sm[s]
        sm[sid] = pov['method']
        # a title can name two ("פרק א 2"), and one of them be right: what is kept is the wrong one
        other = next((s for s in named if s != sid), (named or [''])[0])
        row.update({facet: sid, f'{facet}_method': pov['method'], f'{facet}_catalog': other})
    title = retitle(source_title, pov.get('retitle'))
    return {**row, 'title': title or source_title, 'title_method': pov['method'] if title else 'source',
            'source_title': source_title}


def speaker_matcher(speakers, corpus=()):
    """name -> (speaker_id, method) or (None, ''): a title_speaker name against unified's speakers
    (archive_rules.SpeakerNames, whose `match` also says why a name matched no one)."""
    m = AR.SpeakerNames(speakers, corpus)
    return lambda name: m.match(name)[:2]


def speaker_name_summary(rows, matcher):
    """The title names' outcome for the owner's review (archive_ids.json `speaker_names`; docs/archive-ingest.md
    "Speaker names: one person, several spellings"): speaker-less rows left, each new match (name -> speaker, method,
    rows; new since 2026-12-18: a NEW_NAME_METHODS match, or any match outside farbrengens), each name left unmatched
    because it fits two speakers or another first name, and each group of spellings."""
    C = collections.Counter
    matches = C((r['speaker_title'], r['unified_speaker_id'], r['speaker_title_method']) for r in rows
                if r['speaker_title_method'] in NEW_NAME_METHODS or (
                    r['speaker_title_method'] not in ('', 'title_speaker') and 'genre:farbrengen' not in r['genre']))
    amb = C()
    for r in rows:
        if r['speaker_title_method'] == 'title_speaker':
            _sid, _how, cands, why = matcher.match(r['speaker_title'])
            if why != 'none':
                amb[(r['speaker_title'], why, tuple(cands))] += 1
    groups = collections.defaultdict(C)
    for r in rows:
        if r['speaker_name']:
            groups[r['speaker_name']][r['speaker_title']] += 1
    return {
        'speakerless_rows': sum(1 for r in rows if r['unified_speaker_id'] is None),
        'title_method': dict(sorted(C(r['speaker_title_method'] for r in rows if r['speaker_title']).items())),
        'matches': [{'name': n, 'speaker_id': sid, 'method': m, 'rows': k}
                    for (n, sid, m), k in sorted(matches.items(), key=lambda x: (x[0][2], x[0][1], x[0][0]))],
        'ambiguous': [{'name': n, 'why': why, 'candidates': list(c), 'rows': k}
                      for (n, why, c), k in sorted(amb.items(), key=lambda x: (x[0][1], x[0][0]))],
        'groups': [{'name': n, 'spellings': dict(sorted(sp.items()))} for n, sp in sorted(groups.items()) if len(sp) > 1],
    }


def shape_of(amap, cat, sub_id, spk):
    """What the series is (series replan 2026-12 item 1): archive_map.json `series_shapes` for its subcategory and
    speaker, else its subcategory (subcategory_map), else its category's `shape` (category_map)."""
    ov = amap.get('series_shapes', {})
    for k in ((f'{sub_id}:{int(spk)}', str(sub_id)) if sub_id is not None else ()):
        if k in ov:
            return {'shape': ov[k]['shape'], 'shape_method': 'subcategory_map'}
    shape = amap['categories'].get(cat, {}).get('shape')
    return {'shape': shape, 'shape_method': 'category_map' if shape else ''}


def series_key_of(it, sub_ids):
    """The site's own grouping: its subcategory, else its category; split by speaker (series are one speaker's)."""
    spk = it['unified_speaker_id'] or 0
    if it['subcategory_ids']:
        return f'sub:{it["subcategory_ids"][0]}:{spk}', 'subcategory_speaker'
    if it['categories']:
        return f'cat:{it["categories"][0]}:{spk}', 'category_speaker'
    return '', ''


def build():
    U = AR.unified()
    global IDS
    IDS = AR._load('ids')
    items = shards.read_shards(os.path.join(DATA, 'items'))
    subs = {s['sub_id']: s for s in shards.read_shards(os.path.join(DATA, 'subcategories'))}
    overlap = {r['key']: r for r in shards.read_shards(os.path.join(DATA, 'overlap_items'))}
    lang_ov, dup_ov = read_overrides()
    piece_ov = read_piece_overrides()
    refiled = {}                          # item key -> its row of data/refiled.json
    unknown_items = set(piece_ov) - {it['key'] for it in items}
    if unknown_items:
        raise ValueError(f'overrides/pieces.json: no item {sorted(unknown_items)}')
    r2dir = os.path.join(DATA, 'r2')
    r2 = {r['key']: r for r in shards.read_shards(r2dir)} if os.path.exists(os.path.join(r2dir, 'manifest.json')) else {}
    subject_rows = shards.read_shards(os.path.join(UDATA, 'subjects'))
    known = {r['sid'] for r in subject_rows}
    parent_sid = {r['sid']: r['parent_sid'] for r in subject_rows}
    piece_alias = {}
    piece_rows = shards.read_shards(os.path.join(UDATA, 'pieces'))
    for p in piece_rows:
        for a in p.get('alias_sids') or []:
            piece_alias[a] = p['sid']
    sections = AR.section_index(subject_rows)
    works = {w['id']: w for w in read_json(os.path.join(UDATA, 'vocab', 'works.json'))['works']}
    amap = load_map(known, subs)
    for c in {c for it in items for c in it['categories']}:
        if c not in amap['categories']:
            raise SystemExit(f'archive_map.json: category {c!r} has no entry')

    # unified: each rid's tier-A cluster; each speaker's spoken languages; each rid's spoken_lang
    cluster_of = {}
    for c in shards.read_shards(os.path.join(UDATA, 'clusters')):
        if c['tier'] == 'A':
            for r in c['member_rids']:
                cluster_of[r] = c['cluster_id']
    rec_lang, spk_langs, rec_spk = {}, collections.defaultdict(collections.Counter), {}
    for r in shards.read_shards(os.path.join(UDATA, 'recordings')):
        rec_spk[r['rid']] = r.get('speaker_id')
        if r.get('spoken_lang'):
            rec_lang[r['rid']] = r['spoken_lang']
            if r.get('speaker_id') is not None:
                spk_langs[r['speaker_id']][r['spoken_lang']] += 1
    spk_lang = {}
    for s, cnt in spk_langs.items():
        lang, n = cnt.most_common(1)[0]
        tot = sum(cnt.values())
        if tot >= LANG_MIN_ROWS and n / tot >= LANG_MIN_SHARE:
            spk_lang[s] = lang

    # ---- subjects of each subcategory, once
    sub_sids, sub_method = {}, {}
    for sid_, s in subs.items():
        cat = amap['categories'][s['categories'][0]]
        hand = amap['subcategories'].get(str(sid_))
        if hand is not None:
            sub_sids[sid_], sub_method[sid_] = list(hand['sids']), 'subcategory_map'
        else:
            got = AR.subcategory_sids(s['name'], cat, known, sections, piece_alias)
            sub_sids[sid_], sub_method[sid_] = got, ('subcategory_rule' if got else '')

    with open(os.path.join(UDATA, 'vocab', 'hemshechim.json'), encoding='utf-8') as f:
        hem_vocab = json.load(f)
    HEMSHECH_WORKS = {h['work'] for h in hem_vocab['hemshechim']}
    # every name a title or description gives where the site credits a speaker (title_speaker_spans), so a bare
    # surname is matched only when no text credits that surname with another first name (archive_rules.SpeakerNames);
    # a name the text is about ('סיפורים מהרב יוסף אליהו דייטש זצל') is not a speaker the surname could mean
    name_corpus = {n for it in items for t in (it['title_he'], it['description'])
                   for n, end in AR.title_speaker_spans(t) if end}
    speaker_rows = list(shards.read_shards(os.path.join(UDATA, 'speakers')))
    spk_names = AR.SpeakerNames(speaker_rows, name_corpus, AR.guest_speakers(
        speaker_rows, shards.read_shards(os.path.join(MONO, 'ytchassidus', 'data', 'new_speakers'))))
    # an English name in a title (text_name_en, 2026-12-21): the channel's English name rule, ytchassidus/scripts/rules.py
    # (its variants know the site's own Latin spellings: 'Rabbi Yosef klyan'); a channel teacher unified has a row for
    # is that row (source_ids ytchassidus:<n>)
    en_rules = AR.ytchassidus_rules()
    en_variants = en_rules.speaker_variants(speaker_rows)
    yt_new = {int(x.split(':', 1)[1]): r['speaker_id'] for r in speaker_rows
              for x in r.get('source_ids') or [] if x.startswith('ytchassidus:')}

    def channel_id(person):
        """A person of en_rules ('u', speaker id) / ('n', the channel's teacher) as a unified speaker, or None (held)."""
        return person[1] if person[0] == 'u' else yt_new.get(person[1])
    # dibur_*_speaker: of several pieces that fit a ד"ה equally, the one the speaker's own recordings are on
    speaker_pieces = collections.defaultdict(collections.Counter)
    for r in shards.read_shards(os.path.join(UDATA, 'recordings')):
        if r.get('piece_sid') and r.get('speaker_id') is not None:
            speaker_pieces[r['speaker_id']][r['piece_sid']] += 1
    PL = archive_place.Placer(U, subject_rows, piece_rows, known, parent_sid, hem_vocab, speaker_pieces)
    rows, gaps, review = [], collections.Counter(), []
    stats = collections.Counter()
    for it in sorted(items, key=lambda r: r['key']):
        sm = {}

        def add(s, method):
            if s not in known:
                gaps[s] += 1
                return
            if s.split(':', 1)[0] in PREFIX_FACET and s not in sm:
                sm[s] = method
        for c in it['categories']:
            for s in amap['categories'][c]['sids']:
                add(s, 'category_map')
        for sb in it['subcategory_ids']:
            for s in sub_sids.get(sb, []):
                add(s, sub_method[sb])
        hand_item = amap['items'].get(str(it['key']), {})
        for s in hand_item.get('drop', []):    # a sid the category or subcategory gives this item wrongly (item_map)
            sm.pop(s, None)
        for s in hand_item.get('sids', []):
            add(s, 'item_map')
        # a category whose titles are dates (archive_map.json `title_day`: Hayom Yom): the title's days and their months
        # replace the month the subcategory gave, which is often the wrong one (archive_rules.title_days)
        if any(amap['categories'][c].get('title_day') for c in it['categories']):
            days = AR.title_days(it['title_he'])
            if days:
                for s0 in [x for x in sm if x.startswith('cal:') and sm[x] != 'item_map']:
                    del sm[s0]
                for mo, d in days:
                    add(U.v.cal_month(mo), 'title_day')
                    add(U.v.cal_day(mo, d), 'title_day')
            stats['title_day_' + ('day' if days else 'none')] += 1
        # the area: a hand-made group of the category's subcategories (archive_map.json categories[c].areas)
        area, area_method = '', ''
        if hand_item.get('area'):
            area, area_method = hand_item['area'], 'item_map'
        elif it['subcategory_ids'] and amap['subcategories'].get(str(it['subcategory_ids'][0]), {}).get('area'):
            area, area_method = amap['subcategories'][str(it['subcategory_ids'][0])]['area'], 'subcategory_map'
        stats['area_' + (area_method or 'none')] += 1
        # title fallback: a facet the taxonomy left empty (a section only of the item's own work, or with no work)
        have = {PREFIX_FACET[s.split(':', 1)[0]] for s in sm}
        own_works = {s[5:] for s in sm if s.startswith('work:')}
        tsids = AR.title_sids(it['title_he'])
        tw = {x[5:] for x in tsids if x.startswith('work:')}
        if own_works and tw and not any(U.A.same(a, b) for a in tw for b in own_works):
            review.append(('title_work_differs', it['key'], f'title names {",".join(sorted(tw))}; the site files it '
                           f'under {",".join(sorted(own_works))}', []))
        for s in tsids:
            f = PREFIX_FACET[s.split(':', 1)[0]]
            if f in have and f != 'section':
                continue
            if f == 'section':
                w = s[4:].rsplit(':', 1)[0]
                if 'section' in have or (own_works and w not in own_works and not any(x.startswith(w + '/') or w.startswith(x + '/') for x in own_works)):
                    continue
            if f == 'work' and own_works:
                continue
            add(s, 'title_classifier')
        # a named part of a work the title names (unified works.json `title_sections`, the rule unified's sections.py
        # `title` applies to HM titles: Or HaTorah 'שיר השירים', 'במדבר', 'פסח', 'ענינים'), for a row with no section of
        # that work (title_section; 2026-12-18, series site data gap 2)
        for w in [x[5:] for x in sorted(sm) if x.startswith('work:')]:
            ts = works.get(w, {}).get('title_sections')
            if ts and not any(x.startswith(f'sec:{w}:') for x in sm) and not (
                    w == 'derech_mitzvosecha' and 'section' in piece_ov.get(it['key'], {})):       # its transcript says
                nt = ' ' + U.N.norm(it['title_he']) + ' '
                for phrase, slug in sorted(ts.items(), key=lambda kv: (-len(kv[0]), kv[0])):
                    if ' ' + U.N.norm(phrase) + ' ' in nt:
                        add(f'sec:{w}:{slug}', 'title_section')
                        break
        # words the title states (archive_rules, 2026-12-21): memories are stories; 'שיעור ב<topic>' is the class's topic
        if not any(x.startswith('genre:') for x in sm):
            for s0 in AR.memory_words(it['title_he']):
                add(s0, 'title_genre_word')
        for s0 in AR.class_on_topics(it['title_he']):     # also beside a topic the taxonomy gave: the title says it
            add(s0, 'title_topic_class_on')
        # the maamar (archive_place.py): the hemshech maamar by unified's hemshech rule; else a Likkutei Sichos sicha by
        # its volume and number; else the dibur of the subcategory or title within the section (Torah Or, Likkutei
        # Torah) or the Rebbe's year (a maamarim category). The item's own piece, where the taxonomy gave one, stays.
        cur = lambda pre: sorted(x for x in sm if x.startswith(pre))  # noqa: E731
        hem = PL.hemshech(it['title_he'], cur('work:'))
        if hem and hem[1]:
            for s0, m0 in PL.hemshech_sids(hem[0], hem[1]):
                if not (s0.startswith('piece:') and cur('piece:')):
                    add(s0, m0)
        if not cur('piece:'):
            if 'work:likkutei_sichos' in sm:
                for s0, m0 in PL.ls_sicha(it['title_he'], cur('parsha:')):
                    add(s0, m0)
            elif any(amap['categories'][c].get('maamarim') for c in it['categories']) or \
                    any(x[5:] in archive_place.DIBUR_WORKS for x in cur('work:')):
                sub_name = subs[it['subcategory_ids'][0]]['name'] if it['subcategory_ids'] else ''
                got, drop = PL.dibur(it['key'], it['title_he'], sub_name, cur('work:'), cur('sec:'), cur('rebbe:'),
                                     cur('year:'), speaker=it['unified_speaker_id'])
                for s0 in drop:     # dibur_title_other_section: the piece's section replaces the site's
                    sm.pop(s0, None)
                    stats['dibur_other_section_dropped'] += 1
                for s0, m0 in got:
                    add(s0, m0)
        # 2026-12-24: the maamar the transcript reads, over the one the site's words name (overrides/pieces.json)
        pov = piece_ov.get(it['key'])
        if pov:
            refiled[it['key']] = refile(it['key'], it['title_he'], pov, sm, known,
                                        PL.by_hand(it['key'], pov) if pov.get('piece') else None)
        # a maamarim category (archive_map.json `genre`): its genre, where neither the taxonomy nor a hand entry gave one
        if not cur('genre:'):
            for c in it['categories']:
                g = amap['categories'][c].get('genre')
                if g:
                    add(g, 'category_genre')
        # ancestors in unified's subject tree, as unified fills them (fills `section_parent`, `piece_work`): a piece's
        # nearest section, and the works and rebbe above a piece or section. Never a section's own parent section:
        # unified tags the most specific section only, and the pages count a parent section through its children.
        for s0 in [x for x in sm if x.startswith(('piece:', 'sec:'))]:
            p, seen, sec_ok = parent_sid.get(s0), set(), s0.startswith('piece:')
            while p and p not in seen:
                seen.add(p)
                if p.startswith('sec:'):
                    if sec_ok and not any(x.startswith('sec:') and parent_sid.get(x) == p for x in sm):
                        add(p, 'subject_parent')
                    sec_ok = False
                else:
                    add(p, 'subject_parent')
                p = parent_sid.get(p)
        AR.file_under_author(sm)
        # derived from the works: parents, the author, the genre
        for s in [x for x in sm if x.startswith('work:')]:
            p = works.get(s[5:], {}).get('parent')
            while p:
                add(f'work:{p}', 'work_parent')
                p = works.get(p, {}).get('parent')
        leaves = [s[5:] for s in sm if s.startswith('work:') and not any(o != s and o.startswith(s + '/') for o in sm)]
        if not any(s.startswith('rebbe:') for s in sm):
            for w in leaves:
                x, r = w, None
                while x and not r:
                    r = works.get(x, {}).get('rebbe')
                    x = works.get(x, {}).get('parent')
                if r:
                    add(f'rebbe:{r}', 'work_rebbe')
        if not any(s.startswith('genre:') for s in sm):
            for w in leaves:
                x, g = w, None
                while x and not g:
                    g = works.get(x, {}).get('genre')
                    x = works.get(x, {}).get('parent')
                if g:
                    add(f'genre:{g}', 'work_genre')
        fac = {f: [] for f in FACETS}
        for s in sm:
            fac[PREFIX_FACET[s.split(':', 1)[0]]].append(s)
        fac['piece'] = fac['piece'][:1]
        sm = {s: m for s, m in sm.items() if s in sum(fac.values(), [])}
        pmethod = sm[fac['piece'][0]] if fac['piece'] else ''
        stats['piece_' + (pmethod or 'none')] += 1
        top = min((METHOD_RANK.index(m) for m in sm.values()), default=None)
        smethod = METHOD_RANK[top] if top is not None else ''
        stats['subject_' + (smethod or 'none')] += 1

        # dates: a Gregorian date in the description, else a Hebrew date or year (> 5752) in the title or description
        rec_date = rec_cal = None
        taught = prec = dmethod = None
        g, gm = AR.gregorian_date(it['description'], it['added'])
        if g:
            y, m, d = AR.hebrew_of(datetime.date.fromisoformat(g))
            rec_date, taught, rec_cal, prec, dmethod = g, y, U.D.cal_sid(m, d), 'day', gm
        else:
            for src, text in (('title', it['title_he']), ('desc', it['description'])):
                y, m, d = AR.hebrew_date(text, it['added'])
                if y:
                    taught = y
                    dmethod = f'{src}_bare_year' if m == 'bare' else f'{src}_hebrew_{"date" if m else "year"}'
                    prec = 'day' if m and m != 'bare' else 'hebrew_year'
                    if m and m != 'bare':
                        rec_date = U.D.to_gregorian(y, m, d).isoformat()
                        rec_cal = U.D.cal_sid(m, d)
                    break
            if not taught:
                y = AR.shnas_year(it['title_he'], it['added'])
                if y:
                    taught, dmethod, prec = y, 'title_shnas_year', 'hebrew_year'
            # a farbrengen's year in two letters ('סט', 'שע'; farbrengen replan item 5), title then description
            if not taught and 'genre:farbrengen' in fac['genre']:
                for src, text in (('title', it['title_he']), ('desc', it['description'])):
                    y = AR.short_year(text, it['added'])
                    if y:
                        taught, dmethod, prec = y, f'{src}_short_year', 'hebrew_year'
                        break
        stats['date_' + (dmethod or 'none')] += 1
        # a farbrengen is its own text: its year (the `year` facet, as unified gives every HM farbrengen the year it was
        # held) is its class year. Added only where the site's taxonomy gave the row no year (farbrengen_class_year).
        if 'genre:farbrengen' in fac['genre'] and taught and not fac['year'] and f'year:{taught}' in known:
            fac['year'] = [f'year:{taught}']
            sm[f'year:{taught}'] = 'farbrengen_class_year'

        # language
        lw = AR.language_word(it['title_he'] + ' ' + it['description'])
        ov = overlap.get(it['key'])
        lang = lmethod = None
        if lw:
            lang, lmethod = lw, 'text_language_word'
        elif ov and ov['method'] in CLUSTER_METHODS and any(r in rec_lang for r in ov['rids']):
            lang, lmethod = next(rec_lang[r] for r in ov['rids'] if r in rec_lang), 'archive_match'
        elif it['unified_speaker_id'] in spk_lang:
            lang, lmethod = spk_lang[it['unified_speaker_id']], 'speaker_majority'
        if it['key'] in lang_ov:            # data/overrides/spoken_lang.json: a listen or the owner, over every rule
            lang, lmethod = lang_ov[it['key']]
        stats['lang_' + (lmethod or 'none')] += 1

        # same recording in the archive
        same_rid = same_method = same_tier = None
        same_rids = []
        if ov and ov['method'] in CLUSTER_METHODS + PROBABLE_METHODS:
            same_rids = sorted(set(ov['rids'] + ov['hm_rids']))
            same_method = ov['method']
            same_tier = 'A' if ov['method'] in CLUSTER_METHODS else 'B'
            cands = ov['rids'] or ov['hm_rids']
            inc = [r for r in cands if r in cluster_of]
            same_rid = (inc or sorted(cands))[0]
            # a size match is a band of file sizes, not the audio: when both sides name a speaker and they differ, it is
            # a collision far more often than a misattribution (R' Sholom Ber Levin's halacha classes matched R' Chaim
            # Shalom Deitsch's Tanya classes). Recorded and reviewed as tier B, not clustered.
            if ov['method'] == 'size_otzer_A' and it['unified_speaker_id'] is not None and \
                    rec_spk.get(same_rid) is not None and rec_spk[same_rid] != it['unified_speaker_id']:
                same_tier = 'B'
                stats['demoted_speaker_differs'] += 1
                review.append(('probable_same', it['key'], f'size_otzer_A but the archive recording is speaker '
                               f'{rec_spk[same_rid]}, this item {it["unified_speaker_id"]}: not clustered', same_rids))
            elif same_tier == 'B' and (dup_ov.get(it['key']) or {}).get('rid') is None:     # else settled below
                review.append(('probable_same', it['key'], f'{ov["method"]}: the archive probably has it; not clustered',
                               same_rids))
            elif ov['method'] == 'audio_hm' and len({cluster_of.get(r, r) for r in ov['rids']}) > 1:
                review.append(('hm_copies_unclustered', it['key'],
                               'the HM pass found this item in several HM recordings that unified does not cluster',
                               same_rids))
        stats['same_' + (same_method or 'none')] += 1

        # audio: the R2 copy's current URL, read from data/r2/ (its public_url) and nothing else: the bucket layout
        # can change (objects moved to readable folders) and a rebuild picks the new URL up. No URL until the copy is ok.
        e = r2.get(it['key'])
        q = AR.quality(it, e['status'] if e else None,
                       short_ok=any(amap['categories'][c].get('short_ok') for c in it['categories']))
        dup = dup_ov.get(it['key'])
        if dup:     # data/overrides/duplicates.json, transcript_duplicates.json: the same class as another item or an archive recording
            if dup['rid'] is not None:
                same_rid, same_rids, same_method, same_tier = dup['rid'], [dup['rid']], dup['method'], 'A'
            else:
                q = q + ['duplicate']
            review.append(('duplicate_override', it['key'], f'{dup["method"]}: {dup["reason"]}',
                           [dup['rid']] if dup['rid'] is not None else []))
        if e and e['status'] == 'ok' and e['public_url']:
            url, umethod, astatus, abytes = e['public_url'], 'r2_upload', 'ok', e['bytes']
        elif e and e['status'] in ('lost', 'failed'):
            url, umethod, astatus, abytes = '', '', e['status'], None
        elif 'no_audio' in q:
            url, umethod, astatus, abytes = '', '', 'lost', None
        else:
            url, umethod, abytes = '', '', None
            astatus = e['status'] if e else 'pending'
        stats['audio_' + astatus] += 1
        for f in q:
            stats['quality_' + f] += 1
            review.append((f'quality_{f}', it['key'], it['title_he'][:120], []))
        if it.get('list_speaker_differs'):
            review.append(('speaker_list_differs', it['key'], f'site list says {",".join(it["teacher_lists"])}; '
                           f'text names speaker {it["unified_speaker_id"]}', []))
        if len(it.get('speaker_text_ids') or []) >= 2:
            review.append(('speaker_several', it['key'], 'the text names speakers '
                           + ','.join(map(str, it['speaker_text_ids'])), []))

        # a speaker-less row whose title (else description) names one person after 'הרב' (farbrengen replan item 4;
        # from 2026-12-18 every speaker-less row, not only farbrengens): the name as text (`speaker_title`), and the
        # archive's speaker where the name is obviously one speaker's (archive_rules.SpeakerNames: the same spelling,
        # another spelling, a short first name, a hand map); two or more names, or a name two speakers fit, stay
        # speaker-less (review). Outside farbrengens a name counts only where the site credits the speaker (at the end
        # of the title, or before a dash: title_speaker_spans), not a name the class is about.
        spk_title = spk_title_m = ''
        fbr = 'genre:farbrengen' in fac['genre']
        # a row whose speaker came from the site's teacher list (or from a name in the description) while its own title
        # credits one other speaker the name rule knows ('... הרב ווכטר' on R' Deitsch's list): the title wins (owner,
        # 2026-12-18; 14 rows). Only the title, where the site writes the credit, and only one name: a description that
        # lists two rabbis (a farbrengen's speakers) moves nothing. From 2026-12-22 also the description of a row that has
        # only the list, where the title credits nobody and the description credits one ('הרב נחום גרינוואלד אידיש').
        if it['unified_speaker_id'] is not None and it['speaker_method'] in ('site_teacher_list', 'text_name'):
            names = [n for n, end in AR.title_speaker_spans(it['title_he']) if end]
            if not names and it['speaker_method'] == 'site_teacher_list':
                names = [n for n, _ in AR.title_speaker_spans(it['description'])]
            if len(names) == 1:
                sid_, how, _c, _w = spk_names.match(names[0])
                if sid_ is not None and sid_ != it['unified_speaker_id']:
                    review.append(('speaker_title_over_list', it['key'], f'{names[0]} -> speaker {sid_} ({how}); was '
                                   f'{it["unified_speaker_id"]} ({it["speaker_method"]})', []))
                    it = dict(it, unified_speaker_id=sid_, speaker_method=how)
                    spk_title, spk_title_m = names[0], how
                    stats['speaker_title_over_list'] += 1
        if it['unified_speaker_id'] is None:
            if fbr:
                names = AR.title_speaker(it['title_he']) or AR.title_speaker(it['description'])
            else:
                names = [n for n, end in AR.title_speaker_spans(it['title_he']) if end] or \
                    [n for n, end in AR.title_speaker_spans(it['description']) if end]
            why, cands = '', []
            if len(names) == 1:
                spk_title, spk_title_m = names[0], 'title_speaker'
                sid_, how, cands, why = spk_names.match(names[0])
                if sid_ is not None:        # the archive's speaker
                    it = dict(it, unified_speaker_id=sid_, speaker_method=how)
                    spk_title_m = how
                stats['speaker_title_how_' + (how or why)] += 1
            if spk_title_m in NEW_NAME_METHODS or (spk_title_m not in ('', 'title_speaker') and not fbr):
                review.append(('speaker_name_match', it['key'], f'{spk_title} -> speaker {it["unified_speaker_id"]} '
                               f'({spk_title_m})', []))
            elif why in ('several', 'first_name_longer', 'first_name_differs', 'surname_elsewhere'):
                review.append(('speaker_name_ambiguous', it['key'], f'{spk_title}: {why} '
                               + ','.join(map(str, cands)), []))
            elif fbr or names:
                review.append(('speaker_title' if len(names) == 1 else 'speaker_title_several' if names else
                               'speaker_title_none', it['key'], (' / '.join(names) + (
                                   f' -> speaker {it["unified_speaker_id"]} ({spk_title_m})'
                                   if spk_title_m != 'title_speaker' else ' (no archive speaker: speaker_name)'
                                   if names else '')) or it['title_he'][:120], []))
            if fbr or names:
                stats['speaker_title_' + str(min(len(names), 2))] += 1
        # no Hebrew name: one English name in the title (Farbrengen 19 Kislev, Rabbi Yosef klyan 5781), the only person
        # the English names find, and no Hebrew name in the title
        if it['unified_speaker_id'] is None and not spk_title and re.search('[A-Za-z]', it['title_he']):
            _texts, ms = en_rules.matches(it['title_he'], en_variants)
            named = sorted({m[3] for m in ms})
            person = named[0] if len(named) == 1 and all(m[0] == 'en' for m in ms) else None
            sid_ = channel_id(person) if person else None
            if sid_ is not None:
                it = dict(it, unified_speaker_id=sid_, speaker_method='text_name_en')
                review.append(('speaker_name_match', it['key'], f'English name in the title -> speaker {sid_} '
                               '(text_name_en)', []))
            stats['speaker_text_name_en_' + ('match' if sid_ is not None else 'none' if not named else 'unclear')] += 1
        # the channel's own name rule (ytchassidus/scripts/rules.py; the same publisher and titles), 2026-12-30: one person
        # its spellings find in a title that has credited nobody above, and a joint title's speakers, the first as the
        # row's and the others as its co-speakers
        several = [channel_id(p) for p in en_rules.several_from_text(it['title_he'], en_variants)]
        several = several if None not in several else []
        if it['unified_speaker_id'] is None and several:
            it = dict(it, unified_speaker_id=several[0], speaker_method='title_first_of_several')
            stats['speaker_title_first_of_several'] += 1
        elif it['unified_speaker_id'] is None and not spk_title:
            person, _named = en_rules.person_from_text(it['title_he'], en_variants)
            if person and channel_id(person) is not None:
                it = dict(it, unified_speaker_id=channel_id(person), speaker_method='text_name_channel')
                stats['speaker_text_name_channel'] += 1
        co = [s for s in several if s != it['unified_speaker_id']] if it['unified_speaker_id'] in several and \
            it['speaker_method'] in ('title_first_of_several', 'text_name') else []
        skey, smeth = series_key_of(it, subs)
        part = AR.chelek_part(it['title_he'])     # a dash-suffix part is added below, per series (title_dash_run)
        if 'work:likkutei_sichos' in fac['work']:
            vol, _n, lpart = AR.ls_title(it['title_he'])
            if vol:                                 # 'לקוטי שיחות חלק טו ... שיחה ג': חלק טו is the volume, not a part
                part = lpart                        # only a second 'חלק <n>' is the class's part (ls_title)
        rows.append({
            'key': it['key'], 'kind': it['kind'], 'id': it['id'], 'unified_speaker_id': it['unified_speaker_id'],
            'speaker_method': it['speaker_method'], 'co_speakers': co, 'speaker_title': spk_title, 'speaker_title_method': spk_title_m,
            # the speaker's name where it names no archive speaker (farbrengen site data gap 2): so far only a title's
            'speaker_name': spk_title if spk_title_m == 'title_speaker' else '',
            'speaker_name_method': 'title_speaker' if spk_title_m == 'title_speaker' else '', **fac, 'subject_methods': sm, 'subject_method': smethod,
            'piece_method': pmethod, 'hemshech_key': hem[0] if hem else '',
            'hemshech_maamar': (hem[1] or '') if hem else '', 'hemshech_method': hem[2] if hem else '',
            'hemshech_matched': hem[3] if hem else '',
            'area': area, 'area_method': area_method,
            'series_key': skey, 'series_method': smeth, 'series_pos': None, 'part_no': part,
            'part_no_method': 'title_chelek' if part else '',
            'taught_year': taught, 'recorded_date': rec_date, 'recorded_cal': rec_cal, 'date_precision': prec,
            'date_method': dmethod or '', 'date_ceiling': it['added'] or None,
            'date_ceiling_method': 'site_added' if it['added'] else '',
            'spoken_lang': lang, 'spoken_lang_method': lmethod or '', 'duration_s': it['duration_s'] or None,
            'quality': q, 'audio_status': astatus, 'audio_url_method': umethod,
            'audio_bytes': abytes, 'same_as_rid': same_rid, 'same_as_rids': same_rids,
            'same_as_method': same_method or '', 'same_as_tier': same_tier or '', 'main_method': '',
            'pass_key': '', 'pass_year': None, 'pass_pos': None, 'pass_method': '', 'pass_work': '', 'pass_cycle': '',
            'pass_course': None, 'pass_name': '', 'pass_name_en': '', 'course': None, 'course_key': '',
            'course_method': '', 'course_join': '', 'course_name': '', 'event_key': '', 'event_method': '',
        })
        if not sm:
            review.append(('no_subject', it['key'], it['title_he'][:120], []))
        # a maamar of a hemshech: the archive places HM and otzer rows on the hemshech's maamar list
        # (unified hemshech_maamarim); these items are not placed yet
        if set(fac['work']) & HEMSHECH_WORKS and not (hem and hem[1]):
            review.append(('hemshech_unplaced', it['key'], ','.join(sorted(set(fac['work']) & HEMSHECH_WORKS)), []))
        if hem:
            stats[f'hemshech_{hem[0]}_{hem[2]}'] += 1

    # minted pieces take the wording most of their items give (archive_place.canonical_sids)
    ren = PL.canonical_sids()
    for r in rows:
        if any(p in ren for p in r['piece']):
            r['piece'] = [ren.get(p, p) for p in r['piece']]
            r['subject_methods'] = {ren.get(k, k): v for k, v in r['subject_methods'].items()}
    stats['pieces_renamed'] = len(ren)

    # ---- series: members in upload order (added, then id); the part number breaks no tie (it restarts per class)
    by_item = {it['key']: it for it in items}
    title = {it['key']: it['title_he'] for it in items}
    groups = collections.defaultdict(list)
    for r in rows:
        if r['series_key']:
            groups[r['series_key']].append(r)
    # a category-level series (the site gave no subcategory) splits off each numbered run of RUN_MIN_ROWS or more titles
    # ('גנזים באנגלית - 1' ... '- 34'): the run stands in for the subcategory the site did not make (title_numbered_run)
    run_stem = {}
    for skey in [k for k in groups if k.startswith('cat:')]:
        runs = AR.dash_runs([title[r['key']] for r in groups[skey]], min_rows=RUN_MIN_ROWS)
        if not runs:
            continue
        cat, spk = skey.split(':')[1], skey.split(':')[2]
        keep = []
        for r in groups[skey]:
            stem, _ = AR.dash_part(title[r['key']])
            if stem in runs:
                nk = f'run:{IDS.hash_key("chasidut-run|" + cat + "|" + stem)}:{spk}'
                r['series_key'], r['series_method'] = nk, 'title_numbered_run'
                groups[nk].append(r)
                run_stem[nk] = stem
            else:
                keep.append(r)
        if keep:
            groups[skey] = keep
        else:
            del groups[skey]
    # part numbers from a trailing '- <n>' where the speaker has a run of them (title_dash_run), when 'חלק n' gave none:
    # by speaker, not by series, because the site files the parts of one class under different subcategories
    # ('הלכות קריאת שמע – א' under הלכות שונות, '– ג' on under הלכות תפילה). Rows with no speaker: by series.
    pool = collections.defaultdict(list)
    for skey, mem in groups.items():
        for r in mem:
            pool[r['unified_speaker_id'] if r['unified_speaker_id'] is not None else skey].append(r)
    for mem in pool.values():
        runs = AR.dash_runs([title[r['key']] for r in mem], min_rows=2)
        for r in mem:
            stem, n = AR.dash_part(title[r['key']])
            if r['part_no'] is None and stem in runs:
                r['part_no'], r['part_no_method'] = n, 'title_dash_run'
    series = []
    sec_ord = {r['sid']: r['ord'] for r in subject_rows if r['facet'] == 'section' and r.get('level') == 'maamar'
               and r.get('ord') is not None}
    for skey, mem in groups.items():
        by_part = skey.startswith('run:') and len({r['part_no'] for r in mem}) == len(mem) and None not in {r['part_no'] for r in mem}
        # a series on a hemshech (most rows placed on its maamarim): the hemshech's order, as unified orders HM series
        # (section_ord): the maamar section's ord, then the part ('חלק אחרון', no number, last in its maamar), then
        # the class date; rows on no maamar after them in upload order
        by_sec = sum(1 for r in mem if r['hemshech_maamar']) * 2 > len(mem)
        if by_sec:
            def mord(r):
                o = [sec_ord[x] for x in r['section'] if x in sec_ord]
                return min(o) if o else 10 ** 6
            # a maamar taught twice in the series (a part number repeats on it and its rows state two class years
            # or more: R' Yoel Kahn's ושבתה, 5773 parts א-ו and 5778 א-ב) is ordered run by run, a run being the class
            # year (`taught_year`; none last), then part (hemshechim site data gap 2, 2026-12-18)
            parts, years = collections.defaultdict(list), collections.defaultdict(set)
            for r in mem:
                if r['part_no'] is not None:
                    parts[mord(r)].append(r['part_no'])
                if r['taught_year']:
                    years[mord(r)].add(r['taught_year'])
            # two runs: a part repeats and the rows state two class years or more (Gopin's ואברהם זקן repeats part ב
            # because כי ידעתיו is filed on it, with one year stated: one run, left in part order)
            rerun = {m for m, ps in parts.items() if len(ps) != len(set(ps)) and len(years[m]) >= 2}
            stats['series_rerun_maamarim'] += len(rerun - {10 ** 6})

            def sk(r):
                m = mord(r)
                run = (r['taught_year'] or 10 ** 6) if m in rerun else 0
                return (m, run, r['part_no'] if r['part_no'] is not None else 10 ** 6,
                        r['recorded_date'] or by_item[r['key']]['added'] or '', r['key'])
            mem.sort(key=sk)
        elif by_part:
            mem.sort(key=lambda r: (r['part_no'], by_item[r['key']]['added'] or '', r['id']))
        else:
            mem.sort(key=lambda r: (by_item[r['key']]['added'] or '', r['id'], r['key']))
        for i, r in enumerate(mem, 1):
            r['series_pos'] = i
        kind, ref, spk = skey.split(':')
        first = by_item[mem[0]['key']]
        cat = first['categories'][0] if first['categories'] else ''
        sub = subs.get(int(ref)) if kind == 'sub' else None
        # a few items refiled by their transcripts (a tenth at most) do not change what the site's series is on
        say = [r for r in mem if r['key'] not in refiled]
        say = say if 10 * (len(mem) - len(say)) <= len(mem) else mem
        sids = sorted(set.intersection(*[set(s for f in FACETS for s in r[f]) for r in say]))
        if kind == 'run':
            name, nmethod, sub_name = f'{cat} / {run_stem[skey]}', 'title_numbered_run', run_stem[skey]
        elif sub:
            name, nmethod, sub_name = f'{cat} / {AR.clean_label(sub["name"])}', 'site_category_subcategory', sub['name']
        else:
            name, nmethod, sub_name = cat, 'site_category', ''
        adds = sorted(by_item[r['key']]['added'] for r in mem if by_item[r['key']]['added'])
        series.append({
            'key': IDS.hash_key('chasidut-series|' + skey),
            'series_key': skey, 'name': name, 'name_method': nmethod,
            'category': cat, 'sub_id': sub['sub_id'] if sub else None, 'sub_name': sub_name,
            'sub_label': AR.clean_label(sub_name) if sub_name else '',
            'speaker_id': int(spk) or None, 'sids': sids, 'members': len(mem),
            'hours': round(sum(by_item[r['key']]['hours'] or 0 for r in mem), 1),
            'first_added': adds[0] if adds else '', 'last_added': adds[-1] if adds else '',
            'order_method': 'section_ord' if by_sec else 'title_part' if by_part else 'upload_order',
            **shape_of(amap, cat, sub['sub_id'] if sub else None, spk),
            # the most specific work every member has (a Tanya chapter series: its part, not work:tanya)
            'work': deepest_work(sids), 'work_method': 'members_all' if deepest_work(sids) else '',
            **series_lang(mem, stats),
        })
    series.sort(key=lambda s: s['key'])
    assert len({s['key'] for s in series}) == len(series), 'series key collision'
    apply_audio_lang(rows, series, 'cn', stats)      # the audio's language, last: it wins over the rules above
    # one person's spellings of an unmatched name show as one (archive_rules.group_names): `speaker_name` the name to
    # show, `speaker_title` the row's own spelling; method title_name_grouped where the two differ
    name_rows = collections.Counter(r['speaker_name'] for r in rows if r['speaker_name'])
    shown = AR.group_names(name_rows, spk_names)
    for r in rows:
        if r['speaker_name'] and shown.get(r['speaker_name'], r['speaker_name']) != r['speaker_name']:
            r['speaker_name'], r['speaker_name_method'] = shown[r['speaker_name']], 'title_name_grouped'
    passes_and_events(rows, subject_rows, stats,
                      {it['key']: it['subcategory_ids'][0] for it in items if it['subcategory_ids']})
    courses_of(rows, subject_rows, list(shards.read_shards(os.path.join(UDATA, 'courses'))), stats,
               {m['sid']: m['label_he'] for m in PL.minted_rows()})
    # a class pair the audio check confirmed (event_audio.py HAND_PAIRS): a tier-A copy, method `class_audio`
    for k, (src, t, _v, _x) in sorted(class_audio('chasidut')[0].items()):
        r = next(r for r in rows if r['key'] == k)
        if src in ('hm', 'otzer') and r['same_as_tier'] != 'A':
            stats['same_' + (r['same_as_method'] or 'none')] -= 1
            stats['same_class_audio'] += 1
            r.update({'same_as_rid': t[0], 'same_as_rids': t, 'same_as_method': 'class_audio', 'same_as_tier': 'A'})
            review.append(('class_audio', k, f'the same class as {src} {",".join(map(str, t))}, by the audio', t))
    ev_summary = event_parts(rows, review, stats)
    rv = [dict(zip(REVIEW_COLS, (IDS.hash_key(f'{k}|{ik}'), k, ik, d, rids))) for k, ik, d, rids in review]
    rv.sort(key=lambda r: r['key'])
    assert len({r['key'] for r in rv}) == len(rv)

    for r in rows:
        assert list(r) == COLS, list(r)
    shards.write_shards(os.path.join(DATA, 'archive_ids'), rows, 'key', shard_rows=200, built_by=BY)
    shards.write_shards(os.path.join(DATA, 'series'), series, 'key', shard_rows=200, built_by=BY)
    shards.write_shards(os.path.join(DATA, 'archive_review'), rv, 'key', shard_rows=200, built_by=BY)
    # the items refiled by their transcripts: the maamar and title the site gave, and the right ones (one item a line;
    # not columns of archive_ids, whose longest rows are at the line limit)
    write_refiled(refiled)
    # the pieces these items name that unified does not have (archive_place: dibur_title_new, ls_title)
    minted = PL.minted_rows()
    for m in minted:
        m['key'] = IDS.hash_key('chasidut-piece|' + m['sid'])
    minted.sort(key=lambda m: m['key'])
    assert len({m['key'] for m in minted}) == len(minted), 'piece key collision'
    shards.write_shards(os.path.join(DATA, 'pieces'), [{'key': m.pop('key'), **m} for m in minted], 'key',
                        shard_rows=200, built_by=BY)

    hours = {it['key']: it['hours'] or 0 for it in items}
    sub_counts = collections.Counter(sub_method[s] or 'none' for s in subs)
    sizes = sorted((s['members'] for s in series), reverse=True)
    summary = {
        'built_by': BY,
        'items': len(rows),
        'rule': {
            'subjects': 'category_map (archive_map.json categories) + subcategory_map (hand, by subcategory id) or '
                        'subcategory_rule (archive_rules.subcategory_sids) + title_classifier for facets still empty '
                        '(unified subjects.extract_title) + work_parent / work_rebbe / work_genre (unified works.json) + '
                        'farbrengen_class_year (a farbrengen with no year sid: year:<taught_year>)',
            'clusters': 'overlap_items method size_otzer_A or audio_hm: tier A, joined to the archive recording; '
                        'size_otzer_B, duration_run, audio_hm_unclear: tier B, recorded, not clustered (review)',
            'series': 'the subcategory (else the category) and the speaker; members in upload order. In a '
                      'category-level series a numbered run of 3+ titles (archive_rules.dash_runs) is its own series, '
                      'in part order (title_numbered_run)',
            'parts': "the last 'חלק n' of the title (title_chelek), else a trailing '- n' shared with distinct numbers "
                     'by 2+ titles of the series (title_dash_run)',
            'areas': 'archive_map.json: a hand-made area per subcategory of a category with areas (subcategory_map), '
                     'or per item (item_map)',
            'dates': 'Gregorian date in the description checked by weekday and upload date, else a Hebrew date '
                     'or year > 5752 in the title or description (unified dates.late_dates); `added` is only a ceiling',
            'audio': 'data/r2 public_url when the copy is ok (the only URL source); none while pending, lost or failed',
            'pieces': "archive_place.py: the maamar a subcategory or the title's ד\"ה names, matched to unified's "
                      'pieces within the section (Torah Or, Likkutei Torah) or the Rebbe and year (dibur_subcategory, '
                      'dibur_title; *_variant when only a spelling variant agrees), else one piece of another section '
                      'of the work (dibur_title_other_section), else a new piece in data/pieces (dibur_title_new); '
                      'Or HaTorah within its title_section; Likkutei Sichos by volume, '
                      'parsha and sicha (ls_title); the hemshech maamar by unified hemshech.py (hemshech)',
            'series_order': 'section_ord: a series most of whose rows are on a hemshech maamar, by the maamar '
                            "section's ord, the run (class year) where a maamar's part numbers repeat, part, class date",
        },
        'map': {'categories': len(amap['categories']), 'subcategories_hand': len(amap['subcategories']),
                'items_hand': len(amap['items']),
                'subcategories_by_method': dict(sorted(sub_counts.items()))},
        'subject_method': {k[8:]: v for k, v in sorted(stats.items()) if k.startswith('subject_')},
        'sids_by_method': dict(sorted(collections.Counter(m for r in rows for m in r['subject_methods'].values()).items())),
        'facet_rows': {f: sum(1 for r in rows if r[f]) for f in FACETS},
        'unknown_sids_dropped': dict(gaps.most_common(30)),
        'date_method': {k[5:]: v for k, v in sorted(stats.items()) if k.startswith('date_')},
        'spoken_lang_method': {k[5:]: v for k, v in sorted(stats.items()) if k.startswith('lang_')},
        # after the audio (apply_audio_lang): what the rows carry, and what the audio did
        'spoken_lang_method_final': dict(sorted(collections.Counter(r['spoken_lang_method'] or 'none' for r in rows).items())),
        'spoken_lang_audio': {k[10:]: v for k, v in sorted(stats.items()) if k.startswith('langaudio_')},
        'spoken_lang': dict(sorted(collections.Counter(r['spoken_lang'] or 'none' for r in rows).items())),
        'same_as': {k[5:]: {'items': v, 'hours': round(sum(hours[r['key']] for r in rows
                                                            if (r['same_as_method'] or 'none') == k[5:]), 1)}
                    for k, v in sorted(stats.items()) if k.startswith('same_')},
        'same_as_demoted_speaker_differs': stats['demoted_speaker_differs'],
        'quality': {k[8:]: v for k, v in sorted(stats.items()) if k.startswith('quality_')},
        'audio_status': {k[6:]: v for k, v in sorted(stats.items()) if k.startswith('audio_')},
        'piece_method': dict(sorted(collections.Counter(r['piece_method'] or 'none' for r in rows).items())),
        'pieces_minted': dict(sorted(collections.Counter(m['method'] for m in minted).items())),
        'piece_other_section_dropped': stats['dibur_other_section_dropped'],
        'speaker_name': dict(sorted(collections.Counter(r['speaker_name_method'] or 'none' for r in rows).items())),
        'speaker_names': speaker_name_summary(rows, spk_names),
        'series_rerun_maamarim': stats['series_rerun_maamarim'],
        'hemshech_method': dict(sorted(collections.Counter(r['hemshech_method'] or 'none' for r in rows
                                                           if r['hemshech_key']).items())),
        'part_no_rows': sum(1 for r in rows if r['part_no']),
        'part_no_method': dict(sorted(collections.Counter(r['part_no_method'] or 'none' for r in rows).items())),
        'area': {k[5:]: v for k, v in sorted(stats.items()) if k.startswith('area_')},
        'areas': dict(sorted(collections.Counter(r['area'] for r in rows if r['area']).items())),
        'series': {'count': len(series), 'by_method': dict(collections.Counter(s['name_method'] for s in series)),
                   'by_order': dict(collections.Counter(s['order_method'] for s in series)),
                   'largest': sizes[:5], 'over_400': sum(1 for x in sizes if x > 400),
                   'rows_in_series': sum(1 for r in rows if r['series_key'])},
        'title_day': {k[10:]: v for k, v in sorted(stats.items()) if k.startswith('title_day_')},
        'pass': {'rule': 'a speaker\'s rows of one work in class-date order (recorded_date, else the upload day); a new pass '
                         f'starts when the section falls by more than {AR.PASS_DROP:.0%} of the work\'s sections '
                         '(archive_rules.passes); rows on an upload day that mixes far-apart sections are left out',
                 'method': dict(sorted(collections.Counter(r['pass_method'] or 'none' for r in rows).items())),
                 'passes': len({r['pass_key'] for r in rows if r['pass_key']}),
                 'works': {k[10:]: v for k, v in sorted(stats.items()) if k.startswith('pass_work_')}},
        'event': {'method': dict(sorted(collections.Counter(r['event_method'] or 'none' for r in rows).items())),
                  'events': len({r['event_key'] for r in rows if r['event_key']}),
                  'split_keys': stats['event_split']},
        'review': dict(sorted(collections.Counter(r['kind'] for r in rv).items())),
        'event_parts': ev_summary,
    }
    shards.write_small_json(os.path.join(DATA, 'archive_ids.json'), summary)
    print(json.dumps(summary, ensure_ascii=False, indent=1)[:4000])


WEAK = ('stub', 'deleted', 'duplicate', 'no_audio')     # counted nowhere by the sites: not a copy, not a target


def archive_farbrengens():
    """The archive's (otzer and HM) farbrengen rows the sites count, by source, for unified pairing.event_pairs:
    {src: {rid: {'keys', 'dur', 'part'}}}, and each rid's tier-A cluster id. A row in a tier-A cluster counts only as
    its canonical row. The class year is unified recording_dates `taught_year`."""
    canon, cluster_of = {}, {}
    for c in shards.read_shards(os.path.join(UDATA, 'clusters')):
        if c['tier'] == 'A':
            for r in c['member_rids']:
                cluster_of[r] = c['cluster_id']
                canon[r] = c['canonical_rid']
    taught = {r['rid']: r['taught_year'] for r in shards.read_shards(os.path.join(UDATA, 'recording_dates'))
              if r.get('taught_year')}
    out = collections.defaultdict(dict)
    pairing = AR._load('pairing')
    for r in shards.read_shards(os.path.join(UDATA, 'recordings')):
        if 'genre:farbrengen' not in r['genre'] or not r['duration_s'] or canon.get(r['rid'], r['rid']) != r['rid']:
            continue
        keys = pairing.event_keys(r['speaker_id'], r['cal'], taught.get(r['rid']))
        if keys:
            out[r['src']][r['rid']] = {'keys': keys, 'dur': r['duration_s'], 'part': r['part_no']}
    return out, cluster_of


def event_audio(copy_src):
    """The audio check's verdicts (data/event_audio, event_audio.py) of the groups whose copies are copy_src's
    (`chasidut` or `yt`), for pairing.event_pairs(audio=): {target source: {frozenset copies: [{'verdict', 'take',
    'targets', 'met', 'copy_met', 'target_of', 'fuller', 'gid'}]}}, ids as each pipeline keys them (chasidut key, YouTube n,
    unified rid)."""
    d = os.path.join(DATA, 'event_audio')
    out = collections.defaultdict(lambda: collections.defaultdict(list))
    if not os.path.exists(os.path.join(d, 'manifest.json')):
        return out

    def nat(f):
        return int(f[2:], 36) if f[:2] in ('c-', 'y-') else int(f)
    ea = shards.read_shards(d)
    # an item a channel video holds whole with more besides (`longer`) is left for that one, the main row: it is not also
    # joined to a recording that has only part of the evening (c-3xr: in y-v7, and in HM 13342)
    held = {f for r in ea if copy_src == 'chasidut' and r['copy_src'] == 'yt' and r['kind'] not in ('extra', 'class')
            for x in r['longer'].values() if x['ok'] for f in x['targets']}
    for r in ea:
        if r['copy_src'] != copy_src or r['kind'] in ('extra', 'class'):
            continue
        tof = {nat(q): nat(t) for q, t in r['target_of'].items()}
        out[r['target_src']][frozenset(map(nat, r['copies']))].append({
            'verdict': r['verdict'], 'take': {nat(f) for f in r['copies_covered'] if r['verdict'] == 'same' or f not in held}, 'target_of': tof,
            'targets': frozenset(map(nat, r['targets'])), 'met': frozenset(map(nat, r['targets_met'])),
            'copy_met': {nat(q): frozenset(map(nat, ts)) for q, ts in r['copy_met'].items()},
            'fuller': r['fuller'], 'gid': r['gid'], 'gap': frozenset(map(nat, r['gap_targets'])),
            'longer': {nat(q): {'targets': frozenset(map(nat, x['targets'])), 'extra': x['extra']}
                       for q, x in r['longer'].items() if x['ok']}})
    return out


def contained_facts(rids):
    """{rid: facts} of archive recordings a longer copy holds, for carry_contained: unified's facets, and its class date."""
    want = set(rids)
    if not want:
        return {}
    dates = {r['rid']: r for r in shards.read_shards(os.path.join(UDATA, 'recording_dates')) if r['rid'] in want}
    out = {}
    for r in shards.read_shards(os.path.join(UDATA, 'recordings')):
        if r['rid'] in want:
            d = dates.get(r['rid'], {})
            out[r['rid']] = {**{f: r.get(f) or [] for f in FACETS if f != 'piece'}, 'piece': [r['piece_sid']] if r['piece_sid'] else [],
                             **{k: d.get(k) for k in ('taught_year', 'recorded_date', 'recorded_cal', 'date_precision')}}
    return out


CONTAINED = 'from_contained_copy'


def carry_contained(r, held):
    """A main row (`main_method`: the longer version) keeps what the copies it holds know and it does not (owner,
    2026-12-22): the sids of each facet it has none of, and the class day when it has only a year and the copies give one
    day. Method CONTAINED, in `subject_methods` and `date_method`. `held`: the copies' facts (rows or contained_facts)."""
    for f in FACETS:
        if not r[f]:
            sids = sorted({s for t in held for s in t[f]})
            if sids and not (f == 'piece' and len(sids) > 1):
                r[f] = sids
                r['subject_methods'].update({s: CONTAINED for s in sids})
    days = {(t['recorded_date'], t['recorded_cal']) for t in held if t['date_precision'] == 'day' and t['recorded_date']}
    if r['date_precision'] != 'day' and len(days) == 1 and all(t['taught_year'] in (None, r['taught_year']) for t in held):
        (r['recorded_date'], r['recorded_cal']), r['date_precision'], r['date_method'] = days.pop(), 'day', CONTAINED


def class_audio(copy_src):
    """The class pairs the audio check confirmed (event_audio.py kind `class`): {copy: (source, targets, verdict, longer)},
    the best of a copy's pairs: the same recording before one inside the other, then HM, otzer, chasidut. `longer`: the
    copy holds the target whole and more (its `extra`), else None. Also the pairs whose copy holds more but not all of the
    other, or shares only part of it: [(copy, source, targets, why)], for review."""
    best, open_ = {}, []
    d = os.path.join(DATA, 'event_audio')
    for r in shards.read_shards(d) if os.path.exists(os.path.join(d, 'manifest.json')) else []:
        if r['kind'] != 'class' or r['copy_src'] != copy_src:
            continue
        num = lambda f: int(f[2:], 36) if f[:2] in ('c-', 'y-') else int(f)
        q, t = num(r['copies'][0]), [num(f) for f in r['targets']]
        x = r['longer'].get(r['copies'][0]) or {}
        if r['verdict'] == 'same' or r['verdict'] == 'partial' and (r['fuller'] == 'target' or x.get('ok')):
            rank = (r['verdict'] != 'same', ('hm', 'otzer', 'chasidut', 'yt').index(r['target_src']), t)
            if q not in best or rank < best[q][0]:
                best[q] = (rank, (r['target_src'], t, r['verdict'], x['extra'] if x.get('ok') else None))
        elif r['verdict'] in ('partial', 'unclear'):
            open_.append((q, r['target_src'], t, x.get('why') or 'each side has audio the other lacks'))
    return {q: v for q, (_k, v) in best.items()}, [o for o in open_ if o[0] not in best]


def event_parts(rows, review, stats):
    """One evening in parts here and whole on HM or otzer (or cut differently): unified pairing.event_pairs (owner,
    2026-12-21: the same event, title and length is the same recording). Copies: this site's farbrengen rows not
    already a tier-A copy and counted by the sites (not WEAK); targets: the archive's counted farbrengen rows of one
    source (HM, then otzer), less those a tier-A item of this site already joins. A paired row becomes a tier-A copy
    of the target its span overlaps most (`same_as_rid`), with every part of the evening in `same_as_rids`, method
    `event_parts`; review kind `event_parts` gives the lengths. Audio checks that found a pair different block it:
    duplicates.json `checked_different` (every candidate) and hm_pass rows with verdict different. Returns the
    summary; its `to_settle` lists the groups left for later (pairing.EVENT_NEAR, pairing.EVENT_OPEN)."""
    pairing = AR._load('pairing')
    audio = event_audio('chasidut')
    arch, cluster_of = archive_farbrengens()
    ov = read_json(os.path.join(DATA, 'overrides', 'duplicates.json'), {}) or {}
    apart = {int(k[2:], 36) for ks in (ov.get('checked_different') or {}).values() for k in ks}
    hp = os.path.join(DATA, 'hm_pass')
    if os.path.exists(os.path.join(hp, 'manifest.json')):
        apart |= {(r['key'], r['hm_item_id']) for r in shards.read_shards(hp)
                  if r['verdict'] == 'different' and r['hm_item_id'] is not None}
    joined = {cluster_of.get(x, x) for r in rows if r['same_as_tier'] == 'A'
              for x in (r['same_as_rids'] or [r['same_as_rid']]) if x is not None}
    copies = {}
    for r in rows:
        if ('genre:farbrengen' in r['genre'] and r['same_as_tier'] != 'A' and r['duration_s'] and not r['co_speakers']
                and not set(r['quality']) & set(WEAK)):
            keys = pairing.event_keys(r['unified_speaker_id'], r['cal'], r['taught_year'])
            if keys:
                copies[r['key']] = {'keys': keys, 'dur': r['duration_s'], 'part': r['part_no']}
    by_key = {r['key']: r for r in rows}
    out, fits, notes = {}, collections.defaultdict(list), []
    for src in ('hm', 'otzer'):
        targets = {rid: t for rid, t in arch[src].items() if cluster_of.get(rid, rid) not in joined}
        found = []
        for k, g in pairing.event_pairs(copies, targets, apart=apart, notes=found, audio=audio[src], day_notes=True).items():
            fits[k].append(dict(g, src=src, tdur=sum(arch[src][t]['dur'] for t in g['targets'] if t in arch[src])))
        notes += [(src, n) for n in found]
    for k, gs in fits.items():         # an item that fits evenings on both sites, which are not one recording: left
        if len(gs) == 1:
            out[k] = gs[0]
        else:
            stats['event_parts_ambiguous'] += 1
    for k, g in sorted(out.items()):
        r = by_key[k]
        stats['same_' + (r['same_as_method'] or 'none')] -= 1
        stats['same_' + g['method']] += 1
        r.update({'same_as_rid': g['target'], 'same_as_rids': g['targets'], 'same_as_method': g['method'],
                  'same_as_tier': 'A', 'main_method': g['method'] if g['main'] else ''})
        review.append((g['method'], k, f'{g["copies"]} item(s) of {r["event_key"] or "one evening"} = {g["src"]} '
                       f'{",".join(map(str, g["targets"]))}: {g["tdur"]:.0f} s against this side\'s '
                       f'{g["tdur"] - g["diff_s"]:.0f} s ({g["diff_s"]:+.0f} s, {g["rel"]:.1%}); joins {g["target"]}'
                       + (f'; audio {g["audio"]}' if g['audio'] else '')
                       + (f'; this one is the main one, its extra audio at {g["extra"]} s' if g['main'] else ''), g['targets']))
    facts = contained_facts(t for g in out.values() if g['main'] for t in g['targets'])
    for k, g in out.items():
        if g['main']:
            carry_contained(by_key[k], [facts[t] for t in g['targets']])
    groups = {}
    for k, g in out.items():
        groups.setdefault(tuple(g['targets']), (g, []))[1].append(k)
    return {
        'rule': 'unified pairing.event_pairs: a farbrengen\'s rows here and the archive\'s counted rows of one source '
                f'under one (speaker, day, class year), sums of lengths within {pairing.EVENT_TOL:.0%}',
        'items': len(out), 'groups': len(groups),
        'hours': round(sum(by_key[k]['duration_s'] for k in out) / 3600, 1),
        'by_method': {m: {'items': sum(g['method'] == m for g in out.values()),
                          'hours': round(sum(by_key[k]['duration_s'] for k, g in out.items() if g['method'] == m) / 3600, 1)}
                      for m in ('event_audio', pairing.LONGER, 'event_parts')},
        'audio': dict(sorted(collections.Counter(g['audio'] or 'none' for g, _ in groups.values()).items())),
        'shapes': dict(sorted(collections.Counter(f'{len(ks)}:{len(t)}' for t, (_g, ks) in groups.items()).items())),
        'abs_diff_s_max': max((abs(g['diff_s']) for g, _ in groups.values()), default=0),
        'ambiguous_items': stats['event_parts_ambiguous'],
        'to_settle': [x for x in (pairing.settle_note(n, src, lambda q: 'c-' + pairing.b36(q), lambda t: t, out)
                                  for src, n in notes) if x],
    }


PASS_PAD_DAYS = 14      # a row with no section joins the pass whose dates, padded by this, hold its own (date_in_pass)


def section_ranks(subject_rows):
    """{work id: {section sid: rank}}: each work's sections in book order (a depth-first walk of unified's subject tree
    by `ord`), the innermost ones numbered 1..n; a section that holds others (a book of Tehillim, a Rambam hilchos)
    ranks as its first child. Volumes are left out (`level` volume: a volume of maamarim is no place in a course)."""
    kids = collections.defaultdict(list)
    for r in subject_rows:
        if r['facet'] == 'section' and r['parent_sid'] and r.get('level') != 'volume':
            kids[r['parent_sid']].append(r)
    out = {}
    for w in {r['parent_sid'][5:] for r in subject_rows if r['facet'] == 'section' and (r['parent_sid'] or '').startswith('work:')}:
        ranks, stack = {}, []

        def walk(sid):
            ks = sorted(kids.get(sid, []), key=lambda r: (r['ord'] or 0, r['sid']))
            if not ks:
                ranks[sid] = len([x for x in ranks.values()]) + 1
                return ranks[sid]
            first = None
            for k in ks:
                n = walk(k['sid'])
                first = first or n
            stack.append((sid, first))
            return first
        for k in sorted(kids.get('work:' + w, []), key=lambda r: (r['ord'] or 0, r['sid'])):
            walk(k['sid'])
        leaves = len(ranks)
        for sid, first in stack:
            ranks[sid] = first
        # a work whose sections are only named parts (Or HaTorah's ענינים, שיר השירים, במדבר, פסח: `level` named) has
        # no book order to run through, so no pass (2026-12-18: they became sections that day)
        if all(r.get('level') == 'named' for r in kids.get('work:' + w, [])):
            continue
        out[w] = (ranks, leaves)
    return out


COURSE_SECTION_WORKS = ('derech_mitzvosecha', 'or_hatorah')    # works whose sections key a section course: unified's
# (Derech Mitzvosecha), and Or HaTorah's named parts for a row with no maamar (2026-12-18, series site data gap 2)


def course_key_of(r, parent):
    """(course_key, method) of one chasidut row by unified courses.py's keys, or ('', ''): a row with a pass, with no
    speaker or of `genre:ideas` is in no course here (a pass is its own course, `pass_course`). The piece (`p:`), the
    Derech Mitzvosecha section (`c:`, the one unified keys section courses on), the farbrengen's event (`e:`), else the
    deepest work and the year facet (`w:`, only with a year: unified keys work_year on a year or a series)."""
    if r['pass_key'] or r['unified_speaker_id'] is None or 'genre:ideas' in r['genre']:
        return '', ''
    if r['piece']:
        return f"p:{r['piece'][0]}", 'piece'
    secs = [x for x in r['section'] if x.split(':')[1] in COURSE_SECTION_WORKS]
    if len(secs) == 1:
        return f'c:{secs[0]}', 'section'
    if r['event_key']:
        return f"e:{r['event_key']}", 'event'
    ws = [x for x in r['work'] if not any(o != x and o.startswith(x + '/') for o in r['work'])]
    if len(ws) == 1 and len(r['year']) == 1:
        return f'w:{ws[0]}:{r["year"][0]}', 'work_year'
    return '', ''


def courses_of(rows, subject_rows, ucourses, stats, minted_labels=None, key_of=None, name_of=None):
    """Fill course_* (reb-shlomo-kaplan replan item 1): the row's course by unified's key rule (course_key_of), its id
    the hash unified gives the same speaker and key ('course|<speaker>|<course_key>'), so a chasidut row joins the
    speaker's existing HM/otzer course (`course_join` existing) or starts one (new); `course_name` the existing course's
    name, else the label of what it is keyed on (the piece, section, work and year; an event: its occasion and year).
    `key_of(row, parent)`: another key rule in place of course_key_of (the channel's, ytchassidus ingest_rules.course_key,
    whose `series_section` and `series_work` are a section and a work without a year); `name_of(row, key, method)` names
    a course of any other method."""
    have = {u['key']: u for u in ucourses}
    label = {r['sid']: r['label_he'] or '' for r in subject_rows}
    label.update(minted_labels or {})        # the pieces archive_place.py added (data/pieces)
    parent = {r['sid']: r['parent_sid'] for r in subject_rows}
    for r in rows:
        ck, how = (key_of or course_key_of)(r, parent)
        if not ck:
            continue
        key = IDS.hash_key(f'course|{r["unified_speaker_id"]}|{ck}')
        if key in have:
            name, join = have[key]['name'] or '', 'existing'
        else:
            join = 'new'
            if how in ('piece', 'section', 'series_section'):
                name = label.get(ck[2:], '')
            elif how == 'series_work':
                name = label.get(ck[2:].rstrip(':'), '')
            elif how == 'work_year':
                w, y = ck[2:].rsplit(':year:', 1)
                name = f"{label.get(w, '')} {label.get('year:' + y, '')}".strip()
            elif how != 'event':
                name = name_of(r, ck, how)
            else:
                occ = sorted(r['cal'], key=lambda c: ('-' not in c, c))     # the occasion: a day before a month
                yl = label.get(f"year:{r['taught_year']}", '')
                # on no day of the calendar: a farbrengen of its year ('התוועדות תשפג'), or with no year of its upload day
                name = f"{label.get(occ[0], '') if occ else label.get('genre:farbrengen', '')} {yl}".strip()
        r['course'], r['course_key'], r['course_method'], r['course_join'], r['course_name'] = key, ck, how, join, name
        stats[f'course_{how}_{join}'] += 1


def passes_and_events(rows, subject_rows, stats, sub_of=None):
    """Fill pass_* (archive_rules.passes) and event_* on the rows, in place.

    pass: per speaker and work (the most specific work of the row that has sections), in class-date order: the class
    day (`recorded_date`, precision day) else the upload day (`date_ceiling`). Rows uploaded on one day whose sections
    lie further apart than a restart are left out (a bulk upload: their order is unknown). Where the rule holds
    (archive_rules.passes), each pass gets a key `<work>:<speaker>:<year>` (year: the Hebrew year of the class three quarters
    of the way through it: a pass that starts in Av and ends after Rosh Hashana is the next year's, as R' Chaim Shalom
    Deitsch's Igeres HaKodesh opens each year's Tanya, while a few stragglers uploaded months after a pass do not move it;
    a second pass in the same year, usually a fragment of bulk-uploaded older classes, gets `.2` and the larger pass the
    plain key), each row its place (`pass_pos`) and method: `section_restart` (ordered by its
    class day), `section_restart_upload` (by its upload day), `date_in_pass` (a row of the work with no section, or a
    section outside the work's order, whose day falls inside one pass, padded by PASS_PAD_DAYS).

    event: a farbrengen (`genre:farbrengen`) with an occasion (its most specific `cal` sid: a day before a month) and a
    class year (`taught_year`): `<speaker>:<occasion>:<year>`, method `occasion_year`. The parts of one farbrengen
    share it."""
    sub_of = sub_of or {}
    ranks = section_ranks(subject_rows)
    U = AR.unified()
    label = {r['sid']: (r['label_he'] or '', r.get('label_en') or '') for r in subject_rows}
    by_sw = collections.defaultdict(list)
    for r in rows:
        if r['unified_speaker_id'] is None:
            continue
        ws = [s[5:] for s in r['work'] if s[5:] in ranks]
        ws = [w for w in ws if not any(o != w and o.startswith(w + '/') for o in ws)]
        if len(ws) != 1:
            continue
        w = ws[0]
        rk = [ranks[w][0][s] for s in r['section'] if s in ranks[w][0]]
        day = r['recorded_date'] if r['date_precision'] == 'day' else r['date_ceiling']
        if not day:
            continue
        by_sw[(r['unified_speaker_id'], w)].append((r, min(rk) if rk else None, day))
    for (spk, w), mem in sorted(by_sw.items()):
        total = ranks[w][1]
        thr = max(2.0, AR.PASS_DROP * total)
        upload_day = collections.defaultdict(list)
        for r, rk, day in mem:
            if r['date_precision'] != 'day' and rk is not None:
                upload_day[day].append(rk)
        bulk = {d for d, rs in upload_day.items() if len(rs) >= 2 and max(rs) - min(rs) > thr}
        ok = [(r, rk, day) for r, rk, day in mem if not (r['date_precision'] != 'day' and day in bulk)]
        seq = sorted([(r, rk, day) for r, rk, day in ok if rk is not None], key=lambda x: (x[2], x[1], x[0]['key']))
        if len(seq) < AR.PASS_MIN_ROWS:
            continue
        got, holds = AR.passes([(x[0]['key'], x[1], datetime.date.fromisoformat(x[2])) for x in seq], total)
        if not holds:
            stats['pass_work_not_held'] += 1
            continue
        stats['pass_work_held'] += 1
        info = {x[0]['key']: x for x in seq}
        spans, used = [], collections.Counter()
        yr = []
        for keys in got:
            days = sorted(info[k][2] for k in keys)
            yr.append(AR.hebrew_of(datetime.date.fromisoformat(days[(3 * len(days)) // 4]))[0])
        for j in sorted(range(len(got)), key=lambda j: (yr[j], -len(got[j]), j)):
            keys, year = got[j], yr[j]
            days = sorted(info[k][2] for k in keys)
            used[year] += 1
            pkey = f'{w}:{spk}:{year}' + (f'.{used[year]}' if used[year] > 1 else '')
            lo = datetime.date.fromisoformat(days[0]) - datetime.timedelta(days=PASS_PAD_DAYS)
            hi = datetime.date.fromisoformat(days[-1]) + datetime.timedelta(days=PASS_PAD_DAYS)
            spans.append((pkey, year, lo, hi, set(keys)))
        members = collections.defaultdict(list)
        for r, rk, day in ok:
            hit = [sp for sp in spans if r['key'] in sp[4]]
            if hit:
                how = 'section_restart' if r['date_precision'] == 'day' else 'section_restart_upload'
            else:
                d = datetime.date.fromisoformat(day)
                hit = [sp for sp in spans if sp[2] <= d <= sp[3]]
                if len(hit) != 1:
                    continue
                how = 'date_in_pass'
            members[hit[0][0]].append((day, rk or 0, r['key'], r, how, hit[0][1]))
        wl = label.get(f'work:{w}') or ({}, {})
        for pkey, mm in members.items():
            # a pass is a course (series replan 2026-12 item 2): its id (`pass_course`, the course key rule of unified
            # courses.py with course_key `pass:<pass_key>`), the work, the cycle (the speaker's passes through the work)
            # and its name, the work's label and the year
            pyear = mm[0][5]  # the pass's own year (every member carries it); not a variable left from a loop above
            yh = U.S.heb_num(pyear % 1000)
            name = f'{wl[0]} {yh[:-1]}"{yh[-1]}' + (f' ({pkey.rsplit(".", 1)[1]})' if '.' in pkey.rsplit(':', 1)[1] else '')
            name_en = f'{wl[1]} {pyear}' + (f' ({pkey.rsplit(".", 1)[1]})' if '.' in pkey.rsplit(':', 1)[1] else '') if wl[1] else ''
            ckey = IDS.hash_key(f'course|{spk if spk is not None else 0}|pass:{pkey}')
            for i, (_d, _rk, _k, r, how, year) in enumerate(sorted(mm), 1):
                r['pass_key'], r['pass_year'], r['pass_pos'], r['pass_method'] = pkey, year, i, how
                r['pass_work'], r['pass_cycle'], r['pass_course'] = f'work:{w}', f'{w}:{spk}', ckey
                r['pass_name'], r['pass_name_en'] = name, name_en
    # events: a farbrengen's speaker, occasion and class year. With no speaker the upload day is added, since rows of
    # different speakers share an occasion and year (occasion_year_upload_day). A part number seen twice in one key
    # means two or more evenings: in upload order (date_ceiling, then key) a repeated part starts the next evening,
    # keyed `.2`, `.3` (occasion_year_part_split, on every row of a split event).
    # A speaker-less row whose title names one (`speaker_title`) is keyed on that name as shown (`t:<speaker_name>`,
    # one key for one person's spellings; else `t:<speaker_title>`). A farbrengen with no
    # class year or no occasion: its speaker, its occasion (else the site's subcategory, `sub<id>`, else its category)
    # and its upload day (occasion_upload_day, farbrengen replan item 2).
    groups = collections.defaultdict(list)
    for r in rows:
        if 'genre:farbrengen' not in r['genre']:
            continue
        days = sorted(s for s in r['cal'] if not (len(s) == 6 and s[4:].isdigit()))
        occ = (days or sorted(r['cal']) or [''])[0]
        spk = r['unified_speaker_id'] or (f't:{r["speaker_name"] or r["speaker_title"]}' if r['speaker_title'] else '')
        if r.get('co_speakers'):        # a joint evening is no part of the first speaker's own that day
            spk = '+'.join(map(str, sorted([r['unified_speaker_id']] + r['co_speakers'])))
        if not r['taught_year'] or not occ:
            if not r['date_ceiling']:
                continue
            place = occ or (f'sub{sub_of[r["key"]]}' if sub_of.get(r['key']) else 'cat')
            groups[(f'{spk or 0}:{place}:{r["date_ceiling"]}', 'occasion_upload_day')].append(r)
        elif spk:
            groups[(f'{spk}:{occ}:{r["taught_year"]}', 'occasion_year')].append(r)
        else:
            groups[(f'0:{occ}:{r["taught_year"]}:{r["date_ceiling"] or ""}', 'occasion_year_upload_day')].append(r)
    for (key, method), rs in groups.items():
        evenings, seen = [[]], set()
        for r in sorted(rs, key=lambda x: (x['date_ceiling'] or '', x['key'])):
            if r['part_no'] and r['part_no'] in seen:
                evenings.append([])
                seen = set()
            evenings[-1].append(r)
            if r['part_no']:
                seen.add(r['part_no'])
        if len(evenings) > 1:
            stats['event_split'] += 1
        for i, ev in enumerate(evenings, 1):
            for r in ev:
                r['event_key'] = key if i == 1 else f'{key}.{i}'
                r['event_method'] = method if len(evenings) == 1 else (
                    'occasion_upload_day_part_split' if method == 'occasion_upload_day' else 'occasion_year_part_split')


if __name__ == '__main__':
    build()
