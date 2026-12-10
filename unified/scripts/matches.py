"""Stage `matches`: Cross-site candidate matches, scores and tiers before class alignment (SPEC 4.5 steps 1, 2, 4, 5).

Emits: matches (key rid of the otzer file).
Contract: scripts/README.md. STUB: does nothing yet.
"""

# Override files this stage applies (data/overrides/<name>*.json). For each decision call
# ctx.overrides.applied(name, key, changed) or ctx.overrides.missing(name, key, why).
OVERRIDES = ()


def validate_override(ctx, name, decision):
    """Return an error string if the decision is malformed for this stage, else None. Called before run()."""
    return None


def run(ctx):
    pass
