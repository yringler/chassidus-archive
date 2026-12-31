"""data/items/ + data/audio_pass/ -> data/archive_ids/, data/series/, data/archive_review/, data/archive_ids.json: the
archive's ids for every video of the @chassidus channel, so the sites' data build can carry the channel in without
reading any text.

    python3 -I ytchassidus/scripts/archive_ids.py

Reads (all committed): data/items, playlists, descriptions, audio_pass, overlap_items, new_speakers and
archive_map.json, overrides/pieces.json (hand-made); unified/data/subjects, pieces, recordings, clusters and vocab/works.json; chasidut's
archive_ids (the items a skipped copy is the same as) and its rules (ingest_rules.CR, read-only). Writes nothing outside
data/.

What each column is and how it was derived: data/README.md "archive_ids"; the decisions (where the channel enters,
which copies cluster) and the counts: docs/archive-ingest.md. The rules are in ingest_rules.py (and chasidut's
archive_rules.py); tests: python3 -I ytchassidus/scripts/test_archive_ids.py.
"""
from __future__ import annotations

import collections
import datetime
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
MONO = os.path.dirname(PROJ)
sys.path.insert(0, HERE)
import shards  # noqa: E402  (ytchassidus's; chasidut's archive_ids gets this same module)
import ingest_rules as IR  # noqa: E402

CR = IR.CR
CA = IR._load_chasidut('archive_ids', 'chasidut_archive_ids')   # passes_and_events, series_lang: the same rules
AP = IR._load_chasidut('archive_place', 'archive_place')        # the maamar a title names (Placer)
YR = IR.load_own_rules()                                        # ytchassidus/scripts/rules.py: the name rule

BY = 'ytchassidus/scripts/archive_ids.py'
DATA = os.path.join(PROJ, 'data')
UDATA = os.path.join(MONO, 'unified', 'data')
CDATA = os.path.join(MONO, 'chasidut', 'data')

PREFIX_FACET = CA.PREFIX_FACET
FACETS = CA.FACETS
# strongest first: a row's subject_method is the strongest method among its sids
METHOD_RANK = ['transcript', 'yoelchazara_match', 'playlist_map', 'playlist_rule', 'title_work_over_playlist', 'title_year_over_playlist', 'title_hadran', 'title_sefer_year', 'title_classifier', 'title_genre_word', 'title_chazara', 'title_day', 'title_work_alias',
               'title_parsha_word', 'title_parsha_bare', 'title_day_window', 'ls_title', 'ls_playlist', 'title_mitzva', 'hemshech_work', 'hemshech',
               'hemshech_maamar', 'dibur_title', 'dibur_title_variant', 'dibur_title_speaker', 'dibur_title_other_section',
               'dibur_title_en', 'dibur_title_en_variant', 'dibur_title_en_speaker', 'dibur_words_year', 'piece_section',
               'work_parsha_section', 'sefer_year_section', 'maamar_year_rebbe', 'title_topic_class_on', 'subject_parent', 'work_parent', 'work_author', 'work_rebbe', 'work_genre',
               'farbrengen_class_year']
SAME_SRCS = ('hm', 'otzer', 'chasidut', 'gurari', 'zichronos', 'baras', 'mgourarie')
LANG_MIN_ROWS, LANG_MIN_SHARE = CA.LANG_MIN_ROWS, CA.LANG_MIN_SHARE
SERIES_MAX = 400            # AGENTS.md: no list past 2 pages of 200; a larger playlist-speaker series is split by upload year

COLS = ['key', 'video_id', 'unified_speaker_id', 'unified_speaker_method', 'speaker_method', 'co_speakers', 'speaker_title',
        'speaker_title_method', 'speaker_name', 'new_speaker'] + FACETS + [
    'subject_methods', 'subject_method', 'playlist_pn', 'series_key', 'series_method', 'series_pos', 'part_no',
    'part_no_method', 'taught_year', 'recorded_date', 'recorded_cal', 'date_precision', 'date_method', 'date_ceiling',
    'date_ceiling_method', 'spoken_lang', 'spoken_lang_method', 'spoken_lang_catalog', 'spoken_lang_catalog_method',
    'spoken_lang_held', 'duration_s', 'quality', 'audio_status',
    'audio_url_method', 'audio_bytes', 'same_as_src', 'same_as_id', 'same_as_ids', 'same_as_rid', 'same_as_method',
    'same_as_tier', 'same_as_score', 'main_method', 'pass_key', 'pass_year', 'pass_pos', 'pass_method', 'pass_work', 'pass_cycle',
    'course', 'course_key', 'course_method', 'course_join', 'course_name',
    'event_key', 'event_method']
SERIES_COLS = ['key', 'series_key', 'name', 'name_method', 'pn', 'playlist_id', 'playlist_title', 'speaker_id',
               'new_speaker', 'sids', 'members', 'hours', 'first_upload', 'last_upload', 'order_method', 'shape',
               'shape_method', 'work', 'lang', 'lang_method']
REVIEW_COLS = ['key', 'kind', 'item_key', 'detail', 'ids']


def read_json(path, default=None):
    if not os.path.exists(path):
        return default
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def load_map(known, pns):
    """archive_map.json, checked: every sid is unified's, every key a playlist, every shape one of IR.SHAPES."""
    m = read_json(os.path.join(DATA, 'archive_map.json'))
    bad = []
    for k, e in m['playlists'].items():
        if int(k) not in pns:
            bad.append(f'playlists[{k}]: no such playlist')
        for s in e.get('sids', []):
            if s not in known or s.split(':', 1)[0] not in PREFIX_FACET:
                bad.append(f'playlists[{k}]: {s} is not a unified subject')
        if e.get('shape') and e['shape'] not in IR.SHAPES:
            bad.append(f'playlists[{k}]: shape {e["shape"]!r}')
        if e.get('lang') and e['lang'] not in ('he', 'yi', 'en'):
            bad.append(f'playlists[{k}]: lang {e["lang"]!r}')
    if bad:
        raise SystemExit('archive_map.json:\n  ' + '\n  '.join(bad))
    return m


def best_cand(cands, src):
    """[id, score] of the best stage-2 score of `src` among an audio_pass row's candidates (not decoys); else None."""
    best = None
    for c in cands or []:
        if c[0] == src and c[2] == 'c' and c[5] is not None and (best is None or c[5] > best[1]):
            best = [c[1], c[5]]
    return best


def same_as_of(ap):
    """(src, id, method, tier, score) for an audio_pass row: a skipped copy is the chasidut item its best chasidut
    candidate is (`audio_chasidut`, tier A: the pass did not upload it because that item is ours already); `same` is
    the candidate it was the same as (`audio_<src>`, tier A); `unclear` its best candidate (`audio_<src>_unclear`, tier B,
    not clustered). Else all None."""
    if ap['state'] == 'skipped_copy':
        b = best_cand(ap['cands'], 'chasidut')
        if b and b[1] >= 0.7:
            return 'chasidut', b[0], 'audio_chasidut', 'A', b[1]
    if ap['verdict'] in ('same', 'unclear') and ap['same_as']:
        src, sid, score = ap['same_as']
        if src in SAME_SRCS:
            return (src, sid, f'audio_{src}', 'A', score) if ap['verdict'] == 'same' else \
                (src, sid, f'audio_{src}_unclear', 'B', score)
    return None, None, None, None, None


def date_fields(U, it, text_desc, pl_year, is_farbrengen):
    """The class date: a Gregorian date in the description (only with an exact upload day: chasidut's window rule
    is days before the upload), else a Hebrew date or year after 5752 in the title or description, 'שנת <year>' in the
    title, a farbrengen's two-letter year, else the class year a playlist title names. The window checks use the
    upload day where the watch page gave it; else the first capture that listed the video (a true upper bound: the
    listing's 'N years ago' is a lower one). -> (taught, rec_date, rec_cal, precision, method)."""
    exact = it['upload_date_method'] == 'watch_page'
    added = it['upload_date'] if exact else it['first_seen']
    if exact:
        g, gm = CR.gregorian_date(text_desc, added)
        if g:
            y, m, d = CR.hebrew_of(datetime.date.fromisoformat(g))
            return y, g, U.D.cal_sid(m, d), 'day', gm
    for src, text in (('title', it['title']), ('desc', text_desc)):
        y, m, d = CR.hebrew_date(text, added)
        if y:
            method = f'{src}_bare_year' if m == 'bare' else f'{src}_hebrew_{"date" if m else "year"}'
            if m and m != 'bare':
                return y, U.D.to_gregorian(y, m, d).isoformat(), U.D.cal_sid(m, d), 'day', method
            return y, None, None, 'hebrew_year', method
    y = CR.shnas_year(it['title'], added)
    if y:
        return y, None, None, 'hebrew_year', 'title_shnas_year'
    if is_farbrengen:
        for src, text in (('title', it['title']), ('desc', text_desc)):
            y = CR.short_year(text, added)
            if y:
                return y, None, None, 'hebrew_year', f'{src}_short_year'
    # a year the title (else the description) states outside chasidut's 2-year window: an older class uploaded later
    # (2026-12-21; ingest_rules.reupload_year)
    for src, text in (('title', it['title']), ('desc', text_desc)):
        y = IR.reupload_year(text, added)
        if y:
            return y, None, None, 'hebrew_year', f'{src}_year_reupload'
    if pl_year and datetime.date.fromordinal(U.D.new_year(pl_year)) <= datetime.date.fromisoformat(added) + datetime.timedelta(days=1):
        return pl_year, None, None, 'hebrew_year', 'playlist_year'
    return None, None, None, None, None


