"""The parts of Derech Mitzvosecha, for build_maamarim.py. Sefaria's parts are the mitzvos, so nothing has to be looked for.

A part whose name is in CHAPTERS is cut at Sefaria's chapters, `<part>/<chapter>`; any other is one section, `<part>`."""
PARTS = {          # our section, in the order of the book -> Sefaria's reference
    "piryah_verivyah": "The commandment of procreation",
    "milah": "The commandment of circumcision",
    "gid_hanasheh": "Not to eat the sciatic nerve",
    "tzitzis": "The commandment of Tzitzit",
    "tefillin": "The commandment of the Tefillin",
    "chametz_umatzah": "The commandment of disposing of Chamets; The commandment of eating Matzah",
    "achilas_chametz": "To not eat Chametz",
    "taaroves_chametz": "To not eat a mixture of Chametz",
    "haomer": "The commandment of the Omer",
    "ahavas_yisroel": "The commandment of love of Israel",
    "achos_ishto": "Forbidden relations; a woman and her sister",
    "imo_uvito": "Forbidden relations; a mother; a daughter",
    "achoso": "Forbidden relations; a sister",
    "kohen_baal_mum": "That a priest with a blemish not enter the sanctuary",
    "kiddush_hashem": "The commandment of sanctification of the Name",
    "chilul_hashem": "To not profane His name",
    "kedusha": "Daily recitation of the Kedusha",
    "shviis": "That we not work the land on the seventh year",
    "mekach_umemkar": "The commandment of adjudicating between the buyer and the seller",
    "onaah": "To not mistreat in buying and selling",
    "vidui_uteshuvah": "The commandment of confession of sin",
    "masa_haaron": "The commandment of carrying the Ark on the shoulder",
    "nedarim": "The commandment of vows",
    "haamanas_elokus": "The commandment of having faith in God",
    "achdus_hashem": "The commandment of the unification of God",
    "kiddush_yadayim": "The commandment of sanctifying the hands and the feet at the time of the service",
    "netilas_yadayim": "The commandment of washing of hands before a meal",
    "krias_shema_utefillah": "The commandment of the recitation of Shema; The commandment of prayer",
    "machtzis_hashekel": "The commandment of the giving of the half shekel",
    "kiddush_hachodesh": "The commandment of sanctifying the new month",
    "ner_chanukah": "The commandment of kindling the Chanukah candle",
    "korban_pesach": "The commandment to slaughter the Pesach sacrifice",
    "eved_ivri": "The commandment of the law of a Hebrew slave",
    "amah_haivriyah": "The commandment of designation of a Hebrew bondwoman",
    "binyan_mikdash": "The commandment of building the Sanctuary",
    "lo_sevaaru_eish": "To not kindle fire",
    "achilas_kodashim": "The commandment of eating the remainder of the meal offerings",
    "olah_umincha": "The commandment of the procedures of the burnt offering and the meal offering",
    "seor_udvash": "To not offer leaven or honey; To not make the remainders of the meal offering leaven",
    "amalek": "To remember what Amalek did to us; To destroy his memory",
    "parah_adumah": "The commandment of the red heifer",
    "mei_chatas": "The Commandment of the water of purification",
    "tumas_metzora": "The commandment of the impurity of a metzora",
    "taharas_metzora": "The commandment of purification of a metzora",
    "tiglachas_metzora": "The commandment of shaving the metzora",
    "minui_melech": "To appoint a king from Israel",
    "eglah_arufah": "To behead the calf in the riverbed",
    "birkas_kohanim": "The commandment of the priestly blessing",
    "nezirus": "The commandment of the nazirite",
    "tumas_metzora_hosafah": "Supplement; the commandment of the impurity of a metzora",
    "shoresh_mitzvas_hatefillah": "Shoresh Mitzvat HaTefillah",
    "maamarim": "Discourses",
    "hosafos": "Supplements",
}
PARTS = {k: f"Derekh Mitzvotekha, {ref}" for k, ref in PARTS.items()}
CHAPTERS = {"haamanas_elokus", "shoresh_mitzvas_hatefillah", "maamarim", "hosafos"}
TITLED = {"maamarim", "hosafos"}          # Sefaria's chapters here are maamarim of their own, and open with a heading
BOOK = 5878334                            # on chabad.org
# Ids of the archive for a section that chabad.org has no page for
PIECES = {
    "piece:derech_mitzvosecha:0:אחרי_ה_אלוקיכם": "maamarim/16",          # "אחרי ה"א תלכו"
    "sec:derech_mitzvosecha:ענין_ההלל": "maamarim/1",                    # and maamarim/2, the addition to it
    "sec:derech_mitzvosecha:ושבתה_הארץ": "maamarim/10",
    "sec:derech_mitzvosecha:אהבה": "hosafos/7",                          # "להבין מצות אהבה": both its classes read from it
}

# What a reader sees: (Hebrew, English). A mitzvah that is one section has the name of them all.
NAMES = {
    "haamanas_elokus": ("האמנת אלקות", "Haamanas Elokus"),
    "shoresh_mitzvas_hatefillah": ("שורש מצות התפלה", "Shoresh Mitzvas HaTefillah"),
    "maamarim": ("מאמרים", "Maamarim"),
    "hosafos": ("הוספות", "Supplements"),
}
MITZVOS = ("המצוות", "The mitzvos")


def name(section):
    return NAMES.get(section, MITZVOS)
