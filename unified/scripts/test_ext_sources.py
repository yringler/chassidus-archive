"""Tests of ext_sources.py's text rules (pipeline d1-7), with hand-checked cases from the data.
Run: python3 -I scripts/test_ext_sources.py"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ext_sources as E  # noqa: E402


def test_year_and_titles():
    assert E.ext_year('בס"ד. יום ב\' דראש-השנה ה\'תשכ"ג') == 5723
    assert E.ext_year('בס"ד. ש"פ תשא, ט"ז אדר, תשכ"ח.') == 5728          # trailing period
    assert E.ext_year('בס"ד. ליל ב\' דר"ה, העת"ר') == 5675                 # Kehot's העת"ר
    assert E.ext_year('– א – שנת ה\'שי"ת') == 5710
    assert E.ext_year('בס"ד. אור ליום ה\' פ\' חיי שרה, כ"ף מרחשון') is None
    assert E.co_title('מאמר יבחר לנו את נחלתינו תשכ"ג') == ('יבחר לנו את נחלתינו', 5723)
    assert E.co_title('מאמר ונחה עליו רוח ה\' תשי"ד') == ("ונחה עליו רוח ה'", 5714)
    assert E.co_title('רשימה באתי לגני תשי"ג') == (None, None)
    assert E.clean_label("ארבעה ראשי שנים הם כו' בשבט") == 'ארבעה ראשי שנים הם'
    assert E.clean_label("שובה ישראל עד הוי' אלקיך גו',") == "שובה ישראל עד הוי' אלקיך"
    assert E.ordinal('piece:likkutei_torah:0:כי_תשמע_2', 'כי תשמע 2') == 2
    assert E.ordinal('piece:likkutei_torah:0:צו_את_בני', 'צו את בני ישראל (א)') == 1
    assert E.ordinal('piece:rebbe:5738:כימי_צאתך', 'כימי צאתך - תשל"ח') is None
    assert E.occasion('בס"ד. יום ב\' דראש-השנה ה\'תשכ"ג') == 'יום ב\' דראש-השנה ה\'תשכ"ג'


def test_openings_agree():
    w = E.owords
    assert E.agree(w('יו"ט של ר"ה'), w('יום טוב של ראש השנה'))              # ABBREV
    assert E.agree(w('ונחה עליו רוח הוי\' רוח חכמה'), w("ונחה עליו רוח ה'"))  # the Name
    assert E.agree(w('אלקים'), w('אלוקים'))
    assert E.agree(w('זה היום'), w('זה היום תחלת מעשיך'))                     # a two-word opening
    assert not E.agree(w('זה היום מסלול'), w('זה היום תחלת מעשיך'))           # three words that differ
    assert not E.agree(w('להבין ענין פסח'), w('להבין ענין שמחת'))
    assert E.agree(w('החודש'), w('החודש הזה'))                                 # a one-word opening (unique-only later)
    assert not E.agree(w('החודש'), w('הזה'))
    assert E.agree(w('בראשית'), w('בראשית'))
    assert E.agree(w("מרגלא בפומי' דרבא"), w('מרגלא בפומיה דרבא'))


def test_translit():
    assert E.en_words('3-VeNacha Oluv (5714)') == ['VeNacha', 'Oluv']
    assert E.en_words('Bosi LeGani - 5710') == ['Bosi', 'LeGani']
    # hand-checked: VeNacha Oluv 5714 is ונחה עליו (chabad.org 2987646, chabadlibrary 1400170020)
    cands = {'venacha': ["ונחה עליו רוח הוי' רוח חכמה"], 'al': ['על שלשה דברים העולם עומד'],
             'lecha': ['לכה דודי לקראת כלה']}
    assert E.translit_match(['VeNacha', 'Oluv'], cands) == 'venacha'
    assert E.translit_match(['Al', 'Shlosha', 'Devarim'], cands) == 'al'
    # Bosi LeGani 5724: chabadlibrary 1402740007 `באתי לגני אחותי כלה, ומבאר בעל`
    c24 = {'basi': ['באתי לגני אחותי כלה, ומבאר בעל'], 'other': ['ויהי ביום השמיני קרא משה']}
    assert E.translit_match(['Bosi', 'LeGani'], c24) == 'basi'
    assert E.translit_match(['Boruch', 'SheAsah', 'Nisim'], {1: ['ברוך שעשה נסים לאבותינו בימים ההם'],
                                                             2: ['פתח אליהו ואמר']}) == 1
    assert E.translit_match(['uLecachtem', 'LaChem'], {1: ['ולקחתם לכם ביום הראשון'], 2: ['לכה דודי']}) == 1
    assert E.translit_match(['VeDovid', 'Avdi'], {1: ['ודוד עבדי נשיא להם'], 2: ['ויהי בשלח']}) == 1
    assert E.translit_match(['ArbaAh', 'Roshei', 'Shonim'], {1: ['ארבעה ראשי שנים הם'], 2: ['באתי לגני']}) == 1
    assert E.translit_match(['Bereishis'], {1: ['בראשית ברא אלקים את השמים ואת'], 2: ['באתי לגני אחותי כלה']}) == 1
    assert E.translit_match(['Ki', "Na'ar"], {1: ['כי נער ישראל ואוהבהו. הנה פירוש'], 2: ['כי ביום הזה']}) == 1
    # negatives: no candidate passes, or two pass with no margin
    assert E.translit_match(['VeNacha', 'Oluv'], {'basi': ['באתי לגני אחותי כלה']}) is None
    assert E.translit_match(['Bosi', 'LeGani'], {1: ['באתי לגני אחותי כלה'], 2: ['באתי לגני תש"י']}) is None
    assert E.translit_match(['Bereishis'], {1: ['בראשית ברא'], 2: ['ראשית עריסותיכם']}) == 1   # exact beats 1
    assert E.translit_match(['Sholom'], {1: ['שלום רב'], 2: ['שלם']}) is None                  # both exact
    assert E.translit_match(['Ki', 'Na\'ar'], {1: ['כי מראש צורים']}) is None
    assert E.word_dist('לגני', 'LeGani') == 0 and E.word_dist('עליו', 'Oluv') == 0
    assert E.word_dist('כי', 'Ko') == 0 and E.word_dist('כי', 'Lo') is None   # short words: exact only


def test_groups():
    ents = {1: {'list': 'a'}, 2: {'list': 'b'}, 3: {'list': 'a'}}
    G = E.Groups(ents)
    assert G.join(1, 2, 'x') and not G.join(3, 2, 'x')           # never two entries of one list
    assert G.find(1) == G.find(2) != G.find(3)



def test_melukat_link():
    """d1-8: the two Melukat lists paired by opening first, then the leftovers (hand-checked shapes from the data:
    5737 שובה ישראל twice, a chabadlibrary heading without a year, a rotated year)."""
    w = E.owords
    assert E.agree(w('א"ר אושעיא'), w("אמר ר' אושעיא מאי דכתיב"))              # ABBREV
    assert E.agree(w('ת"ר מצות נר חנוכה'), w("תנו רבנן מצות נר חנוכה כו'"))
    assert E.agree(w('מצותה משתשקע החמה'), w('מצותה (של נ"ח) משתשקע החמה עד'))   # a gloss in brackets
    assert not E.agree(w('להבין הטעם (אדם כי יקריב)'), w('להבין הטעם (שוש תשיש)'))   # closing brackets stay

    def e(lst, eid, year, op, path):
        return E._entry(lst.split(':')[0], eid, lst.split(':')[1], 'sefer_hamaamarim_melukat', 'rebbe', year=year,
                        opening_he=op, path=path)
    ents = {'co1': e('chabadorg:melukat', 1, 5731, 'פדה בשלום', '1.1'),
            'co2': e('chabadorg:melukat', 2, 5731, 'ארבעה ראשי שנים', '1.2'),
            'co3': e('chabadorg:melukat', 3, 5737, 'שובה ישראל', '1.3'),
            'co4': e('chabadorg:melukat', 4, 5737, 'שובה ישראל', '1.4'),
            'co5': e('chabadorg:melukat', 5, 5736, 'בסוכות תשבו', '1.5'),
            'cl1': e('chabadlibrary:melukat', 11, 5731, 'ארבעה ראשי שנים הם באחד בניסן', '1.1'),
            'cl2': e('chabadlibrary:melukat', 12, 5731, 'פדה בשלום נפשי מקרב לי כי', '1.2'),
            'cl3': e('chabadlibrary:melukat', 13, 5737, "שובה ישראל עד הוי' אלקיך,", '1.3'),
            'cl4': e('chabadlibrary:melukat', 14, 5737, "שובה ישראל עד הוי' אלקיך כי", '1.4'),
            'cl5': e('chabadlibrary:melukat', 15, None, 'בסוכות תשבו שבעת ימים', '1.5')}
    G, n = E.link(ents)
    assert G.find('co1') == G.find('cl2') and G.find('co2') == G.find('cl1')   # by opening, not by order
    assert G.how['cl2'] == 'opening_year'
    assert G.find('co3') == G.find('cl3') and G.find('co4') == G.find('cl4') and G.how['cl3'] == 'opening_seq_year'
    assert G.find('co5') == G.find('cl5') and G.how['cl5'] == 'opening_seq_book'
    assert n['seq_year'] == 0


def test_year_shabbos_teshuvah():
    """2026-12-22: `ש"ת` before a year is Shabbos Teshuvah, not 5700; עתר"ו is 5676."""
    assert E.ext_year('ש"ת, תרצ"ט') == 5699
    assert E.ext_year('ש"ת, עתר"ו') == 5676
    assert E.ext_year('תשכ"ט') == 5729


if __name__ == '__main__':
    for name, fn in sorted(globals().items()):
        if name.startswith('test_'):
            fn()
    print('ext_sources: tests passed')
