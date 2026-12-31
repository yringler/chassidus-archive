# @tlt/ui — the UI kit (package U1)

The three main sites' identities on Web Awesome 3.16.0 (free tier), the player core and `<tlt-player>`, the interface-language switch, local icons and self-hosted fonts. Spec: [../../docs/build-plan.md](../../docs/build-plan.md) (U1), [../../docs/stack.md](../../docs/stack.md#identities), [../../docs/owner-decisions.md](../../docs/owner-decisions.md) #9.

| Path | What |
|---|---|
| `src/player/core.ts` | `PlayerCore`: drives one `<audio>`, renders nothing. Shared with the explorer and the mini-sites |
| `src/player/store.ts` | `PositionStore`: positions, finished set, speed in `localStorage` |
| `src/player/app.ts`, `app-audio.ts`, `download.ts` | Inside the family app only (`window.TLTFamily.audio`): the core plays through the app's native player (`AppAudio`) and the player gets a `<tlt-download>` button. The core loads `app.ts` with a dynamic import, so it is a separate chunk (`player-app-<hash>.js`, `ms.app-<hash>.js`) that a browser never fetches. `<tlt-download>` is also `@tlt/ui/download` for Explore's player bar |
| `src/player/scrub.ts` | `onScrub()` (`@tlt/ui/scrub`): tells a seek from a scroll that starts on a player's progress bar. Every player's bar goes through it |
| `src/family/contract.ts` | Byte copy of torahlearningtools `apps/family/contract/tlt-family.ts` (the app↔page contract). Copy it over when that file changes; never edit it here |
| `src/player/element.ts` | `<tlt-player>`, the archive's light-DOM shell over the core; `src/player/index.ts` is the bundle entry |
| `src/lang.ts` | the `<head>` language snippet generator, `setUiLang`, `langSwitchHtml` |
| `src/icons.ts` | `registerLocalIcons()` for `<wa-icon>`; the icon names |
| `src/node/build.ts` | Node only (`@tlt/ui/node`): per-site CSS, fonts, icons, player bundle, snippet + CSP hash, `buildUi()` |
| `tokens/<site>.css` | each site's token overrides, in `@layer wa-theme-overrides` |
| `styles/shared.css`, `styles/<site>.css` | the shared layer (language switch, focus ring, `.tlt-card`, the player) and each site's own flourishes, in `@layer tlt` |
| `icons/*.svg` | 30 local icons (24 × 24, stroke `currentColor`) |
| `demo/` | the demo page generator; `npm run build -w @tlt/ui` writes `dist/demo/{archive,explore,home}.html` |
| `test/unit/` | Vitest (happy-dom): core, store, `?t=`, snippet, font strip, CSS, bundle size |
| `test/e2e/` | Playwright (`npm run test:e2e -w @tlt/ui`): the player against a local audio file, contrast, no off-origin request, screenshots into `demo/shots/` |

No dependency beyond those phase 0 installed for this package (`@awesome.me/webawesome`, the two `@fontsource-variable` fonts, `esbuild`, `happy-dom`; Playwright from the root).

## Build output

`buildUi(outDir)` (or `npm run build -w @tlt/ui`, which writes `packages/ui/dist/`, gitignored) produces:

```
css/archive.css  css/explore.css  css/home.css   one stylesheet per site
fonts/*.woff2                                    Frank Ruhl Libre and Rubik, Hebrew + Latin subsets, variable
icons/*.svg
player.js                                        <tlt-player> with the core, ES module
lang.json                                        { snippet, hash }: the inline <head> script and its CSP source
```

A site copies the folder under its assets path (`/assets/ui/…`); the CSS refers to fonts as `../fonts/`. Or call the parts: `siteCss(site, { fontBase })`, `fontFiles()`, `bundlePlayer()`, `iconSvg(name)` (inline SVG for static pages), `langSnippetFromConfig()`.

Each stylesheet is, in order: Web Awesome's `layers.css`, the theme with its palette (the Awesome theme's `fonts.bunny.net` `@import` stripped by `stripRemoteFontImport`, which **throws if the line is not there**), `utilities.css` (explore only), `native.css`, the `@font-face` rules, the token file, `styles/shared.css`, `styles/<site>.css`. Hues the site does not use are removed from the palette and the variant classes. The build fails on any remaining remote `@import` or `url(http…)`.

On a phone (`max-width: 30rem`) the player is one row (play, title and seek, time, a chevron); the chevron is a CSS-only checkbox (`.tlt-p-x`, no script) that shows the skip, previous/next and speed controls on a second row. Explore's player bar uses the same checkbox.

