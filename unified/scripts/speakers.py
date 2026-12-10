"""Stage `speakers`: Unified speakers (SPEC 4.1).

Emits: speakers (key speaker_id).
Hands on: ctx.state['speakers.by_otzer_term'], ['speakers.of_class'], ['speakers.of_item'] (planned).
Contract: scripts/README.md. STUB: does nothing yet.
"""

# Override files this stage applies (data/overrides/<name>*.json). For each decision call
# ctx.overrides.applied(name, key, changed) or ctx.overrides.missing(name, key, why).
OVERRIDES = ('speakers', 'attributions')


def validate_override(ctx, name, decision):
    """Return an error string if the decision is malformed for this stage, else None. Called before run()."""
    return None


def run(ctx):
    pass
