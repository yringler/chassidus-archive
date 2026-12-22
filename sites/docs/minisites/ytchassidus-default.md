# The @chassidus channel as a default mini-site source (2026-12-21)

Owner decision (2026-12-21, answering decision 2 of [the channel's ingest](../../../ytchassidus/docs/archive-ingest.md#owner-decisions)): "Yes, add it as another default source." `select.ts` `DEFAULT_SOURCES` is now `["hm", "otzer", "chasidut", "ytchassidus"]`.

This followed the chasidut.net precedent ([chasidut-default.md](chasidut-default.md)). Every site was measured first. Then each one either took the channel's rows, after a check that every new row reaches a page, or was **pinned** to `"sources": ["hm", "otzer", "chasidut"]` with a `sources_note` in its `site.json`. A site that grows a lot is replanned, not left to bloat (INGESTING.md section 6). `config.ts` requires the note whenever `select.sources` leaves out a default source.

## Copies never show twice

A channel video that the audio pass matched to an otzer, HM, chasidut.net, gurari or zichronos recording (tier A, 3,270 rows) is clustered with it. The original is canonical, and the video row is not (`canonical` false, `same_as_method` `audio_<src>`).

- `select` takes canonical rows only, unless a site says `include_copies`. Only baras and gurari say it, and both name their own `sources` without the channel.
- Checked on the built HTML: **no non-canonical channel row is on any mini-site page** (every `data-id` `y-…` in `dist/mini`; scratch script, not committed).
- Stubs (`ytchassidus_stub`, 78 videos under 2 minutes) are left out wherever chasidut.net stubs were already left out. The nine sites that exclude `chasidut_stub` now also exclude `ytchassidus_stub`, and so does series' course model (`modules/lib.ts`). No stub reaches a page.
- **Tier B** (`ytchassidus.same_as.tier` `B`, an unclear audio match, in the ingest's review queue as `probable_same`) stays a separate recording, by the ingest's rule. 18 of them are on the sites that took the channel: parsha 9, tanya 2, reb-yoel 2, seligson 2, likkutei-torah, maamarim and reb-zushe 1 each. Until the review settles them, each may be a second copy of a recording on the same page. yomi would have had 277 (below).

## Growth, measured before the flip

The build's own `select` over data build `595614dc9215e87c` gives, for each site, its canonical rows and hours as it was (before) and with the channel added to the defaults (after). "Routes" is the route families whose own `where` takes the most new rows. It is an upper bound: the rows the filter matches, not a check that the module places them. Sites whose routes are module params, not `where`, are blank there and covered below.

| site | rows before → after | rows | hours before → after | hours | routes that grow most | decision |
|---|---|---|---|---|---|---|
| reb-leibel | 741 → 1,636 | +121% | 562 → 670 | +19% | /sefarim/ +836 (798 daily Hayom Yom) | pinned |
| farkash | 554 → 1,182 | +113% | 341 → 669 | +96% | /more/ +567 | pinned |
| farbrengen | 3,006 → 4,570 | +52% | 2,978 → 6,334 | +113% | every page (1,564 farbrengens) | pinned |
| sippurim | 742 → 1,043 | +41% | 250 → 403 | +61% | /rebbe/ +149, /english/ +101 | pinned |
| wechter | 1,622 → 2,191 | +35% | 831 → 1,092 | +31% | /courses/ +569, /talks/ +449 | pinned |
| yomi | 5,651 → 7,572 | +34% | 1,503 → 1,722 | +15% | /hayom-yom/ and every day +1,920 | pinned |
| english | 5,774 → 7,559 | +31% | 2,634 → 4,066 | +54% | /short/ +1,777 | pinned |
| reb-shlomo-kaplan | 467 → 605 | +30% | 473 → 638 | +35% | /parsha/:parsha/ +117 | pinned |
| moadim | 11,030 → 13,702 | +24% | 8,108 → 12,074 | +49% | farbrengens +1,391 | pinned |
| parsha | 5,661 → 6,991 | +23% | 3,704 → 4,603 | +24% | every parsha, 24.6 new rows each on average | **taken** |
| reb-zushe | 308 → 354 | +15% | 354 → 416 | +18% | /more/ +46 | **taken** |
| likkutei-torah | 2,447 → 2,708 | +11% | 1,537 → 1,791 | +16% | Torah Or +157, Likkutei Torah +104 | **taken** |
| reb-fishel | 543 → 598 | +10% | 369 → 417 | +13% | /farbrengens/ +6 | **taken** |
| gopin | 1,186 → 1,288 | +9% | 1,018 → 1,232 | +21% | /moadim/ +60, /farbrengens/ +44 | pinned |
| tanya | 7,086 → 7,532 | +6% | 4,463 → 4,808 | +8% | /likkutei-amarim/ +353 | **taken** |
| baruch-wilhelm | 735 → 781 | +6% | 353 → 365 | +3% | /talks/ +46 | **taken** |
| reb-chaim-shalom | 8,322 → 8,712 | +5% | 4,484 → 4,849 | +8% | /sefarim/ +225, /maamarim/ +165 | **taken** |
| geula | 426 → 444 | +4% | 278 → 295 | +6% | (none: see below) | **taken** |
| reb-yoel | 5,055 → 5,252 | +4% | 3,743 → 3,994 | +7% | /maamarim/ +120, /farbrengens/ +77 | **taken** |
| hemshechim | 1,388 → 1,436 | +3% | 1,203 → 1,238 | +3% | Samach-Vav +48 | **taken** |
| ofen | 757 → 779 | +3% | 733 → 775 | +6% | /farbrengens/ +18 | **taken** |
| maamarim | 9,459 → 9,684 | +2% | 6,721 → 6,951 | +3% | Toras Menachem +103, Melukat +71 | **taken** |
| rambam | 3,520 → 3,585 | +2% | 1,455 → 1,479 | +2% | /more/ +65 | **taken** |
| reb-sholom-ber | 833 → 847 | +2% | 454 → 460 | +1% | /library/ +9 | **taken** |
| reb-meilich | 512 → 519 | +1% | 297 → 306 | +3% | /more/ +7 | **taken** |
| seligson | 1,317 → 1,325 | +0.6% | 269 → 277 | +3% | | **taken** |
| kol-rabbeinu, niggunim | unchanged | 0 | unchanged | 0 | | (nothing to take) |
| series | 9,720 → 9,720 by its `select` | 0 | | | its course model reads the sources | pinned |
| baras, gurari, jacobson | unchanged: they name their sources | 0 | | | | left out, note added |

The before counts in the table are with each site's `select` as it was. tanya's after count is net of one channel stub that its stub filter now leaves out.

## Sites that took the channel

Every new row was checked to reach a page of its site (its `data-id` in the built HTML; scratch script, not committed). Where one did not, the site was fixed through its structure or pinned.

| site | new rows | what changed |
|---|---|---|
| parsha | +1,330 | nothing in the site. Each parsha's page grows by about 25 rows (Lech Lecha 128 → 188, Vayera 141 → 193, Noach 193 → 233). The largest is still Yisro, 226 → 264, which stays well under 2 pages. The new material is the same kind: Likkutei Sichos 204, Torah Or 110, Likkutei Torah 65, and 940 parsha classes with no work. This is just under the +25% line, as parsha was for chasidut.net. |
| tanya | +446 | `/tanya/english/` rose over R1, from 56 to 58 rows filed under Tanya with no part. The fix is in the shared build: `framework/modules/outline.ts` `inlineHtml` now closes an outline page's only group into its series when that group is long and holds more than one series. Before, it showed open series subheadings. One series still gets closed runs of 20, as before. |
| reb-chaim-shalom | +390 | `/farbrengens/5781/` failed R5: 15 occasions, nearly all one recording each (the channel's 5781 farbrengens). `modules/farbrengens.ts`: a year with 12 or more occasions, 80% of them a single recording, is now one list in calendar order, each row labelled with its occasion. `/talks/` groups rows by chasidut.net category, else by source, and printed the raw key `ytchassidus` over 71 channel rows. `rows.ts` `SRC` now names the channel. |
| baruch-wilhelm | +46 | 40 rows reached no page. `talkRows` took his rows in no series, plus chasidut's. The channel's rows have a playlist series but are never one of his otzer series on a work. `lib.ts` `talkRows` now takes them too. `/talks/` puts those with no topic or occasion under "Short talks on the @chassidus YouTube channel". |
| ofen | +22 | 1 row (y-6su, a Pesach talk with no work, not a farbrengen) reached no page. `/inyanim/` and its home door now take the channel's rows with no work that are not farbrengens, as they take chasidut's. |
| geula | +18 | nothing. None of the 18 is on a page, like 172 of its HM, otzer and chasidut rows. geula shows a chosen part of its selection by design (its spec). Its Bein HaMetzarim shelf reads `from` the whole archive, so it now shows 53 more channel rows (224 → 277 rows, one page). |
| reb-meilich | +7 | All 7 are in `/more/`. `lib.ts` `srcName` now names the channel; it would have printed the raw `ytchassidus`. |
| reb-yoel, maamarim, likkutei-torah, hemshechim, reb-zushe, rambam, reb-fishel, reb-sholom-ber, seligson | +8 to +261 | nothing: every new row is on a page. |

The footer credits come from the rows each site shows, and `framework/shared/i18n.ts` already names the channel (`srcYtchassidus`). The collection index's source list (`sites/_index/build.ts` `SOURCE_NAMES`) now names it too: the build warned that it had no name.

## Pinned: need a replan or a field

**All eleven replanned sites took the channel on 2026-12-22** ([below](#replan-of-the-pinned-sites-2026-12-22)); their lines here are kept as the record. Only **series** is still pinned (a fresh look at what a course is on the channel, not part of the replan), and gurari and baras name their own sources.

Each of these has `"sources": ["hm", "otzer", "chasidut"]` (jacobson stays on `["hm", "otzer"]`) and a `sources_note`. Lean: **keep**, **extend** (add routes or groups for the new material) or **fresh** (rethink the site around it).

- **reb-leibel** (+121% rows). 798 of the 895 are R' Leibel Altein's daily Hayom Yom classes (short, 108 h in all). The site has no Hayom Yom door, and `/sefarim/` would list them. Lean **extend**: a Hayom Yom door by day, or a hand-off to yomi.
- **farkash** (+113% rows, +96% hours). 414 with no work (232 also with no genre), 231 maamarim, 133 Hayom Yom; 293 have no language. `/more/` would take 567. Lean **extend**: a Hayom Yom door and the maamarim by sefer; the rest by series.
- **farbrengen** (+52% rows, +113% hours). 1,564 farbrengens: 1,552 with no work, 888 with no language, 299 with no speaker. The channel's rows carry `event` (1,650 events). Lean **extend**: build the events from `event.key`, so the day and year pages hold them as farbrengens, not loose parts.
- **sippurim** (+41%). 301 stories: 297 with no work, 80 with no language, 55 with no speaker. Lean **extend**.
- **wechter** (+35%). 449 of the 569 have no work (they would go to `/talks/`), 395 have no language, and 41 are stubs (its stub filter now leaves them out). Lean **extend**: `/talks/` by playlist; courses from the channel's playlists where `Series.shape` is `course`.
- **yomi** (+34%). 1,921 daily Hayom Yom classes by five teachers: Altein 798, two teachers the archive does not have yet 746, Bluming 239, Farkash 133. **277 are tier-B matches of chasidut.net rows**: a day's page would list many of them twice. Lean **keep** until the `probable_same` review settles them, then **extend** `/hayom-yom/` by teacher.
- **english** (+31% rows, +54% hours). 1,785 rows: Paltiel 615, Leibel Schapiro 265; 1,498 have no work and 922 no genre, so `/short/` would take 1,777. Lean **fresh look**, after the decision on a Paltiel site.
- **reb-shlomo-kaplan** (+30%). The build failed: 16 of his 138 new rows (12 Sefer HaMaamarim, 4 Rambam) are "in no course and on no listed sefer". Lean **extend** the sefarim list.
- **moadim** (+24% rows, +49% hours). 1,391 farbrengens; 2,459 rows with no work and 1,458 with no language. A day's page would hold about half as much again. Lean **extend**: farbrengens as events (`event.key`), as for farbrengen.
- **gopin** (+9% rows, +21% hours). 78 of the 102 have no language. The site is built on its language tracks (`/yi/`, `/he/`), and one row (y-3nf, a Likkutei Sichos class with no language and no section) reaches no page. Lean **take** after the audio language check.
- **series** (no row change). Its `select` is a closed list of courses, but `modules/lib.ts` builds its course model from the site's sources. It now reads `select.sources`, where it used to hard-code hm, otzer and chasidut. The channel's 1,869 playlist series are not all courses. Lean **fresh look** at what a course is on the channel (`Series.shape`, the hand map) first.

Sites that name their own sources:

- **jacobson** (hm, otzer). The channel adds 268 rows (334 h, +97%), 169 with no language. The site is built by language. Note updated; lean **extend** once the rows have a language.
- **gurari** (his archive and the Pomona channel). The channel has 92 more of his classes (84 h) that neither archive holds; they have no place in his folders. Lean **keep**; the archive's speaker page shows them.
- **baras** (his archive). The channel has no recording of his.

## Data gaps the change exposed

Over the 2,745 channel rows (2,242 h) on the sites that took it:

- **Language:** 705 have no `l`. On the pinned sites the gap is larger: farbrengen 888, moadim 1,458, farkash 293, wechter 395, jacobson 169, gopin 78. The audio language check (chasidut's `audio_check` method) would close most of it (archive-ingest.md "Coverage").
- **Speaker:** 351 have no `speaker_id`; 292 of them name one of the 78 teachers the archive does not have yet (`ytchassidus.speaker_name`, owner decision 1). Teacher chips and teacher pages count them under no teacher.
- **Likkutei Sichos:** all 222 Likkutei Sichos rows have no `section` (volume and sicha), even where the title names them (y-3nf: "חלק ט"ז שיחה ג'"). Sites that file Likkutei Sichos by volume cannot place them.
- **Maamarim:** 416 of 641 maamar rows have no `piece_sid`.
- **Tanya:** 57 are filed under Tanya with no part (Likkutei Amarim, Shaar HaYichud …), so they sit under "Not in any of these".
- **Tier B:** 18 rows on these sites, and 277 more in yomi, are unclear audio matches still in review.

The rules a fix would need belong in `ytchassidus/scripts/` (the ingest's rules), not in any site.

## Replan of the pinned sites (2026-12-22)

The plan was written before anything was built. **Built since (2026-12-22, marked in the table): farbrengen, moadim, wechter and gopin; then yomi, sippurim, english, jacobson, reb-leibel and farkash ([what came out](#built-2026-12-22-six-sites)), and last reb-shlomo-kaplan, after its data step ([what came out](#built-2026-12-22-reb-shlomo-kaplan-and-the-new-courses)).** The data was completed on 2026-12-21 and 22 (dates, parts, parsha, events, maamar pieces, duplicates, languages from the audio). Each pinned site was then unpinned in a scratch copy and built on data build `02237714c0e4239a`. The plan for each is the last section of its spec, and replaces its "Lean" above. HM's audio languages are still to come and need only a rebuild.

| Site | Recordings before → after | Hours before → after | Files before → planned | Change | Waits for |
|---|---|---|---|---|---|
| [farbrengen](farbrengen.md#built-2026-12-22) | 2,965 → 4,484 | 2,905 → 6,161 | 1,669 → 1,254 | medium | **built** |
| [moadim](moadim.md#built-2026-12-22) | 10,979 → 13,857 | 8,030 → 12,099 | 378 → 491 | small | **built** |
| [wechter](wechter.md#built-2026-12-22) | 1,622 → 2,150 | 831 → 1,090 | 398 → 433 | small | **built** |
| [gopin](gopin.md#built-2026-12-22) | 1,176 → 1,278 | 1,012 → 1,226 | 170 → 180 | small | **built** |
| [reb-shlomo-kaplan](reb-shlomo-kaplan.md#built-2026-12-22) | 472 → 625 | 480 → 657 | 189 → 235 | small | **built** (after G1, G2) |
| [reb-leibel](reb-leibel.md) | 741 → 1,618 | 562 → 670 | 165 → 182 | small | **built** (Q1) |
| [farkash](farkash.md) | 554 → 1,182 | 341 → 669 | 154 → 199 | medium | **built** (Q1) |
| [yomi](yomi.md) | 5,651 → 7,554 | 1,503 → 1,721 | 459 → 506 | small to medium | **built** (Q2) |
| [sippurim](sippurim.md) | 748 → 1,069 | 255 → 421 | 54 → 84 | medium | **built** (Q3) |
| [english](english.md) | 5,836 → 7,734 | 2,691 → 4,311 | 89 → 180 | large | **built** (Q4, Q5) |
| [jacobson](jacobson.md) | 437 → 712 | 345 → 686 | 139 → 148 | medium | **built** (Q6) |

"Before", "after" and the unpinned counts in each spec are measured; planned files are estimates from the unpinned builds. For a built site, "after" and the files are what the build gave on data build `ecb833bca9a7d81a`, less the channel's stubs. Effort in the specs is agent time, estimated from this session's run times (one site 2 to 8 seconds, the whole collection 54, `check:consumable` 35).

### File budget

The collection has **14,063** files with the four built (it had 14,320 on the same data before), and its cap is 15,000. The other seven are planned to add about 296. The table below is the estimate made before building.

| | Files |
|---|---:|
| Now | 14,338 |
| All eleven only unpinned | about 16,100 |
| All eleven as planned | about 14,376 |
| As planned, but keeping a page for each one-recording farbrengen | about 16,197 |

- **One change pays for everything:** farbrengen stops building pages for farbrengens of one recording (1,821 of 2,641). Such a page repeats the archive's page of the same recording. farbrengen must therefore be built **first**; the other ten together add about 462.
- **The cap is our own, not Cloudflare's.** It is `MAX_FILES` in `minisites/build/cli.ts` (and a check in `minisites/test/collection.ts`), 75% of the free plan's 20,000. The owner chose Workers Paid (decision 8), where the limit is 100,000 files per Worker. If a later site needs room, the cap can be raised. Not needed now.
- Next places to save if wanted: series keeps 494 small data files for 321 pages.

### Owner questions

**Answered 2026-12-22: "all as recommended"** ([owner-decisions.md](../owner-decisions.md) #18). In short:

1. **Q1**: reb-leibel and farkash list the teacher's daily Hayom Yom classes by date on his own site, behind their own door.
2. **Q2**: on yomi, R' Michoel Seligson's Hayom Yom plays first for someone who has not chosen. Visitors can switch teacher and the site remembers. "Play all" plays one Hayom Yom, not all of them.
3. **Q3**: on sippurim, people's memories go in their own "Memories" section, left out of "Tell me a story".
4. **Q4**: english shows R' Yossi Paltiel's subjects and links to his own site instead of listing his 710 classes again.
5. **Q5**: english gets a "Farbrengens" door with a few plain lines on what a farbrengen is.
6. **Q6**: jacobson grows to include the channel's maamarim, farbrengens and Hebrew parsha talks, with the English Tanya course still first.

The questions as asked. None of these blocks farbrengen, moadim, wechter, gopin or reb-shlomo-kaplan.

- **Q1 (reb-leibel, farkash).** R' Leibel Altein gave 798 short daily Hayom Yom classes, and R' Asher Farkash 133. Should each teacher's own site list them by date, or only link to the daily-study site, where all the teachers' Hayom Yom classes are? *Example: on R' Altein's site you tap "Hayom Yom", then Kislev, then the 19th, and hear his classes for that day.* **Recommended: list them on his own site too,** behind their own door so they don't crowd his Tanya and maamarim.
- **Q2 (yomi).** Seven teachers now have Hayom Yom classes, about five of them on a typical date. On the daily page, whose plays first for someone who has not chosen? *Example: you open today's page and press "Play all"; after Tanya comes one Hayom Yom.* **Recommended: R' Michoel Seligson,** whose classes the site already plays and who has all but one day of the year. A visitor can pick another teacher, and the site remembers it.
- **Q3 (sippurim).** About 155 recordings are people's memories, not stories of the earlier Rebbeim. *Example: an hour of R' Leibel Schapiro's "Zichronos", or an evening in memory of Reb Yoel Kahn.* Do they belong on the stories site? **Recommended: yes, in a section of their own called "Memories",** kept out of the "Tell me a story" button.
- **Q4 (english).** R' Yossi Paltiel has 710 English classes and now a site of his own. Should the English site list them all again on his teacher page, or show his subjects and send people to his site? *Example: tapping "Farbrengens" on his English page opens the farbrengens on his own site.* **Recommended: send them to his site.** His classes still come up under the holidays and topics.
- **Q5 (english).** The English site is meant for newcomers. Should it get a "Farbrengens" door? *Example: a two-hour English farbrengen for 19 Kislev, one of 392 farbrengen recordings.* **Recommended: yes,** with a few lines explaining what a farbrengen is.
- **Q6 (jacobson).** R' Yossi Jacobson's site is his English Tanya course, with a Yiddish section. The channel adds 331 hours: long English maamarim and farbrengens, and Hebrew talks on the weekly parsha. Should the site grow to show all of it? **Recommended: yes, with the Tanya course still first.** Otherwise the site stays as it is and these stay in the archive and on the topic sites.

### Settled without asking

- Teachers' sites show everything he taught, including clips (wechter's short talks stay, grouped by playlist).
- A farbrengen stays on both moadim and farbrengen (both sites' accepted 2026-12 replans).
- farkash's maamarim of the Rebbe go by the year they were said, as the rest of his maamarim do, not by the week he taught them.
- Playlists count as courses only where the data says so (`Series.shape` `course`). **series** stays pinned: it was not part of this replan.

### Data gaps (for the pipeline, never a site)

Counts are canonical channel rows.

| # | Gap | Rows | Hurts |
|---|---|---:|---|
| G1 | **No channel row has a `course`** (5,074 chasidut.net rows do). `ytchassidus/scripts/archive_ids.py` should use the chasidut pipeline's rule | 9,489 | reb-shlomo-kaplan (**blocking**), farkash 244, wechter 219, reb-leibel 39, gopin |
| G2 | Sefer HaMaamarim rows with no `section` (35 of 89, among them farkash's ten on 5659, which also have no year); Likkutei Sichos rows with no volume (74 of 344); nine Kaplan sessions of Hemshech Samach-Vav (החודש, ויולך 5666) tagged Sefer HaMaamarim; 39 rows with Hadran in the title and no `work:hadranim` | about 150 | reb-shlomo-kaplan (**blocking**), farkash, wechter |
| G3 | Weekly parsha playlists with no `parsha` (y-3co names Va'era in its title and has only 24 Teves) | 328 of 1,065 | farkash, jacobson |
| G4 | No speaker, though many titles name one; only 5 of these rows have a `speaker_name` | 686 (864 h) | farbrengen 293, moadim 383, english 168, sippurim 64 |
| G5 | Maamarim with no `piece_sid` (581), and with no `work` (475), of 1,285 | 581 | farkash, reb-shlomo-kaplan |
| G6 | One speaker, one day, one year from the channel and another source: 53 cases, 114 events. Some may be one evening listed twice (R' Yoel Kahn, Lag BaOmer 5773: 2.5, 2.4 and 2.5 h from three sources) | | farbrengen, moadim |
| G7 | No channel story has a `persons` value, not even the Baal Shem Tov playlist | 327 | sippurim |
| G8 | Hayom Yom rows marked as possible copies (tier B): none is matched to a Hayom Yom class of the same day, so a rule can clear them. Of all 446 tier-B rows, at least 267 are matched to a different speaker | 279 | the review queue; it was yomi's reason for the pin |
| G16 | Channel classes on Hemshech Samach-Vav with no `hemshech` maamar, though the title names it (R' Zalman Gopin's החודש הזה לכם and ויולך, 5666) **→** **Done**, as G19 | 11 | gopin, hemshechim |

### Built (2026-12-22): six sites

yomi, sippurim, english, jacobson, reb-leibel and farkash, in that order, on data build `ecb833bca9a7d81a`. What each became, with its counts, is in the "built" section of its spec. `sources_note` is gone from all six.

- **One Hayom Yom module for three sites**: `minisites/sites/_lib/daily.ts` (the by-day list, moved from yomi) and `_lib/hayomyom.ts` (the card with one teacher in front). `build/test/hayom-yom.test.ts` checks that every count on yomi's page of the teachers is the number on the page it opens, on whichever site that is.
- **Framework**: the "my teacher" choice can put one block of several in front (`data-ms-pick`), rows can sit outside "Play all" (`data-ms-aside`), and a `today` card's body can come from a site module (`Prepared.body`). No other site's pages changed.
- **Files**: 14,559 in the whole collection, under the 15,000 cap, before farbrengen's savings.
- **Every selected row is on a page** of its site (or, for R' Paltiel's on english, of his), except four Rambam classes on yomi that were on no page before either (HM 15056 and 15101–15103).

Data gaps found while building, beside G1–G8 and G16:

| # | Gap | Rows | Hurts |
|---|---|---:|---|
| G9 | R' Seligson's Hayom Yom for 1–29 Adar is there twice, for Adar of a regular year and for Adar II (HM categories 2823 and 2824), and no field says which is which **→** **Done:** `hm_event.adar` says `regular` or `second` (29 and 29); yomi can read it | 58 | yomi: the Adar II class plays first in every year |
| G10 | Hayom Yom classes with no `cal` at all, though many titles name the day (y-3xv, y-4ye, y-5f6, y-5fc, y-65c) **→** **Done:** the 8 whose titles name a day have it. The 5 left name none (a preface, an introduction, a survey, and two misprints, y-3lh and y-3xr) | 15 | yomi, reb-leibel, farkash |
| G11 | No field says a recording is somebody's memories. The channel's playlists do for 151; about 35 more are in no playlist, or on chasidut.net (all 6 of its stories) **→** Open: no clean rule | about 35 | sippurim |
| G12 | The two Hilchos Beis HaBechira playlists (216 and 9) have no `work` or `section` **→** **Done:** 40 rows, `sec:rambam/avoda:בית_הבחירה` | 37 | reb-leibel |
| G13 | Zachor 5680 (playlist 234, and chasidut.net's) has no `work` **→** **Done**, with playlists 406 and 318: 13 rows, and 4 on chasidut.net. They are the Rebbe Rashab's (Adar 5680), not the Rebbe Rayatz's as the rule by year said | 6 | farkash |
| G14 | y-80v, Basi Legani 5725 class 6, is in the playlist of 5745 and has its year **→** **Done**, and 22 more like it: for a maamar the title's year beats the playlist's | 1 | jacobson |
| G15 | Farbrengens with no language: c-awl, y-4ny **→** Open: only the audio can say | 2 | jacobson |

### Built (2026-12-22): reb-shlomo-kaplan, and the new courses

On data build `e4fa01167fe5ab9f`, where 5,145 channel rows have a `course`. reb-shlomo-kaplan is in [its spec](reb-shlomo-kaplan.md#built-2026-12-22). The four sites rebuilt before the channel had courses were checked against them:

| Site | Channel rows in a course | What was done |
|---|---:|---|
| gopin | 67 of 103 (45 are farbrengens) | **Changed.** His 11 Samach-Vav classes of 5783 moved from the "not yet placed" list to their maamarim: 6 on החודש, 5 on a new page for ויולך. Each run is one class with its own part numbers |
| farkash | 244 of 650 | **Changed.** On the Rebbe's maamarim by year, 12 more maamarim have a heading of their own (29, from 17); under More classes, two courses came out of "In no series" |
| wechter | 79 of 224 | No change. The rows on a maamar, a sicha or a mitzva already sit together on its page, and its course board is for series of 5 hours or more: no new course reaches that outside a series it already lists. Among the talks there are 4 short courses (13 rows) |
| reb-leibel | 44 of 877 | No change. 30 are Tanya, chapters 2–37 with gaps, and are in their chapters. Their missing classes are the ones matched to the Heichal Menachem course, which the curriculum plays, so a second Tanya course would be one with holes |

No other site's pages changed, only the collection index (counts). Files: 14,291 → 14,338, under the 15,000 cap.

Data gaps found:

| # | Gap | Rows | Hurts |
|---|---|---:|---|
| G17 | **Probable copies the audio pass never compared.** It chose each video's candidates before the rows had a `course`. In 81 cases a channel class and a recording from another source are in one course, with the same language and session number, no conflicting year, and lengths within 2%, and the pair is not among the pass's candidates (76 against HM or otzer; 5 against chasidut.net, where the check by id is less sure). For R' Kaplan, counting pairs where one has no session number, it is 18 (18.3 h). Now that rows have a course, a rule can pick these pairs for the audio check **→** **Done:** 468 pairs compared by audio, 95 the same; 88 videos (88.9 h) are copies now, 37 of them R' Kaplan's (37.3 h). The other pairs are different classes | 81 (73 h) | reb-shlomo-kaplan, reb-leibel, every site and the totals |
| G18 | Likkutei Sichos rows whose `part_no` is the volume number (a title that says volume 16 gives part 16) **→** **Done:** 166 rows (the 85 were the canonical ones) → 2, which say the number twice | 85 | reb-shlomo-kaplan 6, wechter 6: the wrong session number and order |
| G19 | G16 widened: 23 channel rows on Hemshech Samach-Vav have the maamar as `section`, but no `hemshech`. gopin reads the section until they do **→** **Done:** `hemshech` on all 77 rows of the two hemsheichim; 7 say only "maamar 1" and have no maamar | 23 | hemshechim; R' Gopin 11, speaker 73 12 |
| G20 | R' Kaplan's nine classes of 5666 have no `section`, `piece_sid` or `hemshech`, so his two maamarim are one course **→** **Done:** three courses, each with its section, piece and hemshech | 9 | reb-shlomo-kaplan, hemshechim |
| G21 | Maamarim whose rows are split between a `piece` course and a `stem` course, because some have no `piece_sid`: R' Kaplan's פדה בשלום 5726 (4), R' Farkash's באתי לגני 5722 (3) and others **→** **Done** where unified has the maamar (75 rows). Four are still split, by spelling: Reb Yoel Kahn's גדול יהיה 5722 and אני לדודי, R' Wechter's ארבעה ראשי שנים, R' M.E. Gourarie's מים רבים | | reb-shlomo-kaplan, farkash |
| G22 | chasidut.net rows on a sefer with no `course`, for R' Kaplan: Tanya 8, Kuntres Inyana 4, Likkutei Sichos 4, Likkutei Torah 3 **→** Open: single classes, not a run | 19 | reb-shlomo-kaplan |
| G23 | A farbrengen on no day of the calendar has only its year as its name in `courses.json` (R' Kaplan's of 5783: "תשפג") **→** **Done:** 'התוועדות תשסט'; 186 names | | any course list |
| G24 | Two uploads of one class inside the channel: R' Farkash's וספרתם לכם 5711 (y-2ow and y-3x0, 2,007 s each; y-2ox and y-3x1, 5 s apart) **→** **Done:** both, and 45 more second uploads (29.6 h), by audio | 2 | farkash |

### Second data round (2026-12-22)

G9, G10, G12–G14, G16–G21, G23 and G24 are closed in the pipelines; each row above says how after its arrow. Rules, counts and spot checks: [../../../ytchassidus/docs/archive-ingest.md](../../../ytchassidus/docs/archive-ingest.md) "Second round (2026-12-22)"; the audio check: [../../../unified/docs/pairing.md](../../../unified/docs/pairing.md) "class_audio". No site was changed for it. What the sites will see on a rebuild:

- 139 fewer channel rows as recordings (88 copies of another source's class, 47 second uploads, 4 evenings): their videos are linked from the row that stays.
- `hemshech` on channel rows (gopin and hemshechim can stop reading the section), `hm_event.adar` for yomi.
- Two Rabbis Ephraim Piekarski: 14 (Crown Heights), which took otzer's 1884, and 70 (Morristown), which took the channel's 25 videos; `speakers-retired.json` lists the old addresses.

### Order of work

1. ~~**farbrengen** (frees about 420 files), then **moadim**, **wechter** and **gopin**. No answers needed.~~ **Built 2026-12-22.**
2. ~~G1 and G2 in the ytchassidus pipeline, then **reb-shlomo-kaplan**.~~ **Built 2026-12-22.** G3 to G8 at any time: a rebuild picks most of them up.
3. **yomi**, **sippurim**, **english**, **jacobson**, **reb-leibel** and **farkash**: built 2026-12-22.

**Removed pages.** A site that stops building a page can write `_/data/moved.json` (`ctx.shard('moved', {exact, patterns})`): the Worker reads it on a miss and redirects (`minisites/src/worker.ts`; [farbrengen.md](farbrengen.md#built-2026-12-22) is the first user).

Each rebuild also removes the site's `sources_note` and updates its `README.md`, its about page (`check:sources`) and `test/outbound.json`.

## Checks

2026-12-22, data build `ecb833bca9a7d81a`, with the four sites built:

- `npm run build:mini` (35 sites): passes; 14,063 files. Outside the four sites, the only pages that changed are the collection index (counts) and one reb-zushe page, which now links moadim's new 15 Elul page. The shared script's name changed on every page (`data-ms-random` takes a shard).
- `npx tsc -b`; the mini-site tests, 138 pass; `npm run verify`; `check:pages` 0; `check:consumable --only mini` 5 failures, all in the baseline; `outbound:mini -- --check` clean.
- The Worker under `wrangler dev`: old farbrengen addresses redirect, other misses still give the site's 404.
- Not run: `check:links` and `check:sources`, which need the archive and home builds.

2026-12-21, data build `595614dc9215e87c`:

- `npm run build:mini` (all 32 sites): passes; 14,018 files.
- `npm run verify`: passes.
- `npm run check:consumable` (archive and mini): 5 failures, no cell above the baseline. Before the two fixes above, two cells rose: tanya `shelf` R1 and reb-chaim-shalom `site:farbrengens` R5.
- `npm run check:pages`: 0 lists over 2 pages. `find dist/mini -type d -name page`: no list runs past page 2.
- Mini-site tests: 132 pass (`vitest run --root minisites`). `select.test.ts` now covers the new default, a pin, and copies left out.
- `npm run typecheck`: passes.

Not run on this machine:

- `check:mini` and `check:links` need `dist/explore` and `dist/home`. `build:explore` fails here before it reaches any data: `@tlt/ui` refuses a remote `@import` in the installed webawesome theme. This is unrelated to this change.
- `test:checks`: 21 of 22 pass. The one failure is a path test that expects `/tmp/out` and gets `C:\tmp\out` on Windows.
- `npm run outbound:mini` writes Windows paths (`/niggunim\about\`) on this machine, so the `outbound.json` files were left as they were. Rewrite them on Linux.
