"""The spoken language of each recording (`recordings.spoken_lang`, `spoken_lang_method`), from the source fields
that name it. Not a stage: `recordings` calls `fill` before it applies `overrides/language.json`, which still
wins (method `override`). Tests: `python3 -I scripts/test_spoken_lang.py`; findings: docs/spoken-lang.md.

`lang` stays each site's own label. What the two labels say about speech:
- otzer's `oz_lang` term (`lang`: אידיש / לשון הקודש / אנגלית) is a per-class tag for the language the class is
  taught in, on a site whose three language terms are the three spoken languages. It is taken as the spoken
  language: אידיש `yi`, לשון הקודש `he`, אנגלית `en`.
- HM's library (`lang`, from the item's categories' `root_id`): the English Library (1) holds classes given in
  English, so an item only there is `en`. The אידיש library (96) is not Yiddish alone: HM files its Hebrew
  classes there too (its לשון קודש library, 378, has 2 categories and no item), so `yi` names no language.

Rule, first match wins (method):
- `otzer_lang`: an otzer row whose class has a language term.
- `hm_library_en`: an HM row whose categories are all in the English Library.
- `otzer_match`: an HM row matched at tier A to otzer files (the same audio) whose `otzer_lang` values agree.
- `owner_default`: a chazara of R' Yoel Kahn's (`genre:chazara`, speaker 8) with nothing above is `yi` (owner,
  2026-12-23: they are all Yiddish, with Hebrew quoted). A default, not a decision on one recording: the audio's label
  still wins over it (lang_apply.py rule 2), and it never replaces a label.
- null: nothing above (an HM row in the אידיש library with no tier-A otzer match, or in both libraries;
  an otzer row with no language term).
"""
import collections
import os
import sys

REB_YOEL = 8
OTZER = {'אידיש': 'yi', 'לשון הקודש': 'he', 'אנגלית': 'en'}


def of_row(src, lang, matched):
    """(spoken_lang, method) of one recording. `lang`: its `lang` column; `matched`: the spoken languages of the
    tier-A otzer files matched to an HM row (one entry per file)."""
    if src == 'otzer':
        return (OTZER[lang], 'otzer_lang') if lang in OTZER else (None, None)
    if lang == 'en':
        return 'en', 'hm_library_en'
    got = set(matched)
    if len(got) == 1:
        return got.pop(), 'otzer_match'
    return None, None


def fill(ctx, rows):
    """Set `spoken_lang` and `spoken_lang_method` (inserted right after it) on every row; returns the new rows."""
    lang_of = {r['rid']: r['lang'] for r in rows if r['src'] == 'otzer'}
    matched = collections.defaultdict(list)
    for m in ctx.rows('matches'):
        if m['tier'] == 'A' and m['hm_item_id'] is not None and lang_of.get(m['rid']) in OTZER:
            matched[m['hm_item_id']].append(OTZER[lang_of[m['rid']]])
    out = []
    count = collections.Counter()
    for r in rows:
        sl, meth = of_row(r['src'], r['lang'], matched.get(r['hm_item_id'], ()) if r['src'] == 'hm' else ())
        if sl is None and r.get('speaker_id') == REB_YOEL and 'genre:chazara' in (r.get('genre') or ()):
            sl, meth = 'yi', 'owner_default'
        count[meth] += 1
        new = {}
        for k, v in r.items():
            if k == 'spoken_lang':
                new['spoken_lang'], new['spoken_lang_method'] = sl, meth
            else:
                new[k] = v
        out.append(new)
    for k in ('otzer_lang', 'hm_library_en', 'otzer_match', 'owner_default'):
        ctx.fact(f'spoken_lang_{k}', count[k])
    ctx.fact('spoken_lang_null', count[None])
    return out


def apply_audio(ctx, rows):
    """The audio's language (transcripts/data/lang/, rows `hm` and `otzer` keyed by rid) over the source labels and
    the series overrides: transcripts/scripts/lang_apply.py (audio wins; an otzer_lang or otzer_match Yiddish
    against audio Hebrew is held; the label's value kept in spoken_lang_catalog; a niggun, genre:niggun with no genre of
    speech, has none: null, method none_niggun, owner 2026-12-22). Read as the input `tr_lang`, so
    a rebuild of transcripts/data/lang/ (new recordings: HM as its runs land) is picked up by the next build
    (with --accept-inputs)."""
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
                                    'transcripts', 'scripts'))
    import lang_apply
    audio = ctx.inputs.tr_lang or []
    for src in ('hm', 'otzer'):
        count = lang_apply.apply_rows([r for r in rows if r['src'] == src], src, id_field='rid',
                                      labels=lang_apply.labels_of(audio, src), genres_of=lambda r: r['genre'])
        for k, v in sorted(count.items()):
            ctx.fact(f'spoken_lang_audio_{src}_{k}', v)
