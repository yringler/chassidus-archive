"""Stage `flags`: misattribution and consistency flags (SPEC 4.7). Flags never change a speaker; only
overrides/attributions.json does.

Codes (one row per flagged recording, or per group/pair with its smallest rid):
  hm_filename_names_other_speaker  B  an HM file name names another author: a name run after `reb`/`rabbi`
                                      (`..._reb_moshe_gourarie_mr504_...`) found in the table of file-name
                                      names (`filename_names`), which the item's own author does not hold
  hm_memorial_slug                 C  the same, but the item is a memorial/shloshim event (the slug names
                                      the person honoured): title, path or file name says so
  otzer_filename_names_other_speaker  B  per class: a part's file name holds another otzer speaker's name
  otzer_no_speaker                 B  per class with no presenter; suggests a speaker whose unique surname
                                      appears in the file name
  otzer_id3_artist_conflict        B  ID3 artist whose files (n >= 20) are >= 90% one speaker, on a file of
                                      another speaker
  same_bytes_different_author      B  HM items with identical bytes (MD5) whose authors differ, by author_id
                                      or by the author slug in the file name (e.g. 5252/48928)
  possible_mislabel                C  near-duplicate pair filed in different places: HM pairs in the same
                                      library whose categories differ but carry the same label; otzer pairs
                                      in classes with different books (litwork)
  lang_conflict                    B  tier-A match where otzer says לשון הקודש and the HM item is in yi
  otzer_same_bytes_different_title B  (gap 10, pairing.py) two otzer files with one MD5 whose titles name
                                      different maamarim: a wrong file at the source, left unmerged

Emits: flags (key = hash of 'code|refs'); re-emits recordings with the codes in its `flags` column.
ctx.state: 'flags.refs' {flag key: every rid the flag names} (review and transcripts read pairs from it).
"""
import collections
import re

import ids
import norm
import xref

OVERRIDES = ()
MEMORIAL = re.compile(r'שלושים|יארצייט|יאָרצייט|הילולא|אזכרה|לזכר|ז"ל|ע"ה|yahrzeit|memorial|seudas_30|shloshim',
                      re.I)


def slug(name):
    n = re.sub(r'\(.*?\)', '', name or '').strip().lower()
    return re.sub(r'[^a-z0-9]+', '_', n).strip('_')


# --- who an HM file name names (since 2026-12-18; docs/speakers.md "File-name names")
# HM file names carry the teacher after a title word: `..._page_116_reb_moshe_gourarie_mr504_part_1`,
# `... - reb fishel oster - 5785 - lt265`, `..._--_rabbi_sholom_charitonow_--_...`. A name run is the
# letters-only words after `reb`/`rabbi`/`harav`, up to the first word with a digit or a STOP word. Each run
# found in HM file names is one of a speaker's file-name names when that speaker's items (HM authors mapped
# to speakers, so the two author ids of one merged speaker count together) hold it on MIN_ITEMS items and on
# SHARE of all items carrying it; each author's name_en (title and brackets dropped, 2+ words) also counts,
# unless the files gave that run to someone. A file name names a speaker when one of its runs, or the
# longest prefix of a run (2+ words), is in the table.
TITLE_WORDS = ('reb', 'rabbi', 'harav')
STOP = {'part', 'page', 'side', 'lesson', 'chapter', 'shiur', 'class', 'sicha', 'maamar', 'tanya', 'the', 'and',
        'on', 'in', 'of', 'for', 'at', 'his', 'mp3', 'kislev', 'tishrei', 'cheshvan', 'teves', 'tevet', 'shevat',
        'adar', 'nisan', 'iyar', 'sivan', 'tamuz', 'av', 'elul'}
MIN_ITEMS, SHARE = 3, 0.8


def fn_words(fn):
    return [w for w in re.split(r'[^a-z0-9]+', (fn or '').lower()) if w]


def name_runs(fn):
    """The name runs of a file name: tuples of words after a title word (at most 4)."""
    w = fn_words(fn)
    out = []
    for i, x in enumerate(w):
        if x not in TITLE_WORDS:
            continue
        run = []
        for y in w[i + 1:i + 5]:
            if not y.isalpha() or y in STOP or y in TITLE_WORDS:
                break
            run.append(y)
        if len(run) >= 2:
            out.append(tuple(run))
    return out


