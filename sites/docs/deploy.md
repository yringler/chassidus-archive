# Deploying the four sites

The exact steps for the first deploy, by hand or from GitHub Actions, then the DNS notes, a smoke test and how to roll back. Nothing in this repository has been deployed; every command below that changes Cloudflare is marked **(changes Cloudflare)**. Names and hosts come from `config/site.json`; Cloudflare facts were read from developers.cloudflare.com and from Wrangler 4.173.0 (the pinned version, `node_modules/wrangler`) on 2026-12-10.

| Worker | Folder (run Wrangler here) | Host, attached as a Custom Domain | Serves | Script |
|---|---|---|---|---|
| `shiurim-archive` | `apps/archive/` | `archive.shiurim.torahlearningtools.com` | `dist/archive/` (53,614 files) | none |
| `shiurim-explore` | `apps/explore/` | `explore.shiurim.torahlearningtools.com` | `dist/explore/` (153) | none |
| `shiurim-collections` | `minisites/` | `collections.shiurim.torahlearningtools.com` | `dist/mini/` (9,046) | `src/worker.ts` (`/today` redirects, themed 404s) |
| `shiurim-home` | `apps/home/` | `shiurim.torahlearningtools.com` | `dist/home/` (57) | none |

`apps/archive/wrangler.jsonc` and `minisites/wrangler.jsonc` are committed; `apps/explore/wrangler.jsonc` and `apps/home/wrangler.json` are written by `build:explore` and `build:home` from `config/site.json` (gitignored), so **always build before deploying**. `npm run check:deploy` confirms that each config names the right Worker, attaches its host as a Custom Domain and points at a built folder under the file limits.

## Before the first deploy

1. **The account.** The Cloudflare account that holds the `torahlearningtools.com` zone, on **Workers Paid** (owner decision 8: the archive's 53,614 files are over the Free plan's 20,000). The zone must be active on Cloudflare (its nameservers point there), because a Workers Custom Domain can only be attached in a zone of the same account.
2. **The four hostnames must be free.** In the zone's DNS, there must be no record named `shiurim`, `archive.shiurim`, `explore.shiurim` or `collections.shiurim`. Wrangler creates the record for each Custom Domain itself and stops with an error if a record (A, AAAA or CNAME) of that name already exists; delete it first. Leave the apex, `www` and `chassidus.` (the R2 audio host) alone.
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
(cd apps/archive && npx wrangler deploy --message "first deploy")   # uploads ~52,000 files; the slow one
(cd apps/explore && npx wrangler deploy --message "first deploy")
(cd minisites    && npx wrangler deploy --message "first deploy")
(cd apps/home    && npx wrangler deploy --message "first deploy")
```

Each command uploads the assets that changed (all of them the first time), creates a new version, makes it the live deployment and attaches the Custom Domain from the config, printing the host at the end. **[E]** The archive's first upload takes the longest (about 700 MB in 52,000 files); later deploys upload only the files whose hash changed. If a command stops on a DNS conflict, delete the record named in the message (step 2 above) and run it again: a rerun with nothing changed uploads nothing.

### Deploying from GitHub Actions

`.github/workflows/sites.yml` builds and tests on every push and PR that touches `sites/` or a project's `data/`; its `deploy` job then deploys all four Workers, in the order above, **on a push to `main`** or **on a manual run** (*Actions → sites → Run workflow*, branch `main`). A manual run only appears once the workflow is on `main`. The `preview` job (a Worker version with a preview URL per PR) stays commented out.

This is also a way to do the **first** deploy without a local machine: add the secrets, then merge to `main` (or run the workflow by hand). It cannot be done from a Claude cloud session: that session's proxy replaces the `Authorization` header on every call to `api.cloudflare.com`, including the asset upload, which must carry the short-lived upload token Wrangler gets from the upload session; Cloudflare answers 401 (tried 2026-12-10, nothing was created).

One-time setup:

1. **API token.** Cloudflare dashboard → *My Profile → API Tokens → Create Token* → template **Edit Cloudflare Workers**. *Account Resources*: this account. *Zone Resources*: `torahlearningtools.com` only. Add the permission **Zone → DNS → Edit** (attaching a Custom Domain creates its DNS record). Copy the token.
2. **Repository secrets** (*Settings → Secrets and variables → Actions → New repository secret*):
   - `CLOUDFLARE_API_TOKEN`: the token.
   - `CLOUDFLARE_ACCOUNT_ID`: `e322efb12ac128e7a8205351af2aea08`.
   The job's first step fails with a clear message if either is missing.
3. **Optional approval gate.** The job uses the environment `production`, which GitHub creates on the first run. To require a click before each deploy, add yourself as a required reviewer under *Settings → Environments → production*.

A data refresh committed under `../unified/data` and the others then redeploys all four sites with no code change. A deploy that fails half-way leaves the Workers already deployed on the new version and the rest on the old; rerun the job (unchanged assets are not uploaded again) or roll back as below.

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

- [ ] `https://shiurim.torahlearningtools.com/` loads with a valid certificate (`curl -sI` shows `HTTP/2 200`); the featured collection cards, the calendar card and the links to the archive, explore and collections work; `/about` loads; `/nope` shows the 404 page with status 404.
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

- From CI: revert the commit on `main`; the `deploy` job (once enabled) redeploys the previous state. For a quick fix, roll back by hand first, then revert.
- After the **first** deploy there is no earlier version. To take a site off the air, remove its Custom Domain (*Settings → Domains & Routes*, or delete the route from the config and deploy again), which removes its DNS record and leaves the Worker in place. `npx wrangler delete` removes the Worker itself and cannot be undone; it is not needed for a rollback.
- Audio permission withdrawn: set `hm` and/or `otzer` to `link` (or `hide`) in `config/audio-policy.json`, rebuild and deploy all four; no code changes ([checks.md](checks.md#audio-policy-modes) shows that no HM or otzer audio URL is left in any file then).
