"""Source teachers: unified speakers who come from a source other than otzer and HM (2026-12-21). Not a stage: the
`speakers` stage calls `plan` after it has built the otzer/HM rows and before the `name_en:` overrides. Tests:
`python3 -I scripts/test_source_speakers.py`. Doc: docs/speakers.md "Source teachers".

Owner, 2026-12-21: the teachers the @chassidus channel names whom the archive did not have "add them as archive
speakers, along with Baras". The teachers come from four tables, each with the source's own stable local id:

    baras         baras/sync.json `speaker`                      Rabbi Baras (local id 1)
    ytchassidus   ytchassidus/data/new_speakers `new_speaker`  the channel's teachers (ytchassidus/docs/speakers.md)
    chasidut      chasidut/data/new_speakers.json `new_speaker`     names video.chasidut.net's titles give (hand-made)
    drives        drive-sync/data/new_speakers.json `new_speaker`   names the copied Drives' files, and the linked
                                                                    sources' catalogs, give (hand-made)

Rule, for each teacher:
1. **Screen.** Its Hebrew name and spellings against every otzer/HM speaker and every other source teacher with the
   speakers stage's own pair rule (`speakers.pair_class`: exact, strong, weak; surname-only is a different person),
   and its English names against every speaker's `name_en` (the same first and last word). A hit is a possible
   same person.
2. **Decision.** `DECISIONS[(source, local id)]`, by hand, with the evidence in its note:
   - `merge`: the teacher is an existing speaker. No row is made; the speaker's `source_ids` lists the teacher, so the
     source can point its rows at that speaker (`source_teacher_merged`).
   - `new`: the screen's hit is someone else (the note says why); the row is made.
   - `review`: unclear. No row is made, the source keeps showing the name only, and the teacher is listed in
     docs/speakers.md for the owner.
   A teacher with no hit and no decision gets a row. A teacher with a hit and no decision is held as `review`
   (reason `undecided`), so a new teacher in a resync is never created on top of a possible namesake unseen;
   test_source_speakers.py fails until it is decided.
3. **Row.** `speaker_id` = ids.speaker_id_source(source, local id); `method` `source_teacher`; `source_ids`
   [`<source>:<local id>`]; `name_he` the source's spelling with the title הרב (the channel's and the site's titles
   call every teacher הרב; Baras: his sync.json name); `name_en` below. otzer/HM columns empty, counts 0.

`name_en` (`name_en_method`):
- `source`: the source's own English spelling (the channel's English titles, `new_speakers.json` `name_en`; Baras's
  sync.json `name_en`), with `Rabbi ` put in front when it has no title, as speaker_names.from_tags does.
- `transliteration`: no English in the source. Derived from the Hebrew name word by word through `WORDS`, a hand
  table; its first names are spelled as the archive's own speakers spell them (test_source_speakers.py checks each
  against the HM names, word aligned), and `Rabbi ` put in front. A word not in the table gives null.
"""
import collections
import re

import ids
import norm

METHOD = 'source_teacher'
SOURCES = ('baras', 'ytchassidus', 'chasidut', 'drives')
TITLE_HE = 'הרב '
REBBE_HE = 'אדמו"ר '
TITLE_EN = re.compile(r"^(rabbi|reb|rav|r')\s", re.I)
SCREEN_CLASSES = ('exact', 'strong', 'weak')