def audio_apart(audio):
    """{(video n, src, id)} the audio pass compared and found different (a candidate's best score below 0.4, its
    `different` line), and nothing else: a pair it never compared is not evidence."""
    out = set()
    for n, ap in audio.items():
        for c in ap.get('cands') or []:
            sc = c[5] if c[5] is not None else c[4]
            if c[2] == 'c' and sc is not None and sc < 0.4:
                out.add((n, c[0], c[1]))
    return out


def event_parts(rows, review, stats, chasidut, audio):
    """One evening in parts here and whole on HM, otzer or chasidut.net, or the other way round (unified
    pairing.event_pairs; owner, 2026-12-21). Copies: the channel's farbrengen videos not already a tier-A copy and not
    a stub. Targets, one source at a time: the archive's counted farbrengen rows (chasidut archive_ids
    archive_farbrengens) less those a tier-A video already joins, directly or through its chasidut item; chasidut's
    farbrengen items the sites count (not a tier-A copy, not WEAK) less those a tier-A video copies. A video that fits
    evenings in two sources, which are therefore not one recording, is left (`event_parts_ambiguous`). A pair the
    audio pass compared and found different blocks its group. A paired video becomes a tier-A copy of the target it
    overlaps most (`same_as_src`, `same_as_id`), every part in `same_as_ids`, method `event_parts`; review kind
    `event_parts`. Returns the summary; its `to_settle` lists the groups left for later (pairing.EVENT_NEAR,
    pairing.EVENT_OPEN)."""
    pairing = CR._load('pairing')
    audio_v = CA.event_audio('yt')
    arch, cluster_of = CA.archive_farbrengens()
    ap = audio_apart(audio)
    joined = set()
    for r in rows:
        if r['same_as_tier'] != 'A':
            continue
        if r['same_as_src'] in ('hm', 'otzer'):
            joined.add(cluster_of.get(r['same_as_id'], r['same_as_id']))
        elif r['same_as_src'] == 'chasidut':
            c = chasidut.get(r['same_as_id'])
            if c and c['same_as_tier'] == 'A':
                joined |= {cluster_of.get(x, x) for x in (c['same_as_rids'] or [c['same_as_rid']]) if x is not None}
    copied = {r['same_as_id'] for r in rows if r['same_as_tier'] == 'A' and r['same_as_src'] == 'chasidut'}
    copies = {}
    for r in rows:
        if 'genre:farbrengen' in r['genre'] and r['same_as_tier'] != 'A' and r['duration_s'] and 'stub' not in r['quality'] \
                and not r['co_speakers']:       # a joint evening is not the first speaker's own (HM and otzer give one each)
            keys = pairing.event_keys(r['unified_speaker_id'], r['cal'], r['taught_year'])
            if keys:
                copies[r['key']] = {'keys': keys, 'dur': r['duration_s'], 'part': r['part_no']}
    sources = {src: {rid: t for rid, t in arch[src].items() if cluster_of.get(rid, rid) not in joined}
               for src in ('hm', 'otzer')}
    sources['chasidut'] = {}
    for k, c in chasidut.items():
        if ('genre:farbrengen' in c['genre'] and not c['co_speakers'] and (c['same_as_tier'] != 'A' or c['main_method']) and c['duration_s'] and k not in copied
                and not set(c['quality']) & set(CA.WEAK)):
            keys = pairing.event_keys(c['unified_speaker_id'], c['cal'], c['taught_year'])
            if keys:
                sources['chasidut'][k] = {'keys': keys, 'dur': c['duration_s'], 'part': c['part_no']}
    fits, notes = collections.defaultdict(list), []
    for src, targets in sources.items():
        apart = {(n, i) for n, s_, i in ap if s_ == src}
        found = []
        for k, g in pairing.event_pairs(copies, targets, apart=apart, notes=found, audio=audio_v[src], day_notes=True).items():
            fits[k].append(dict(g, src=src, tdur=sum(targets[t]['dur'] for t in g['targets'] if t in targets)))
        notes += [(src, n) for n in found]
    by_key = {r['key']: r for r in rows}
    out = {}
    for k, gs in sorted(fits.items()):
        if len(gs) > 1 and sum(not g['main'] for g in gs) == 1:
            # inside a longer recording of one source, and itself longer than one of another (y-1sg: inside c-auc, holds
            # HM 12214): it joins the longer one, whose own check says what that one holds
            gs = [g for g in gs if not g['main']]
        if len(gs) > 1:
            stats['event_parts_ambiguous'] += 1
            review.append(('event_parts_ambiguous', k, 'fits ' + '; '.join(
                f'{g["src"]} {",".join(map(str, g["targets"]))} ({g["diff_s"]:+.0f} s)' for g in gs) + ': left', []))
            continue
        g = out[k] = gs[0]
        r = by_key[k]
        stats['same_' + (r['same_as_method'] or 'none')] -= 1
        stats['same_' + g['method']] += 1
        r.update({'same_as_src': g['src'], 'same_as_id': g['target'], 'same_as_ids': g['targets'],
                  'same_as_rid': g['target'] if g['src'] in ('hm', 'otzer') else None,
                  'same_as_method': g['method'], 'same_as_tier': 'A', 'same_as_score': None,
                  'main_method': g['method'] if g['main'] else ''})
        review.append((g['method'], k, f'{g["copies"]} video(s) of {r["event_key"] or "one evening"} = {g["src"]} '
                       f'{",".join(map(str, g["targets"]))}: {g["tdur"]:.0f} s against this side\'s '
                       f'{g["tdur"] - g["diff_s"]:.0f} s ({g["diff_s"]:+.0f} s, {g["rel"]:.1%}); joins {g["target"]}'
                       + (f'; audio {g["audio"]}' if g['audio'] else '')
                       + (f'; this one is the main one, its extra audio at {g["extra"]} s' if g['main'] else ''), g['targets']))
    facts = CA.contained_facts(t for g in out.values() if g['main'] and g['src'] != 'chasidut' for t in g['targets'])
    for k, g in out.items():
        if g['main']:
            CA.carry_contained(by_key[k], [chasidut[t] if g['src'] == 'chasidut' else facts[t] for t in g['targets']])
    groups = {}
    for k, g in out.items():
        groups.setdefault((g['src'], tuple(g['targets'])), (g, []))[1].append(k)
    return {
        'rule': 'unified pairing.event_pairs: a farbrengen\'s videos and the counted rows of one other source under '
                f'one (speaker, day, class year), sums of lengths within {pairing.EVENT_TOL:.0%}',
        'items': len(out), 'groups': len(groups),
        'hours': round(sum(by_key[k]['duration_s'] for k in out) / 3600, 1),
        'by_source': dict(sorted(collections.Counter(s for s, _t in groups).items())),
        'by_method': {m: {'items': sum(g['method'] == m for g in out.values()),
                          'hours': round(sum(by_key[k]['duration_s'] for k, g in out.items() if g['method'] == m) / 3600, 1)}
                      for m in ('event_audio', pairing.LONGER, 'event_parts')},
        'audio': dict(sorted(collections.Counter(g['audio'] or 'none' for g, _ in groups.values()).items())),
        'shapes': dict(sorted(collections.Counter(f'{len(ks)}:{len(t)}' for (_s, t), (_g, ks) in groups.items()).items())),
        'abs_diff_s_max': max((abs(g['diff_s']) for g, _ in groups.values()), default=0),
        'ambiguous_items': stats['event_parts_ambiguous'],
        'to_settle': [x for x in (pairing.settle_note(
            n, src, lambda q: 'y-' + pairing.b36(q),
            (lambda t: 'c-' + pairing.b36(t)) if src == 'chasidut' else (lambda t: t), out) for src, n in notes) if x],
    }


def cur(sm, prefix):
    return sorted(s for s in sm if s.startswith(prefix))


def is_day(s):
    """A cal sid that is a day or a named day ('cal:05-10', 'cal:parshas_zachor'), not a month ('cal:05')."""
    return s.startswith('cal:') and not (len(s) == 6 and s[4:].isdigit())


