#!/usr/bin/env python3
"""Which of the channel's videos teach Chassidus (docs/decisions.md).

Reads data/items/ and data/youtube/playlists/; writes data/youtube_decisions/ (include, exclude: the audio pass's
allow-list) and data/youtube_waiting/ (videos that title, playlist and length do not settle: held until a transcript
does). data/owner_review.jsonl holds the owner's answers by video id: they settle a video that would wait. Every video lands in exactly one of the two. The first rule that applies wins; `rule` names it.
Run from the monorepo root: python3 dalfin/scripts/decide.py [--dry-run]
"""
import json
import os
import re
import shutil
import sys
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(os.path.dirname(PROJ), 'ytchassidus', 'scripts'))
import shards  # noqa: E402

METHOD = 'title_playlist_length'
CLIP_S, CLASS_S = 5 * 60, 10 * 60
NUMBERED = re.compile(r'#\s*\d')               # one of a run: a short part is still part of a class

# Decided by reading the title, by video number: (decision, reason)
BY_HAND = {
    2454: ('exclude', 'outside the scope, by the owner'),
    2459: ('exclude', 'outside the scope, by the owner'),
    2380: ('exclude', 'in his Nigunim playlist, but it answers a viral song; left out by the owner, 2026-12-27'),
}

TEXT_PLAYLIST = re.compile(
    r'^(Tanya ?[-:]|Igeres|Derech M|Maamar[ ,]|Mammar |Basi Legani|Hechaltzu|Rebbe.s Hagada)', re.I)
TEXT_TITLE = re.compile(
    r"\b(Tanya|Hechaltzu|Likutei Torah|Torah Ohr|Derech Mitzv|Ma+m+ar|Igeres ha|Kuntr[ea]s|Basi Legani"
    r"|Klolei HaChinuch|Essence of Chasidus|Practical.Chasidus)", re.I)
# Runs whose titles give the maamar's opening words without the word "maamar"
SERIES = re.compile(r"(Simcha (Series )?# ?\d|V[ei]?ya?i?v?a?i?da?y?ta? ?#|Nasa Na|Zochor|[OC]h?r l.?Ar|Im Ruach HaMoi?shel)", re.I)
FARBRENGEN = re.compile(r'farbreng|\bfarbi\b', re.I)
OTHER_SERIES = re.compile(r'^\W*Zionism #', re.I)
# Subjects on which a class and a comment on the news can carry the same title
RISK = re.compile(
    r"\b(Israel\W|Israel.s|Hamas|IDF|hostage|ceasefire|Gaza|Ukraine|Trump|Biden|election|Supreme Court|Omicron|Corona|Covid"
    r"|vaccin|riots|protest|Vandalism|Satmar|Zionis|therapy|cannabis|weed|breath|mental|depress|suicide|addict|drug"
    r"|LSD|alcohol|drink|drunk|mashke|l.chaim|global warming|ramadan|carlebach|critics|controvers|divorce"
    r"|Real Estate|Yeshiva University)", re.I)
NOT_A_CLASS = re.compile(
    r"(gravesite|^grave of|book sale|book review|\bpianist|^constructive criticism|Olympics"
    r"|^\W*niguni?( series)? ?(:|#|\d)|\bsings\b)", re.I)
