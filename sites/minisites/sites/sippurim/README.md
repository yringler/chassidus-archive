# sippurim

Stories of the Baal Shem Tov, the Rebbeim and their chassidim (`docs/minisites/sippurim.md`). Build: `npm run build:mini -- --site sippurim`.

Site-local modules in `modules/`: `home` (the "Tell me a story" hat, the chain, tellers, doors), `about` (one page per person with 3+ stories, the rest on `/about/more/`), `tellers` (index and one page per teller, by HM shelf; a teller over 400 stories outlined by the person the story is about), `stories` (the Rebbe's stories by topic, English, short), `memories` (people's memories: the channel's playlists by number in `site.json`, one page a group). `lib.ts` holds the shared row and grouping helpers: a row with no speaker (the Rebbe's own clips) shows its HM collection, "קול רבינו · סיפורים".

## Draft, for owner review

Hand-made text, drafted from public information:

- The chain's years and one-line notes for the nine Rebbeim (`site.json`, home route `chain`).
- The teller notes (`site.json`, `tellers.notes`) and the home page's button and section texts (`modules/home.ts`, `T`).
- The Memories page: its groups, their titles and texts (`site.json`, `/memories/`).
- `content/about.en.md` and `content/about.he.md`.

Acceptance notes: `test/acceptance.md`.
