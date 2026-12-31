# Landing page (`home`)

One prerendered page (plus `/about` and a 404) that says what this is, sends people to the right site, and shows a few mini-sites. It is the smallest of the four Workers: static assets only, no Worker script, no data fetched at run time.

Markers and path conventions as in [concept-static.md](concept-static.md).

## Who arrives and what they need

| Visitor | Needs | Gets |
|---|---|---|
| Someone who wants to hear a class now | the shortest path to audio | "Today" strip with two links, and the search box |
| Someone who knows what they want | search or browse | the search box (goes to the archive's `/search?q=`), then the two site cards |
| Someone sent a link to "the Chassidus site" | to understand what it is | the one-paragraph description and the numbers |
| A returning visitor | the site they used last | the two cards, always in the same place |

## Page, top to bottom

1. **Header.** Name, the language switch (the same English/Hebrew mechanism as the archive), no menu.
2. **Statement.** One sentence and the numbers, from `dist/data/v1/manifest.json` `counts` at build time: **[V]** 36,017 recordings, about 19,460 hours listed (18,874 unified + 487 + 103; some recordings are listed more than once), 209 speakers, from two public archives and two teachers' collections. Below it, a search box that submits to the archive. The phone app stands beside this text (under the heading on a narrow screen) with its Google Play link (owner, 2026-12-28: prominent on this page). The app card is hidden inside our own apps, where a store link doesn't open (`APP_SNIPPET` in `apps/home/src/build.ts`).
   **"Ask the classes"** (the owner, 2026-12-31) is a band right under the search box, with a button and two questions that open explore's `/ask` ([transcript-features.md](transcript-features.md#ask)). The search box stays the only box on the page, and stays without AI.
3. **Today strip.** Hebrew date and parsha, each linking to the archive's day and parsha pages, and "Open today's wheel" linking to the interactive site. Where a mini-site is a perfect fit, its cell links there instead, through the collection Worker's `/<slug>/today` redirect pinned by the script to the date shown (`?date=`): the parsha to `parsha`, Tanya yomi to `yomi`, Rambam yomi to `rambam`, and the named days under the Hebrew date (Rosh Chodesh, Chanukah …) to `moadim`; the Hebrew date itself stays on the archive's calendar day. A site missing from the registry keeps the archive link (`apps/home/src/model.ts`, `TODAY_MINI`). Rendered without the date; a 1 KB script fills it from `calendar/luach.json` (the one data file this Worker ships a copy of). The Tanya cell names today's portion (`brief`) and opens it (the `yomi` day page, or the archive chapter page's `#ty-<tyid>` entry); under it a second line, its own links like the named days, gives each chapter the portion is part of (`learning.tanya.portion.chapters`, `TodayDay.tc`): "Middle of Chapter 4 · whole chapter: 97 classes" (a second chapter in another part of the book names its part), linked to the archive chapter page, whose head shows the same count (`Subject.total.recordings`). Without `portion` (the fixture, older builds) the line stays hidden.
4. **Two site cards, side by side** (stacked on a phone), each in its own site's colours so the visitor learns the pairing:
   - **The archive**: "Every recording, on its own page. Browse by speaker, sefer, parsha, date." Six links: the archive's six sections. Tagline for whom: fast, printable, works everywhere.
   - **Explore**: "The same recordings as a map: today's learning, a sefer chapter by chapter, a queue that remembers." Four links: Today, Browse, Seforim, Speakers.
5. **Mini-sites.** The slot described below: up to four featured cards, one that follows the calendar, and "All mini-sites".
6. **Teachers' collections.** Two small cards for Rabbi Gurari (669 recordings, 487 h, Yiddish and English) and Rabbi Baras (199 recordings, 103 h, English) **[V]**, linking to the archive's `/teachers/…` pages. These are the recordings hosted by this project itself. A third card (2026-12-14) is Reb Michoel Seligson's mini-site `/seligson/` (its registry entry's counts: **[V]** 1,314 recordings, 265 h): his *Zichronos of the Rebbe* stories (zichronos.app) and his archive classes. The hero line and "Where the recordings come from" name zichronos.app as a source; the sources count comes from `manifest.counts.by_src` (5).
7. **About.** Three short paragraphs: where the recordings come from (HM and otzer, named and linked), what "the same recording" means (2,069 recordings are on both sites **[V]**), and what is not here yet (no transcripts; dates of the classes are unknown).
8. **Footer.** Credits, contact, a link to the open data (`archive…/data/v1/manifest.json`).

## The mini-site slot

The landing page does not know the mini-sites' content. It reads the registry that the mini-site build writes and renders cards from it. [concept-minisites.md](concept-minisites.md) designs the mini-sites and says which to feature; [data-layer.md](data-layer.md#mini-site-contract) lists the registry fields this page uses.

- **Source.** `dist/mini/sites.json`, read by the `home` build (so `home` builds after the mini-site registry step). Nothing is fetched in the browser.
- **Fixed cards.** Entries with a `featured` rank, lowest first, at most four. That document proposes `yomi`, `tanya`, `kol-rabbeinu` and `sippurim`. With fewer featured entries the row shrinks; with none the section is omitted.
- **Calendar card.** One more slot for the entry whose `rotate` rule holds today (that document proposes `moadim` before a yom tov and `parsha` otherwise). Both candidates are prerendered and hidden; the Today script, which already has the luach, reveals one. Without JavaScript the "otherwise" card shows.
- **Card.** The site's name and tagline in the visitor's interface language, its recordings and hours, and its `group` as a small label. The card is drawn in the mini-site's own colours by applying the registry's `card` tokens to the card element, so the row previews five different looks. No thumbnails are fetched: the card is text and tokens. The whole card is one link to `https://<mini host>/<slug>/`.
- **Below the cards.** "All mini-sites (N)", linking to the collection's root index.
- **Checked by the build.** Every featured slug exists in the registry; names and taglines are present in both languages; a tagline over 90 characters fails the build.

## Design

- Web Awesome's CSS only (theme, palette, native styles), with the `home` token set from [stack.md](stack.md#identities): calm, large type, generous space. No Web Awesome components, so no component JavaScript.
- The two site cards are scoped with the archive's and the explorer's token classes, so each previews its site's look.
- Total weight budget: 60 KB compressed for HTML, CSS and script. The page has no images except one Open Graph picture that the page itself does not load.
- Works without JavaScript; the Today strip then shows its two fixed links.
- Open Graph and Twitter card tags with one static image; `WebSite` JSON-LD with a `SearchAction` pointing at the archive's search.

## What it must not become

No catalog, no player, no news feed. If something needs data beyond `manifest.json` counts, the mini-site registry and the luach, it belongs on one of the other three sites.
