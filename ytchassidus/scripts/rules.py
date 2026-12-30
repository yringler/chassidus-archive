"""Text rules for ytchassidus/: the one place a field is derived from a video title.

Who teaches in a video, from its title alone (docs/speakers.md has the rule, counts and examples right and wrong):

  1. Names. Every unified speaker (unified/data/speakers, is_person) gives Hebrew variants as in
     chasidut/scripts/rules.py (title prefix dropped, full name and, for 3+ words, first + last word) and English
     variants the same way from name_en (Reb/Rabbi/Rav dropped). A variant two speakers share is dropped;
     one-word names never match. ALIASES / ALIASES_EN add spellings this channel uses for unified speakers.
     NEW_SPEAKERS lists teachers the channel names who are not unified speakers, each with a local id
     (new_speaker) and the Hebrew and English spellings the channel uses.
  2. Hebrew is normalised with chasidut's norm (quotes and punctuation dropped, Yiddish vowel letters folded);
     English with enorm (lower case, apostrophes and quotes dropped, other non-letters -> space). A name matches on word
     boundaries, Hebrew names in the Hebrew text and English names in the English text.
  3. A match lying inside a longer match is dropped ("יצחק גורארי" inside "יוסף יצחק גורארי").
  4. Exactly one person named -> that person. Two or more -> if all but one are followed by a mourner's
     honorific (ע"ה, ז"ל, זצ"ל, נ"ע; OBM, A"H, Z"L: the subject of a memorial, "סיום השלושים של הרב יואל כהן
     ע"ה, הרב X"), the one left; otherwise none.
  4b. One person named, followed by a mourner's honorific, in a memorial or interview title (MEMORIAL: שלושים,
     יארצייט, זיכרונות מ..., קווים לדמותו, לע"נ, ראיון עם, Shloshim, Zicronos of, ...) -> none: the person is the
     subject and the speaker is someone the tables do not know ("סיום השלושים של הרב יואל כהן ע"ה, הרב חייקין").
  4c. A panel (פאנל, Panel) -> none, whoever it names.
  4d. Two or more speakers ("התוועדות ט\"ו אלול הרב שלמה זרחי - הרב יואל כהן"), which rule 4 leaves with nobody: the
     first the title names is the video's speaker and the others its co-speakers (several_from_text; build.py
     `co_speakers`, `co_new_speakers`). The first, because a recording has one speaker and the title's order is the only
     one the source gives. A mourned person and one the title is about ("על הרב X", "about Rabbi X") are left out.
  5. The person found is either a unified speaker (speaker_from_text -> speaker_id) or a new speaker
     (new_speaker_from_text -> new_speaker); never both.

new_speaker ids are stable: never renumber, only append. When a new speaker joins unified/data/speakers,
move its spellings to ALIASES and leave its number unused.
"""
import importlib.util, os, re

_p = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
                  'chasidut', 'scripts', 'rules.py')
_spec = importlib.util.spec_from_file_location('chasidut_rules', _p)
_chasidut = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_chasidut)

norm = _chasidut.norm
EN_TITLES = ('reb', 'rabbi', 'rav', 'r', 'harav', 'hrav', 'dr', 'rebbetzin', 'mrs', 'mr')


def enorm(s):
    s = re.sub(r"[\'`\u2019\u2018\"\u201c\u201d]", '', (s or '').lower())
    return ' ' + ' '.join(re.sub(r'[^a-z0-9]+', ' ', s).split()) + ' '


def _is_en(k):
    return re.search('[a-z]', k) is not None


