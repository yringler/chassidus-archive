"""Stage `review`: the review queue (SPEC 4.8). One row per question a person decides by adding a decision to
`override_file` under `override_key`; `status` is `decided` once that decision exists.

Kinds (priority 1 = first):
  speaker_ambiguous      1  an otzer term with exact/strong matches to several HM authors (Piekarski)
  speaker_hm_duplicate   1  HM authors with the same name after titles and parentheses (14/70, 217/218)
  speaker_no_match       2  an unmerged otzer term that shares a surname with an HM author (confirm no-match)
  speaker_strong_check   3  a strong (spelling-variant) merge, for a one-time skim
  attribution            1  a class or item whose speaker is in doubt: file-name, ID3 and same-bytes conflicts,
                            classes with no speaker, the ambiguous speaker's classes
  match_class            2  an otzer class with tier-B files (one decision covers the class; a below-gate
                            alignment is the suggestion when there is one)
  match_file             2  a tier-B file with no class
  match_multi_hit        1  an HM recording (cluster) that more than one tier-A otzer file matched
  cluster_near           3  a tier-B within-site near-duplicate pair (confirm or split)
  cluster_near_weak      3  a tier-C near pair (applied only if confirmed)
  possible_mislabel      3  a near-duplicate pair filed in different places
  language               2  a tier-A pair whose otzer label is לשון הקודש and HM library yi
  language_series        2  an otzer series labelled לשון הקודש of a speaker with a lang_conflict flag (YK, Ofen, Gopin)
  label_needs_review     3  an LLM label mapping below high confidence (overrides/subjects.json)
  unmapped_label         3  a queued label with no mapping yet (overrides/subjects.json)
  stale_override         2  an override that no longer changes anything
  hemshech_source_diff   2-3 (pipeline d1-7) the Kehot מפתח (hebrewbooks/) or chabadlibrary's Ayin-Beis list differs
                            from data/vocab/hemshechim.json (ext_sources.review_rows); the owner edits that
                            file, so these rows stay open until the lists agree

Emits: review (key = hash of 'kind|override_key' or the refs).
"""
import collections
import json

import ids
import norm
import xref

OVERRIDES = ()
VOCAB_HEMSHECHIM = 'data/vocab/hemshechim.json'
LANG_MIN = 1


