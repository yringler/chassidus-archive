"""Tests for ytchassidus/scripts/rules.py on real titles from the channel (docs/speakers.md).

  python3 -I ytchassidus/scripts/test_rules.py
"""
import glob, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
MONO = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import rules  # noqa: E402

speakers = []
for p in sorted(glob.glob(os.path.join(MONO, 'unified', 'data', 'speakers', 'ids-*.jsonl'))):
    with open(p, encoding='utf-8') as f:
        speakers += [json.loads(l) for l in f if l.strip()]
V = rules.speaker_variants(speakers)
NEW = {s['name_he'] or s['en'][0]: s['id'] for s in rules.NEW_SPEAKERS}


def who(title):
    """('u', speaker_id) | ('n', new_speaker) | None, through the two public functions."""
    sid, _ = rules.speaker_from_text(title, V)
    nid = rules.new_speaker_from_text(title, V)
    assert not (sid and nid), title
    return ('u', sid) if sid else ('n', nid) if nid else None


def check(title, expect):
    got = who(title)
    assert got == expect, f'{title!r}: got {got}, expected {expect}'


# --- unified speakers through the unified names (as before)
check('לקוטי שיחות חלק ו\' פרשת יתרו שיחה ב\' (שבועות) חלק ג הרב מנדל ווכטר', ('u', 82))
check('התוועדות ג\' תמוז, הרב יוסף יצחק אופן שנת תשפ"א', ('u', 36))

# --- ALIASES: this channel's spellings of unified speakers
check('פרשת השבוע  פרשת יתרו בנושא למשה רבנו לא היה רל"ש, הרב יוסף יצחק ג\'ייקובסון שנת תשפ"ג', ('u', 23))
check('דרך מצוותיך מצות אחדות ה\' הקדמה חלק א הרב ווכטר', ('u', 82))
check('התוועדות חג הגאולה יב יג תמוז חלק א הרב דייטש שנת תשעד', ('u', 58))
check('סיום הרמב"ם, הרב יעקב לייב אלטיין שנת תשפ"א', ('u', 9))
check('לקוטי אמרים תניא הקדמה המלקט חלק א\' הרב משה וואלבערג שנת תש"פ', ('u', 44))
check('התוועדות ל"ג בעומר הרב משה אליהו גוראריה שנת תשפ"ו', ('u', 73))
check('ראש השנה ויום כיפור אצל כ"ק אדמו"ר מליובאוויטש, הרב מיכאל אהרן זליגסון שנת תשפ"ד', ('u', 98))
check('ליקוטי תורה ד"ה ביום השמיני עצרת הרב אופן', ('u', 36))

# --- English titles: unified name_en and ALIASES_EN
check('Maamar Basi Legani 5719 - Shiur 2 Rabbi Yossi Paltiel Year 5779', ('u', 42))
check('Maamar Basi Legani 5720 - Shiur 1 Rabbi Yosef Paltiel,  5780', ('u', 42))
check('A Vort From the Rebbe Parshas Vaeschanan, Rabbi Leibel Schapiro - 5786', ('u', 12))
check('Likkutei Sichos Chelek 14, Haazinu 2   Rabbi Fishel Oster, 5780', ('u', 60))
check('Mamer D"h Basi Legani 5725 Part 7, Rabbi YY Jacobson - 5785', ('u', 23))
check('Likkutei Sichos Chelek 11, Vaeira 1 - Rabbi Moshe Wolberg, 5781', ('u', 44))

# --- rule 3: a match inside a longer match is dropped (was ambiguous Yosef Yitzchok / Yitzchok Meir Gurary)
check('התוועדות יט כסלו חלק א שנת תשע"ו הרב יוסף יצחק גורארי', ('u', 33))

