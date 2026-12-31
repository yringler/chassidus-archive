# Enumerating the full catalog

Both approaches use only the public JSON CDN (`J=https://json.heichalapp.com`). Stay at or below about 2 requests per second, use `--compressed`, and check the HTTP status before parsing (404s are HTML). Field reference: [catalog/data-model.md](catalog/data-model.md).

## Option A: walk the category tree (recommended)

This gives the hierarchy plus every item, and only touches files the app itself uses.

```bash
J=https://json.heichalapp.com
curl -s --compressed $J/config/yi                      # → availableLibraries {"en":1,"yi":96,"he":378}
curl -s --compressed $J/categories/96                  # root + 2 levels of children
curl -s --compressed $J/categories/97                  # recurse into each subCategories[].id
curl -s --compressed $J/categories/19270               # leaf: totalSoundtracks=29, totalPages=2
curl -s --compressed $J/categories/19270/pages/1       # 25 items
curl -s --compressed $J/categories/19270/pages/2       # 4 items
```

Algorithm:
1. Breadth-first search from `1`, `96`, `378`.
2. For each node, `GET /categories/{id}` and enqueue every `subCategories[].id`. Children are inlined 2 levels deep, but grandchildren are stubs, so fetch every node once (keep a visited set).
3. If `totalPages > 0`, fetch `pages/1..totalPages`.
4. De-duplicate items by `id`. Resolve `linkType` (`SOUNDTRACK` → item id, `CATEGORY` → category id) and record the item→category edges.
5. Skip composite `{author}-{category}` IDs unless you want author views; they duplicate the real tree.

Cost: about 16k category fetches plus a few thousand page fetches, about 20k requests, about 3 hours at 2 requests per second.

## Done: full crawl of 2026-12-09/10

`scripts/fetch_catalog.py` runs both options (item scan C1, tree walk C2, page reconciliation C3, authors C4, audio HEAD C5) and `scripts/build_catalog.py` turns the captures into [`../data/`](../data/README.md). The rules, rates and counts are in [`raw/README.md`](../raw/README.md#full-catalog-captures-c0c5-workraw-read-by-scriptsbuild_catalogpy). It took about 34,000 item requests, 14,700 category requests, 400 page/author requests and 26,178 audio HEADs, at about 1.8 requests per second, with no rate limiting.

## Option B: scan item IDs

Simpler, gives the richest per-item data (`topics`, fresh `author.totalClasses`), and catches items reachable only through curated categories.

```bash
for id in $(seq 1 27000) $(seq 44900 45400) $(seq 47000 49500); do
  curl -s --compressed -o items/$id.json -w "%{http_code}\n" "$J/items/$id"; sleep 0.5
done
# keep going past the current max until about 1000 consecutive 404s (new IDs are appended)
# the 2026-12-09 crawl found items in 1-26,851, 44,954-45,309 and 47,186-49,217 only
```

About 29.5k requests, of which about 12% are 404. Items carry only direct `categories[]`, not the full path, so combine with Option A when you need the hierarchy.

## Incremental sync

Built 2026-12-31: `fetch_catalog.py update` and `build_catalog.py update`, runbook in [resync.md](resync.md). It reads the item ids above the highest one held, the recent ones again, a slice of the older ones, and the categories they touch. `cache-version` changes every day (around 10:00 UTC) whether or not there is a new class, so it is no signal.

## Building outputs

- Audio URL: `https://media.heichalapp.com/` + `filePath` + urlencode(`fileName`) + `.mp3`. See [media/audio.md](media/audio.md).
- Speaker photo: `https://images.heichalapp.com/authors/{authorId}`.
- Public player link: `https://chassidus-content.com/{lang}/player/{itemId}`.

## Etiquette

The content is owned by Heichel Menachem. The download agreement allows private use only, with no republishing. Get permission before redistribution or bulk mirroring of audio. Mirroring the metadata JSON is lighter, but the same caution applies.
