# Open questions

What the 2026-12-09 audit and the full crawl of 2026-12-09/10 could not determine. (Exact counts are now known: see [catalog/size-estimates.md](catalog/size-estimates.md).) When you resolve one, move the answer into the relevant doc and delete it here.

| Question | Current best guess | How to resolve |
|---|---|---|
| Is the storage definitely Cloudflare R2? | Very likely (R2 public-bucket 404 page) | Not important for consumers |
| Meaning of `seriesId`, `metadata`, `isDegraded` | The full scan found `seriesId` 1–3 on 50 Yiddish categories, `metadata` `"hr2"` on 88 items of speaker 87, `isDegraded` on 123 items (104 Reb Yoel Kahn; probably poor audio). Meanings still unknown | Ask the publisher, or read the app bundle for where they are used |
| Why do item records and category pages disagree? | 57 categories still have `totalSoundtracks` ≠ items naming them after reconciling with the pages; items keep stale memberships (e.g. category 29153: 5 vs 449) | Diff two crawls across a `cache-version` change |
| Why are some referenced records missing? | 91 referenced categories, 3 item categories and 7 link targets are 404; 38 items are on category pages but `/items/{id}` is 404; some audio files are 404 | Re-check after the next daily rebuild; see [catalog/size-estimates.md](catalog/size-estimates.md#where-the-sites-own-counts-disagree) |
| Do `{authorId}-{categoryId}` virtual leaves have item pages? | Probably not; `/categories/8-540/pages/1` → 404. Leaves likely point to real category IDs | Walk one virtual tree to its leaves |
| Authenticated API shapes (token format, refresh, saved-track responses) | `Authorization: Bearer`, JWT | Needs an account; ask the user before creating one |
| Firebase project config | Not found in the bundle | Inspect the mobile app or search the bundle further |
| Mobile-only endpoints (push notifications etc.) | Unknown | Inspect the iOS/Android app traffic |
| Server-side rate limits at higher rates | None seen at ≤2.5 requests per second | Deliberately not tested |
| Can existing items change after publishing? | Likely (titles, categories) | Diff two snapshots across `cache-version` changes |
