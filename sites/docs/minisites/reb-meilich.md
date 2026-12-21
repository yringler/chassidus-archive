# reb-meilich — ר' מיילך צוויבל

Spec for the mini-site at `/reb-meilich/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Site package: [../../minisites/sites/reb-meilich/](../../minisites/sites/reb-meilich/README.md).

## Audience
Listeners who learn a maamar of Chassidus "with Reb Meilich": bochurim and baalei batim who want a whole maamar explained line by line in Yiddish, and who need to know where shiur 1 is and how far they have come.

## Purpose
The archive's speaker page lists him by work, and the hemshechim, maamarim and tanya collections show him as one teacher among many. None of them answers "which maamarim did Reb Meilich teach in full, and where do I start?" This site is a short catalogue of his courses: each maamar (or Tanya course) with its shiurim in order, hours and a heard bar. A listener meets him by sefer, then maamar, then shiur. There is no year or date axis: `year` is the maamar's year, and recording dates are not in the data.

## Speaker rule
Speakers over 250 counted hours are considered for their own site (AGENTS.md "Speaker mini-sites"). He counted 572 canonical recordings / 319.4 h (`speakers.json` `total`; 503 / 282.1 h since the tier-A pairing of pipeline d1-13, see "Data gaps" 1), but most maamar courses are held twice, once from HM and once from otzer, and both copies are canonical (only 4 rows are tier-A matched; 161 rows carry `xmatch_tier` B, 140 C). The planner's estimate of distinct content is about 381 shiurim / 211 h (a duration heuristic, not a reviewed match), which is under 250 h. The site is still worth it for the shape of his teaching (whole maamarim, in order), and the verdict should record the double count.

## Data selection
`select: {"speaker": 77}`. Doors are disjoint `where` expressions in `site.json`; each door's count is what its page lists.

| Slice | Filter | Count (build 6643e28c) |
|---|---|---|
| All | `speaker(77)` canonical | 503 rec / 282 h (pipeline d1-13; 591 raw); HM 298, otzer 205 (572 / 319 h before the tier-A pairing) |
| Samach-Vav | `has(work,"work:hemshech_samach_vav")` | 176 rec / 91 h (219 / 114 h before the pairing); 10 of the 42 maamarim of `hemshechim.json` (nos. 1, 7, 8, 11, 12, 13, 14, 19, 26, 33) |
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
A maamar's rows are split into runs by class (`units[]`): each row goes to its primary class (`UnitRef.primary`), so an HM item filed under two categories is listed once; rows in no class form one "single shiurim" run per source. HM runs come first, then otzer. A run is named from fields only: HM `Series.series_no` ("Series 2"), otzer `Unit.title` (which carries "מסלול אחרת"), otherwise "Run N" in the order shown. Rule in `modules/lib.ts` `runs`, `runName`.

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
Switched to the data (pipeline d1-13, 2026-12-14; rows of `sites/docs/integration-todo.md` "Data gaps from the speaker mini-sites"):
1. **HM/otzer duplicates** (row 10, Done in part). The new pairing rules (`title_part`, `part_sum`) put 69 of his otzer files at tier A with their HM items: they are no longer canonical and drop out of every page and count (572 / 319 h → 503 / 282 h). The 98 `title_part_edit` pairs still at tier B (about 59 h) wait for a listen, so 23 of his 34 maamarim still list an HM and an otzer run; the two-copies note on those pages, the home line and the about page now say that paired copies are counted once and unconfirmed ones twice.
2. **Part order** (row 3, Done). Eileh Toldos Noach 1005792 is ordered by the title's part number (`part_no_method` `otzer_title_chelek`, `UnitRef.ord` 15, 16 for parts 15, 16). The site already played in `UnitRef.ord`.
3. **Second runs of a maamar** (row 12, Done). `Unit.run {no, of, method}` marks 22 of his classes (`series_no`, `title_marker` for `מסלול אחרת`, `uid_order`). A maamar page names each run "Run 1 of 2" (with the otzer class title beside it) and orders runs by it; the local "Series N from `Series.series_no`" lookup and the "Run i in the order shown" fallback are gone. The two wrong `uid_order` pairs are fixed upstream: 1012939 / 1012944 with the piece fix in 4, and (row 23) otzer 1005819 / 1005823, the introduction to כל השונה and the maamar: the introduction has `run_method` `introduction` (no run) and the maamar is his only otzer run of it, so the page names neither "Run 1 of 2" (`unified/docs/classes-courses.md` "Runs of a maamar").
   A row in several HM classes is listed under its primary class (`UnitRef.primary`). **Done** (row 19): unified now picks one primary per class and its mirrors (every step of the rule is a fact of the class: `units.class_under`, `units.class_rank`), so ואתה תצוה 5238–41 all have 32259 and no maamar splits; the site's own rule (the class that is one of his runs, else the larger, ties to the lower uid) is gone (`modules/lib.ts` `runs`).
4. **Rows on the wrong piece or none** (row 11, Done). 1012944 is on `piece:rebbe:5731:באתי_לגני`, 1013136 on `piece:rebbe:5714:ונחה_עליו`, 1012800 on `piece:rebbe:5729:זאת_חוקת`. Basi LeGani 5711 now holds 6 shiurim (4 HM, 2 otzer); the home "start here" reason no longer gives a count.
5. **Melukat volume subjects** (row 7, Done). v1–v6 have `ord` 1–6, `n`, `label_en` and a `short` label, which the volume tags show. `/rebbe/` still groups by decade, not by volume: the HM and otzer copies of 9 of its 18 maamarim are filed under different volumes (v3 and v6 for ואתה תצוה), so a volume would not hold a maamar. Inside a group the maamarim sort by `Piece.ord` (unified pieces `ord`, carried since 2026-12-14: integration-todo row 22; it was the piece's `Subject.ord`, the same value).
6. **Placeholder otzer series labels** (1005675, 1005739, 1005724, 1012862): unchanged; the site does not show them.
7. **Small holes.** Unchanged: 12 rows with no `units`; 97 HM Samach-Vav rows with no `year`; Yom Tov shel Rosh Hashana on two pieces (`hemshech_samach_vav`, `rashab:5665`).
8. **Recording dates and biography** (row 1, row 14). Only 21 of his 503 rows carry a `taught_year` (5758–5776: his farbrengens, which `/more/` now orders by `class_date`); the site makes no "by year taught" claim. No biography in any source.

## Acceptance
- No recording id appears twice on any page (checked over the build). The same shiur may still appear as an HM and an otzer row until gap 1 is fixed.
- Home total 503 / 282 h = `speakers.json` canonical; door counts 176 + 73 + 178 + 55 + 21 = 503.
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


## The @chassidus channel (2026-12-21)

The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site took it: 512 → 519 recordings, 297 → 306 h. The [V] counts above are from before. The 7 new rows go to `/more/`, and `lib.ts` `srcName` names the channel.
