"""Stage `summary`: data/summary.json, the counts the docs and index.json quote.

For now it writes every fact the stages recorded with ctx.fact (sorted by name) and the row count of every
emitted dataset. verify.py compares these with the SPEC expectations.

Emits: summary.json.
"""

OVERRIDES = ()


def run(ctx):
    ctx.emit_json('summary.json', {
        'datasets': {n: len(ctx.data[n]) for n in sorted(ctx.data)},
        'facts': {k: ctx.facts[k] for k in sorted(ctx.facts)},
    })