def run(ctx):
    ov = ctx.overrides
    inp = ctx.inputs
    hk = ids.HashKeys('review')
    rows = {}

    def add(kind, prio, refs, question, evidence, suggested, name, okey):
        refs = [str(r) for r in refs][:60]
        key = hk.canon_key(kind, [str(okey).replace(',', ';')] if okey is not None else refs)
        if key in rows:
            return
        decided = okey is not None and name is not None and okey in ov.by_key(name)
        rows[key] = {'key': key, 'kind': kind, 'priority': prio, 'refs': refs, 'question': question[:400],
                     'evidence': evidence[:700],
                     'suggested': None if suggested is None else json.dumps(suggested, ensure_ascii=False),
                     'status': 'decided' if decided else 'open',
                     'override_file': ov.file_of(name) if name else None, 'override_key': okey}

    speakers = ctx.rows('speakers')
    authors = inp.by_key('hm_authors')
    shiurim = inp.by_key('oz_shiurim')
    of_class = ctx.state['speakers.of_class']
    # speakers
    for s in speakers:
        if s['otzer_term_ids'] and not s['hm_author_ids'] and s['tier'] == 'B':
            t = s['otzer_term_ids'][0]
            kind = 'speaker_ambiguous' if s['method'] == 'ambiguous' else 'speaker_no_match'
            add(kind, 1 if kind == 'speaker_ambiguous' else 2, [f'otzer_term:{t}'],
                f"Is otzer speaker {s['name_he']} (term {t}, {s['otzer_classes']} classes) one of the HM authors "
                f"named in the evidence?", s['evidence'], None if kind == 'speaker_ambiguous' else {'hm_author_ids': []},
                'speakers', f'otzer_term:{t}')
            if kind == 'speaker_ambiguous':
                for sh in sorted(x for x, v in of_class.items() if v[0] == s['speaker_id']):
                    add('attribution', 1, [f'otzer_class:{sh}'], f"Which HM author is the speaker of otzer class "
                        f"{sh} '{shiurim[sh]['display_title']}'?", s['evidence'], None, 'attributions',
                        f'otzer_class:{sh}')
        elif s['method'] == 'strong':
            t = s['otzer_term_ids'][0]
            add('speaker_strong_check', 3, [f'otzer_term:{t}'], f"Confirm otzer term {t} is HM {s['name_en']}",
                s['evidence'], {'hm_author_ids': s['hm_author_ids']}, 'speakers', f'otzer_term:{t}')
    of_author = ctx.state['speakers.of_author']
    by_name = collections.defaultdict(list)
    for a in authors.values():
        toks = norm.name_tokens(a['name_he'] or '')
        if toks:
            by_name[tuple(toks)].append(a['id'])
    for name, aids in sorted(by_name.items()):
        aids = sorted(aids)
        if len(aids) > 1 and len({of_author.get(a) for a in aids}) > 1:
            add('speaker_hm_duplicate', 1, [f'hm_author:{a}' for a in aids],
                f'Are HM authors {aids} one person?',
                '; '.join(f"{a}: {authors[a]['name_he']} / {authors[a]['name_en']}" for a in aids), 'merge',
                'speakers', 'hm_authors:' + ','.join(map(str, aids)))

    # attributions and language conflicts from flags
    media = inp.by_key('oz_media')
    frefs = ctx.state['flags.refs']
    mislabel = {}
    for f in ctx.rows('flags'):
        c, rid = f['code'], f['rid']
        sugg = {'speaker_id': f['suggested_speaker_id']} if f['suggested_speaker_id'] is not None else None
        if c in ('hm_filename_names_other_speaker', 'hm_memorial_slug'):
            if c == 'hm_memorial_slug':
                continue                       # the slug names the person honoured: nothing to decide
            add('attribution', 1, [rid], f'Who is the speaker of HM item {rid}?', f['detail'], sugg,
                'attributions', f'hm_item:{rid}')
        elif c in ('otzer_filename_names_other_speaker', 'otzer_no_speaker', 'otzer_id3_artist_conflict'):
            cl = media[ids.split_rid(rid)[1]]['head_id']
            if not isinstance(cl, int) or cl not in shiurim:
                continue
            add('attribution', 1, [rid], f"Who is the speaker of otzer class {cl} '{shiurim[cl]['display_title']}'?",
                f['detail'], sugg, 'attributions', f'otzer_class:{cl}')
        elif c == 'same_bytes_different_author':
            refs = frefs[f['key']]
            add('attribution', 2, refs, f'Identical files credited to different speakers: who is the speaker of '
                f'HM item {rid}?', f['detail'], sugg, 'attributions', f'hm_item:{rid}')
        elif c == 'possible_mislabel':
            a, b = sorted(frefs[f['key']])
            mislabel[(a, b)] = f['detail']
        elif c == 'lang_conflict':
            add('language', 2, [rid], f'What language is recording {rid} spoken in (otzer says לשון הקודש, HM '
                'files it under Yiddish)?', f['detail'], 'yi', 'language', f'rid:{rid}')
    # near pairs: one row per pair; a pair filed in two places is a possible_mislabel row instead
    for kind, a, b in ctx.state['clusters.edges']:
        if kind not in ('hm_near', 'otzer_near', 'hm_near_weak'):
            continue
        if (a, b) in mislabel:
            add('possible_mislabel', 3, [a, b], f'{a} and {b} look like one recording filed in two places: are '
                'they the same recording, and which place is right?', mislabel[(a, b)], None, 'clusters',
                f'pair:{a},{b}')
        else:
            k = 'cluster_near_weak' if kind == 'hm_near_weak' else 'cluster_near'
            add(k, 3, [a, b], f'Are recordings {a} and {b} the same recording ({kind})?', kind,
                'confirm' if k == 'cluster_near' else None, 'clusters', f'pair:{a},{b}')

    # matches: tier B per class, orphan B files, multi-hit targets
    cm = {r['otzer_shiur_id']: r for r in ctx.rows('class_matches')}
    items = inp.by_key('hm_items')
    byc = collections.defaultdict(list)
    for m in ctx.rows('matches'):
        if m['tier'] == 'B':
            byc[m['otzer_shiur_id']].append(m)
    for sh, ms in sorted(byc.items(), key=lambda kv: (kv[0] is None, kv[0] or 0)):
        if sh is None:
            for m in ms:
                add('match_file', 2, [m['rid'], m['hm_item_id']], f"Is otzer file {m['otzer_media_id']} HM item "
                    f"{m['hm_item_id']}?", f"dd {m['dd']}, J {m['j']}, perek {m['perek_match']}, method {m['method']}",
                    {'hm_item_id': m['hm_item_id']}, 'matches', f"file:{m['otzer_media_id']}")
            continue
        cats = collections.Counter((items[m['hm_item_id']]['category_ids'] or [None])[0] for m in ms)
        a = cm.get(sh)
        sugg = {'hm_category_id': a['hm_category_id'], 'part_offset': a['part_offset']} if a and not a['accepted'] \
            else {'hm_category_id': cats.most_common(1)[0][0], 'part_offset': 0}
        ev = (f"{len(ms)} tier-B files; methods {dict(collections.Counter(m['method'] for m in ms))}; HM categories "
              f"{dict(cats.most_common(3))}" + (f"; alignment {a['aligned']}/{a['parts']} in {a['hm_category_id']}"
                                                if a else ''))
        add('match_class', 2, [m['rid'] for m in ms], f"Is otzer class {sh} '{shiurim[sh]['display_title']}' the "
            f'HM recordings suggested?', ev, sugg, 'matches', f'class:{sh}')
    hit = collections.defaultdict(list)
    for m in ctx.rows('matches'):
        if m['tier'] in ('A', 'B') and m['hm_item_id'] is not None:
            hit[m['hm_cluster_id'] or m['hm_item_id']].append(m)
    for tgt, ms in sorted(hit.items()):
        if len(ms) > 1:
            ms = sorted(ms, key=lambda m: (m['tier'], -(m['score'] or 0), m['rid']))
            nA = sum(1 for m in ms if m['tier'] == 'A')
            add('match_multi_hit', 1 if nA > 1 else 2, [tgt] + [m['rid'] for m in ms],
                f'HM recording {tgt} is matched by {len(ms)} otzer files ({nA} tier A): which one is it? '
                f"(reject the others; the row's key is the weakest)",
                ', '.join(f"{m['otzer_media_id']} ({m['tier']} {m['method']} score {m['score']})" for m in ms),
                'reject', 'matches', f"file:{ms[-1]['otzer_media_id']}")

    # language: otzer series labelled לשון הקודש of a speaker with at least LANG_MIN lang_conflict flags (tier-A
    # pairs where a לשון הקודש-labelled otzer file is in HM's Yiddish library): YK, Ofen and Gopin today
    spk_of = ctx.state['matches.speaker']
    conflicts = collections.Counter(spk_of.get(ids.split_rid(f['rid'])[1]) for f in ctx.rows('flags')
                                    if f['code'] == 'lang_conflict')
    for s in ctx.rows('series'):
        n = conflicts.get(s['speaker_id'], 0) if s['speaker_id'] is not None else 0
        if s['src'] == 'otzer' and 'לשון הקודש' in s['label'] and n >= LANG_MIN:
            add('language_series', 2, [s['ser_id']], f"What language is otzer series {s['ser_id']} ({s['label']}) "
                'spoken in?', f"{s['units']} classes, {s['recordings']} files, {s['hours']} h; {n} of this "
                "speaker's לשון הקודש-labelled files matched HM items in its Yiddish library", 'yi', 'language',
                f"ser:{s['ser_id']}")

    # subjects
    for r in ctx.state.get('subjects.label_review', []):
        add('label_needs_review', 3, [f"lk:{r['lk']}"], f"Is '{r['label']}' ({r['kind']}) {r['sid']}?",
            f"context {r.get('context')}; confidence {r.get('confidence')}; mapper {r.get('mapper')}", r['sid'],
            'subjects', f"lk:{r['lk']}")
    for q in ctx.state.get('subjects.unmapped_labels', []):
        rule = q.get('rule_sids') or []
        add('unmapped_label', 3, [f"lk:{q['lk']}"], f"Which subject is '{q['label']}' ({q['kind']})?",
            f"contexts {(q.get('contexts') or [])[:3]}; {q.get('sources')} sources, {q.get('items')} items; "
            f"candidate list {q.get('candidates')}; rules gave {rule}", rule or None,
            'subjects', f"lk:{q['lk']}")

    # stale overrides
    for name, d, where in ov.stale:
        add('stale_override', 2, [where], f'{where} no longer changes anything: remove it?',
            json.dumps(d, ensure_ascii=False), None, name, d['key'])

    # pipeline d1-7: where the external lists differ from the hand-made hemshech list (ext_sources.review_rows);
    # the decision is an edit of data/vocab/hemshechim.json, not an override, so these rows stay open
    for q in ctx.state.get('ext_sources.review_rows', []):
        key = hk.canon_key(q['kind'], [q['override_key'].replace(',', ';')])
        if key in rows:
            continue
        rows[key] = {'key': key, 'kind': q['kind'], 'priority': q['priority'], 'refs': [str(r) for r in q['refs']][:60],
                     'question': q['question'][:400], 'evidence': q['evidence'][:700],
                     'suggested': None if q['suggested'] is None else json.dumps(q['suggested'], ensure_ascii=False),
                     'status': 'open', 'override_file': VOCAB_HEMSHECHIM, 'override_key': q['override_key']}

    out = sorted(rows.values(), key=lambda r: r['key'])
    ctx.emit('review', out, 'key')
    c = collections.Counter(r['kind'] for r in out)
    for k, v in c.items():
        ctx.fact(f'review_{k}', v)
    ctx.fact('review_open', sum(1 for r in out if r['status'] == 'open'))
    ctx.log(f'{len(out)} review rows: {dict(sorted(c.items()))}')
