# niggunim: acceptance (MS8, 2026-12-10, real data in dist/data/v1)

Build: `npm run build:mini -- --site niggunim` → selection **1,399** recordings, 118 h (spec [V] 1,399 / 118 h); 134 pages (~120 [E]); CSS 23.0 KB gzip; 6.2 MB.

## Albums

96 albums: HM leaf categories with 2+ tracks, less category 591 ("Heichal Negina - English", a flat catalogue list of the 332 English-edition tracks that are all also in its sub-collections).

## Duplicate check ([G] in the spec)

The Yiddish- and English-library Heichal Negina trees are two editions of the same collection: matching sub-collections, mostly the same niggunim with lengths a few seconds apart (no shared audio URL). The build pairs sub-collections by best ordered alignment (tracks within 6 s or 4%, at least 40% of the larger), best pairs first: 18 pairs, **230** track pairs (Nikolayev 53, Hisvaadus 27, Chassidim 23 …). On "all", the kinds and the shuffle mix each pair is one row (the English-edition track, the Yiddish file as fallback audio); album pages keep each edition whole and link the other edition. Reb Yoel Kahn's tree aligns weakly with Heichal Negina and is kept apart.

## Spec acceptance

- Shuffle on the home page played three tracks in a row with no interaction (10069, 11225, 8215; test audio).
- Album pages list tracks by leading number (Nichoach Vol 10: 1, 2, 3, 4, 5, 6 … although HM order has 6 before 5). (Pipeline d1-6: HM's track positions now give this order and the track numbers, `UnitRef.pos`; Vol 10 still reads 1, 2, 3 … 8.)
- `/all/`: 1,169 rows over 16 pages, no id twice. (Dec 2026: an outline instead, the 96 albums under their collections linking their album pages with those pages' counts, and the 6 tracks in no album below.)
- Speaker-less rows show their album ("Zalman Goldstein · Non-Stop Chabad"); the 3 tracks outside any album show their HM category.

## Common checks

1. 1,399 = spec. 2. 8,606 internal hrefs, none broken; `outbound.json`. 3. `wa-theme-awesome wa-palette-bright wa-brand-yellow wa-dark`, Karantina + Heebo, Bebas Neue for the Latin display, key #b8860b. Shots: home, album 56354 and kind `farbrengen`, en/he × light/dark. 4. As sippurim. 5. As sippurim. 6. 134 pages, 6.2 MB. 7. As sippurim.

## Not done

Repeat mode and a larger album-showing player need framework player changes (not filed; the theme only enlarges the dock). "dveikus" from the spec's kind list has no HM category, so there is no such kind page.
