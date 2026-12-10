"""Stage `clusters`: Within-site duplicate clusters (SPEC 4.6): hm_same_url, hm_same_md5, otzer_same_md5, hm_near, hm_near_weak, otzer_near.

Emits: clusters (key cluster_id). cross_site rows are added after alignment by class_matches.
Contract: scripts/README.md. STUB: does nothing yet.
"""

# Override files this stage applies (data/overrides/<name>*.json). For each decision call
# ctx.overrides.applied(name, key, changed) or ctx.overrides.missing(name, key, why).
OVERRIDES = ('clusters',)


def validate_override(ctx, name, decision):
    """Return an error string if the decision is malformed for this stage, else None. Called before run()."""
    return None


def run(ctx):
    pass