def filename_names(items, authors, speaker_of):
    """{name run: speaker_id}: each speaker's file-name names (rule above). speaker_of: {author id: speaker}."""
    held = collections.defaultdict(collections.Counter)
    for r in items:
        for run in set(name_runs(r['file_name'])):
            held[run][speaker_of.get(r['author_id'])] += 1
    table = {}
    for run, c in held.items():
        a, n = c.most_common(1)[0]
        if a and n >= MIN_ITEMS and n / sum(c.values()) >= SHARE:
            table[run] = a
    for a, r in authors.items():
        run = tuple(fn_words(re.sub(r'\(.*?\)', '', r.get('name_en') or '')))
        if run and run[0] in TITLE_WORDS:
            run = run[1:]
        if len(run) >= 2:
            if speaker_of.get(a) is not None:
                table.setdefault(run, speaker_of[a])
    return table


def named_authors(fn, table):
    """[(speaker_id, run)] that a file name names, each run once, by table lookup of the run or its longest
    prefix of 2+ words."""
    out = []
    for run in name_runs(fn):
        for k in range(len(run), 1, -1):
            if run[:k] in table:
                out.append((table[run[:k]], '_'.join(run[:k])))
                break
    return out


def run(ctx):
    inp = ctx.inputs
    hk = ids.HashKeys('flags')
    rows = []
    of_author = ctx.state['speakers.of_author']
    of_class = ctx.state['speakers.of_class']
    of_term = ctx.state['speakers.of_term']
    items = inp.by_key('hm_items')
    media = inp.by_key('oz_media')

    all_refs = []                               # (code, every rid the flag names)

    def add(code, refs, detail, sugg, tier):
        all_refs.append((code, refs))
        rows.append({'key': hk.canon_key(code, refs), 'rid': refs[0], 'code': code, 'detail': detail[:600],
                     'suggested_speaker_id': sugg, 'tier': tier})

    # HM file names naming another author
    table = filename_names(inp.hm_items, inp.by_key('hm_authors'), of_author)
    ctx.state['flags.filename_names'] = table
    for r in inp.hm_items:
        fn = (r['file_name'] or '').lower()
        hits = named_authors(fn, table)
        own = of_author.get(r['author_id'])
        if not hits or own in {sp for sp, _ in hits}:
            continue
        sp, run = hits[0]
        cids = r['category_ids'] or []
        text = ' '.join([r['title'] or '', fn] + (xref.hm_cat_titles(ctx, cids[0]) if cids else []))
        mem = bool(MEMORIAL.search(norm.unify_quotes(text)))
        add('hm_memorial_slug' if mem else 'hm_filename_names_other_speaker', [ids.rid_hm(r['id'])],
            f"author {r['author_id']}; file name names {run} (speaker {sp}): {r['file_name']}",
            sp, 'C' if mem else 'B')

    # otzer file names naming another speaker; classes with no speaker
    terms = inp.oz_terms['oz_presenter']
    tslug = {}
    surname = collections.defaultdict(set)
    for t in terms:
        toks = norm.name_tokens(t['name'])
        if len(toks) >= 2:
            tslug[t['id']] = '-'.join(toks)
            surname[norm.skel_token(toks[-1])].add(t['id'])
    for s in inp.oz_shiurim:
        parts = [p for p in s['part_ids'] if p in media]
        names = [xref.oz_filename(media[p]['url']) for p in parts]
        head = ids.rid_otzer(s['shiur_id'])
        if not s['presenter_ids']:
            toks = set()
            for n in names:
                w = [x for x in re.split(r'[-_\s]+', norm.unify_quotes(norm.strip_marks(n))) if x]
                for i, x in enumerate(w[:-1]):
                    if x in norm.TITLES:              # the word after הרב / הרה"ח names the speaker
                        toks |= {norm.skel_token(y) for y in w[i + 1:i + 3] if y not in norm.TITLES}
            cand = sorted({t for k in toks if len(k) >= 3 and len(surname.get(k, ())) == 1 for t in surname[k]})
            sugg = of_term[cand[0]] if len(cand) == 1 else None
            add('otzer_no_speaker', [head], f"class {s['shiur_id']} '{s['display_title']}' has no speaker; "
                f"file: {names[0] if names else ''}" + (f'; names term {cand[0]}' if sugg else ''), sugg, 'B')
            continue
        own = s['presenter_ids'][0]
        other = sorted({t for n in names for t, sl in tslug.items() if t != own and sl in n})
        if other:
            add('otzer_filename_names_other_speaker', [head],
                f"class {s['shiur_id']} speaker term {own}; file name names term {other[0]} ({tslug[other[0]]})",
                of_term[other[0]], 'B')

    # ID3 artist majority conflicts
    spk_of = ctx.state['matches.speaker']
    by_artist = collections.defaultdict(list)
    for r in inp.oz_media_id3:
        a = ' '.join((r['id3_artist'] or '').lower().split())
        if a and r['id'] in spk_of and spk_of[r['id']] is not None:
            by_artist[a].append(r['id'])
    for a, fids in sorted(by_artist.items()):
        c = collections.Counter(spk_of[f] for f in fids)
        top, n = c.most_common(1)[0]
        if len(fids) >= 20 and n / len(fids) >= 0.9:
            for f in fids:
                if spk_of[f] != top:
                    add('otzer_id3_artist_conflict', [ids.rid_otzer(f)],
                        f"ID3 artist '{a}' is speaker {top} on {n} of {len(fids)} files; this file is {spk_of[f]}",
                        top, 'B')

    # identical bytes, different authors (by author_id, or by the author a file name's slug names)
    def named(i):                               # the speaker the file name names, else the author's
        hits = named_authors(items[i]['file_name'], table)
        return hits[0][0] if hits else of_author.get(items[i]['author_id'])
    by_md5 = collections.defaultdict(list)
    for i, md5 in xref.hm_md5(ctx).items():
        if i in items:
            by_md5[md5].append(i)
    for md5, g in sorted(by_md5.items(), key=lambda kv: min(kv[1])):
        by_id = {items[i]['author_id'] for i in g} - {0, None}
        by_name = {named(i) for i in g} - {0, None}
        if len(g) > 1 and (len(by_id) > 1 or len(by_name) > 1):
            g = sorted(g)
            add('same_bytes_different_author', [ids.rid_hm(i) for i in g],
                'items ' + ', '.join(f"{i} (author {items[i]['author_id']}, file names {named(i)})" for i in g),
                None, 'B')

    # possible mislabels among near-duplicate pairs
    cats = inp.by_key('hm_categories')
    for kind, a, b in ctx.state['clusters.edges']:
        if kind in ('hm_near', 'hm_near_weak'):
            ca, cb = (items[a]['category_ids'] or [None])[0], (items[b]['category_ids'] or [None])[0]
            if ca in cats and cb in cats and ca != cb and cats[ca]['lang'] == cats[cb]['lang'] \
                    and norm.norm(cats[ca]['title']) == norm.norm(cats[cb]['title']):
                add('possible_mislabel', [a, b], f'{kind} pair filed as {xref.hm_path(ctx, ca)} | '
                    f'{xref.hm_path(ctx, cb)}', None, 'C')
        elif kind == 'otzer_near':
            ma, mb = media[ids.split_rid(a)[1]], media[ids.split_rid(b)[1]]
            if ma['head_id'] != mb['head_id'] and ma['litwork'] and mb['litwork'] and ma['litwork'] != mb['litwork']:
                add('possible_mislabel', [a, b], f"otzer_near pair in books '{ma['litwork']}' | '{mb['litwork']}'",
                    None, 'C')

    # language label conflicts on tier-A matches
    for r in ctx.rows('matches'):
        if r['tier'] == 'A' and media[r['otzer_media_id']]['lang'] == 'לשון הקודש' \
                and 'yi' in xref.hm_langs(ctx, items[r['hm_item_id']]):
            add('lang_conflict', [r['rid']], f"otzer lang לשון הקודש; HM item {r['hm_item_id']} is in the yi library",
                None, 'B')

    # --- gap 10 (pairing.py, team 6): same bytes, different maamarim; the clusters stage left the pair unmerged
    for a, b in ctx.state.get('pairing.md5_conflicts', []):
        ma, mb = media[ids.split_rid(a)[1]], media[ids.split_rid(b)[1]]
        add('otzer_same_bytes_different_title', [a, b],
            f"same MD5, different maamarim: '{ma['title']}' | '{mb['title']}'", None, 'B')
    # --- end gap 10

    rows.sort(key=lambda r: r['key'])
    ctx.emit('flags', rows, 'key')
    ctx.state['flags.refs'] = {hk.canon_key(code, refs): list(refs) for code, refs in all_refs}
    if ctx.has('recordings'):                   # recordings runs first; add the flag codes to its rows
        codes = collections.defaultdict(set)
        for code, refs in all_refs:
            for x in refs:
                codes[x].add(code)
        rec = []
        for r in ctx.rows('recordings'):
            if r['rid'] in codes:
                r = dict(r, flags=sorted(codes[r['rid']]) + [x for x in r['flags'] if x.startswith('from_title')])
            rec.append(r)
        ctx.emit('recordings', rec, 'rid')
    c = collections.Counter(r['code'] for r in rows)
    for k, v in c.items():
        ctx.fact(f'flags_{k}', v)
    ctx.log(f'{len(rows)} flags: {dict(sorted(c.items()))}')
