"""Text rules for chasidut/: the one place a field is derived from a title or description.

speaker_from_text: which unified speaker a title + description names (used only for items the site files
under no named teacher list). Rule, documented with counts in docs/survey.md "Speakers":
  1. Every unified speaker's name_he (unified/data/speakers) loses its title prefix (ר', הרב, ...) and any
     parenthesised nickname; its variants are the full name and, for names of 3+ words, first + last word.
     ALIASES adds spellings the site uses that the archive does not.
  2. Names and text are normalised the same way (norm): quotes and punctuation dropped, Yiddish vowel letters
     folded (non-initial ע and א removed, וו -> ו, יי -> י), spaces collapsed.
  3. A variant shared by two speakers is dropped. A variant matches on word boundaries.
  4. The item's speaker is the single speaker whose variant matches; two or more different speakers -> none
     (recorded as ambiguous); one-word names never match.
"""
import re

PREFIXES = ('הגה"צ', 'הרה"ח', 'הגה"ח', 'הרב', "ר'", 'רבי', "פרופ'", 'ר')

# site spelling -> unified speaker id (spellings the site uses that the rule's variants do not reach)
ALIASES = {
    'שלום בער לוין': 74, 'הרשדב לוין': 74, 'הרשד"ב לוין': 74, 'הרשד"ב שי\' לוין': 74, 'הרשדב שי לוין': 74,
    'שניאור זלמן גופין': 40,
    'נתן גור אריה': 47,
    'שבתי סלויטיצקי': 45, 'שבתאי סלויטיצקי': 45, 'שבתאי סלבטיצקי': 45,
    'יוסף צבי סגל': 167,
    'משה גורארי': 73,
}


def norm(s):
    s = re.sub(r'[\'"`׳״\u05f3\u05f4]', '', s or '')
    s = re.sub(r'[^\u05d0-\u05ea0-9]+', ' ', s)
    words = []
    for w in s.split():
        w = w[0] + re.sub('[עא]', '', w[1:]) if len(w) > 1 else w
        w = w.replace('וו', 'ו').replace('יי', 'י')
        words.append(w)
    return ' ' + ' '.join(words) + ' '


def strip_title(name):
    name = re.sub(r'\([^)]*\)', ' ', name)
    words = name.split()
    while words and words[0] in PREFIXES:
        words = words[1:]
    return ' '.join(words)


def speaker_variants(speakers):
    """{normalised variant: speaker_id} from unified speakers rows (speaker_id, name_he, is_person)."""
    owners = {}
    for r in speakers:
        if not r.get('is_person', True):
            continue
        base = strip_title(r['name_he'])
        words = base.split()
        vs = {base} if len(words) >= 2 else set()
        if len(words) >= 3:
            vs.add(words[0] + ' ' + words[-1])
        for v in vs:
            owners.setdefault(norm(v), set()).add(r['speaker_id'])
    for v, sid in ALIASES.items():
        owners.setdefault(norm(v), set()).add(sid)
    return {v: next(iter(s)) for v, s in owners.items() if len(s) == 1 and len(v.split()) >= 2}


def speaker_from_text(text, variants):
    """(speaker_id or None, sorted list of all speaker ids named)."""
    t = norm(text)
    found = {sid for v, sid in variants.items() if v in t}
    return (next(iter(found)) if len(found) == 1 else None), sorted(found)


if __name__ == '__main__':
    sp = [{'speaker_id': 82, 'name_he': "ר' מענדל וועכטר", 'is_person': True},
          {'speaker_id': 13, 'name_he': "ר' לימא ווילהעלם", 'is_person': True},
          {'speaker_id': 73, 'name_he': "ר' משה אליהו גורארי'", 'is_person': True},
          {'speaker_id': 87, 'name_he': 'הרבי', 'is_person': False}]
    v = speaker_variants(sp)
    assert speaker_from_text('שיעור יומי של הרב מנדל ווכטר שנת תשעח', v) == (82, [82])
    assert speaker_from_text('התוועדות עם הרב לימא וילהעלם', v) == (13, [13])
    assert speaker_from_text('הרב משה גורארי אידיש', v) == (73, [73])
    assert speaker_from_text('מאמר הרבי', v) == (None, [])
    assert speaker_from_text('הרב מנדל ווכטר והרב לימא ווילהעלם', v) == (None, [13, 82])
    print('ok rules')
