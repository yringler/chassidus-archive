# The Telegram catalog

This page explains what is in the Telegram channel t.me/mgourarie, how `scripts/build_catalog.py` turns the capture and the hand-made structure into `data/catalog/`, which fields are derived and how, and what is odd. Column definitions are in [../data/README.md](../data/README.md); whether each message is already in the archive is in [crosswalk.md](crosswalk.md).

[V] marks a fact checked against the capture of 2026-12-16 or the built data. [E] marks an inference or estimate.

## What is in the channel

"Shiurim Bais Levi Yitzchock of Pomona" posted **191 media messages** from 2018-07-03 to 2022-01-31: 133 m4a, 55 mp3, 2 wav and 1 docx [V]. Nearly all are Chassidus shiurim by **R' Moshe Gourarie**, written `R’ Moshe Gourarie` or `ר׳ משה גורארי׳` in the captions [V]. **He is the Rabbi Gurari of [gurari/](../../gurari/README.md)** (Reb Moshe Eliyohu Gourarie, HM author 73, unified speaker 73): the owner confirmed this on 2026-12-16, and the recordings agree, since 171 of his 185 catalogued messages are the same recordings as gurari's Drive files, by duration and by audio ([crosswalk.md](crosswalk.md)) [V]. The rows record it as `speaker_method` `owner_confirmed`.

The channel is the first place many of gurari's English classes appeared: its posts run from 2018 to 2022, while gurari's `drive_modified` for the same recordings runs from 2019-06-26 to 2025-06-17 [V]. The post date is therefore an upper bound on the class date for those gurari rows too (not applied to gurari here).