# (source, local id) -> (decision, speaker id(s), note). `merge` names one speaker id (an otzer/HM speaker or another
# source teacher's id); `review` the candidate ids; `new` None. Checked 2026-12-21 against unified's speakers with
# speakers.pair_class and chasidut's SpeakerNames (archive_rules.py), the channel's and chasidut's titles, and the
# speaker that chasidut.net's copy of the same audio already carries (ytchassidus audio_pass `skipped_copy`).
DECISIONS = {
    ('ytchassidus', 10): ('merge', 120, "יצחק גולדברג / גולדבערג is HM's ר' יצחק גאלדבערג (strong: same name, Yiddish "
                          "spelling); HM 120 has the 3 Tammuz 5778 farbrengen the channel also has, and chasidut credits "
                          "the 4 chasidut copies of the channel's videos to 120"),
    ('ytchassidus', 19): ('merge', 1557, "צבי ווייס is otzer's הרב הערשל ווייס (strong: הערשל is the Yiddish for צבי); "
                          "chasidut already credits 6 chasidut copies of the channel's videos to 1557 "
                          "(title_first_name_alias), so the same audio keeps one speaker. The channel's longer form "
                          "נפתלי צבי ווייס is one of its spellings"),
    ('ytchassidus', 20): ('merge', 127, "יוסף יצחק גורביץ is HM's ר' יוסף יצחק גורעוויטש (the same name, Yiddish "
                          "spelling of the surname); chasidut credits the chasidut copy to 127"),
    ('ytchassidus', 30): ('new', None, "שלמה חיים פלדמן is not HM's ר' שלום פעלדמאן (114): שלמה is not שלום (the pair "
                          "rule's weak hit is the shared consonant skeleton), and 114 is mourned (ע\"ה) in a 5770 title "
                          "on the channel while 30 speaks there in 5782-5785"),
    ('ytchassidus', 32): ('review', [120], "יוסף יצחק גולדברג (2 farbrengens 5784 and 5787, Tiferes Dovid, Monsey): "
                          "the same surname as 120 ר' יצחק גאלדבערג with one more first name (weak). Not the same "
                          "titles as 120's; nothing says whether he is 120"),
    ('ytchassidus', 34): ('merge', 118, "אהרן גינסבורג / גינזבורג is HM's ר' אהרן גינסבערג (strong); the channel's one "
                          "English title for him, 'Rabbi Aron Ginsberg', already matched 118, and chasidut credits the "
                          "3 chasidut copies to 118"),
    ('ytchassidus', 35): ('merge', 1552, "אפרים דמיחובסקי is otzer's הרב פישל דמיחובסקי (פישל is the Yiddish for "
                          "אפרים; the surname is rare); chasidut credits the 2 chasidut copies to 1552 "
                          "(title_first_name_alias)"),
    ('ytchassidus', 49): ('merge', 55, "אברהם ברוך פעווזנער is HM's ר' אברהם ברוך פבזנר (Yiddish spelling, וו for ב; "
                          "chasidut's NAME_HAND); chasidut credits the chasidut copy to 55"),
    ('ytchassidus', 50): ('merge', 142, "יצחק אייזיק לנדא is HM's ר' חיים יצחק אייזיק לנדא (weak: his name less the "
                          "first first name; chasidut's title_speaker_name). HM 142's items are the 19 Kislev 5782 "
                          "melave malka, and the channel has his 'מלוה מלכה הכנה לי\"ט כסלו' of 5782; chasidut credits "
                          "2 of the 3 chasidut copies to 142"),
    ('ytchassidus', 67): ('merge', 151, "יוסף יצחק נעמינאוו is HM's ר' יוסף יצחק נעמענאוו (strong: one vowel letter); "
                          "the channel's 'הרב יוסף יצחק נעמאנאוו' already matched 151"),
    ('ytchassidus', 72): ('review', [12], "יהודה לייב שפירא (3 videos, 5780-5781: Likkutei Sichos, the Rogatchover) "
                          "may be 12 ר' ליבל שפירא (ליבל is a short form of יהודה לייב), whom the channel always calls "
                          "'הרב לייבל שפירא' (300+ videos: farbrengens, memories). Nothing ties the two"),
    ('chasidut', 3): ('review', [10075], "יעקב גולדשמיט may be the channel's יעקב גולדשמיד (new teacher 75): the same "
                      "first name, the surname spelt with ט for ד. One Likkutei Sichos class"),
    ('chasidut', 6): ('review', [10015], "גדליה אוברלנד is almost certainly the channel's גדליה אובערלנדער (new "
                      "teacher 15, halacha; the surname cut short): a halacha class like his. Left for the owner "
                      "because the spelling is not one of his"),
    ('chasidut', 11): ('review', [72], "מנדל פרלוב may be HM's ר' מענדל פערלאוו (72): the same first name, the "
                       "surname spelt with ב for וו. One talk"),
    ('chasidut', 21): ('review', [158], "יהודה לייב פויזנער may be HM's ר' לייבל פוזנער (158; ליבל is a short form of "
                       "יהודה לייב). One account of 10 Shevat 5710"),
    ('chasidut', 22): ('review', [80, 142], "יעקב אייזיק לנדא: the surname of HM's 80 ר' יעקב לנדא and 142 ר' חיים "
                       "יצחק אייזיק לנדא, each sharing a first name (weak). One siyum HaRambam talk"),
    ('ytchassidus', 41): ('new', None, "משה אורנשטיין keeps the row he has: the hit is the Drive's משה ארונשטיין "
                          "(drives 3), held for review below"),
    ('drives', 3): ('review', [10041], "משה ארונשטיין (one farbrengen, Ashdod, Sukkos 5784) may be the channel's משה "
                    "אורנשטיין (10041) with two letters switched, or another man, Aronstein"),
    ('drives', 6): ('review', [167], "יוסף צבי סגל (one farbrengen, Beitar, 3 Tammuz) may be HM's ר' יוסף סגל (167) "
                    "with his second name. Nothing ties the two"),
    ('drives', 22): ('review', [149], "שלום בער מאצקין (one farbrengen, 19 Kislev 5768, Monsey) may be HM's ר' בערעל "
                     "מוצקין (149): בערל is the short form of שלום בער. Nothing else ties the two"),
    ('drives', 29): ('merge', 10002, "יוסף יצחק כצמן (one farbrengen, 2 Nisan 5780, Monsey) is the channel's יוסף כצמאן "
                     "(10002): the channel's own titles also write him יוסף יצחק כאצמן, the same full name"),
    ('ytchassidus', 2): ('new', None, "יוסף כצמאן keeps the row he has: the hit is the Drive's יוסף יצחק כצמן (drives 29), "
                         "merged into it above"),
    ('drives', 28): ('review', [59], "מאיר שלמה קפלן (two farbrengens, 5776 and 5779, Monsey) may be HM's ר' שלמה קפלן (59) "
                     "with a first name more. Nothing else ties the two"),
    # 2026-12-30, the full names of the channel's titles (ytchassidus/docs/speakers.md "Every full name")
    ('ytchassidus', 40): ('new', None, "נחמן יוסף וילהלם and נחמן דוד וילהלם (new teacher 173) share a first name and the "
                          "surname; each is named in full"),
    ('ytchassidus', 173): ('new', None, "נחמן דוד וילהלם is not נחמן יוסף (new teacher 40): each is named in full"),
    ('ytchassidus', 80): ('new', None, "שלמה סגל is not otzer's שלום דוד סגל (1702): שלמה is not שלום"),
    ('ytchassidus', 131): ('new', None, "חיים דוד סגל is not otzer's שלום דוד סגל (1702): another first name"),
}