def dibur_of(title):
    """The title from its ד"ה on ('החודש תרס"ו ד"ה ויולך הוי' את הים חלק א'' -> 'ויולך הוי' את הים חלק א''), or ''."""
    m = CR.DIBUR_MARK.search(CR.unified().N.unify_quotes(title or ''))
    return title[m.end():].strip() if m else ''


def hemshech_place(placer, title, works):
    """{'hemshech', 'maamar', 'method'} of the hemshech maamar a row of a hemshech's work studies, by unified's rule
    (hemshech.py `place`, as chasidut's `hemshech_*`): on the title, else on it from its ד"ה on; maamar None when neither
    names one. None for a row of no hemshech."""
    got = placer.hemshech(title, works)
    if got and not got[1] and dibur_of(title):
        got = placer.hemshech(dibur_of(title), works)
    return {'hemshech': got[0], 'maamar': got[1], 'method': got[2]} if got else None


def hemshech_of(placer, title, year):
    """The work sid of the hemshech (unified vocab/hemshechim.json) one of whose maamarim of `year` the title's ד"ה
    names, or None."""
    title = dibur_of(title)
    if not title:
        return None
    for h in placer.H.hemshechim:
        got = placer.hemshech(title, [h['work']])
        if got and got[1] and got[2] in ('opening', 'opening_unquoted') and \
                any(m['key'] == got[1] and m.get('year') == year for _rx, _pat, m, _urx in h['starts']):
            return h['work']
    return None


# Sefer HaMaamarim, by the shared name or as one Rebbe's (unified/scripts/authors.py), and a year of it
SEFER_HAMAAMARIM = re.compile(r'work:sefer_hamaamarim(_(?!melukat)[a-z]+)?')
YEAR_VOLUME = re.compile(r'sec:sefer_hamaamarim_([a-z]+):(\d{4})')


def fill_gaps(U, it, sm, add, pls, pl_info, known, sections, placer, stats, spk, by_year):
    """The rules of 2026-12-21 (docs/archive-ingest.md "Data gaps the mini-sites found"), in place on `sm`, after the
    playlists, the title classifier and the genre words, for the facets they left empty. Each sid records its method."""
    title = it['title']
    pns = [pn for pn, _ in pls]
    # a work the classifier does not read ('ספר של בינונים': Likkutei Amarim), where the row has no work or only the
    # alias's parent work (the playlist's Tanya), and the chapter the title gives in it
    for w, text in IR.work_alias(title):
        parent = w.rsplit('/', 1)[0]
        if any(x != parent and x.startswith(('work:', 'sec:')) for x in sm) or (sm and parent not in sm and cur(sm, 'work:')):
            continue
        add(w, 'title_work_alias')
        for s in CR.title_sids(text):
            if s.startswith('sec:' + w[5:] + ':'):
                add(s, 'title_work_alias')
    # the Rebbe's hadranim: a work of their own, in place of the Rambam a playlist or title gives ('Hadren On the Rambam')
    if IR.hadran(title, [int(s[5:]) for s in cur(sm, 'year:') if s[5:].isdigit()]) and 'work:hadranim' in known \
            and 'work:hadranim' not in sm:
        for s in [s for s in sm if s == 'work:rambam' or s.startswith('sec:rambam')]:
            del sm[s]
        add('work:hadranim', 'title_hadran')
    # Sefer HaMaamarim: the sefer's year where the title says it and the row has none; a maamar of a hemshech is the
    # hemshech's, not the year's sefer ('החודש תרס"ו ד"ה החודש הזה לכם': Hemshech Samach-Vav); else the sefer of its year
    shm = [s for s in cur(sm, 'work:') if SEFER_HAMAAMARIM.fullmatch(s)]     # the shared name, or one Rebbe's
    if shm and not any(SEFER_HAMAAMARIM.fullmatch('work:' + s.split(':')[1]) for s in cur(sm, 'sec:')):
        y = None
        if not cur(sm, 'year:'):
            y = IR.sefer_year(title) or next((y for pn in pns for y in [IR.sefer_year(pl_info[pn]['title'])] if y), None)
            if y:
                add(f'year:{y}', 'title_sefer_year')
        ys = [s[5:] for s in cur(sm, 'year:') if s[5:].isdigit()]
        if len(ys) == 1:
            hw = hemshech_of(placer, title, int(ys[0]))
            # the sefer of the row's own Rebbe, where it has one (Adar 5680 is the Rebbe Rashab's, the known 5680 is not)
            of = [s[6:] for s in cur(sm, 'rebbe:')]
            secs = [s for s in known if (m := YEAR_VOLUME.fullmatch(s)) and m[2] == ys[0] and (not of or m[1] in of)]
            if hw:
                for s in shm:
                    del sm[s]
                add(hw, 'hemshech_work')
                stats['hemshech_work'] += 1
            elif len(secs) == 1:
                add(secs[0], 'sefer_year_section')
            elif U.v.rebbe_of_year(int(ys[0])) and not cur(sm, 'rebbe:'):
                add(f'rebbe:{U.v.rebbe_of_year(int(ys[0]))}', 'maamar_year_rebbe')
        elif not ys and y and U.v.rebbe_of_year(int(y)) and not cur(sm, 'rebbe:'):    # a year unified has no subject for
            add(f'rebbe:{U.v.rebbe_of_year(int(y))}', 'maamar_year_rebbe')
    # the parsha: named after 'Parshas' anywhere; named alone in a playlist the map marks title_parsha (Parsha Insights)
    if not cur(sm, 'parsha:'):
        flagged = any(pl_info[pn]['title_parsha'] for pn in pns)
        ps, how = IR.he_parsha(title), 'title_parsha_word'
        if not ps and flagged:
            ps, how = IR.bare_parsha(title), 'title_parsha_bare'
        if not ps:
            ps, how = IR.bare_parsha(title, explicit=True), 'title_parsha_word'
        # a name standing alone: not where the title names a special day ('ד"ה כי תשא … פרשת שקלים')
        if not ps and flagged and not any(is_day(s) for s in sm):
            ps, how = IR.he_parsha(title, bare=True), 'title_parsha_bare'
        for p in ps:
            add(f'parsha:{p}', how)
        if ps:
            stats['parsha_' + how] += 1
    # a farbrengen's day: a farbrengen playlist says when it was held; a day from a playlist of classes for a day
    # ('שיעורים מיוחדים לראש השנה') is its theme, and is dropped when the two differ (y-47r: Chai Elul, not Rosh Hashana)
    days = [s for s in sm if is_day(s)]
    if 'genre:farbrengen' in sm and len(days) > 1:
        farb = {s for pn in pns if 'genre:farbrengen' in pl_info[pn]['sids'] for s in pl_info[pn]['sids'] if is_day(s)}
        if farb:
            for s in days:
                if s not in farb:
                    del sm[s]
                    stats['cal_dropped_for_farbrengen_playlist'] += 1
    # the topic a title names as what the class is on ('שיעור בי"ג עיקרים', archive_rules.class_on_topics)
    for s in CR.class_on_topics(title):     # also beside a topic the playlist gave: the title says it
        add(s, 'title_topic_class_on')
    # the day a title names, in English or Hebrew, where nothing gave the row a day
    if not any(is_day(s) for s in sm):
        got = IR.title_day_windows(title)
        for s in got:
            add(s, 'title_day_window')
        if got:
            stats['cal_title_day_window'] += 1
    # Torah Or, Likkutei Torah: the parsha's section of the work (the archive files their maamarim under it)
    if 'work:torah_or' in sm and cur(sm, 'parsha:') == ['parsha:pekudei']:
        # 2026-12-22: Torah Or ends at Vayakhel; Pekudei is Likkutei Torah's (unified subjects.py does the same)
        sm['work:likkutei_torah'] = sm.pop('work:torah_or')
    for w in ('torah_or', 'likkutei_torah'):
        if f'work:{w}' in sm and not cur(sm, f'sec:{w}:'):
            for p in cur(sm, 'parsha:'):
                s = f'sec:{w}:{p[7:]}'
                if s in known:
                    add(s, 'work_parsha_section')
    # Likkutei Sichos: the volume, and the sicha where the title gives its number and one parsha
    if 'work:likkutei_sichos' in sm and not cur(sm, 'sec:likkutei_sichos:'):
        ps = cur(sm, 'parsha:')
        names = []
        if len(ps) == 1:
            pv = U.v.parsha.get(ps[0][7:], {})
            names = [x for x in [pv.get('en', '')] + list(pv.get('aliases') or []) if x and x.isascii()]
        vol, num = IR.ls_volume_sicha(title, names, is_ls=True)
        how = 'ls_title'
        if not vol:         # else the volume its playlist is on ('לקוטי שיחות פרשת בשלח חלק ו'), when one names one
            vols = {IR.ls_volume_sicha(pl_info[pn]['title'], names) for pn in pns if not pl_info[pn]['title_parsha']}
            vols = {x for x in vols if x[0]}
            if len(vols) == 1:
                (vol, num), how = vols.pop(), 'ls_playlist'
        if vol and f'sec:likkutei_sichos:v{vol}' in known:
            add(f'sec:likkutei_sichos:v{vol}', how)
            if len(ps) == 1 and not cur(sm, 'piece:'):
                base = f'piece:likkutei_sichos:0:v{vol}_{ps[0][7:]}'
                sid = placer.alias.get(f'{base}_{num}' if num else base, f'{base}_{num}' if num else base)
                if sid in known:
                    add(sid, how)
        stats['ls_' + ('volume' if vol else 'none')] += 1
    # a maamar with no work: its Rebbe by its year (unified's rebbe_of_year, the rule unified places pieces by)
    if 'genre:maamar' in sm and not cur(sm, 'work:') and not cur(sm, 'rebbe:'):
        ys = [int(y[5:]) for y in cur(sm, 'year:') if y[5:].isdigit() and int(y[5:]) <= CR.LATE_YEAR]
        rb = U.v.rebbe_of_year(ys[0]) if len(ys) == 1 else None
        if rb and f'rebbe:{rb}' in known:
            add(f'rebbe:{rb}', 'maamar_year_rebbe')
    # the maamar itself, on unified's pieces: the hemshech maamar, else the title's ד"ה (or, for an English title, the
    # Hebrew opening EN_DIBUR gives) within the Torah Or / Likkutei Torah section or the Rebbe's year; never minted
    hem = hemshech_place(placer, title, cur(sm, 'work:'))
    if hem and hem['maamar']:
        for s0, m0 in placer.hemshech_sids(hem['hemshech'], hem['maamar']):
            if s0 in known and not (s0.startswith('piece:') and cur(sm, 'piece:')):
                add(s0, m0)
    if not cur(sm, 'piece:') and ('genre:maamar' in sm or any(w[5:] in AP.DIBUR_WORKS for w in cur(sm, 'work:'))):
        tries = [(title, '')]
        he = IR.en_dibur(title)
        if he:
            tries.append((f'ד"ה {he}', '_en'))
        for text, tag in tries:
            got, drop = placer.dibur(it['n'], text, '', cur(sm, 'work:'), cur(sm, 'sec:'), cur(sm, 'rebbe:'),
                                     cur(sm, 'year:'), speaker=spk)
            got = [(s0, m0) for s0, m0 in got if m0 != 'dibur_title_new' and s0 in known]
            if got:
                for s0 in drop:
                    sm.pop(s0, None)
                for s0, m0 in got:
                    add(s0, m0.replace('dibur_title', 'dibur_title' + tag) if tag else m0)
                stats['piece_' + got[0][1] + tag] += 1
                break
        if not cur(sm, 'piece:') and 'genre:maamar' in sm and 'genre:farbrengen' not in sm:
            s0 = IR.maamar_by_words(title, [int(s[5:]) for s in cur(sm, 'year:') if s[5:].isdigit()], by_year)
            if s0:
                add(s0, 'dibur_words_year')
                stats['piece_dibur_words_year'] += 1