# A nigun by its own title ('Nigun #5 ...', 'Nigun: V'Harikoisi lachem'), for the few that are not in the Nigunim playlist
NIGUN_TITLE = re.compile(r"^\W*nigun( series)? ?(:|-|#|\d)", re.I)
# A person, community or event of chassidim, or one connected to them ("Reb Aron Kotler and Chabad")
CHASSIDIM = re.compile(
    r"(chabad|lubav|chass?id|chasid|\bchozer\b|rebbe|raayatz|rashab\b|rashag|ma?ha?rash\b|baal hatanya|baal shem|besht"
    r"|\b770\b|\bohel\b|yoel|\bRY\b|kahan\b|futerfas|reb mendel|itche|mayore?\b|drizin|serebr|raichik|kesselman|zwi[eb]bu?l|zwiebel"
    r"|simpson|hodakov|\bshlia?ch|\bshluch|shlichus|shlucha|yechidus|mashpia|\banash\b|tomchei|yeshivas? ocean|\bULY\b"
    r"|farbreng|breslov|satmar|\bbobov|vishnitz|\bger\b|\bbelz|skver|skwer|boyan|ruzhin|stolin|karlin|chernobyl|tzernobel|kotzk|klausenb"
    r"|spinka|munkat|amshinov|skulen|kopust|strashel|shpole|nachman|schneers|levi yitzchak|reb levik|chaya mu|rebbetzin ch"
    r"|tanya|ma+mar|torah ohr|likutei|twersk[iy]|steinzaltz|altein|groner|marlow|garelik|\bkorf\b|butman|zilberstrum|lipskar|denberg"
    r"|hiskashrus|mekush|\btomim\b|gimmel tammuz|yud (tes|shevat|beis|kislev|alef)|hey teves|tes adar|zalman (schachter|moshe)|sche?chter"
    r"|חב|חסיד|ליובאוו|הרבי|התוועד|ר' יואל|הרה.ח|הריי.ץ|הרש.ב|שניאורסא)", re.I)
# Today's news, whoever it is about
NEWS = re.compile(
    r"(trump|biden|election|netanyahu|zelensk|ukraine|hostage|hamas|israel(:| war)|ceasefire|tunnel|vandal|walder|miron issue|meat issue"
    r"|disgrace|indictment|mamdani|mayor\b(?!e)|tucker|covid|corona|omicron|real estate|update w|July 4)", re.I)
TANYA, MAAMARIM, FARB = 'Tanya', 'Maamarim', ('Farbrengens', 'Chasidus and Farbrengens')
# Playlists about people, places, news and songs. History and people come in when they are about chassidim
OTHER = {
    'history': ('History', "Who's Who in Chabad", 'Rebbe & Family', 'Chabad Mesora', 'Holocaust',
                'Holocaust - Rabbi Chaim Dalfin', 'Rabbi Silver & Rebbe Raayatz 1930', 'Gurary Moshe Reb',
                'Levine Avraham Shmuel', 'Yochanon Gurary, Holon, EY', 'Kahan Yoel Reb', 'ULY Ocean Parkway'),
    'people': ('Tributes', 'Interviews', 'Meaningful Interviews', 'Aron Dalfin', 'Podcasts'),
    'nigunim': ('Nigunim',),
    'commentary': ('Constructive Criticism', 'Current Events', 'July 4, 2026 - 250 years'),
    'other': ('2-Minute Inspiration', "Rabbi Dalfin's Book Series", 'Promotions'),
}
CHASSIDIC_PLAYLISTS = {"Who's Who in Chabad", 'Rebbe & Family', 'Chabad Mesora', 'Gurary Moshe Reb', 'Yochanon Gurary, Holon, EY',
                      'Kahan Yoel Reb', 'ULY Ocean Parkway', 'Sand mm'}
KIND = {p: k for k, ps in OTHER.items() for p in ps}
OPEN = (TANYA, MAAMARIM, *FARB, 'Davening-Prayer', 'Avodas HaTfila', 'Torah on Mental Health')


