# Open questions

What the 2026-12-09 audit could not determine. When you resolve one, move the answer into the relevant doc and delete it here.

| Question | Current best guess | How to resolve |
|---|---|---|
| Exact item count | ≈ 26,000 (sampled) | Full ID scan, see [enumeration.md](enumeration.md) Option B |
| Exact category count | ≈ 16,500 (wide CI) | Full tree walk, Option A |
| Is the storage definitely Cloudflare R2? | Very likely (R2 public-bucket 404 page) | Not important for consumers |
| Meaning of `seriesId`, `metadata`, `isDegraded` | Always null/false in samples; `isDegraded` probably flags poor audio | Scan all items for non-null values |
| Do `{authorId}-{categoryId}` virtual leaves have item pages? | Probably not; `/categories/8-540/pages/1` → 404. Leaves likely point to real category IDs | Walk one virtual tree to its leaves |
| Authenticated API shapes (token format, refresh, saved-track responses) | `Authorization: Bearer`, JWT | Needs an account; ask the user before creating one |
| Firebase project config | Not found in the bundle | Inspect the mobile app or search the bundle further |
| Mobile-only endpoints (push notifications etc.) | Unknown | Inspect the iOS/Android app traffic |
| Server-side rate limits at higher rates | None seen at ≤2.5 requests per second | Deliberately not tested |
| Can existing items change after publishing? | Likely (titles, categories) | Diff two snapshots across `cache-version` changes |
