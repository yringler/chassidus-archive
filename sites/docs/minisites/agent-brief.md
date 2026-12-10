# Brief for mini-site builder agents (phase B)

You build one or two mini-sites in the collection. Read, in order:

1. `AGENTS.md` (repo root) and `sites/README.md`.
2. **`sites/docs/owner-decisions.md`**. It overrides everything else: in-page audio for every source; English-default chrome with Hebrew available (`?lang=`, `tlt_lang` cookie); free Web Awesome only; consent assumed for teachers; the three baras "secretly recorded" farbrengens included; published niggun albums featured; daily Rambam from the luach's `learning` field.
3. `sites/docs/concept-minisites.md` and `sites/docs/minisites/build-plan.md`: the rules for every package, the **seven common acceptance checks**, and your package's row in the phase B table.
4. **Your site spec(s)** in `sites/docs/minisites/<slug>.md`.
5. The framework's site-author guide, `sites/minisites/sites/_template/README.md`, with its **frozen** module parameters. Then look at a finished pilot, `sites/minisites/sites/tanya/` and `yomi/`, for house style.

Rules:

- **You own only `sites/minisites/sites/<your slug(s)>/`.** Never edit `minisites/framework/`, `minisites/build/`, `packages/`, `apps/`, another site, or any doc. If the framework lacks something, build a site-local module in `sites/<slug>/modules/` first. If it truly needs a shared change, append one line to `minisites/REQUESTS.md` (slug, module, what, why), work around it, and say so in your reply.
- The real data is in `sites/dist/data/v1/` and is **shared and read-only for you**. Never run `build:data` or `build:data --fixture`. Build with `npm run build:mini -- --site <slug>` from `sites/`.
- Don't add dependencies; never run `npm install`/`npm ci`. Don't kill processes you didn't start. For a dev or preview server, pick a random port in 9000–9999.
- Every data string goes through the framework's bidi-isolated renderers; never truncate strings in JS.
- Pages stay under the framework's 450 KB cap (the build enforces it). Group long lists with `group()` or `sections()` and the other components in `framework/modules/util.ts` (concept-minisites.md "Pages a reader can take in"): the build closes groups, adds ids, the index and the breadcrumb. Run `npm run check:consumable`.
- Make the site feel like its own place, following the spec's theme through `site.json` and `theme.css` only. The brand key colour must pass the brand-scale contrast check.
- Hand-made content (start-here lists, short teacher texts, glossaries): draft it from public, factual information, keep it short, and mark it in the site's README as "draft, for owner review".
- Screenshot the home and one inner page in light/dark × en/he to `sites/<slug>/test/shots/` (gitignored), look at every shot yourself, and fix what's wrong.
- Do not commit or push.

Reply in under 200 words: the selection count against the spec's [V] number (and why any difference), page count and total size, how the site looks in one sentence, requests filed, content marked for owner review, and what isn't done.
