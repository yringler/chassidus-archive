"""The parts of Derech Chaim, for build_maamarim.py. A section is the introduction, `hakdamah`, or a chapter of Shaar HaTeshuvah by its number,
`<chapter>`, as the archive's own ids have them (`sec:derech_chaim:<n>`). The package has the chapters, so nothing has to be looked for.

The package has the introduction and chapters 1 to 16 only."""
PARTS = {          # our section, or None where each chapter is one -> the package's reference
    "hakdamah": "Derech Chaim, Introduction",
    None: "Derech Chaim, Shaar HaTeshuvah",
}
SIDS = {"hakdamah": "sec:derech_chaim:הקדמה"}
SOURCE = "scan"          # not Sefaria, which doesn't have the sefer: the package's text was read from a scan
LICENSE = "All rights reserved"          # what the edition itself says; the package has "unknown"


def name(section):
    """(Hebrew, English)"""
    return ("הקדמה", "Introduction") if section == "hakdamah" else ("שער התשובה", "Shaar HaTeshuvah")
