"""Tehillim with Rashi, for build_maamarim.py. A section is a chapter, `<sefer>/<chapter>` (`sefer_1/23`), under the five books that the
archive's ids and the site's addresses have (`section_groups` of `tehillim` in unified/data/vocab/works.json).

A line of the section is a verse, or one comment of Rashi's, which stands after its verse. The verse a line belongs to is
the package's own (`at`); nothing is worked out from the words.
"""
import re

VERSES, RASHI = ("nach", "Psalms"), ("rashi-nach", "Rashi on Psalms")          # (the book in the package, Sefaria's name for the part)

BOOKS = {          # our name -> (its last chapter, its name in Hebrew, in English): the labels of the archive's `sec:tehillim:<name>`
    "sefer_1": (41, "ספר ראשון", "Book I"),
    "sefer_2": (72, "ספר שני", "Book II"),
    "sefer_3": (89, "ספר שלישי", "Book III"),
    "sefer_4": (106, "ספר רביעי", "Book IV"),
    "sefer_5": (150, "ספר חמישי", "Book V"),
}


def book_of(chapter):
    return next(k for k, (last, *_) in BOOKS.items() if chapter <= last)


def plain(text):
    """A verse with its vowels and without its trop, which the fonts of the sites and the app don't have: the accents, the bar
    after a word (paseq) and the dots over a few words."""
    return re.sub(" +", " ", re.sub("[\u0591-\u05af\u05c0\u05c4\u05c5]", "", text)).replace(" ]", "]").strip()
