# farkash: Reb Asher Farkash

His own site at `/farkash/` (spec: [../../../docs/minisites/farkash.md](../../../docs/minisites/farkash.md)): the
courses he taught, as a course catalogue. Look: a sefer's table of contents (parchment, plum ink,
Frank Ruhl Libre; year lines with a large numeral and a dotted leader to their counts).

Build: `npm run build:mini -- --site farkash` (in `sites/`). Selection `{"speaker": 85}`: 531
recordings, 309.4 h; 112 pages.

## Routes

| Route | Module | |
|---|---|---|
| `/` | `site:home` | hero; "Start here" (this week's parsha via `/farkash/today`, Tanya from chapter 1, the year 5679, each with local progress); five doors with counts |
| `/maamarim/` | `site:years` | Sefer HaMaamarim by Rebbe and year: "N of M maamarim", classes, hours; Melukat last |
| `/maamarim/:book/` | `site:book` | one year (`5679`) or `melukat`: maamarim by chumash, then yamim tovim; a one-part maamar plays in place, a longer one links to its page; rows with no maamar under their own heading |
| `/maamarim/:book/:piece/` | `site:maamar` | a maamar in several parts: parts in class order, "read the maamar", "+N other teachers" (`/maamarim/m/…`), prev / next |
| `/tanya/` | `site:tanya` | reb-yoel's `site:toc` over Tanya (his chapters only) and the Kuntres Inyana classes |
| `/tanya/likkutei-amarim/:n/`, `/tanya/igeres-hateshuva/:n/` | `site:section` | reb-yoel's `site:section`, plus a link to the chapter in the `tanya` collection |
| `/parsha/` | `site:talks` | his 67 Yiddish talks by chumash, then yamim tovim, with the year given where the data states it; a line per chumash linking each parsha's page |
| `/parsha/:parsha/` | `today` (by parsha) | the parsha's maamarim and talk; target of `/farkash/today` (`site.json` `today`) |
| `/weekly/` | `site:weekly` | series 391490085, the 57 HM weekly classes, in the series' order, in ranges of 20, the year on the 13 that state it (the data has no parsha for them; the page says so) |
| `/farbrengens/` | `site:farbrengens` | three farbrengens, one group each (`hm_event`), in the order held (`class_date`) |
| `/about/` | `prose` | **draft, for owner review** |

## Modules

`modules/lib.ts` holds the shared rules, all on fields: a book is a `sec:sefer_hamaamarim:*`
section (or the Melukat work); a maamar is a `piece_sid` (label from `pieces.json`); parts are in
`units[].ord` order, labelled by `part_no`; the place in the year is the earliest `parsha` (its
chumash, subjects' `ord`), else the earliest `cal` day (a named day's month from its parent subject,
its day in that month from the luach), and maamarim on one parsha or day follow the piece's `ord`;
a book's Rebbe is its rows' `rebbe`; "N of M" counts the pieces under the year's section.
`home`, `tanya` and `section` wrap reb-yoel's single-teacher modules; `site:book` and
`site:maamar` reuse reb-yoel's `othersLink` for the `maamarim` collection.

## Content for owner review

- `content/about.{en,he}.md`: a short description written from the data only (no biography).
- The hand-written lines in `site.json` (tagline, "Start here" cards, door subtitles, intros).
