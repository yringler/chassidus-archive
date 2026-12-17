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
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
MONO = os.path.dirname(PROJ)
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(MONO, 'otzer', 'scripts'))
import shards  # noqa: E402
import archive_rules as AR  # noqa: E402

BY = 'chasidut/scripts/archive_ids.py'
DATA = os.path.join(PROJ, 'data')
UDATA = os.path.join(MONO, 'unified', 'data')

PREFIX_FACET = {'rebbe': 'rebbe', 'work': 'work', 'sec': 'section', 'parsha': 'parsha', 'cal': 'cal', 'year': 'year',
                'genre': 'genre', 'topic': 'topics', 'tag': 'topics', 'person': 'persons', 'piece': 'piece'}
FACETS = ['rebbe', 'work', 'section', 'parsha', 'cal', 'year', 'genre', 'topics', 'persons', 'piece']
# strongest first: the item's subject_method is the strongest method among its sids
METHOD_RANK = ['subcategory_map', 'subcategory_rule', 'category_map', 'title_classifier', 'subject_parent', 'work_parent',
               'work_rebbe', 'work_genre']
CLUSTER_METHODS = ('size_otzer_A', 'audio_hm')      # tier A: joined to the archive recording's cluster
PROBABLE_METHODS = ('size_otzer_B', 'duration_run', 'audio_hm_unclear')   # tier B: recorded, not clustered
LANG_MIN_ROWS, LANG_MIN_SHARE = 20, 0.9

COLS = ['key', 'kind', 'id', 'unified_speaker_id', 'speaker_method'] + FACETS + [
    'subject_methods', 'subject_method', 'series_key', 'series_method', 'series_pos', 'part_no', 'part_no_method',
    'taught_year', 'recorded_date', 'recorded_cal', 'date_precision', 'date_method', 'date_ceiling',
    'date_ceiling_method', 'spoken_lang', 'spoken_lang_method', 'duration_s', 'quality', 'audio_status',
    'audio_url', 'audio_url_method', 'audio_bytes', 'same_as_rid', 'same_as_rids', 'same_as_method', 'same_as_tier']
SERIES_COLS = ['key', 'series_key', 'name', 'name_method', 'category', 'sub_id', 'sub_name', 'speaker_id', 'sids',
               'members', 'hours', 'first_added', 'last_added', 'order_method']
REVIEW_COLS = ['key', 'kind', 'item_key', 'detail', 'rids']