# Hebrew word -> English, for `transliteration`. First names as the archive's HM speakers spell them (the commonest
# spelling word-aligned over their names; test_source_speakers.py checks it); surnames as the sound, in the spelling
# the archive or common use gives the family where there is one.
WORDS = {
    # first names
    'אברהם': 'Avrohom', 'אהרן': 'Aharon', 'אליהו': 'Eliyahu', 'אליעזר': 'Eliezer', 'אלישע': 'Elisha', 'אפרים': 'Efraim',
    'אשר': 'Asher', 'אבא': 'Aba', 'ברוך': 'Boruch', 'גדליה': 'Gedalia', 'דוד': 'Dovid', 'הירש': 'Hirsh', 'זושא': 'Zushe',
    'זלמן': 'Zalman', 'חיים': 'Chaim', 'יהודה': 'Yehuda', 'יוסף': 'Yosef', 'יחזקאל': 'Yechezkel', 'יעקב': 'Yakov',
    'יצחק': 'Yitzchok', 'ישעי': 'Yeshaya', 'ישראל': 'Yisroel', 'לוי': 'Levi', 'לייב': 'Leib', 'לייבל': 'Leibel',
    'לעמל': 'Lemel', 'מאיר': 'Meir', 'מיכל': 'Michel', 'מנחם': 'Menachem', 'מענדל': 'Mendel', 'מנדל': 'Mendel',
    'מרדכי': 'Mordechai', 'משה': 'Moshe', 'נחום': 'Nochum', 'נחמן': 'Nachman', 'נפתלי': 'Naftali', 'צבי': 'Tzvi',
    'קלמן': 'Kalman', 'ראובן': 'Reuven', 'שלום': 'Sholom', 'שלמה': 'Shlomo', 'שמואל': 'Shmuel', 'שניאור': 'Shneur',
    'אייזיק': 'Isaac', 'ירחמיאל': 'Yerachmiel', 'יהושע': 'Yehoshua', 'בצלאל': 'Betzalel', 'פינחס': 'Pinchas',
    # surnames
    'אשכנזי': 'Ashkenazi', 'מארקאוויטש': 'Markowitz', 'ערלנגר': 'Erlanger', 'וולף': 'Wolf', 'קרישבסקי': 'Krishevsky',
    'הורביץ': 'Horowitz', 'ליבערמאן': 'Lieberman', 'גרונר': 'Groner', 'אובערלנדער': 'Oberlander', 'ברייער': 'Breuer',
    'שוויכה': 'Shvicha', 'וויינפעלד': 'Weinfeld', 'זלמנוב': 'Zalmanov', 'גורדון': 'Gordon', 'בוטמן': 'Butman',
    'גאנזבורג': 'Ganzburg', 'וישצקי': 'Vishetsky', 'פלדמן': 'Feldman', 'לעווינגער': 'Levinger', 'גרינוואלד': 'Greenwald',
    'לי': 'Lee', 'העכט': 'Hecht', 'פרסמן': 'Pressman', 'וילהלם': 'Wilhelm', 'אורנשטיין': 'Ornstein', 'רסקין': 'Raskin',
    'גלפרין': 'Galperin', 'גרינפלד': 'Greenfeld', 'סלבטיצקי': 'Slavaticki', 'איצינגער': 'Itzinger', 'דלפין': 'Dalfin',
    'שלאמע': 'Shloma', 'בעק': 'Beck', 'הוס': 'Hus', 'ברוד': 'Brod', 'מרילוס': 'Marilus', 'פלטיאל': 'Paltiel',
    'דיסקין': 'Diskin', 'שפירא': 'Schapiro', 'גורליק': 'Gorelik', 'כהנא': 'Kahana', 'לאופר': 'Laufer',
    'גולדשמיד': 'Goldschmid', 'קוטרלסקי': 'Kotlarsky', 'שמוטקין': 'Shmotkin', 'מנשה': 'Menashe', 'פעווזנער': 'Pevzner',
    'מייזליש': 'Meizlish', 'מרוזוב': 'Morozov', 'דרוקמן': 'Druckman', 'זילברשטרום': 'Silberstrom', 'כהן': 'Cohen',
    'קלמנסון': 'Kalmenson', 'קירשנבוים': 'Kirschenbaum', 'העלער': 'Heller', 'גרליצקי': 'Gerlitzky',
    'גליצינשטיין': 'Glitzenstein', 'בוקיעט': 'Bukiet', 'לבקובסקי': 'Labkowsky', 'הרץ': 'Hertz', 'ביסטרצקי': 'Bistritzky',
    'לאזאר': 'Lazar', 'הייזלער': 'Heizler', 'ליפשיץ': 'Lipshitz', 'אלתר': 'Alter', 'קליין': 'Klein',
    'רוזנבוים': 'Rosenbaum', 'שיף': 'Schiff', 'גלוכובסקי': 'Gluckowsky', 'קפלן': 'Kaplan',
    # the Heichal Monsey channel's teachers (drives 15-31)
    'בערל': 'Berel', 'פנחס': 'Pinchas', 'מתתיהו': 'Matisyahu', 'עזריעל': 'Azriel', 'טובי': 'Tuvia', 'דוב': 'Dov',
    'אסטער': 'Oster', 'אלבוים': 'Elbaum', 'מינץ': 'Mintz', 'זלצמן': 'Zaltzman', 'וועבער': 'Weber', 'דובאוו': 'Dubov',
    'הערצאג': 'Herzog', 'קאנטאר': 'Kantor', 'שארף': 'Scharf', 'מאנדל': 'Mandel', 'וועטנשטיין': 'Wettenstein', 'בלייער': 'Bleier',
    # every full name in the channel's titles (2026-12-30, ytchassidus 79-260); surnames by sound, as above
    'ערד': 'Arad', 'סגל': 'Segal', 'יעקובוביץ': 'Yakubovitz', 'שניאורסון': 'Schneerson', 'קטן': 'Katan',
    'ירוסלבסקי': 'Yaroslavsky', 'ליפסקר': 'Lipsker', 'הלל': 'Hillel', 'זקס': 'Zaks', 'אלישיב': 'Elyashiv',
    'הכהן': 'Hakohen', 'קפלון': 'Kaplun', 'והבה': 'Vahaba', 'בלאזנשטיין': 'Blazenstein', 'יונה': 'Yonah',
    'שאול': 'Shaul', 'וילהעלם': 'Wilhelm', 'דוכמאן': 'Duchman', 'קעסלער': 'Kesler', 'עמרם': 'Amram', 'מלכא': 'Malka',
    'סופר': 'Sofer', 'גורביץ': 'Gurevitch', 'נתן': 'Noson', 'סילברבערג': 'Silberberg', 'אבוחצירא': 'Abuchatzeira',
    'בן': 'Ben', 'ציון': 'Tzion', 'טווערסקי': 'Twersky', 'מאסקאוויטש': 'Moskowitz', 'פאלאק': 'Pollak',
    'רויזענפעלד': 'Rosenfeld', 'פורסט': 'Furst', 'הבלין': 'Havlin', 'קעניג': 'Kenig', 'יהונתן': 'Yehonasan',
    'רייניץ': 'Reinitz', 'אניקסטר': 'Anikster', 'מישולובין': 'Mishulovin', 'וואלעך': 'Wallach', 'בנימין': 'Binyomin',
    'רבינוביץ': 'Rabinowitz', 'ליפא': 'Lipa', 'קורצוויל': 'Kurzweil', 'צדקה': 'Tzadka', 'פלקסר': 'Flakser',
    'דובער': 'Dovber', 'אליעזרוב': 'Eliezrov', 'שמרלר': 'Shmerler', 'דניאל': 'Daniel', 'שמעון': 'Shimon',
    'לאו': 'Lau', 'עמאר': 'Amar', 'טייטלבוים': 'Teitelbaum', 'דייטש': 'Deitsch', 'מנדלסון': 'Mendelson',
    'קנאלל': 'Knoll', 'מאזוז': 'Mazuz', 'אליקים': 'Elyakim', 'וואלף': 'Wolf', 'בייטש': 'Beitsh', 'הבר': 'Haber',
    'אלחנן': 'Elchonon', 'נחמנסון': 'Nachmanson', 'הערץ': 'Hertz', 'פבזנר': 'Pevzner', 'זאב': 'Zev',
    'הלפרין': 'Halperin', 'זילברשטרוים': 'Silberstrom', 'אלפרוביץ': 'Alperovitz', 'לוונטל': 'Lowenthal',
    'בארי': 'Beeri', 'וולפסאן': 'Wolfson', 'קמינצקי': 'Kaminetzky', 'ברגשטיין': 'Bergstein', 'בער': 'Ber',
    'מענטליק': 'Mentlik', 'גוראריה': 'Gurary', 'ישכר': 'Yissochor', 'טייכטל': 'Teichtel', 'צירקוס': 'Tzirkus',
    'יוזביץ': 'Yuzevitz', 'זילברשטיין': 'Silberstein', 'גרוסמן': 'Grossman', 'גרוזמן': 'Gruzman', 'יאלעס': 'Yolles',
    'רפאל': 'Refoel', 'פסח': 'Pesach', 'שמערלינג': 'Schmerling', 'טוביה': 'Tuvia', 'בלוי': 'Blau',
    'איידלמאן': 'Eidelman', 'רייצס': 'Reitzes', 'קארף': 'Korf', 'אלטיין': 'Altein', 'בר': 'Bar', 'אדרי': 'Edri',
    'ידידיה': 'Yedidya', 'איינהארן': 'Einhorn', 'פוטאש': 'Potash', 'גאלדשטיין': 'Goldstein', 'שטערנברג': 'Sternberg',
    'אזדאבא': 'Ezdaba', 'אלפנביין': 'Elfenbein', 'שמחה': 'Simcha', 'זאיאנץ': 'Zajac', 'הגר': 'Hager', 'יואב': 'Yoav',
    'אקריש': 'Akrish', 'שטערן': 'Stern', 'יחיאל': 'Yechiel', 'שטיינמץ': 'Steinmetz', 'איסר': 'Isser',
    'שפינגר': 'Springer', 'בועז': 'Boaz', 'יורקוביץ': 'Yurkowitz', 'כץ': 'Katz', 'גורארי': 'Gurary', 'פרוס': 'Prus',
    'לבנוני': 'Levanoni', 'אלחרר': 'Elharar', 'אקסלרוד': 'Axelrod', 'גרינבערג': 'Greenberg', 'וויינבערג': 'Wineberg',
    'שיין': 'Shein', 'אלקנה': 'Elkana', 'גרשון': 'Gershon', 'גולדברג': 'Goldberg', 'גרליק': 'Garelik',
}