# channel spelling -> unified speaker_id (docs/speakers.md "Aliases" gives the evidence for each)
ALIASES = {
    # Reb Yossi Jacobson (unified spells יעקבסאהן)
    "יוסף יצחק ג'ייקובסון": 23, 'יוסף יצחק ג׳ייקובסון': 23, 'יוסף יצחק גייקובסון': 23,
    'יוסף יצחק יעקובסון': 23, 'יוסף יצחק יעקבסאן': 23, 'יוסף יצחק יעקבסון': 23,
    # Reb Mendel Wechter: the channel's surname-only form
    'הרב ווכטר': 82, 'הרב וועכטר': 82, 'מנחם מענדל ווכטר': 82,
    # Reb Chaim Shalom Deitch: surname-only and misspellings
    'הרב דייטש': 58, 'חיים שלום דיישט': 58, 'חיים שלום דיייטש': 58,
    # Reb Zalman Gopin: surname-only
    'הרב גופין': 40,
    # Reb Leibel Altein's full name
    'יעקב לייב אלטיין': 9, 'יעקב ליב אלטיין': 9,
    # Reb Moshe Eliyohu Gourarie
    'משה אליהו גוראריה': 73, "משה אלי' גורארי": 73, 'משה גוראריה': 73,
    # Reb Yakov Moshe Wallberg, who signs Moshe
    'משה וואלבערג': 44, 'משה וולבערג': 44, 'משה וואלבערג': 44, 'משה וולברג': 44,
    # Reb Michoel Seligson
    'מיכאל אהרן זליגסון': 98, 'מיכאל זליגסון': 98, 'הרב זליגסון': 98,
    # Reb Yosef Yeshaya Braun
    'יוסף ישעי ברוין': 65, "יוסף ישעי' ברוין": 65,
    # Rabbi Menachem Dobruskin
    'מנחם דוברוסקין': 1547, 'מנחם דוב דוברסקין': 1547,
    # Reb Menachem Mendel Gluckowski
    'מנחם מענדל גלוכבסקי': 202, 'הרב גלוכובסקי': 202, 'מנחם מנדל גלוכובסקי': 202,
    # Rabbi Boruch Wilhelm
    'ברוך ווילעלם': 1587,
    # Reb Moshe Herson
    'משה הרסון': 132, 'משה הערסון': 132,
    # Reb Yosef Yitzchok Ofen: surname-only (Likkutei Torah classes and farbrengens, as his unified recordings)
    'הרב אופן': 36,
    # Reb Yosef Yitzchok Gurary, Reb Noson Gurary: spelling with final ה
    'יוסף יצחק גוראריה': 33, 'נתן גוראריה': 47,
    # Reb Mendel Perlow
    'מענדל פערלאוו': 72,
    # Reb Aharon David Ganz (unified spells גאנז)
    'אהרן דוד גאנץ': 32,
    # 2026-12-30, names the channel writes otherwise (docs/speakers.md "Every full name")
    "יוסף ג'ייקובסון": 23, "י\"י ג'ייקובסון": 23,
    'דוד דובאב': 71, 'דוד דובוב': 71,                  # Reb Dovid Dubov (דובאוו)
    'אשר לעמיל כהן': 20008,                            # Rabbi Asher Lemel Cohen
    'אליהו מטוסוב': 147,                               # Reb Eliyahu Matusof (מאטיסאוו)
    'מנחם זאב גרינגלאס': 81,                           # Reb Wolf Greenglass: זאב is וואלף
    'עדין שטיינזלץ': 1578,                             # Rabbi Adin Even-Yisrael (Steinsaltz)
    'יוסף יצחק פבזנר': 155,                            # Reb Yosef Yitzchok Pevzner (פעווזנער)
    'לוי"צ רסקין': 10037,                              # Rabbi Levi Yitzchak Raskin
    'פינחס קארף': 41,                                  # Reb Pinye Korf
    'לייבל אלטייו': 9, 'זלמן גופיו': 40, 'שלמה שטערברג': 24, 'יקותיאל פרק שנת': 34,        # a letter mistyped or lost
    'זלמן לבקובסקי': 20017,
    'הכהן זרחי': 86,                                   # 'ר' שלמה הכהן זרחי'
    'מצאנז זוועהיל': 160, 'אדמו"ר מטשערנאוויץ': 195,   # the two rebbes HM has
}


# English spellings the channel uses for unified speakers (matched in enorm form)
ALIASES_EN = {
    # Reb Yossi Paltiel
    'yosef paltiel': 42, 'yossi palteil': 42, 'yoosi paltiel': 42,
    'yosef yitzchok paltiel': 42,
    # Reb Yossi Jacobson
    'yy jacobson': 23, 'yossi jacobson': 23,
    # Reb Leibel Schapiro
    'leibel shapiro': 12, 'leibel shopiro': 12, 'lable shapiro': 12, 'leib schapiro': 12,
    # Reb Yakov Moshe Wallberg
    'moshe wolberg': 44,
    # Reb Moshe Eliyohu Gourarie
    'moshe gurary': 73, 'moshe e gourarie': 73,
    # Reb Noson Gurary
    'nossen gourarie': 47, 'nosson gurary': 47, 'noson gourarie': 47, 'nosson gourarie': 47,
    # Reb Yisroel Friedman
    'yisrael friedman': 10,
    # Reb Shlomo Kaplan
    'shlomo kaplen': 59,
    # Reb Sholom Ber Levin
    'sholem ber levine': 74, 'sholom ber levine': 74,
    # Reb Yisroel Deren
    'yisrael deren': 109, 'yisreal deren': 109,
    # Reb Aharon David Ganz
    'aron david ganz': 32, 'aaron dovid gancz': 32, 'aharon dovid ganz': 32,
    # Reb Menachem Mendel Gluckowski
    'menachem mendel glukowsky': 202, 'menachem mendel glukowski': 202,
    # Reb Yosef Yeshaya Braun
    'yosef yeshaya braun': 65,
    # Reb Yossi Paltiel: surname-only, in his English series (Hayom Yom, Rebbe Rashab biography, Torah insights)
    'rabbi paltiel': 42,
    # Reb Ezra Shochat
    'ezra shochet': 52, 'ezra schochet': 52,
    # Reb Yosef Klyne
    'yosef klyan': 66, 'yossi klyne': 66,
    # Reb Asher Farkash
    'osher farkash': 85,
    # Reb Sholom Ber Levin (Agudas Chassidei Chabad librarian)
    'shulem ber levine': 74,
    # Reb Nisan Mangel
    'nissen mangel': 53,
    # Reb Manis Friedman
    'monis friedman': 64,
    # 2026-12-30 (docs/speakers.md "Every full name")
    'shabtai slavitsky': 45, 'shulem m rubaskin': 194, 'shemul lew': 10014, 'nacmen yosef twersky': 57,
    'rabbi palteil': 42, 'michoel a seligson': 98,
    # video.chasidut.net's English titles (chasidut/scripts/archive_ids.py reads this table)
    'leima willhelm': 13, 'aaron dovid ganz': 32, 'r shmuel shorr': 61, 'akiva wegner': 29,
}

