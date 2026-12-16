# TODO: mgourarie

What still needs a person: open questions for the owner, decisions taken, and what is left undone. Structure decisions are in [`data/structure.json`](data/structure.json) (rerun `scripts/build_catalog.py` after changing it); move answered questions to **Decided**, with the date.

## Open questions for the owner

1. **#5, R' Shlomy Kaplan, Hilchos Beis Habechirah.** Catalogued as Reb Shlomo Kaplan (unified 59), the only Shlomo Kaplan in the archive (`speaker_method` `name_unique_in_archive`, not checked by voice). Confirm he is the same person. It is **not uploaded yet**: chassidus.com item 3891 (`משא הארון בכתף - #5`, his Derech Mitzvosecha class, 3,194 s) is 0.8 s from its length. Probably chance, but someone should listen to both (or allow an audio comparison against the chassidus.com MP3). If they differ, add `"not_hm_item": 3891` to the #5 item in `data/structure.json`, then rerun `scripts/crosswalk.py`, `scripts/build_catalog.py` and `scripts/upload.py`; if they are the same, the row should link to item 3891 instead.
2. **Other speakers left out** (owner rule of 2026-12-16: include only speakers identifiable in the archive):
   - #45, R' Chaim Zaks (2 Tammuz 5779): not in the archive at all.
   - #48, #50, R' Oberlander (Hilchos Yichud 1–2, caption `ר׳ אבערלאנדער`, no first name): the archive has only Reb Boruch Oberlander (unified 152, 2 Yiddish farbrengen items). Is it him?
   - #224, "Rabbi Bluming" (Taharas Hamishpocho 1): three Blumings in the archive (unified 30 Shmuel Chaim, 84 Nechemia, 103 Yakov Peretz). Which, if any?
   To include one, give it a speaker and an item in `data/structure.json`, remove it from `excluded_message_ids`, and rebuild and upload.
3. **#4, "The Showing of the 3rd Beis Hamikdash"** (speaker unknown) stays left out. If it is R' Gourarie, add an item for it (a Moadim talk?), rebuild, and upload.
4. **Language of the series with no archive match** (Padah Vesholom 5739, Basi LeGani 5740 sikum, the two Moadim talks, #5). Most matched rows of the channel are English, but two (#120, #131) are the same recordings as gurari's Yiddish Monsey classes, so `language` is left empty where nothing says. Confirm, and it can be set in `structure.json`.
5. **Unified links for the Moadim talks and the sikum.** `2 Sivan` is linked to the date (`cal:09-06`, inferred) only; `Kinus Torah` to Chol Hamoed Sukkos (`cal:01-15`). Better sids, if any, are welcome.

## Decided

- **2026-12-16, identity.** R' Moshe Gourarie of this channel is the same teacher as gurari/, Reb Moshe Eliyohu Gourarie, unified speaker 73 (`speaker_method` `owner_confirmed`). The recordings agree: 173 of his 185 messages are the same recordings as gurari Drive files (`docs/crosswalk.md`).
- **2026-12-16, #143 and #186 are in gurari.** The owner listened and confirmed #143 (Vayechulu 4) is gurari's `ויכולו תרס"ו/Shiur 4 (43-4)`, and expected #186 (Ki Yishalcha shiur 4) to be gurari's English `Shiur 4` too; the audio agrees (r 0.985 and 0.931, re-cuts with 160 s and 324 s extra). The re-cut search was widened to 400 s (`scripts/crosswalk.py`), the two uploads were removed with `upload.py --prune-matched`, and the rows now link to gurari (`docs/crosswalk.md`).
- **2026-12-16, R2 keys.** Audio goes under `mgourarie/audio/` in the owner's English layout: `mgourarie/audio/Tanya/Perek 09/Perek 09 - Part B.mp3`, `mgourarie/audio/Maamarim/Basi LeGani 5719/03 - Basi LeGani 5719 - Shiur 3.mp3`. (gurari's keys follow its Hebrew Drive folders; this channel has no folders of its own.)
- **2026-12-16, other speakers.** Another speaker's class (even halacha) is included when the speaker is already in the archive and identifiable, else left out until the owner decides; #4 (speaker unknown) is left out. Applied: #5 included (Reb Shlomo Kaplan, unified 59); #45, #48, #50, #224 and #4 left out (`excluded_message_ids` in `data/structure.json`, with reasons; evidence in `docs/catalog.md#other-speakers`). R' Gourarie's own Moadim talks stay.
- **2026-12-16, tags and catalog fields follow gurari.** ID3 tags come from `drive-sync/scripts/sync.py` `tags_for()` with the t.me link as the comment; artist `Reb Moshe Eliyohu Gourarie`; album from `album_format` `["{series_clean}", "{collection}"]`; Hebrew series and titles written as gurari writes them (`docs/catalog.md`).
- **Matched messages are links, not uploads.** A message that is the same recording as a gurari file is not uploaded again; its row points to the gurari file (`same_as_gurari_drive_id`), and through it to chassidus.com and unified/.
- **#40** is byte-identical to #39: catalogued with `excluded` yes, not uploaded.
- **#172 and #175** (both captioned Noach shiur 2) are different recordings: kept as 29a and 29b.
- **#194** (no caption) is Tanya perek 9 part B by listening, so #196 is 9C. The crosswalk agrees.
- **The `.docx` (#130)** is catalogued but not uploaded: the archive puts only audio in R2.

## Left undone

- **The sites do not read this project yet.** `sites/packages/data` lists its sources by name (`hm`, `otzer`, `gurari`, `baras`, `zichronos`); adding `mgourarie` means a new input reader keyed by `source_id`, since this project has no `drive_id`. The 12 uploaded recordings and the 186 rows are ready for it.
- **gurari could use the post dates.** Each matched gurari row's class was given by its Telegram post date (`posted_at`), often years before gurari's `drive_modified`. gurari's catalog does not read it.
- **gurari's TODO question 5** (`באתי לגני תשי"א` Shiur 2 and Shiur 4 "byte-identical") has an answer here: they have the same length but are different recordings (`docs/catalog.md`, anomaly 1). gurari's TODO is not changed by this project.

## For the owners of `unified/` (found here; not changed by this project)

- The 10 uploaded messages (and the `.docx`) are R' Gourarie recordings that unified does not have: their rows carry `unified_speaker_id` 73 and `u_*` links, ready to add as recordings.