Sizes (measured 2026-12-10, gzip -9): archive CSS 73 KB, **11.5 KB gzip**; home 69 KB, **10.9 KB gzip**; explore (with utilities) 107 KB, **16.5 KB gzip**. `player.js` (core + element) 10.1 KB, **4,092 bytes gzip** before the family-app hook (2026-12-16), about 4,240 after it, 4,548 with the bar that tells a scroll from a seek (2026-12-31), against the 4,608-byte (4.5 KB) budget that `test/unit/build.test.ts` enforces; new player features belong in the core's callers, or in a lazily imported chunk like `app.ts`. Fonts: Frank Ruhl Libre Hebrew 18.7 KB + Latin 44.3 KB, Rubik Hebrew 9.3 KB + Latin 35.3 KB; a file loads only when a glyph in its `unicode-range` is used. The language snippet is about 450 bytes (concept-static.md estimated 300).

## The three identities

`<html>` classes, from `SITE_STYLES`:

| Site | `<html class>` | Look |
|---|---|---|
| archive | `wa-theme-default wa-palette-default wa-brand-indigo wa-neutral-gray shiurim-archive` | a printed sefer: warm paper, ink, Frank Ruhl Libre headings with a double rule, square corners, no shadows, dense, no motion; the player is a ruled strip |
| explore | `wa-theme-awesome wa-palette-bright wa-brand-purple wa-neutral-indigo wa-warning-yellow wa-dark shiurim-explore` | the night sky: dark first (a light scheme with `wa-light`), a starfield and brand glow, Rubik, large radii, translucent blurred panels, a pill-shaped player with a gradient play button |
| home | `wa-theme-default wa-palette-default wa-brand-blue shiurim-home` | calm and large: white, Rubik body with Frank Ruhl Libre headings, 1.125 type and 1.3 space scale, soft-shadowed borderless cards |

Add `wa-dark` or `wa-light` for the scheme. Every pair below passes WCAG AA in all six combinations (checked in a real browser by `test/e2e/demo.pw.ts`): body and quiet text on the three surfaces, links on the default surface, and brand fill with its on-colour.

## Player core

```ts
import { PlayerCore, PositionStore, timeFromUrl, type Track } from '@tlt/ui';

const core = new PlayerCore(audioElement, {
  store: new PositionStore('tlt:'),   // namespace + storage; a mini-site uses e.g. 'tlt:ms:tanya:'
  // saveEvery: 5, doneAt: 0.95, stallMs: 20000, announceAt: 15, back: 15, fwd: 30, mediaSession: true
});
const track: Track = {
  id: row.id,                              // positions are keyed by it
  title: row.title, artist: speakerName, album: className,
  sources: row.play ? [row.play, ...row.alts] : [],   // PlaySource fits AudioFile; [] = link only
  link: row.link,                          // offered when every file fails
  duration: row.duration_s,
  next: { id: '5412', title: 'Part 2', href: '/r/5412' /* or track: {...} to play in place */ },
  prev: null,
};
core.load(track, { start: timeFromUrl() ?? undefined, autoplay: false });
```

| Member | |
|---|---|
| `load(track, { start?, autoplay? })` | sets the source, the saved speed and the start: `start`, else the saved position (unless finished). Saves the previous track's position first. A track with `part: true` saves neither position nor finished mark |
| `play()`, `pause()`, `toggle()` | `play()` resolves either way; a refused autoplay leaves `state` `paused` |
| `seek(s)`, `skip(delta)`, `back()`, `forward()` | a seek before metadata is kept and applied when it arrives |
| `speed` (get/set) | 0.5–3, saved under `<ns>speed` and applied to every later load |
| `time`, `duration`, `state`, `track`, `index` | `duration` falls back to `track.duration`; `index` is the file in use within `sources` |
| `save(force?)`, `destroy()` | saving happens by itself every 5 s, on pause, seek and `pagehide`; `destroy()` removes all listeners |
| `store` | the `PositionStore`: `position(id)`, `setPosition`, `isDone(id)`, `setDone`, `speed()`, `setSpeed` |

`state` is `idle | loading | playing | paused | ended | error`.

Events (`CustomEvent` on the core): `state` (detail: state); `time` ({ time, duration }); `source` ({ index, file }: falling back to an alt, position kept); `fail` ({ track, link }: no file can play, or the track has none); `upcoming` (TrackRef, once, 15 s before the end of a track with `next`: "say so before it does"); `next` / `prev` (TrackRef, cancelable; at the end of a track with `next`, and from the lock-screen buttons, where the detail is `undefined` if there is none); `speed` (number). **The core never navigates or loads another track**: the shell decides.

