"""Stage `review`: The review queue (SPEC 4.8), including stale_override rows from ctx.overrides.stale.

Emits: review (key hash).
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