def _words(name):
    return [w for w in re.split(r"[\s]+", (name or '').replace("'", '').replace('"', '')) if w]


def transliterate(name_he):
    """'Rabbi ' + the name word by word through WORDS, or None when a word is missing. name_he has no title."""
    ws = _words(name_he)
    if not ws:
        return None
    out = [WORDS.get(w) for w in ws]
    return None if None in out else 'Rabbi ' + ' '.join(out)


def titled_en(name):
    n = ' '.join((name or '').split())
    return n if not n or TITLE_EN.match(n) or n.endswith(' Rebbe') else 'Rabbi ' + n


def teachers(baras_sync, yt_rows, ch_rows, dr_rows=None):
    """Every source teacher, in id order: dicts source, local, name_he (no title; Baras: his own, with it), names_he
    (all Hebrew spellings), name_en (the source's English or None), names_en, note."""
    out = []
    if baras_sync and baras_sync.get('speaker'):
        sp = baras_sync['speaker']
        out.append(dict(source='baras', local=1, name_he=sp['name_he'], names_he=[sp['name_he']], name_en=sp['name_en'],
                        names_en=[sp['name_en']], note='baras/sync.json speaker'))
    for r in yt_rows or []:
        names_he = [x for x in [r['name_he']] + (r.get('variants_he') or []) if x and not x.startswith(TITLE_HE)]
        out.append(dict(source='ytchassidus', local=r['new_speaker'], name_he=r['name_he'], names_he=names_he,
                        name_en=r.get('name_en'), names_en=list(r.get('variants_en') or []),
                        note=f"{r.get('items')} videos, {r.get('hours')} h"))
    for source, rows in (('chasidut', ch_rows), ('drives', dr_rows)):
        for r in rows or []:
            out.append(dict(source=source, local=r['new_speaker'], name_he=r['name_he'], names_he=[r['name_he']],
                            name_en=r.get('name_en'), names_en=[r['name_en']] if r.get('name_en') else [], note=r.get('note') or ''))
    return out