**Other speakers.** Six messages are by someone else or by an unknown speaker. The owner's rule (2026-12-16): include another speaker's classes, even halacha, when that speaker is already in the archive and can be identified; otherwise leave them out until the owner decides. One is included (#5, R' Shlomy Kaplan; see [Other speakers](#other-speakers)); five are left out and are in no table: #45 (R' Chaim Zaks), #48 and #50 (R' Oberlander, Hilchos Yichud), #224 (Rabbi Bluming, Taharas Hamishpocho), and #4 (The Showing of the 3rd Beis Hamikdash, speaker unknown, left out by the owner). They are listed with their reasons in `data/structure.json` `excluded_message_ids`, so a recapture cannot add them back silently.

That leaves **186 catalogued messages** in 28 series [V]:

| Category | Messages | Series | What |
|---|---:|---:|---|
| Maamarim | 130 | 22 | The Rebbe's maamarim, one series each (Basi LeGani 5711, 5719, 5722, 5740 sikum, 5741; Gadol Yihyeh 5722; Ki Yishalcha 5738 …), and Hemshech 5666 (Samach Vov) as one running series of 35 shiurim |
| Tanya | 47 | 2 | "Tanya In Depth": Likkutei Amorim perek 1 to 17, 46 shiurim in parts A–D of each perek; one Shaar Hayichud perek 7 shiur |
| Sichos | 6 | 3 | Likkutei Sichos 14 on Rosh Hashana (2 shiurim and the `.docx` notes) and on Vezos Habracha, and the 5723 Rosh Hashana–Yom Kippur sichos (2) |
| Moadim | 2 | 1 | 2 Sivan (preparing for Kabbalas HaTorah) and a Kinus Torah of Chol Hamoed Sukkos 5781 |
| Halacha | 1 | 1 | Hilchos Beis Habechirah, by R' Shlomy Kaplan (#5) |

## The structure: `data/structure.json`

The captions are often wrong or missing: 18 catalogued messages have no caption, some captions repeat the previous shiur's number, and the Tanya captions' `Shiur N` numbers skip and repeat (`Shiur 16` for perek 7C, 8A and 8B) [V]. So the structure comes from a hand-made file, not from parsing captions. The owner organized the channel by listening and checking (`organize/mapping.py`, kept outside the repo); on 2026-12-16 it was ported to `data/structure.json`, which is now the source of truth. The port is checked: the layout rule in `scripts/structure.py` (`key_stem`) gives exactly the owner's path for all 185 messages [V].

Decisions baked in, each in the item's `note`:
- **#40** is byte-identical to #39 (Hinei Ma Tov shiur 3, posted again with the caption "shiur 4"). Catalogued with `excluded` yes and the flag `byte_identical_duplicate`; not uploaded.
- **#51** is Zeh Hayom shiur 4, though captioned 3. **#187** is Ki Yishalcha shiur 5, though its file name says 4.
- **#194** ("N Camp Hill Rd", no caption) is Tanya perek 9 part B, identified by the owner listening ("middle of perek tes, page yud-daled"), so **#196** is 9C. The crosswalk confirms it: #194 has the length of gurari's `Shiur 25 (Perek 9 (2))` and sits in the in-order run [V].
- **#172 and #175** are both captioned Noach shiur 2, but they are different recordings (31 and 50 minutes): both kept, as 29a and 29b.
- Tanya captions' shiur numbers are ignored; perek and part are the key.

## How each field is derived

- **Hebrew labels.** `subject`, `book` and `series` are written the way gurari's catalog writes them, so the two catalogs group together: `מאמרים` / `באתי לגני תשי"ט` / `ד"ה באתי לגני תשי"ט`; `מאמרים` / `המשך תרס"ו`; `תניא` / `לקוטי אמרים` / `Likkutei Amorim` (gurari's English Tanya folder name without its `1. `); `לקוטי שיחות` / `לקוטי שיחות חלק יד`; `מועדים`. They are set per series in `structure.json`, by hand.
- **Title** (`build_catalog.py` `title_of`). gurari's form `<series> - שיעור N (<part_ref>)`: `ד"ה באתי לגני תשי"ט - שיעור 3`, `המשך תרס"ו - שיעור 22 (Vayechulu 1)`, `המשך תרס"ו - שיעור 6a`. Tanya rows are `<series> - <part_ref>`, `Likkutei Amorim - Perek 9 (2)`, because this channel has no reliable shiur number (see `part_number`). Unnumbered talks are `<series> - <part_ref>`, as gurari's Moadim rows are `מועדים - Lag Baomer`.
- **Part.** From `structure.json`. Tanya: perek and part (A, B, C, D) become `perek` 9 and `part_ref` `Perek 9 (2)`, gurari's notation; `part_number` is the running number in perek/part order (1–46), `part_method` `structure_order`, which also gives the ID3 track. It is **not** gurari's shiur number: gurari's English Tanya has a shiur for perek 5 part 2 that this channel lacks, so from perek 6 on the numbers differ by one [V].
- **Dates.** No caption gives a usable Hebrew date. 64 files carry a time stamp: 53 the recorder's `YYMMDD_HHMM` in the audio's title attribute (`200716_2139`), 11 WhatsApp's `AUDIO-YYYY-MM-DD-HH-MM-SS` export name [V]. The recorder stamp is the start of the recording; the WhatsApp stamp is when the file was saved, usually minutes after the class (`AUDIO-2018-07-08-08-58-26`, posted 2018-07-09) [E]. `class_date_method` says which. Every row has `date_ceiling`, the post date.
- **Language.** No caption names it. A row that is the same recording as a gurari file takes that file's language (`gurari_row`): English from gurari's `אנגלית` collections, except #120 and #131, which are the same recordings as gurari's Yiddish Monsey classes and so are `yi` [V]. Other rows of a series where every matched row agrees take that language (`series_siblings`, in `inferred_fields`). Rows in series with no match at all (Padah Vesholom 5739, the Basi LeGani 5740 sikum, the two Moadim talks, #5) are left empty: probably English like most of the channel, but nothing in the data says so, and the channel has Yiddish classes too [E].
- **Unified links.** A matched row copies gurari's `u_*` (`u_method` `gurari_row`), since it is the same recording. The others go through `drive-sync/scripts/unified_link.py` with `data/unified_map.json` (`u_method` `unified_map`), the same code path as gurari and baras: maamar year and piece from the `book` (`piece:rebbe:5739:פדה_בשלום`), Tanya sections from `perek` (`sec:tanya/likkutei_amarim:17`), Likkutei Sichos volume (`sec:likkutei_sichos:v14`), and per-file entries for the Moadim talks and the Vayechulu shiurim of Hemshech 5666 (`piece:rashab:5666:ויכולו`). Gaps are listed in the map.
- **R2 key.** Only for audio not already in the archive: `mgourarie/audio/<layout_path>.mp3`, the owner's English layout (owner decision 2026-12-16, see `../TODO.md`). gurari's keys follow its Hebrew Drive paths; this source has no folder paths of its own, so the owner's layout is used instead. Keys are unique (case-insensitive), asserted by the build.

