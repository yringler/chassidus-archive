# english — Chassidus in English

Mini-site at `/english/` (spec: `sites/docs/minisites/english.md`, package MS10). Build with
`npm run build:mini -- --site english` from `sites/`; check links and take screenshots with
`node minisites/sites/english/test/check.mjs [--shots]`.

## Hand-made content: draft, for owner review

| File | What | Status |
|---|---|---|
| `start-here.json` | the three start-here paths: ordered recording ids in parts, titles, blurbs, "where next" links | **draft, for owner review** (needs an English-speaking reviewer, build-plan MS10) |
| `glossary.json` | 53 terms, a sentence or two each, used by `/glossary/` and the pop-up words on the home page | **draft, for owner review** |
| `content/about.{en,he}.md` | the About page | draft, for owner review |
| `site.json`, `/farbrengens/` `intro` | what a farbrengen is, two short paragraphs (owner decision 2026-12-22) | **draft, for owner review** |
| `site.json`, `/year/` `intro` | what the Chassidic year adds | **draft, for owner review** |
| `modules/lib.ts` `CATEGORIES` | the plain-English "Teaches: …" labels on teacher cards (computed from the data) | for owner review |

The paths, picked from the data for newcomers (well-known English teachers, complete short runs):

1. **Tanya from the beginning**: R' Yossi Jacobson's series (HM 55898), its first 20 classes: the historical and general overviews, the author's foreword, chapters 1 and 2 (12 h).
2. **A story a day**: 18 stand-alone stories of the Baal Shem Tov and his followers by R' Sholom Ber Wineberg, then R' Shlomo Majeski's life of the Alter Rebbe, parts 1–6 (10 h).
3. **Five-minute ideas**: R' Gershon Avtzon's digests of the Rebbe's sichos: Moshiach 1–8, Chinuch 1–8, Women 1–8 (1.9 h).

## Site-local modules

`home` (welcome, path cards, glossary pop-ups via the HTML `popover` attribute, doors, teachers,
map of sister sites), `start` (a path as a framework `course`), `teacher`/`teachers` (every
teacher, with what he teaches; his Rambam and daily-Tanya classes link to `rambam` and `yomi`
instead of being repeated), `narrow` (a framework `shelf`/`queue` over rows the DSL can't select,
e.g. under ten minutes, plus "More in English" links), `doors`, `glossary`, `year` (months and days; the
`moadim` and `farbrengen` lists in `site.json` name the days with a page on those sites),
`farbrengens` (by day), `unnamed` (`/teachers/not-named/`), and `ownsite.ts`, which counts R' Paltiel's
subjects with his own site's code so that each count is what it opens.
