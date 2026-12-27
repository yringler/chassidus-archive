# The readable R2 layout of a copied source

A source copied as it is (`sync.json` `"audio_mode": "copy"`) uploads each Drive file and each video to a flat key, `<prefix>staging/<id>.<ext>`. The layout then gives every one a readable key under `<prefix>audio/`, and the file is moved there server side (owner, 2026-12-26: "organize under their new top level folders, name of speaker, event etc, we have a common way of organizing and naming"). Done for **heichalmonsey, mayonei and dalfin** (2026-12-26) and for **alperowitz, klyne, greenwald and kaplan** (2026-12-27).

```
<prefix>audio/<speaker>/<work or category>/[<section>/][<series>/][<year>/]<prefix> - <title> (<Drive or video id>).<ext>

heichalmonsey/audio/Reb Chaim Shalom Deitch/Kuntres HaTefillah/002 - Kuntres HaTefila - R Chaim Sholom Deitch 05 (15 Tammuz 5784) (1OsqYHTiip9t--T23V5FR5sqnteU675ao).mp3
mayonei/audio/Rabbi Naftali Erlanger/Likkutei Amarim/Chapter 38/068 - Likkutei Amarim Tanya Chapter 38 Part 1 - Rabbi Naftali Erlanger - Ashdod (10dx0GcRHncvURn5NoiCgxfde8ZtB5t1W).mp3
dalfin/audio/Rabbi Chaim Dalfin/Sefer HaMaamarim Melukat/Sefer HaMaamarim Melukat, Vol. 2 Kislev-Shevat/2020-01-14 - Practical Chasidus w R Chaim Dalfin - Basi Legani 1951 2 (JQVciO2UhuE).mp3
```

- **Rule:** `scripts/r2_layout.py` (its docstring is the definition), tests `tests/test_r2_layout.py`. The levels, folder names, transliteration and limits are the @chassidus channel's ([../../ytchassidus/docs/r2-layout.md](../../ytchassidus/docs/r2-layout.md)), imported as code, so one teacher and one sefer have one folder name in every source.
- **From the data:** every level is a field of `<project>/data/archive_ids/` and `series/` ([source-fields.md](source-fields.md)): the speaker's English name, the leaf sefer or else a category (Farbrengens, Maamarei Chassidus, Yomim Tovim …), the section where it helps, the series (a Drive folder by one teacher, or a playlist) where it has 3 files or more and says more than the folders above. The one derivation from text is the file name's title in Latin letters (`title_method`), as there.
- **Prefix:** the place in the series where the folder is one series (`series_pos`), else the day the class was given (`class_day`), else the source's own day (`source_date`: the file's stored day on the Drive, the video's upload day). A file added later to a numbered folder takes its series place as it is then (it can repeat a number already used; the id in the name keeps the key unique); one of another series, or of none, takes its day instead.
- **Format:** the key keeps the object's extension: a copy is byte for byte, so `.m4a`, `.amr` and `.wma` stay what they are.
- **The map:** `<project>/data/r2_layout/` (key = the archive_ids key; `kind` drive|youtube, `id`, `r2_key`, each level with its method), counts in `<project>/data/r2_layout.json`. A key never changes once assigned; only `--relayout` with a new `LAYOUT_VERSION` does that (the script refuses `--relayout` while the map already has the current version, since the next sync would move every file).
- **Where a file is now:** `<project>/data/r2/` (`public_url`, written by `source_fields.py` from `data/audio/files/` and `data/youtube/r2/`). Sites and scripts read it there and never build a key; `archive_ids/` holds no address.

## Counts (2026-12-26, layout version 1)

| | heichalmonsey | mayonei | dalfin |
|---|---|---|---|
| Files (Drive + video) | 802 (419 + 383) | 1,657 (1,639 + 18) | 1,478 (0 + 1,478) |
| Speaker folders | 78 | 53 | 1 |
| Folders that hold files | 188 (median 2 files, largest 46) | 292 (median 3, largest 55) | 48 (median 11, largest 155) |
| No speaker (`Unknown Speaker`, `Various Speakers`) | 43 | 26 | 0 |
| No subject (`Uncategorized`, a series only) | 52 | 21 | 487 |
| Longest key | 223 | 230 | 230 |

| | alperowitz | klyne | greenwald | kaplan |
|---|---|---|---|---|
| Files (all from Drive; held duplicates are not uploaded) | 751 | 206 | 232 | 205 |
| Speaker folders | 1 | 1 | 1 | 1 |
| Folders that hold files | 97 (median 3, largest 54) | 32 (median 4, largest 35) | 60 (median 2, largest 56) | 34 (median 6, largest 13) |
| No subject (`Uncategorized`) | 1 | 0 | 0 | 0 |
| Longest key | 230 | 186 | 193 | 230 |

Dalfin's history talks, tributes and interviews have no subject in the archive's vocabulary, so they sit in `Uncategorized/<year>/`.

## The move

```sh
python -I -X utf8 drive-sync/scripts/source_fields.py NAME         # the fields, and data/r2/
python -I -X utf8 drive-sync/scripts/r2_layout.py --project NAME   # keys for what has none; commit data/r2_layout/
# Drive files: the catalog takes each file's key from the map (source_catalog.py), so the sync moves it
python -X utf8 drive-sync/scripts/sync.py --project NAME --no-crawl --dry-run     # 'move' for each file in staging
python -X utf8 drive-sync/scripts/sync.py --project NAME --no-crawl --keep-old    # server-side copy, HEAD check; staging object kept
# without the Drive capture (raw/ is not committed): --moves-only in place of --no-crawl in both
# after the sites are deployed with the new keys:
python -X utf8 drive-sync/scripts/sync.py --project NAME --reconcile             # each old staging object shows as orphan_stale_key
python -X utf8 drive-sync/scripts/sync.py --project NAME --reconcile --prune     # deletes those
# videos
python -X utf8 ytchassidus/scripts/r2_move.py plan   --project NAME
python -X utf8 ytchassidus/scripts/r2_move.py copy   --project NAME    # server side, each copy checked by HEAD
python -X utf8 ytchassidus/scripts/r2_move.py record --project NAME    # data/youtube/audio_pass/, data/youtube/r2/, the R2 manifest
python -I -X utf8 drive-sync/scripts/source_fields.py NAME         # data/r2/ now says the new keys; commit, deploy the sites
python -X utf8 ytchassidus/scripts/r2_move.py delete --project NAME    # each video's staging object, after its new one verifies
```

Without `--keep-old`, `sync.py` deletes a Drive file's staging object as soon as its move is recorded, and the deployed sites, which still have the old key, cannot play that file until the next deploy; so move with `--keep-old` and prune after the deploy. (`--reconcile` lists `staging/` for a copied source, so it sees the old objects.) A video's staging object likewise stays until `delete`, run after the deploy. Run on 2026-12-26: heichalmonsey 419 Drive files moved in 110 s, mayonei 1,639 in 544 s, none failed. Run on 2026-12-27 from a cloud session, with `--moves-only`: alperowitz 751 in 188 s, klyne 206 in 59 s, greenwald 232 in 30 s, kaplan 205 in 41 s, none failed. New uploads after a resync land in `staging/` as before and get their key the same way: the layout gives keys only to files that have none.