def _n(i, name, *variants, en=(), note=None, maybe_unified=None):
    """name: the Hebrew name as the channel spells it, or None when the channel names this teacher only in
    English (then en[0] is the name)."""
    return {'id': i, 'name_he': name, 'variants': list(variants), 'en': list(en), 'note': note,
            'maybe_unified': maybe_unified}


# Teachers the channel names who are not unified speakers. Local ids, stable, append-only.
# Numbered by hours on the channel when first built (2026-12-18), largest first.
# name_he is the channel's commonest spelling; variants are the other spellings it uses.
# maybe_unified: a unified speaker of the same first name and surname whom this may be (not confirmed).
NEW_SPEAKERS = [
    _n(1, 'יעקב ווינער', en=['Yaakov Winner', 'Rabbi Winner']),
    _n(2, 'יוסף כצמאן', 'יוסף כאצמן', 'יוסף יצחק כאצמן', 'יוסף יצחק כצמאן', 'יוסף כצמן', 'הרב כצמאן', 'הרב כאצמן', en=['Yosef Katzman']),
    _n(3, 'מאיר אשכנזי'),
    _n(4, 'זלמן לייב מארקאוויטש'),
    _n(5, 'נפתלי ערלנגר', 'נפתלי ארלנגר', 'נפתלי ערלאנגער'),
    _n(6, 'זושא וולף', 'זושא וואלף'),
    _n(7, None, en=['Yitzchok Minkowicz', 'Yitzchak Minkowicz']),
    _n(8, 'יחזקאל קרישבסקי'),
    _n(9, 'שמואל אבצן', en=['Shmuel Avtzon'], note='not unified 88 (Gershon) or 91 (Yonah) Avtzon'),
    _n(10, 'יצחק גולדברג', 'יצחק גולדבערג', maybe_unified=120),
    _n(11, 'זושא הורביץ'),
    _n(12, 'חיים ליבערמאן', 'חיים ליבערמן', 'חיים ליברמן'),
    _n(13, 'מנחם מענדל גרונר', 'מנחם מנדל גרונר', 'מנדל גרונר'),
    _n(14, 'שמואל לו', en=['Shmuel Lew']),
    _n(15, 'גדליה אובערלנדער', "גדלי' אבערלאנדער", 'גדליה אובערלנדר', 'גדליה אוברלנדער', 'גדליה אוברלנדר',
       note='not unified 152 (Boruch Oberlander)'),
    _n(16, 'אהרן ברייער'),
    _n(17, 'יעקב שוויכה'),
    _n(18, 'מנחם מענדל קפלן', 'מענדל קפלן', en=['Mendel Kaplen', 'Mendel Kaplan']),
    _n(19, 'צבי ווייס', 'נפתלי צבי ווייס'),
    _n(20, 'יוסף יצחק גורביץ'),
    _n(21, 'קלמן וויינפעלד'),
    _n(22, 'דוד אבא זלמנוב'),
    _n(23, 'יוסף חיים קנטור', en=['Yosef Kantor', 'Yosef Chaim Kantor']),
    _n(24, 'מנחם מענדל גורדון', 'מנחם מנדל גורדון'),
    _n(25, 'יוסף יצחק בוטמן'),
    _n(26, 'יוסף יצחק גאנזבורג', 'יוסף יצחק גנזבורג'),
    _n(27, 'מיכל וישצקי', 'מיכל ווישצקי'),
    _n(28, 'סימון יעקובסון', en=['Simon Jacobson']),
    _n(29, 'מרדכי פרקש', en=['Mordechai Farkash'], note='not unified 85 (Asher) or 34 (Yekusiel) Farkash'),
    _n(30, 'שלמה חיים פלדמן'),
    _n(31, 'מאיר לעווינגער'),
    _n(32, 'יוסף יצחק גולדברג'),
    _n(33, 'נחום גרינוואלד'),
    _n(34, 'אהרן גינסבורג', 'אהרן גינזבורג', maybe_unified=118),
    _n(35, 'אפרים דמיחובסקי'),
    _n(36, 'ראובן לי'),
    _n(37, 'לוי יצחק רסקין', en=['Levi Yitzchak Raskin']),
    _n(38, 'שלמה זלמן העכט'),
    _n(39, 'שמואל פרסמן'),
    _n(40, 'נחמן יוסף וילהלם'),
    _n(41, 'משה אורנשטיין'),
    _n(42, 'צבי הירש רסקין'),
    _n(43, None, en=['Naftali Silberberg']),
    _n(44, 'שלמה גלפרין'),
    _n(45, 'מנחם מענדל גרינפלד'),
    _n(46, 'מרדכי שמואל אשכנזי'),
    _n(47, 'לייבל גרונר', note='the Rebbe\'s secretary; also the subject of memorial titles'),
    _n(48, 'משה סלבטיצקי', note='not unified 45 (Shabsai Slavaticki)'),
    _n(49, 'אברהם ברוך פעווזנער'),
    _n(50, 'יצחק אייזיק לנדא', note='not unified 142 (Chaim Yitzchok Isaac Landau)'),
    _n(51, 'מנחם מענדל איצינגער', 'מנחם מענדל איטצינגער'),
    _n(52, 'חיים דלפין', 'חיים דאלפין'),
    _n(53, 'דוד שלאמע'),
    _n(54, 'יהודה קרינסקי', 'חיים יהודה קרינסקי', en=['Yehuda Krinsky']),
    _n(55, 'יוסף מינקאוויטש', en=['Yosef Minkowitz', 'Yosef Minkowicz']),
    _n(56, 'ישעי יוסף בעק', "ישעי' יוסף בעק"),
    _n(57, 'ברוך אהרן הוס'),
    _n(58, 'חיים שפירא', en=['Chaim Schapiro']),
    _n(59, None, en=['Moshe Weinberger']),
    _n(60, 'אליעזר ברוד'),
    _n(61, 'אברהם שמטוב', en=['Avrohom Shemtov', 'Avraham Shemtov']),
    _n(62, 'ישראל מרילוס'),
    _n(63, 'לוי יצחק גרליק', en=['Levi Garelik']),
    _n(64, 'שלום משה פלטיאל'),
    _n(65, 'חיים שלמה דיסקין'),
    _n(66, 'אלישע שפירא'),
    _n(67, 'יוסף יצחק נעמינאוו'),
    _n(68, 'זלמן גורליק'),
    _n(69, 'ישראל בעק'),
    _n(70, 'יעקב יהודה העכט', en=['JJ Hecht']),
    _n(71, 'נחום קפלן', en=['Nochum Kaplan']),
    _n(72, 'יהודה לייב שפירא'),
    _n(73, 'ברוך כהנא'),
    _n(74, 'מרדכי מנשה לאופר'),
    _n(75, 'יעקב גולדשמיד'),
    _n(76, 'משה קוטרלסקי'),
    _n(77, None, en=['Shais Taub']),
    _n(78, 'ישראל שמוטקין'),
    # 2026-12-30 (owner: "a ton of those have a speaker in the title name"): the teachers and guests the titles name in full
    # whom the table did not have, down to one video each; docs/speakers.md "Every full name". In the channel's order.
    _n(79, 'יצחק ערד'),
    _n(80, 'שלמה סגל', note='not unified 167 (Yosef) or 1702 (Sholom Dovid) Segal'),
    _n(81, None, en=['Yisroel Altein']),
    _n(82, 'שמואל בוטמן', en=['Shmuel Butman']),
    _n(83, 'יוסף יצחק גרונר', 'יוסי גרונר', en=['Yosef Yitzchok Groner', 'Yosef Yitzchak Groner', 'Yosef Yizchok Groner', 'Yossi Groner'],
       note='the channel writes him Yosef Yitzchok and Yossi'),
    _n(84, None, en=['Sholom Ber Lipsker', 'Sholom Ber Lipskar', 'Shulem Ber Lipsker']),
    _n(85, 'נחום אברהם יעקובוביץ', 'נחום יעקובוביץ'),
    _n(86, 'מנחם ברוד', note='not new 60 (Eliezer Brod)'),
    _n(87, 'שמואל מנחם שניאורסון', 'שמואל שניארסון'),
    _n(88, 'שמואל קטן'),
    _n(89, 'אליהו שוויכה', note='not new 17 (Yakov Shvicha)'),
    _n(90, None, en=['Yosef Lew']),
    _n(91, 'מענדל כהן', en=['Mendel Cohen', 'Mendel Choen']),
    _n(92, None, en=['Yehuda Teichtel', 'Yehuda Tiechtel']),
    _n(93, None, en=['Reuven Wolf']),
    _n(94, 'ניסן דובאוו', en=['Nissan Dovid Dubov', 'Nissan David Dubov']),
    _n(95, None, en=['Noam Wagner', 'Noem Wagner']),
    _n(96, 'זלמן ירוסלבסקי', 'שניאור זלמן ירוסלבסקי', 'זלמן ירולבסקי'),
    _n(97, None, en=['Sholom Ber Avtzon', 'Shalom Dovber Avtzon', 'Shulem Ber Avzen'], note='not unified 88 (Gershon), 91 (Yonah) or new 9 (Shmuel) Avtzon'),
    _n(98, 'מרדכי ליפסקר'),
    _n(99, None, en=['Yisroel Goldstein']),
    _n(100, None, en=['Yosef Yitzchak Schwei']),
    _n(101, 'הלל זלצמן'),
    _n(102, 'חיים זקס'),
    _n(103, 'אלישיב הכהן קפלון', 'אלישיב קפלון'),
    _n(104, 'מנחם והבה'),
    _n(105, 'יהושע בלאזנשטיין'),
    _n(106, 'יונה יעקובוביץ'),
    _n(107, 'יוסף שמואל גרליצקי', 'יוסף גרליצקי', 'יוסף גערליצקי', note='with and without his second name'),
    _n(108, None, en=['Sholom Ber Leviten', 'Shulem Ber Leviten']),
    _n(109, 'מאיר הארליג', 'מאיר הרליג', en=['Meir Harlig']),
    _n(110, None, en=['Shimon Hecht']),
    _n(111, 'שאול וילהעלם', 'שאול וילהלם'),
    _n(112, 'שאול אלתר'),
    _n(113, None, en=['Yitzchok Hanoka']),
    _n(114, 'שלום דוכמאן'),
    _n(115, 'יוסף קעסלער'),
    _n(116, 'פנחס חיים גרינוואלד', note='not new 33 (Nochum Greenwald)'),
    _n(117, None, en=['Yitzi Lowenthal']),
    _n(118, 'עמרם מלכא'),
    _n(119, None, en=['Yossi Friedman']),
    _n(120, 'לוי יצחק סופר'),
    _n(121, 'מנחם מענדל גורביץ'),
    _n(122, 'אליהו נתן סילברבערג'),
    _n(123, 'פנחס אבוחצירא'),
    _n(124, 'בן ציון טווערסקי'),
    _n(125, 'חיים אהרן חזן', 'חיים חזן', en=['Chaim Chazan'], note='with and without his second name'),
    _n(126, 'ברוך מאסקאוויטש'),
    _n(127, 'שלום פאלאק'),
    _n(128, 'יוסף רויזענפעלד'),
    _n(129, 'מנחם מענדל אשכנזי', note='beside Meir (3) and Mordechai Shmuel (46) Ashkenazi'),
    _n(130, None, en=['Yussie Zakutinsky']),
    _n(131, 'חיים דוד סגל'),
    _n(132, 'דוד פורסט'),
    _n(133, 'יוסף יצחק הבלין', note='not unified 130 (Moshe Havlin)'),
    _n(134, 'משה יצחק פורסט'),
    _n(135, 'מנחם מרדכי קעניג'),
    _n(136, 'יצחק גולדשמיד', note='not new 75 (Yakov Goldschmid)'),
    _n(137, 'יהונתן רייניץ'),
    _n(138, 'הלל אניקסטר'),
    _n(139, 'שמואל מישולובין'),
    _n(140, 'אליעזר זאקליקובסקי', en=['Leizer Zaklikovsky']),
    _n(141, None, en=['Ben Tzion Krasnianski']),
    _n(142, 'פנחס וואלעך'),
    _n(143, 'בנימין ברייער'),
    _n(144, None, en=['Moshe Bogomilsky']),
    _n(145, None, en=['Shmaya Shmotkin']),
    _n(146, 'יהושע רבינוביץ'),
    _n(147, 'יעקב גולדברג'),
    _n(148, None, en=['Yaakov Zirkind']),
    _n(149, 'מנחם מענדל פעלער', en=['Menachem Mendel Feller'], note='not unified 115 (Moshe Feller)'),
    _n(150, None, en=['Menachem Mendel Azimov']),
    _n(151, None, en=['Shlomo Bistritzky']),
    _n(152, None, en=['Yehoshua Hecht', 'Yeshuah Hecht']),
    _n(153, 'ליפא קורצוויל'),
    _n(154, 'יהודה צדקה'),
    _n(155, 'יצחק פלקסר'),
    _n(156, 'דובער אליעזרוב'),
    _n(157, 'אליהו שמרלר'),
    _n(158, 'דוד יוסף'),
    _n(159, None, en=['Yossi Spalter']),
    _n(160, None, en=['Yisrael Kesselman']),
    _n(161, None, en=['Fitchke Itkin']),
    _n(162, 'דניאל אלתר', 'דניאל אלטר', 'דניאל חיים אלטר', 'חיים דניאל אלטר', note='head of Yeshivas Pnei Menachem; the channel turns his two first names around'),
    _n(163, 'אברהם בן שמעון'),
    _n(164, None, en=['Dovber Pinson', 'Dov Ber Pinson']),
    _n(165, 'ישראל מאיר לאו'),
    _n(166, None, en=['Nochem Pinson']),
    _n(167, 'שלמה משה עמאר'),
    _n(168, 'יצחק מאיר סגל'),
    _n(169, None, en=['Benjy Stock']),
    _n(170, 'אהרן דלפין', 'אהרן דאלפין', 'אהרן הלל דלפין', note='not new 52 (Chaim Dalfin)'),
    _n(171, 'מאיר אליהו טייטלבוים'),
    _n(172, 'מאיר דייטש', note='not unified 58 (Chaim Shalom Deitch)'),
    _n(173, 'נחמן דוד וילהלם', note='not new 40 (Nachman Yosef Wilhelm)'),
    _n(174, None, en=['Chaim Shmuel Friedman']),
    _n(175, 'חיים הלל רסקין'),
    _n(176, 'יעקב מנדלסון'),
    _n(177, 'ישעי דוד קנאלל'),
    _n(178, 'מאיר מאזוז'),
    _n(179, 'אליקים וואלף'),
    _n(180, 'דוד בייטש'),
    _n(181, 'מרדכי גורליק', note='beside Zalman (68) and Yerachmiel Gorelik'),
    _n(182, 'חיים הבר', note='not unified 11 (Shmuel Heber)'),
    _n(183, 'אלחנן משה נחמנסון'),
    _n(184, 'נפתלי הערץ פבזנר'),
    _n(185, 'זאב הלפרין'),
    _n(186, 'בנימין זילברשטרוים'),
    _n(187, 'יוסף אלפרוביץ'),
    _n(188, 'נפתלי לוונטל'),
    _n(189, 'שלמה יהודה בארי', 'הינוקא'),
    _n(190, 'אברהם יצחק וולפסאן'),
    _n(191, 'יוסף יצחק קמינצקי'),
    _n(192, 'חיים משה ברגשטיין'),
    _n(193, 'שלום בער בוטמן', note='beside Shmuel (82) and Yosef Yitzchok (25) Butman'),
    _n(194, 'מרדכי מענטליק'),
    _n(195, None, en=['Fievish Vogel']),
    _n(196, 'זלמן גוראריה'),
    _n(197, 'ישכר שלמה טייכטל', 'שלמה טייכטל', note='with and without his first name'),
    _n(198, 'שלום בער גורקאוו', en=['Sholom Ber Gurkov', 'Sholom Ber Gurkovs']),
    _n(199, 'ישראל נח וואגעל', en=['Yisroel Noach Vogel', 'Yisrael Noach Vogel', 'Yisroel Vogel']),
    _n(200, 'יוסף צבי צירקוס'),
    _n(201, 'מענדל יוזביץ'),
    _n(202, 'יוסף זילברשטיין'),
    _n(203, None, en=['Tuvia Kasimov']),
    _n(204, 'יצחק דוד גרוסמן'),
    _n(205, 'לוי יעקובסון', en=['Levi Jacobson']),
    _n(206, 'מרדכי אליהו'),
    _n(207, 'אליהו וולף', 'אלי וולף'),
    _n(208, 'אברהם מרדכי אלתר', 'אברהם מרדכי אלטר'),
    _n(209, 'משה גרוזמן'),
    _n(210, 'אפרים יאלעס'),
    _n(211, 'רפאל דובאוו'),
    _n(212, 'פסח שמערלינג'),
    _n(213, None, en=['Oshi Deren'], note='not unified 109 (Yisroel Deren)'),
    _n(214, 'טוביה בלוי'),
    _n(215, 'מנחם מענדל איידלמאן'),
    _n(216, 'יוסף רייצס'),
    _n(217, 'אהרן שפירא'),
    _n(218, 'זושא גורליק'),
    _n(219, 'בן ציון קארף'),
    _n(220, None, en=['Elimelech Muskal']),
    _n(221, 'אברהם אלטיין'),
    _n(222, 'קלמן בר'),
    _n(223, 'שלום בער אדרי'),
    _n(224, 'שמואל קפלן'),
    _n(225, 'ידידיה איינהארן'),
    _n(226, 'מענדל פוטאש'),
    _n(227, 'חיים לוי גאלדשטיין'),
    _n(228, 'מרדכי שטערנברג'),
    _n(229, 'יוסף יצחק בוקיעט'),
    _n(230, 'אברהם אזדאבא'),
    _n(231, 'ישראל אלפנביין'),
    _n(232, 'שלום בער כהן', 'שלום בער הכהן'),
    _n(233, 'שמחה יצחק זאיאנץ'),
    _n(234, 'אליהו זילברשטיין'),
    _n(235, 'ישראל סגל'),
    _n(236, 'חיים מאיר הגר'),
    _n(237, 'יואב אקריש'),
    _n(238, 'יעקב מאיר שטערן'),
    _n(239, None, en=['Chay Amar']),
    _n(240, None, en=['Herschel Zolty']),
    _n(241, 'יחיאל מיכל שטיינמץ'),
    _n(242, None, en=['Eli Mansour']),
    _n(243, None, en=['Leibel Wulliger']),
    _n(244, 'איסר שפינגר'),
    _n(245, 'ברוך בועז יורקוביץ'),
    _n(246, 'יוסף יצחק כץ'),
    _n(247, 'שלום בער גורארי'),
    _n(248, 'חיים פרוס'),
    _n(249, 'ברוך לבנוני'),
    _n(250, 'אליהו אלחרר'),
    _n(251, None, en=['Levi Shemtov']),
    _n(252, None, en=['Yossi Gerlig']),
    _n(253, 'יצחק אקסלרוד'),
    _n(254, None, en=['Hershel Krinsky']),
    _n(255, 'לוי גרינבערג'),
    _n(256, 'לוי וויינבערג'),
    _n(257, 'מרדכי שיין'),
    _n(258, None, en=['Asi Spiegel']),
    _n(259, 'אלקנה שמוטקין'),
    _n(260, 'גדליה כץ'),
    # rebbes the titles name by their office (`_n` name_he with the title: unified puts no הרב before it)
    _n(261, 'אדמו"ר מבישטנא', en=['Bishtener Rebbe'], note='5783-5787, five farbrengens'),
    _n(262, 'אדמו"ר מקאסוב', en=['Kossover Rebbe']),
    _n(263, 'אדמו"ר מלעלוב', en=['Lelover Rebbe'], note='Boro Park, 5785'),
    _n(264, 'אדמו"ר מרחמסטריווקא', en=['Rachmastrivka Rebbe'], note='Crown Heights, 5786'),
    _n(265, 'אדמו"ר מאמשינאוו', en=['Amshinover Rebbe'], note='of the United States, 5787'),
    _n(266, 'גרשון מענדל גרליק', note='not new 63 (Levi Garelik)'),
    _n(267, 'שלום דובער לבקובסקי', note='not unified 20017 (Shneur Zalman Labkowsky)'),
]

