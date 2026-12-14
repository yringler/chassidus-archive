"""Check the built otzer datasets against each other and against the fetch captures.

    python3 -I scripts/verify_catalog.py

Hard failures (exit 1): a shard set that fails `shards.py verify`, an attachment listed in two
classes, REST rows + hidden attachments != X-WP-Total, a media file whose HTTP check was not
200/206, or a media_id3 row whose id is not in media/, that has no non-empty tag, or a value that
is unstripped or over 300 characters. Everything else is reported with counts and examples (see docs/migration-notes.md)."""
import collections, json, os, re, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from shards import read_shards, verify  # noqa: E402

base = os.path.join(HERE, '..')
D = lambda *p: os.path.join(base, 'data', *p)
fails, rep = [], {}
sets = [D('catalog', 'media'), D('catalog', 'media_id3'), D('catalog', 'shiurim'), D('catalog', 'hidden_media'), D('taxonomy', 'term_counts')]
if os.path.exists(D('catalog', 'media_dates')):   # O5, scripts/build_media_dates.py
    sets.append(D('catalog', 'media_dates'))
for d in sets:
    if os.path.exists(d):
        e = verify(d)
        if e:
            fails.append(f'{d}: {e[:3]}')
r = subprocess.run([sys.executable, '-I', os.path.join(HERE, 'export_csv.py')], capture_output=True, text=True)
rep['export_csv'] = r.stdout.strip().splitlines()
if r.returncode:
    fails.append('export_csv.py failed: ' + r.stderr[-300:])
media = read_shards(D('catalog', 'media'))
sh = read_shards(D('catalog', 'shiurim'))
hid = read_shards(D('catalog', 'hidden_media')) if os.path.exists(D('catalog', 'hidden_media')) else []
M = {m['id']: m for m in media}
H = {h['id']: h for h in hid}

# every class with parts == N has N parts
mm = [(s['shiur_id'], s['parts'], len(s['part_ids']), s['parts_source']) for s in sh if len(s['part_ids']) != int(s['parts'] or 1)]
rep['parts_mismatch'] = {'count': len(mm), 'by_source': dict(collections.Counter(x[3] for x in mm)), 'examples': mm[:40]}
# part ids that are neither in the REST listing nor found hidden
unknown = sorted({p for s in sh for p in s['part_ids'] if p not in M and p not in H})
rep['part_ids_not_in_media_or_hidden'] = {'count': len(unknown), 'examples': unknown[:20]}
# no attachment in two classes
owner = collections.defaultdict(list)
for s in sh:
    for p in s['part_ids']:
        owner[p].append(s['shiur_id'])
dup = {p: o for p, o in owner.items() if len(o) > 1}
rep['attachments_in_two_classes'] = len(dup)
if dup:
    fails.append(f'{len(dup)} attachments belong to two classes: {list(dup.items())[:5]}')
# unlinked residue
audio = [m for m in media if m['mime'].startswith('audio')]
res = [m for m in audio if m['head_id'] == '']
rep['audio_files'] = len(audio)
rep['unlinked_audio'] = len(res)
rep['head_method'] = dict(collections.Counter(m['head_method'] for m in audio))
rep['unlinked_by_year'] = dict(sorted(collections.Counter(m['date'][:4] for m in res).items()))
# REST total
cap = {}
hf = os.path.join(base, 'work', 'raw', 'hidden_media.jsonl')
if os.path.exists(hf):
    for line in open(hf, encoding='utf-8'):
        x = json.loads(line)
        cap[x['k']] = x
tot = int(((cap.get('total') or {}).get('body') or {}).get('x-wp-total') or 0)
rep['x_wp_total'] = tot
rep['rest_rows_plus_hidden'] = len(media) + len(hid)
if tot and len(media) + len(hid) != tot:
    fails.append(f'REST rows {len(media)} + hidden {len(hid)} = {len(media) + len(hid)} != X-WP-Total {tot}')
# term counts
if os.path.exists(D('taxonomy', 'term_counts')):
    tc = read_shards(D('taxonomy', 'term_counts'))
    ex = [(t['tax'], t['id'], t['name'], t['results_count'], t['catalog_count']) for t in tc if t['results_count'] != t['catalog_count']]
    rep['term_count_exceptions'] = {'count': len(ex), 'of': len(tc), 'examples': ex[:60]}
# HTTP manifest
st = collections.Counter()
nohttp = [m['id'] for m in media if m['size_http'] == '']
rep['files_without_http_check'] = len(nohttp)
size_mm = [(m['id'], m['filesize'], m['size_http']) for m in media if m['filesize'] != '' and m['size_http'] != '' and m['filesize'] != m['size_http']]
rep['size_http_ne_wp_filesize'] = {'count': len(size_mm), 'examples': size_mm[:20]}
hh = {}
f4 = os.path.join(base, 'work', 'raw', 'http_head.jsonl')
if os.path.exists(f4):
    for line in open(f4, encoding='utf-8'):
        x = json.loads(line)
        hh[x['k']] = x['status']
bad = [(i, s) for i, s in hh.items() if s not in (200, 206)]
rep['http_status'] = dict(collections.Counter(hh.values()))
if bad:
    fails.append(f'{len(bad)} files not 200/206: {bad[:10]}')
if nohttp:
    fails.append(f'{len(nohttp)} media rows have no HTTP check')
rep['md5_known'] = sum(1 for m in media if m['md5'])
rep['bytes_http_total'] = sum(m['size_http'] for m in media if m['size_http'] != '')
rep['audio_bytes_http'] = sum(m['size_http'] for m in audio if m['size_http'] != '')
rep['audio_hours_wp_plus_probe'] = round((sum(m['length_s'] for m in audio if m['length_s'] != '') +
                                          sum(m['length_s_probe'] for m in audio if m['length_s'] == '' and m['length_s_probe'] != '')) / 3600, 1)
# ID3 tags (media_id3/): a sparse sibling of media/
if os.path.exists(D('catalog', 'media_id3')):
    id3 = read_shards(D('catalog', 'media_id3'))
    tags = [k for k in id3[0] if k != 'id'] if id3 else []
    orphan = [r['id'] for r in id3 if r['id'] not in M]
    empty = [r['id'] for r in id3 if not any(r[k] for k in tags)]
    badval = [(r['id'], k) for r in id3 for k in tags if not isinstance(r[k], str) or len(r[k]) > 300 or r[k] != r[k].strip()]
    credit = re.compile('heichal|hichel|heichel|\u05d4\u05d9\u05db\u05dc|zirkind', re.I)
    hm = [r for r in id3 if any(credit.search(r[k]) for k in tags)]
    rep['media_id3'] = {'rows': len(id3), 'non_empty_by_tag': {k: sum(1 for r in id3 if r[k]) for k in tags},
                        'hm_credit_rows': len(hm),
                        'hm_credit_by_tag': {k: sum(1 for r in hm if credit.search(r[k])) for k in tags}}
    if orphan:
        fails.append(f'{len(orphan)} media_id3 ids not in media/: {orphan[:10]}')
    if empty:
        fails.append(f'{len(empty)} media_id3 rows with no tag: {empty[:10]}')
    if badval:
        fails.append(f'{len(badval)} media_id3 values not stripped strings of at most 300 chars: {badval[:10]}')
print(json.dumps(rep, ensure_ascii=False, indent=1))
for f in fails:
    print('FAIL', f)
print('verify:', 'OK' if not fails else f'{len(fails)} failures')
sys.exit(1 if fails else 0)
