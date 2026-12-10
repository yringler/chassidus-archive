# TODO: gurari

This file tracks what still needs a person: open questions for the owner, cleanup ideas, and a generated review queue.

**How to resolve something.** Record the decision in [`data/overrides.json`](data/overrides.json), keyed by `drive_id` for a file or `folder_path` for a folder. You can `set` fields, `exclude` a file, or `ack_flags` you've reviewed. Then rerun `scripts/build_catalog.py && scripts/build_todo.py`, or the sync, which runs both. The item drops out of the queue, and the decision survives every future re-crawl. Move answered questions below to **Decided**, with the date.

## Open questions for the owner

1. **Nyack WAVs vs. MP3s.** The 9 WAVs in `תרס"ו - נייאק - אידיש` are the originals of the 9 MP3s in `אידיש - ישיבה/המשך תרס"ו/1. יום טוב...` (each WAV is ≈11.02× the MP3's size, the CD-to-128 kbps ratio). Both are converted for now. Should R2 keep only the WAV-derived version? Recommended: yes, it's the better source.
2. **Monsey audience.** `היכל מנחם מונסי` classes are labeled audience `קהל`, meaning a public shul class. Is that right?
3. **Nyack = yeshiva?** The Nyack WAVs are labeled `ישיבה` only because they match the yeshiva MP3s. Are the Yiddish yeshiva classes given in Nyack?
4. **Language of `גמרא` and `שונות`.** No folder name says. Are they Yiddish or English?
5. **`Shiur 14 (missing)`** is a full 26.6 MB file. What does "missing" mean here?
6. **`באתי לגני תשי"א` (Girsa): `Shiur 2` and `Shiur 4` are byte-identical.** One shiur is probably missing from the Drive, and the other number is a copy.
7. **`כימי צאתך תשל"ט`: `MG Pesach 1` and `Shiur 1` are byte-identical.** Is one of them a copy?
8. **`תניא - אנגלית` has folders `1.` and `3.` but no `2.`.** Is that intentional?
9. **Igeres Hateshuva (Monsey) switches from `Shiur 15` to `MG 16`–`MG 21`.** They're parsed as parts 16–21. What does "MG" stand for?

### Audio format (applies to every project; the default is in effect)
- **Bitrate: 96 kbps mono MP3 (default) or 64 kbps?** Most gurari sources are 56–64 kbps at 44.1 kHz. An A/B test on 5 sources found 96k ≈5 dB cleaner than 64k on those, because each re-encode adds its own artifacts. 96k makes gurari ≈21 GB in R2; 64k would make it ≈14 GB.
- **Clipped recordings:** 7 of 24 sampled files were already clipped in the source. That can't be repaired. The review queue lists a file only when the clipping is severe (0.15% or more of its samples at full scale; `SEVERE_CLIP_FRACTION` in `drive-sync/scripts/build_todo.py`); the rest are counted in its audio summary.
- **`Perokim 18-25.mp3` is really a 2-page PDF** (Tanya summary notes?). Should it be stored in R2 as a PDF? Right now it's skipped.

### ID3 tags on the R2 copies (to be confirmed)
- **Album.** `TALB` is the series folder name with a leading `N. ` removed (`series_clean`), falling back to the collection (`album_format` in `sync.json`). The same maamar taught in two collections (e.g. `שער היחוד והאמונה` in Monsey and in the iyun class) gets the same album name, so a music player would merge them.

## For the owners of `unified/` (found here; not changed by this project)

- **Possible misattribution:** HM items 48443–48449, "Podo BeSholom (5726) / Series 1" in the English library, are credited to author 59, Reb Shlomo Kaplan, but their file names say `reb_moshe_gourarie`. unified has no flag on them.
- **The +3 s offset is an HM upload batch, not otzer trimming and not a language effect.** HM files uploaded before 2024-07-01 (the bulk upload of 2024-06-03) run +3.3 s (median) longer than the Drive originals; later uploads, including Yiddish ones, run 0.0 s. unified's findings mark this as a guess; the evidence is in `docs/hm-crosswalk.md`.
- **Hemshech 5666 pieces are split by site and by abbreviation** (`יוט_של_רה` / `יוט_של_ראש` / `יום_טוב_של`). Our ordered Hebrew and English Hemshech folders are a ready test set.
- **`year:5675` is missing from unified's vocab** (ויהי הענן תרע"ה); unified creates year sids only for years it has seen, so our `u_year` stays empty for it. Consider exempting `year:` sids the way piece ids are exempt. Other gaps, such as Gemara and Hemshech 5666 sections, are listed in `docs/catalog.md` § Links to unified.
- **Speaker 73 gaps the crosswalk can fill:** work for 114 of the 118 recordings that lack it, section for all 17 that lack it, and 128 of the 131 `transcript_priority` rows (`data/crosswalk/summary.json`).

## Cleanup ideas (for the owner's Drive; not done here)

- Name the 97 + 11 date-named recordings in the two "not yet organized" folders by shiur and perek.
- Remove the three exact duplicate SoundRecord files in `פרקים יח ואילך - עוד לא מסודר`.
- The abbreviation quote mark is written `''` in some folder names and `"` in others; pick one.
- `אידיש - היכל מנחם מונסי/תניא - סיכום/Perokim 18-25.mp3` is a PDF; rename it to `.pdf`.
- All 9 Nyack WAVs have a corrupt header (block_align 4 and byte_rate 882000 instead of 2 and 88200). Players show a duration 10× too short. The audio data is fine, and the converted MP3s are correct.
- Artist tags in the source MP3s are spelled several ways, and some titles carry junk (`TYER=0000`, "Trial Version", Hebrew turned into `????`). R2 copies get clean tags from the catalog; the Drive originals still have the junk.

## Decided

- **2026-12-10: ID3 artist is `Reb Moshe Eliyohu Gourarie`**, the spelling chassidus.com (Heichal Menachem) uses for him as author 73. He is also unified speaker 73; this is recorded as `unified_speaker_id` in `sync.json`. His own Drive files say "R' Moshe Gurary" / "הרב משה גוראריה".
- **2026-12-10: loudness target −18 LUFS** (true peak −1.5 dBTP, LRA 11), instead of the proposed −16. The reason is headroom: at −16, MP3 encoding pushed true peaks up to +1 dBTP, and 11 of 24 sample files had samples at full scale. This applies to all projects.
- **2026-12-10: originals are not stored in R2.** They stay in Google Drive, and the catalog keeps `drive_url` / `drive_download_url` for every file. Only the normalized MP3s go to R2.

<!-- BEGIN GENERATED REVIEW QUEUE: written by drive-sync/scripts/build_todo.py; edits here are overwritten -->

## Review queue (generated)

### `duplicate_name` (6 files)

Two files share a name in one folder. **To resolve:** Keep both, or exclude one.

| File | drive_id | Notes |
|---|---|---|
| [תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-02-23-09-34-35.mp3](https://drive.google.com/file/d/1Ca4W8uM67BNvemzzIvsl00fwl666mOKd/view) | `1Ca4W8uM67BNvemzzIvsl00fwl666mOKd` | same size as תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-02-23-09-34-35.mp3 [1uxPE2ns] |
| [תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-02-23-09-34-35.mp3](https://drive.google.com/file/d/1uxPE2nsV80rmThgBywnqO0r1xkShTgMD/view) | `1uxPE2nsV80rmThgBywnqO0r1xkShTgMD` | same size as תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-02-23-09-34-35.mp3 [1Ca4W8uM] |
| [תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-03-02-09-34-45.mp3](https://drive.google.com/file/d/1pzD32K4fEBGP-NbM7tkNjRtOoze5Zi2N/view) | `1pzD32K4fEBGP-NbM7tkNjRtOoze5Zi2N` | same size as תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-03-02-09-34-45.mp3 [1wwv4CfZ] |
| [תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-03-02-09-34-45.mp3](https://drive.google.com/file/d/1wwv4CfZmt7vz_KDM5xzfQpk2QzAFVaQc/view) | `1wwv4CfZmt7vz_KDM5xzfQpk2QzAFVaQc` | same size as תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-03-02-09-34-45.mp3 [1pzD32K4] |
| [תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-03-09-09-37-45.mp3](https://drive.google.com/file/d/10pWVio6R3GzjIwTrurFbAuSiAs0HCXHO/view) | `10pWVio6R3GzjIwTrurFbAuSiAs0HCXHO` | same size as תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-03-09-09-37-45.mp3 [172TEVKm] |
| [תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-03-09-09-37-45.mp3](https://drive.google.com/file/d/172TEVKmZs7yBM_NFrkLDWbZcUp7sWQLf/view) | `172TEVKmZs7yBM_NFrkLDWbZcUp7sWQLf` | same size as תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-03-09-09-37-45.mp3 [10pWVio6] |

### `same_size_duplicate` (10 files)

Byte-identical size to another file: probably the same recording. **To resolve:** Exclude the copy, or ack if they really differ.

| File | drive_id | Notes |
|---|---|---|
| [אידיש - היכל מנחם מונסי/כימי צאתך תשל"ט/MG Pesach 1.mp3](https://drive.google.com/file/d/12l8V4CB5Yu-9GFNPRkturwrjOmFk7prW/view) | `12l8V4CB5Yu-9GFNPRkturwrjOmFk7prW` | same size as אידיש - היכל מנחם מונסי/כימי צאתך תשל"ט/Shiur 1.mp3 [1xy0HqbY] |
| [אידיש - היכל מנחם מונסי/כימי צאתך תשל"ט/Shiur 1.mp3](https://drive.google.com/file/d/1xy0HqbYnM5QK0EfRZI4Kq2lW9qMCBvih/view) | `1xy0HqbYnM5QK0EfRZI4Kq2lW9qMCBvih` | same size as אידיש - היכל מנחם מונסי/כימי צאתך תשל"ט/MG Pesach 1.mp3 [12l8V4CB] |
| [אנגלית - אנ''ש - גירסא/ד"ה באתי לגני תשי"א/Shiur 2.mp3](https://drive.google.com/file/d/16Irf-kG_RF-jD-sx05E68ZZ3ikcm7IFY/view) | `16Irf-kG_RF-jD-sx05E68ZZ3ikcm7IFY` | same size as אנגלית - אנ''ש - גירסא/ד"ה באתי לגני תשי"א/Shiur 4.mp3 [1JplECo6] |
| [אנגלית - אנ''ש - גירסא/ד"ה באתי לגני תשי"א/Shiur 4.mp3](https://drive.google.com/file/d/1JplECo6StOkH0EyJCZXyU4G-8vGtPINe/view) | `1JplECo6StOkH0EyJCZXyU4G-8vGtPINe` | same size as אנגלית - אנ''ש - גירסא/ד"ה באתי לגני תשי"א/Shiur 2.mp3 [16Irf-kG] |
| [תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-02-23-09-34-35.mp3](https://drive.google.com/file/d/1Ca4W8uM67BNvemzzIvsl00fwl666mOKd/view) | `1Ca4W8uM67BNvemzzIvsl00fwl666mOKd` | same size as תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-02-23-09-34-35.mp3 [1uxPE2ns] |
| [תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-02-23-09-34-35.mp3](https://drive.google.com/file/d/1uxPE2nsV80rmThgBywnqO0r1xkShTgMD/view) | `1uxPE2nsV80rmThgBywnqO0r1xkShTgMD` | same size as תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-02-23-09-34-35.mp3 [1Ca4W8uM] |
| [תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-03-02-09-34-45.mp3](https://drive.google.com/file/d/1pzD32K4fEBGP-NbM7tkNjRtOoze5Zi2N/view) | `1pzD32K4fEBGP-NbM7tkNjRtOoze5Zi2N` | same size as תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-03-02-09-34-45.mp3 [1wwv4CfZ] |
| [תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-03-02-09-34-45.mp3](https://drive.google.com/file/d/1wwv4CfZmt7vz_KDM5xzfQpk2QzAFVaQc/view) | `1wwv4CfZmt7vz_KDM5xzfQpk2QzAFVaQc` | same size as תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-03-02-09-34-45.mp3 [1pzD32K4] |
| [תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-03-09-09-37-45.mp3](https://drive.google.com/file/d/10pWVio6R3GzjIwTrurFbAuSiAs0HCXHO/view) | `10pWVio6R3GzjIwTrurFbAuSiAs0HCXHO` | same size as תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-03-09-09-37-45.mp3 [172TEVKm] |
| [תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-03-09-09-37-45.mp3](https://drive.google.com/file/d/172TEVKmZs7yBM_NFrkLDWbZcUp7sWQLf/view) | `172TEVKmZs7yBM_NFrkLDWbZcUp7sWQLf` | same size as תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-03-09-09-37-45.mp3 [10pWVio6] |

### `likely_same_recording` (18 files)

Looks like the same recording in another format (e.g. WAV original + MP3 encode). **To resolve:** Keep the better source and exclude the other, or keep both.

| File | drive_id | Notes |
|---|---|---|
| [אידיש - ישיבה/המשך תרס"ו/1. יום טוב של ראש השנה תרס"ו/Shiur 1.mp3](https://drive.google.com/file/d/1QdyXK4LUTW9DmD7Qzbicf9Do957jpKcl/view) | `1QdyXK4LUTW9DmD7Qzbicf9Do957jpKcl` | likely a 128 kbps encode of תרס"ו - נייאק - אידיש/יום טוב/שעור1.wav (size ratio 11.022) |
| [אידיש - ישיבה/המשך תרס"ו/1. יום טוב של ראש השנה תרס"ו/Shiur 2.mp3](https://drive.google.com/file/d/1Ai4sRbUXfAjWOCuiNE_82JXY8Sq347al/view) | `1Ai4sRbUXfAjWOCuiNE_82JXY8Sq347al` | likely a 128 kbps encode of תרס"ו - נייאק - אידיש/יום טוב/שיעור2.wav (size ratio 11.022) |
| [אידיש - ישיבה/המשך תרס"ו/1. יום טוב של ראש השנה תרס"ו/Shiur 3.mp3](https://drive.google.com/file/d/10Gj3RIk1Wwn8-yT7UVW6spzHTDeUznYk/view) | `10Gj3RIk1Wwn8-yT7UVW6spzHTDeUznYk` | likely a 128 kbps encode of תרס"ו - נייאק - אידיש/יום טוב/שיעור3.wav (size ratio 11.020) |
| [אידיש - ישיבה/המשך תרס"ו/1. יום טוב של ראש השנה תרס"ו/Shiur 4.mp3](https://drive.google.com/file/d/1Kt2F25Guu5lSonWrGJDkgkHhhm_wF4oi/view) | `1Kt2F25Guu5lSonWrGJDkgkHhhm_wF4oi` | likely a 128 kbps encode of תרס"ו - נייאק - אידיש/יום טוב/שיעור4.wav (size ratio 11.021) |
| [אידיש - ישיבה/המשך תרס"ו/1. יום טוב של ראש השנה תרס"ו/Shiur 5.mp3](https://drive.google.com/file/d/11C4G6VpV_1Hb4GGJWtZak5GjificVjdG/view) | `11C4G6VpV_1Hb4GGJWtZak5GjificVjdG` | likely a 128 kbps encode of תרס"ו - נייאק - אידיש/יום טוב/שיעור5.wav (size ratio 11.022) |
| [אידיש - ישיבה/המשך תרס"ו/1. יום טוב של ראש השנה תרס"ו/Shiur 6.mp3](https://drive.google.com/file/d/1WM5o4n1igJFiWxd4eZKSjYnl8J6Su1ti/view) | `1WM5o4n1igJFiWxd4eZKSjYnl8J6Su1ti` | likely a 128 kbps encode of תרס"ו - נייאק - אידיש/יום טוב/שיעור 6.wav (size ratio 11.022) |
| [אידיש - ישיבה/המשך תרס"ו/1. יום טוב של ראש השנה תרס"ו/Shiur 7.mp3](https://drive.google.com/file/d/18PAKpgJwWD3UWRdXsoAaocCvW1FuI8yb/view) | `18PAKpgJwWD3UWRdXsoAaocCvW1FuI8yb` | likely a 128 kbps encode of תרס"ו - נייאק - אידיש/יום טוב/שיעור 7.wav (size ratio 11.021) |
| [אידיש - ישיבה/המשך תרס"ו/1. יום טוב של ראש השנה תרס"ו/Shiur 8.mp3](https://drive.google.com/file/d/1fl1anGg5tZz5h7RorI_7xu7rfDND0Shz/view) | `1fl1anGg5tZz5h7RorI_7xu7rfDND0Shz` | likely a 128 kbps encode of תרס"ו - נייאק - אידיש/יום טוב/שיעור 8.wav (size ratio 11.021) |
| [אידיש - ישיבה/המשך תרס"ו/1. יום טוב של ראש השנה תרס"ו/Shiur 9.mp3](https://drive.google.com/file/d/1mKJXpoC1AuGdwr9NCiDVSRx05atAWTej/view) | `1mKJXpoC1AuGdwr9NCiDVSRx05atAWTej` | likely a 128 kbps encode of תרס"ו - נייאק - אידיש/יום טוב/shiur 9.wav (size ratio 11.021) |
| [תרס"ו - נייאק - אידיש/יום טוב/shiur 9.wav](https://drive.google.com/file/d/1ZqikcG7cwBRpRPxO4z1kQ96ieoT_kFq7/view) | `1ZqikcG7cwBRpRPxO4z1kQ96ieoT_kFq7` | likely the original of אידיש - ישיבה/המשך תרס"ו/1. יום טוב של ראש השנה תרס"ו/Shiur 9.mp3 (size ratio 11.021) |
| [תרס"ו - נייאק - אידיש/יום טוב/שיעור2.wav](https://drive.google.com/file/d/1Pxsr8FjUQY7mD_tC0d2iG002EuEgi33F/view) | `1Pxsr8FjUQY7mD_tC0d2iG002EuEgi33F` | likely the original of אידיש - ישיבה/המשך תרס"ו/1. יום טוב של ראש השנה תרס"ו/Shiur 2.mp3 (size ratio 11.022) |
| [תרס"ו - נייאק - אידיש/יום טוב/שיעור3.wav](https://drive.google.com/file/d/1vBCnhjEqQSchnYomKfgmnLnP3zMHO8jg/view) | `1vBCnhjEqQSchnYomKfgmnLnP3zMHO8jg` | likely the original of אידיש - ישיבה/המשך תרס"ו/1. יום טוב של ראש השנה תרס"ו/Shiur 3.mp3 (size ratio 11.020) |
| [תרס"ו - נייאק - אידיש/יום טוב/שיעור4.wav](https://drive.google.com/file/d/1PBEIZzzRdAx3QIhFEtPild9xGjlILlcL/view) | `1PBEIZzzRdAx3QIhFEtPild9xGjlILlcL` | likely the original of אידיש - ישיבה/המשך תרס"ו/1. יום טוב של ראש השנה תרס"ו/Shiur 4.mp3 (size ratio 11.021) |
| [תרס"ו - נייאק - אידיש/יום טוב/שיעור5.wav](https://drive.google.com/file/d/1eH7IRyvVIEAqWVP4vaMMT_W4BF5JV6V-/view) | `1eH7IRyvVIEAqWVP4vaMMT_W4BF5JV6V-` | likely the original of אידיש - ישיבה/המשך תרס"ו/1. יום טוב של ראש השנה תרס"ו/Shiur 5.mp3 (size ratio 11.022) |
| [תרס"ו - נייאק - אידיש/יום טוב/שיעור 6.wav](https://drive.google.com/file/d/17RPkGVb4EE4TmzmHXKNZWOe1j5nK8rx7/view) | `17RPkGVb4EE4TmzmHXKNZWOe1j5nK8rx7` | likely the original of אידיש - ישיבה/המשך תרס"ו/1. יום טוב של ראש השנה תרס"ו/Shiur 6.mp3 (size ratio 11.022) |
| [תרס"ו - נייאק - אידיש/יום טוב/שיעור 7.wav](https://drive.google.com/file/d/1KMJ1H8Wx7SMO2E3VSUskbvkC6sLlvZxZ/view) | `1KMJ1H8Wx7SMO2E3VSUskbvkC6sLlvZxZ` | likely the original of אידיש - ישיבה/המשך תרס"ו/1. יום טוב של ראש השנה תרס"ו/Shiur 7.mp3 (size ratio 11.021) |
| [תרס"ו - נייאק - אידיש/יום טוב/שיעור 8.wav](https://drive.google.com/file/d/1jXVH-S5FEj5NAwT4RQD2GshiRZq-Lctl/view) | `1jXVH-S5FEj5NAwT4RQD2GshiRZq-Lctl` | likely the original of אידיש - ישיבה/המשך תרס"ו/1. יום טוב של ראש השנה תרס"ו/Shiur 8.mp3 (size ratio 11.021) |
| [תרס"ו - נייאק - אידיש/יום טוב/שעור1.wav](https://drive.google.com/file/d/1ZrTZhRzfFyK3-WsasZQ7T2SmwB03FRxL/view) | `1ZrTZhRzfFyK3-WsasZQ7T2SmwB03FRxL` | likely the original of אידיש - ישיבה/המשך תרס"ו/1. יום טוב של ראש השנה תרס"ו/Shiur 1.mp3 (size ratio 11.022) |

### `mislabeled_type` (1 file)

The name says one format, Drive serves another. **To resolve:** Check what it really is; exclude if not audio.

| File | drive_id | Notes |
|---|---|---|
| [אידיש - היכל מנחם מונסי/תניא - סיכום/Perokim 18-25.mp3](https://drive.google.com/file/d/1yPdJvVAk53Wa-V-WG2m2oy8P_tDZKkrZ/view) | `1yPdJvVAk53Wa-V-WG2m2oy8P_tDZKkrZ` | named .mp3 but served as application/octet-stream with Drive icon application/pdf; 337250 bytes |

### `name_says_missing` (3 files)

The filename itself says something is missing. **To resolve:** Find the missing part, or ack.

| File | drive_id | Notes |
|---|---|---|
| [אידיש - היכל מנחם מונסי/שער היחוד והאמונה/Shiur 14 (missing).mp3](https://drive.google.com/file/d/1XTINvM7VF70qED69KKPTt5mU_Atg3aE8/view) | `1XTINvM7VF70qED69KKPTt5mU_Atg3aE8` | filename note: missing |
| [אידיש - ישיבה/ד"ה להבין ענין נרות חנוכה תשכ"ו/Shiur 2 (Missing second half).mp3](https://drive.google.com/file/d/16OsKBsaMzfncXDlsQlVLNkx2SnxX9cD9/view) | `16OsKBsaMzfncXDlsQlVLNkx2SnxX9cD9` | filename note: Missing second half |
| [אידיש - ישיבה/ד"ה פדה בשלום תשכ"ו/Shiur 3 (Shiurim 4-5 are missing).mp3](https://drive.google.com/file/d/1f3hLKK_RrEtQF4tMDtRreYhztAM1DuE6/view) | `1f3hLKK_RrEtQF4tMDtRreYhztAM1DuE6` | filename note: Shiurim 4-5 are missing |

### `no_language` (13 files)

Language could not be inferred from folder names. **To resolve:** Set language (en/yi/he).

| File | drive_id | Notes |
|---|---|---|
| [גמרא/Bava Basra/Shiur 1 (2a).mp3](https://drive.google.com/file/d/1Nn6fV9jeZNImyd-zs-7wPaWW36u_nZaf/view) | `1Nn6fV9jeZNImyd-zs-7wPaWW36u_nZaf` |  |
| [גמרא/Bava Basra/Shiur 2 (2a).mp3](https://drive.google.com/file/d/1ZTnZ4G3K6W7dvYO_Zl3nb7TJvDqmbuRp/view) | `1ZTnZ4G3K6W7dvYO_Zl3nb7TJvDqmbuRp` |  |
| [גמרא/Bava Basra/Shiur 3 (2a).mp3](https://drive.google.com/file/d/1AN6FMeh8UbkXBGnCiby6feM3VmZyMztX/view) | `1AN6FMeh8UbkXBGnCiby6feM3VmZyMztX` |  |
| [גמרא/Bava Basra/Shiur 4 (2a).mp3](https://drive.google.com/file/d/1oCREAZg8ZY4TWV_IbgFEgF193P2HVpiZ/view) | `1oCREAZg8ZY4TWV_IbgFEgF193P2HVpiZ` |  |
| [גמרא/Bava Basra/Shiur 5 (2a).mp3](https://drive.google.com/file/d/1emuikwvxofHQYfK24QYDLx1g8ycdW0H6/view) | `1emuikwvxofHQYfK24QYDLx1g8ycdW0H6` |  |
| [גמרא/Bava Basra/Shiur 6 (2a).mp3](https://drive.google.com/file/d/15oCPhgVhkYwcAcyTL9UHrltrZY0Kw47g/view) | `15oCPhgVhkYwcAcyTL9UHrltrZY0Kw47g` |  |
| [גמרא/Bava Basra/Shiur 7 (2ab).mp3](https://drive.google.com/file/d/1MciVTLjSht7eEXExT4mQLxFJtKIexFrU/view) | `1MciVTLjSht7eEXExT4mQLxFJtKIexFrU` |  |
| [גמרא/Bava Basra/Shiur 8 (2ab).mp3](https://drive.google.com/file/d/17lk28YqJkycO6jssYvvW2Mu3v4h0Tqrx/view) | `17lk28YqJkycO6jssYvvW2Mu3v4h0Tqrx` |  |
| [גמרא/Bava Basra/Shiur 9 (2b).mp3](https://drive.google.com/file/d/1zb3e5_lFhTg_DhYb4fwHEGm28HHR4lgZ/view) | `1zb3e5_lFhTg_DhYb4fwHEGm28HHR4lgZ` |  |
| [גמרא/Bava Basra/Shiur 10 (2b).mp3](https://drive.google.com/file/d/18NFBCWbBQNfI3owj_rIdRekXCQVBGi1R/view) | `18NFBCWbBQNfI3owj_rIdRekXCQVBGi1R` |  |
| [גמרא/Bava Basra/Shiur 11 (2b).mp3](https://drive.google.com/file/d/198UXuwF10LX2kX2_tZE9KEtpUDiw7lk0/view) | `198UXuwF10LX2kX2_tZE9KEtpUDiw7lk0` |  |
| [גמרא/Bava Basra/Shiur 12 (2b).mp3](https://drive.google.com/file/d/1w7ArKwuxlzsc3a5dmLI7s-lczOK8DcMS/view) | `1w7ArKwuxlzsc3a5dmLI7s-lczOK8DcMS` |  |
| [שונות/Reshimas HaMenorah.mp3](https://drive.google.com/file/d/1w4Fb1w_JiPwjj4vsmXo77F7HGfUpqhAW/view) | `1w4Fb1w_JiPwjj4vsmXo77F7HGfUpqhAW` |  |

### `part_gaps` (6 series)

Shiur numbers skip; the missing ones may be absent from Drive. **To resolve:** Ack if they never existed.

| Folder | Detail |
|---|---|
| [אידיש - היכל מנחם מונסי/ונחה תשכ"ה](https://drive.google.com/drive/folders/16j9cLVI4HCf1UOySTxVyVw9ZUF1F6teJ) | missing: 1,2,3 |
| [אידיש - היכל מנחם מונסי/לקוטי אמרים - תניא](https://drive.google.com/drive/folders/1SGxmzA6JizX47GxQzCi3b1hRyxgFTXvs) | missing: 21 |
| [אנגלית - אנ"ש - עיון/המשך תרס"ו/תרס"ו - על הסדר (ה'תשפ"ד)/1. Yom Tov Shel Rosh Hashana 5666](https://drive.google.com/drive/folders/1qLraemCnqo9uJji_BivyL5OxHqYVch67) | missing: 1 |
| [אנגלית - אנ"ש - עיון/המשך תרס"ו/תרס"ו - שיעורי סיכום ועיון](https://drive.google.com/drive/folders/1zvVWxSmP_ohL5Yf0wYOjzI6PSwq82ldu) | missing: 10,15 |
| [אנגלית - אנ"ש - עיון/שער היחוד והאמונה](https://drive.google.com/drive/folders/13sv-7e5tknIVYMKwRNWpJMNum3Ca3YU5) | missing: 3,4,5,6,7 |
| [אנגלית - אנ''ש - גירסא/ד"ה כימי צאתך תשל"ט](https://drive.google.com/drive/folders/1lQc76bfYLAd6SKSgs7EL-OPZX7PnGhkV) | missing: 2 |

### `unsorted_folder` (2 series)

The teacher marked this folder as not yet organized. **To resolve:** Re-check after Drive is reorganized.

| Folder | Detail |
|---|---|
| [תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר](https://drive.google.com/drive/folders/12tIdDD8UdUwHB8Ar3mc3Grt-14JcU0dT) | 97 files |
| [תניא - אנגלית/1. Likkutei Amorim/פרקים מח ואילך (לא כ"כ מסודר)](https://drive.google.com/drive/folders/1OVdIBK6t2VC15FGk7JmGfzw5LKCfMlth) | 11 files |

### Audio problems (46 files)

Listed only when a person can act: the file failed or is quarantined (the sync stops retrying it until it changes in Drive or runs with `--retry-quarantined`), is not audio, could not be fully decoded, is noisy or very quiet, missed the loudness target, or is severely clipped (≥ 0.15% of samples at full scale). **To resolve:** listen, then exclude, replace in Drive, or ack with `audio_warning`.

| File | ok | Issues |
|---|---|---|
| [אידיש - היכל מנחם מונסי/אגרת התשובה/Shiur 6 (Perek 4 (1)).mp3](https://drive.google.com/file/d/1dvLC1KJXPwNWtAg8xHkszlarDX4e2aOb/view) | yes | noisy source: loudness is only ~14.1 dB above the background |
| [אידיש - היכל מנחם מונסי/לקוטי אמרים - תניא/Shiur 23 (Perek 12 (2)).mp3](https://drive.google.com/file/d/18i2NgG13HwOEpxkG2xdVCEileWZ2iHX1/view) | yes | noisy source: loudness is only ~13.8 dB above the background |
| [אידיש - היכל מנחם מונסי/לקוטי אמרים - תניא/Shiur 24 (Perek 13 (1)).mp3](https://drive.google.com/file/d/1ejgf-8o3Itl9C6y0-BqaJXPGvPyhDhDl/view) | yes | noisy source: loudness is only ~13.4 dB above the background |
| [אידיש - היכל מנחם מונסי/לקוטי אמרים - תניא/Shiur 26 (Perek 14 (1)).mp3](https://drive.google.com/file/d/1SsVl9QtGTAoUURgEidw7I41SsGE1uIz7/view) | yes | noisy source: loudness is only ~12.7 dB above the background |
| [אידיש - היכל מנחם מונסי/לקוטי אמרים - תניא/Shiur 31 (Perek 17).mp3](https://drive.google.com/file/d/1APInwulAs0pYPoyne-O__VC_wAAm_ag5/view) | yes | noisy source: loudness is only ~14.2 dB above the background |
| [אידיש - היכל מנחם מונסי/לקוטי אמרים - תניא/Shiur 35 (Perek 19 (2)).mp3](https://drive.google.com/file/d/1OoFCQ0f-_OMvAUB-ng_1pITz6G0KgOwD/view) | yes | noisy source: loudness is only ~14.7 dB above the background |
| [אידיש - היכל מנחם מונסי/לקוטי אמרים - תניא/Shiur 41 (Perek 22 (1)).mp3](https://drive.google.com/file/d/145fQj8XUU-9DPgt-vAHJqQ_Xgop9QlcY/view) | yes | noisy source: loudness is only ~14.9 dB above the background |
| [אידיש - היכל מנחם מונסי/לקוטי אמרים - תניא/Shiur 43 (Perek 23 (1)).mp3](https://drive.google.com/file/d/19eUM9DFKCKUvnVtv9JpJ_B6dXEIKhSIm/view) | yes | noisy source: loudness is only ~13.6 dB above the background |
| [אידיש - היכל מנחם מונסי/לקוטי אמרים - תניא/Shiur 44 (Perek 23 (2)).mp3](https://drive.google.com/file/d/1IfbrQv34EBp461S7KPpPzLMMI9Owdqsw/view) | yes | noisy source: loudness is only ~14.5 dB above the background |
| [אידיש - היכל מנחם מונסי/לקוטי אמרים - תניא/Shiur 45 (Perek 23 (3)).mp3](https://drive.google.com/file/d/1cCmBfKQZdVqt6M6GlcNaZ3AymPfJu1jP/view) | yes | noisy source: loudness is only ~14.2 dB above the background |
| [אידיש - היכל מנחם מונסי/לקוטי אמרים - תניא/Shiur 46 (Perek 24 (1)).mp3](https://drive.google.com/file/d/1SWhaZzAVTbQ_GKb9jHeB5jmFpdyr0APe/view) | yes | noisy source: loudness is only ~13.5 dB above the background |
| [אידיש - היכל מנחם מונסי/לקוטי אמרים - תניא/Shiur 47 (Perek 24 (2)).mp3](https://drive.google.com/file/d/1P-ImgqygmtPkKGpJm9WDLap8PmjtqKy_/view) | yes | noisy source: loudness is only ~13.7 dB above the background |
| [אידיש - היכל מנחם מונסי/לקוטי תורה ד"ה מה טובו/Shiur 1.mp3](https://drive.google.com/file/d/1--LVdLkSjAFSiYGtHDM5r3rnfiqU-zTM/view) | yes | noisy source: loudness is only ~12.9 dB above the background |
| [אידיש - היכל מנחם מונסי/לקוטי תורה ד"ה מה טובו/Shiur 3.mp3](https://drive.google.com/file/d/1Hq1RJP7IsleWrLcA6rBoKXkcPg-03-u1/view) | yes | noisy source: loudness is only ~12.5 dB above the background |
| [אידיש - היכל מנחם מונסי/לקוטי תורה ד"ה מה טובו/Shiur 7.mp3](https://drive.google.com/file/d/1yPbE8rWfg0coHoVnBbAaeFWzFDi0LFD6/view) | yes | noisy source: loudness is only ~14.2 dB above the background |
| [אידיש - היכל מנחם מונסי/מועדים/Aseres Yemei Teshuva.mp3](https://drive.google.com/file/d/1xlfNyycvXT_np71dCLjTbvlV7rheL-tp/view) | yes | noisy source: loudness is only ~14.6 dB above the background |
| [אידיש - היכל מנחם מונסי/פדה בשלום תשל"ט/Shiur 2.mp3](https://drive.google.com/file/d/1IHY4_8-P7_BYutQPfX-NEYPrmUVE5tG6/view) | yes | noisy source: loudness is only ~11.7 dB above the background |
| [אידיש - היכל מנחם מונסי/שער היחוד והאמונה/Shiur 2.mp3](https://drive.google.com/file/d/1cePgsmYIaBt8Qs3JETkIviKxP2TfALBG/view) | yes | noisy source: loudness is only ~13.9 dB above the background |
| [אידיש - היכל מנחם מונסי/תורה אור ד''ה פתח אליהו/Shiur 2.mp3](https://drive.google.com/file/d/1mtrZV2bCGeORUfex5i5cJf-U5D1W1dJ7/view) | yes | noisy source: loudness is only ~12.9 dB above the background |
| [אידיש - היכל מנחם מונסי/תניא - סיכום/Perokim 1-12.mp3](https://drive.google.com/file/d/1yTsRpjknn_UHl1ho9RSDq9QWRitXZYKp/view) | yes | noisy source: loudness is only ~12.9 dB above the background |
| [אידיש - היכל מנחם מונסי/תניא - סיכום/Perokim 18-25.mp3](https://drive.google.com/file/d/1yPdJvVAk53Wa-V-WG2m2oy8P_tDZKkrZ/view) | **no** | skipped, not audio: source is not decodable audio (not_audio:pdf) |
| [אידיש - היכל מנחם מונסי/תניא - סיכום/סיכום תניא - פרקים יח-כה - הרב משה גוראריה.mp3](https://drive.google.com/file/d/1yJsA8_dUi-aLYF8ykHO50Fln2auJ2I1a/view) | yes | noisy source: loudness is only ~9.5 dB above the background |
| [אנגלית - אנ''ש - גירסא/ד"ה באתי לגני תשל"ח/Shiur 2.mp3](https://drive.google.com/file/d/14MULfVKWmk9Cm1ZcIJZfNlG0NxicMv93/view) | yes | noisy source: loudness is only ~13.7 dB above the background |
| [אנגלית - אנ''ש - גירסא/ד"ה באתי לגני תשל"ח/Shiur 4.mp3](https://drive.google.com/file/d/1WFo9Ml1GOp09t4xv9BMrS5XQGFoCl6ZD/view) | yes | noisy source: loudness is only ~14.4 dB above the background |
| [אנגלית - אנ''ש - גירסא/ד"ה ונחה עליו תשכ"ה/Shiur 2.mp3](https://drive.google.com/file/d/1TPDxg1sts9-EM2w0rMHBeMSlW7UoMfWr/view) | yes | noisy source: loudness is only ~14.5 dB above the background |
| [אנגלית - ישיבה/לקו''ש חלק יט אגה''ת שיחה ב/Shiur 1 (1-4).mp3](https://drive.google.com/file/d/1uzZ3XDvsDCkor58MqHJ_-aRzjaxEaU-H/view) | yes | noisy source: loudness is only ~13.4 dB above the background |
| [אנגלית - ישיבה/לקו''ש חלק יט אגה''ת שיחה ב/Shiur 2 (5-6).mp3](https://drive.google.com/file/d/1yEl54KuFPss3xzHmDbOGMEA27CXQAFNi/view) | yes | noisy source: loudness is only ~14.8 dB above the background |
| [גמרא/Bava Basra/Shiur 1 (2a).mp3](https://drive.google.com/file/d/1Nn6fV9jeZNImyd-zs-7wPaWW36u_nZaf/view) | yes | noisy source: loudness is only ~11.6 dB above the background |
| [גמרא/Bava Basra/Shiur 11 (2b).mp3](https://drive.google.com/file/d/198UXuwF10LX2kX2_tZE9KEtpUDiw7lk0/view) | yes | noisy source: loudness is only ~12.4 dB above the background |
| [גמרא/Bava Basra/Shiur 2 (2a).mp3](https://drive.google.com/file/d/1ZTnZ4G3K6W7dvYO_Zl3nb7TJvDqmbuRp/view) | yes | noisy source: loudness is only ~14.9 dB above the background |
| [גמרא/Bava Basra/Shiur 7 (2ab).mp3](https://drive.google.com/file/d/1MciVTLjSht7eEXExT4mQLxFJtKIexFrU/view) | yes | noisy source: loudness is only ~13.0 dB above the background |
| [תניא - אנגלית/1. Likkutei Amorim/Shiur 23 (Perek 8 (3)).mp3](https://drive.google.com/file/d/1offQ2cEExBxPcxiW9NMIJfNlJOaGcLiJ/view) | yes | noisy source: loudness is only ~13.5 dB above the background |
| [תניא - אנגלית/1. Likkutei Amorim/Shiur 27 (Perek 10 (1)).mp3](https://drive.google.com/file/d/19i6T8897JWTvcw_Q5AMoiGBLh0mox433/view) | yes | noisy source: loudness is only ~13.5 dB above the background |
| [תניא - אנגלית/1. Likkutei Amorim/Shiur 31 (Perek 11 (2)).mp3](https://drive.google.com/file/d/10YxwR-pGi9WprF4bb3bocrcqd2dV9KYs/view) | yes | noisy source: loudness is only ~14.6 dB above the background |
| [תניא - אנגלית/1. Likkutei Amorim/Shiur 40 (Perek 14 (2)).mp3](https://drive.google.com/file/d/1LkJZ_-aN9BNVH1EwbUWUR5WP2KnE87z6/view) | yes | noisy source: loudness is only ~14.7 dB above the background |
| [תניא - אנגלית/1. Likkutei Amorim/Shiur 41 (Perek 15 (1)).mp3](https://drive.google.com/file/d/10p89XIN_jASw3n60SblO1BuFKDR7v_93/view) | yes | noisy source: loudness is only ~11.2 dB above the background |
| [תניא - אנגלית/1. Likkutei Amorim/Shiur 42 (Perek 15 (2)).mp3](https://drive.google.com/file/d/19rwlTkn0KgCIluH91PARaDZbK3Iin-Q7/view) | yes | noisy source: loudness is only ~14.8 dB above the background |
| [תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2024-07-07-10-05-37.mp3](https://drive.google.com/file/d/1hhisjDiagxo-Yppsr-TqSG6TByBqZI3z/view) | yes | noisy source: loudness is only ~12.8 dB above the background |
| [תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2024-07-14-09-33-29.mp3](https://drive.google.com/file/d/1rC3xuQvMbowdOsDJcVljsvyohMMJh2rG/view) | yes | noisy source: loudness is only ~14.3 dB above the background |
| [תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2024-12-29-09-43-09.mp3](https://drive.google.com/file/d/1WcYt7uDFtubtpEw09Yl5niPVZCVpXe76/view) | yes | noisy source: loudness is only ~13.3 dB above the background |
| [תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-04-06-09-35-34.mp3](https://drive.google.com/file/d/121-KG6Cu3Tl-T-fN_ApyUO8F7Ea5M_8W/view) | yes | noisy source: loudness is only ~11.5 dB above the background |
| [תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-05-18-09-37-50.mp3](https://drive.google.com/file/d/1EfWiI8FcvSxP5nZwE2aOg1v4L-ogRZx1/view) | yes | noisy source: loudness is only ~13.4 dB above the background |
| [תניא - אנגלית/1. Likkutei Amorim/פרקים יח ואילך - עוד לא מסודר/SoundRecord-2025-07-13-09-51-13.mp3](https://drive.google.com/file/d/1LLcmLjZ66y_s9hp5DvGMmafR47cgUBU6/view) | yes | noisy source: loudness is only ~13.0 dB above the background |
| [תניא - אנגלית/1. Likkutei Amorim/פרקים מח ואילך (לא כ"כ מסודר)/Perek 49 (1).mp3](https://drive.google.com/file/d/1PVT7wrdY2DgxawBnXKcGus3DWSGyWbIH/view) | yes | noisy source: loudness is only ~13.9 dB above the background |
| [תניא - אנגלית/3. Igeres Hateshuva/Shiur 5 (Perek 2).mp3](https://drive.google.com/file/d/1PolQDUxeZ6eR0hqU1_lZFOnScyVwWQ84/view) | yes | noisy source: loudness is only ~10.4 dB above the background |
| [תניא - אנגלית/3. Igeres Hateshuva/Shiur 6 (Perek 3 (1)).mp3](https://drive.google.com/file/d/110IrYicVqnkhqUiNJyQOMCvvv37Px7EJ/view) | yes | noisy source: loudness is only ~9.0 dB above the background |

**Audio summary** (679 synced files, 46 listed above, 179 with no warning at all): 146 of 679 sources have some clipping, median 0.012% of samples; it cannot be repaired, so a file is listed above only at 0.15% or more (0 files); 375 have a source true peak over 0 dBTP (informational; the output is limited to −1.5 dBTP); 101 were recorded below 44.1 kHz and upsampled (informational); other warnings, not listed per file: source has genuinely different channels; kept stereo at N kbps 14, source partially damaged 1.

<!-- END GENERATED REVIEW QUEUE -->
