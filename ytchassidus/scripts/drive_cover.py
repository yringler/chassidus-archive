"""Which videos of a channel are already on the same source's Drive? By title and length, without downloading them.

    python ytchassidus/scripts/drive_cover.py --project NAME [--sample 150] [--seed 20261224]

Owner, 2026-12-24: the Drive is easier to work with than YouTube, so only what the Drive lacks is taken from the channel.
Run after the Drive's files were compared (their measured lengths are needed: data/audio/files/, else the compare pass).
A video is covered (method `title_and_length`) when exactly one Drive recording has
  - a length within TOL_S seconds of the video's,
  - a title with the same words: Dice >= TSIM over the words that say something (no teacher-only, place or channel words),
  - the same numbers (part, chapter, year): a different one means another class.
Two Drive files held as copies of each other count as one recording.
Writes NAME/data/youtube/drive_cover/ (n, video_id, drive_item, length difference, title score, in_sample).
The rows with in_sample are a fixed-seed sample: audio_pass.py still downloads and compares them, and leaves the other covered
videos alone. If more than MAX_WRONG of the sample turns out not to be on the Drive, set "cover": false in sync.json's
"youtube" and every video is downloaded.
"""
import argparse
import json
import os
import random
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shards  # noqa: E402
import yt_project  # noqa: E402

TOL_S, TSIM, MAX_WRONG = 2.0, 0.7, 0.02
MONO = Path(yt_project.MONO)
NOISE = set('הרב רבי ר מעייני ישראל היכל מנחם שיעור שיעורים חלק פרק part rabbi reb r the of'.split())
VALUE = {c: v for c, v in zip('אבגדהוזחטיכלמנסעפצקרשתךםןףץ',
                              [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400, 20, 40, 50, 80, 90])}


def words(title):
    """(words, numbers) of a title. A Hebrew numeral marked with a geresh or gershayim is a number; a part number keeps
    its own place, so 'פרק ד חלק ב' and 'פרק ב חלק ד' differ."""
    t = re.sub(r'[\u0591-\u05C7\u200e\u200f\u202a-\u202e]', '', title or '')
    t = re.sub(r"''|[“”״]", '"', t)
    t = re.sub(r"[’‘׳`]", "'", t).lower()
    out, nums = set(), []
    for m in re.finditer(r"""[^\W_]+(?:["'][^\W_]+)*'?""", t):
        w = m.group(0)
        bare = re.sub(r"[\"']", '', w)
        if bare.isdigit():
            nums.append(int(bare))
        elif bare != w and re.fullmatch(r'[א-ת]{1,5}', bare):
            nums.append('h%d' % sum(VALUE[c] for c in bare))
        elif bare not in NOISE:
            out.add(bare)
    return frozenset(out), tuple(sorted(map(str, nums)))


def dice(a, b):
    return 2 * len(a & b) / (len(a) + len(b)) if a and b else 0.0


def cover(videos, files):
    """videos: [{n, video_id, title, duration_s}]; files: [{item, title, duration_s, root}] -> cover rows."""
    by = defaultdict(list)
    for f in files:
        by[int(f['duration_s'])].append((f, *words(f['title'])))
    out = []
    for v in videos:
        w, nums = words(v['title'])
        hit = {}
        for s in range(int(v['duration_s'] - TOL_S) - 1, int(v['duration_s'] + TOL_S) + 2):
            for f, fw, fn in by.get(s, ()):
                d = f['duration_s'] - v['duration_s']
                if abs(d) <= TOL_S and fn == nums and dice(w, fw) >= TSIM:
                    x = (-dice(w, fw), abs(d), f['item'], round(d, 1))
                    hit[f['root']] = min(hit.get(f['root'], x), x)
        if len(hit) == 1:
            (root, x), = hit.items()
            out.append({'n': v['n'], 'video_id': v['video_id'], 'drive_item': x[2], 'recording': root, 'length_diff_s': x[3],
                        'title_score': round(-x[0], 3), 'method': 'title_and_length', 'in_sample': False})
    return out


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
            out.append({'item': item, 'title': c['title'], 'duration_s': dur, 'root': same if verdict == 'same' else item})
    return out, sum(1 for c in cat if c['r2_audio_key'])


def main():
    P = yt_project.take(sys.argv)
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--sample', type=int, default=150)
    ap.add_argument('--seed', type=int, default=20261224)
    a = ap.parse_args()
    if P.own:
        sys.exit('--project NAME: a channel whose source also has a Drive')
    videos = [r for r in shards.read_shards(os.path.join(P.data, 'items')) if r['status'] == 'live' and r['duration_s']]
    files, total = drive_files(P.root)
    if len(files) < 0.95 * total:
        sys.exit(f'only {len(files)} of {total} Drive files have a measured length: finish the Drive first')
    rows = cover(videos, files)
    for r in random.Random(a.seed).sample(rows, min(a.sample, len(rows))):
        r['in_sample'] = True
    shards.write_shards(os.path.join(P.data, 'drive_cover'), rows, 'n', built_by='ytchassidus/scripts/drive_cover.py')
    h = {r['n']: r['duration_s'] for r in videos}
    print(json.dumps({'videos': len(videos), 'covered': len(rows), 'covered_hours': round(sum(h[r['n']] for r in rows) / 3600),
                      'in_sample': sum(r['in_sample'] for r in rows),
                      'length_diff': dict(Counter(round(r['length_diff_s']) for r in rows))}))


if __name__ == '__main__':
    main()
