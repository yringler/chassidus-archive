"""Which videos of a channel do we already have, on the same source's Drive or in the archive? By title and length,
without downloading them.

    python ytchassidus/scripts/drive_cover.py --project NAME [--sample 150] [--seed 20261224]

Owner, 2026-12-24: the Drive is easier to work with than YouTube, so only what the Drive lacks is taken from the channel.
Run after the Drive's files were compared (their measured lengths are needed: data/audio/files/, else the compare pass).

A video is covered (method `title_and_length`) by the recording with the best score among those that
  - last as long as the video, from 2.2 s less to 1.2 s more (YouTube gives whole seconds),
  - do not contradict its title: another Hebrew date, another chapter, another class or part number.
Score: for each word in both titles (a Drive file's folders count too) ln(N / how many titles have it), + 12 for the same
Hebrew date (Hebrew or English spelling, with or without gershayim), + 3 for the same chapter, + 3 for the same class or
part number. The pass mark is set for each source by the data: the same rule is run with every video's length shifted by
10 to 100 s either way, where a match can only be chance, and the mark is the lowest one at which chance gives at most
MAX_CHANCE of the matches. A source that never gets there covers nothing.

Writes NAME/data/youtube/drive_cover/ (n, video_id, place `drive` or `archive`, item, recording, length_diff_s,
title_score, in_sample) and NAME/data/youtube/drive_cover.json (counts, pass marks, chance rates). `recording` is the one
the item is a copy of by audio, else the item. The rows with in_sample are a fixed-seed sample: audio_pass.py still
downloads and compares them, and leaves the other covered videos alone. If more than 2% of the sample turns out not to be
what the row says, set "cover": false in sync.json's "youtube" and every video is downloaded.
"""
import argparse
import json
import math
import os
import random
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shards  # noqa: E402
import yt_project  # noqa: E402

LOW, HIGH = -2.2, 1.2
SHIFTS = [s for s in range(-100, 101, 10) if s]
MARKS = [m / 2 for m in range(12, 61)]
MAX_CHANCE = 0.01
DATE, CHAPTER, NUMBER = 12, 3, 3
MONO = Path(yt_project.MONO)
NOISE = set('הרב רבי ר מעייני ישראל היכל מנחם שיעור שיעורים חלק פרק part rabbi reb r the of mp3 wav עם של על בית כולל '
            'shiur שנת הקהל'.split())
VALUE = {c: v for c, v in zip('אבגדהוזחטיכלמנסעפצקרשתךםןףץ',
                              [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400, 20, 40, 50, 80, 90])}
MONTHS = [('תשרי', 'tishrei|tishri'), ('(?:מר)?חשו?ון', '(?:mar)?cheshvan'), ('כסלי?ו', 'kislev'), ('טבת', 'te?ves'),
          ('שבט', 'she?vat'), ('אדר ?(?:א|ראשון)|אד"?ר', 'adar (?:i|1|rishon)'), ('אדר(?: ?(?:ב|שני))?', 'adar(?: (?:ii|2|sheni))?'),
          ('ניסן', 'nissan|nisan'), ('אייר', 'iyar|iyyar'), ('סיון', 'sivan'), ('תמוז', 'tam+uz'),
          ('(?:מנחם[- ])?אב', '(?:menachem[- ])?av'), ('אלול', 'elul')]
HE_DATE = [re.compile(r"(?<![א-ת\"'])([א-ל][א-ט]?[\"']?[א-ט]?'?) (?:ל?ב?)(?:%s) (?:ה')?(תש[א-ת\"']{1,4})" % h) for h, _ in MONTHS]
EN_DATE = [re.compile(r'(\d{1,2}) (?:%s),? (57\d\d)' % e) for _, e in MONTHS]


def norm(t):
    t = re.sub(r'[\u0591-\u05BD\u05BF-\u05C7\u200e\u200f\u202a-\u202e]', '', t or '').replace('\u05be', '-')
    t = re.sub(r'(?<=[א-ת])_(?=[א-ת])', '"', t)
    return re.sub(r"[’‘׳`]", "'", re.sub(r"''|[“”״]", '"', t)).lower()


def value(s):
    """A number in digits or Hebrew letters; 0 when it is neither."""
    s = re.sub(r"[\"']", '', s)
    return int(s) if s.isdigit() else sum(VALUE[c] for c in s) if s and all(c in VALUE for c in s) else 0


def hebrew_date(t):
    """((year, month, day), span) of the first Hebrew date in a normalized title. Adar with no number is Adar II's."""
    for i in range(len(MONTHS)):
        m = HE_DATE[i].search(t)
        if m and 1 <= value(m[1]) <= 30 and 700 < value(m[2]) < 800:
            return (5000 + value(m[2]), 6 if i == 5 else i, value(m[1])), m.span()
    for i in range(len(MONTHS)):
        m = EN_DATE[i].search(t)
        if m:
            return (int(m[2]), 6 if i == 5 else i, int(m[1])), m.span()
    return None, None


