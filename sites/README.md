# sites — public websites over the archive data

This project holds the design, and later the code, of four public websites built from the committed `data/` of [unified/](../unified/README.md), [otzer/](../otzer/README.md), [chassidus/](../chassidus/README.md), [gurari/](../gurari/README.md) and [baras/](../baras/README.md). All four run on Cloudflare Workers on subdomains of torahlearningtools.com.

**Status: design only.** The documents below are complete; no site code exists yet. `docs/build-plan.md` is the plan for writing it.

**Start here.** Look up your question in this table and open the file it points to. `index.json` is the same map in machine-readable form.

| If you need… | Open |
|---|---|
| The static archive site: every page type, its URL, the fields it shows, navigation, search, player, Hebrew/RTL, page counts | [docs/concept-static.md](docs/concept-static.md) |
| The interactive site: the seven experiences, what data each uses and how it is computed, framework and size budgets | [docs/concept-interactive.md](docs/concept-interactive.md) |
| The landing page and its slot for featured mini-sites | [docs/concept-landing.md](docs/concept-landing.md) |
| The mini-site collection (designed separately): the sites, their framework, themes and routing | [docs/concept-minisites.md](docs/concept-minisites.md) |
| The shared build step: inputs, the normalized model, every output file and its size, search, the calendar file, the audio policy, **the contract mini-sites consume** | [docs/data-layer.md](docs/data-layer.md) |
| Workers setup and limits, `wrangler.jsonc` per site, proposed hostnames, the Web Awesome decision and each site's token overrides, CI, **the owner's open decisions** | [docs/stack.md](docs/stack.md) |
| Work packages for parallel agents: file ownership, acceptance checks, order | [docs/build-plan.md](docs/build-plan.md) |
| One spec per mini-site (18): audience, data selection with counts, pages, theme tokens | `docs/minisites/<slug>.md` |
| Work packages for the mini-site team (MF0–MF3 and one per site) | [docs/minisites/build-plan.md](docs/minisites/build-plan.md) |
| How to reproduce the measured numbers | [docs/data-layer.md#measurements](docs/data-layer.md#measurements) |

## Quick facts

- **[V]** 36,017 recordings on the sites: 35,149 from `../unified/` and 868 teacher-archive files in R2 (669 gurari, 199 baras).
- **[V]** Only those 868 are on storage the owner controls. HM (26,178) and otzer (8,971) audio can only be hotlinked, and both sources require permission; playback is a per-source switch that defaults to "link out".
- **[V]** The whole catalog as one columnar index is 3.3 MB, 471 KB gzip, so search and faceting run in the browser with no server.
- **[E]** The static archive is about 52,000 HTML files, over the Workers Free limit (20,000 files) and inside the Paid limit (100,000).
- Four Workers: `archive` (static, no script), `explore` (single-page app, no script), `home` (landing, no script), `mini` (mini-site collection, a small script for redirects and 404s).
- All four use Web Awesome 3.16.0 (free tier, npm, self-hosted) with a different token set each; the archive loads only its CSS.

## Layout

```
sites/
  README.md  index.json
  docs/            the design documents above
  (planned) package.json, config/, packages/{data,data-client,ui}/, apps/{archive,explore,home}/, minisites/
  (planned) dist/  generated and gitignored: data/v1/ and the four sites
```

This is a tooling project like [drive-sync/](../drive-sync/README.md): it has no `data/` and no `raw/`, because it captures nothing and commits no data. Its code will be an npm workspace, so it uses `packages/` and `apps/` where the Python projects use `scripts/`.

## Conventions

- **[V]** marks a fact measured on the committed data or read from the vendor's documentation on 2026-12-10, **[E]** an estimate or judgement, **[G]** a guess that still needs checking.
- Paths in these docs are relative to `sites/` unless they start with `../`.
- "HM" is chassidus.com (Heichal Menachem); "otzer" is otzerhachassidus.com.
- Generated output is never committed. Docs cite `data/` folders of the source projects, not generated files.