# --- rule 4: the subject of a memorial (followed by ע"ה / ז"ל / OBM) gives way to the one teacher left
check('התוועדות סיום השלושים של הרב יואל כהן ע"ה, הרב שבתי סלבטיצקי שנת תשפ"א', ('u', 45))
check('סעודת שלושים של הרה"ח ר\' יואל כהן ע"ה, הרב לייבל אלטיין שנת תשפ"א', ('u', 9))
check('ג\' פתגמים מהרב יואל כהן ע"ה - פרשת וארא הרב יעקב ווינער שנת תשפ"ג', ('n', NEW['יעקב ווינער']))
check('Siyem Hasloshim Of Reb Yoel Kahn Obm, Rabbi Shulem Ber Leviten, 5781', ('n', 108))
# rule 4b: a lone mourned name in a memorial / interview title is the subject, not the speaker
check('סיום השלושים של הרב יואל כהן ע"ה, הרב חייקין שנת תשפ"א', None)
check('זיכרונות מהרה"ג ר\' ישראל פרידמאן ע"ה , הרב אהרן דאלפין שנת תש"פ', ('n', 170))
# ...but a teacher's own ע"ה on a lone name does not remove him
check('התוועדות ומלוה מלכה עם סיפורים וזיכרונות עם הרב אהרן יעקב שווי ע"ה', ('u', 37))
check('שיעור מהותי לראש השנה התוכן של מלכיות זכרונות שופרות באור החסידות, הרב יואל כהן ע"ה', ('u', 8))
check('הלכות תקיעות שופר הרב מרדכי שמואל אשכנזי ע"ה שנת תשע"ג', ('n', NEW['מרדכי שמואל אשכנזי']))

check('Zichronos of Reb Yisrael Friedman A"H , By Rabbi Yosef Rosenfeld - 5780', None)  # A"H folds to 'ah'
# rule 4c: panels have no single speaker
check('5 Teves Panel With Rabbi Yossi Paltiel, Rabbi Ruvi New & Rabbi Kasriel Shemtov, Brooklyn Armory 5787', None)
check('פאנל מיוחד 60 שנה להתחלת שיחות רש"י על התורה, הרב זרחי, הרב זליגסון, הרב אולידורט, והרב לו - ה\'תשפ"ה', None)

# --- a joint farbrengen names no one speaker (rule 4: two living teachers); `several_from_text` below credits all of them
check('התוועדות י"ט כסלו הרב לייבל אלטיין, הרב פישל אסטער שנת תשפ"א', None)
check('התוועדות ג\' תמוז - הרב חיים שלום דייטש, והרב יוסף צבי סג"ל שנת תשפ"א', None)
# a joint title naming a unified and a new speaker gives neither
check('התוועדות דידן נצח ה\' טבת עם הרב מנחם מענדל גרונר - הרב מנחם מענדל גלוכובסקי שנת תשפ"א', None)
assert rules.speaker_from_text('התוועדות י"ט כסלו הרב לייבל אלטיין, הרב פישל אסטער שנת תשפ"א', V) == (None, [9, 60])

# --- new speakers (not in unified)
check('היום יום כ"ב כסלו, הרב יוסף כצמאן שנת תשפ"ד', ('n', NEW['יוסף כצמאן']))
check('התוועדות ראש חודש כסלו, הרב יוסף כאצמן שנת תש"פ', ('n', NEW['יוסף כצמאן']))
check('היום יום י\' סיון , הרב זלמן לייב מארקאוויטש שנת תשפ"ד', ('n', NEW['זלמן לייב מארקאוויטש']))
check('שאלות שונות בהלכות פסח #1   הרב גדלי\' אבערלאנדער שנת תשפ"ב', ('n', NEW['גדליה אובערלנדער']))
check('Thought for the Week Parshas Yisro   Kidnapping & Hostage Taking, Rabbi Yaakov Winner - 5785',
      ('n', NEW['יעקב ווינער']))
check('Mitzvos Just Because will connect You to the Infinite,   Rabbi Yitzchok Minkowicz 5781',
      ('n', NEW['Yitzchok Minkowicz']))
check('התוועדות חג הגאולה י״ב י״ג תמוז , הרב קלמן וינפלד ב770 רמת שלמה ירושלים שנת תשפ"ה',
      ('n', NEW['קלמן וויינפעלד']))  # Yiddish spelling folded by norm
# Shmuel Avtzon is not Gershon or Yonah Avtzon (unified)
check('מאמר ד\'\'ה כי תשא תשט\'\'ז שיעור א\', הרב שמואל אבצן שנת תשפ"ה English', ('n', NEW['שמואל אבצן']))

# --- left unattributed on purpose (docs/speakers.md "What is left")
check('פרשת קרח חוקת פארוואס דארף מען א רבי, הרב פרקש שנת תשפ"ג', None)       # Asher or Mordechai Farkash?
check('התוועדות ג תמוז חלק א תשעד הרב גורארי', None)                           # which Gurary?
check('דרך מצוותיך מצות אחדות ה חלק ב', None)                                  # no name at all
check('Panel: Sukkos & Simchas Torah by the Rebbe - Year 5775', None)
check('מאמר הרבי', None)