def read_json(path, default=None):
    if not os.path.exists(path):
        return default
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def load_map(known):
    m = read_json(os.path.join(DATA, 'archive_map.json'))
    bad = []
    for where in ('categories', 'subcategories'):
        for k, e in m[where].items():
            for s in e.get('sids', []):
                if s not in known or s.split(':', 1)[0] not in PREFIX_FACET:
                    bad.append(f'{where}[{k}]: {s}')
    if bad:
        raise SystemExit('archive_map.json: sids unified does not have:\n  ' + '\n  '.join(bad))
    return m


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
    r2dir = os.path.join(DATA, 'r2')
    r2 = {r['key']: r for r in shards.read_shards(r2dir)} if os.path.exists(os.path.join(r2dir, 'manifest.json')) else {}
    subject_rows = shards.read_shards(os.path.join(UDATA, 'subjects'))
    known = {r['sid'] for r in subject_rows}
    parent_sid = {r['sid']: r['parent_sid'] for r in subject_rows}
    piece_alias = {}
    for p in shards.read_shards(os.path.join(UDATA, 'pieces')):
        for a in p.get('alias_sids') or []:
            piece_alias[a] = p['sid']
    sections = AR.section_index(subject_rows)
    works = {w['id']: w for w in read_json(os.path.join(UDATA, 'vocab', 'works.json'))['works']}
    amap = load_map(known)
    for c in {c for it in items for c in it['categories']}:
        if c not in amap['categories']:
            raise SystemExit(f'archive_map.json: category {c!r} has no entry')

    # unified: each rid's tier-A cluster; each speaker's spoken languages; each rid's spoken_lang
    cluster_of = {}
    for c in shards.read_shards(os.path.join(UDATA, 'clusters')):
        if c['tier'] == 'A':
            for r in c['member_rids']:
                cluster_of[r] = c['cluster_id']
    rec_lang, spk_langs = {}, collections.defaultdict(collections.Counter)
    for r in shards.read_shards(os.path.join(UDATA, 'recordings')):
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
        HEMSHECH_WORKS = {h['work'] for h in json.load(f)['hemshechim']}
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
        # title fallback: a facet the taxonomy left empty (a section only of the item's own work, or with no work)
        have = {PREFIX_FACET[s.split(':', 1)[0]] for s in sm}
        own_works = {s[5:] for s in sm if s.startswith('work:')}
        tsids = AR.title_sids(it['title_he'])
        tw = {x[5:] for x in tsids if x.startswith('work:')}
        if own_works and tw and not any(a == b or a.startswith(b + '/') or b.startswith(a + '/')
                                        for a in tw for b in own_works):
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
        stats['date_' + (dmethod or 'none')] += 1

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
            if same_tier == 'B':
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
        q = AR.quality(it, e['status'] if e else None)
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

        skey, smeth = series_key_of(it, subs)
        part = AR.chelek_part(it['title_he'])
        rows.append({
            'key': it['key'], 'kind': it['kind'], 'id': it['id'], 'unified_speaker_id': it['unified_speaker_id'],
            'speaker_method': it['speaker_method'], **fac, 'subject_methods': sm, 'subject_method': smethod,
            'series_key': skey, 'series_method': smeth, 'series_pos': None, 'part_no': part,
            'part_no_method': 'title_chelek' if part else '',
            'taught_year': taught, 'recorded_date': rec_date, 'recorded_cal': rec_cal, 'date_precision': prec,
            'date_method': dmethod or '', 'date_ceiling': it['added'] or None,
            'date_ceiling_method': 'site_added' if it['added'] else '',
            'spoken_lang': lang, 'spoken_lang_method': lmethod or '', 'duration_s': it['duration_s'] or None,
            'quality': q, 'audio_status': astatus, 'audio_url': url, 'audio_url_method': umethod,
            'audio_bytes': abytes, 'same_as_rid': same_rid, 'same_as_rids': same_rids,
            'same_as_method': same_method or '', 'same_as_tier': same_tier or '',
        })
        if not sm:
            review.append(('no_subject', it['key'], it['title_he'][:120], []))
        # a maamar of a hemshech: the archive places HM and otzer rows on the hemshech's maamar list
        # (unified hemshech_maamarim); these items are not placed yet
        if set(fac['work']) & HEMSHECH_WORKS:
            review.append(('hemshech_unplaced', it['key'], ','.join(sorted(set(fac['work']) & HEMSHECH_WORKS)), []))

    # ---- series: members in upload order (added, then id); the part number breaks no tie (it restarts per class)
    by_item = {it['key']: it for it in items}
    groups = collections.defaultdict(list)
    for r in rows:
        if r['series_key']:
            groups[r['series_key']].append(r)
    series = []
    for skey, mem in groups.items():
        mem.sort(key=lambda r: (by_item[r['key']]['added'] or '', r['id'], r['key']))
        for i, r in enumerate(mem, 1):
            r['series_pos'] = i
        kind, ref, spk = skey.split(':')
        first = by_item[mem[0]['key']]
        cat = first['categories'][0] if first['categories'] else ''
        sub = subs.get(int(ref)) if kind == 'sub' else None
        sids = sorted(set.intersection(*[set(s for f in FACETS for s in r[f]) for r in mem]))
        name = f'{cat} / {AR.clean_label(sub["name"])}' if sub else cat
        adds = sorted(by_item[r['key']]['added'] for r in mem if by_item[r['key']]['added'])
        series.append({
            'key': IDS.hash_key('chasidut-series|' + skey),
            'series_key': skey, 'name': name, 'name_method': 'site_category_subcategory' if sub else 'site_category',
            'category': cat, 'sub_id': sub['sub_id'] if sub else None, 'sub_name': sub['name'] if sub else '',
            'speaker_id': int(spk) or None, 'sids': sids, 'members': len(mem),
            'hours': round(sum(by_item[r['key']]['hours'] or 0 for r in mem), 1),
            'first_added': adds[0] if adds else '', 'last_added': adds[-1] if adds else '', 'order_method': 'upload_order',
        })
    series.sort(key=lambda s: s['key'])
    assert len({s['key'] for s in series}) == len(series), 'series key collision'
    rv = [dict(zip(REVIEW_COLS, (IDS.hash_key(f'{k}|{ik}'), k, ik, d, rids))) for k, ik, d, rids in review]
    rv.sort(key=lambda r: r['key'])
    assert len({r['key'] for r in rv}) == len(rv)

    for r in rows:
        assert list(r) == COLS, list(r)
    shards.write_shards(os.path.join(DATA, 'archive_ids'), rows, 'key', shard_rows=200, built_by=BY)
    shards.write_shards(os.path.join(DATA, 'series'), series, 'key', shard_rows=200, built_by=BY)
    shards.write_shards(os.path.join(DATA, 'archive_review'), rv, 'key', shard_rows=200, built_by=BY)

    hours = {it['key']: it['hours'] or 0 for it in items}
    sub_counts = collections.Counter(sub_method[s] or 'none' for s in subs)
    sizes = sorted((s['members'] for s in series), reverse=True)
    summary = {
        'built_by': BY,
        'items': len(rows),
        'rule': {
            'subjects': 'category_map (archive_map.json categories) + subcategory_map (hand, by subcategory id) or '
                        'subcategory_rule (archive_rules.subcategory_sids) + title_classifier for facets still empty '
                        '(unified subjects.extract_title) + work_parent / work_rebbe / work_genre (unified works.json)',
            'clusters': 'overlap_items method size_otzer_A or audio_hm: tier A, joined to the archive recording; '
                        'size_otzer_B, duration_run, audio_hm_unclear: tier B, recorded, not clustered (review)',
            'series': 'the subcategory (else the category) and the speaker; members in upload order',
            'dates': 'Gregorian date in the description checked by weekday and upload date, else a Hebrew date '
                     'or year > 5752 in the title or description (unified dates.late_dates); `added` is only a ceiling',
            'audio': 'data/r2 public_url when the copy is ok (the only URL source); none while pending, lost or failed',
        },
        'map': {'categories': len(amap['categories']), 'subcategories_hand': len(amap['subcategories']),
                'subcategories_by_method': dict(sorted(sub_counts.items()))},
        'subject_method': {k[8:]: v for k, v in sorted(stats.items()) if k.startswith('subject_')},
        'sids_by_method': dict(sorted(collections.Counter(m for r in rows for m in r['subject_methods'].values()).items())),
        'facet_rows': {f: sum(1 for r in rows if r[f]) for f in FACETS},
        'unknown_sids_dropped': dict(gaps.most_common(30)),
        'date_method': {k[5:]: v for k, v in sorted(stats.items()) if k.startswith('date_')},
        'spoken_lang_method': {k[5:]: v for k, v in sorted(stats.items()) if k.startswith('lang_')},
        'spoken_lang': dict(sorted(collections.Counter(r['spoken_lang'] or 'none' for r in rows).items())),
        'same_as': {k[5:]: {'items': v, 'hours': round(sum(hours[r['key']] for r in rows
                                                            if (r['same_as_method'] or 'none') == k[5:]), 1)}
                    for k, v in sorted(stats.items()) if k.startswith('same_')},
        'quality': {k[8:]: v for k, v in sorted(stats.items()) if k.startswith('quality_')},
        'audio_status': {k[6:]: v for k, v in sorted(stats.items()) if k.startswith('audio_')},
        'part_no_rows': sum(1 for r in rows if r['part_no']),
        'series': {'count': len(series), 'by_method': dict(collections.Counter(s['name_method'] for s in series)),
                   'largest': sizes[:5], 'over_400': sum(1 for x in sizes if x > 400),
                   'rows_in_series': sum(1 for r in rows if r['series_key'])},
        'review': dict(sorted(collections.Counter(r['kind'] for r in rv).items())),
    }
    shards.write_small_json(os.path.join(DATA, 'archive_ids.json'), summary)
    print(json.dumps(summary, ensure_ascii=False, indent=1)[:4000])


if __name__ == '__main__':
    build()
