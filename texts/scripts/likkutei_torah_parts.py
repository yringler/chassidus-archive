"""The parts of Likkutei Torah, for build_maamarim.py. Names are the archive's `sec:likkutei_torah:<part>`.

A part may be made of two of Sefaria's: chabad.org lists the summary (קיצור) of the maamar of Beshalach under Beshalach, and Sefaria
has it with the supplements. A part without an id on chabad.org is not in its contents: each of Sefaria's chapters stands by itself."""
PARTS = {          # our section, in the order of the book -> (Sefaria's references, the entry of that part on chabad.org)
    "beshalach": (("Beshalach", "Supplements, Shemot"), 7440744),
    "pekudei": (("Pekudei",), 7440745),
    "vayikra": (("Vayikra",), 7440746),
    "tzav": (("Tzav",), 7440747),
    "shemini": (("Shmini",), 7440748),
    "tazria": (("Tazria",), 7440749),
    "metzora": (("Metzora",), 7440750),
    "acharei": (("Achrei Mot",), 7440751),
    "kedoshim": (("Kedoshim",), 7440752),
    "emor": (("Emor",), 7440753),
    "behar": (("Behar",), 7440754),
    "bechukosai": (("Bechukotai",), 7440755),
    "vayikra_hosafos": (("Supplements, Vayikra",), 7440781),
    "bamidbar": (("Bamidbar",), 7440756),
    "naso": (("Nasso",), 7440757),
    "behaaloscha": (("Beha'alotcha",), 7440758),
    "shlach": (("Sh'lach",), 7440759),
    "korach": (("Korach",), 7440760),
    "chukas": (("Chukat",), 7440761),
    "balak": (("Balak",), 7440762),
    "pinchas": (("Pinchas",), 7440763),
    "matos": (("Matot",), 7440764),
    "masei": (("Masei",), 7440765),
    "devarim": (("Devarim",), 7440766),
    "vaeschanan": (("Vaetchanan",), 7440767),
    "eikev": (("Eikev",), 7440768),
    "reeh": (("Re'eh",), 7440769),
    "ki_seitzei": (("Ki Teitzei",), 7440770),
    "ki_savo": (("Ki Tavo",), 7440771),
    "nitzavim": (("Nitzavim",), 7440772),
    "rosh_hashana": (("Rosh Hashanah",), 7440773),
    "shabbos_shuva": (("Shabbat Shuvah",), 7440774),
    "yom_kippur": (("Yom Kippur",), 7440775),
    "haazinu": (("Ha'Azinu",), 7440776),
    "sukkos": (("Sukkot",), 7440777),
    "shmini_atzeres": (("Shemini Atzeret",), 7440778),
    "vezos_habracha": (("V'Zot HaBerachah",), 7440779),
    "devarim_hosafos": (("Supplements, Devarim",), None),
    "shir_hashirim": (("Shir HaShirim",), 7440780),
    "shir_hashirim_hosafos": (("Supplements, Shir HaShirim",), None),
}
PARTS = {k: (tuple(f"Likkutei Torah, {r}" for r in refs), aid) for k, (refs, aid) in PARTS.items()}
# Places set by reading, where the rule was wrong: (part, number in chabad.org's contents) -> the id of its first line in the package,
# or None when it is not in that part. Most are a biur whose title is only "ביאור הנ"ל", and which opens with other words
READ = {
    ("vayikra", 3): "642pb4of",          # (3:1) "לבאר הדברים ענין אדם כי יקריב"
    ("emor", 2): "4qictwtf",             # (2:1) "לבאר הדברים ע״פ ונקדשתי"
    ("behaaloscha", 6): "ow5cz7gt",      # (7:1) "לבאר הדברים הנ״ל"; the rule took "וביאור" in the middle of 6:21
    ("masei", 7): "x2shf4p5",            # (7:1) "לבאר הדברים בענין וירד הגבול"; the rule took "וביאור הענין" in 7:6
    ("eikev", 3): "ti2vrtov",            # (3:1) "ולהבין שרש טעם קישור … לבהמ״ז"
    ("nitzavim", 7): None,               # the summary of כי כארץ is with the supplements: devarim_hosafos/c1
    ("nitzavim", 8): "o4l6yq6s",         # (7:1) "ביאור ע״פ כי כארץ"
    ("shir_hashirim", 32): "nxce53ru",   # (31:1) "לבאר הדברים ע״פ ששים המה מלכות"
    ("shir_hashirim", 33): "u6umtm37",   # (32:1) the second "ששים המה מלכות"; the rule took the biur
}

# What a reader sees: (Hebrew, English), as on the likkutei-torah site.
NAMES = {
    "beshalach": ("בשלח", "Beshalach"),
    "pekudei": ("פקודי", "Pekudei"),
    "vayikra": ("ויקרא", "Vayikra"),
    "tzav": ("צו", "Tzav"),
    "shemini": ("שמיני", "Shemini"),
    "tazria": ("תזריע", "Tazria"),
    "metzora": ("מצורע", "Metzora"),
    "acharei": ("אחרי", "Acharei Mos"),
    "kedoshim": ("קדושים", "Kedoshim"),
    "emor": ("אמור", "Emor"),
    "behar": ("בהר", "Behar"),
    "bechukosai": ("בחוקותי", "Bechukosai"),
    "vayikra_hosafos": ("ספר ויקרא, הוספות", "Sefer Vayikra, Supplements"),
    "bamidbar": ("במדבר", "Bamidbar"),
    "naso": ("נשא", "Naso"),
    "behaaloscha": ("בהעלותך", "Behaaloscha"),
    "shlach": ("שלח", "Shlach"),
    "korach": ("קרח", "Korach"),
    "chukas": ("חוקת", "Chukas"),
    "balak": ("בלק", "Balak"),
    "pinchas": ("פינחס", "Pinchas"),
    "matos": ("מטות", "Matos"),
    "masei": ("מסעי", "Masei"),
    "devarim": ("דברים", "Devarim"),
    "vaeschanan": ("ואתחנן", "Vaeschanan"),
    "eikev": ("עקב", "Eikev"),
    "reeh": ("ראה", "Reeh"),
    "ki_seitzei": ("כי תצא", "Ki Seitzei"),
    "ki_savo": ("כי תבא", "Ki Savo"),
    "nitzavim": ("ניצבים", "Nitzavim"),
    "rosh_hashana": ("דרושים לראש השנה", "Rosh Hashanah"),
    "shabbos_shuva": ("דרושים לשבת שובה", "Shabbos Shuvah"),
    "yom_kippur": ("דרושים ליום הכיפורים", "Yom Kippur"),
    "haazinu": ("האזינו", "Haazinu"),
    "sukkos": ("דרושים לסוכות", "Sukkos"),
    "shmini_atzeres": ("דרושים לשמיני עצרת", "Shemini Atzeres"),
    "vezos_habracha": ("וזאת ברכה", "Vezos HaBracha"),
    "devarim_hosafos": ("ספר דברים, הוספות", "Sefer Devarim, Supplements"),
    "shir_hashirim": ("שיר השירים", "Shir HaShirim"),
    "shir_hashirim_hosafos": ("שיר השירים, הוספות", "Shir HaShirim, Supplements"),
}


def name(section):
    return NAMES[section]
