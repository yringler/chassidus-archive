# english — Chassidus in English

Spec for the mini-site at `/english/`. Conventions: [../concept-minisites.md](../concept-minisites.md).

## Audience
English speakers who cannot use the Hebrew/Yiddish sites: newcomers to Chassidus, baalei batim, shluchim's communities, women's study groups. They need an English interface, plain subject names and a suggested starting point.

## Purpose
A front door: "start here" paths, the English teachers, and the English shelves of every other mini-site in one place.

## Data selection
`eq(spoken_lang, "en") and not has(genre, "genre:niggun")` (the spoken language, `spoken_lang_method`), plus gurari's English-labelled files (`lang_en`: teacher rows have no `spoken_lang`) and all of baras.

| Slice | Filter | Count |
|---|---|---|
| All | as above | **[V]** 5,133 rec / 2,204 h; 29 speakers |
| Without Rambam | `and not has(work,"work:rambam")` | **[V]** 2,760 / 1,340 h |
| Tanya classes | `has(work,"work:tanya") and not …/daily` | **[V]** 411 / 287 h (R' Y.Y. Jacobson 300 files / 226 h on Likkutei Amarim) |
| Daily Tanya | R' Manis Friedman | **[V]** 743 → `yomi` |
| Rambam | Schwartzberg 1,017; Bell 517; Neubort 360; Citron 180 … | **[V]** 2,373 → `rambam` |
| The Rebbe's maamarim and sichos taught in English | HM `Seforim / The Rebbe` | **[V]** 364 memberships; R' Fishel Oster's Toras Menachem 146, R' Shlomo Kaplan 149 rows / 159 h |
| Stories | `has(genre,"genre:story")` | **[V]** 177 / 81 h → `sippurim` |
| Parsha | `len(parsha) > 0` | **[V]** 273 / 85 h, all 54 parshiyos → `parsha` |
| Yomim tovim | dated, not daily | **[V]** 233 / 138 h |
| Topics | `len(topics) > 0` | **[V]** 301 / 92 h: chinuch 84, women 54, Geula & Moshiach 48 (R' Gershon Avtzon's short sicha digests, a few minutes each on a sample) |
| Pirkei Avos | R' Gershon Avtzon | **[V]** 110 |
| gurari | `language == "en"` | **[V]** 425 files |
| baras | all | **[V]** 199 files |

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/english/` | `home` | three "start here" paths; teachers; shelves |
| `/english/start/<path>/` | `course` | a hand-picked sequence (below) |
| `/english/teachers/` and `/<speaker_id>/` | `people`, `shelf` | 29 teachers with what each teaches. A teacher with over 400 classes here (Reb Moshe Eliyohu Gourarie, 433) gets an outline by sefer (Tanya, Hemshech 5666, Sefer HaMaamarim Melukat, Likkutei Sichos, Toras Menachem), each count opening `/<speaker_id>/<sefer>/`, series by series; his classes of no sefer stay on his page under series headings |
| `/english/year/`, `/<day>/` | `site:year` | this time of year: 13 months, a page for each of 25 days with 10 recordings or more, smaller days listed under their month |
| `/english/farbrengens/` | `site:farbrengens` | what a farbrengen is, then all of them by day (390, two pages) |
| `/english/teachers/not-named/` | `site:unnamed` | the 193 classes whose teacher the data does not name |
| `/english/topics/<topic>/` | `shelf` | chinuch, women, Moshiach, halacha, general |
| `/english/sefarim/` | `toc` | Tanya, the Rebbe's maamarim, Rebbe Rashab, Pirkei Avos; links out to `tanya`, `rambam` |
| `/english/short/` | `queue` | under ten minutes |
| `/english/glossary/` | `prose` | fifty terms (maamar, sicha, farbrengen, hemshech …) in two lines each |

About 70 static pages **[E]**.

## Distinctive features
- **Start-here paths** defined in `site.json` as ordered rid lists, not filters: (1) *Tanya from chapter 1* (R' Jacobson's series); (2) *A story a day* (R' Majeski, R' Sholom Ber Wineberg); (3) *Five-minute ideas* (R' Avtzon's topic digests). **[E]** The exact picks need an English-speaking reviewer; the builder proposes, the owner approves.
- **English everywhere.** This is the only mini-site that is LTR-first. Subject labels use `label_en`; where a subject has none the Hebrew is shown with a transliteration from a small hand list **[G]**.
- **A map of the other sites**: each shelf ends with "more in …" linking to the English filter of the sibling site.
- **Glossary popovers** on Hebrew terms in the chrome.

## Visual theme: a friendly front door
Light, modern, welcoming. White ground, indigo brand, a warm coral second accent; large readable type, generous cards, short sentences. The reason: this visitor is the least sure they belong here; the site must look contemporary and explain itself without jargon.

- **Web Awesome:** `wa-theme-awesome wa-palette-bright wa-brand-indigo wa-light`. Pro alternative: Tailspin.
- **Fonts:** Latin headings Fraunces (600); Latin body Source Sans 3 (400, 600); Hebrew within English pages Frank Ruhl Libre (headings) and Heebo (body).

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Fraunces", "Frank Ruhl Libre", serif;
  --wa-font-family-body: "Source Sans 3", "Heebo", system-ui, sans-serif;
  --wa-font-size-scale: 1.08;
  --wa-font-weight-heading: 600;
  --wa-line-height-normal: 1.6;
  --wa-border-radius-scale: 1.2;
  --wa-space-scale: 1.15;
  --ms-brand-key: #4f46e5;
  --ms-accent: #f26b4e;
}
:where(:root), .wa-light, .wa-dark .wa-invert {
  --wa-color-surface-default: #ffffff; --wa-color-surface-raised: #ffffff;
  --wa-color-surface-lowered: #f4f4fb; --wa-color-surface-border: #e3e3f1;
  --wa-color-text-normal: #1c1b2e; --wa-color-text-quiet: #62617a; --wa-color-text-link: #4338ca;
  --wa-shadow-m: 0 8px 24px rgb(79 70 229 / 0.10);
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #12111f; --wa-color-surface-raised: #1b1a2e;
  --wa-color-surface-lowered: #0c0b16; --wa-color-surface-border: #2f2d4a;
  --wa-color-text-normal: #eeeefc; --wa-color-text-quiet: #a3a2c0; --wa-color-text-link: #a5b4fc;
}
:lang(he) { font-size: 1.08em; }           /* Hebrew titles read small beside Latin */
.path-card { border-block-start: 6px solid var(--ms-accent); }
```

Layout personality: three large path cards above the fold, then calm shelves; left-aligned; Hebrew titles sit in their own right-aligned line under an English label.

## Data needs
Concept items 1–4 and 7. Specific: `label_en` for the subjects this site shows; R' Jacobson's Tanya series (HM series 55898) as an ordered list.

## Acceptance
- The whole interface reads in English; `dir="ltr"`; Hebrew titles render RTL inside it.
- Each start-here path plays its first three items in order.
- Every link out lands on a sibling page that has English content.

## Data (2026-12-14)
Switched to the new fields of pipeline d1-13 (`../integration-todo.md` "Data gaps from the speaker mini-sites", rows 14 and 18):

- **Language.** The unified part of the selection is now `spoken_lang` `en`, not the row's language code `l`. Same 5,122 rows (the data build already put `spoken_lang` into `l`): `hm_library_en` 5,113 (HM's English Library), `otzer_lang` 9; no row labelled English by its source is spoken in another language. gurari's files keep `lang_en` (teacher rows carry only their own language label); baras is English throughout. Selection 5,649 rows, 2,520 h.
- **Teachers.** The site never had a hand name list or a local merge: names are `Speaker.name_en` / `name_he` (`ctx.speakerPair`). With speakers 217 and 218 merged upstream (218 retired, `hm_authors:217,218`), "Reb Chaim Wolosow" is one teacher on `/teachers/` with one page (`/teachers/217/`, 56 classes); there is no `/teachers/218/`. Every teacher's `name_en_method` is set; none is a hand decision on this site.
- **Dates.** `class_date` states a year on 156 of the 5,122 unified rows (3%): not enough for a "latest" or by-year view, so none is built.
- **Open:** subject `label_en` on 49 sections (gap 7) and speaker biographies (no source, gap 14).

