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

7. **Farbrengen `speaker_name` cleanup** (found 2026-12-18): three people appear under two or three spellings (e.g. יצחק גולדברג / יצחק גולדבערג / גולדברג); "גרונר ישיבת תומכי" carries title words; "זלמן פרקש" and "זליגסון" look like archive speakers 85 and 98 that the title matcher missed. A pipeline fix (name normalisation, a hand map), not a site one.

## Decided

- 2026-12-18: `כי תצא מלחמה` (items 9866, 9872, 9880) is a typo for Likkutei Torah's `כי תצא למלחמה`.
- 2026-12-18: subcategory 687 `אתה תצווה - תשנב` is the Rebbe's 5741 maamar ואתה תצוה.