def class_pairs(rows, review, stats, chasidut):
    """A class of the channel's that the audio check found to be a recording of HM, otzer or chasidut.net (event_audio.py
    kind `class`, chasidut archive_ids.class_audio): a tier-A copy, method `class_audio`. A video that holds the whole of
    the other and more is the main one (`main_method`, as in event_parts). Review kind `class_audio`; `class_audio_open`:
    the two share only part of their audio, left apart. A video that is a copy already keeps its own pairing. A second
    upload of one of the channel's own classes is a tier-A copy of the first (`same_as_src` `yt`, method `reupload`; review
    kind `reupload`)."""
    pairing = CR._load('pairing')
    got, open_ = CA.class_audio('yt')
    by_key = {r['key']: r for r in rows}
    out, mains, again = {}, {}, {}
    for k, (src, t, _v, _x) in sorted(got.items()):
        if src == 'yt' and by_key[k]['same_as_tier'] != 'A':
            again[k] = t[0]
    for k, t in again.items():
        while t in again:                       # the third upload is a copy of the first
            t = again[t]
        stats['same_' + (by_key[k]['same_as_method'] or 'none')] -= 1
        stats['same_reupload'] += 1
        by_key[k].update({'same_as_src': 'yt', 'same_as_id': t, 'same_as_ids': [t], 'same_as_rid': None,
                          'same_as_method': 'reupload', 'same_as_tier': 'A', 'same_as_score': None})
        review.append(('reupload', k, f'the channel has this class already: video {t}, the same audio', [t]))
    for k, (src, t, _v, extra) in sorted(got.items()):
        if src == 'yt':
            continue
        if by_key[k]['same_as_tier'] != 'A':
            out[k] = (src, t, extra)
            if extra and by_key[k]['duration_s'] > by_key.get(mains.get((src, *t)), {'duration_s': 0})['duration_s']:
                mains[(src, *t)] = k            # one main recording for one target: the longest
    facts = CA.contained_facts(t for (s, *ts) in mains if s != 'chasidut' for t in ts)
    for k, (src, t, extra) in out.items():
        r, main = by_key[k], mains.get((src, *t)) == k
        stats['same_' + (r['same_as_method'] or 'none')] -= 1
        stats['same_class_audio'] += 1
        r.update({'same_as_src': src, 'same_as_id': t[0], 'same_as_ids': t,
                  'same_as_rid': t[0] if src in ('hm', 'otzer') else None,
                  'same_as_method': 'class_audio', 'same_as_tier': 'A', 'same_as_score': None,
                  'main_method': pairing.LONGER if main else ''})
        if main:
            CA.carry_contained(r, [chasidut[i] if src == 'chasidut' else facts[i] for i in t])
        review.append(('class_audio', k, f'one class of course {r["course"]}: {src} {",".join(map(str, t))}, by the audio'
                       + (f'; this one is the main one, its extra audio at {extra} s' if main else ''), t))
    for k, src, t, why in open_:
        if by_key[k]['same_as_tier'] != 'A':
            review.append(('class_audio_open', f'{k}|{src}|{t[0]}', f'{src} {",".join(map(str, t))} shares audio with it, but {why}', t))
    return {'reuploads': len(again), 'reupload_hours': round(sum(by_key[k]['duration_s'] for k in again) / 3600, 1),
            'items': len(out), 'hours': round(sum(by_key[k]['duration_s'] for k in out) / 3600, 1), 'main': len(mains),
            'by_source': dict(sorted(collections.Counter(s for s, _t, _x in out.values()).items()))}


