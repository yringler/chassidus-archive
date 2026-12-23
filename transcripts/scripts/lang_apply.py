"""Apply the audio's spoken language (transcripts/data/lang/) to a source's own rows. One rule, used by every
build that carries a spoken language (unified recordings for HM and otzer; chasidut and ytchassidus archive_ids;
gurari, baras and mgourarie catalog files; zichronos recordings), so they all decide the same way.

The rule (docs/apply.md, owner 2026-12-21: audio wins over catalog language tags):
1. An explicit owner decision for one recording wins over everything (its method is in OWNER).
2. Where the audio labelled the recording (`spoken_lang` in data/lang/, method audio_lid, audio_tiebreak or
   audio_lid_v3), the audio's label wins over the catalog's value and over every rule that spread a language
   (speaker_majority, series_majority, text words ...).
3. Held: where the catalog's value is the source's own statement that the class is Yiddish (SOURCE_OWN: otzer's
   language term; an HM item's matched otzer term; a Drive folder named for the language; zichronos' `lang`) and the
   audio says Hebrew, the catalog's value stays and the row is flagged held, until a longer transcript settles
   whether the teacher explains in Yiddish between passages read in Lashon Kodesh (docs/language.md "Held").
   A full transcript's verdict (`transcript_lang` in data/lang/, method transcript_he_yi, from
   data/held_language.jsonl) settles it: it is the row's label, never held, over the windows' label. So does a
   transcript read as Yiddish (transcript_read, from data/lang_check.jsonl; owner 2026-12-23).
4. Otherwise (the audio left the row open, or there is no audio row) the catalog's value stays.
5. A niggun has no spoken language (owner, 2026-12-22): a row whose genres include `genre:niggun` and no genre of
   speech (SPEECH_GENRES: a sicha, maamar, lecture, farbrengen, story ... that is also filed as a niggun is speech)
   gets null, method `none_niggun` (NIGGUN_METHOD), whatever the audio or the catalog says (hm_library_en
   included): "a song", told apart from "not known" (null method). Only rule 1 (an owner decision) wins over it.
   The catalog's value stays in `<field>_catalog`, the audio's reading in data/lang/ `spoken_lang`.

The catalog's value and method are kept beside the result, so every override can be traced.

The builds pass the catalog value they computed themselves (never the one recorded in data/lang/, which is a
snapshot taken when transcripts/ was built), and must write it to their `<field>_catalog` column so that
transcripts/scripts/sources.py reads it back as the catalog value, not the audio's.

Tests: python -P transcripts/scripts/test_rules.py (test_lang_apply).
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
LANG_DIR = os.path.join(ROOT, "transcripts", "data", "lang")

TRANSCRIPT_METHODS = ("transcript_he_yi", "transcript_read")
AUDIO_METHODS = ("audio_lid", "audio_tiebreak", "audio_lid_v3") + TRANSCRIPT_METHODS
OWNER = {"override", "owner_override"}        # unified overrides/language.json (rid), chasidut spoken_lang.json
SOURCE_OWN = {"otzer_lang", "otzer_match", "folder_name", "source"}
NIGGUN_METHOD = "none_niggun"
SPEECH_GENRES = {"genre:sicha", "genre:maamar", "genre:drasha", "genre:farbrengen", "genre:chazara", "genre:story", "genre:daily",
                 "genre:yechidus", "genre:ideas"}

_cache = {}


def audio_labels(src):
    """{src_id: (lang, method)} for the rows of `src` (hm, otzer, yt, cn, gu, ba, mg, zi) the audio labelled.
    Empty when transcripts/data/lang/ is absent."""
    if src not in _cache:
        if not os.path.exists(os.path.join(LANG_DIR, "manifest.json")):
            _cache[src] = {}
        else:
            sys.path.insert(0, os.path.join(ROOT, "unified", "scripts"))
            import shards
            if "_rows" not in _cache:
                _cache["_rows"] = shards.read_shards(LANG_DIR)
            _cache[src] = labels_of(_cache["_rows"], src)
    return _cache[src]


def label_of(r):
    """A data/lang/ row's label: the full transcript's verdict where there is one, else the windows'; or None."""
    if r.get("transcript_lang"):
        return r["transcript_lang"], r["transcript_lang_method"]
    if r.get("spoken_lang"):
        return r["spoken_lang"], r["spoken_lang_method"]
    return None