DECEASED = ('עה', 'זל', 'זצל', 'נע', 'obm', 'ah', 'zl', 'ztl')
# a panel has several speakers by definition (rule 4c)
PANEL = re.compile(r'פאנל|panel|panal', re.I)
# words that make a title a memorial or an interview about someone (rule 4b), matched in the raw title
MEMORIAL = re.compile(r'שלושים|שלשים|יארצייט|(?:זיכרונות|זכרונות) מ|קווים לדמותו|לע"נ|לעילוי נשמת|ראיון עם|'
                      r'shloshim|sloshim|yahrzeit|yartzeit|zicronos of|zichronos of|memories|iluy nishmas|interview',
                      re.I)


def en_variants(speakers):
    """{enorm variant: speaker_id} from unified name_en, built like chasidut's Hebrew variants."""
    owners = {}
    for r in speakers:
        if not r.get('is_person', True) or not r.get('name_en'):
            continue
        words = enorm(re.sub(r'\([^)]*\)', ' ', r['name_en'])).split()
        while words and words[0] in EN_TITLES:
            words = words[1:]
        vs = {' '.join(words)} if len(words) >= 2 else set()
        if len(words) >= 3:
            vs.add(words[0] + ' ' + words[-1])
        for v in vs:
            owners.setdefault(enorm(v), set()).add(r['speaker_id'])
    return {v: next(iter(s)) for v, s in owners.items() if len(s) == 1}


