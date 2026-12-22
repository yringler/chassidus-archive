# yomi — השיעורים של היום

Spec for the mini-site at `/yomi/`. Conventions: [../concept-minisites.md](../concept-minisites.md).

## Audience
People who keep the daily study cycles: the day's Tanya, Hayom Yom, a daily sicha, the daily Rambam. They come every day, usually on a phone, often while travelling to work. Hebrew, Yiddish and English listeners alike.

## Purpose
One screen with today's portions, ready to play in sequence. No browsing needed.

## Data selection
`has(genre, "genre:daily")`, plus the Rambam chapter classes by reference (they live in `rambam`).

| Cycle | Filter | Count |
|---|---|---|
| All daily-genre | `has(genre,"genre:daily")` | **[V]** 2,898 rec / 595 h |
| Daily Tanya, Yiddish | `has(work,"work:tanya/daily") and lang == "yi"` (speaker 211 "שונים") | **[V]** 744; two cycles by HM category: `תניא - שיעורי יומי שנה פשוטה` and `… שנה מעוברת` |
| Daily Tanya, English | `has(work,"work:tanya/daily") and lang_en` (R' Manis Friedman) | **[V]** 743; `Daily Tanya for Regular Years` and `… for Leap Years` |
| Hayom Yom | `has(work,"work:hayom_yom")` (R' Michoel Seligson) | **[V]** 413 / 18 h; 384 distinct dates; clips of one to thirteen minutes |
| Sicha Yomi | `speaker(215)` | **[V]** 990 / 176 h; dated 5784–5787; 368 distinct calendar days; about ten minutes each |
| Rambam | from `rambam`: R' Schwartzberg (English) and R' Rubin (Yiddish) | **[V]** 1,000 and 1,005 chapter sids covered |
| Sefer HaMitzvos | `has(work,"work:sefer_hamitzvos")` (R' Berel Bell, English) | **[V]** 339 / 68 h, titled by mitzvah number (`P159, N323 …`) |

**[V]** Every daily Tanya row carries its date as `cal:MM-DD` (397 distinct days across both cycles; `cal:13-DD` is Adar I). The regular/leap split is only in the HM category path, so the data layer must emit it (`hm_path`).

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/yomi/` | `today` | today's Hebrew date; one card per cycle with a play button; "play all" queues them |
| `/yomi/today` | Worker redirect | to `/yomi/d/<MM-DD>/` for the visitor's date |
| `/yomi/d/<MM-DD>/` | `today` | any date (385 pages incl. Adar I); prev/next day; for Sicha Yomi, one row per year available |
| `/yomi/calendar/` | `calendar` | month grid; a dot per cycle with content |
| `/yomi/tanya/`, `/sicha/` | `site:daily` | opens with today's portion of the cycle (see "Today on each cycle page" below); then one cycle by month: an outline of the 13 months (Tanya 60–176 a month, Sicha 26–103), each `/yomi/tanya/<MM>/` listing exactly that month's classes under a heading per day; a "the whole day" link beside each day's count opens `/yomi/d/<MM-DD>/` (every cycle of the day, so it is not the count's link) |
| `/yomi/rambam/` | `site:daily` | opens with today's three-chapter and one-chapter cards; then the Rambam cycle (R' Kahn and R' Gurary) by book: an outline of the 14 books, each `/yomi/rambam/<book>/` with a heading per halachos in the Rambam's order, chapters in order (one or two pages; Sefer Taharah 288 is two) |
| `/yomi/hayom-yom/` | `site:daily` (`outline: ["month"]`, `teachers: 98`) | opens with today's Hayom Yom; an outline of the months (149–303 rows each); under a day, teacher by teacher, newest class year first |
| `/yomi/hayom-yom/teachers/`, `/<speaker id>/` | `site:teachers` | the teachers with their days of the year, class years and count, and "Make him my teacher"; a count opens his own site's Hayom Yom page where there is one, else his page here |
| `/yomi/sefer-hamitzvos/` | `site:shelf` (the framework `shelf` with a note) | the cycle in order, two pages of 200; a line under the title says today's portion is not in the site's calendar yet (the luach has no Sefer HaMitzvos schedule) and links to today's learning |
| `/yomi/about/` | `prose` | what each cycle is |

About 400 static pages **[E]**.

## Page layout (owner's rule, 2026-12-10)
A month list (`/hayom-yom/05/`, `/tanya/06/`, `/rambam/<sefer>/`) opens with the month's calendar grid (C4). A month with about one class a day (60 rows or fewer) is one ordered list: each day's first row holds a `#d-MM-DD` anchor, and the page is `data-long="ordered"` (allowed up to 4,000 px). Other months put their days into closed ten-day groups (C2), with a subhead per day. Siblings (the previous and next month) sit at the foot. `/hayom-yom/` is now `site:daily`. The day pages (`/d/<MM-DD>/`) and the calendar come from the framework's `today` and `calendar` modules. `/yomi/sefer-hamitzvos/` is a framework shelf whose rows carry no tag that could split them.

## Today on each cycle page
A daily-study site's cycle page leads with today. `/yomi/tanya/`, `/hayom-yom/`, `/sicha/` and `/rambam/` open with a "Today" hero, right under the page's title (its h1 and stats, so the hero's h2 follows the one h1) and before the outline, in the cycle's colour (the card's `color` in the day route):

- **What it shows.** The cycle's cards from today's day page (`#card-<key>`: the portion label, the rows, the leap/regular label, the language groups `#card-<key>-yi` / `-en`), each card with its own Play all (its own `data-ms-queue`, so it plays that card only); the day's date line from the day page's header, named days included; and Yesterday · The whole day · Tomorrow, each at `#card-<key>`. Yesterday and Tomorrow come from today.json's schedule (the Worker's), not from the day page's prev/next, which step through the pages the site built (30 Shevat → Adar I even in a regular year, 29 Cheshvan → 30 Cheshvan in a short one); a neighbour keeps the day page's date label only when its prev/next link is the same page. Rambam shows two cards, three chapters then one chapter. No language chips: each card opens the language group of the remembered language choice (else its first group). Ids inside an imported card other than its own `card-*` get a `today-` prefix (`framework/shared/today.ts`), since the Rambam list page holds some rows the card holds too. Labels the client builds (Play all, Yesterday …, the Today badge) carry both languages like server-built text, so the language toggle switches them.
- **How.** site.json gives each `site:daily` route `today_card` (`"tanya"`, `"hayomyom"`, `"sicha"`, `["rambam3", "rambam1"]`); `modules/daily.ts` puts `util.todayBoxHtml` before the root outline page; the client (`framework/client/page.ts` `initToday`) reads `/_/data/today.json`, fetches today's day page and imports those cards (`data-ms-today-card`). Nothing about the date is computed or parsed on the page: the day page is chosen by today.json, the cards are found by id.
- **Where today sits in the list.** On the day pages each card has an "In the list" link (`data-ms-at`, `_lib/day.ts`, gated on the card's `list` param so the rambam site is unaffected): Tanya, Hayom Yom and Sicha to the month page at the day's `#d-MM-DD`; a Rambam card to the book page at the halachos group (`#g-…`) of the portion's first chapter, found from `learning.rambam*.sids` → the chapter's parent halachos in the subjects' tree → its book (`rambam(ctx)`), never from the label. The link's page comes from the list's own pages (`_lib/anchors.ts`: `site:daily` registers every anchor it writes), so a book on two pages links the right one; a day whose portion the list does not hold (the Rambam's introduction, 8 days) has no link. On the cycle page the outline entry that leads to that page is marked `aria-current` with a "Today" badge (Rambam: both cards' books).
- **The visitor's month and day.** site.json `local_date: true` sets `<html data-month data-cal>` before first paint; the client marks the outline entry of that month (`ul.ms-outline-list[data-level="month"] > li[data-k="MM"]`) and that day on month pages (the grid cell, and a `data-level="day"` outline where there is one).
- **Without script** the hero is a button "Today's Tanya" (etc.) to `/yomi/today#card-<key>`; the Worker's redirect keeps the fragment. If today's page has none of the cycle's cards, the hero keeps that link and says "Nothing for this cycle today."
- **Sefer HaMitzvos** has no hero: it is a daily cycle (with the one-chapter Rambam), but the luach has no schedule for it; its page says today's portion is not in the site's calendar yet.
- **Height.** With the hero filled (1280 wide, 1 Teves 5787) `/tanya/` is about 1,390 px, `/hayom-yom/` 1,330, `/sicha/` 1,450; `/rambam/` is about 3,090 (the hero about 1,060, two cards; the page was already about 2,030 without it, as its outline lists the rows in no book).

Checks: `minisites/build/test/today-hero.test.ts` (the markup, on the build when present) and `npm run check:yomi-today` (Playwright, clock fixed at 11 Dec 2026 noon New York = 1 Teves 5787; also 27 Feb 2028 = 30 Shevat 5788 for Tomorrow).

## Distinctive features
- **Leap-year awareness.** The page picks the regular or leap Tanya cycle from the luach's `learning.tanya.portion.cycle` (the cycle runs 19 Kislev – 18 Kislev, so 1 Tishrei – 18 Kislev belong to the cycle begun the year before; never the date's own leap year; `DayCopy.tanya_cycle` in `build/derive.ts`); in a leap year Adar I and Adar II resolve to `cal:13-DD` and `cal:06-DD`.
- **Today's portion and the whole chapter.** The Daily Tanya card (`today` card `match: "learning:tanya-portion"`) lists the day's own portion classes (`portion.r`), labelled with the portion (`brief`), the part of each chapter it is ("Middle of Likkutei Amarim, Chapter 4"; start / middle / end / whole from `portion.chapters[].part`) and its cycle ("Leap year": a `/d/<MM-DD>/` page stands for that date's first luach occurrence, and the same date can fall in the other cycle in another year). Under it, "The whole chapter" (or "The whole chapters" on a day that spans two) names each chapter with a sid: linked to its page on `tanya` (`chapters.href` in site.json, by work) and to the archive's chapter page with the count that page shows (`Subject.total.recordings`), a superset of the day's portion. Without a portion in the luach the card falls back to the day's rows, every cycle kept. Rows on `/yomi/tanya/<MM>/` carry the part of the chapter(s) their portion is (`RecordingDetail.tanya_portion`).
- **Language preference.** One switch (אידיש / English) chooses which Tanya and Rambam recordings the cards show; Hayom Yom and Sicha Yomi exist in Yiddish only **[V]** and say so.
- **Streak, locally.** A row of the last seven days with ticks from the local "heard" set. No account, no notifications.
- **Rambam schedule.** From `@hebcal/learning` (`rambam1`, `rambam3`), computed by the data pipeline into the calendar output; see [../owner-decisions.md](../owner-decisions.md).
- **Sefer HaMitzvos** is a today-card if `@hebcal/learning` provides its schedule; otherwise it stays a shelf.

## Visual theme: a daily app
Bright, quick, thumb-first. A big Hebrew date at the top, four fat cards, one primary button. Rounded, friendly, lots of white. The reason: the visit lasts a minute before playback starts, every day; it should feel like a well-made habit app and load instantly.

- **Web Awesome:** `wa-theme-awesome wa-palette-bright wa-brand-green wa-light`. Pro alternative: Active.
- **Fonts:** Rubik for Hebrew and Latin (400, 500, 700): rounded, legible at small sizes, one family for speed.

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Rubik", system-ui, sans-serif;
  --wa-font-family-body: "Rubik", system-ui, sans-serif;
  --wa-font-size-scale: 1.05;
  --wa-font-weight-heading: 700;
  --wa-border-radius-scale: 1.6;
  --wa-space-scale: 1;
  --ms-brand-key: #0e9f6e;
  --ms-cycle-tanya: #0e9f6e; --ms-cycle-hayomyom: #e0a100;
  --ms-cycle-sicha: #2f6fdb; --ms-cycle-rambam: #8c1c2c;
}
:where(:root), .wa-light, .wa-dark .wa-invert {
  --wa-color-surface-default: #f4f8f6;
  --wa-color-surface-raised: #ffffff;
  --wa-color-surface-lowered: #e6efeb;
  --wa-color-surface-border: #d3e2db;
  --wa-color-text-normal: #10221b;
  --wa-color-text-quiet: #5a6f66;
  --wa-color-text-link: #0b7a55;
  --wa-shadow-m: 0 6px 20px rgb(14 159 110 / 0.12);
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #0d1513; --wa-color-surface-raised: #15211d;
  --wa-color-surface-lowered: #090f0d; --wa-color-surface-border: #23352f;
  --wa-color-text-normal: #e8f3ee; --wa-color-text-quiet: #93a8a0; --wa-color-text-link: #5fd4a8;
}
wa-card.cycle::part(base) { border-block-start: 6px solid var(--cycle-color); }
wa-button.play-all::part(base) { min-block-size: 3.5rem; font-size: 1.15em; }
```

Layout personality: single column, cards stacked, the player always visible; desktop simply centres the phone layout at 30rem and puts the calendar beside it.

## Data needs
Concept items 1 (with `hm_path`), 2, 6, 8. Specific: for each daily Tanya row a `cycle` value (`regular`/`leap`) derived from `hm_path`; a Hebrew-date resolver that handles 30 Cheshvan/Kislev rows titled `29-30 Cheshvan` (**[V]** those rows carry both `cal:02-29` and `cal:02-30`).

## Acceptance
- `/yomi/today` lands on the right Hebrew date for a client in New York at 23:00 and in Jerusalem at 07:00.
- For a regular-year date and a leap-year date, the Tanya card plays the recording whose HM path names that cycle; the cycle is the luach portion's (30 Kislev 5787 and 1 Tishrei 5788 are both leap; `build/test/tanya-yomi.test.ts`).
- The Tanya card names the part of the chapter(s) the portion is and links "The whole chapter" to `tanya` and to the archive chapter page with its count; a day spanning two chapters shows both.
- Every `/yomi/d/<MM-DD>/` page has a Tanya card in both languages, or says which is missing.
- "Play all" advances from Tanya to Hayom Yom without a tap.

## The @chassidus channel (2026-12-21)

The site was pinned to its earlier sources from 2026-12-21 until the replan below was built on 2026-12-22. The [V] counts above this line are from before the channel.

## Replan 2026-12-22: the @chassidus channel (built 2026-12-22)

**Built**, on data build `ecb833bca9a7d81a`. Owner's answer to Q2 (2026-12-22): R' Michoel Seligson first for someone who has not chosen; visitors can switch and the site remembers; "Play all" plays one Hayom Yom.

| | Before | After |
|---|---:|---:|
| Recordings / hours | 5,651 / 1,503 | 7,554 / 1,721 (less 18 stubs) |
| Hayom Yom recordings | 796 | 2,698 |
| Pages / files | 450 / 459 | see the Replan table |

- **The card.** `site.json` `cards[].teachers: 98` names the default teacher (one line, twice: `/` and `/d/:cal/`). `_lib/hayomyom.ts` `teacherCard` writes one class in front (his newest class year), his other classes of the day under "N more from him", and the others in a closed "Other teachers" list, in order of how many days of the year each has. It works without script. The choice is the framework's existing "my teacher" (`data-ms-myteacher`), kept on the device; `data-ms-pick` puts him in front, and rows inside `data-ms-aside` are not in "Play all".
- **A day the chosen teacher lacks** says "Your teacher has no class for this day" and plays the next in the list. 30 Cheshvan has no class by R' Seligson, so R' Katzman's plays.
- **A language chip** puts the first teacher with a class in that language in front.
- **One module for three sites.** yomi's by-day list moved to `sites/_lib/daily.ts`; reb-leibel and farkash use it (`site:hayomyom`) with `day_href` and `month_href` pointing here.
- **Data gaps found.** R' Seligson has two classes for each of 1–29 Adar, one for Adar of a regular year and one for Adar II (HM categories 2823 and 2824): no field tells them apart, so the Adar II class plays first and the other is under "1 more from him". 15 Hayom Yom rows have no day or month.

**The plan as written**, measured before the build:

Measured on data build `02237714c0e4239a` (commit 1322aa0b) by removing the pin in a scratch copy and building the site. Canonical rows only, so hours are without copies. The file budget, the build order, the owner questions Q1–Q6 and the data gaps G1–G8 are in [ytchassidus-default.md](ytchassidus-default.md#replan-of-the-pinned-sites-2026-12-22).

**Size: small to medium.** Unpin; the Hayom Yom card learns to choose a teacher. **Needs Q2** (it can be built with the recommendation and changed later in one line of `site.json`).

| | Before | After | New |
|---|---:|---:|---:|
| Recordings / hours | 5,651 / 1,503 | 7,572 / 1,722 | 1,921 / 219 |
| Hayom Yom recordings | 796 | 2,716 | 1,920 |
| Language | yi 3,190, en 2,103, he 358 | yi 5,099, en 2,108, he 364, none 1 | yi 1,909, he 6, en 5, none 1 |
| Pages / files | 450 / 459 | unpinned 459 / 486, planned about 466 / 493 | |

Everything new but one row is Hayom Yom (class years 5782–5787, the most in 5784). By teacher, old and new, with the days of the year each has: R' Leibel Altein 798 (339 days), R' Yosef Katzman 414 (384), R' Michoel Seligson 413 (384), R' Chaim Shalom Deitch 379 (312), R' Zalman Leib Markowitz 336 (300), R' Yakov Peretz Bluming 239 (189), R' Asher Farkash 133 (131).

**The reason for the pin is gone.** The note said 277 of these rows might be copies of chasidut.net recordings. Checked on the data: **none of them is matched to a Hayom Yom class for the same day.** Most are matched to a different teacher, and R' Altein's to parts of his farbrengens. They are false alarms and can be cleared by rule (G8). Within the channel, only 10 cases have one teacher, day and year twice.

**What happens if it is only unpinned.** All checks pass and every row is on a page. But a typical day's Hayom Yom card goes from 2 recordings to 7 (13 at most) by five teachers, and "Play all" would play the same day's Hayom Yom seven times before the next portion. That breaks the site's purpose: one screen, today's portions, in order.

**What changes.**
1. Drop the pin; leave out stubs (18).
2. **The Hayom Yom card shows one teacher**: the visitor's last choice, else the default (Q2), else the first in the list who has that day. "Play all" plays that one. The others are a closed list under it, one line per teacher with the years. The choice is kept on the device, like the language switch.
3. `/hayom-yom/:month/` (151 to 305 rows): under each day, one line per teacher, newest year first; closed ten-day groups as now. Nine months run to two pages.
4. New `/hayom-yom/teachers/`: each teacher with his days and years, each count opening that teacher's classes.

**Fields:** `work`, `cal`, `speaker_id`, `class_date.taught_year`, `flags`. **Data gaps:** G8; 21 Hayom Yom rows across the archive have no day (those the site selects stay on the root page).

**Acceptance:** 7,572 rows less stubs; on every day page "Play all" has one Hayom Yom recording; the recommended default covers all but one day, and the fallback covers that; `check:yomi-today` passes; no list over 2 pages.

**Effort:** small to medium, about 30 minutes of agent time (it touches the shared day card and the client).