## Layout (2026-12-10)
- Teacher and narrow pages that page say why on page 1 (`withPagedWhy`, lib.ts).

## The @chassidus channel (2026-12-21)

The site was pinned to its earlier sources from 2026-12-21 until the replan below was built on 2026-12-22. The [V] counts above this line are from before the channel.

## Replan 2026-12-22: the @chassidus channel (built 2026-12-22)

**Built**, on data build `ecb833bca9a7d81a`. Owner's answers (2026-12-22): Q4, show R' Paltiel's subjects and link to his own site; Q5, a "Farbrengens" door with a few plain lines on what one is.

| | Before | After |
|---|---:|---:|
| Recordings / hours | 5,836 / 2,691 | 7,734 / 4,311 (less 10 stubs) |
| Teachers | 45 | 84 |
| Pages / files | 78 / 89 | 163 / 180 |

- **"This time of year"** (`/year/`): the visitor's month is marked. The Pirkei Avos course (110 classes) is tagged with all six summer months, which put about 112 recordings on each of them; it is left out and linked under the months.
- **"Farbrengens"**: 390 recordings, 507 h; 17 days with three or more, each linking the same day on the Farbrengen site; 44 have no day.
- **R' Paltiel** (`/teachers/42/`): seven subjects, each count computed by his own site's code (`modules/ownsite.ts`), so it is the number on the page it opens. His 710 classes still come up under the year, farbrengens and topics.
- **Teachers**: 27 open (20 classes or more), 23 and 34 in closed groups, and "Classes whose teacher is not named" (193: 165 from the channel, 14 chasidut.net, 14 otzer). A teacher whose series are mostly one class has them joined.
- `/topics/halacha/` (70). `/parsha/english/` stays the way to the parsha.
- **Data gaps:** G4 as in the plan. Teachers' `teaches` lines come from `work`, `genre` and `topics`; R' Leibel Schapiro's and R' Winner's weekly classes have few of these.

