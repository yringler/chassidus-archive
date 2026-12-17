# Speaker records: English names, the Wolosow merge, and an audit

Data-gaps gap 18 (`../../sites/docs/integration-todo.md`). Rules: `scripts/speaker_names.py` (tests `scripts/test_speaker_names.py`), applied by the `speakers` stage (`scripts/speakers.py`). Columns: `data/README.md` "speakers/". Counts are from `data/summary.json` `facts` (`speakers_name_en_*`).

## English names (`name_en`, `name_en_method`)

**Before:** 16 of 208 speakers had `name_en` null, all of them otzer-only speakers (an otzer presenter term that matched no HM author), Rabbi Boruch Wilhelm (1587) among them. The sites make a speaker's URL slug from `name_en` (`sites/packages/data/src/slug.ts`), so these 16 had an empty slug and the bare `/speakers/<id>` path, and an English page had no English name to show.

**Why the source can't give it directly.** Otzer HaChassidus names its presenters in Hebrew only (`oz_presenter` terms: `הרב ברוך וילהלם`). HM names every author in English, but these 16 have no HM author.

**Where it comes from.** The MP3 files otzer serves carry an ID3 `artist` tag (`../otzer/data/catalog/media_id3`, 6,902 files), usually the speaker's name in English. The rule takes the most common usable tag over the files of the speaker's classes; `speaker_names.py` has the details (what counts as usable, case variants, ties, the `Rabbi` added when the tag has no title). The tag is a source fact, but choosing among a speaker's tags is a rule, so the method is `id3_artist`, not `source`.