def decide(n, title, seconds, playlists):
    """(decision, rule, reason); decision is include, exclude or wait."""
    if n in BY_HAND:
        return (BY_HAND[n][0], 'by_hand', BY_HAND[n][1])
    if seconds is None:
        return 'exclude', 'short', 'a YouTube Short'
    if any(KIND.get(p) == 'nigunim' for p in playlists):      # whatever the length: most are under 5 minutes
        return 'include', 'nigunim_playlist', 'in his Nigunim playlist'
    if NIGUN_TITLE.search(title):
        return 'include', 'nigun_title', 'title says it is a nigun'
    if seconds < CLIP_S:
        return 'exclude', 'clip', 'under 5 minutes'
    kinds = [KIND[p] for p in playlists if p in KIND]
    text = [p for p in playlists if TEXT_PLAYLIST.search(p)]
    if OTHER_SERIES.search(title):
        return 'exclude', 'other_series', 'the Zionism series: not a class in a text of Chassidus'
    if text:
        return 'include', 'text_playlist', f'in the playlist "{text[0].strip()}"'
    farb = any(p in FARB for p in playlists) or (FARBRENGEN.search(title) and not kinds)
    if NOT_A_CLASS.search(title) and not (FARBRENGEN.search(title) and seconds >= CLASS_S):
        return 'exclude', 'not_a_class', 'title says a person, place, song or news item'
    elsewhere = playlists and not any(p in OPEN for p in playlists)
    if (elsewhere or kinds) and not farb:
        if NEWS.search(title):
            return 'exclude', 'news', 'title is on the news'
        if 'commentary' in kinds or 'other' in kinds:
            return 'exclude', 'other_playlist', f'in a playlist of another kind ({kinds[0]})'
        if CHASSIDIM.search(title) or 'Aron Dalfin' in playlists or set(playlists) & CHASSIDIC_PLAYLISTS:
            return 'include', 'chassidic_history', 'history of chassidim, or connected to them'
        if any(p.startswith('Holocaust') for p in playlists):
            return 'exclude', 'other_history', 'history with no link to chassidim in the title'
        return 'wait', 'history_unclear', 'history, but the title does not say of whom'
    if seconds < CLASS_S and not NUMBERED.search(title):
        return 'wait', 'brief', '5 to 10 minutes, and the title does not settle it'
    if TEXT_TITLE.search(title) and (not farb or FARBRENGEN.search(title)):
        return 'include', 'text_title', 'title names the text or the class series'
    if MAAMARIM in playlists and SERIES.search(title):
        return 'include', 'maamar_series', 'a numbered class in a maamar'
    if RISK.search(title):
        return 'wait', 'risk_word', 'title is on a current subject, so it may not be a class'
    if TANYA in playlists:
        return 'include', 'tanya_playlist', 'in his Tanya playlist'
    if FARBRENGEN.search(title):
        return 'include', 'farbrengen_title', 'title says it is a farbrengen'
    if farb and CHASSIDIM.search(title):
        return 'include', 'chassidic_history', 'history of chassidim, or connected to them'
    return 'wait', 'topic_title', 'title gives a topic but not what is taught'


def settle(result, review):
    """The owner's review of the waiting videos: a yes comes in, anything else stays out. Never touches a settled one."""
    if result[0] != 'wait' or review is None:
        return result
    if review['decision'] == 'include':
        return 'include', 'owner_yes', 'the owner said yes, going by the title'
    return 'exclude', 'owner_not_yes', 'reviewed by the owner, going by the title, without a yes'


def load_review():
    with open(os.path.join(PROJ, 'data', 'owner_review.jsonl'), encoding='utf-8') as f:
        return {r['video_id']: r for r in map(json.loads, f)}


def main(argv):
    review = load_review()
    pl = {p['playlist_id']: p['title'].strip() for p in shards.read_shards(os.path.join(PROJ, 'data/youtube/playlists'))}
    rows = sorted(shards.read_shards(os.path.join(PROJ, 'data/items')), key=lambda r: r['n'])
    out, hours, rules = [], defaultdict(float), Counter()
    for r in rows:
        vid = r['item_id'].split(':', 1)[1]
        d, rule, why = settle(decide(r['n'], r['title'] or '', r['duration_s'], [pl.get(p[0], '') for p in r['playlists'] or []]),
                              review.get(vid))
        out.append({'n': r['n'], 'video_id': vid, 'decision': d, 'method': 'by_hand' if rule in ('by_hand', 'owner_yes', 'owner_not_yes') else METHOD,
                    'rule': rule, 'reason': why})
        hours[d] += (r['duration_s'] or 0) / 3600
        rules[d, rule] += 1
    for d in ('include', 'wait', 'exclude'):
        print(d, sum(o['decision'] == d for o in out), f'{hours[d]:.0f} h', {k[1]: v for k, v in rules.most_common() if k[0] == d})
    if '--dry-run' not in argv:
        for folder, keep in (('youtube_decisions', ('include', 'exclude')), ('youtube_waiting', ('wait',))):
            picked = [o for o in out if o['decision'] in keep]
            if picked:
                shards.write_shards(os.path.join(PROJ, 'data', folder), picked, 'n', built_by='dalfin/scripts/decide.py')
            else:   # nothing is waiting: no folder, rather than an old list
                shutil.rmtree(os.path.join(PROJ, 'data', folder), ignore_errors=True)
    return out


if __name__ == '__main__':
    main(sys.argv[1:])
