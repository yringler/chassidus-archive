#!/usr/bin/env python3
"""O3: find the media attachments the REST listing hides (X-WP-Total counts them, pages drop them).

1. GET /wp-json/wp/v2/media?per_page=100 headers: compare X-WP-Total with the capture (10,505).
   If it grew, re-walk the new pages into work/raw/rest-media/pN.json.
2. Candidates: for each short REST page (fewer than 100 records), the ids in
   (previous page's max id, this page's max id] that are not in the listing.
3. GET /wp-json/wp/v2/media/{id}?_fields=id at 1/s: 401 = hidden attachment, 404 = not an attachment.
   A page's scan stops once its hidden count reaches 100 - visible.
4. For each 401 id not among the O1 parts, GET /?attachment_id={id} with redirects off; record Location.

Reads raw/rest-media/p*.json and work/raw/ajax/parts.json; writes work/raw/hidden_media.jsonl
(keys "rest:<id>", "att:<id>", "total") and work/raw/rest-media/.
    python3 -I hidden_media.py [--max-minutes 100]
"""
import argparse, glob, json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from netguard import Capture, Run  # noqa: E402

OTZER = os.path.normpath(os.path.join(HERE, '..'))
SITE = 'https://otzerhachassidus.com'
OLD_TOTAL = 10505
FIELDS = 'id,date,modified,slug,link,title,mime_type,media_details,post,source_url,author,caption'


def load_pages(d):
    ps = sorted(glob.glob(os.path.join(d, 'p*.json')), key=lambda s: int(re.findall(r'p(\d+)', s)[-1]))
    return [(int(re.findall(r'p(\d+)', f)[-1]), json.load(open(f, encoding='utf-8'))) for f in ps]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--max-minutes', type=float, default=100)
    a = ap.parse_args()
    work = os.path.join(OTZER, 'work')
    run = Run(work, 'o3', a.max_minutes)
    cl = run.client('otzerhachassidus.com', 1.0, ok_status=())
    cap = Capture(os.path.join(work, 'raw', 'hidden_media.jsonl'))

    def go():
        pages = load_pages(os.path.join(OTZER, 'raw', 'rest-media'))
        if 'total' not in cap.recs:
            st, hd, _ = cl.request(f'{SITE}/wp-json/wp/v2/media?per_page=100&page=1&orderby=id&order=asc&_fields=id')
            cap.add('total', st, {'x-wp-total': hd.get('x-wp-total'), 'x-wp-totalpages': hd.get('x-wp-totalpages')})
        tot = int(cap.recs['total']['body']['x-wp-total'] or 0)
        tp = int(cap.recs['total']['body']['x-wp-totalpages'] or 0)
        run.log(f'X-WP-Total now {tot} (capture {OLD_TOTAL}), pages {tp}')
        if tot > OLD_TOTAL:
            d = os.path.join(work, 'raw', 'rest-media')
            os.makedirs(d, exist_ok=True)
            for n in range(len(pages), tp + 1):  # the old last page and every new one
                f = os.path.join(d, f'p{n}.json')
                if os.path.exists(f):
                    continue
                st, hd, raw = cl.request(f'{SITE}/wp-json/wp/v2/media?per_page=100&page={n}&orderby=id&order=asc&_fields={FIELDS}')
                if st == 200:
                    json.loads(raw.decode('utf-8'))
                    open(f, 'wb').write(raw)
        listed = {x['id'] for _, p in pages for x in p}
        prev = 0
        for n, p in pages:
            ids = [x['id'] for x in p]
            hi = max(ids)
            if len(ids) < 100:
                need = 100 - len(ids)
                cands = [i for i in range(prev + 1, hi + 1) if i not in listed]
                hidden = sum(1 for i in cands if (cap.recs.get(f'rest:{i}') or {}).get('status') == 401)
                for i in cands:
                    if hidden >= need:
                        break
                    k = f'rest:{i}'
                    if cap.done(k):
                        continue
                    st, hd, _ = cl.request(f'{SITE}/wp-json/wp/v2/media/{i}?_fields=id')
                    cap.add(k, st, None, {'page': n})
                    if st == 401:
                        hidden += 1
                run.log(f'page {n}: visible {len(ids)}, hidden found {hidden}/{need}')
            prev = hi
        parts = {}
        pf = os.path.join(work, 'raw', 'ajax', 'parts.json')
        if os.path.exists(pf):
            for sid, rec in json.load(open(pf, encoding='utf-8')).items():
                for x in rec.get('order', []):
                    parts[int(x)] = int(sid)
        hid = sorted(int(k[5:]) for k, r in cap.recs.items() if k.startswith('rest:') and r['status'] == 401)
        run.log(f'hidden (401): {len(hid)}; in O1 parts: {sum(1 for i in hid if i in parts)}')
        for i in hid:
            if i in parts:
                continue
            k = f'att:{i}'
            if k in cap.recs and cap.recs[k]['status'] in (200, 301, 302, 404):
                continue
            st, hd, _ = cl.request(f'{SITE}/?attachment_id={i}', redirects=False, max_body=4096)
            cap.add(k, st, {'location': hd.get('location')})
    return run.finish(go)


if __name__ == '__main__':
    sys.exit(main())