**Style.** Each name keeps its source's title. HM styles every author "Reb …" (ר'); otzer calls every presenter הרב, and its ID3 tags say "Rabbi …". So `name_en` is "Reb Yoel Kahn" for an HM speaker and "Rabbi Boruch Wilhelm" for an otzer-only one, matching their `name_he` (ר' … / הרב …). The spelling is the tag's own: "Boruch" (298 of 716 files; 415 are tagged in Hebrew and 3 are blank), not the "Baruch" the baruch-wilhelm mini-site had guessed.

**After [V]:** 190 `hm_author`, 14 `id3_artist`, 3 `override`, 0 null (207 speakers).

| Speaker | Hebrew | `name_en` | method | evidence |
|---|---|---|---|---|
| 1547 | הרב מנחם דוברסקין | Rabbi Menachem Dobruskin | id3_artist | 17 of 17 files |
| 1548 | הרב שניאור זלמן אשכנזי | Rabbi Shneur Zalman Ashkenazi | id3_artist | 8 + 2 in lower case; `Rabbi S Z Ashkenazy` (1) is initials and rejected |
| 1552 | הרב פישל דמיחובסקי | Rabbi Fishel Dmichovsky | id3_artist | 1 of 1 |
| 1557 | הרב הערשל ווייס | Rabbi Hershel Weiss | id3_artist | 19 of 19 |
| 1574 | הרב יוסף יצחק בלינוב | Rabbi Yosef Yitzchok Belinow | id3_artist | tag `Yosef Yitzchok Belinow`; `Rabbi` added from הרב |
| 1578 | הרב עדין אבן-ישראל | Rabbi Adin Even-Yisrael | id3_artist | 47 of 47 |
| 1587 | הרב ברוך וילהלם | Rabbi Boruch Wilhelm | id3_artist | 298 Latin tags, all this spelling |
| 1681 | הרב זאב סלאווין | Rabbi Zev Slavin | id3_artist | 2 of 2 |
| 1682 | הרב אלתר אליהו פרידמן | Rabbi Alter Eliyohu Friedman | id3_artist | 2 of 2 |
| 1686 | הרב יוסף יצחק חיטריק | Rabbi Yosef Yitzchok Chitrik | id3_artist | 1 of 1 |
| 1687 | הרב דוד אופן | Rabbi Dovid Ofen | id3_artist | 3 of 3 |
| 1702 | הרב שלום דוד סגל | Rabbi Sholom Dovid Segal | id3_artist | 6 of 6 |
| 1715 | הרב מיכאל טייב | Rabbi Michoel Tayeb | id3_artist | 95 of 95 |
| 1884 | הרב אפרים פיקרסקי | Rabbi Efraim Piekarski | id3_artist | 18 `Efraim`, 7 `Ephraim` (HM spells it Ephraim) |
| 58 | ר' חיים שלום דייטש | Reb Chaim Shalom Deitch | override | owner's spelling (2026-12-15); HM and the ID3 tags spell it `Deutch` |
| 1759 | הרב שמואל רסקין | Rabbi Shmuel Raskin | override | no class in the capture, so no tag |
| 1843 | הרב יעקב יוסף קופרמאן | Rabbi Yaakov Yosef Kuperman | override | only tag `R' Y Y/Kuperman` (initials, rejected) |

What the rule can get wrong: a minority spelling may be the better one (Piekarski: the tags prefer `Efraim`, HM `Ephraim`), and a tag is whatever the uploader typed. The two hand names for 1759 and 1843 are transliterations of the Hebrew, for owner review; 58 is the owner's spelling. A `name_en:<speaker_id>` decision in `overrides/speakers.json` replaces any name.

## Reb Chaim Wolosow: HM authors 217 and 218 merged

**Before:** speakers 217 (32 recordings, 36.8 h) and 218 (24, 32.4 h), both `Reb Chaim Wolosow` / `ר' חיים וואלאסאוו`, both `hm_only`, the same slug `reb-chaim-wolosow`.

**Why.** It is not otzer: neither has an otzer term. HM itself serves the teacher under two author ids (`../chassidus/data/catalog/authors`: 217 with 33 classes, 218 with 25; both `/authors/{id}` pages answer 404, so the names come from the items). The pipeline does not merge HM authors with each other by rule (only through an otzer term), so the review queue asked (`speaker_hm_duplicate`, suggested `merge`).

**Evidence that they are one person [V].** All 56 items of both ids are in one HM category, 56077, a single course on Torah Ohr and Likkutei Torah in the English Library, and the two ids alternate through it in parsha order: 217 has Vayishlach, Vayeishev, Tetzaveh and Purim; 218 has Vayechi, Shemos, Bo through Ki Sisa, Vayakhel. One course by one teacher.

**How it is merged.** The pipeline's own mechanism: the decision `hm_authors:217,218` → `merge` in `overrides/speakers.json` (by the data-gaps team, for owner review). The id rule is unchanged (`ids.speaker_id_hm`: a merged speaker's id is its smallest HM author id), so the speaker is **217**, whose id, name and slug stay as they were; **218 is retired** and its recordings now carry `speaker_id` 217 (`speaker_method` `author`; `hm_author_ids` [217, 218], `method` `override`). No other speaker id moves. **After [V]:** speaker 217 has 56 recordings; there is no speaker 218.

## Audit of all speakers [V]

Checked on the built `data/speakers/` (207 rows), with the sites' slug rule applied to `name_en`:

| Problem | Before | After |
|---|---|---|
| `name_en` null (so the slug is empty) | 16 | 0 |
| two speakers with the same `name_en` | 1 pair (217/218) | 0 |
| two speakers with the same `name_he` | 1 pair (217/218) | 0 |
| two speakers with the same slug | 1 pair (217/218) | 0 |

Left open, not duplicates by these tests: **Piekarski.** HM has two author ids, 14 `Reb Ephraim Piekarski` and 70 `Reb Ephraim Piekarski (Morristown)`, and otzer term 884 strongly matches both (`speaker_ambiguous`, so it stays otzer-only speaker 1884, `Rabbi Efraim Piekarski`). HM's own "(Morristown)" suggests it means two people (possibly a father and son of one name), unlike Wolosow, so no merge without the owner: review rows `speaker_hm_duplicate` `hm_authors:14,70` and `speaker_ambiguous` `otzer_term:884`.

## Not in any source: a speaker biography

