# For owner review

Everything across the four sites that a builder wrote by hand and marked "draft, for owner review", gathered from the site READMEs on 2026-12-10, plus the owner's own open items before the sites go public. Each line names the file to read or edit (paths relative to `sites/`). Nothing here blocks a deploy; all of it should be read before the sites are publicised.

## Before the sites are made public

- **Permission from HM and otzer** to play their audio in-page. The committed policy is `play` everywhere (owner decision 6); until permission arrives, `config/audio-policy.json` can be set to `link` for `hm` and `otzer` and the sites rebuilt (checked in [checks.md](checks.md#audio-policy-modes)).
- **The original hosts' consent** for the teacher sites (owner decision 2).
- **The `workers.dev` addresses**: the archive's config turns on `workers_dev` and preview URLs (`shiurim-archive.<account>.workers.dev`); the other three leave it to Wrangler's default. Decide whether those addresses should answer ([deploy.md](deploy.md#workersdev)).

## Teacher biographies and about pages

- `minisites/sites/reb-yoel/content/about.{en,he}.md`: the biography paragraph (1930–2021, chief chozer, mashpia at Tomchei Temimim 770, editor of Sefer HaErchim Chabad), from public information.
- `minisites/sites/gurari/content/about.{en,he}.md`: short bio from the catalog only; also the collection labels and subtitles in `gurari/site.json`, the podcast titles and descriptions, and `gurari/assets/podcast.png`.
- `minisites/sites/baras/content/about.{en,he}.md`: short bio from the catalog only (no first name or biography in the data); also the talk-group labels in `baras/site.json`, the feed titles and `baras/assets/podcast.png`.
- About pages of `english`, `farbrengen`, `geula`, `hemshechim`, `kol-rabbeinu`, `likkutei-torah`, `maamarim`, `moadim`, `niggunim`, `parsha`, `rambam`, `sippurim`: `minisites/sites/<slug>/content/about.{en,he}.md`.

## Orders and lists made by hand

- `minisites/sites/hemshechim/data/order.json`: the order of the maamarim in Samach-Vav (42) and Ayin-Beis (43) and which recordings belong to each; entries marked `uncertain` show a "to check" flag. The open points are listed in `hemshechim/README.md` (between Lech Lecha and Beshalach in 5666, זאת חוקת, אז ישיר, the 5667 maamarim without an occasion, otzer's ויאמר ה' תרס"ז).
- `minisites/sites/likkutei-torah/data/order.json`: parts, sections and maamarim of Torah Or and Likkutei Torah in Chumash order; open points in `likkutei-torah/README.md` (the Pekudei additions, Parshas Zachor, Shoftim, Vezos HaBerachah, the folded Megillah and Shir HaShirim maamarim).
- `minisites/sites/english/start-here.json`: the three start-here paths (needs an English-speaking reviewer); `english/glossary.json` (53 terms); the "Teaches: …" labels (`english/modules/lib.ts`, `CATEGORIES`).
- `minisites/sites/sippurim/site.json`: the chain of the Rebbeim (years and one-line notes) and the teller notes; the home page's button and section texts (`sippurim/modules/home.ts`, `T`).
- `minisites/sites/niggunim/site.json`: collection names and notes, and the sixteen kinds with the HM categories each gathers.

## Names, taglines and interface text

- `minisites/sites/rambam/modules/lib.ts` (`HAL`, `HAL_EN`): the transliterated halachos names and slugs; the tagline.
- `minisites/sites/maamarim/modules/lib.ts` (`S`): the bilingual chrome strings, the tagline in `site.json` and the "Year not confirmed" wording.
- `minisites/sites/moadim`: the English name ("Moadim: the Chassidic Year"), both taglines, the one-line notes on the home page, `/pirkei-avos/` and `/months/`, the band names on occasion pages and the "Start with one" rule.
- `minisites/sites/parsha`: the site name and tagline in `site.json`, the band and chip labels (`T` tables).
- `minisites/sites/geula/site.json` `daily.banners`: the seasonal banner texts.
- `minisites/sites/series/content/how.{en,he}.md` and the Hebrew chrome strings in its modules ("Next up", "Library", the pace sentence).

## Decisions taken by the builders that the owner may want to revisit

- Series order: since pipeline d1-4, HM and otzer series on book sections play in section order (front matter, then chapters ascending), not in upload order ([data-layer.md](data-layer.md), `Series.order`).
- Teacher-file duplicates (3 gurari, 3 baras) are hidden in explore's lists and counts and left out of every headline total; they stay in the data and on their archive pages.
- The four mis-parsed "label" pieces (two "ר' … - Series #1" names under Derech Mitzvosecha, "כמה פרקים", "תניא פרקים א-יז") are no longer drawn on explore's Seforim map; their recordings still count under their work.