## Other speakers

The owner's rule (2026-12-16) for the five classes by other named speakers: include them when the speaker is already in the archive and identifiable; when the speaker is not there, or the match is uncertain, leave them out and list the candidates. Searched: unified/ speakers (`unified/data/speakers`), chassidus.com authors and item file names (`chassidus/data/catalog`), otzer's ID3 artists, and the gurari, baras and zichronos catalogs, in English and Hebrew spellings.

| Message | Speaker as posted | In the archive | Decision |
|---|---|---|---|
| #5, Hilchos Beis Habechirah | `R' Shlomy Kaplan` (file name) | One Shlomo Kaplan: unified speaker 59, `ר' שלמה קפלן`, HM author 59 with 543 items, English and Yiddish shiurim (maamarim, Derech Mitzvosecha, Likkutei Sichos, a Hadran al HaRambam), file names `reb_shlomo_kaplan` up to 5785. The two other Kaplans have other first names (Leibel 135, Levi Yitzchok 136) | **Included**: `speaker_method` `name_unique_in_archive` [E: not checked by voice]. Catalogued; **not uploaded yet** (see below) |
| #45, 2 Tammuz 5779 | `R' Chaim Zaks` | None: no Zaks, Zacks or זאקס/זקס anywhere | Left out |
| #48, #50, Hilchos Yichud 1–2 | `ר׳ אבערלאנדער` (no first name) | One Oberlander: unified 152, Reb Boruch Oberlander, 2 Yiddish farbrengen items. The name fits more than one rav, so the caption does not say which | Left out: uncertain |
| #224, Taharas Hamishpocho 1 | `Rabbi Bluming` (no first name) | Three: unified 30 Shmuel Chaim, 84 Nechemia, 103 Yakov Peretz | Left out: uncertain |

#5 is filed the way unified/ files the Rambam: `subject` `רמב"ם`, `book` and `series` `הלכות בית הבחירה`, `u_work` `work:rambam;work:rambam/avoda`, `u_section` `sec:rambam/avoda:בית_הבחירה` (unified/ gives Rambam rows no genre) [V]. Its artist is `Reb Shlomo Kaplan` (unified's `name_en`), its R2 folder would be `Halacha/`. It is not uploaded yet because one of R' Kaplan's chassidus.com classes, item 3891 (`משא הארון בכתף - #5`, 3,194 s), is 0.8 s from its length; the title is unrelated and the gap is probably chance, but the audio has not been compared ([crosswalk.md](crosswalk.md#examples)). The row is flagged `possible_hm_duplicate` and `other_speaker`.

## Anomalies

1. **#17 and #19 have exactly the same duration** (2233.963 s) but are different recordings: their loudness envelopes do not correlate at 0, 300 or 1,500 s (r ≤ 0.19), and each matches its own gurari file, `ד"ה באתי לגני תשי"א/Shiur 2` and `Shiur 4` [V]. The gurari pair has the same length too (2233.94 s) and different hashes [V], so gurari's TODO question 5 ("byte-identical; one shiur is probably missing") has an answer: both shiurim are there; they were cut at the same length [E: probably a recorder's maximum file length]. Flagged `same_duration`.
2. **#214's WAV header is wrong** (block_align 4 and byte_rate 882,000 for 16-bit mono 44.1 kHz): an input-side seek lands nowhere and players show a tenth of the length [V]. It is the same fault as gurari's 9 Nyack WAVs (gurari TODO, cleanup ideas), so the same recorder made it [E]. The audio decodes fine from the start.
3. **The `.docx` (#130)** is shiur notes for Likkutei Sichos 14 Rosh Hashana shiur 2. It is catalogued (`not_audio`) but not uploaded: the archive puts only audio in R2 (gurari's one PDF is skipped the same way).
4. **No caption** on 18 messages; the structure names them all [V].

## Re-running

```sh
py mgourarie/scripts/probe_source.py --source <download folder>   # capture -> raw/ (see raw/README.md)
py mgourarie/scripts/crosswalk.py                                  # -> data/crosswalk/ (cached audio checks)
py mgourarie/scripts/build_catalog.py                              # -> data/catalog/
py mgourarie/scripts/upload.py --source <download folder> --dry-run
```
The build is deterministic: the same capture gives the same shards.