# --- table invariants
ids = [s['id'] for s in rules.NEW_SPEAKERS]
assert ids == list(range(1, len(ids) + 1)), 'new_speaker ids are 1..N in order'
assert all(s['name_he'] or s['en'] for s in rules.NEW_SPEAKERS)
unified_ids = {s['speaker_id'] for s in speakers}
assert all(sid in unified_ids for sid in list(rules.ALIASES.values()) + list(rules.ALIASES_EN.values()))
assert all(s['maybe_unified'] in unified_ids for s in rules.NEW_SPEAKERS if s['maybe_unified'])
assert rules.enorm("R' Moshe Gourarie") == ' r moshe gourarie '

print('ok test_rules')


def test_playlist_speaker():
    sp = [{'speaker_id': 82, 'name_he': "ר' מענדל וועכטר", 'is_person': True},
          {'speaker_id': 13, 'name_he': "ר' לימא ווילהעלם", 'is_person': True}]
    v = rules.speaker_variants(sp)
    assert rules.playlist_speaker('תורה אור ולקוטי תורה עם הרב לימא וילהלם', [], v) == (('u', 13), 'title')
    assert rules.playlist_speaker('דרך מצוותיך', [('u', 82)] * 9 + [('u', 13)], v) == (('u', 82), 'members')
    assert rules.playlist_speaker('דרך מצוותיך', [('u', 82)] * 8 + [('u', 13)] * 2, v) == (None, None)
    assert rules.playlist_speaker('התוועדות כ\' אב', [('n', 4), ('n', 4), None], v) == (None, None)
    assert rules.playlist_speaker('שיעורים', [('n', 4)] * 3, v) == (('n', 4), 'members')
    # silence counts: 'מאמרים של ראש השנה', 4 of 17 name one teacher
    assert rules.playlist_speaker('מאמרים של ראש השנה', [('u', 82)] * 4 + [None] * 13, v) == (None, None)
    assert rules.playlist_speaker('מאמר דה גדול יהיה', [('u', 82)] * 6 + [None] * 5, v) == (('u', 82), 'members')


test_playlist_speaker()
print('ok playlist_speaker')


def test_strip_donation():
    d = ('22c. Hachodesh 5735, Class Three.\nThe intent is to reveal Nissan.\n\n'
         'To donate or for dedications to continue the holy work\nלנדבות והקדשות להמשיך את עבודת הקודש\n'
         'https://square.link/u/czg46iBz')
    assert rules.strip_donation(d) == ('22c. Hachodesh 5735, Class Three.\nThe intent is to reveal Nissan.', True)
    glued = 'שיעור א\nלנדבות והקדשות להמשיך את עבודת הקודשhttps://secure.cardknox.com/chassidusonline'
    assert rules.strip_donation(glued) == ('שיעור א', True)
    only = 'To donate or for dedications to continue the holy work\nhttps://secure.cardknox.com/chassidusonline\n'
    assert rules.strip_donation(only) == (None, True)
    # a line that only mentions the appeal among other words stays; other links stay
    keep = 'Visit https://chassidus.com\nTo donate or for dedications to continue the holy work: call us'
    assert rules.strip_donation(keep) == (keep, False)
    assert rules.strip_donation('') == (None, False)
    assert rules.strip_donation(None) == (None, False)


test_strip_donation()


def test_several():
    """Rule 4d: a joint class names its speakers, in the title's order."""
    def names(title):
        return rules.several_from_text(title, V)
    assert names('התוועדות י"ט כסלו הרב לייבל אלטיין, הרב פישל אסטער שנת תשפ"א') == [('u', 9), ('u', 60)]
    assert names('התוועדות דידן נצח ה\' טבת עם הרב מנחם מענדל גרונר - הרב מנחם מענדל גלוכובסקי שנת תשפ"א')[0] != \
        names('התוועדות דידן נצח ה\' טבת עם הרב מנחם מענדל גלוכובסקי - הרב מנחם מענדל גרונר שנת תשפ"א')[0]
    # one speaker, a mourned person beside him, a panel, no name: not a joint class
    assert names('התוועדות ג\' תמוז, הרב יוסף יצחק אופן שנת תשפ"א') == []
    assert names('זיכרונות מהרה"ג ר\' ישראל פרידמאן ע"ה , הרב אהרן דאלפין שנת תש"פ') == []
    assert names('Panel: Sukkos & Simchas Torah by the Rebbe - Year 5775') == []
    assert names('מאמר הרבי') == []


test_several()
print('ok several')
print('ok strip_donation')
