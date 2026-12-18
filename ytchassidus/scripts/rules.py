"""Text rules for ytchassidus/: the one place a field is derived from a video title.

speaker_from_text: chasidut/scripts/rules.py's rule (unified speakers' Hebrew names, normalised, word-boundary
match, one speaker or none), with ALIASES for spellings this channel uses. Counts in docs/survey.md "Speakers".
"""
import importlib.util, os

_p = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
                  'chasidut', 'scripts', 'rules.py')
_spec = importlib.util.spec_from_file_location('chasidut_rules', _p)
_chasidut = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_chasidut)

norm = _chasidut.norm
ALIASES = {}


def speaker_variants(speakers):
    v = _chasidut.speaker_variants(speakers)
    for name, sid in ALIASES.items():
        v[norm(name)] = sid
    return v


def speaker_from_text(text, variants):
    return _chasidut.speaker_from_text(text, variants)
