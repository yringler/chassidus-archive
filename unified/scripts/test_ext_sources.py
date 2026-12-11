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


if __name__ == '__main__':
    for name, fn in sorted(globals().items()):
        if name.startswith('test_'):
            fn()
    print('ext_sources: tests passed')
