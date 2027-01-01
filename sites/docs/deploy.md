# Deploying the four sites and the texts

The exact steps for the first deploy, by hand or from GitHub Actions, then the DNS notes, a smoke test and how to roll back. Nothing in this repository has been deployed; every command below that changes Cloudflare is marked **(changes Cloudflare)**. Names and hosts come from `config/site.json`; Cloudflare facts were read from developers.cloudflare.com and from Wrangler 4.173.0 (the pinned version, `node_modules/wrangler`) on 2026-12-10.

| Worker | Folder (run Wrangler here) | Host, attached as a Custom Domain | Serves | Script |
|---|---|---|---|---|
| `shiurim-archive` | `apps/archive/` | `archive.shiurim.torahlearningtools.com` | `dist/archive/` (90,370 files, 2026-12-24) | none |
| `shiurim-search` | `apps/search/` | `search.shiurim.torahlearningtools.com` | no files: a script, a Vectorize index and a ledger ([../apps/search/README.md](../apps/search/README.md)); its own job, [below](#search) | `OPENROUTER_API_KEY`, `ANTHROPIC_API_KEY` |
| `shiurim-explore` | `apps/explore/` | `explore.shiurim.torahlearningtools.com` | `dist/explore/` (153) | none |
| `shiurim-collections` | `minisites/` | `collections.shiurim.torahlearningtools.com` | `dist/mini/` (9,046) | `src/worker.ts` (`/today` redirects, redirects for removed pages, themed 404s) |
| `shiurim-home` | `apps/home/` | `shiurim.torahlearningtools.com` | `dist/home/` (57) | none |
| `shiurim-app-data` | `packages/app-data/` | `app-data.shiurim.torahlearningtools.com` | `dist/app/` (315; what the phone app downloads; [../packages/app-data/README.md](../packages/app-data/README.md)). A push to `staging` deploys `shiurim-app-data-staging` at `app-data-staging.shiurim…` | none |
| `shiurim-texts` | `apps/texts/` | `texts.shiurim.torahlearningtools.com` | `dist/texts/` (273; JSON that pages load, no pages; [../apps/texts/README.md](../apps/texts/README.md)) | none |

`apps/archive/wrangler.jsonc` and `minisites/wrangler.jsonc` are committed; `apps/explore/wrangler.jsonc` and `apps/home/wrangler.json` are written by `build:explore` and `build:home` from `config/site.json` (gitignored), so **always build before deploying**. `npm run check:deploy` confirms that each config names the right Worker, attaches its host as a Custom Domain and points at a built folder under the file limits.

## Before the first deploy

1. **The account.** The Cloudflare account that holds the `torahlearningtools.com` zone, on **Workers Paid** (owner decision 8: the archive's 90,370 files are over the Free plan's 20,000, and under 10,000 short of the Paid plan's 100,000). The zone must be active on Cloudflare (its nameservers point there), because a Workers Custom Domain can only be attached in a zone of the same account.
2. **The five hostnames must be free.** In the zone's DNS, there must be no record named `shiurim`, `texts.shiurim`, `archive.shiurim`, `explore.shiurim` or `collections.shiurim`. Wrangler creates the record for each Custom Domain itself and stops with an error if a record (A, AAAA or CNAME) of that name already exists; delete it first. Leave the apex, `www` and `chassidus.` (the R2 audio host) alone.
3. **Node 22 and the tools**, in `sites/`: `npm ci`. Wrangler is a pinned dev dependency, so every command is `npx wrangler …` from the folder in the table.
4. **Sign in**, one of:
   - **Interactive:** `npx wrangler login` opens a browser to authorise Wrangler for your account (OAuth). Then `npx wrangler whoami` shows the account; if you belong to several, set `CLOUDFLARE_ACCOUNT_ID` to the right one.
   - **API token** (headless machines and CI): in the dashboard, *My Profile → API Tokens → Create Token*, template **Edit Cloudflare Workers**, with *Account Resources* = this account and *Zone Resources* = `torahlearningtools.com` only. Then `export CLOUDFLARE_API_TOKEN=…` and `export CLOUDFLARE_ACCOUNT_ID=…` (the account id is on the zone's overview page). **[G]** The template's zone permissions (Workers Routes edit) are what Custom Domains need; if attaching a domain is refused with a permissions error, add *Zone → DNS → Edit* for the zone.

## First deploy, in order

From `sites/`:

```sh
npm ci
npm run build                 # about 40 s: data, archive, explore, collections, home
npm test                      # Vitest, about 30 s
npm run check:links           # cross-site links, 0 broken
npm run check:deploy          # names, Custom Domain hosts, dist/ folders, file limits
npm run check:mini            # file counts, /today through wrangler dev (local), contact sheet

# Dry runs: read the config and the assets, upload nothing.
(cd apps/archive && npx wrangler deploy --dry-run)
(cd apps/explore && npx wrangler deploy --dry-run)
(cd minisites    && npx wrangler deploy --dry-run)
(cd apps/home    && npx wrangler deploy --dry-run)
```

Each dry run ends with `--dry-run: exiting now.` Wrangler's "Read N files" line counts folders as well as files (52,325 for the archive, 17,646 for the collection); the uploaded and limit-checked number is the file count above.

Then deploy, the archive first (every other site links into it) and the landing page last (it links to the other three) **(changes Cloudflare)**:

```sh
(cd apps/archive && npx wrangler deploy --message "first deploy")   # uploads ~90,000 files; the slow one
(cd apps/explore && npx wrangler deploy --message "first deploy")
(cd minisites    && npx wrangler deploy --message "first deploy")
(cd apps/home    && npx wrangler deploy --message "first deploy")
```

Each command uploads the assets that changed (all of them the first time), creates a new version, makes it the live deployment and attaches the Custom Domain from the config, printing the host at the end. **[E]** The archive's first upload takes the longest (about 1 GB of HTML in 90,000 files); later deploys upload only the files whose hash changed. If a command stops on a DNS conflict, delete the record named in the message (step 2 above) and run it again: a rerun with nothing changed uploads nothing.

### Deploying from GitHub Actions

`.github/workflows/sites.yml` builds and tests on every push and PR that touches `sites/` or a project's `data/`; its six `deploy` jobs (`deploy archive`, `explore`, `mini`, `home`, `texts`, `app`) then deploy the Workers whose built files changed ([below](#changed)), **on a push to `main`** or **on a manual run** (*Actions → sites → Run workflow*, branch `main`; tick *force* to deploy all six whatever changed). A manual run only appears once the workflow is on `main`. The `preview` job (a Worker version with a preview URL per PR) stays commented out.

This is also a way to do the **first** deploy without a local machine: add the secrets, then merge to `main` (or run the workflow by hand). It cannot be done from a Claude cloud session: that session's proxy replaces the `Authorization` header on every call to `api.cloudflare.com`, including the asset upload, which must carry the short-lived upload token Wrangler gets from the upload session; Cloudflare answers 401 (tried 2026-12-10, nothing was created).

One-time setup:

1. **API token.** Cloudflare dashboard → *My Profile → API Tokens → Create Token* → template **Edit Cloudflare Workers**. *Account Resources*: this account. *Zone Resources*: `torahlearningtools.com` only. Add the permission **Zone → DNS → Edit** (attaching a Custom Domain creates its DNS record). Copy the token.
2. **Repository secrets** (*Settings → Secrets and variables → Actions → New repository secret*):
   - `CLOUDFLARE_API_TOKEN`: the token.
   - `CLOUDFLARE_ACCOUNT_ID`: `e322efb12ac128e7a8205351af2aea08`.
   - `ANNOTATIONS_DEPLOY_KEY`: the private half of the deploy key that reads the class notes' repository ([../../annotations/docs/runbook.md](../../annotations/docs/runbook.md#publish)). Without it `main` fails in the job `notes`.
   The job's first step fails with a clear message if one is missing.
3. **Optional approval gate.** The deploy jobs use the environment `production`, which GitHub creates on the first run. To require a click before each deploy, add yourself as a required reviewer under *Settings → Environments → production* (one approval can cover the six jobs).

A data refresh committed under `../unified/data` and the others then redeploys all four sites with no code change (each publishes the data's build id in at least one file). The sites deploy at the same time and independently: one that fails leaves the others alone, and the run ends red; rerun its job (*Re-run failed jobs*, within the 3 days the built files are kept) or roll back as below. For a minute one site may link to a page another has not published yet. The texts were deployed before the first page that loads from them; since then a page whose text is newer than what is served says that the text did not load, until the texts' job is done. A newer push to `main` that starts this workflow cancels the older run, even in the middle of its deploy; the newer run then builds everything and deploys what differs from what is live. If the newer run fails its checks, the sites stay as the cancelled one left them until a run passes.

<a id="search"></a>
### Search by meaning and answers

The job `search` of `sites.yml` makes the index if it is not there, deploys `apps/search`, then brings the index up to the class notes. New notes start a deploy of their own at night ([annotations runbook](../../annotations/docs/runbook.md#publish)). It runs with the other deploys. Until its secrets are set it does nothing and says so in a warning, and the sites search by words. Before the first run:

1. **The shared sign-in** (`tlt-accounts`, in `yringler/torahlearningtools`) is deployed in the same Cloudflare account. The Worker is bound to it, and Cloudflare refuses the deploy while it isn't there.
2. **The API token** gets one more permission: *Account → Vectorize → Edit*.
3. **`OPENROUTER_API_KEY`** (repository secret): a key of its own at openrouter.ai with a monthly limit of **$5**. The first run embeds all 55,932 sections, about $3; after that a month costs cents.
4. **`ANTHROPIC_API_KEY`** (repository secret): in the Claude Console, a workspace of its own with a monthly spend limit a little above `MONTH_USD` in `apps/search/wrangler.jsonc` (**$110** for $100), and a key in it. Without this secret, search by meaning works and there are no answers. Nor are there any until `ANSWERS` in `apps/search/wrangler.jsonc` is `on` ([../apps/search/README.md](../apps/search/README.md#answers)).

The Worker has a second address, `mcp.shiurim.torahlearningtools.com`, for the MCP server that people connect to their own AI ([../apps/search/README.md](../apps/search/README.md#mcp)). Wrangler makes it at the deploy, like the others. After the first deploy: open it in a browser (it leads to `/ai` on the home site), then add it to Claude as that page says and ask something.

<a id="changed"></a>
### Which sites are deployed

Decided from the built files, not from the paths a commit touched, because the sites share packages and data. `npm run deploy:changed -- --site <site>` ([../test/deploy-changed.ts](../test/deploy-changed.ts), tests beside it):

- It makes one hash of everything a deploy publishes: every file of `dist/<site>` (`_headers` included), the Wrangler config, the bundled Worker script (collections) and Wrangler's version.
- Each deploy publishes `/deploy.json` on its own host: that hash, the workflow run and attempt, and the commit. It is part of the same Worker version as the files, so it always speaks for what is being served, also after a rollback.
- A site is **skipped** only when the live `/deploy.json` has the same hash **and** GitHub says the job that published it succeeded (Wrangler can still fail after the files are live, when it attaches the domain). An older run started again is also skipped when a later run's job for that site succeeded, or when the live files are from a later run.
- **Any doubt deploys:** no `/deploy.json` (also after a deploy by hand), an answer that is not one, no answer, a failed, cancelled or unfinished earlier job, GitHub not answering. A deploy with nothing changed uploads nothing, so a wrong "deploy" costs a few minutes and no more.
- The reason is in the run's summary. To deploy regardless, run the workflow by hand with *force*; do that too after changing a Worker in the Cloudflare dashboard, which this can't see.

<a id="uploads"></a>
### Keeping uploads small

Wrangler uploads the files whose content Cloudflare does not have yet. So nothing that changes with every build may be in many pages: no build id, commit, date or time. Until 2026-12-24 every archive page's footer printed the data build id, and each deploy uploaded about 85,700 of the archive's 86,400 files. The id is now in `/data/v1/manifest.json` (`build`), and on two archive pages: `/about/data` shows it, and `/search` passes it to the script that reads explore's class notes, which are cached by it. `apps/archive/src/build/test/build-id.test.ts` fails if another page gets it.

Measured by building twice (2026-12-24, without the class notes):

| Change between the builds | Archive files that differ, before | After |
|---|---|---|
| none | not measured | 0 |
| one recording's title | 85,502 | 23 |
| one recording removed | not measured | 494, of which 409 data files (rows are numbered by position, so later rows move) |

A change to the archive's shared code still uploads every page once: the names of its stylesheet and scripts carry a hash of their content, and every page links them.

<a id="downloader-files"></a>
## The downloader files (`/download`)

The home site's `/download` page features the desktop downloader ([../../downloader/](../../downloader/README.md)). Its files are not in any Worker: `.github/workflows/downloader-site.yml` copies each GitHub release into the R2 bucket **`chassidus`** under `downloader/`, and the page links them on the audio host:

| R2 key (bucket `chassidus`) | Public URL |
|---|---|
| `downloader/latest/chassidus-downloader-windows.exe` (and `-windows-arm.exe`, `-mac-applesilicon.zip`, `-mac-intel.zip`, `-linux.zip`) | `https://chassidus.torahlearningtools.com/downloader/latest/<same>` |
| `downloader/latest/sha256sums.txt` | `…/downloader/latest/sha256sums.txt` |
| `downloader/latest.json` (written last: `{version, released, tag, files: [{name, path, size, sha256}]}`) | `…/downloader/latest.json` |

Every object carries its `Content-Type`, `Content-Disposition: attachment; filename="<release asset name>"` (so the saved file keeps its capitalised name) and `Cache-Control: no-cache` (the keys are replaced in place on each release, so no cache may keep an old copy).

**Why the audio host.** The point is a torahlearningtools.com address, because github.com is blocked on many filtered connections. `chassidus.torahlearningtools.com` is already the public custom domain of the bucket that holds the Gurari and Baras audio (`drive-sync`, `gurari/sync.json`), so this needs no DNS record, no Worker script, no R2 binding and no change to any Worker name, route or Custom Domain (`check:deploy` is unchanged): only an upload key and a CORS rule. The other option, a script on `shiurim-home` with an R2 binding serving `/files/downloader/*` (as emunas does), would turn a static-assets Worker into a scripted one and give the Workers deploy token R2 rights, for nothing a visitor would notice. A separate bucket with its own host (say `downloads.torahlearningtools.com`) would keep the upload key away from the audio, but needs a new bucket, a new custom domain and its DNS; the cost of sharing is that an R2 token is scoped to a whole bucket, not a prefix, so the upload key could in principle write `gurari/` and `baras/`. The workflow writes only `downloader/` (`scripts/downloader-manifest.ts` refuses any other key), the key is used by that one workflow, and drive-sync never writes outside its own prefixes, so the two never touch.

**How a release gets there.** `downloader-release.yml` (tag `downloader-v<x.y.z>`) builds the five files and `SHA256SUMS.txt`, creates the GitHub Release, then calls `downloader-site.yml`, which downloads the release's assets with `gh release download`, checks them with `sha256sum --check` and `apps/home/scripts/downloader-manifest.ts` (exactly the five names the page links, each listed in the sums file with its own hash, nothing else), uploads the five files and the sums file with `aws s3api put-object` against the R2 S3 endpoint, then `latest.json`, and finally HEADs each public URL (a non-200 is a warning in the run). It never deploys a Worker. Until the first upload the page's links answer 404.

### One-time setup (the owner)

1. **An R2 API token for the upload only.** Cloudflare dashboard → *R2 Object Storage → Manage API tokens* (*API Tokens* on the R2 overview) → *Create Account API token* (or *User API token*). Name it `github downloader-site`. *Permissions*: **Object Read & Write**. *Specify bucket(s)*: **Apply to specific buckets only → `chassidus`**. TTL: forever (or a date you will remember to renew). Create, then copy the **Access Key ID** and **Secret Access Key** (shown once). Do not reuse the drive-sync key or the Workers deploy token.
2. **GitHub secrets** (*Settings → Secrets and variables → Actions*; repository secrets, or secrets of the environment `production`, which the job uses):
   - `DOWNLOADER_R2_ACCESS_KEY_ID`: the Access Key ID.
   - `DOWNLOADER_R2_SECRET_ACCESS_KEY`: the Secret Access Key.
   - `CLOUDFLARE_ACCOUNT_ID`: already set for the Workers deploy (`e322efb12ac128e7a8205351af2aea08`); the job builds the endpoint `https://<account id>.r2.cloudflarestorage.com` from it.
   The job's first step stops with a clear message if any is missing. If `production` has required reviewers, each upload waits for an approval like a deploy does.
3. **CORS on the bucket**, so the page's script may read `latest.json` (the version, date and sizes; the links work without it). *R2 → `chassidus` → Settings → CORS policy → Add CORS policy*, and add this rule to any that are there:
   ```json
   [{ "AllowedOrigins": ["https://shiurim.torahlearningtools.com"], "AllowedMethods": ["GET", "HEAD"], "MaxAgeSeconds": 3600 }]
   ```
   Audio playback needs no CORS, so this changes nothing for the sites. The home site's CSP already allows `connect-src https://chassidus.torahlearningtools.com`.
4. **Caching.** Nothing to do unless the zone has a Cache Rule for `chassidus.torahlearningtools.com` that ignores the origin's `Cache-Control` (an *Edge TTL* override): then add an exception for the path `/downloader/*`, or purge `https://chassidus.torahlearningtools.com/downloader/*` after each release.
5. **No DNS or Worker change**: `chassidus.` is already the bucket's custom domain.
6. **Put the current release on the site (backfill).** Once both workflows are on `main`: *Actions → archive-downloader-site → Run workflow*, branch `main`, tag the latest existing release (for example `downloader-v1.0.0`). If there is no release yet, run *archive-downloader-release* with a new tag instead; its `site` job does the upload. From then on every release uploads itself.
7. **Check:**
   ```sh
   curl -sI https://chassidus.torahlearningtools.com/downloader/latest.json        # 200, cache-control: no-cache
   curl -s  https://chassidus.torahlearningtools.com/downloader/latest.json        # the version and five files
   curl -sI -H 'Origin: https://shiurim.torahlearningtools.com' \
     https://chassidus.torahlearningtools.com/downloader/latest.json | grep -i access-control-allow-origin
   ```
   Then open `https://shiurim.torahlearningtools.com/download`: the version line and the sizes appear under the buttons.

To take a release back, rerun `archive-downloader-site` with the previous tag: it replaces the files and `latest.json`.

## DNS and certificates for the nested names

- The project's hosts sit one level below `shiurim.torahlearningtools.com` (owner decision 7). Cloudflare's free Universal certificate covers the apex and **one** level (`*.torahlearningtools.com`), so it covers `shiurim.` but not `archive.shiurim.`. That is why every host is a **Workers Custom Domain** (`"custom_domain": true` in each config), not a Route over a DNS record: a Custom Domain gets its own edge certificate for the exact name, nested names included, at no cost.
- Do **not** create the DNS records by hand, and do not add a wildcard `*.shiurim` record: `wrangler deploy` creates one record per Custom Domain (shown in the DNS table as type *Worker*, read-only) and asks for the certificate. **[E]** The certificate is usually active within a few minutes; until then the host answers with a TLS error.
- `shiurim.torahlearningtools.com` is itself a Custom Domain (the landing page). The language cookie `tlt_lang` is set on `Domain=.shiurim.torahlearningtools.com`, so it reaches the four hosts and none of the domain's other projects.
- The zone's SSL/TLS mode and "Always Use HTTPS" apply to these hosts as to the rest of the zone; nothing else is needed. The R2 host `chassidus.torahlearningtools.com` is unchanged; the sites' CSP allows audio from it and from the HM and otzer hosts.

<a id="workersdev"></a>
### The `workers.dev` addresses

Wrangler 4.173 turns the `workers.dev` address off by default when a config has routes (`getSubdomainValues` in `wrangler-dist/cli.js`). `apps/archive/wrangler.jsonc` sets `"workers_dev": true` and `"preview_urls": true`, so the archive also answers at `shiurim-archive.<account subdomain>.workers.dev`; the other three do not. Keep that (it is handy for previews) or set both to `false` before the first deploy; for preview URLs on the other three, add `"preview_urls": true` to their configs (explore's and home's are written by their build scripts).

## Smoke test after a deploy

On a phone and a desktop, in English and with `?lang=he`:

- [ ] `https://shiurim.torahlearningtools.com/` loads with a valid certificate (`curl -sI` shows `HTTP/2 200`); the featured collection cards, the calendar card and the links to the archive, explore and collections work; `/about` loads; `/download` loads, its Windows and Mac buttons download the files from `chassidus.torahlearningtools.com` (after the [first upload](#downloader-files)) and the version line shows; `/nope` shows the 404 page with status 404.
- [ ] `https://archive.shiurim.torahlearningtools.com/` loads; `/r/5411` loads and plays; `/r/5411/` redirects (307) to `/r/5411`; a class page (`/c/1003412`), a speaker page (`/speakers/8-reb-yoel-kahn`) and `/seforim` load; search finds "תניא"; `/nope` is the archive's 404 with status 404.
- [ ] `https://explore.shiurim.torahlearningtools.com/` shows Today; a hard reload of `/seforim/tanya` and of `/browse?work=tanya/likkutei_amarim&language=yi` opens the same view; the Seforim map shows Tanya 5,540 recordings; "Open page" goes to the archive.
- [ ] `https://collections.shiurim.torahlearningtools.com/` lists eighteen cards in six groups; `/tanya` redirects to `/tanya/`; `/today` redirects (302) to today's `/yomi/d/<MM-DD>/`; `/parsha/today?il=1` and `?il=0` differ in a week when Israel reads ahead; `/tanya/nope` is the Tanya site's own 404.
- [ ] Choosing Hebrew on one site carries to the other three (the `tlt_lang` cookie); `?lang=en` switches back.
- [ ] Audio: a gurari or baras recording plays from `chassidus.torahlearningtools.com`; an HM and an otzer recording play (policy `play`) or show "listen on the source site" (policy `link`); seeking works.
- [ ] Headers: `curl -sI https://archive.shiurim.torahlearningtools.com/assets/…` shows `Cache-Control: public, max-age=31536000, immutable`; HTML pages carry `Content-Security-Policy`, `X-Content-Type-Options: nosniff` and `Referrer-Policy`; `/data/v1/manifest.json` on the archive has `Access-Control-Allow-Origin: *`.
- [ ] In the dashboard (*Workers & Pages → each Worker → Settings → Domains & Routes*) each Worker shows exactly its one Custom Domain.

## Rolling back

Every deploy is a Worker **version** holding the script and the asset manifest, so rolling back restores the old files too; the four Workers roll back independently, and their URLs do not change between builds, so rolling back one leaves the links of the others intact.

```sh
cd apps/archive                    # or apps/explore, minisites, apps/home
npx wrangler deployments list      # the recent deployments, newest first, with version ids
npx wrangler versions list         # every version, with the --message given at deploy time
npx wrangler rollback <version-id> --message "why"    # (changes Cloudflare) takes effect at once
npx wrangler rollback                                   # no id: back to the previous version, after a prompt
```

- From CI: revert the commit on `main`; the `deploy` jobs redeploy the previous state. For a quick fix, roll back by hand first, then revert.
- After the **first** deploy there is no earlier version. To take a site off the air, remove its Custom Domain (*Settings → Domains & Routes*, or delete the route from the config and deploy again), which removes its DNS record and leaves the Worker in place. `npx wrangler delete` removes the Worker itself and cannot be undone; it is not needed for a rollback.
- Audio permission withdrawn: set `hm` and/or `otzer` to `link` (or `hide`) in `config/audio-policy.json`, rebuild and deploy all four; no code changes ([checks.md](checks.md#audio-policy-modes) shows that no HM or otzer audio URL is left in any file then).