def _en_key(name):
    ws = re.sub(r"[.'\"]", '', TITLE_EN.sub('', ' '.join((name or '').split()))).casefold().split()
    return (ws[0], ws[-1]) if len(ws) >= 2 else None


def screen(t, speakers, others):
    """[(class, speaker id or 'source:local', why)]: the possible same persons of teacher t among the otzer/HM
    speakers rows and the other source teachers."""
    import speakers as S                       # the pair rule lives in the stage; imported late (no cycle at load)
    hits = []
    keys = [S._key(n) for n in t['names_he']]
    en = {k for k in (_en_key(n) for n in t['names_en']) if k}
    for s in speakers:
        best = None
        for k in keys:
            c, why = S.pair_class(k, S._key(s['name_he'] or ''))
            if c in SCREEN_CLASSES and (best is None or S.RANK[c] < S.RANK[best[0]]):
                best = (c, why)
        if best:
            hits.append((best[0], s['speaker_id'], best[1]))
        elif en and _en_key(s['name_en']) in en:
            hits.append(('exact_en', s['speaker_id'], f"same English name ({s['name_en']})"))
    for o in others:
        if (o['source'], o['local']) == (t['source'], t['local']):
            continue
        best = None
        for k in keys:
            for n in o['names_he']:
                c, why = S.pair_class(k, S._key(n))
                if c in SCREEN_CLASSES and (best is None or S.RANK[c] < S.RANK[best[0]]):
                    best = (c, why)
        if best:
            hits.append((best[0], f"{o['source']}:{o['local']}", best[1]))
    return hits


