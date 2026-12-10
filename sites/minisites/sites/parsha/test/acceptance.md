# parsha: acceptance (MS3, 2026-12-10, real data in dist/data/v1)

Build: `npm run build:mini -- --site parsha` → selection **3,988** recordings, 2,432 h (spec [V]: 3,988 / 2,432 h); 119 pages; CSS 24.4 KB gzip; 10.4 MB.

## Spec acceptance

- **All 54 parsha pages exist and none is empty**: 54 single pages plus 7 joined pages (Vayakhel–Pekudei, Tazria–Metzora, Acharei–Kedoshim, Behar–Bechukosai, Chukas–Balak, Matos–Masei, Nitzavim–Vayelech), every one with rows. Vezos HaBracha says it is read on Simchas Torah.
- **`/parsha/today` for diaspora and Israel in a week they differ** (Worker functions `localParts`/`effectiveDate`/`targetFor` over this site's `today.json`): Wed 16 Jun 2027, New York and Jerusalem → `/parsha/naso/#w2027-06-19`, whose row reads "Outside Israel · Israel reads Behaaloscha". 14 Jul 2027 → `/parsha/chukas-balak/#w2027-07-17` ("Israel reads Balak"). 10 Jun 2027 → `/parsha/yom-tov/#w2027-06-12` (Shavuos; Israel reads Naso). 22 Mar 2028 → `/parsha/vayakhel-pekudei/#w2028-03-25`. 10 Dec 2026 23:30 London → `/parsha/miketz/#w2026-12-12`. The diaspora page is the default for both (lead's decision); see `../README.md`.
- **A maamar taught by three teachers is one block with three names**: `/parsha/beshalach/`, ד"ה "לסוסתי ברכבי פרעה", one block listing its three teachers, its rows inside.
- **The brand colour changes between a Bereishis and a Shemos parsha**: masthead and header rule are rgb(47,111,219) on `/parsha/bereishis/` and rgb(194,69,45) on `/parsha/shemos/` (also Vayikra purple, Bamidbar amber, Devarim green).

## Common checks

1. 3,988 = spec. 2. Every route exists; 2,888 internal hrefs, 0 broken, no duplicate row ids; outbound links in `outbound.json` (505 links to `/maamarim/m/<slug>/` for MF3 to check once `maamarim` is built). 3. `wa-theme-awesome wa-palette-bright wa-brand-blue`, key #2f6fdb plus four chumash scales, Suez One + Assistant; shots in `shots/` (home and Vayakhel–Pekudei, en/he × light/dark). 4. The data's audio policy is `play` everywhere: every row has a play button, a Source and a Details link. 5. Tab reaches Play all, the language chips, the length radios (arrow keys move between them), the maamar blocks (summary) and the rows; text/surface AA passes the build check; Bamidbar's light masthead uses its 4.5:1 tint. 6. 119 pages against ~65 [E] (1.8×, over the 1.5× bound): the 54 parshiyos alone hold about 8 MB of row HTML, and the framework's 150 KB page cap (120 KB of rows) needs about 64 pages for them; with the 7 joined pages that is 106 reading pages. 10.4 MB, under 30 MB. 7. Only `sites/parsha/` changed, plus two lines appended to `REQUESTS.md`.

## Not done

- Length chips are CSS-only: they filter the page shown, and "Play all" still queues rows they hide (REQUESTS.md).
- No per-region `/parsha/today` (REQUESTS.md); Israel visitors land on the diaspora page, which names Israel's reading.
- The home page's "this week" shows page 1 of the week's issue; long issues continue on their own pages.
- Language chip counts are for the page shown, not the whole parsha.

**Headline totals (data d1-3).** The selection now takes gurari and baras files too (duplicates left out): **4,001** recordings, 2,442 h, and every parsha's count equals its `Subject.total` (54 of 54; before, 5 parshiyos were 2–3 short). A single parsha's masthead states that total.

## Pagination (2026-12-10)

No list is past 2 pages (`/chukas-balak/` is two). `/english/` (284) is an outline by chumash since the follow-up to PR #9: Bereishis 62, Shemos 57, Vayikra 53, Bamidbar 55, Devarim 57, each count opening `/english/<chumash>/`, one page of those classes by parsha (sum 284). On `/english/` a band heading's count is the English classes on that parsha; the link to the parsha's page (every class, all languages) is now separate text beside it ("Every class on the parsha"), not the heading with the count. `page_size` params removed.