def speaker_variants(speakers):
    """{normalised variant: ('u', speaker_id) | ('n', new_speaker id)}; Hebrew keys in norm form, English in enorm.

    Since 2026-12-21 unified has a speaker row for most of NEW_SPEAKERS (method `source_teacher`, `source_ids`
    ['ytchassidus:<n>']). Those rows are left out here: NEW_SPEAKERS keeps finding them with every spelling, and
    archive_ids.py maps the new speaker to its unified id. Source teachers from other sources stay in."""
    speakers = [r for r in speakers if not (r.get('method') == 'source_teacher'
                                            and any(x.startswith('ytchassidus:') for x in r.get('source_ids') or []))]
    v = {k: ('u', sid) for k, sid in _chasidut.speaker_variants(speakers).items()}
    v.update({k: ('u', sid) for k, sid in en_variants(speakers).items()})
    for name, sid in ALIASES.items():
        v[norm(name)] = ('u', sid)
    for name, sid in ALIASES_EN.items():
        v[enorm(name)] = ('u', sid)
    for s in NEW_SPEAKERS:
        for k in [norm(x) for x in [s['name_he'] or ''] + s['variants'] if x] + [enorm(x) for x in s['en']]:
            if k in v and v[k] != ('n', s['id']):
                raise ValueError(f'new speaker {s["id"]} variant {k!r} is already {v[k]}')
            v[k] = ('n', s['id'])
    return v


