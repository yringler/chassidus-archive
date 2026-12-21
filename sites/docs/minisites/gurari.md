# gurari — שיעורי הרב גורארי

Spec for the mini-site at `/gurari/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Source project: [../../../gurari/README.md](../../../gurari/README.md).

## Audience
Rabbi Gurari's own students: the Monsey Heichal Menachem shiur, the English אנ"ש classes, yeshiva students; and newcomers who find him through `tanya` or `english`. They know the teacher and want his latest class and the series they are in.

## Purpose
The teacher's own site: every series as he organises it in his Drive, new classes first, in Yiddish and English.

## Data selection
All of `gurari/data/catalog/files/` where `excluded` is false and the file is uploaded (`gurari/data/audio/files/` `status == "uploaded"`). Audio plays from `public_url` (our R2, normalized to −18 LUFS, 96 kbps mono **[V]**).

| Slice | Filter | Count |
|---|---|---|
| Teacher | `gurari/sync.json` | **[V]** unified speaker 73, ר' משה אליהו גורארי' (R' Moshe Eliyohu Gourarie); his 275 canonical rows in unified (221 h) are linked as "also on Heichal Menachem" |
| Files | catalog rows | **[V]** 679 (670 MP3, 9 WAV; one "MP3" is a PDF) |
| Playable | uploaded to R2 | **[V]** 669 files / 487.1 h |
| Language | `language` | **[V]** en 425, yi 241, unknown 13 |
| Collections | `collection` | **[V]** אידיש - היכל מנחם מונסי 187; תניא - אנגלית 161; אנגלית - אנ"ש - גירסא 127; אנגלית - אנ"ש - עיון 121; אידיש - ישיבה 43; גמרא 12; פרוייקט לקוטי שיחות 11; תרס"ו - נייאק 9; smaller 8 |
| Subjects | `subject` | **[V]** מאמרים 348; תניא 278; לקוטי שיחות 23; גמרא 12; הדרנים 9; מועדים 8 |
| Books | distinct `book` | **[V]** 55; the largest: לקוטי אמרים 203, המשך תרס"ו 84, שער היחוד והאמונה 43, אגרת התשובה 28 |
| Series (folders) | distinct `series` | **[V]** 88 |
| Tracks | `track` | **[V]** עיון 121, גירסא 127 (the two English אנ"ש collections) |
| Also on HM | `gurari/data/crosswalk/hm/` | **[V]** 263 files match HM items (240 tier A, 23 tier B) |

The Drive is a live mirror: counts move with every sync. The site reads the catalog at build time; a sync triggers a rebuild **[E: wiring decided with the data layer]**.

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/gurari/` | `home` | "new this month" (by `drive_modified`); continue; the collections; language switch |
| `/gurari/c/<collection>/` | `toc` | a collection's books and series |
| `/gurari/s/<series>/` | `course` | one series in `part_number` order, with `part_ref` (pages, chapter) beside each class |
| `/gurari/tanya/` | `toc` | his Tanya by chapter, English and Yiddish side by side (`perek`); a part's page (`/gurari/tanya/<part>/`) holds 200 classes, measured by the bytes of its two-column rows so it stays under the page limit (Likkutei Amarim: two pages) |
| `/gurari/maamarim/` | `toc` | standalone maamarim by ד"ה and year; עיון and גירסא marked |
| `/gurari/new/` | `site:new` | everything by upload date, newest first: over 400 classes, so an outline of the years they were added, each count opening `/gurari/new/<year>/` (that year by month) |
| `/gurari/about/` | `prose` | about the teacher and the shiurim. **[G]** Text and full name from the owner |

About 120 static pages **[E]**.

## Distinctive features
- **עיון / גירסא switch.** The same sefer in depth or as a straight reading: a toggle on every book that has both.
- **New first.** The only mini-site with a "what's new" feed, because the Drive keeps growing; also an RSS/podcast feed per series (`/gurari/s/<series>/feed.xml`) generated at build time **[E]**.
- **Download** buttons (the files are ours to serve) and a link to the original in Drive.
- **Classroom notes.** `part_ref` (pages, sections) shown as the class's subtitle.
- **Flags stay out.** Rows with open catalog flags are listed but marked; the 9 excluded Nyack MP3 copies are omitted.

## Visual theme: a classroom
Friendly and orderly. Chalkboard green header, cream page, chalk-white headings on the green; class rows like a register with the shiur number in a circle. The reason: this is one teacher's ongoing class; it should feel like his room, current and personal, not like an archive.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-green wa-light`. Pro alternative: Premium.
- **Fonts:** Hebrew headings Frank Ruhl Libre (700); body Assistant (400, 600); Latin Literata / Assistant.

```css
:where(:root), .wa-light, .wa-dark, .wa-invert {
  --wa-font-family-heading: "Frank Ruhl Libre", "Literata", serif;
  --wa-font-family-body: "Assistant", system-ui, sans-serif;
  --wa-font-size-scale: 1.04;
  --wa-border-radius-scale: 0.7;
  --wa-space-scale: 1.05;
  --ms-brand-key: #2d5a3d;
  --ms-board: #24493a; --ms-chalk: #f4f1e6; --ms-track-iyun: #8a5a12; --ms-track-girsa: #2b6ca3;
}
:where(:root), .wa-light, .wa-dark .wa-invert {
  --wa-color-surface-default: #f7f5ee; --wa-color-surface-raised: #ffffff;
  --wa-color-surface-lowered: #ebe8dc; --wa-color-surface-border: #d6d1bf;
  --wa-color-text-normal: #1f2a24; --wa-color-text-quiet: #5d6a62; --wa-color-text-link: #2d5a3d;
}
.wa-dark, .wa-invert {
  --wa-color-surface-default: #14201a; --wa-color-surface-raised: #1c2c24;
  --wa-color-surface-lowered: #0d1611; --wa-color-surface-border: #2f4439;
  --wa-color-text-normal: #f4f1e6; --wa-color-text-quiet: #a3b0a8; --wa-color-text-link: #8fd0a6;
}
header.site { background: var(--ms-board); color: var(--ms-chalk); }
.shiur-no { inline-size: 2.2rem; block-size: 2.2rem; border-radius: 50%; border: 2px solid currentColor; display: grid; place-items: center; }
wa-tag[data-track="עיון"] { --wa-color-brand-fill-quiet: color-mix(in oklab, var(--ms-track-iyun) 15%, white); }
```

Layout personality: a green band on top, then a register; two language columns on the Tanya page.

## Data needs
Concept item 7, plus the catalog columns that are not facets: `collection`, `track`, `audience`, `series`, `part_number`, `part_ref`, `drive_modified`, and the series table (`gurari/data/catalog/series/`) with part ranges and gaps. See the **[G]** in the concept's "Data needs" on where these come from.

## Acceptance
- 669 playable files; none of the 9 excluded copies; the PDF is not a player row.
- A series page lists classes in natural order (`Shiur 2` before `Shiur 10`).
- Audio plays from `chassidus.torahlearningtools.com/gurari/audio/…` and seeks.
- The עיון/גירסא switch appears only where both exist.

## Layout (2026-12-10)
- `/new/<year>/`: months are closed groups. Tanya books: chapters are closed groups with an index.

## The @chassidus channel (2026-12-21)

The @chassidus YouTube channel (`ytchassidus`) became a default mini-site source on 2026-12-21 ([ytchassidus-default.md](ytchassidus-default.md)). This site keeps its own sources (`sources_note`), so the [V] counts above stand. The channel has 92 more of his classes (84 h) that neither archive holds; for now they are on the archive's speaker page.
