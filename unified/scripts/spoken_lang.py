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
- null: nothing above (an HM row in the אידיש library with no tier-A otzer match, or in both libraries;
  an otzer row with no language term).
"""
import collections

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
        count[meth] += 1
        new = {}
        for k, v in r.items():
            if k == 'spoken_lang':
                new['spoken_lang'], new['spoken_lang_method'] = sl, meth
            else:
                new[k] = v
        out.append(new)
    for k in ('otzer_lang', 'hm_library_en', 'otzer_match'):
        ctx.fact(f'spoken_lang_{k}', count[k])
    ctx.fact('spoken_lang_null', count[None])
    return out