Neither site gives one. HM's author record has names and counts only (`../chassidus/data/README.md` "catalog/authors"), otzer's presenter term a Hebrew name and a count. So there is no biography field; the mini-sites' about pages stay drafts for the owner.

## HM items whose file name names another speaker (2026-12-18)

Found while judging Reb Shalom Charitonov (25) for a mini-site. The `flags` stage already lists every HM item whose file name holds another author's name (`hm_filename_names_other_speaker`, 30 rows, each with an `attribution` review row), but a flag never changes a speaker: only `overrides/attributions.json` does (`hm_item:<id>` → `{"speaker_id": n}`; the item's `speaker_method` becomes `override`). Each group was checked against the HM category, the publisher's code in the file name (`mr494`: one code is one teacher's class, numbered in upload order), the other items of near-identical length and the MD5s (`../../chassidus/data/hosting/`).

| HM items | HM author | File name names | Evidence | Decision |
|---|---|---|---|---|
| 48310–48319 (10; זאת חוקת - תשכ"ט #1–12, category 63406, 6.4 h) | 25 Charitonov | Reb Shlomo Kaplan (59): `…_reb_shlomo_kaplan_5784_mr494_part_N` on all ten | The code sits in Kaplan's run (mr489–mr493 and mr497–mr498 are his, mr495–mr496 Charitonov's), and Kaplan's file names carry a year after his name (229 of his 543, against 22 of Charitonov's 358). No copy elsewhere | **Applied**: speaker 59 (owner approved) |
| 48411–48415 (5; להבין ענין נרות חנוכה תשכ"ו, Series #7, category 63417) | 8 Yoel Kahn | Kaplan: `…_reb_shlomo_kaplan_mr498_part_N` | The same MD5 as Kaplan's own 48406–48410 (author 59, the same file names), already one `hm_same_md5` cluster each: a third upload of his mr498 | **Applied**: speaker 59. Counted hours do not move (the items were never canonical) |
| 48924–48933 (10; ונחה עליו תשי"ד, category 63452) | 77 Zwiebel | Reb Yoel Kahn: `…_reb_yoel_kahn_mr518_part_N` | The same MD5 as Reb Meilich Zwiebel's own 5248–5257 (`…_reb_meilich_zwiebel_mr261_part_N`), already clustered. The bytes are Zwiebel's, so the author is right and the file names are wrong (mr518 is Charitonov's code in the same category) | **Left**: no change needed; the review rows can be answered `{"speaker_id": 77}` |
| 48800–48801 (2; Podo BeSholom 5726, English Library) | 60 Oster | Charitonov: `…_reb_shalom_charitonov_mr508_part_N` | Only the file name. No copy anywhere (Charitonov's own Podo BeSholom, mr507, is 10 parts of other lengths), and HM files it in the English Library, where Oster has 401 item placements and Charitonov 32 | **Left for owner review** |
| 19648 (1, category 56077 "Trending") | 60 Oster | Reb Berel Korf: `…ryy32_part_2` | The same MD5 as 19628 (author 78 Korf, file name `test`) | **Left for owner review**: one item, an HM listing with a wrong file |
| 19952 (1; התוועדות - ו' תשרי, category 29149) | 36 Ofen | Korf: `…ryy32_part_5` | The same MD5 and file name as Korf's 19951. The listing is Ofen's farbrengen with Korf's file attached | **Left for owner review**: the file is Korf's, the entry Ofen's |
| 19600 (1; התוועדות ר"ח מנחם אב) | none | Reb Pinye Korf: `1_av_5772_01_reb_pinye_korf_his086_part_1` | The same URL as Pinye Korf's 12266, already one `hm_same_url` cluster | **Left for owner review** (suggested 41) |

The applied decisions are in `data/overrides/attributions.json` with the evidence in each `note`; the review queue marks their rows `decided`. The flags themselves stay (they compare the file name with the HM author, which is a source fact). Speaker totals after the fix (sites data build): Kaplan 542.3 → 548.7 h, Charitonov loses the same 6.4 h; with the `hm_credit_offset` pairs ([pairing.md](pairing.md)) Charitonov is at 219.9 h, under 250.