def matches(text, variants):
    """(texts, [(script, start, end, person)]): every variant found in norm(text) (Hebrew) or enorm(text)
    (English), less those lying inside a longer match in the same script."""
    texts = {'he': norm(text), 'en': enorm(text)}
    found = []
    for k, who in variants.items():
        sc = 'en' if _is_en(k) else 'he'
        t = texts[sc]
        i = t.find(k)
        while i >= 0:
            found.append((sc, i, i + len(k), who))
            i = t.find(k, i + 1)
    keep = [m for m in found if not any(o[0] == m[0] and o[1] <= m[1] and m[2] <= o[2] and o[2] - o[1] > m[2] - m[1]
                                        for o in found)]
    return texts, sorted(set(keep))


def person_from_text(text, variants):
    """(person or None, sorted persons named): rules 3-4 of the module docstring. A person is ('u', id) or ('n', id)."""
    texts, ms = matches(text, variants)
    persons = sorted({m[3] for m in ms})
    if PANEL.search(text or ''):
        return None, persons

    def mourned(p):
        return all(texts[sc][e:].split()[:1] and texts[sc][e:].split()[0] in DECEASED
                   for sc, b, e, w in ms if w == p)
    if len(persons) == 1:
        if mourned(persons[0]) and MEMORIAL.search(text or ''):
            return None, persons
        return persons[0], persons
    if len(persons) > 1:
        living = [p for p in persons if not mourned(p)]
        if len(living) == 1:
            return living[0], persons
    return None, persons


