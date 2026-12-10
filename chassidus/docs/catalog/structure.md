# Catalog structure

```
Library root (one per language) → sections → sub-sections (sefer / Rebbe / month / parsha …) → … → leaf category → items (classes)

  en: 1   "English Library"  → Seforim, Parshios, Yomim Tovim and Special Days, Topics, Stories & History, Niggunim
  yi: 96  "אידיש"            → ספרים, פרשיות, ענינא דיומא, נושאים, קול רבינו, התוועדות חסידים, סיפורים, ניגונים … (sidebar sections 97–106)
  he: 378 "לשון קודש"        → very small: ספרים → נגלה → 5 חומשים
```

Root IDs come from `/config/{lang}` → `sideBar.availableLibraries` = `{"en":1,"yi":96,"he":378}`. Samples: [categories/1.json](https://json.heichalapp.com/categories/1), [96.json](https://json.heichalapp.com/categories/96), [378.json](https://json.heichalapp.com/categories/378).

## Things that cut across the tree

- **Authors (speakers):** `/authors/{lang}`, `/authors/{id}`. Each author also has a virtual tree with composite IDs `"{authorId}-{categoryId}"` (e.g. `8-97` = Reb Yoel Kahn's classes under ספרים). These mirror the real tree filtered to that author.
- **Topics:** `{id, title{he,en,yi}}`, embedded on items only.
- **Curated categories:** home `suggestions`, `dailyStudies`, the weekly parsha (`/weekly-categories`) and holidays (`/holiday-categories`). They often contain **link items** that point to the original item (`linkType:"SOUNDTRACK"`) or category (`linkType:"CATEGORY"`).

## Properties worth knowing

- An item can belong to several categories (`categories[]`).
- Many leaf categories are tiny: each sicha or maamar of the Rebbe has its own category, with 1–19 items typical.
- `/categories/{id}` returns the node plus 2 levels of children; deeper descendants are stubs.
- Leaf = `totalSoundtracks > 0` (with `totalPages = ceil(totalSoundtracks / 25)`). A node can in principle have both children and items; treat `totalPages > 0` as "has items".
- Items do not carry their full category path, only their direct `categories[]`. The hierarchy comes from walking categories.

## UI views

Screenshots with extracted text were taken of the author index, an author page, a category, the player and an English category. They are not committed; [`raw/README.md`](../../raw/README.md#screenshots-page-screenshots-and-text) says how to retake them with `scripts/audit/cap.js`.
