#!/usr/bin/env python3
"""O5: the ID3 date tags (`year`, `date`, `time`) WordPress keeps in each attachment's media_details.

The first catalog build kept nine ID3 tags (data/catalog/media_id3/) but not the date tags, and the
raw REST pages are not committed. This walks the same REST listing again and keeps, per attachment,
only `id`, `date` (the upload time, for a cross-check against data/catalog/media/) and the
media_details keys named in DATE_KEYS. Nothing else of the body is stored.

Request: GET /wp-json/wp/v2/media?per_page=100&page=N&orderby=id&order=asc&_fields=id,date,media_details
for N = 1 .. X-WP-TotalPages (106 at the 2026-12-09 capture). One request at a time, 1.2 s apart
(raw/README.md general rules), through netguard's stop guard. Resumable: pages already captured with
status 200 are skipped.

Writes work/raw/media_dates.jsonl: one line per page, {"k": "p<N>", "status", "t", "body": [{id, date,
year, date_tag, time}]}. Then run build_media_dates.py.
    python3 -I fetch_media_dates.py [--max-minutes 100]
"""
import argparse, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from netguard import Capture, Run  # noqa: E402

OTZER = os.path.normpath(os.path.join(HERE, '..'))
SITE = 'https://otzerhachassidus.com'
DATE_KEYS = {'year': 'year', 'date': 'date_tag', 'time': 'time'}


def keep(x):
    md = x.get('media_details') if isinstance(x.get('media_details'), dict) else {}
    r = {'id': x.get('id'), 'date': x.get('date')}
    for k, out in DATE_KEYS.items():
        v = md.get(k)
        r[out] = v.strip()[:100] if isinstance(v, str) else (v if isinstance(v, (int, float)) else None)
    return r


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--max-minutes', type=float, default=100)
    a = ap.parse_args()
    work = os.path.join(OTZER, 'work')
    run = Run(work, 'o5', a.max_minutes)
    cl = run.client('otzerhachassidus.com', 1 / 1.2)
    cap = Capture(os.path.join(work, 'raw', 'media_dates.jsonl'))

    def go():
        n, pages = 1, None
        while pages is None or n <= pages:
            k = f'p{n}'
            if cap.done(k) and pages is not None:
                n += 1
                continue
            url = (f'{SITE}/wp-json/wp/v2/media?per_page=100&page={n}&orderby=id&order=asc'
                   '&_fields=id,date,media_details')
            st, hd, raw = cl.request(url)
            if pages is None:
                pages = int(hd.get('x-wp-totalpages') or 0)
                run.log(f'X-WP-Total {hd.get("x-wp-total")}, pages {pages}')
            body = [keep(x) for x in json.loads(raw.decode('utf-8'))] if st == 200 else None
            if not cap.done(k):
                cap.add(k, st, body)
                run.log(f'{k} {st} {len(body or [])} records, '
                        f'{sum(1 for r in body or [] if r["year"] or r["date_tag"])} with a date tag')
            n += 1
    sys.exit(run.finish(go))


if __name__ == '__main__':
    main()
