"""Stage `class_matches`: Ordered class alignment (SPEC 4.5 step 3) and the matches overrides.

Emits: class_matches (key uid); re-emits matches (seq / rejected_by_seq tiers, overrides) and clusters (cross_site).
Contract: scripts/README.md. STUB: does nothing yet.
"""

# Override files this stage applies (data/overrides/<name>*.json). For each decision call
# ctx.overrides.applied(name, key, changed) or ctx.overrides.missing(name, key, why).
OVERRIDES = ('matches',)


def validate_override(ctx, name, decision):
    """Return an error string if the decision is malformed for this stage, else None. Called before run()."""
    return None


def run(ctx):
    pass