def labels_of(lang_rows, src):
    """{src_id: (lang, method)} from rows of data/lang/ already read (unified reads them as an input)."""
    return {r["src_id"]: lab for r in lang_rows if r["src"] == src and (lab := label_of(r))}


def is_niggun(genres):
    """A song, with no spoken language: `genre:niggun` and no genre of speech (rule 5)."""
    g = set(genres or ())
    return "genre:niggun" in g and not g & SPEECH_GENRES


def decide(audio, cat_lang, cat_method, niggun=False):
    """audio: (lang, method) or None; the catalog's value and method; niggun: is_niggun(row's genres)
    -> (lang, method, held)."""
    if cat_method in OWNER:
        return cat_lang, cat_method, False
    if niggun:
        return None, NIGGUN_METHOD, False
    if not audio or not audio[0]:
        return cat_lang, cat_method, False
    a_lang, a_method = audio
    if cat_lang == "yi" and a_lang == "he" and cat_method in SOURCE_OWN and a_method not in TRANSCRIPT_METHODS:
        return cat_lang, cat_method, True
    return a_lang, a_method, False


def apply_rows(rows, src, id_field="key", field="spoken_lang", method_field=None, stats=None, empty=None, id_of=None,
               labels=None, genres_of=None):
    """Apply the rule to `rows` in place (each row a dict with `field` and its method column, which keeps its
    place): sets `field` and its method to the result and inserts `<field>_catalog`, `<field>_catalog_method` and
    `<field>_held` right after the method column. `empty` is what the source writes for no method (None or '').
    `id_of(row)` gives the row's src_id when it is not the column `id_field`; `labels` the audio's labels when
    the caller read data/lang/ itself (labels_of), else audio_labels(src). `genres_of(row)` gives the row's genres
    (rule 5) where the source has them (unified: the `genre` column).
    Returns a Counter of what happened (audio_new, audio_same, audio_override, held, owner, niggun, open):
    `niggun` rows are not open (a song has no language to find)."""
    import collections
    method_field = method_field or f"{field}_method"
    labels = audio_labels(src) if labels is None else labels
    count = collections.Counter()
    for i, r in enumerate(rows):
        cat, cmeth = r.get(field) or None, r.get(method_field) or None
        a = labels.get(id_of(r) if id_of else r[id_field])
        niggun = bool(genres_of) and is_niggun(genres_of(r))
        lang, meth, held = decide(a, cat, cmeth, niggun)
        if cmeth in OWNER and (a or niggun):
            count["owner"] += 1
        elif meth == NIGGUN_METHOD:
            count["niggun"] += 1
        elif held:
            count["held"] += 1
        elif not a:
            count["open"] += 1
        elif cat is None:
            count["audio_new"] += 1
        elif lang == cat:
            count["audio_same"] += 1
        else:
            count["audio_override"] += 1
        new = {}
        for k, v in r.items():
            if k in (f"{field}_catalog", f"{field}_catalog_method", f"{field}_held"):
                continue
            new[k] = v
            if k == method_field:
                none = r.get(field) if not r.get(field) else None    # the source's own empty value ('' or None)
                new[field] = lang if lang else none
                new[method_field] = meth if meth else empty
                new[f"{field}_catalog"] = cat if cat else none
                new[f"{field}_catalog_method"] = cmeth if cmeth else empty
                new[f"{field}_held"] = held
        r.clear()
        r.update(new)
    if stats is not None:
        for k, v in count.items():
            stats[f"lang_audio_{k}"] += v
    return count


def apply_drive_language(rows, src, id_of, method):
    """The Drive catalogs (gurari, baras, mgourarie: column `language`, `''` for none): give `language` a method
    column where it has none (`method`, or `owner_override` where data/overrides.json set the language), then
    apply_rows. Run after the human decisions are applied."""
    for r in rows:
        if "language_method" not in r:
            new = {}
            for k, v in r.items():
                new[k] = v
                if k == "language":
                    own = "language" in (r.get("overridden_fields") or "").split(";")
                    new["language_method"] = ("owner_override" if own else method) if v else ""
            r.clear()
            r.update(new)
        elif r["language"] and not r["language_method"]:
            r["language_method"] = method
    return apply_rows(rows, src, field="language", empty="", id_of=id_of)