**The plan as written**, measured before the build:

Measured on data build `02237714c0e4239a` (commit 1322aa0b) by removing the pin in a scratch copy and building the site. Canonical rows only, so hours are without copies. The file budget, the build order, the owner questions Q1–Q6 and the data gaps G1–G8 are in [ytchassidus-default.md](ytchassidus-default.md#replan-of-the-pinned-sites-2026-12-22).

**Size: the largest change, still an extend.** Unpin, two new doors, one hand-off. **Needs Q4 and Q5.**

| | Before | After | New |
|---|---:|---:|---:|
| Recordings / hours | 5,836 / 2,691 | 7,744 / 4,313 | 1,908 / 1,622 |
| Teachers | 45 | 84 | 39 |
| Pages / files | 78 / 89 | unpinned 149 / 166, planned about 161 / 178 | |

All English but 3 of the older rows. New rows by genre: no genre 915 (552 h), maamar 421 (443 h), farbrengen 365 (459 h), story 109, sicha 102. Class years: 5783 275, 5784 258, 5780 240, 5785 234, 5782 214. Teachers: R' Yossi Paltiel 705 (572 h), R' Yaakov Winner 227 (mostly his weekly "Thought for the Week"), R' Leibel Schapiro 195, R' Yossi Jacobson 115 (220 h), R' Yitzchok Minkowicz 74, R' Shlomo Kaplan 58. 168 rows (167 h) have no speaker. 438 have a parsha and 704 a day of the year.

**What happens if it is only unpinned.** The old fear (1,777 rows in `/short/`) was wrong: 221 of the new rows are under 10 minutes, and `/short/` splits by teacher. The site builds. But:
- **121 rows (151 h) reach no page.** They have no speaker and no topic, and the site has only teacher, book and topic pages.
- R' Paltiel's teacher page grows to 17 files that repeat his own site.
- `/teachers/` goes from 45 names to 84 in one list; 34 have three classes or fewer.
- 392 English farbrengens (508 h) and 948 classes on the parsha are reachable here only teacher by teacher, and a newcomer does not know the names.
- R5 fails on two teacher pages (R' Wallberg, R' Klyne).

**What changes.** The front door stays: start-here paths, teachers, books, topics, short, words to know.
1. **New door "This time of year" (`/year/`)**: the months, each with its days and seasons by name. About 25 days have 10 classes or more and get a page (the largest 82); smaller ones are listed under their month.
2. **New door "Farbrengens" (`/farbrengens/`)**, if Q5 is yes: a few lines on what one is, then by occasion in closed groups (392 rows, two pages), each group linking the same day on the farbrengen site.
3. **The parsha** stays a link to `/parsha/english/`, which already took the channel.
4. **R' Paltiel** (Q4): his teacher page is a short outline of his subjects, each count opening that page of his own site. His rows still appear under the time of year, farbrengens and topics.
5. `/teachers/`: open for teachers with 20 classes or more (about 27), the others in two closed groups. A "Speaker not named" page holds the 168, by occasion and playlist, so nothing is lost.
6. A teacher page whose playlists mostly hold one class joins them in one list.
7. `/topics/` gains Halacha (70).

**Fields:** `spoken_lang`, `speaker_id`, `cal`, `cal_role`, `genre`, `topics`, `event.key`, `series_id`, `duration_s`.

**Data gaps:** G4 (168 with no speaker); 1,827 of the new rows have no topic.

**Acceptance:** 7,744 rows / 4,313 h in the selection; every channel row on a page of this site or, for R' Paltiel's, on his; no list over 2 pages; no failure in `mini/english`; about 178 files.

**Effort:** large, about 60 minutes of agent time.