# a name after one of these words is what a title is about, not one of its speakers (rule 4d); in norm / enorm form
ABOUT = {norm(w).strip() for w in ('של', 'על', 'אודות', 'לדמותו', 'נשמת', 'לענ', 'מאחרי')} | {'about', 'of', 'on', 'nishmas', 'for'}
TITLES_HE = {norm(w).strip() for w in ('הרב', "ר'", 'רבי', 'הרהח', 'הגהח', 'הרהג', 'הרהת')}


def several_from_text(text, variants):
    """[person, ...] in the title's order when it names two or more speakers (rule 4d), else []. Left out: a mourned
    person (rule 4) and one the title is about (ABOUT). A panel gives none (rule 4c): its titles rarely name everybody."""
    texts, ms = matches(text, variants)
    if PANEL.search(text or ''):
        return []
    out = []
    for sc, b, e, who in sorted(ms, key=lambda m: (m[0] != 'he', m[1])):
        after, before = texts[sc][e:].split(), texts[sc][:b].split()
        while before and (before[-1] in TITLES_HE or before[-1] in EN_TITLES):
            before.pop()
        if after[:1] and after[0] in DECEASED or before and before[-1] in ABOUT:
            continue
        if who not in out:
            out.append(who)
    return out if len(out) > 1 else []


