#!/usr/bin/env python3
"""The Drive uploader's tape index (one text file a year) -> data/tape_notes.json: tape number -> what he wrote.

    python -I -X utf8 yoelchazara/scripts/tape_notes.py     # needs raw/drive_notes/ (fetch.py drive)
"""
import glob, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..', '..', 'otzer', 'scripts')]
import rules, shards  # noqa: E402

years = {}
for p in sorted(glob.glob(os.path.join(HERE, '..', 'raw', 'drive_notes', 'chazora NOTES__*.txt'))):
    y = int(re.search(r'(5\d\d\d)', os.path.basename(p))[1])
    with open(p, encoding='cp1255') as f:
        n = rules.tape_notes(f.read())
    for t, (what, parts) in n.items():
        rules.note_occasions(what, y)           # every phrase must be in the tables
    years[str(y)] = {str(t): {'note': w, 'parts': q} for t, (w, q) in sorted(n.items())}
shards.write_small_json(os.path.join(HERE, '..', 'data', 'tape_notes.json'), {
    'built_by': 'yoelchazara/scripts/tape_notes.py', 'source': 'Google Drive folder 006-chzoroh/chazora NOTES, one text file a year',
    'years': years})
print({y: len(v) for y, v in years.items()})