Storage keys (default namespace): `tlt:pos:<id>` (whole seconds), `tlt:done:<id>` (`1`, set at 95 %, which also clears the position), `tlt:speed`. These are the explorer's keys (concept-interactive.md), so the explorer's Continue shelf can read them. A saved position within 5 s of the end restarts the file.

A file counts as failed on the `<audio>` `error` event (a 404 or an unsupported file) or when a requested play has no data after `stallMs`.

Helpers: `timeFromUrl(search?)` reads `?t=754`, `?t=12:34`, `?t=1:02:03` (null otherwise); `formatTime(s)` gives `m:ss` / `h:mm:ss`.

## `<tlt-player>`

```html
<script type="module" src="/assets/ui/player.js"></script>
<tlt-player data-track='{"id":"5411","title":"…","sources":[{"url":"https://chassidus.torahlearningtools.com/…","src":"r2"}],"link":null,"next":{"id":"5412","title":"…","href":"/r/5412"}}'>
  <audio controls preload="none" src="https://chassidus.torahlearningtools.com/…"></audio>
</tlt-player>
```

With scripts off the `<audio controls>` works. With them, the element hides it and renders play/pause, back 15 s, forward 30 s, a seek bar, elapsed/total time, speed (0.75–2×), previous/next part (shown when the track has them) and a status line (the "Next: …" notice, and "This file is not available from <source>" with a link to the source site). `?t=` applies unless the element has `data-no-url-time`; `data-autoplay` starts at once. Labels follow `html[data-ui]` at upgrade time. Escape the JSON for the attribute (`&#39;` for `'`).

- `el.core` is the `PlayerCore`; `el.load(track, opts)` replaces the track; `el.options` (set before connecting) passes core options.
- Events (bubbling): `tlt-next` / `tlt-prev` (detail: TrackRef, cancelable). Default: play `ref.track` in place if given, else `location.assign(ref.href)`. The archive's `nav.js` cancels it to swap `<main>` instead.
- `data-state` on the element mirrors the core's state; style hooks are the `tlt-p-*` classes in `styles/shared.css`.

A mini-site's `<ms-player>` should do the same: own markup, one `PlayerCore`, its own namespace.

## Interface language

`langSnippet(policy)` makes the inline `<head>` script from `config/site.json` `ui` (no host or domain is written in this package; `langSnippetFromConfig()` reads the file and also returns the CSP hash for `script-src`). Order: `?lang=he|en` (also stored in the cookie), the `tlt_lang` cookie (on the configured domain when the page is under it, host-only elsewhere, e.g. localhost), then `en`. It sets `html[data-ui]`, `lang` and `dir` before first paint.

Chrome strings are written in both languages, `<span class="ui-en">Search</span><span class="ui-he" lang="he">חיפוש</span>`; `styles/shared.css` hides the other set. `langSwitchHtml('lang')` gives the switch (two links to `?lang=he` / `?lang=en`, one visible). The explorer can switch without a reload with `setUiLang(lang, policy)`.

## Icons

`import { registerLocalIcons } from '@tlt/ui/icons'; registerLocalIcons('/assets/ui/icons')` makes Web Awesome's `default` library (and `tlt`) resolve to the local SVGs; unknown names resolve to `info`, so `<wa-icon>` never leaves the origin. Static pages use `iconSvg(name)` at build time. Names: `ICONS` in `src/icons.ts`.

## Demo and checks

```
npm run build -w @tlt/ui        # dist/ and dist/demo/*.html (also a generated test tone)
npm run demo -w @tlt/ui         # build, then serve dist/ on http://localhost:4173/demo/
npm test                        # unit tests
npm run test:e2e -w @tlt/ui     # Playwright (chromium preinstalled): player, contrast, origin, screenshots
```

The demo pages render the same markup (heading, text, table, form controls, buttons, cards, Web Awesome components with local icons, the player) per identity; `?lang=he` and `?scheme=dark|light` switch. Screenshots go to `demo/shots/<site>-<ltr|rtl>-<light|dark>.png` (gitignored).

## Not done

- The archive's on-demand component bundle (drawer, dialog, select) belongs to A3; the demo bundles a few components only to show the tokens and icons reach them.
- No Hebrew translation of Web Awesome's own component strings is registered (`dist/translations/he.js` exists; the explorer should import it).
- `wa-theme-dimension` is not used; spacing and radius come from the scales in the token files.
- `styles/shared.css` fixes one Web Awesome 3.16.0 RTL bug (the native `<select>` caret stays on the right); others may turn up in components the demo does not use.
- On a phone the player wraps to two or three rows; the explorer's bar layout is X1's to refine.
