"""Stage `summary`: data/summary.json, the counts the docs and index.json quote.

  datasets      {dataset: rows} for every dataset this build emitted
  tiers         {dataset: {tier: rows}} for the datasets with a tier column (null tier as "none")
  speakers      {method: rows}
  clusters      {kind: clusters}
  matches       {method: rows}
  recordings    {src: {rows, hours}}, piece_method per src
  series        {src: rows}, series_links tiers
  review        {kind: {rows, open, priority (the kind's highest)}}
  transcripts   {reason: {rows, hours}}, need counts, the top 10 rows; series_unplaced: the otzer ser_ids
  facts         every ctx.fact, sorted (verify.py compares them with the SPEC expectations)

Emits: summary.json.
"""
import collections

OVERRIDES = ()


def _count(rows, col):
    return dict(sorted(collections.Counter('none' if r[col] is None else str(r[col]) for r in rows).items()))


def run(ctx):
    out = {'datasets': {n: len(ctx.data[n]) for n in sorted(ctx.data)}}
    out['tiers'] = {n: _count(ctx.data[n], 'tier') for n in sorted(ctx.data)
                    if ctx.data[n] and 'tier' in ctx.data[n][0]}
    if ctx.has('speakers'):
        out['speakers'] = _count(ctx.rows('speakers'), 'method')
    if ctx.has('clusters'):
        out['clusters'] = _count(ctx.rows('clusters'), 'kind')
    if ctx.has('matches'):
        out['matches'] = _count(ctx.rows('matches'), 'method')
    if ctx.has('recordings'):
        rec = ctx.rows('recordings')
        by = collections.defaultdict(lambda: [0, 0.0])
        for r in rec:
            by[r['src']][0] += 1
            by[r['src']][1] += (r['duration_s'] or 0) / 3600
        out['recordings'] = {s: {'rows': n, 'hours': round(h, 1)} for s, (n, h) in sorted(by.items())}
        out['recordings_piece_method'] = {s: _count([r for r in rec if r['src'] == s], 'piece_method')
                                          for s in sorted(by)}
        out['recordings_spoken_lang'] = _count([r for r in rec if r['spoken_lang']], 'spoken_lang')
    if ctx.has('series'):
        out['series'] = _count(ctx.rows('series'), 'src')
    if ctx.has('review'):
        rv = collections.defaultdict(lambda: {'rows': 0, 'open': 0, 'priority': None})
        for r in ctx.rows('review'):
            d = rv[r['kind']]
            d['rows'] += 1
            d['open'] += r['status'] == 'open'
            d['priority'] = min(d['priority'] or 9, r['priority'])
        out['review'] = dict(sorted(rv.items()))
    if ctx.has('transcript_priority'):
        tp = ctx.rows('transcript_priority')
        hours = ctx.state.get('transcripts.hours', {})
        cnt = collections.Counter(k for r in tp for k in r['reasons'])
        out['transcripts'] = {k: {'rows': cnt[k], 'hours': hours.get(k, 0)} for k in sorted(cnt)}
        out['transcripts_need'] = _count(tp, 'need')
        out['series_unplaced'] = sorted(ctx.state.get('transcripts.series_unplaced', []))
        recs = ctx.index('recordings')
        out['transcripts_top10'] = [
            {'rank': r['rank'], 'rid': r['rid'], 'score': r['score'], 'reasons': r['reasons'], 'need': r['need'],
             'reason_leverage': r['reason_leverage'], 'title': (recs[r['rid']]['title'] or '')[:80]}
            for r in sorted(tp, key=lambda r: r['rank'])[:10]]
    out['facts'] = {k: ctx.facts[k] for k in sorted(ctx.facts)}
    ctx.emit_json('summary.json', out)
