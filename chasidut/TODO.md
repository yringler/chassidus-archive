# TODO: chasidut

What still needs a person, or is parked for later: open questions for the owner and known gaps. Hand decisions go in [`data/archive_map.json`](data/archive_map.json) (`items`, `subcategories`) with a dated note; then rerun `scripts/archive_ids.py`. Move an answered item to **Decided**, with the date.

## Parked by the owner

1. **כי ביום הזה in Likkutei Torah Acharei** (parked 2026-12-18). Likkutei Torah has more than one maamar with this opening: `כי ביום הזה יכפר (א)` (25b), a second one (an HM title reads `כי ביום הזה (הב')`), and `ביאור הדברים ע"פ כי ביום הזה`. Unified has one piece, `piece:likkutei_torah:0:כי_ביום_הזה`, labelled (א), so every recording with this opening sits on it, the HM (הב') class included.
   - R' Shlomo Kaplan's c-8814 (filed under Yom Kippur) and c-9577 (Acharei) name neither (א) nor (ב), and both are on (א) (`dibur_title_other_section` and `dibur_title`). Left there because (א) is the main maamar and a learner finds them beside the other classes on it.
   - To do: add unified pieces for the second maamar and the ביאור (which moves the HM (הב') class to its own piece), then settle the two Kaplan classes by their opening words (listening or the audio check), and check whether either is a copy of one of his HM classes.

## Known gaps (see the docs for counts)

2. **Passes for R' Zalman Gopin's works**: the pass rule doesn't hold for his Samach-Vav (few maamarim per year, breaks of months) or his Shaar HaYichud (two runs interleaved by date). [docs/archive-ingest.md](docs/archive-ingest.md), "Courses".
3. **41 Or HaTorah rows of `c-aeesv992`** (Rosh Hashana, Yom Kippur, Shavuos, Lech Lecha, Behaaloscha, Sefiras HaOmer, Lag BaOmer, נחמו) have no ד"ה and no section unified has. Needs Or HaTorah parsha and holiday sections on the unified side, which also moves HM rows.
4. **Maamarim left separate on purpose, to confirm**: `שוש_אשיש_2` under Tazria (probably Tazria's own שוש תשיש); `וידעת_היום` vs unified's `וידעת` (chabad.org lists two in Va'eschanan). Unified's own misspelt `ציון_בשפט_תפדה` (1 HM row) is a unified fix.
5. **The 37 נמחק ("deleted") farbrengens**: flagged `chasidut_deleted` and left out of every site until reviewed.
6. **HM check of R' Chaim Shalom Deitch's 113 Yiddish items**: some may be copies of chasidut.net rows.

7. **Speaker names left for the owner** (the farbrengen `speaker_name` cleanup was done 2026-12-18: `docs/archive-ingest.md` "Speaker names: one person, several spellings"; זליגסון → 98, יצחק גולדברג in three spellings → 120, זלמן פרקש → 85 on the owner's word, 104 rows gained a speaker, 8 groups of spellings). Left, each listed by name in `data/archive_ids.json` `speaker_names.ambiguous` (40 names, 78 rows, review `speaker_name_ambiguous`):
   - names that fit two archive speakers: 'גורארי' (7 rows), 'גורביץ' (6), 'פרקש' (5, halacha), 'אלטיין' (4), 'רסקין' (3) …; and 'לאזאר' (2 farbrengens), which lost speaker 143 because 'משה לאזאר' also gives a class;
   - short forms the rule only trusts where one speaker has the surname: 'נפתלי צבי ווייס' (the 'צבי ווייס' given to 1557), 'יהודה לייב פויזנער' (158?), 'יעקב אייזיק לנדא' (80?);
   - matches resting on a short form or the owner's word, to confirm: 'צבי ווייס' → 1557 'הערשל ווייס' (8 rows), 'אפרים דמיחובסקי' → 1552 'פישל', 'זלמן פרקש' → 85;

8. **Spoken language left for the owner** (audio check 2026-12-18): 709 rows in 159 series where the sampled clips were too few or disagreed. Listed in `data/overrides/spoken_lang_series/` (rows with `lang` null come first, largest first, each with its samples and per-clip labels). Mostly R' Wechter (445 rows, clips lean Hebrew at low confidence) and R' Levin (Yiddish and Hebrew classes in one halacha subcategory). Decide a series by adding its rows to `data/overrides/spoken_lang.json` with method `owner_override`.

9. **Language data error, c-4m2** (item 5978, R' Sholom Ber Levin): `spoken_lang` `he` by `archive_match`, but the audio is plainly Yiddish. The archive recording it matched carries the wrong language; fix it there (or add an `owner_override`).

10. **Two of R' Kaplan's items unclear against HM** (c-9hn, c-9is): the envelope match neither confirmed nor rejected them (`data/overrides/duplicates.json` `unclear`). 68 others were confirmed and 24 rejected.

## Decided

- 2026-12-18: Likkutei Torah's ששת ימים pieces joined into its three maamarim (unified `overrides/pieces.json`). A ד"ה that fits several pieces goes on the one its speaker teaches (`dibur_title_speaker`): R' Kaplan's 3 on (א). Speaker 59's 3 and R' Wechter's 2 stay unplaced.
- 2026-12-18: a title's credit of one other speaker wins over the site's teacher list: the 14 rows on R' Deitch's list titled 'הרב ווכטר', 'הרב יוסף יצחק גורארי', 'הרב משה וואלבערג' moved (`speaker_title_over_list`).
- 2026-12-18: `כי תצא מלחמה` (items 9866, 9872, 9880) is a typo for Likkutei Torah's `כי תצא למלחמה`.
- 2026-12-18: subcategory 687 `אתה תצווה - תשנב` is the Rebbe's 5741 maamar ואתה תצוה.
