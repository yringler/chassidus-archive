# maamarim: one maamar, every class on it

Mini-site package MS5. Spec: [../../../docs/minisites/maamarim.md](../../../docs/minisites/maamarim.md). Build with `npm run build:mini -- --site maamarim` from `sites/`.

## Pages

| Route | Module | What |
|---|---|---|
| `/maamarim/` | `site:home` | search-as-you-type over every ד"ה (in the page, filtered by the framework's title filter: no request), doors, this week's and the coming occasion's maamarim (loaded from `/week/:parsha/` through `today.json`), the "most taught" shelf |
| `/maamarim/m/<key>/` | `site:piece` | one maamar: catalogue-card header; the Rebbe's recording with its date and links to `kol-rabbeinu`; teachers as columns (four across, tabs on a phone); `dibur_only` rows under "Year not confirmed"; other maamarim with the same ד"ה |
| `/maamarim/rebbe/`, `/rebbe/<rebbe>/` | `site:rebbe` | the seven Rebbeim in order; one Rebbe's maamarim on a year axis, undated ones by sefer |
| `/maamarim/sefer/`, `/sefer/<work>/` | `site:sefer` | sefarim that own maamarim; one sefer by section (parshiyos in Torah order) |
| `/maamarim/alef-beis/` | `site:alefbeis` | every ד"ה by first letter, three pages |
| `/maamarim/most-taught/` | `site:most` | the 168 maamarim with three or more voices, as a table, three pages |
| `/maamarim/week/<parsha>/` | `site:week` | the target of `/maamarim/today` and the home page's week box |
| `/maamarim/about/` | `prose` | |

`<key>` is the first 10 hex digits of `sha256(piece_sid)` (unique over the 1,154). Other sites can link to a maamar with the same formula.

## Selection

The spec's selection is `piece_sid` set and not `piece:none:…`. The select DSL has no prefix match on scalar columns, so `site.json` selects `not eq piece_sid null` (9,363 rows) and the modules (`modules/lib.ts`, `pieces()`) drop the `piece:none` rows. Every page and every count on a page uses the remaining **7,727 recordings, 5,658 h, 1,154 maamarim, 81 teachers**, the spec's [V] numbers. The build's printed selection and the registry card still say 9,363 / 6,174 h until `REQUESTS.md` (MS5, select) is resolved; then `select` becomes `{"all": [{"not": {"eq": ["piece_sid", null]}}, {"not": {"eq": ["piece_sid", "piece:none:*"]}}]}` or similar.

## Draft content, for owner review

- `content/about.en.md`, `content/about.he.md`: **draft, for owner review**.
- The site's bilingual chrome strings in `modules/lib.ts` (`S`), the tagline in `site.json` and the "Year not confirmed" wording: **draft, for owner review**.

## Notes

- Sefer sections: the data's section `ord` is alphabetical, so `site:sefer` orders parsha-named sections by the parsha order and puts the rest after them. A maamar whose rows carry only a book-level section (`sefer_bereishis`) is placed by its rows' `parsha` column.
- The coming occasion on a week page is the first date within eight weeks that at least three maamarim here are tied to (the luach's `next_occ` counts occasions with no maamar).
- The Rebbe's recordings link to `/kol-rabbeinu/day/<MM-DD>/` and `/kol-rabbeinu/year/<yyyy>/` (both in kol-rabbeinu.md's route table), not to the farbrengen page, whose key format was not settled when this was built. `test/outbound.json` lists them for MF3.
- The home page carries 1,037 ד"ה lines (same-label maamarim share a line, one link per year) and weighs about 129 KB; a much larger data set would need the list split.
