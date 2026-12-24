"""The Rambam's Mishneh Torah, for build_maamarim.py. Nothing has to be looked for: a section is one of its chapters, by number,
`<book>/<halachos>/<chapter>`, or one of the four texts of the introduction, `hakdamah/<text>`.

HALACHOS has the 14 books in order, and in each its halachos: our name, which is also the page's address on the rambam site (HAL in
sites/minisites/sites/rambam/modules/lib.ts); the end of the archive's `sec:rambam/<book>:<…>` id; and Sefaria's name.
"""
HALACHOS = {
    "mada": [
        ("yesodei_hatorah", "יסודי_התורה", "Foundations of the Torah"),
        ("deos", "דעות", "Human Dispositions"),
        ("talmud_torah", "תלמוד_תורה", "Torah Study"),
        ("avodah_zarah", "עבודה_זרה_וחוקות_הגויים", "Foreign Worship and Customs of the Nations"),
        ("teshuvah", "תשובה", "Repentance"),
    ],
    "ahava": [
        ("krias_shema", "קריאת_שמע", "Reading the Shema"),
        ("tefillah", "תפילה_וברכת_כהנים", "Prayer and the Priestly Blessing"),
        ("tefillin", "תפילין_ומזוזה_וספר_תורה", "Tefillin, Mezuzah and the Torah Scroll"),
        ("tzitzis", "ציצית", "Fringes"),
        ("berachos", "ברכות", "Blessings"),
        ("milah", "מילה", "Circumcision"),
        ("seder_hatefillah", "סדר_התפילה", "The Order of Prayer"),
    ],
    "zemanim": [
        ("shabbos", "שבת", "Sabbath"),
        ("eruvin", "עירובין", "Eruvin"),
        ("shevisas_asor", "שביתת_עשור", "Rest on the Tenth of Tishrei"),
        ("shevisas_yom_tov", "שביתת_יום_טוב", "Rest on a Holiday"),
        ("chametz_umatzah", "חמץ_ומצה", "Leavened and Unleavened Bread"),
        ("shofar_sukkah_lulav", "שופר_וסוכה_ולולב", "Shofar, Sukkah and Lulav"),
        ("shekalim", "שקלים", "Sheqel Dues"),
        ("kiddush_hachodesh", "קידוש_החודש", "Sanctification of the New Month"),
        ("taaniyos", "תעניות", "Fasts"),
        ("megillah_chanukah", "מגילה_וחנוכה", "Scroll of Esther and Hanukkah"),
    ],
    "nashim": [
        ("ishus", "אישות", "Marriage"),
        ("gerushin", "גירושין", "Divorce"),
        ("yibum_chalitzah", "יבום_וחליצה", "Levirate Marriage and Release"),
        ("naarah_besulah", "נערה_בתולה", "Virgin Maiden"),
        ("sotah", "סוטה", "Woman Suspected of Infidelity"),
    ],
    "kedusha": [
        ("issurei_biah", "איסורי_ביאה", "Forbidden Intercourse"),
        ("maachalos_asuros", "מאכלות_אסורות", "Forbidden Foods"),
        ("shechitah", "שחיטה", "Ritual Slaughter"),
    ],
    "hafla": [
        ("shevuos", "שבועות", "Oaths"),
        ("nedarim", "נדרים", "Vows"),
        ("nezirus", "נזירות", "Nazariteship"),
        ("arachin_charamin", "ערכים_וחרמין", "Appraisals and Devoted Property"),
    ],
    "zeraim": [
        ("kilayim", "כלאים", "Diverse Species"),
        ("matnos_aniyim", "מתנות_עניים", "Gifts to the Poor"),
        ("terumos", "תרומות", "Heave Offerings"),
        ("maasros", "מעשרות", "Tithes"),
        ("maaser_sheni", "מעשר_שני_ונטע_רבעי", "Second Tithes and Fourth Year's Fruit"),
        ("bikkurim", "ביכורים_ושאר_מתנות_כהונה", "First Fruits and other Gifts to Priests Outside the Sanctuary"),
        ("shemittah_yovel", "שמיטה_ויובל", "Sabbatical Year and the Jubilee"),
    ],
    "avoda": [
        ("beis_habechirah", "בית_הבחירה", "The Chosen Temple"),
        ("klei_hamikdash", "כלי_המקדש_והעובדין_בו", "Vessels of the Sanctuary and Those Who Serve Therein"),
        ("bias_hamikdash", "ביאת_מקדש", "Admission into the Sanctuary"),
        ("issurei_hamizbeach", "איסורי_המזבח", "Things Forbidden on the Altar"),
        ("maaseh_hakorbanos", "מעשה_הקרבנות", "Sacrificial Procedure"),
        ("temidin_umusafin", "תמידים_ומוספין", "Daily Offerings and Additional Offerings"),
        ("pesulei_hamukdashin", "פסולי_המוקדשין", "Sacrifices Rendered Unfit"),
        ("avodas_yom_hakippurim", "עבודת_יום_הכפורים", "Service on the Day of Atonement"),
        ("meilah", "מעילה", "Trespass"),
    ],
    "korbanos": [
        ("korban_pesach", "קרבן_פסח", "Paschal Offering"),
        ("chagigah", "חגיגה", "Festival Offering"),
        ("bechoros", "בכורות", "Firstlings"),
        ("shegagos", "שגגות", "Offerings for Unintentional Transgressions"),
        ("mechusarei_kapparah", "מחוסרי_כפרה", "Offerings for Those with Incomplete Atonement"),
        ("temurah", "תמורה", "Substitution"),
    ],
    "tahara": [
        ("tumas_mes", "טומאת_מת", "Defilement by a Corpse"),
        ("parah_adumah", "פרה_אדומה", "Red Heifer"),
        ("tumas_tzaraas", "טומאת_צרעת", "Defilement by Leprosy"),
        ("metamei_mishkav_umoshav", "מטמאי_משכב_ומושב", "Those Who Defile Bed or Seat"),
        ("shear_avos_hatumos", "שאר_אבות_הטומאות", "Other Sources of Defilement"),
        ("tumas_ochalin", "טומאת_אוכלים", "Defilement of Foods"),
        ("keilim", "כלים", "Vessels"),
        ("mikvaos", "מקואות", "Immersion Pools"),
    ],
    "nezikin": [
        ("nizkei_mamon", "נזקי_ממון", "Damages to Property"),
        ("geneivah", "גניבה", "Theft"),
        ("gezeilah_vaaveidah", "גזילה_ואבידה", "Robbery and Lost Property"),
        ("chovel_umazik", "חובל_ומזיק", "One Who Injures a Person or Property"),
        ("rotzeach", "רוצח_ושמירת_נפש", "Murderer and the Preservation of Life"),
    ],
    "kinyan": [
        ("mechirah", "מכירה", "Sales"),
        ("zechiyah_umatanah", "זכייה_ומתנה", "Ownerless Property and Gifts"),
        ("shecheinim", "שכנים", "Neighbors"),
        ("sheluchin_veshutafin", "שלוחין_ושותפין", "Agents and Partners"),
        ("avadim", "עבדים", "Slaves"),
    ],
    "mishpatim": [
        ("sechirus", "שכירות", "Hiring"),
        ("sheilah_ufikadon", "שאלה_ופיקדון", "Borrowing and Deposit"),
        ("malveh_veloveh", "מלווה_ולווה", "Creditor and Debtor"),
        ("toen_venitan", "טוען_ונטען", "Plaintiff and Defendant"),
        ("nachalos", "נחלות", "Inheritances"),
    ],
    "shoftim": [
        ("sanhedrin", "סנהדרין_והעונשין_המסורין_להם", "The Sanhedrin and the Penalties within Their Jurisdiction"),
        ("edus", "עדות", "Testimony"),
        ("mamrim", "ממרים", "Rebels"),
        ("evel", "אבל", "Mourning"),
        ("melachim", "מלכים_ומלחמות", "Kings and Wars"),
    ],
}
INTRODUCTION = {          # our name -> (the end of the archive's `sec:rambam:<…>` id, Sefaria's name)
    "mesiras_hatorah": ("מסירת_תורה_שבעל_פה", "Transmission of the Oral Law"),
    "mitzvos_asei": ("עשה", "Positive Mitzvot"),
    "mitzvos_lo_saaseh": ("לא_תעשה", "Negative Mitzvot"),
    "tochen_hachibur": ("תוכן_החיבור", "Overview of Mishneh Torah Contents"),
}
ROOT = "Mishneh Torah, "
PARTS = {**{f"hakdamah/{k}": ROOT + ref for k, (_, ref) in INTRODUCTION.items()},
         **{f"{book}/{k}": ROOT + ref for book, every in HALACHOS.items() for k, _, ref in every}}
