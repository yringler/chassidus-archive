#!/usr/bin/env python3
"""Build data/catalog/media_dates/ from the O5 capture (work/raw/media_dates.jsonl, see fetch_media_dates.py).

One row per attachment that carries at least one ID3 date tag in its WordPress media_details: `year`
(ID3 TYER), `date` (TDAT, DDMM) and `time` (TIME, HHMM), as found (third-party text, untrusted), plus
the checks below. Attachments with none of the three have no row. The upload time stays in
data/catalog/media/ (`date`); the build checks that the capture's `date` still equals it.

Checked columns (derived here, by fixed rules, so a reader need not re-parse the tags):
  id3_year_kind   gregorian (19xx/20xx), hebrew (5xxx), other (anything else, e.g. '44', '1'), or ''
  id3_iso         ISO date from the tags at the precision they support: 'YYYY-MM-DD' (gregorian year and a
                  valid DDMM), 'YYYY' (gregorian year alone); '' otherwise. Never a Hebrew year
  id3_after_upload  true when id3_iso is later than the upload date (so it cannot be when the file was made)

    python3 -I build_media_dates.py            # writes data/catalog/media_dates/
"""
import datetime, json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from shards import read_shards, write_shards  # noqa: E402

OTZER = os.path.normpath(os.path.join(HERE, '..'))
CAP = os.path.join(OTZER, 'work', 'raw', 'media_dates.jsonl')
OUT = os.path.join(OTZER, 'data', 'catalog', 'media_dates')


def year_kind(y):
    if not y:
        return ''
    if re.fullmatch(r'(19|20)\d\d', y):
        return 'gregorian'
    if re.fullmatch(r'5\d{3}', y):
        return 'hebrew'
    return 'other'


def iso(y, d):
    """'2006', '1611' -> '2006-11-16'; '2006', '' -> '2006'; a bad DDMM falls back to the year."""
    if year_kind(y) != 'gregorian':
        return ''
    if d and re.fullmatch(r'\d{4}', d):
        try:
            return datetime.date(int(y), int(d[2:]), int(d[:2])).isoformat()
        except ValueError:
            pass
    return y


def main():
    media = {r['id']: r for r in read_shards(os.path.join(OTZER, 'data', 'catalog', 'media'))}
    last = {}
    with open(CAP, encoding='utf-8') as f:
        for line in f:
            r = json.loads(line)
            if r['status'] == 200:
                for x in r['body']:
                    last[x['id']] = x
    rows, drift = [], 0
    for i in sorted(last):
        x = last[i]
        if i in media and x['date'] != media[i]['date']:
            drift += 1
        y, d, t = (str(x[k]) if x[k] is not None else '' for k in ('year', 'date_tag', 'time'))
        if not (y or d or t):
            continue
        up = (media.get(i) or {}).get('date', '')[:10]
        s = iso(y, d)
        rows.append({'id': i, 'id3_year': y, 'id3_date': d, 'id3_time': t, 'id3_year_kind': year_kind(y),
                     'id3_iso': s, 'id3_after_upload': bool(s and up and s > up[:len(s)])})
    m = write_shards(OUT, rows, 'id', built_by='scripts/build_media_dates.py')
    print('media_dates', m['rows'], 'rows', len(m['shards']), 'shards;', len(last), 'attachments in the capture,',
          drift, 'upload dates differ from data/catalog/media')


if __name__ == '__main__':
    main()