def build():
    U = CR.unified()
    IDS = CR._load('ids')
    CA.IDS = IDS
    items = shards.read_shards(os.path.join(DATA, 'items'))
    playlists = {p['pn']: p for p in shards.read_shards(os.path.join(DATA, 'playlists'))}
    pl_by_id = {p['playlist_id']: p for p in playlists.values()}
    desc = collections.defaultdict(list)
    for d in sorted(shards.read_shards(os.path.join(DATA, 'descriptions')), key=lambda d: (d['n'], d['part'])):
        desc[d['n']].append(d['text'])
    audio = {r['n']: r for r in shards.read_shards(os.path.join(DATA, 'audio_pass'))}
    overlap = {r['n']: r for r in shards.read_shards(os.path.join(DATA, 'overlap_items'))}
    new_spk = {s['new_speaker']: s for s in shards.read_shards(os.path.join(DATA, 'new_speakers'))}
    # the channel's new teachers in unified (2026-12-21, unified/scripts/source_speakers.py): a row of their own
    # (`source_teacher`) or merged into an existing speaker (`source_teacher_merged`); held ones are not listed
    new_unified = {}
    for s in shards.read_shards(os.path.join(UDATA, 'speakers')):
        for x in s.get('source_ids') or []:
            src, _, local = x.partition(':')
            if src == 'ytchassidus':
                new_unified[int(local)] = (s['speaker_id'],
                                           'source_teacher' if s['method'] == 'source_teacher' else 'source_teacher_merged')
    subject_rows = shards.read_shards(os.path.join(UDATA, 'subjects'))
    known = {r['sid'] for r in subject_rows}
    parent_sid = {r['sid']: r['parent_sid'] for r in subject_rows}
    piece_alias = {}
    for p in shards.read_shards(os.path.join(UDATA, 'pieces')):
        for a in p.get('alias_sids') or []:
            piece_alias[a] = p['sid']
    sections = CR.section_index(subject_rows)
    by_year = IR.pieces_by_year(known)
    works = {w['id']: w for w in read_json(os.path.join(UDATA, 'vocab', 'works.json'))['works']}
    amap = load_map(known, set(playlists))
    chasidut = {r['key']: r for r in shards.read_shards(os.path.join(CDATA, 'archive_ids'))}
    # the maamar a title names, on unified's own pieces only (2026-12-21): chasidut's placement rule
    # (archive_place.Placer: hemshech maamar, ד"ה words within a Torah Or / Likkutei Torah section or a Rebbe's year),
    # over a copy of the vocabulary, so nothing it would mint reaches this table
    speaker_pieces = collections.defaultdict(collections.Counter)
    rec_rows = shards.read_shards(os.path.join(UDATA, 'recordings'))
    for r in rec_rows:
        if r.get('piece_sid') and r.get('speaker_id') is not None:
            speaker_pieces[r['speaker_id']][r['piece_sid']] += 1
    piece_rows = shards.read_shards(os.path.join(UDATA, 'pieces'))
    placer = AP.Placer(U, subject_rows, piece_rows, set(known), dict(parent_sid),
                       read_json(os.path.join(UDATA, 'vocab', 'hemshechim.json')), speaker_pieces)
    speaker_rows = list(shards.read_shards(os.path.join(UDATA, 'speakers')))
    name_variants = YR.speaker_variants(speaker_rows)
    # the names the channel's rule does not read (2026-12-22): spellings of an archive speaker (ingest_rules.TitleSpeakers)
    chi = {it['key']: it for it in shards.read_shards(os.path.join(CDATA, 'items'))}
    names = IR.TitleSpeakers(speaker_rows, [it['title'] for it in items] + [t for it in chi.values()
                                                                           for t in (it['title_he'], it['description'])],
                             [(it['title'], it['speaker_id']) for it in items
                              if it['speaker_method'] == 'playlist' and it['speaker_id'] is not None])

    rec_lang, spk_langs, rec_spk = {}, collections.defaultdict(collections.Counter), {}
    for r in rec_rows:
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

    rec_by = {r['rid']: r for r in rec_rows}
    drive = {src: {r['key']: r for r in shards.read_shards(os.path.join(MONO, src, 'data', 'catalog', 'files'))}
             for src in ('baras', 'gurari')}

    def target_facts(src, i):
        """{'work', 'cal'} of an archive recording a match points to, or None when it is not known here."""
        r = rec_by.get(i) if src in ('hm', 'otzer') else chasidut.get(i) if src == 'chasidut' else None
        if r is not None:
            return {'work': r['work'] or [], 'cal': r['cal'] or []}
        d = drive.get(src, {}).get(i)
        return {'work': [f'work:{w}' for w in (d.get('u_work') or '').split(';') if w], 'cal': []} if d and d.get('subject') else None

    # ---- each playlist once: subjects, shape, language, class year
    pl_info = {}
    for pn, p in playlists.items():
        hand = amap['playlists'].get(str(pn))
        if hand is not None and 'sids' in hand:
            sids, method = list(hand['sids']), 'playlist_map'
        else:
            sids = IR.playlist_sids(p['title'], known, sections, piece_alias)
            method = 'playlist_rule' if sids else ''
        shape = (hand or {}).get('shape')
        pl_info[pn] = {
            'sids': sids, 'method': method,
            'shape': shape or IR.shape_rule(sids, bool(p['speaker'])),
            'shape_method': 'playlist_map' if shape else 'playlist_rule',
            'lang': (hand or {}).get('lang') or IR.playlist_lang(p['title']),
            'lang_method': 'playlist_map' if (hand or {}).get('lang') else 'playlist_language_word',
            'year': IR.playlist_class_year(p['title']),
            'short_ok': bool((hand or {}).get('short_ok')) or 'work:hayom_yom' in sids,
            'series': (hand or {}).get('series', True),
            'title_day': 'work:hayom_yom' in sids,
            'title_parsha': bool((hand or {}).get('title_parsha')),
            'title': p['title'],
        }

    with open(os.path.join(MONO, 'yoelchazara', 'data', 'other_matches.json'), encoding='utf8') as f:
        # a long video that only holds a stretch of one (`joins` false) keeps its own genre
        chazara_audio = {m['id'] for m in json.load(f)['matches'] if m['src'] == 'yt' and m['joins']}
    rows, review, hems, stats = [], [], [], collections.Counter()
    piece_ov, refiled = CA.read_piece_overrides(DATA), {}       # {n: decision}, {n: its row of data/refiled.json}
    if set(piece_ov) - {it['n'] for it in items}:
        raise ValueError(f'overrides/pieces.json: no video {sorted(set(piece_ov) - {it["n"] for it in items})}')
    lang_check = collections.Counter()
    for it in sorted(items, key=lambda r: r['n']):
        n = it['n']
        text_desc = '\n'.join(desc.get(n, []))
        pls = [(pl_by_id[pid]['pn'], pos) for pid, pos in (it['playlists'] or []) if pid in pl_by_id]
        # ---- speaker: the items' (title rule, else the playlist's teacher); a new teacher is a name, not a speaker id
        spk = it['speaker_id']
        spk_method, spk_umethod = it['speaker_method'] or '', 'items' if spk is not None else ''
        ns = new_spk.get(it['new_speaker']) if it['new_speaker'] else None
        stitle = (ns['name_he'] or ns['name_en']) if ns else ''
        stitle_method = f'new_speaker_{it["new_speaker_method"]}' if ns else ''
        if spk is None and ns and it['new_speaker'] in new_unified:
            spk, spk_umethod = new_unified[it['new_speaker']]
            spk_method = it['new_speaker_method']
            stats['speaker_' + spk_umethod] += 1
        if spk is not None and spk_method not in ('title_rule', 'playlist'):
            spk_umethod = 'name_rule'           # a name in another spelling, a description, a person's decision
        if spk is None and not it['new_speaker'] and not it.get('speakers_named'):
            _sid, _how, left, why = names.find(it['title'], text_desc)     # items has what it finds; the names it does not
            stats[f'names_{why}'] += 1
            for name in left:
                review.append((f'speaker_name_{"ambiguous" if why == "several_speakers" else "unmatched"}', f'{n}|{name}', name, []))
        if it.get('speakers_named'):
            review.append(('speaker_several', n, 'the title names speakers ' + ','.join(map(str, it['speakers_named'])), []))
        # a joint title's other speakers (rules.py 4d), as unified ids; a teacher unified holds for review is left out
        co = list(it.get('co_speakers') or []) + [new_unified[x][0] for x in it.get('co_new_speakers') or [] if x in new_unified]
        # series keys stay on the channel's own teacher number, so they do not move when unified adds the teacher
        spk_key = str(it['speaker_id']) if it['speaker_id'] is not None else (f'n{it["new_speaker"]}' if ns else '0')

        # ---- subjects: the playlists (hand map, else rule), then the title for facets still empty
        sm = {}

        def add(s, method):
            if s in known and s.split(':', 1)[0] in PREFIX_FACET and s not in sm:
                sm[s] = method
        for pn, _pos in pls:
            for s in pl_info[pn]['sids']:
                add(s, pl_info[pn]['method'])
        # a Hayom Yom playlist's titles are dates ('היום יום - ג אדר'): the title's days and their months (title_day)
        if any(pl_info[pn]['title_day'] for pn, _ in pls):
            days = IR.hayom_yom_days(it['title'])
            for mo, d in days:
                add(U.v.cal_month(mo), 'title_day')
                add(U.v.cal_day(mo, d), 'title_day')
            stats['title_day_' + ('day' if days else 'none')] += 1
        have = {PREFIX_FACET[s.split(':', 1)[0]] for s in sm}
        own_works = {s[5:] for s in sm if s.startswith('work:')}
        tsids = CR.title_sids(it['title'])
        if IR.DAILY_LIFE.search(it['title']):       # 'שמחה בחיי היום יום': daily life
            tsids = [s for s in tsids if s != 'work:hayom_yom']
        # a class on a maamar is on the one of the year its title gives, not the year its playlist is on
        ty, py = [s for s in tsids if s.startswith('year:')], [s for s in sm if s.startswith('year:')]
        if ty and py and 'genre:maamar' in sm and not set(ty) & set(py):
            for s in py + [s for s in sm if s.startswith('rebbe:') and s != f'rebbe:{U.v.rebbe_of_year(int(ty[0][5:]))}']:
                del sm[s]
            add(ty[0], 'title_year_over_playlist')
            stats['year_over_playlist'] += 1
        tw = {x[5:] for x in tsids if x.startswith('work:')}
        if own_works and tw and not any(U.A.same(a, b) for a in tw for b in own_works):
            review.append(('title_work_differs', n, f'title names {",".join(sorted(tw))}; its playlist says '
                           f'{",".join(sorted(own_works))}', []))
        win = IR.title_work_wins(own_works, tw, it['title'])
        if win:
            for s in [x for x in sm if x.startswith(('work:', 'sec:'))]:
                del sm[s]
            add(f'work:{win}', 'title_work_over_playlist')
            own_works = {win}
            have = {PREFIX_FACET[s.split(':', 1)[0]] for s in sm}
            stats['work_over_playlist'] += 1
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
        have = {PREFIX_FACET[s.split(':', 1)[0]] for s in sm}
        for s in IR.genre_words(it['title']):
            if PREFIX_FACET[s.split(':', 1)[0]] not in have:
                add(s, 'title_genre_word')
        # a chazara (owner, 2026-12-23: a genre of its own, nearest to a class on a sicha, never a farbrengen): the audio
        # is one of R' Yoel's chazaras (../yoelchazara/data/other_matches.json), else the title says so
        cm = 'yoelchazara_match' if n in chazara_audio else 'title_chazara' if IR.chazara_title(it['title']) else ''
        if cm:
            for s in [x for x in sm if x in ('genre:sicha', 'genre:farbrengen')]:
                del sm[s]
            add('genre:chazara', cm)
        fill_gaps(U, it, sm, add, pls, pl_info, known, sections, placer, stats, spk, by_year)
        if n in piece_ov:       # 2026-12-24: what the transcript reads, over what the title names (overrides/pieces.json)
            refiled[n] = CA.refile(n, it['title'], piece_ov[n], sm, known)
        # Derech Mitzvosecha: the mitzva the title names, where no transcript said
        if 'work:derech_mitzvosecha' in sm and not any(s.startswith('sec:derech_mitzvosecha:') for s in sm):
            add(CR.mitzva_of_title(it['title'], sections, works), 'title_mitzva')
        # ancestors as unified fills them, then the works' parent, author and genre (chasidut's rule, archive_ids.py)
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
        CR.file_under_author(sm)
        for s in [x for x in sm if x.startswith('work:')]:
            p = works.get(s[5:], {}).get('parent')
            while p:
                add(f'work:{p}', 'work_parent')
                p = works.get(p, {}).get('parent')
        leaves = [s[5:] for s in sm if s.startswith('work:') and not any(o != s and o.startswith(s + '/') for o in sm)]
        for facet, key in (('rebbe', 'rebbe'), ('genre', 'genre')):
            if any(PREFIX_FACET[s.split(':', 1)[0]] == facet for s in sm):
                continue
            for w in leaves:
                x, g = w, None
                while x and not g:
                    g = works.get(x, {}).get(key)
                    x = works.get(x, {}).get('parent')
                if g:
                    add(f'{key}:{g}', f'work_{key}')
        fac = {f: [] for f in FACETS}
        for s in sm:
            fac[PREFIX_FACET[s.split(':', 1)[0]]].append(s)
        fac['piece'] = fac['piece'][:1]
        sm = {s: m for s, m in sm.items() if s in sum(fac.values(), [])}

        # ---- dates
        pl_year = next((pl_info[pn]['year'] for pn, _ in pls if pl_info[pn]['year']), None)
        taught, rec_date, rec_cal, prec, dmethod = date_fields(U, it, text_desc, pl_year, 'genre:farbrengen' in fac['genre'])
        stats['date_' + (dmethod or 'none')] += 1
        if 'genre:farbrengen' in fac['genre'] and taught and not fac['year'] and f'year:{taught}' in known:
            fac['year'] = [f'year:{taught}']
            sm[f'year:{taught}'] = 'farbrengen_class_year'
        top = min((METHOD_RANK.index(m) for m in sm.values()), default=None)
        smethod = METHOD_RANK[top] if top is not None else ''
        stats['subject_' + (smethod or 'none')] += 1
        exact = it['upload_date_method'] == 'watch_page'
        ceiling = it['upload_date'] if exact else it['first_seen']
        ceiling_method = 'youtube_upload_day' if exact else 'listing_capture_day'

        # ---- duplicates, by the audio pass
        ap = audio[n]
        ssrc, sid_, smeth, stier, sscore = same_as_of(ap)
        if stier == 'B' and IR.hayom_yom_apart(fac['work'], fac['cal'], target_facts(ssrc, sid_)):
            review.append(('probable_cleared', n, f'{smeth} score {sscore}: {ssrc} {sid_} is no Hayom Yom class of this '
                           'day, so not the same recording', [sid_]))
            stats['probable_cleared'] += 1
            ssrc = sid_ = smeth = stier = sscore = None
        srid = sid_ if ssrc in ('hm', 'otzer') else None
        if ssrc == 'chasidut' and stier == 'A':
            target = chasidut.get(sid_)
            if target is None or target['audio_status'] in ('lost', 'failed'):
                review.append(('copy_target_lost', n, f'the audio pass skipped it as a copy of chasidut {sid_}, whose '
                               'audio is lost: no copy plays it', [sid_]))
                stats['copy_target_lost'] += 1
        if stier == 'B':
            review.append(('probable_same', n, f'{smeth} score {sscore}: the archive may have it; not clustered', [sid_]))
        if stier == 'A' and spk is not None:
            other = rec_spk.get(srid) if srid is not None else (chasidut.get(sid_, {}).get('unified_speaker_id') if ssrc == 'chasidut' else None)
            if other is not None and other != spk:
                review.append(('same_speaker_differs', n, f'{smeth}: the audio is the same as {ssrc} {sid_}, whose speaker '
                               f'is {other}; this video names {spk}', [sid_]))
        stats['same_' + (smeth or 'none')] += 1

        # ---- language: the text, the playlist, YouTube's guess where it holds, the archive copy, the speaker
        lang = lmethod = None
        lw = IR.language_word(it['title'] + ' ' + text_desc)
        yl, ym = IR.youtube_lang(it['yt_language'], it['title'])
        if lw and it['yt_language']:
            lang_check[f'{lw}:{it["yt_language"]}' + (':latin' if not IR.HEBREW_LETTER.search(it['title']) else '')] += 1
        pl_lang = next(((pl_info[pn]['lang'], pl_info[pn]['lang_method']) for pn, _ in pls if pl_info[pn]['lang']), (None, None))
        if lw:
            lang, lmethod = lw, 'text_language_word'
        elif pl_lang[0]:
            lang, lmethod = pl_lang
        elif yl:
            lang, lmethod = yl, ym
        elif stier == 'A' and srid in rec_lang:
            lang, lmethod = rec_lang[srid], 'archive_match'
        elif stier == 'A' and ssrc == 'chasidut' and chasidut.get(sid_, {}).get('spoken_lang'):
            lang, lmethod = chasidut[sid_]['spoken_lang'], 'chasidut_match'
        elif spk in spk_lang:
            lang, lmethod = spk_lang[spk], 'speaker_majority'

        # ---- audio and quality
        q = []
        if it['duration_s'] and it['duration_s'] < CR.STUB_SECONDS and not any(pl_info[pn]['short_ok'] for pn, _ in pls):
            q.append('stub')
        if it['status'] == 'removed':
            q.append('removed')
        if ap['state'] == 'uploaded' and ap['r2_key']:
            astatus, umethod, abytes = 'ok', 'r2_upload', ap['bytes']   # the URL: data/r2/
        elif ap['state'] == 'skipped_copy':
            astatus, umethod, abytes = 'copy', '', None
        else:
            astatus, umethod, abytes = 'none', '', None
            q.append('no_audio')
        stats['audio_' + astatus] += 1
        for f in q:
            stats['quality_' + f] += 1
            review.append((f'quality_{f}', n, it['title'][:120], []))
        if not sm and stier != 'A':
            review.append(('no_subject', n, it['title'][:120], []))

        # ---- series: the playlist, per speaker; a teacher's own playlist first, else the smallest one
        cands = [(pn, pos) for pn, pos in pls if pl_info[pn]['series']]
        own = [(pn, pos) for pn, pos in cands if playlists[pn]['speaker'] in (
            f'u:{spk}', f'n:{it["new_speaker"]}')]
        pick = min(own or cands, key=lambda x: (playlists[x[0]]['videos'], x[0]), default=None)
        skey = f'pl:{pick[0]}:{spk_key}' if pick else ''
        part, part_method = CR.chelek_part(it['title']), 'title_chelek'
        if not part:
            part, part_method = IR.part_word(it['title']), 'title_part_word'
        # a 'חלק n' that is the Likkutei Sichos volume is not the class's part (2026-12-22)
        vols = [int(s.rsplit(':v', 1)[1]) for s in fac['section'] if s.startswith('sec:likkutei_sichos:v')]
        if part_method == 'title_chelek' and part and vols and part == vols[0]:
            part = IR.ls_part(it['title'], vols[0])
            if not part:
                part, part_method = IR.part_word(it['title']), 'title_part_word'
        hp = hemshech_place(placer, it['title'], fac['work'])
        if hp:
            hems.append({'n': n, **hp})
        rows.append({
            'key': n, 'video_id': it['video_id'], 'unified_speaker_id': spk, 'unified_speaker_method': spk_umethod,
            'speaker_method': spk_method, 'co_speakers': co,
            'speaker_title': stitle, 'speaker_title_method': stitle_method, 'speaker_name': stitle,
            'new_speaker': it['new_speaker'], **fac, 'subject_methods': sm, 'subject_method': smethod,
            'playlist_pn': pick[0] if pick else None, 'series_key': skey,
            'series_method': ('playlist_own_speaker' if own else 'playlist_speaker') if pick else '',
            'series_pos': pick[1] if pick else None, 'part_no': part, 'part_no_method': part_method if part else '',
            'taught_year': taught, 'recorded_date': rec_date, 'recorded_cal': rec_cal, 'date_precision': prec,
            'date_method': dmethod or '', 'date_ceiling': ceiling, 'date_ceiling_method': ceiling_method,
            'spoken_lang': lang, 'spoken_lang_method': lmethod or '', 'duration_s': it['duration_s'] or None,
            'quality': q, 'audio_status': astatus, 'audio_url_method': umethod, 'audio_bytes': abytes,
            'same_as_src': ssrc or '', 'same_as_id': sid_, 'same_as_ids': [sid_] if sid_ is not None else [],
            'same_as_rid': srid, 'same_as_method': smeth or '',
            'same_as_tier': stier or '', 'same_as_score': sscore, 'main_method': '',
            'pass_key': '', 'pass_year': None, 'pass_pos': None, 'pass_method': '', 'pass_work': '', 'pass_cycle': '',
            'course': None, 'course_key': '',
            'course_method': '', 'course_join': '', 'course_name': '', 'event_key': '', 'event_method': '',
        })

    # ---- series: members in playlist order (the channel's own list); a series past SERIES_MAX splits by upload year
    by_n = {it['n']: it for it in items}
    groups = collections.defaultdict(list)
    for r in rows:
        if r['series_key']:
            groups[r['series_key']].append(r)
    for skey in [k for k, m in groups.items() if len(m) > SERIES_MAX]:
        mem = groups.pop(skey)
        for r in mem:
            nk = f'{skey}:{by_n[r["key"]]["upload_date"][:4]}'
            r['series_key'], r['series_method'] = nk, r['series_method'] + '_year'
            groups[nk].append(r)
        stats['series_split_by_year'] += 1
    # part numbers from a trailing '- n' shared by two or more of a speaker's titles (chasidut's title_dash_run)
    pool = collections.defaultdict(list)
    for r in rows:
        pool[r['unified_speaker_id'] if r['unified_speaker_id'] is not None else (r['series_key'] or f'x{r["key"]}')].append(r)
    for mem in pool.values():
        runs = CR.dash_runs([by_n[r['key']]['title'] for r in mem], min_rows=2)
        for r in mem:
            stem, k = CR.dash_part(by_n[r['key']]['title'])
            if r['part_no'] is None and stem in runs:
                r['part_no'], r['part_no_method'] = k, 'title_dash_run'
    series = []
    for skey, mem in groups.items():
        mem.sort(key=lambda r: (r['series_pos'] or 0, by_n[r['key']]['upload_date'], r['key']))
        for i, r in enumerate(mem, 1):
            r['series_pos'] = i
        pn = int(skey.split(':')[1])
        p, info = playlists[pn], pl_info[int(skey.split(':')[1])]
        sk = skey.split(':')[2]
        sids = sorted(set.intersection(*[set(s for f in FACETS for s in r[f]) for r in mem]))
        ups = sorted(by_n[r['key']]['upload_date'] for r in mem)
        yr = skey.split(':')[3] if skey.count(':') == 3 else ''
        sl = CA.series_lang(mem, stats)
        # the playlist's title less the words naming the series' teacher (ingest_rules.name_less_speaker)
        person = ('u', int(sk)) if sk.isdigit() and sk != '0' else (('n', int(sk[1:])) if sk.startswith('n') else None)
        less = IR.name_less_speaker(p['title'], person, name_variants, YR.matches) if person else ''
        stats['series_name_less_speaker'] += 1 if less else 0
        series.append({
            'key': IDS.hash_key('ytchassidus-series|' + skey), 'series_key': skey,
            'name': (less or p['title']) + (f' ({yr})' if yr else ''),
            'name_method': ('playlist_title_less_speaker' if less else 'playlist_title') + ('_upload_year' if yr else ''),
            'pn': pn, 'playlist_id': p['playlist_id'], 'playlist_title': p['title'],
            'speaker_id': int(sk) if sk.isdigit() and sk != '0' else (
                new_unified.get(int(sk[1:]), (None,))[0] if sk.startswith('n') else None),
            'new_speaker': int(sk[1:]) if sk.startswith('n') else None, 'sids': sids, 'members': len(mem),
            'hours': round(sum(by_n[r['key']]['duration_s'] or 0 for r in mem) / 3600, 1),
            'first_upload': ups[0], 'last_upload': ups[-1], 'order_method': 'playlist_position',
            'shape': info['shape'], 'shape_method': info['shape_method'], 'work': CA.deepest_work(sids), **sl,
        })
    series.sort(key=lambda s: s['key'])
    assert len({s['key'] for s in series}) == len(series), 'series key collision'
    stats['lang_series_majority'] = sum(1 for r in rows if r['spoken_lang_method'] == 'series_majority')
    CA.apply_audio_lang(rows, series, 'yt', stats)   # the audio's language, last: it wins over the rules above

    # ---- passes and events: chasidut's rule (archive_ids.passes_and_events) on proxies whose upload day is the exact
    # one only (a listing's 'N years ago' orders nothing); keys are prefixed `yt:` so they never merge with chasidut's
    prox = []
    for r in rows:
        x = dict(r)
        if by_n[r['key']]['upload_date_method'] != 'watch_page':
            x['date_ceiling'] = None
        prox.append(x)
    CA.passes_and_events(prox, subject_rows, stats)
    pass_name = {}
    for r, x in zip(rows, prox):
        if x.get('pass_key'):
            r['pass_key'], r['pass_year'], r['pass_pos'] = 'yt:' + x['pass_key'], x['pass_year'], x['pass_pos']
            r['pass_method'], r['pass_work'] = x['pass_method'], x.get('pass_work', '')
            r['pass_cycle'], pass_name[r['pass_key']] = x['pass_cycle'], x['pass_name']
        if x.get('event_key'):
            r['event_key'], r['event_method'] = 'yt:' + x['event_key'], x['event_method']

    # ---- courses (2026-12-22): chasidut's key rule, then the channel's playlists and numbered runs (ingest_rules.course_key)
    by_sk = {s['series_key']: s for s in series}
    titles = {it['n']: it['title'] for it in items}
    stems = IR.stem_runs(rows, titles)
    # a run is named as its earliest title writes it
    stem_name = {}
    for r in sorted(rows, key=lambda r: r['key']):
        if r['key'] in stems:
            stem_name.setdefault((r['unified_speaker_id'], stems[r['key']][0]), IR.part_name(titles[r['key']]))
    names_of = {'series': lambda r: by_sk[r['series_key']]['name'], 'pass': lambda r: pass_name[r['pass_key']],
                'stem': lambda r: stem_name[(r['unified_speaker_id'], stems[r['key']][0])]}
    CA.courses_of(rows, subject_rows, list(shards.read_shards(os.path.join(UDATA, 'courses'))), stats,
                  key_of=lambda r, parent: IR.course_key(r, by_sk.get(r['series_key']), stems.get(r['key']),
                                                         CA.course_key_of(r, parent)),
                  name_of=lambda r, ck, how: names_of[how](r))

    cl_summary = class_pairs(rows, review, stats, chasidut)
    ev_summary = event_parts(rows, review, stats, chasidut, audio)

    rv = [dict(zip(REVIEW_COLS, (IDS.hash_key(f'{k}|{ik}'), k, ik, d, ids))) for k, ik, d, ids in review]
    rv.sort(key=lambda r: r['key'])
    assert len({r['key'] for r in rv}) == len(rv)
    for r in rows:
        assert list(r) == COLS, list(r)
    for s in series:
        assert list(s) == SERIES_COLS, list(s)
    shards.write_shards(os.path.join(DATA, 'archive_ids'), rows, 'key', shard_rows=200, built_by=BY)
    shards.write_shards(os.path.join(DATA, 'series'), series, 'key', shard_rows=200, built_by=BY)
    shards.write_shards(os.path.join(DATA, 'archive_review'), rv, 'key', shard_rows=200, built_by=BY)
    summary = summarize(rows, series, rv, stats, lang_check, by_n, pl_info, new_spk)
    shards.write_shards(os.path.join(DATA, 'hemshech_maamarim'), hems, 'n', shard_rows=400, built_by=BY)
    summary['hemshech_maamarim'] = dict(sorted(collections.Counter(x['method'] for x in hems).items()))
    summary['class_audio'] = cl_summary
    summary['event_parts'] = ev_summary
    shards.write_small_json(os.path.join(DATA, 'archive_ids.json'), summary)
    CA.write_refiled(refiled, DATA, BY)
    print(json.dumps(summary, ensure_ascii=False, indent=1)[:6000])
    return rows, series


