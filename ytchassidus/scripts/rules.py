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


def speaker_from_text(text, variants):
    """(unified speaker_id or None, sorted unified speaker ids named)."""
    p, persons = person_from_text(text, variants)
    return (p[1] if p and p[0] == 'u' else None), [w[1] for w in persons if w[0] == 'u']


def new_speaker_from_text(text, variants):
    """Local new-speaker id (NEW_SPEAKERS) or None."""
    p, _ = person_from_text(text, variants)
    return p[1] if p and p[0] == 'n' else None


def new_speakers_table():
    """NEW_SPEAKERS as rows for data/new_speakers.json (counts are added by build.py)."""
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
