"""The English name of each unified speaker (`speakers.name_en`, `name_en_method`). Not a stage: `speakers` calls
`name_en`, after its merges and before its overrides. Tests: `python3 -I scripts/test_speaker_names.py`.

Rule, first match wins (method in brackets):
- `hm_author`: the speaker has an HM author. The English name HM gives the smallest of its author ids
  (`catalog/authors.name_en`), as before; HM styles every author "Reb …".
- `id3_artist`: an otzer-only speaker. Otzer HaChassidus names its presenters in Hebrew only (`oz_presenter`
  terms), but the MP3 files it serves carry an ID3 `artist` tag (`otzer/data/catalog/media_id3`), mostly in
  English. The name is the most common usable artist tag over the files of the speaker's classes (the
  `part_ids` of every class whose first presenter is the speaker's term). Usable: Latin letters, no Hebrew, no
  `/`, and no one-letter word (initials such as `R' Y Y/Kuperman` or `Rabbi S Z Ashkenazy` are not a name).
  Tags that differ only in letter case count as one; the most common spelling of them is kept (ties: the
  first in code-point order). When the Hebrew name has the title הרב and the tag has no title, `Rabbi ` is put
  in front (`Yosef Yitzchok Belinow`). The title otherwise stays as the tag has it: otzer's own style is
  "Rabbi" (הרב), as HM's is "Reb" (ר'), and each name keeps its source's style.
- `override`: a hand decision in `overrides/speakers.json`, key `name_en:<speaker_id>`, decision the name.
  Applied after the rule by `speakers.py`.
- null: none of the above (an otzer-only speaker with no usable tag and no decision).
"""
import collections
import re

HEBREW = re.compile(r'[֐-׿]')
LATIN = re.compile(r'[A-Za-z]')
TITLE = re.compile(r"^(rabbi|reb|rav|r')\s", re.I)


def usable(tag):
    """Whether an ID3 artist tag can stand as an English name."""
    t = (tag or '').strip()
    if not t or HEBREW.search(t) or not LATIN.search(t) or '/' in t:
        return False
    words = re.sub(r"^(R')\s", '', t).split()
    return all(len(w.strip(".'")) > 1 for w in words)


def from_tags(tags, name_he):
    """The English name from a speaker's ID3 artist tags (one per file, repeats counted), or None."""
    tags = [' '.join(t.split()) for t in tags if usable(t)]
    if not tags:
        return None
    by_fold = collections.defaultdict(collections.Counter)
    for t in tags:
        by_fold[t.casefold()][t] += 1
    best = sorted(by_fold.values(), key=lambda c: (-sum(c.values()), min(c)))[0]
    name = sorted(best.items(), key=lambda kv: (-kv[1], kv[0]))[0][0]
    if not TITLE.match(name) and (name_he or '').startswith('הרב '):
        name = 'Rabbi ' + name
    return name


def otzer_tags(inputs):
    """{otzer presenter term id: [ID3 artist tag of each file of its classes]}."""
    id3 = {r['id']: r['id3_artist'] for r in inputs.oz_media_id3} if inputs.present('oz_media_id3') else {}
    out = collections.defaultdict(list)
    for s in inputs.oz_shiurim:
        if s['presenter_ids']:
            out[s['presenter_ids'][0]].extend(id3[p] for p in s['part_ids'] if p in id3)
    return out


def name_en(hm_name_en, term_ids, name_he, tags_of_term):
    """(name_en, method) by the rule, before overrides."""
    if hm_name_en is not None:
        return hm_name_en, 'hm_author'
    tags = [t for tid in term_ids for t in tags_of_term.get(tid, [])]
    n = from_tags(tags, name_he)
    return (n, 'id3_artist') if n else (None, None)
