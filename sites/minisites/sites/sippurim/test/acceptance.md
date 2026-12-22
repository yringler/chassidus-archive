# sippurim: acceptance (MS8, 2026-12-10, real data in dist/data/v1)

Build: `npm run build:mini -- --site sippurim` → selection **742** recordings, 250 h (spec [V] 742 / 250 h); 45 pages; CSS 23.0 KB gzip; 4.2 MB.

## Spec acceptance

- The chain shows the nine links (80, 19, 149, 21, 70, 42, 64, 109, 74); they sum to 628 and cover 627 distinct recordings, within the 642 that name a person.
- "Tell me a story" with the English chip played story 10378 (`data-l="en"`), one of the 177.
- A numbered series plays in order: Play on "סיפור מבעש״ט - #1" (teller 50) played #1, #2, #3.
- The 161 speaker-less rows show their HM collection, "קול רבינו · סיפורים", in the speaker slot and in the player.

## Common checks

1. 742 = spec. 2. 4,785 internal hrefs, none broken; outbound links in `outbound.json`. 3. `wa-theme-awesome wa-palette-bright wa-brand-orange wa-light`, Fredoka + Varela Round; brand key **#b8531a** (the spec's #c2571a cannot carry white text at 4.5:1; 4.89:1 now). Shots: home and `/about/admur-hazaken/`, plus `/rebbe/`, en/he × light/dark. 4. Policy is `play` everywhere; playback checked with test audio (above). Not rebuilt under `link`: rows come from the framework's renderer, which draws the link-only state. 5. Rows, chips and the big button are native buttons/links; build AA check passes. 6. 45 pages against ~30 [E] (factor 1.5): pages split at the framework's 150 KB cap, about 60 rows a page (Reb Yosef Wineberg's 402 stories take 7). 7. Only `sites/sippurim/`, `sites/niggunim/` and one line in `REQUESTS.md`.

## Not done

"Tell me a story" plays a numbered series right through: the hat holds stand-alone stories and whole series, each series one `data-ms-run` block that the shuffle keeps together in part order. (Pipeline d1-6: a series is the rows of one HM class with the same `title_part.stem`, so English stories told in `Part 1`, `Part 2` … go in whole as well, where a stray `Part 11` used to be picked alone.) Tellers with fewer than 3 stories (2) get a card but no page, to stay inside the page estimate.

## The @chassidus channel (2026-12-22, data build `ecb833bca9a7d81a`)

- 1,069 recordings, 421 h (1,075 less 6 stubs); memories 151; `/about/more/` 286 rows on 2 pages; `/english/` 282 on 2.
- "Tell me a story", pressed 8 times in a browser for each language choice: a different story nearly every time, in the language chosen, all under 40 minutes. `build/test/sippurim.test.ts` checks the whole hat: no memory, nothing of 40 minutes or more.
- "The Rebbe tells" stays 161 (HM clips only).
