"""The parts of Torah Or, for fetch.py and build_maamarim.py. Its supplements (הוספות) are `<parsha>_hosafos`."""
PARTS = {          # our section, in the order of the book -> (Sefaria's reference, the entry of that part on chabad.org)
    "bereishis": ("Torah Ohr, Bereshit", 7440713),
    "noach": ("Torah Ohr, Noach", 7440714),
    "lech_lecha": ("Torah Ohr, Lech Lecha", 7440715),
    "vayera": ("Torah Ohr, Vayera", 7440716),
    "chayei_sarah": ("Torah Ohr, Chayei Sara", 7440717),
    "toldos": ("Torah Ohr, Toldot", 7440718),
    "vayetzei": ("Torah Ohr, Vayetzei", 7440719),
    "vayishlach": ("Torah Ohr, Vayishlach", 7440720),
    "vayeshev": ("Torah Ohr, Vayeshev", 7440721),
    "miketz": ("Torah Ohr, Miketz", 7440722),
    "vayigash": ("Torah Ohr, Vayigash", 7440723),
    "vayechi": ("Torah Ohr, Vayechi", 7440724),
    "shemos": ("Torah Ohr, Shemot", 7440725),
    "vaera": ("Torah Ohr, Vaera", 7440726),
    "bo": ("Torah Ohr, Bo", 7440743),
    "beshalach": ("Torah Ohr, Beshalach", 7440727),
    "yisro": ("Torah Ohr, Yitro", 7440728),
    "mishpatim": ("Torah Ohr, Mishpatim", 7440729),
    "terumah": ("Torah Ohr, Terumah", 7440730),
    "tetzaveh": ("Torah Ohr, Tetzaveh", 7440731),
    "zachor": ("Torah Ohr, Parashat Zakhor", 7440732),
    "ki_sisa": ("Torah Ohr, Ki Tisa", 7440733),
    "vayakhel": ("Torah Ohr, Vayakhel", 7440734),
    "megillas_esther": ("Torah Ohr, Megillat Esther", 7440735),
    "vayechi_hosafos": ("Torah Ohr, Supplements, Vayechi", 7440736),
    "shemos_hosafos": ("Torah Ohr, Supplements, Shemot", 7440737),
    "yisro_hosafos": ("Torah Ohr, Supplements, Yitro", 7440738),
    "tetzaveh_hosafos": ("Torah Ohr, Supplements, Tetzaveh", 7440739),
    "ki_sisa_hosafos": ("Torah Ohr, Supplements, Ki Tisa", 7440740),
    "vayakhel_hosafos": ("Torah Ohr, Supplements, Vayakhel", 7440741),
    "megillas_esther_hosafos": ("Torah Ohr, Supplements, Megillat Esther", 7440742),
}
# Places set by reading, where the rule was wrong: (part, number in chabad.org's contents) -> the id of its first line in the package
READ = {
    ("shemos", 5): "xbdrsjvc",       # (4:10) "ערבים עלי": the maamar opens "להבין מארז"ל ע"פ כי טובים דודיך מיין. ערבים עלי"; the rule took a later quotation (4:19)
}

# What a reader sees: (Hebrew, English). A supplement has its parsha's name and SUPPLEMENTS.
NAMES = {
    "bereishis": ("בראשית", "Bereishis"),
    "noach": ("נח", "Noach"),
    "lech_lecha": ("לך לך", "Lech Lecha"),
    "vayera": ("וירא", "Vayera"),
    "chayei_sarah": ("חיי שרה", "Chayei Sarah"),
    "toldos": ("תולדות", "Toldos"),
    "vayetzei": ("ויצא", "Vayetzei"),
    "vayishlach": ("וישלח", "Vayishlach"),
    "vayeshev": ("וישב", "Vayeshev"),
    "miketz": ("מקץ", "Miketz"),
    "vayigash": ("ויגש", "Vayigash"),
    "vayechi": ("ויחי", "Vayechi"),
    "shemos": ("שמות", "Shemos"),
    "vaera": ("וארא", "Vaera"),
    "bo": ("בא", "Bo"),
    "beshalach": ("בשלח", "Beshalach"),
    "yisro": ("יתרו", "Yisro"),
    "mishpatim": ("משפטים", "Mishpatim"),
    "terumah": ("תרומה", "Terumah"),
    "tetzaveh": ("תצוה", "Tetzaveh"),
    "zachor": ("פרשת זכור", "Parshas Zachor"),
    "ki_sisa": ("כי תשא", "Ki Sisa"),
    "vayakhel": ("ויקהל", "Vayakhel"),
    "megillas_esther": ("מגילת אסתר", "Megillas Esther"),
}
SUPPLEMENTS = ("הוספות", "Supplements")


def name(section):
    he, en = NAMES[section.removesuffix("_hosafos")]
    return (f"{he}, {SUPPLEMENTS[0]}", f"{en}, {SUPPLEMENTS[1]}") if section.endswith("_hosafos") else (he, en)