SIDS = {**{f"hakdamah/{k}": f"sec:rambam:{end}" for k, (end, _) in INTRODUCTION.items()},
        **{f"{book}/{k}": f"sec:rambam/{book}:{end}" for book, every in HALACHOS.items() for k, end, _ in every}}
# Chapters of Sefaria's that the archive has no id for. Its order of prayer has 5 chapters, and the classes have 4.
NO_SID = {"ahava/seder_hatefillah/5"}

# What a reader sees: (Hebrew, English)
NAMES = {
    "hakdamah": ("הקדמה", "Introduction"),
    "mada": ("ספר מדע", "Sefer HaMadda"),
    "ahava": ("ספר אהבה", "Sefer Ahavah"),
    "zemanim": ("ספר זמנים", "Sefer Zemanim"),
    "nashim": ("ספר נשים", "Sefer Nashim"),
    "kedusha": ("ספר קדושה", "Sefer Kedushah"),
    "hafla": ("ספר הפלאה", "Sefer Haflaah"),
    "zeraim": ("ספר זרעים", "Sefer Zeraim"),
    "avoda": ("ספר עבודה", "Sefer Avodah"),
    "korbanos": ("ספר קרבנות", "Sefer Korbanos"),
    "tahara": ("ספר טהרה", "Sefer Taharah"),
    "nezikin": ("ספר נזיקין", "Sefer Nezikin"),
    "kinyan": ("ספר קנין", "Sefer Kinyan"),
    "mishpatim": ("ספר משפטים", "Sefer Mishpatim"),
    "shoftim": ("ספר שופטים", "Sefer Shoftim"),
}


def name(section):
    return NAMES[section.split("/")[0]]
