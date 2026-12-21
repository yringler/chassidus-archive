# maamarim — מאמר אחד, כל השיעורים

Spec for the mini-site at `/maamarim/`. Conventions: [../concept-minisites.md](../concept-minisites.md).

## Audience
People learning one particular maamar in depth: a chavrusa on באתי לגני, a shiur preparing a Melukat maamar, someone who heard one teacher and wants a second explanation.

## Purpose
One page per maamar (ד"ה): the Rebbe's own recording of it where one exists, then every class on it by every teacher, side by side.

## Data selection
`piece_sid` is set and its owner part is not `none`. (**[V]** 1,018 `piece:none:…` sids are HM leaf-category names such as "ניטל" or a niggun album, not maamarim; they cover 1,636 rec and are excluded.)

| Slice | Filter | Count |
|---|---|---|
| All | `piece_sid and not piece_sid.startswith("piece:none:")` | **[V]** 7,727 rec / 5,658 h; 1,154 maamarim; 81 speakers |
| By owner | the Rebbe 463; Rebbe Rashab 187; Likkutei Torah 178; Torah Or 148; Rebbe Rayatz 66; Samach-Vav 17; Likkutei Sichos 17; Siddur 16; Kuntres Acharon 13; Rebbe Maharash 11; Ayin-Beis 10 | **[V]** |
| With a year | year part ≠ 0 | **[V]** 728 |
| Taught by 2+ speakers | | **[V]** 356 |
| Taught by 3+ speakers | | **[V]** 168 |
| The Rebbe's recording exists | a `speaker(87)` row in the piece | **[V]** 262; 49 of them also have a class |
| With 2+ recordings | | **[V]** 666 |
| Deepest | ביום עשתי עשר יום תשל"א: 101 rec / 76 h, 10 speakers; ת"ר מצות נר חנוכה: 53 / 36 h, 8 speakers; פתח אליהו: 47 / 31 h, 8 | **[V]** |

**[V]** `piece_method` is `dibur_only` on 1,756 raw otzer rows: the opening words matched but not the year, so two different maamarim with the same ד"ה may share a page. Those rows are shown under a "year not confirmed" note.

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/maamarim/` | `home` | search-as-you-type over ד"ה (client-side, 1,134 labels); "most taught" shelf; this week's and the coming occasion's maamarim |
| `/maamarim/m/<piece-slug>/` | `piece` | header (ד"ה, whose, year, parsha/occasion; since d1-7 a "Read the maamar on Chabad.org / ChabadLibrary.org" link from pieces.json `ext_url`, and "sefer inferred from its recordings" beside the sefer when `work_method` is `recordings`); the Rebbe's recording; teachers as columns, their parts as rows. Pages of 200 rows (each page carries the next slice of every column), so the longest pieces (231, 204 rows) take two pages |
| `/maamarim/rebbe/<rebbe>/` | `timeline` | one Rebbe's maamarim by year |
| `/maamarim/sefer/<work>/` | `toc` | Torah Or, Likkutei Torah, Samach-Vav … by section; a sefer with no sections whose maamarim mostly have a year (Sefer HaMaamarim, filed there since d1-7) by year, nested under decades when over 20 years |
| `/maamarim/alef-beis/` | `site:alefbeis` | alphabetical index of ד"ה: the letters with counts; a letter of 10 or more maamarim has its own page, `/maamarim/alef-beis/<letter>/` (`alef`, `beis` … `vav`, the largest, ~300), the smaller letters (ג, ט, ס) are listed in place |
| `/maamarim/most-taught/` | `site:most` | the 168 with three or more teachers, on one page |

About 1,300 static pages **[E]** (one per maamar).

## Distinctive features
- **Side-by-side teachers.** On desktop, up to four teacher columns with total hours and language at the head of each; on a phone, tabs. The learner sees at once that one teacher takes 3 hours and another 12.
- **The source first.** Where the Rebbe's recording exists it sits at the top with its date, linked to its farbrengen in `kol-rabbeinu`.
- **Stable short URLs.** `piece-slug` is a transliteration-free id: the 10-hex hash of `piece_sid`, with the Hebrew ד"ה in the page title. **[G]** A readable Hebrew slug is nicer but percent-encodes badly; the framework package decides.
- **Lineage view.** `/maamarim/rebbe/…` is the collection's "Rebbeim" axis: seven Rebbeim in order with their counts.

## Visual theme: a reading room
Scholarly and still. Ivory ground, near-black text, oxblood for headings and rules; maamar titles set like catalogue cards with the ד"ה large and the year small beside it. Thin double rules, small caps for Latin labels. The reason: this audience compares sources; the page should look like an apparatus, with nothing competing with the titles.

- **Web Awesome:** `wa-theme-shoelace wa-palette-shoelace wa-brand-red wa-light`. Pro alternative: Premium.
- **Fonts:** Hebrew and Latin headings Bona Nova (400, 700); body Noto Sans Hebrew (400, 500).

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Bona Nova", serif;
  --wa-font-family-longform: "Bona Nova", serif;
  --wa-font-family-body: "Noto Sans Hebrew", "Noto Sans", system-ui, sans-serif;
  --wa-font-size-scale: 1;
  --wa-border-radius-scale: 0.2;
  --wa-space-scale: 1;
  --ms-brand-key: #7a2e2e;
}
:where(:root), .wa-light, .wa-dark .wa-invert {
  --wa-color-surface-default: #fbf9f4; --wa-color-surface-raised: #ffffff;
  --wa-color-surface-lowered: #f1ede3; --wa-color-surface-border: #d8d1c2;
  --wa-color-text-normal: #1a1715; --wa-color-text-quiet: #6a635b; --wa-color-text-link: #7a2e2e;
  --wa-shadow-s: none; --wa-shadow-m: 0 1px 0 #d8d1c2;
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #171514; --wa-color-surface-raised: #201d1b;
  --wa-color-surface-lowered: #100f0e; --wa-color-surface-border: #37322e;
  --wa-color-text-normal: #efe9df; --wa-color-text-quiet: #a59d92; --wa-color-text-link: #e09a9a;
}
.piece-head { border-block: 3px double var(--wa-color-surface-border); padding-block: var(--wa-space-l); }
.teacher-col + .teacher-col { border-inline-start: 1px solid var(--wa-color-surface-border); }
```

Layout personality: wide tables on desktop, strict alignment, almost no colour fills; index pages are dense lists in two or three columns.

## Data needs
Concept item 5 (`pieces`) is the core: label, owner, year, parsha and occasion (union of its recordings'), rids, speakers, has-Rebbe flag, and the share of rows matched `dibur_only`. Also items 1–3.

## Acceptance
- 1,134 maamar pages (1,259 pages in all before the 2026-12-10 layout work, 1,238 after); no `piece:none` page, no page for a piece whose data `kind` is not `maamar`.
- The 21 pieces that lost their page are not maamarim: 17 Likkutei Sichos sichos (`kind` sicha: חג השבועות, פורים, פרשת וישב …) and 4 labels (two Derech Mitzvosecha courses filed as one label, "תניא פרקים א-יז", "כמה פרקים"). Checked against the builds: every sicha recording but one is listed on its parsha (`/parsha/<parsha>/`), occasion (`/moadim/<date>/maamar/`, `/moadim/shabbos-chazon/` …) or `reb-yoel/sefarim/likkutei-sichos/` page, and the label courses on `reb-yoel/sefarim/derech-mitzvosecha/` and the tanya section pages. The one left (הוספות לפרשת יתרו, a single recording) is on the archive only (`/r/6848`, `/seforim/w/likkutei_sichos`). A maamarim "Sichos" section was not added: the site is the maamarim, and each sicha already has a page where a reader would look for it.
- The ביום עשתי עשר יום תשל"א page shows 10 teachers.
- A maamar with the Rebbe's recording links to a `kol-rabbeinu` page that exists.
- Typing three letters of a ד"ה on the home page narrows the list without a network request.

## Layout (2026-12-10)
- Maamar pages: up to 8 rows with short teacher runs keep the side-by-side columns; otherwise teacher groups (one-class teachers folded together) with a who-teaches table, closed groups, prev/next along the sefer or the Rebbe's years. Pieces whose data `kind` is not `maamar` (and rows flagged `piece_not_maamar`) get no page; d91b762aec (a 204-class course filed as one label) was one.
- Rebbe pages: years are closed groups; the year axis is their index. Sefer pages: sections are closed groups with an index. Alef-beis letters over 60 maamarim group by opening word.
- Home: the full ד"ה list sits in a closed `<details>`; typing in the filter shows the matches.

## The @chassidus channel (2026-12-21)

The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site took it: 9,459 → 9,684 recordings, 6,721 → 6,951 h. The [V] counts above are from before. The new rows are Toras Menachem 103, Melukat 71 and 51 with no work.