def h(by_n, rs):
    return round(sum(by_n[r['key']]['duration_s'] or 0 for r in rs) / 3600, 1)


COVERAGE = (('speaker', lambda r: r['unified_speaker_id'] is not None),
            ('speaker_or_name', lambda r: r['unified_speaker_id'] is not None or bool(r['speaker_title'])),
            ('lang', lambda r: bool(r['spoken_lang'])),
            ('taught', lambda r: r['taught_year'] is not None),
            ('subject', lambda r: bool(r['subject_methods'])),
            ('work', lambda r: bool(r['work'])),
            ('section_parsha_piece', lambda r: bool(r['section'] or r['parsha'] or r['piece'])),
            ('genre', lambda r: bool(r['genre'])),
            ('cal', lambda r: bool(r['cal'])),
            ('series', lambda r: bool(r['series_key'])),
            ('part', lambda r: r['part_no'] is not None),
            ('course', lambda r: r['course'] is not None),
            ('event', lambda r: bool(r['event_key'])),
            ('pass', lambda r: bool(r['pass_key'])))


def summarize(rows, series, rv, stats, lang_check, by_n, pl_info, new_spk):
    """archive_ids.json: counts by method and the coverage table (rows and hours with each field), over the rows that
    enter the sites as new recordings (not a tier-A copy, with audio), by speaker."""
    new = [r for r in rows if r['same_as_tier'] != 'A' and r['audio_status'] == 'ok']
    by_spk = collections.defaultdict(list)
    for r in new:
        by_spk[r['unified_speaker_id'] if r['unified_speaker_id'] is not None else ('new' if r['new_speaker'] else 'none')].append(r)
    order = sorted(by_spk, key=lambda k: -h(by_n, by_spk[k]))

    def cov(rs):
        return {'rows': len(rs), 'hours': h(by_n, rs),
                **{name: [sum(1 for r in rs if f(r)), h(by_n, [r for r in rs if f(r)])] for name, f in COVERAGE}}
    sizes = sorted((s['members'] for s in series), reverse=True)
    return {
        'built_by': BY,
        'items': len(rows),
        'hours': h(by_n, rows),
        'enter_as': {
            'new_recording': {'rows': len(new), 'hours': h(by_n, new)},
            'tier_a_copy': {m: {'rows': len(v), 'hours': h(by_n, v)} for m, v in sorted(
                {m: [r for r in rows if r['same_as_tier'] == 'A' and r['same_as_method'] == m]
                 for m in {r['same_as_method'] for r in rows if r['same_as_tier'] == 'A'}}.items())},
            'no_audio': {'rows': sum(1 for r in rows if r['audio_status'] == 'none'),
                         'hours': h(by_n, [r for r in rows if r['audio_status'] == 'none'])},
            'stub_or_removed_uncounted': sum(1 for r in new if set(r['quality']) & {'stub', 'removed'}),
        },
        'rule': {
            'subjects': 'playlist_map (archive_map.json) or playlist_rule (ingest_rules.playlist_sids) over every playlist of '
                        'the video, title_day in a Hayom Yom playlist, title_classifier for facets still empty, '
                        'title_genre_word, then subject_parent / work_parent / work_rebbe / work_genre, farbrengen_class_year',
            'clusters': 'audio_pass: skipped_copy -> the chasidut item (audio_chasidut, tier A); verdict same -> that '
                        'recording (audio_<src>, tier A); unclear -> tier B, recorded, not clustered',
            'series': 'the video\'s playlist (its teacher\'s own, else the smallest) and its speaker, in playlist order; '
                      f'a series of more than {SERIES_MAX} split by upload year',
            'dates': 'chasidut\'s rules (description Gregorian date with an exact upload day; Hebrew date or year > 5752 '
                     'in title or description; שנת; a farbrengen\'s short year), else the playlist\'s class year; the '
                     'upload day (or the first capture listing the video) is only a ceiling',
            'language': 'text_language_word, playlist_map / playlist_language_word, youtube_de_nl, youtube_en_latin_title, '
                        'archive_match / chasidut_match, speaker_majority, series_majority',
            'audio': 'audio_status ok: the mp3 is in R2, at data/r2/ public_url',
        },
        'playlists': {'rule': sum(1 for i in pl_info.values() if i['method'] == 'playlist_rule'),
                      'map': sum(1 for i in pl_info.values() if i['method'] == 'playlist_map'),
                      'none': sum(1 for i in pl_info.values() if not i['method']),
                      'shapes': dict(sorted(collections.Counter(i['shape'] for i in pl_info.values()).items()))},
        'speaker_method': dict(sorted(collections.Counter(r['speaker_method'] or ('new_speaker' if r['new_speaker'] else 'none') for r in rows).items())),
        'unified_speaker_method': dict(sorted(collections.Counter(r['unified_speaker_method'] or ('new_speaker_held' if r['new_speaker'] else 'none') for r in rows).items())),
        'subject_method': {k[8:]: v for k, v in sorted(stats.items()) if k.startswith('subject_')},
        'sids_by_method': dict(sorted(collections.Counter(m for r in rows for m in r['subject_methods'].values()).items())),
        'facet_rows': {f: sum(1 for r in rows if r[f]) for f in FACETS},
        'date_method': {k[5:]: v for k, v in sorted(stats.items()) if k.startswith('date_')},
        'date_ceiling_method': dict(collections.Counter(r['date_ceiling_method'] for r in rows)),
        'spoken_lang_method': dict(sorted(collections.Counter(r['spoken_lang_method'] or 'none' for r in rows).items())),
        'spoken_lang': dict(sorted(collections.Counter(r['spoken_lang'] or 'none' for r in rows).items())),
        'spoken_lang_audio': {k[10:]: v for k, v in sorted(stats.items()) if k.startswith('langaudio_')},
        'lang_check_text_vs_youtube': dict(lang_check.most_common(30)),
        'same_as': {m: {'rows': sum(1 for r in rows if r['same_as_method'] == m),
                        'hours': h(by_n, [r for r in rows if r['same_as_method'] == m])}
                    for m in sorted({r['same_as_method'] or 'none' for r in rows})},
        'copy_target_lost': stats['copy_target_lost'],
        'quality': {k[8:]: v for k, v in sorted(stats.items()) if k.startswith('quality_')},
        'audio_status': {k[6:]: v for k, v in sorted(stats.items()) if k.startswith('audio_')},
        'part_no_method': dict(sorted(collections.Counter(r['part_no_method'] or 'none' for r in rows).items())),
        'series': {'count': len(series), 'largest': sizes[:5], 'over_400': sum(1 for x in sizes if x > 400),
                   'split_by_year': stats['series_split_by_year'],
                   'rows_in_series': sum(1 for r in rows if r['series_key']),
                   'shapes': dict(sorted(collections.Counter(s['shape'] for s in series).items()))},
        'title_day': {k[10:]: v for k, v in sorted(stats.items()) if k.startswith('title_day_')},
        'pass': {'method': dict(sorted(collections.Counter(r['pass_method'] or 'none' for r in rows).items())),
                 'passes': len({r['pass_key'] for r in rows if r['pass_key']})},
        'course': {'method': dict(sorted(collections.Counter(r['course_method'] or 'none' for r in rows).items())),
                   'join': dict(sorted(collections.Counter(r['course_join'] or 'none' for r in rows).items())),
                   'courses': len({r['course'] for r in rows if r['course'] is not None})},
        'names': {k[6:]: v for k, v in sorted(stats.items()) if k.startswith('names_')},
        'probable_cleared': stats['probable_cleared'],
        'event': {'method': dict(sorted(collections.Counter(r['event_method'] or 'none' for r in rows).items())),
                  'events': len({r['event_key'] for r in rows if r['event_key']})},
        'review': dict(sorted(collections.Counter(r['kind'] for r in rv).items())),
        'coverage_new_recordings': {
            'fields': ['rows', 'hours'] + [name for name, _ in COVERAGE],
            'note': 'each field: [rows, hours] with it, over the rows that enter as new recordings',
            'total': cov(new),
            'by_speaker': {str(k): cov(by_spk[k]) for k in order[:25]},
            'other_speakers': cov([r for k in order[25:] for r in by_spk[k]]),
        },
    }


if __name__ == '__main__':
    build()
