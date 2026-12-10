# TODO: baras

This file tracks what still needs a person: open questions for the owner, cleanup ideas, and a generated review queue.

**How to resolve something.** Record the decision in [`data/overrides.json`](data/overrides.json), keyed by `drive_id` for a file or `folder_path` for a folder. You can `set` fields, `exclude` a file, or `ack_flags` you've reviewed. Then rerun `scripts/build_catalog.py && scripts/build_todo.py`, or the sync, which runs both. The item drops out of the queue, and the decision survives every future re-crawl. Move answered questions below to **Decided**, with the date.

## Open questions for the owner

1. **Which maamar is "Ve'ateh Tetzaveh"?** It's filed as מאמרים / ואתה תצוה, a maamar studied section by section. The best guess is ד"ה ואתה תצוה of Purim Katan 5752, so no year is set. If confirmed, set `book` to `ואתה תצוה תשנ"ב`. The empty folder `V'atta T'tzave YK Zal 5775` suggests the class was given in 5775.
2. **The four `039)_ch._18_…` to `042)_…` files in the Ve'ateh Tetzaveh folder** look like Tanya chapter 18 classes. They're catalogued as Tanya perek 18 and flagged `possibly_misfiled`. Were they put there on purpose?
3. **Language.** English is assumed for 189 files. Are the `אידישע אמונה ומס'נ` parts in Yiddish? What language are the farbrengens in?
4. **Duplicates.** Can these be dropped?
   - `05 VTZ Hakdama - Copy` and `06 VTZ 1-2 without brackets - Copy` are byte-identical to the originals.
   - `Ve'ateh Tetzaveh/35 VTZ answering questions.m4a` = `אמונה ומס'נ/can we actually bring Moshiach?` (same bytes).
5. **Farbrengens `rabbi Baras (1)` and `(2)`.** Are these two parts of one farbrengen, or two farbrengens?
6. **Ve'ateh Tetzaveh numbering gaps** (1–4, 12–20, 24, 33, 40–43, 45, 46, 48): were those classes never recorded, or are they elsewhere?

### Audio format (applies to every project; the default is in effect)
- **Bitrate: 96 kbps mono MP3 (default) or 64 kbps?** Most gurari sources are 56–64 kbps at 44.1 kHz. An A/B test on 5 sources found 96k ≈5 dB cleaner than 64k on those, because each re-encode adds its own artifacts. 96k makes gurari ≈21 GB in R2; 64k would make it ≈14 GB.
- **Clipped recordings:** 7 of 24 sampled files were already clipped in the source. That can't be repaired. The review queue lists a file only when the clipping is severe (0.15% or more of its samples at full scale; `SEVERE_CLIP_FRACTION` in `drive-sync/scripts/build_todo.py`); the rest are counted in its audio summary.
- See the copy in `gurari/TODO.md`; answer once for both.

### ID3 tags on the R2 copies (to be confirmed)
- **Artist name.** The `TPE1` tag is `Rabbi Baras` (from `sync.json`) because the teacher's full name, as he wants it shown, is not known. Confirm or correct it in `baras/sync.json`. Changing it later rewrites the tags of every uploaded file in place, with no re-encode.
- **Album.** `TALB` is the folder path joined with ` - ` (`Tanya - Likutei Amarim - Perek 18`), or `Rabbi Baras` for the two loose root files (`album_format` in `sync.json`).

## Cleanup ideas (for the owner's Drive; not done here)

- About 22 files have no file extension, and their names end in titles such as `. Text based class`. Adding `.mp3`/`.m4a` would help every player.
- 113 dictaphone files are still named `MIC-YYYY-MM-DD_…`. Descriptive titles would help.
- There are two empty folders: `Shaar HaYichud V'haEmunah` and `V'atta T'tzave YK Zal 5775`.

## Decided

