# reb-meilich — ר' מיילך צוויבל

Spec for the mini-site at `/reb-meilich/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Site package: [../../minisites/sites/reb-meilich/](../../minisites/sites/reb-meilich/README.md).

## Audience
Listeners who learn a maamar of Chassidus "with Reb Meilich": bochurim and baalei batim who want a whole maamar explained line by line in Yiddish, and who need to know where shiur 1 is and how far they have come.

## Purpose
The archive's speaker page lists him by work, and the hemshechim, maamarim and tanya collections show him as one teacher among many. None of them answers "which maamarim did Reb Meilich teach in full, and where do I start?" This site is a short catalogue of his courses: each maamar (or Tanya course) with its shiurim in order, hours and a heard bar. A listener meets him by sefer, then maamar, then shiur. There is no year or date axis: `year` is the maamar's year, and recording dates are not in the data.

## Speaker rule
Speakers over 250 counted hours are considered for their own site (AGENTS.md "Speaker mini-sites"). He counts 572 canonical recordings / 319.4 h (`speakers.json` `total`), but most maamar courses are held twice, once from HM and once from otzer, and both copies are canonical (only 4 rows are tier-A matched; 161 rows carry `xmatch_tier` B, 140 C). The planner's estimate of distinct content is about 381 shiurim / 211 h (a duration heuristic, not a reviewed match), which is under 250 h. The site is still worth it for the shape of his teaching (whole maamarim, in order), and the verdict should record the double count.

## Data selection
`select: {"speaker": 77}`. Doors are disjoint `where` expressions in `site.json`; each door's count is what its page lists.

| Slice | Filter | Count (build 6643e28c) |
|---|---|---|
| All | `speaker(77)` canonical | **[V]** 572 rec / 319 h (591 raw); HM 298, otzer 274 |
| Samach-Vav | `has(work,"work:hemshech_samach_vav")` | **[V]** 219 rec / 114 h; 10 of the 42 maamarim of `hemshechim.json` (nos. 1, 7, 8, 11, 12, 13, 14, 19, 26, 33) |
| Sefer HaMaamarim 5665 | `has(section,"sec:sefer_hamaamarim:rashab:5665")` | **[V]** 73 rec / 50 h; 4 maamarim |
| The Rebbe's maamarim | `has(work,"work:sefer_hamaamarim_melukat")`, not the two above | **[V]** 204 rec / 109 h; 19 maamarim + 5 rows with no piece |
| Tanya | `has(work,"work:tanya")`, not the above | **[V]** 55 rec / 33 h; Shaar HaYichud in 3 series (HM 686: 20, HM 687: 15, otzer 1005724: 15), Igeres HaTeshuva ch. 1 (HM 655: 2, otzer 1012862: 3) |
| More | none of the above | **[V]** 21 rec / 14 h: 13 farbrengen parts in 5 events (`hm_event.label`), Derech Mitzvosecha 2, Torah Or 2, 4 short talks (HM class "שיעורים מיוחדים") |
| Maamarim | distinct `piece_sid` | **[V]** 35; 21 of them held in both HM and otzer |

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/` | `site:home` | typographic title page; archive total and the double-count note; continue listening; "start here" (3 picks in `site.json`, each with a reason); four doors with counts; "then go deep" (Vayoleich, Eileh Toldos Noach); "farbrengens and more" |
| `/samach-vav/` | `site:hemshech` | his maamarim in the hemshech's order with their number of the 42 (`hemshech.maamar` → `hemshechim.json`); the numbers he did not teach stated; link to `/hemshechim/samach-vav/` |
| `/rashab-5665/` | `site:maamarim` | 4 maamarim in the sefer's order (piece subject `ord`) |
| `/rebbe/` | `site:maamarim` | 19 maamarim by decade of `Piece.year` (groups open, with an index above), each with its Melukat volume(s) as tags (sections whose `Subject.parent` is `work:sefer_hamaamarim_melukat`, by `Subject.short.he`); the 5 rows with no piece in a closed group of their own |
| `/m/:piece/` | `site:piece` | one maamar: each run (class, `units[]`) a collapsible block in class order (`UnitRef.ord`), with an hours-heard bar and play-all; links to the text (`Piece.ext_url`), to `/hemshechim/samach-vav/m/<key>/` or `/maamarim/m/<sha10>/` |
| `/tanya/` | `site:tanya` | per part, a table of chapters (sections whose `Subject.parent` is the part's work) × courses; each cell links to that chapter on the course page |
| `/tanya/:series/` | `site:tanya` | one course chapter by chapter, hours bar, one queue; links to his other courses on the same part |
| `/more/` | `site:more` | farbrengens by event (by `year`, `cal`), then by sefer, then by class; a group whose rows are on a maamar (`piece_sid`) links to its `/m/` page (the two Torah Or pieces are reached only from here) |
| `/about/` | `prose` | what the site is and where the recordings come from; the biography waits for the owner |

47 pages. Nothing is paged; the longest list is a 38-row maamar split into four runs.

### Runs
A maamar's rows are split into runs by class (`units[]`): each row goes to the largest of its classes (ties to the lower uid), so an HM item filed under two categories is listed once; rows in no class form one "single shiurim" run per source. HM runs come first, then otzer. A run is named from fields only: HM `Series.series_no` ("Series 2"), otzer `Unit.title` (which carries "מסלול אחרת"), otherwise "Run N" in the order shown. Rule in `modules/lib.ts` `runs`, `runName`.

## Visual theme: a sefer open on a shtender
Parchment page, one dark olive, a narrow single column. Shiur rows are a margin gloss: the shiur's place in its run in Hebrew letters (CSS counter, `hebrew` style) in the margin, a thin rule between shiurim. The home page is a title page: kicker, the name large in David Libre, a double rule, no picture.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-green wa-light`; brand key `#55602a` (unused elsewhere in the collection).
- **Fonts:** David Libre (headings), Heebo (body); no other site uses the pair.

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "David Libre", "Frank Ruhl Libre", serif;
  --wa-font-family-body: "Heebo", system-ui, sans-serif;
  --wa-border-radius-scale: 0.25;
  --ms-column: 48rem;
}
:where(:root), .wa-light {
  --wa-color-surface-default: #f5efe0; --wa-color-surface-raised: #fbf7ec;
  --wa-color-surface-lowered: #ece4d0; --wa-color-surface-border: #d6caad;
  --wa-color-text-normal: #2a2618; --wa-color-text-quiet: #5b543f; --wa-color-text-link: #4a5424;
  --ms-gloss: #55602a;
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #1b1a14; --wa-color-surface-raised: #23221a;
  --wa-color-surface-lowered: #141310; --wa-color-surface-border: #3d3a2c;
  --wa-color-text-normal: #ece4cf; --wa-color-text-quiet: #b3aa92; --wa-color-text-link: #c3cd93;
  --ms-gloss: #b9c48a;
}
```

Chrome is Hebrew and English; content labels stay as the data has them (Hebrew, Yiddish).

## Data gaps (fix upstream in `unified/`, never in the site)
1. **HM/otzer duplicates, tier B and C (blocks "no shiur twice").** 21 of his 35 maamarim are held in both sources; 161 rows are tier B and 140 tier C, none accepted, so they are not in `cross_site` clusters and carry no `alts`; `Unit.match` is null on all his classes. Needed: review and accept speaker 77's pairs in `unified/data/matches` and `class_matches`, so each otzer copy becomes an `alt` and `Unit.match` is set. Until then each maamar page lists both copies, each under its archive, with a note.
2. **Part order disagrees between sources.** Eileh Toldos Noach otzer class 1005792: rows titled חלק ט"ו and ט"ז have `part_no`/`ord` 10 and 11. The site plays in `UnitRef.ord`.
3. **No field marks a second run of a maamar.** Needed on `units.json`: the run's piece and a run number or label. Affected: Kimei Tzeis'cha 5712, Bayom Ashtei Asar 5731, VeAta Tetzaveh 5741 (HM "Series #1/#2", otzer "מסלול אחרת"), Vayoleich and Yom Tov shel Rosh Hashana (two HM classes each, same title).
4. **Rows on the wrong piece or none.** Otzer class 1012944 (13 canonical rows titled "באתי לגני תשל"א") is on `piece:rebbe:5711:באתי_לגני`, not 5731 (so the 5711 page shows 21 shiurim, of which only 4 HM + 4 otzer are 5711; the 5731 page lacks its otzer copy); otzer class 1013136 ("ונחה תשי"ד", 10 rows) is on `piece:rebbe:5712:ונחה`; otzer class 1012800 ("זאת חוקת תשכ"ט מסלול אחרת", 5 rows) has `piece_sid` null.
5. **Melukat volume subjects.** `sec:sefer_hamaamarim_melukat:v5` and `v6` have `ord` 8, 9 (before v1–v4 at 12–15), `n` null, no `label_en`, and a short `label_he` ("חלק ה'"); v1 has no `label_en`. So `/rebbe/` groups by decade, not by volume.
6. **Placeholder otzer series labels** ("work:sefer_hamaamarim | אידיש | 21 classes": 1005675, 1005739, 1005724, 1012862). The site does not show them.
7. **Small holes.** 12 rows have no `units` (Shaar HaYichud ch. 5 and חינוך קטן in both courses, Shuva Yisrael 5737 on two different pieces, Torah Or, Derech Mitzvosecha); 97 HM Samach-Vav rows have no `year`; Yom Tov shel Rosh Hashana is on two pieces (`hemshech_samach_vav` 31 rows, `rashab:5665` 5 rows).
8. **No recording dates and no biography.** The site makes no "by year taught" claim; the about page waits for the owner's text.

## Acceptance
- No recording id appears twice on any page (checked over the build). The same shiur may still appear as an HM and an otzer row until gap 1 is fixed.
- Home total 572 / 319 h = `speakers.json` canonical; door counts 219 + 73 + 204 + 55 + 21 = 572.
- Every maamar page plays each run in class order.
- Samach-Vav shows 10 of 42 with their numbers and the gaps.
- Counts open exactly what they count (the modules throw if a maamar's rows cross a door).
- `find dist/mini/reb-meilich -type d -name page` is empty; `check:consumable` passes.

## Review (2026-12-14)
A second agent checked the built site against the plan, the AGENTS.md rules and the data, with Playwright shots at deviceScaleFactor 1 (1280×860 and 390×844, Hebrew light and English dark). Counts were recomputed from `slices/speaker/77.json`: 572 canonical rows, 319.4 h; doors 219 / 73 / 204 / 55 and more 21; 35 pieces (10 + 4 + 19 + 2). Fixed:
- Tanya chapters, Melukat volume tags and the home page's "part of Tanya" were found by sid prefixes (`sec:<work>:`, a `/` in the work sid); they now read `Subject.parent`.
- Melukat tags showed the full label, repeating "ספר המאמרים מלוקט" on every line; they show `Subject.short.he` under one label.
- The numbers missing from Samach-Vav read right to left in reverse order; each range is now isolated LTR in a list that follows the page.
- `/rebbe/` had every group closed over a 19-line catalogue; the maamar groups are now open.
- The two Torah Or maamar pages were linked from nowhere; `/more/` links them.
- Course pages link to his other courses on the same part of Tanya.
- Rows repeated his name on every shiur; hidden, as in gurari and baras.
- The Hebrew kicker was letter-spaced; only the English one is now.
- The Basi LeGani 5711 "start here" reason said "a short course"; the piece holds 21 rows because of data gap 4, so the reason now says what is 5711 (four shiurim in each archive).