def features(title, folder=''):
    t = norm(title)
    date, span = hebrew_date(t)
    if span:
        t = t[:span[0]] + ' ' + t[span[1]:]
    chapters = {value(m[1]) for m in re.finditer(r"(?:פרק|פרקים|perek|chapter)'? *([א-ת\"']{1,6}|\d{1,3})(?![א-ת])", t)}
    numbers = {value(m[1]) for m in re.finditer(r"(?:חלק|part|שיעור|shiur|class)'? *#?([א-ת][\"']?[א-ת]?'?|\d{1,3})(?![א-ת\d])", t)}
    chapters = {c for c in chapters if 0 < c < 200}
    numbers = {n for n in numbers if 0 < n < 400} | {int(m[1]) for m in re.finditer(r'(?<![\d.])(\d{1,3})(?!\d)', t)}
    words = {re.sub(r"[\"']", '', m[0]) for m in re.finditer(r"[^\W_]+(?:[\"'][^\W_]+)*'?", t + ' ' + norm(folder))}
    return {'date': date, 'chapters': chapters, 'numbers': numbers - chapters,
            'words': {w for w in words if len(w) > 1 and not w.isdigit() and w not in NOISE}}


def contradict(a, b):
    if a['date'] and b['date']:
        return a['date'] != b['date']
    return any(a[k] and b[k] and not a[k] & b[k] for k in ('chapters', 'numbers'))


def cover(videos, files, max_chance=MAX_CHANCE):
    """videos: [{n, title, duration_s}]; files: [{item, title, folder, duration_s, root}]
    -> ({n: (score, length difference, file)}, {'mark', 'matches', 'by_chance'})."""
    F = [(f, features(f['title'], f.get('folder'))) for f in files]
    V = [(v, features(v['title'])) for v in videos]
    df = Counter(w for _, x in F + V for w in x['words'])
    by, N = defaultdict(list), len(F) + len(V)
    for f, x in F:
        by[int(f['duration_s'])].append((f, x))

    def best(v, a, shift):
        want, top = v['duration_s'] + shift, None
        for s in range(int(want + LOW) - 1, int(want + HIGH) + 2):
            for f, b in by.get(s, ()):
                d = f['duration_s'] - want
                if LOW <= d <= HIGH and not contradict(a, b):
                    x = (sum(math.log(N / df[w]) for w in a['words'] & b['words']) + DATE * bool(a['date'] and a['date'] == b['date'])
                         + CHAPTER * bool(a['chapters'] & b['chapters']) + NUMBER * bool(a['numbers'] & b['numbers']))
                    if top is None or (x, -abs(d), f['item']) > (top[0], -abs(top[1]), top[2]['item']):
                        top = (x, d, f)
        return top

    real = {v['n']: b for v, a in V if (b := best(v, a, 0))}
    chance = [b[0] for s in SHIFTS for v, a in V if (b := best(v, a, s))]
    for mark in MARKS:
        n, c = sum(b[0] >= mark for b in real.values()), sum(x >= mark for x in chance)
        if n and (c + 1) / len(SHIFTS) <= max_chance * n:        # + 1: a small source must not pass on having no chance match at all
            return {k: b for k, b in real.items() if b[0] >= mark}, {'mark': mark, 'matches': n, 'by_chance': round(c / len(SHIFTS), 2)}
    return {}, {'mark': None, 'matches': 0, 'by_chance': None}


def drive_files(pdir):
    """The Drive files with a measured length, from data/audio/files/ or the compare pass."""
    sys.path.insert(0, str(MONO / 'drive-sync' / 'scripts'))
    import compare_pass
    name = Path(pdir).name
    cat = shards.read_shards(str(Path(pdir) / 'data' / 'catalog' / 'files'))
    af = Path(pdir) / 'data' / 'audio' / 'files'
    done = {r['drive_id']: r for r in shards.read_shards(str(af))} if (af / 'manifest.json').exists() else {}
    comp = compare_pass.load(name)
    out = []
    for c in cat:
        r, m = done.get(c['drive_id']), (comp.get(c['drive_id']) or {}).get('match') or {}
        dur, same, verdict = (r['duration_s'], r['same_as'], r['match_verdict']) if r and r.get('duration_s') else \
            (m.get('duration_s'), m.get('same_as'), m.get('verdict'))
        if dur:
            item = f"{name}/drive:{c['drive_id']}"
            out.append({'item': item, 'title': c['title'], 'folder': c['folder_path'], 'duration_s': dur,
                        'root': same if verdict == 'same' else item})
    return out, sum(1 for c in cat if c['r2_audio_key'])


