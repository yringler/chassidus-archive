# Accounts: is a login worth it, and what to build instead

Plan, 2026-12-13, from four research reports (archive, explore, collections, single-login architecture), with the code claims checked against `sites/`. Nothing here is built. **[V]** = read in the code or vendor docs; **[E]** = judgement or unverified.

**Sections:** [Verdict](#verdict) · [Phase A: no-account work](#phase-a-no-account-work) (A1–A8) · [Phase B: accounts, deferred](#phase-b-accounts-deferred) · [Contradictions between the reports](#contradictions-between-the-reports) · [Open owner decisions](#open-owner-decisions)

## Verdict

**Not now, on any of the three sites.** All three site reports reached that answer on their own. Almost everything a listener wants already works in `localStorage`, or could work there with a little client code: resume, heard marks, a continue shelf, saved items, streaks, catch-up. An account adds only two things: the same state on a second device, and an email address to write to. Neither is worth the first stateful service in a project that is otherwise static files. The sites are not public yet (owner decisions 2 and 6), so there is nobody to sync for. Phase A below closes the real gaps without a login. Phase B is a ready design for one login on the home Worker, to build when the triggers in [Phase B](#when-to-build-it) are met.

| Site | Features considered | Verdict | Why |
|---|---|---|---|
| archive | resume, heard marks on lists, continue shelf, saved list, notes, follow a speaker/series by email, cross-device sync | No account. Build A1–A4 | Resume already works (`tlt:pos:<id>`); heard and position are stored but never shown outside the player. "Follow by email" has nothing to send: no `first_seen` date in the data, and no scheduled recapture |
| explore | sync of queue/positions/done/recent, daily-plan email, series study plan, streaks, saved filters, recommendations, sharing a queue | No account. Sync is the one strong case, later | Queue, Continue and export/import are built. Filters live in the URL. Recommendations are ruled out by the design (no similarity until transcripts exist) |
| collections | daily email (yomi, rambam), catch-up, streaks, course progress sync, bookmarks, new-class alerts, weekly parsha email | No account. Feeds first (A6, A7) | A podcast or calendar feed delivers the day's portion with no address stored. Gurari and baras already ship podcast feeds. Email is worth it only if the owner wants a mailing list of daily learners |

The real gaps, in order: (a) listening state is not shared across the four origins (or between devices); (b) the archive stores heard and position but never displays them; (c) nothing delivers the daily cycles (Tanya Yomi, Rambam) to someone who didn't open the site.

## Phase A: no-account work

Ranked by value for cost. Each package names the files it owns (checked in the code), its acceptance checks and the data fields it keys on. Every key is a stable id from the data (`rid`, `g-<k>`/`b-<k>`, `uid`, `series_id`, `speaker_id`, `sid`), never a title, label or row ordinal. Nothing here adds a Worker script to the archive or explore.

### A1. Shared listening record in `@tlt/ui` (prerequisite)

Today `PositionStore` (`packages/ui/src/player/store.ts`) keeps `pos:<id>`, `done:<id>` and `speed`, with no timestamps. The "recently played" list (`tlt:recent`) is written only by explore's queue (`apps/explore/src/lib/queue.svelte.ts`, `RECENT_KEY`), so the archive player records no history.

- **Do:** add `recent()` / `touch(id)` to `PositionStore`, writing the same `tlt:recent` key and format explore uses (ids, newest first, `RECENT_MAX`), and a last-changed time per id (`at:<id>`, epoch ms), set by `setPosition`/`setDone`. Explore's queue reads and writes recent through the store. The player core (`packages/ui/src/player/core.ts`) calls `touch` on first play.
- **Files:** `packages/ui/src/player/store.ts`, `core.ts`, their tests; `apps/explore/src/lib/queue.svelte.ts`.
- **Accept:** existing keys keep their format (old state still loads); `tlt:recent` is written on the archive; unit tests cover storage that throws on access (privacy mode).
- **Keys on:** recording id. A1's timestamps are what A8 and Phase B merge on.

### A2. Archive heard marks

- **Do:** a small client script that ticks every recording row whose id, or whose canonical copy, is marked done, and shows "n of m heard" on class and series pages. The page build emits `data-rid` on rows, plus `data-c` (the canonical rid) on non-canonical cluster members. Both come from the data, so the script does no parsing of links or titles. `boot.ts` loads it only when the page has `[data-rid]` and `localStorage` holds at least one `tlt:done:` key.
- **Files:** new `apps/archive/src/client/heard.ts`; `apps/archive/src/client/boot.ts`; the row renderer in `apps/archive/src/build/html.ts` / `ui.ts` and the list pages in `apps/archive/src/pages/` (`series.ts`, `unit.ts`, `speakers.ts`, `seforim.ts`, …); `apps/archive/src/build/page.css`; `apps/archive/src/build/strings.ts`.
- **Accept:** with no JS, or with nothing heard, the HTML and the 0.3 KB boot path are unchanged; the script is ≤ 1 KB compressed (concept-static.md budgets); a copy is ticked when its canonical is done (the rule in explore's `continue.ts`); the e2e test in `apps/archive/src/client/e2e` covers a class page.
- **Keys on:** `rid`; cluster canonical (`c` / `canonical_rid`); class `parts` from `units.json` `r`.

### A3. Archive continue shelf

- **Do:** move explore's pure `continueItems` (`apps/explore/src/lib/continue.ts`, no Svelte) into `@tlt/data-client` (`packages/data-client/src/continue.ts`) and have explore import it from there. The archive home gets an empty `[data-continue]` slot, which a lazy script fills from `tlt:recent` (A1). A visitor with no history downloads nothing extra.
- **Files:** `packages/data-client/src/continue.ts` (moved, with its tests); `apps/explore/src/lib/continue.ts` (re-export or delete), `apps/explore/src/lib/index.ts`; `apps/archive/src/pages/home.ts`; new `apps/archive/src/client/continue.ts`; `boot.ts`.
- **Accept:** explore's Continue shelf is unchanged (its tests pass); the archive home shows the same items as explore for the same storage; the shelf links to the class or series page and to the next part.
- **Keys on:** `rid`, index columns `u`, `se`, `c`; `units.json` `r`; `series.json` `r`. **Open:** the shelf needs those columns. Loading `recordings/index.json` (471 KB gzip) on the home page is heavy even when lazy. The alternative is a small per-recording lookup (`id → u, se, c`) written by `packages/data`. That is a reshape of committed fields, which AGENTS.md allows.

### A4. Saved list (archive, then explore)

- **Do:** a "Save" toggle on recording and class pages; key `tlt:saved`, a JSON list of `{kind: 'recording'|'unit'|'series', ref, at}`. One static shell page, `/saved`, is filled by JS and grouped by speaker, then series (the pagination rule: no list past 2 pages; group, don't truncate).
- **Files:** new `packages/ui/src/saved.ts`; `apps/archive/src/pages/recording.ts`, `unit.ts`, `series.ts`; new `apps/archive/src/pages/saved.ts` and `apps/archive/src/client/saved.ts`; `strings.ts`; the page list in `apps/archive/src/build/build.ts`. In explore, a Saved view next to the Queue (`apps/explore/src/shell/QueuePage.svelte`).
- **Accept:** `npm run check:pages` and `npm run check:consumable` pass with a 500-item fixture; export/import includes `tlt:saved`.
- **Keys on:** `rid`, `uid`, `series_id`. **Owner decision:** is "saved" a separate list from explore's queue, or is the queue enough?

### A5. Streak (and catch-up) on yomi

- **Do:** yomi's `/d/:cal/` route uses `site:day` (`minisites/sites/_lib/day.ts`), which wraps the framework `today` module and takes its params, `streak` among them. So the change is `"streak": true` in that route's `params`. The streak itself is already built: `prefs.ts` `initStreak`, with `addDay()` called on `ended` in `player.ts`. Catch-up ("what did I miss") is a follow-on: walk the luach days since a stored start date, and list those whose `learning.tanya.portion.r` has no done id.
- **Files:** `minisites/sites/yomi/site.json` (and `rambam/site.json` if the owner wants it there too); a line in `minisites/sites/yomi/test/acceptance.md`. Catch-up would add a client function in `minisites/framework/client/prefs.ts` and markup in `minisites/framework/modules/today/index.ts`.
- **Accept:** the built day page has `[data-ms-streak]`; after playing a recording to the end, the row shows today ticked.
- **Keys on:** `tlt:ms:yomi:days`; for catch-up, luach `d`, `learning.tanya.portion.r`, `learning.rambam{1,3}.sids`.

### A6. Export/import of progress on every course mini-site

- **Do:** the progress-file box (`progressIoHtml` in `minisites/framework/modules/util.ts`, `exportProgress`/`importProgress` in `framework/client/hooks.ts`) is only on series (`/how/`, `progress_file: true`). Add `"progress_file": true` to the `prose` about route of reb-yoel, gurari, baras and hemshechim. tanya, rambam and yomi have no `prose` route; give them one (`/how/`, like series, with a short content file). 
- **Files:** `minisites/sites/{reb-yoel,gurari,baras,hemshechim,tanya,rambam,yomi}/site.json` and `content/how.md` where added.
- **Accept:** each built site has `[data-ms-io]`; a file exported on one site imports on itself; `npm run outbound:mini -- --check` passes.
- **Keys on:** `tlt:ms:<slug>:done:<id>`, `pos:<id>` (format `tlt-minisite-progress` v1).

### A7. Feeds: daily cycles and series

Feeds are the no-account answer to "remind me" and "tell me when there's more". Each feed reads only committed or built fields. Nothing is parsed from titles.

- **A7a. Calendar (.ics) per daily cycle, static.** A file per cycle (`/yomi/tanya.ics`, `/yomi/rambam1.ics`, `/yomi/rambam3.ics`), written by `ctx.file` in a yomi module. Each holds one all-day event per luach day, titled with the day's portion label, linking to `/yomi/d/<MM-DD>/#card-<key>`, with a stable `UID` `<d>-<key>@collections.shiurim.torahlearningtools.com`. No audio, no hosts' bandwidth, no Worker. A year is about 365 events, roughly 100 KB **[E]**. **Files:** new `minisites/sites/yomi/modules/feeds.ts`, `site.json`. **Keys on:** luach `d`, `cal`, `learning.tanya` (label, `portion.cycle`), `learning.rambam1`/`rambam3` labels. The luach is computed from `@hebcal/learning`, the one build-time exception AGENTS.md allows.
- **A7b. Podcast per daily cycle.** Gives the day's audio in any podcast app. Two blockers, so this needs an owner decision. (1) The day's portion has many classes (`portion.r`). The feed must pick one teacher per cycle and language (for Rambam, by `speaker_id` over the chapter `sids`), and that choice is editorial. (2) Enclosures for HM and otzer audio are hotlinks, and podcast apps download them. Wait for the hosts' permission (owner decision 6). When unblocked, serve `/yomi/feed/<cycle>-<lang>.xml` from the collections Worker: it filters a per-day cards file written by the build to the last N days, the same way it already reads `/<slug>/_/data/today.json` (`minisites/src/worker.ts`). That adds one `run_worker_first` pattern. A static feed would go stale between deploys.
- **A7c. Per-series podcast feeds.** These already exist for gurari and baras: `writeFeed` in `minisites/sites/gurari/modules/lib.ts`, used by gurari's `series.ts`, `home.ts`, `new.ts` and baras's `talks.ts`. They carry R2 enclosures only, with `pubDate` from `drive_modified`. (The reports called these planned; they are built.) Extending them to the unified series (628 in `series.json`): move `writeFeed`/`xml` into a shared node helper (`packages/ui/src/node/`), then write `/series/<id>/feed.xml` from the archive build (`apps/archive/src/pages/series.ts`). That is about 628 files, well under the 100,000-file limit. Course feeds are `itunes:type serial`, with episodes in `series.json` `r` order, so they need no dates. Blocked on owner decision 6, as in A7b.
- **Data-pipeline work, flagged.** A "new recordings" feed (or later an email) needs to know when a recording first appeared. That field does not exist: HM `Last-Modified` is a migration date, and otzer `date` is an upload date (source-comparison.md #7). It belongs in `unified/scripts/` as `first_seen` on `unified/data/recordings/`, documented in `unified/data/README.md`. It also needs a scheduled recapture, because today the catalog is a one-off crawl. Until both exist, no site derives "new" for unified rows. Gurari's `drive_modified` already serves its own "new" feed.

### A8. Cross-site shared listening state without login (spike first)

Archive, explore, collections and home are four origins, so each has its own `localStorage`. The only shared state today is the `tlt_lang` cookie and the `?t=` handover. Three options were raised:

| Option | Gives | Against |
|---|---|---|
| Put the state in a `.shiurim.torahlearningtools.com` cookie | cross-site, no server | 4 KB limit; sent with every request to all four hosts. Not viable |
| Anonymous sync id cookie + a KV/D1 store on the home Worker (explore report) | cross-site; cross-device with a pairing code | It is Phase B's server, database and abuse handling, minus the login: unauthenticated writes, a bearer id lost when cookies are cleared, and personal study data on a server with no account to export or delete it from |
| **Home-origin bridge**: a hidden iframe `https://shiurim.…/bridge` holding the one store, talked to by `postMessage` (archive report) | cross-site, no server, no personal data leaves the device | No cross-device. Depends on browsers treating a same-site iframe's storage as first-party **[E]** |

**Pick the bridge, after a spike.** The four hosts are same-site (`torahlearningtools.com`). Chrome's storage partitioning, Firefox's Total Cookie Protection and Safari's ITP all key on the top-level site, so a same-site iframe should see the same storage as a first-party visit **[E]**. The spike must prove this on iOS Safari, macOS Safari, Firefox (strict) and Chrome, in normal and private windows, and check ITP's 7-day deletion of script-written storage.

- **Design:** each site keeps its own `localStorage` as a synchronous cache, so the player's API stays synchronous. On load and on `visibilitychange`/`pagehide`, it exchanges records `{id, pos, done, at}` with the bridge. The merge is last-write-wins on `at` (A1). The bridge checks `event.origin` against the exact four origins from `config/site.json`. The mini-site namespace `tlt:ms:<slug>:` maps to the shared `rid` records, so a Tanya chapter heard on yomi counts on tanya. Whether to merge the per-site heard sets is an owner decision.
- **Files:** new `apps/home/src/client/bridge.ts` and a `/bridge` page in `apps/home/src/build.ts`; home's `_headers` gets `frame-ancestors` with the four origins for `/bridge` only (today `'none'`). New `packages/ui/src/sync.ts`. CSP `frame-src https://shiurim.torahlearningtools.com` in `apps/archive/src/build/site-files.ts`, `apps/explore/scripts/build.ts` and `minisites/build/cli.ts` (today `frame-src 'self'`). Explore's service worker (`apps/explore/src/sw.ts`) must not cache the bridge.
- **Accept:** a Playwright test on `*.localhost` ports: mark done on the archive, open explore, see it in Continue. No-JS and storage-blocked visitors lose nothing. The bridge page is under 1 KB.
- **Why it matters for Phase B:** if accounts come, the sync client lives in the bridge, the only page that talks to `/api/me`. The other sites then need no CORS and no `connect-src` change at all.

## Phase B: accounts, deferred

### When to build it

Build accounts only when **all** of these hold:

1. The sites are public: the hosts have given playback permission (owner decisions 2 and 6).
2. Phase A has shipped, including A8 (or its spike has failed).
3. There is demand. Either Cloudflare Web Analytics shows returning listeners on more than one device, or listeners ask for sync. Or the owner decides he wants a daily email list for yomi/rambam.

If only (3)'s email half is met, the first scope is **an email-only daily subscription confirmed by magic link** (in practice, an account with one feature). Sync comes later, if asked for.

### Topology

```
archive. / explore. / collections. / home  (static, cached; state client-side)
   │  via the A8 bridge (or fetch credentials:'include')
   ▼
shiurim.torahlearningtools.com  (shiurim-home Worker)
   ├─ /api/auth/*   Better Auth 1.7.30, pinned (magic link; Google later)
   ├─ /api/me/*     user-data API
   ├─ everything else → env.ASSETS (static, free)
   └─ D1 "shiurim-accounts", send_email binding, nightly cron cleanup
```

The session cookie is **host-only on `shiurim.`** and `HttpOnly; Secure; SameSite=Lax`. There is no `crossSubDomainCookies` and no per-site proxy (see [Contradictions](#contradictions-between-the-reports)). Archive and explore stay scriptless. Home gets `main` and `run_worker_first: ['/api/*']`, so its pages stay free asset hits:

```ts
// apps/home/src/build.ts: generated wrangler config (sketch)
assets: { directory, binding: 'ASSETS', html_handling: 'drop-trailing-slash',
          not_found_handling: '404-page', run_worker_first: ['/api/*'] },
d1_databases: [{ binding: 'DB', database_name: 'shiurim-accounts', database_id: SITE.accounts.d1_id, migrations_dir: 'migrations' }],
send_email: [{ name: 'EMAIL' }],
ratelimits: [{ name: 'MAIL_RL', namespace_id: '1001', simple: { limit: 3, period: 60 } }],
triggers: { crons: ['17 3 * * *'] },
```

```ts
// apps/home/src/worker/cors.ts: exact allow-list from config/site.json, never "*" with credentials
const ORIGINS = new Set(Object.values(SITE.sites).flatMap((s) => [s.host, ...s.aliases]).map((h) => `https://${h}`));
export function withCors(req: Request, res: Response) {
  const o = req.headers.get('Origin');
  res.headers.append('Vary', 'Origin');
  if (o && ORIGINS.has(o)) {
    res.headers.set('Access-Control-Allow-Origin', o);
    res.headers.set('Access-Control-Allow-Credentials', 'true');
  }
  return res;
}
```

### Better Auth config (the parts that matter)

```ts
export const auth = betterAuth({
  baseURL: HOME, basePath: '/api/auth', secret: env.BETTER_AUTH_SECRET,
  database: env.DB,                                   // D1 binding, built-in Kysely
  trustedOrigins: [...ORIGINS],                       // also validates callbackURL
  session: { expiresIn: 60 * 60 * 24 * 60, updateAge: 60 * 60 * 24,
             cookieCache: { enabled: true, maxAge: 300, strategy: 'compact' } },
  rateLimit: { enabled: true, storage: 'database',    // memory is per-isolate on Workers
    customRules: { '/sign-in/magic-link': { window: 600, max: 3 }, '/magic-link/verify': { window: 60, max: 10 } } },
  advanced: { ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] }, useSecureCookies: true,
              backgroundTasks: { handler: waitUntil } },
  databaseHooks: { session: { create: { before: async (s) => ({ data: { ...s, ipAddress: null, userAgent: null } }) } } },
  plugins: [magicLink({ expiresIn: 15 * 60, storeToken: 'hashed',
    sendMagicLink: async ({ email, url, metadata }, ctx) => {
      if (!(await env.MAIL_RL.limit({ key: await sha256(email) })).success) return;
      await sendLoginMail(email, confirmUrl(url), metadata?.lang === 'he' ? 'he' : langFromCookie(ctx?.request) ?? 'en');
    } })],
});
```

### Login and redirect flow

1. A "Sign in" link on any site goes to `https://shiurim…/login?return_to=<current URL>`. Explore adds its SPA state at click time.
2. `/login` is a static home page, in Hebrew and English via `tlt_lang`. It accepts `return_to` only if its origin is one of the four (else `/`), then POSTs `{email, callbackURL: returnTo, errorCallbackURL: '/login?return_to=…', metadata: {lang}}` to `/api/auth/sign-in/magic-link`. Better Auth re-validates every callback URL against `trustedOrigins` and rejects `//evil`, backslashes and encoded separators. That is the real open-redirect guard. The page always says "check your email", whether or not the address has an account.
3. The link in the email goes to a static `/login/confirm?token=…&cb=…` page with one button. Mail scanners GET links, and a token works only once, so a bare link would be used up by the scanner. The button calls `/api/auth/magic-link/verify`, which sets the cookie and 302s to `return_to`. An expired or used token goes to `/login` with the address and `return_to` kept.
4. Sign-out: a POST to `/api/auth/sign-out`, or a static `/logout?return_to=`.
5. The email is multipart, RTL-aware for Hebrew, with no images or tracking, from `login@shiurim.torahlearningtools.com`.
6. Google later: one redirect URI, `https://shiurim.torahlearningtools.com/api/auth/callback/google`.

### Data and API

One D1 database, bound only to `shiurim-home`. Better Auth's tables are `user`, `session`, `account`, `verification` and `rateLimit`, generated by `npx auth@latest generate` and committed as `apps/home/migrations/0001_auth.sql`. App tables key only on stable data ids, never on ordinals. The client resolves titles and progress per build; the server stores none of that:

```sql
CREATE TABLE listen_progress (
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  rid TEXT NOT NULL, position_s INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL, PRIMARY KEY (user_id, rid));
CREATE TABLE user_item (
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('recording','unit','series','speaker','subject','collection')),
  ref TEXT NOT NULL, list TEXT NOT NULL DEFAULT 'saved', created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, list, kind, ref));
-- only if the daily email is built:
CREATE TABLE subscription (
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  cycle TEXT NOT NULL,            -- 'tanya' | 'rambam1' | 'rambam3' (luach learning keys)
  lang TEXT, speaker_id TEXT, send_hour INTEGER NOT NULL, tz TEXT NOT NULL, israel INTEGER NOT NULL DEFAULT 0,
  paused_at INTEGER, PRIMARY KEY (user_id, cycle));
```

Store the canonical rid where the data gives one. A `ref` that leaves the data is shown as "no longer in the archive". The API: `GET /api/me`; `GET/PUT/DELETE /api/me/items`; `PUT /api/me/progress/:rid` (batched); `GET /api/me/export`; deletion through Better Auth `deleteUser` with email confirmation, cascading. Merge on sign-in: local records go up, last-write-wins on `updated_at` (A1's `at`). A file import keeps its conservative rules (never unmark, keep a position only where none is), because files carry no timestamps. Handlers that call `auth.api` themselves skip Better Auth's CSRF checks, so the `/api/me` mutators check `Origin ∈ ORIGINS` and require `Content-Type: application/json`.

The daily email, if built, reads a per-day cards file written by the build (the same one A7b needs). The email Worker has no cycle logic of its own and parses nothing.

### Email provider

**Cloudflare Email Service** (`send_email` binding): 3,000 mails a month included on Workers Paid, then $0.35 per 1,000. It needs no API key or third party. It is in Beta, with a daily cap that starts low **[V]**. Keep it behind one function, `sendLoginMail(to, url, lang)`, so moving to Resend (3,000 a month free, but 100 a day) is one file and one secret. Sender domain `shiurim.torahlearningtools.com` needs SPF and DKIM records, and should not touch the apex's mail, which serves unrelated projects. A daily email would also need one-click `List-Unsubscribe`, bounce handling and a pause option.

### Security and privacy

- Exact origin list everywhere, never `*.torahlearningtools.com`: being same-site with every other project on the domain is the risk.
- `/api/*` responses are `Cache-Control: no-store, private`.
- Rate limits per IP (Better Auth, in D1), per address (`MAIL_RL`), and a global daily cap; optionally Turnstile on `/login`.
- Secrets go in `wrangler secret put BETTER_AUTH_SECRET` (later `GOOGLE_CLIENT_SECRET`), with local values in a gitignored `apps/home/.dev.vars`.
- Store an email address and nothing else: no IP or user agent, no analytics. Export and delete are self-service. Add a privacy note on `/about`. Listening history is personal religious-study data, and signing in stays optional forever.

### Deploy and test changes

- `test/deploy-config.ts`: home has `main`, `assets.binding === 'ASSETS'`, `run_worker_first` exactly `['/api/*']`, a `DB` binding and `send_email`; **archive and explore have no `main`**.
- Update `docs/deploy.md` and stack.md ("three of the four have no script").
- CI (`.github/workflows/sites.yml`): run `wrangler d1 migrations apply shiurim-accounts --remote` before home's deploy, and deploy home first. The API token needs D1 Edit.
- One-time setup: `wrangler d1 create`, an `accounts` block in `config/site.json` (`d1_id`, `sender`), and onboarding the sending domain. Run `npx auth check schema` against local D1 before each deploy.
- Tests: Vitest for `return_to` validation, CORS and the bilingual email. Playwright journey: archive → Sign in → `/login` → last link (`DEV_MAIL=1` stores it in D1; a test asserts production sets neither dev variable) → confirm → back signed in → sign out. Include foreign `return_to` cases (`https://evil.example`, `//evil`, `https://shiurim.torahlearningtools.com.evil`).

### Open and unverified items

- The return shape of the `databaseHooks.session.create.before` hook.
- The error code for an expired (not reused) magic-link token. Only `INVALID_TOKEN` is documented.
- The column names the cron deletes on, against the generated schema.
- Whether D1 enforces `ON DELETE CASCADE` by default.
- `@cloudflare/vitest-pool-workers` for the integration tests.
- Whether the API token needs Email Sending permission.
- Email Service Beta caps and deliverability.
- Whether `*.localhost` resolves in every test browser.
- Whether to send mail on Shabbos and Yom Tov, or the day before.

## Contradictions between the reports

- **Cookie scope and transport.** The collections report wanted the session cookie on `Domain=.shiurim.torahlearningtools.com` and a same-origin `/api/*` proxy on the collections Worker, because its CSP is `connect-src 'self'`. The archive and explore reports also put the cookie on the parent domain. The architecture report wanted a host-only cookie plus credentialed CORS, with the home origin added to `connect-src`. **Decision: host-only cookie on `shiurim.`.**
  - The CSP is this repo's own build output (`minisites/build/cli.ts:155`, `apps/explore/scripts/build.ts:91`; the archive has no `connect-src` and falls back to `default-src 'self'` in `apps/archive/src/build/site-files.ts`). Adding one exact origin is not a real loosening.
  - A parent-domain cookie would reach every request to all four hosts, including the collections Worker script. A proxy would give archive and explore scripts, bill their calls, and still need the parent-domain cookie.
  - With the A8 bridge, even the CORS step goes away: only the home page talks to the API.
  - A parent-domain cookie and a service binding become the right answer only if a scripted site needs the session server-side.
- **Sync merge rule.** The explore report said last-write-wins by timestamp; the collections report said "never unmark, keep a position only where none is" (`importProgress`). Both stand, in different places. Live sync uses last-write-wins per id on `at`, which A1 adds. File import keeps the conservative rule, because a file has no per-key times.
- **Progress table.** The collections report keyed progress on `(user_id, site, rid)`; the architecture report on `(user_id, rid)`. **`(user_id, rid)`**: one heard set across sites is the point of shared state. Mini-site namespaces map onto it (A8).
- **Status of the feeds.** Reports described gurari's per-series podcast feeds as planned. They are built (A7c).
- **Yomi streak.** One report said yomi's spec asks for a streak that isn't on. That is right: `site:day` passes `today` params through, so one line in `site.json` turns it on (A5).

## Open owner decisions

1. **Phase B at all:** accept the triggers above, or decide now that a daily email list is wanted.
2. **A4:** a saved list separate from explore's queue, or only the queue?
3. **A5:** streak on rambam too? Build catch-up?
4. **A7b:** which teacher (speaker) per cycle and language for daily podcast feeds.
5. **A7b/A7c:** podcast enclosures of HM and otzer audio, which wait on the hosts' permission (decision 6).
6. **A7, data:** fund `first_seen` and a scheduled recapture in `unified/` if "new recordings" feeds or alerts are wanted.
7. **A8:** merge the mini-sites' per-site heard sets into one shared set.
8. **Analytics:** turn on Cloudflare Web Analytics at launch, to measure the demand trigger.
9. **Docs:** reversing "No accounts" in concept-interactive.md, yomi.md and series.md is an owner decision, and gets a row in owner-decisions.md when made.