def speaker_from_text(text, variants):
    """(unified speaker_id or None, sorted unified speaker ids named)."""
    p, persons = person_from_text(text, variants)
    return (p[1] if p and p[0] == 'u' else None), [w[1] for w in persons if w[0] == 'u']


def new_speaker_from_text(text, variants):
    """Local new-speaker id (NEW_SPEAKERS) or None."""
    p, _ = person_from_text(text, variants)
    return p[1] if p and p[0] == 'n' else None


def new_speakers_table():
    """NEW_SPEAKERS as rows for data/new_speakers (counts are added by build.py)."""
    return [{'new_speaker': s['id'], 'name_he': s['name_he'], 'name_en': s['en'][0] if s['en'] else None,
             'variants_he': s['variants'] or None,
             'variants_en': s['en'] or None, 'maybe_unified': s['maybe_unified'], 'note': s['note']}
            for s in NEW_SPEAKERS]


def playlist_speaker(title, member_keys, variants, min_members=3, min_share=0.9, min_named=0.5):
    """A playlist's teacher: (key, method) or (None, None).

    key is ('u', unified speaker_id) or ('n', new speaker id). method 'title': the playlist title names exactly one
    unified speaker (speaker_from_text). method 'members': otherwise, at least `min_members` of its videos carry a
    speaker of their own and at least `min_share` of those are one speaker, and he is named by at least `min_named` of all
    its videos (`member_keys` holds None for a video that names nobody). Checked 2026-12-18 on videos
    whose own title names a teacher: the playlist's teacher agrees on 5,862 and disagrees on 12.
    Silence counts since 2026-12-22: 'מאמרים של ראש השנה' (17 videos, 4 of them naming Reb Yoel Kahn) had given him the
    other 13, all other teachers' by their own descriptions. Measured on the silent videos of every `members` playlist
    whose description names someone: under half named, 0 of 13 right (that playlist, 24% named); half or more, 24 of 24
    (16 playlists, 55% to 98% named)."""
    sid, _ = speaker_from_text(title or '', variants)
    if sid:
        return ('u', sid), 'title'
    ks = [k for k in member_keys if k]
    if len(ks) >= min_members:
        top = max(set(ks), key=ks.count)
        if ks.count(top) / len(ks) >= min_share and ks.count(top) / len(member_keys) >= min_named:
            return top, 'members'
    return None, None


# The channel's donation appeal, appended to about half its descriptions (6,109 watch pages, 2026-12-20: 3,087
# carry the English line, 3,053 the Hebrew one, 2,164 the cardknox link, 889 the square link; 37 more glue the
# Hebrew line to the link). A line that is nothing but these pieces is dropped; nothing else in a description is.
DONATION_LINE = re.compile(
    r'^\s*(?:To donate or for dedications to continue the holy work|לנדבות והקדשות להמשיך את עבודת הקודש)?\s*'
    r'(?:https?://(?:secure\.cardknox\.com/chassidusonline|square\.link/u/czg46iBz)\S*)?\s*$')


def strip_donation(text):
    """(description without the donation appeal's lines, True if any was dropped). Blank lines left at the
    ends are trimmed; '' becomes None."""
    if not text:
        return None, False
    keep, dropped = [], False
    for ln in text.split('\n'):
        if ln.strip() and DONATION_LINE.match(ln):
            dropped = True
            continue
        keep.append(ln)
    out = '\n'.join(keep).strip()
    return out or None, dropped