def plan(speakers, teacher_list, decisions=None):
    """(rows to add, {speaker id: [source ids merged into it]}, held [dicts]) for the otzer/HM `speakers` rows.

    held: the teachers with no row: decision `review`, or a screen hit with no decision (`undecided`)."""
    decisions = DECISIONS if decisions is None else decisions
    known = {s['speaker_id'] for s in speakers}
    new_rows, merged, held = [], collections.defaultdict(list), []
    by_key = {(t['source'], t['local']): t for t in teacher_list}
    for k in decisions:
        assert k in by_key, f'decision for unknown source teacher {k}'
    for t in teacher_list:
        key = (t['source'], t['local'])
        sid = ids.speaker_id_source(*key)
        src_id = f'{key[0]}:{key[1]}'
        hits = screen(t, speakers, teacher_list)
        d = decisions.get(key)
        hit_txt = '; '.join(f'{c} {who}: {why}' for c, who, why in hits)
        if d and d[0] == 'merge':
            target = d[1]
            assert target in known or ids.split_speaker_source(target), f'{key}: merge into unknown speaker {target}'
            merged[target].append(src_id)
            continue
        if d and d[0] == 'review':
            held.append(dict(t, speaker_id=sid, reason='review', candidates=d[1], note_decision=d[2], hits=hit_txt))
            continue
        if hits and not d:
            held.append(dict(t, speaker_id=sid, reason='undecided', candidates=[h[1] for h in hits], note_decision='',
                             hits=hit_txt))
            continue
        if t['source'] == 'baras':
            name_he = t['name_he']
        else:
            # a rebbe the source names by his office ('אדמו"ר מקאסוב', 'Kossover Rebbe') has his title already
            name_he = t['name_he'] if not t['name_he'] or t['name_he'].startswith(REBBE_HE) else TITLE_HE + t['name_he']
        if t['name_en']:
            name_en, en_method = titled_en(t['name_en']), 'source'
        else:
            name_en = transliterate(t['name_he']) if t['name_he'] else None
            en_method = 'transliteration' if name_en else None
        ev = f"{src_id} ({t['name_he'] or t['name_en']}; {t['note']})"
        ev += f"; screen: {hit_txt}; decision new: {d[2]}" if d else '; screen: no archive speaker or other source teacher shares the name'
        new_rows.append({
            'speaker_id': sid, 'name_he': name_he, 'name_en': name_en, 'name_en_method': en_method,
            'otzer_term_ids': [], 'hm_author_ids': [], 'method': METHOD, 'tier': 'A', 'evidence': ev[:600],
            'otzer_classes': 0, 'otzer_hm_courtesy_classes': 0, 'hm_items': 0, 'is_person': True,
            'source_ids': [src_id],
        })
    made = {r['speaker_id'] for r in new_rows}
    for target in merged:
        assert target in known or target in made, f'merge into {target}, which is not a speaker (held or unknown)'
    return new_rows, dict(merged), held