def archive_files(name):
    """{source: files} of every other recording we have: the archive's sources, @chassidus, and the other copied Drives.
    Ids as in drive-sync's audio check (`same_as`)."""
    import overlap
    rd = overlap.rd
    spk = {s['speaker_id']: f"{s['name_he'] or ''} {s['name_en'] or ''}" for s in rd('unified/data/speakers')}
    title = {(r['src'], r['rid']): (r['title'], (r.get('hm_event') or {}).get('label')) for r in rd('unified/data/recordings')}
    title |= {('chasidut', r['key']): (r['title_he'], None) for r in rd('chasidut/data/items')}
    title |= {('mgourarie', r['key']): (r['title'] or r['caption'], None) for r in rd('mgourarie/data/catalog/files')}
    title |= {('zichronos', r['key']): (r['title'], None) for r in rd('zichronos/data/recordings')}
    for p in ('gurari', 'baras'):
        title |= {(p, r['key']): (r['title'] or r['filename'], r['folder_path']) for r in rd(f'{p}/data/catalog/files')}
    out = {s: [{'item': f"{s}:{c['id']}", 'root': f"{s}:{c['id']}", 'title': title[(s, c['id'])][0],
                'folder': f"{title[(s, c['id'])][1] or ''} {spk.get(c['spk'], '')}", 'duration_s': c['dur']} for c in L]
           for s, L in overlap.load_sources().items()}
    out['ytchassidus'] = [{'item': f"ytchassidus:{r['n']}", 'root': f"ytchassidus:{r['n']}", 'title': r['title'], 'folder': '',
                           'duration_s': r['duration_s']} for r in rd('ytchassidus/data/items') if r['duration_s']]
    for p in sorted(MONO.glob('*/sync.json')):
        if p.parent.name != name and json.loads(p.read_text(encoding='utf-8')).get('audio_mode') == 'copy' \
                and (p.parent / 'data' / 'audio' / 'files' / 'manifest.json').exists():
            out[f'{p.parent.name}/drive'] = drive_files(p.parent)[0]
    return out


def main():
    P = yt_project.take(sys.argv)
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--sample', type=int, default=150)
    ap.add_argument('--seed', type=int, default=20261224)
    a = ap.parse_args()
    if P.own:
        sys.exit('--project NAME: a channel whose source also has a Drive')
    name = Path(P.root).name
    live = [r for r in shards.read_shards(os.path.join(P.data, 'items')) if r['status'] == 'live']
    videos = [r for r in live if r['duration_s']]
    files, total = drive_files(P.root)
    if len(files) < 0.95 * total:
        sys.exit(f'only {len(files)} of {total} Drive files have a measured length: finish the Drive first')
    found, facts = {}, {}
    for source, F in {'drive': files, **archive_files(name)}.items():
        got, facts[source] = cover(videos, F)
        for n, b in got.items():
            place = 'drive' if source == 'drive' else 'archive'
            if n not in found or (found[n][0] == 'archive' and b[0] > found[n][1][0]):       # the Drive's own file first
                found[n] = (place, b)
    ids = {v['n']: v for v in videos}
    rows = [{'n': n, 'video_id': ids[n]['video_id'], 'place': p, 'item': f['item'], 'recording': f['root'], 'length_diff_s': round(d, 1),
             'title_score': round(x, 1), 'method': 'title_and_length', 'in_sample': False} for n, (p, (x, d, f)) in sorted(found.items())]
    for r in random.Random(a.seed).sample(rows, min(a.sample, len(rows))):
        r['in_sample'] = True
    shards.write_shards(os.path.join(P.data, 'drive_cover'), rows, 'n', built_by='ytchassidus/scripts/drive_cover.py')
    hours = lambda ns: round(sum(ids[n]['duration_s'] for n in ns) / 3600, 1)
    left = [n for n in ids if n not in found]
    out = {'built_by': 'ytchassidus/scripts/drive_cover.py', 'videos': len(live), 'without_length': len(live) - len(videos), 'hours': hours(ids),
           **{p: {'videos': sum(r['place'] == p for r in rows), 'hours': hours(r['n'] for r in rows if r['place'] == p)} for p in ('drive', 'archive')},
           'neither': {'videos': len(left), 'hours': hours(left)}, 'sample': sum(r['in_sample'] for r in rows), 'max_chance': MAX_CHANCE, 'sources': facts}
    shards.write_json(os.path.join(P.data, 'drive_cover.json'), out) if hasattr(shards, 'write_json') else \
        Path(P.data, 'drive_cover.json').write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
    print(json.dumps(out, ensure_ascii=False))


if __name__ == '__main__':
    main()
