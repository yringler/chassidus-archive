# Site structure and URL patterns

Everything on this page is **[V]** (verified) unless marked otherwise.

## Pages
| URL | What it is |
|---|---|
| `/` | Home page: slider, featured items, list of books and speakers. Recapture: [raw/README.md](../raw/README.md) |
| `/play/` | **Main app.** A single-page browser with filter accordions, search, a results table, a playlist and downloads. Recapture: [raw/README.md](../raw/README.md) |
| `/צור-קשר/` | Contact |
| `/ברוכים-הבאים-לאתר-אוצר-החסידות/` | About and donate |
| `/audio-chasidus-shiurim/` | English landing page ("Over 10,000 files") |
| `/old/` | Legacy page |
| `/feed/` | RSS feed of the 3 blog posts only. There is **no podcast feed** |
| `/robots.txt` | Disallows only `/wp-admin/` |
| `/sitemap.xml`, `/sitemap_index.xml` | Two sitemaps exist, from Google XML Sitemaps and Yoast. The `oz_*` sitemaps are empty, and no sitemap lists classes |

## Taxonomies
WordPress custom taxonomies attached to audio attachments. All terms are in `data/taxonomy/terms.json`.

| Taxonomy | Meaning | Terms | Archive URL base |
|---|---|---|---|
| `oz_presenter` | Speaker (מגיד שיעור) | 58 | `/מגידשיעור/<slug>/` |
| `oz_litwork` | Book/sefer. Hierarchical, e.g. Tanya > Likkutei Amarim > Perek א | 369 | `/ספר/<slug>/` |
| `oz_topic` | Topic, mostly parshiyos and Yomim Tovim | 140 | `/נושא/<slug>/` |
| `oz_lang` | Language: לשון הקודש (764), אידיש (760), English (650) | 3 | `/שפה/<slug>/` |
| `oz_subject` | Subject: מאמרים, תניא, תו"א/לקו"ת, שיחות, דרך מצותיך… Not offered as a filter in the UI | ? | n/a |

Every term archive URL **302-redirects** to `/play/?filter[<tax>][]=<slug>`. To see the headers, `curl -I` a term archive URL; see [raw/README.md](../raw/README.md).

## How `/play/` works
1. **Server-side render.** When the URL has a `filter[...]` query, the HTML embeds `var browseFilter = {data, order, results_count}`. It holds the first 20 results plus the total count. `scripts/parse_bf.py` extracts it.
   - Example: `https://otzerhachassidus.com/play/?filter%5boz_presenter%5d%5b%5d=%d7%94%d7%a8%d7%91-%d7%99%d7%95%d7%a1%d7%a3-%d7%99%d7%a6%d7%97%d7%a7-%d7%90%d7%95%d7%a4%d7%9f`
2. **AJAX paging.** The request is `POST /wp-admin/admin-ajax.php` with:
   - `action=oz_play_query`
   - `p=<page>`
   - `filters[<tax>][]=<term_id>`
   - `s=<free text>`

   It returns JSON `{results:{<id>:{…}}, order:[ids], results_count}`, 20 per page. This endpoint is behind the bot gate (see [hosting.md](hosting.md)). To capture a sample response, see [raw/README.md](../raw/README.md).
3. **Expanding parts.** The same action with `parts=<shiur_id>` returns the parts of a multi-part class. The crawl did not walk this.
4. **Downloads.** Files on the web server go through `action=oz_dload&ID=<id>`. Files on Linode are fetched directly as a blob.

### Fields in a result
- `display_title`
- `length`
- `src`: the audio URL
- `fname`
- `parts`: the number of parts
- `courtesy{courtesy,url}`
- `attachment`: the companion PDF URL
- the taxonomy terms

## IDs and parts
- **A shiur ID is the WordPress attachment ID of part 1.**
- Parts 2..N are the attachments that follow it. Their filenames usually end `-2.mp3`, `-3.mp3`, and so on.
- No field on an attachment links it to its class. The site's parts query (`oz_play_query` with `parts=<shiur_id>`) lists them, and `data/catalog/media/` carries the result as `head_id` and `part_no` (`head_method` says where each came from); see [migration-notes.md](migration-notes.md).

## WordPress REST API
- `GET /wp-json/wp/v2/media?per_page=100&page=N` is public. It returns 106 pages with `X-WP-Total: 10505`. Each page takes about 10–20 s.
  - Every item includes `media_details`: `length`, `filesize`, `bitrate`, `sample_rate` and `dataformat`.
- The class post type and the `oz_*` taxonomies are **not** exposed in REST. Only `media`, `pages` and `posts` are useful. The route index is `GET /wp-json/` (146 routes at capture).
