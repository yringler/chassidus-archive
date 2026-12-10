"""Stage `subjects`: Subjects, subject sources and the otzer term tree (SPEC 4.2). Owned by the Subjects agent.

Emits: subjects (key key), subject_sources (key key), otzer_term_tree.json.
Reads: data/vocab/*.json, data/mappings/label_map/ (ctx.read_json / ctx.read_dataset).
Contract: scripts/README.md. STUB: does nothing yet.
"""

# Override files this stage applies (data/overrides/<name>*.json). For each decision call
# ctx.overrides.applied(name, key, changed) or ctx.overrides.missing(name, key, why).
OVERRIDES = ('subjects',)


def validate_override(ctx, name, decision):
    """Return an error string if the decision is malformed for this stage, else None. Called before run()."""
    return None


def run(ctx):
    pass