- **2026-12-10: loudness target −18 LUFS** (true peak −1.5 dBTP, LRA 11), instead of the proposed −16. The reason is headroom: at −16, MP3 encoding pushed true peaks up to +1 dBTP, and 11 of 24 sample files had samples at full scale. This applies to all projects.
- **2026-12-10: originals are not stored in R2.** They stay in Google Drive, and the catalog keeps `drive_url` / `drive_download_url` for every file. Only the normalized MP3s go to R2.

<!-- BEGIN GENERATED REVIEW QUEUE: written by drive-sync/scripts/build_todo.py; edits here are overwritten -->

## Review queue (generated)

### `same_size_duplicate` (6 files)

Byte-identical size to another file: probably the same recording. **To resolve:** Exclude the copy, or ack if they really differ.

| File | drive_id | Notes |
|---|---|---|
| [Ve'ateh Tetzaveh/05 VTZ Hakdama - Copy.m4a](https://drive.google.com/file/d/1U0nBzzo-wCvQYctElRA82BxyHVkLBVvD/view) | `1U0nBzzo-wCvQYctElRA82BxyHVkLBVvD` | filename ends '- Copy' (a Windows copy); same size as Ve'ateh Tetzaveh/05 VTZ Hakdama.m4a [1M6BGnXM] |
| [Ve'ateh Tetzaveh/05 VTZ Hakdama.m4a](https://drive.google.com/file/d/1M6BGnXM0zOOwmWL-3tYyaYyJfTR1r4RE/view) | `1M6BGnXM0zOOwmWL-3tYyaYyJfTR1r4RE` | same size as Ve'ateh Tetzaveh/05 VTZ Hakdama - Copy.m4a [1U0nBzzo] |
| [Ve'ateh Tetzaveh/06 VTZ 1-2 without brackets - Copy.m4a](https://drive.google.com/file/d/1cJ_k2urpW3EgUob5HhvpTiIl9DWrWPfk/view) | `1cJ_k2urpW3EgUob5HhvpTiIl9DWrWPfk` | filename ends '- Copy' (a Windows copy); same size as Ve'ateh Tetzaveh/06 VTZ 1-2 without brackets.m4a [1e5eIG4-] |
| [Ve'ateh Tetzaveh/06 VTZ 1-2 without brackets.m4a](https://drive.google.com/file/d/1e5eIG4-BZ6k1s-ElObp3ZBDMCv_xluFV/view) | `1e5eIG4-BZ6k1s-ElObp3ZBDMCv_xluFV` | same size as Ve'ateh Tetzaveh/06 VTZ 1-2 without brackets - Copy.m4a [1cJ_k2ur] |
| [Ve'ateh Tetzaveh/35 VTZ answering questions.m4a](https://drive.google.com/file/d/1Ybenk0A5wYThX1f_or217FyM3aK1NIm0/view) | `1Ybenk0A5wYThX1f_or217FyM3aK1NIm0` | same size as אמונה ומס'נ/can we actually bring Moshiach? [1nJp4M7d] |
| [אמונה ומס'נ/can we actually bring Moshiach?](https://drive.google.com/file/d/1nJp4M7d5f2OeXQieCxD0TmI9hE8P0UsH/view) | `1nJp4M7d5f2OeXQieCxD0TmI9hE8P0UsH` | no file extension; served as audio/mp4; same size as Ve'ateh Tetzaveh/35 VTZ answering questions.m4a [1Ybenk0A] |

### `generic_content_type` (1 file)

Drive does not know the format; the audio pipeline sniffs it. **To resolve:** Ack once the audio converted fine.

| File | drive_id | Notes |
|---|---|---|
| [Ve'ateh Tetzaveh/36 VTZ answering questions.amr](https://drive.google.com/file/d/1lKmHaqn4aGTAPS2swcZW56dMjzUzX6aw/view) | `1lKmHaqn4aGTAPS2swcZW56dMjzUzX6aw` | named .amr but served as application/octet-stream with Drive icon application/octet-stream; real codec to be sniffed |

### `possibly_misfiled` (4 files)

Looks like it belongs in a different folder/series. **To resolve:** Set series/book in overrides, or ack.

| File | drive_id | Notes |
|---|---|---|
| [Ve'ateh Tetzaveh/039)_ch._18_(9)_EMUNA_1st_symptom_of_AHAVA_MISUTERES..MP3](https://drive.google.com/file/d/1E4NePJDKvip1O5eiB_xbOcjiYHIvHfGY/view) | `1E4NePJDKvip1O5eiB_xbOcjiYHIvHfGY` | named as Tanya ch. 18 (running no. 39), not a VTZ class |
| [Ve'ateh Tetzaveh/040)_ch._18_(10)._Emuna_cont._2_levels_CHAYA_and_YECHIDA..MP3](https://drive.google.com/file/d/1P-0IZHl7dTY9va6df72TIgCcr9zEhFEl/view) | `1P-0IZHl7dTY9va6df72TIgCcr9zEhFEl` | named as Tanya ch. 18 (running no. 40), not a VTZ class |
| [Ve'ateh Tetzaveh/041)_ch._18_(11)._2_levels_of_Mesiras_Nefesh._chaya,_yechida..MP3](https://drive.google.com/file/d/1_k_PjbCqjuDrR8LlzX1EAvDBhHG1kZtC/view) | `1_k_PjbCqjuDrR8LlzX1EAvDBhHG1kZtC` | named as Tanya ch. 18 (running no. 41), not a VTZ class |
| [Ve'ateh Tetzaveh/042)_ch._18_(12)._cont._Chaya_vs._Yechida._.MP3](https://drive.google.com/file/d/1Z6nYvRpJPzvQrLqffK1-YH44L0SBwT8C/view) | `1Z6nYvRpJPzvQrLqffK1-YH44L0SBwT8C` | named as Tanya ch. 18 (running no. 42), not a VTZ class |

### `root_file` (2 files)

Loose file at the top of the Drive, outside any collection. **To resolve:** Set collection/subject, or ack.

| File | drive_id | Notes |
|---|---|---|
| [dealing with life's challenges.MP3](https://drive.google.com/file/d/1d3tt8prWGEZWMlakg39UX-r27peHNrtw/view) | `1d3tt8prWGEZWMlakg39UX-r27peHNrtw` |  |
| [listening to your teenager.mp3](https://drive.google.com/file/d/1-ixBBCIkjcAjpkeQAm48KgOTbcMM1w3Q/view) | `1-ixBBCIkjcAjpkeQAm48KgOTbcMM1w3Q` |  |

### `no_language` (10 files)

Language could not be inferred from folder names. **To resolve:** Set language (en/yi/he).

| File | drive_id | Notes |
|---|---|---|
| [Farbrengens secretly recorded by bochurim/rabbi Baras 14 Kislev.WAV](https://drive.google.com/file/d/1W7GVERcQngHyIewDLP7fz9a0Z8Oe0mNk/view) | `1W7GVERcQngHyIewDLP7fz9a0Z8Oe0mNk` |  |
| [Farbrengens secretly recorded by bochurim/rabbi Baras (1).WAV](https://drive.google.com/file/d/1KVqrhQXZCRheRkQcp5GuYDlazrRfkpCd/view) | `1KVqrhQXZCRheRkQcp5GuYDlazrRfkpCd` |  |
| [Farbrengens secretly recorded by bochurim/rabbi Baras (2).WAV](https://drive.google.com/file/d/1RhRp5ZDXIGJe-uZJ2RI4UIxjoLTUBjfd/view) | `1RhRp5ZDXIGJe-uZJ2RI4UIxjoLTUBjfd` |  |
| [אמונה ומס'נ/Voice 065.m4a](https://drive.google.com/file/d/1ihfGyRU3yniYYsO1CXsvbiUAMRidCIYh/view) | `1ihfGyRU3yniYYsO1CXsvbiUAMRidCIYh` |  |
| [אמונה ומס'נ/אידישע אמונה ומס'נ א.m4a](https://drive.google.com/file/d/1nVNGYTP5NkEds5efXK-pG2BznM22bIIc/view) | `1nVNGYTP5NkEds5efXK-pG2BznM22bIIc` |  |
| [אמונה ומס'נ/אידישע אמונה ומס'נ ב.m4a](https://drive.google.com/file/d/1qCfKrkiGHbAnahVP_xGW9DwNLArjXvRq/view) | `1qCfKrkiGHbAnahVP_xGW9DwNLArjXvRq` |  |
| [אמונה ומס'נ/אידישע אמונה ומס'נ ג.m4a](https://drive.google.com/file/d/1CACXXJC2WO3s7GwyDoQLzlCcMSetbFnJ/view) | `1CACXXJC2WO3s7GwyDoQLzlCcMSetbFnJ` |  |
| [אמונה ומס'נ/אידישע אמונה ומס'נ ד.m4a](https://drive.google.com/file/d/1VhkwUmbBXBtlXxbdsME4rXgR5Qe9bft0/view) | `1VhkwUmbBXBtlXxbdsME4rXgR5Qe9bft0` |  |
| [אמונה ומס'נ/אידישע אמונה ומס'נ ה.m4a](https://drive.google.com/file/d/1VNNmS13gDXxNaSmuIp0NNr28nxAwUAJk/view) | `1VNNmS13gDXxNaSmuIp0NNr28nxAwUAJk` |  |
| [אמונה ומס'נ/אידישע אמונה ומס'נ ו.m4a](https://drive.google.com/file/d/1ebi27FkpoX7rWrGTNQmieqsIp7kjZEs9/view) | `1ebi27FkpoX7rWrGTNQmieqsIp7kjZEs9` |  |

### `part_gaps` (1 series)

Shiur numbers skip; the missing ones may be absent from Drive. **To resolve:** Ack if they never existed.

| Folder | Detail |
|---|---|
| [Ve'ateh Tetzaveh](https://drive.google.com/drive/folders/1aixy8ObT_ZiYw_edjZlX5odnJFIEIPVF) | missing: 1,2,3,4,12,13,14,15,16,17,18,19,20,24,33,40,41,42,43,45,46,48 |

### `duplicate_parts` (1 series)

The same shiur number appears more than once. **To resolve:** Exclude the extra, or ack.

| Folder | Detail |
|---|---|
| [Ve'ateh Tetzaveh](https://drive.google.com/drive/folders/1aixy8ObT_ZiYw_edjZlX5odnJFIEIPVF) | duplicates: 5,6 |

### Audio problems (27 files)

Listed only when a person can act: the file failed or is quarantined (the sync stops retrying it until it changes in Drive or runs with `--retry-quarantined`), is not audio, could not be fully decoded, is noisy or very quiet, missed the loudness target, or is severely clipped (≥ 0.15% of samples at full scale). **To resolve:** listen, then exclude, replace in Drive, or ack with `audio_warning`.

| File | ok | Issues |
|---|---|---|
| [Tanya/Likutei Amarim/Perek 18/Meditation: making G-dliness our reality](https://drive.google.com/file/d/1wE2s5VRDpOr0aKs_B-1dTi-KOTDBwOY_/view) | yes | noisy source: loudness is only ~14.0 dB above the background |
| [Tanya/Likutei Amarim/Perek 18/To sacrifice your self: a superhuman feat? The uniqueness of Jewish self sacrifice.](https://drive.google.com/file/d/1iKEi4TN0XkG9qnjwa5V77tysO-miwuhI/view) | yes | severe clipping: 0.74% of samples at full scale |
| [Tanya/Likutei Amarim/Perek 19/Connection at all costs: our fear of disconnection](https://drive.google.com/file/d/1jO-KiMRAfA3Cq7CQIGaaBXbDUtjkOjgB/view) | yes | severe clipping: 0.34% of samples at full scale |
| [Tanya/Likutei Amarim/Perek 20/MIC-2009-10-27_08h27m36s.mp3](https://drive.google.com/file/d/1sMEC9qiOIoVcIjSeq7OIHE9KIAb1yUSf/view) | yes | noisy source: loudness is only ~10.1 dB above the background |
| [Tanya/Likutei Amarim/Perek 20/MIC-2009-10-28_08h11m42s.mp3](https://drive.google.com/file/d/1c1s5AH5AES_zmAROLwClAJezywlT8iP_/view) | yes | noisy source: loudness is only ~13.2 dB above the background |
| [Tanya/Likutei Amarim/Perek 20/MIC-2009-10-29_08h19m24s.mp3](https://drive.google.com/file/d/1-cp7PEGP6aevBbe8YkhqBLlT1fQEFL0Z/view) | yes | noisy source: loudness is only ~11.6 dB above the background |
| [Tanya/Likutei Amarim/Perek 20/ch 20a 5770.mp3](https://drive.google.com/file/d/1GZqRCpyI9qRBTFr88fWOvNVD-K2cGLjZ/view) | yes | severe clipping: 2.12% of samples at full scale |
| [Tanya/Likutei Amarim/Perek 21/MIC-2008-12-15_07h41m32s.mp3](https://drive.google.com/file/d/1Q_PSOpioAbongQ4dbZA2ExSNhKWmhjRP/view) | yes | severe clipping: 0.17% of samples at full scale |
| [Tanya/Likutei Amarim/Perek 21/MIC-2008-12-16_09h45m08s.mp3](https://drive.google.com/file/d/1ie2X_Ux9P3jBnmxpkhhnhLofjIkNkQqN/view) | yes | severe clipping: 0.47% of samples at full scale |
| [Tanya/Likutei Amarim/Perek 24/MIC-2010-02-02_08h28m33s.mp3](https://drive.google.com/file/d/19DMEnsgKkg_jT1ulfDWOiYIayhABdrn3/view) | yes | severe clipping: 0.19% of samples at full scale |
| [Tanya/Likutei Amarim/Perek 24/MIC-2010-02-07_08h28m00s.mp3](https://drive.google.com/file/d/1hJEZXFXkmKzX_Ya4ApxdyyBG6OPvllzw/view) | yes | severe clipping: 0.17% of samples at full scale |
| [Tanya/Likutei Amarim/Perek 24/MIC-2010-02-12_09h44m00s.mp3](https://drive.google.com/file/d/17cHy2N9p0IzB4iJCpSkvfGHVwHKqSfR6/view) | yes | severe clipping: 0.33% of samples at full scale |
| [Tanya/Likutei Amarim/Perek 25/MIC-2010-02-21_08h28m18s.mp3](https://drive.google.com/file/d/1Dx9HupBwPgMbJgyPA7wdCL7AFNnXb_Cd/view) | yes | severe clipping: 0.24% of samples at full scale |
| [Tanya/Likutei Amarim/Perek 25/MIC-2010-03-08_08h28m18s.mp3](https://drive.google.com/file/d/1XBk3GsfBOFkjI-oXeMfez6xfMNLPPM_X/view) | yes | severe clipping: 0.17% of samples at full scale |
| [Tanya/Likutei Amarim/Perek 25/MIC-2010-03-12_09h47m21s.mp3](https://drive.google.com/file/d/1zySvyCvHtvWlfH0xHAGKX1QsgaUObWmp/view) | yes | severe clipping: 0.22% of samples at full scale |
| [Tanya/Likutei Amarim/Perek 26/MIC-2010-04-27_08h58m45s.mp3](https://drive.google.com/file/d/10st7zfNgi6uZrmgc3e2MG07WLVJhtsuA/view) | yes | very quiet source (I=-36.9 LUFS): +19.0 dB of gain raises its noise too; noisy source: loudness is only ~13.5 dB above the background |
| [Tanya/Likutei Amarim/Perek 27/MIC-2010-05-14_08h52m53s.mp3](https://drive.google.com/file/d/1D62rQszhUExqP0Rg2YI20UJrsmAIHl38/view) | yes | noisy source: loudness is only ~10.0 dB above the background |
| [Tanya/Likutei Amarim/Perek 27/Shiur 1](https://drive.google.com/file/d/188_ADDhMduNOfumKKNIRaZF_H1YjlHyr/view) | yes | severe clipping: 0.19% of samples at full scale |
| [Tanya/Likutei Amarim/Perek 28/MIC-2010-05-14_08h50m17s.mp3](https://drive.google.com/file/d/1CB2xqPts5oYlCmddhrx3mqQ5n5aFl_LP/view) | yes | severe clipping: 0.17% of samples at full scale |
| [Tanya/Likutei Amarim/Perek 29/MIC-2010-05-30_00h23m12s.mp3](https://drive.google.com/file/d/1L9HuGObZSqdokHccKDMEjXoI8n97vjL8/view) | yes | very quiet source (I=-41.7 LUFS): +23.8 dB of gain raises its noise too; noisy source: loudness is only ~9.9 dB above the background; loudness off target: output -23.6 LUFS, target -18.0 +/- 1.0 |
| [Tanya/Likutei Amarim/Perek 29/MIC-2010-05-30_09h45m11s.mp3](https://drive.google.com/file/d/1Gfuepxi95RjduHZVyQFfUrzwod9c75He/view) | yes | severe clipping: 0.15% of samples at full scale |
| [Ve'ateh Tetzaveh/38 VTZ notes.m4a](https://drive.google.com/file/d/17kUWxWUOlD8pXHnixsuKdszMm_ZqMVRD/view) | yes | noisy source: loudness is only ~10.9 dB above the background |
| [Ve'ateh Tetzaveh/54 VTZ 10b notes.m4a](https://drive.google.com/file/d/12YuBQK4Z72I6Y3AsWDMcptMuwZNKnGvn/view) | yes | noisy source: loudness is only ~13.8 dB above the background |
| [אמונה ומס'נ/אידישע אמונה ומס'נ א.m4a](https://drive.google.com/file/d/1nVNGYTP5NkEds5efXK-pG2BznM22bIIc/view) | yes | noisy source: loudness is only ~6.9 dB above the background |
| [אמונה ומס'נ/אידישע אמונה ומס'נ ב.m4a](https://drive.google.com/file/d/1qCfKrkiGHbAnahVP_xGW9DwNLArjXvRq/view) | yes | noisy source: loudness is only ~12.8 dB above the background |
| [אמונה ומס'נ/אידישע אמונה ומס'נ ה.m4a](https://drive.google.com/file/d/1VNNmS13gDXxNaSmuIp0NNr28nxAwUAJk/view) | yes | noisy source: loudness is only ~6.3 dB above the background |
| [אמונה ומס'נ/אידישע אמונה ומס'נ ו.m4a](https://drive.google.com/file/d/1ebi27FkpoX7rWrGTNQmieqsIp7kjZEs9/view) | yes | noisy source: loudness is only ~7.2 dB above the background |

**Audio summary** (199 synced files, 27 listed above, 6 with no warning at all): 158 of 199 sources have some clipping, median 0.038% of samples; it cannot be repaired, so a file is listed above only at 0.15% or more (14 files); 183 have a source true peak over 0 dBTP (informational; the output is limited to −1.5 dBTP); 134 were recorded below 44.1 kHz and upsampled (informational).

<!-- END GENERATED REVIEW QUEUE -->
