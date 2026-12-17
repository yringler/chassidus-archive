"""Write chasidut/raw/SHA256SUMS: digests of the captures (which are not committed).

    python3 -I chasidut/scripts/sums.py

There are ~30,000 capture files, too many for one line each under the 256 KB cap, so folders are summed:
one line per site file, one per listing (all its pages), one per item folder, one for heads.jsonl and one
for the probe folder; the same for the latest update capture (raw/update/, fetch.py update) under `update/`. A folder's digest is sha256 over '<file name> <sha256 of the file's decompressed
bytes>\\n' for its files in name order (numeric where the names are numbers); `bytes` is the decompressed total.
Line format: sha256  files  bytes  path under raw/
"""
import gzip, hashlib, os

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(os.path.dirname(HERE), 'raw')


def content(p):
    b = open(p, 'rb').read()
    return gzip.decompress(b) if p.endswith('.gz') else b


def order(name):
    head = name.split('.')[0]
    return (0, int(head), name) if head.isdigit() else (1, 0, name)


def folder(d):
    h, n, size = hashlib.sha256(), 0, 0
    for f in sorted(os.listdir(d), key=order):
        p = os.path.join(d, f)
        if os.path.isfile(p) and not f.endswith('.tmp'):
            b = content(p)
            h.update(f'{f} {hashlib.sha256(b).hexdigest()}\n'.encode('utf-8'))
            n, size = n + 1, size + len(b)
    return h.hexdigest(), n, size


def capture_lines(root, prefix=''):
    """The lines of one capture folder (raw/ itself, or raw/update/ with prefix 'update/')."""
    lines = []
    site = os.path.join(root, 'site')
    for f in sorted(os.listdir(site)) if os.path.isdir(site) else []:
        b = content(os.path.join(site, f))
        lines.append(f'{hashlib.sha256(b).hexdigest()}  1  {len(b)}  {prefix}site/{f}')
    lst = os.path.join(root, 'listings')
    for k in sorted(os.listdir(lst) if os.path.isdir(lst) else [], key=lambda k: (k.split('~')[0], int(k.split('~')[1]) if k.startswith('subcategory~') else 0, k)):
        s, n, size = folder(os.path.join(lst, k))
        lines.append(f'{s}  {n}  {size}  {prefix}listings/{k}/')
    for k in ('audio', 'videos'):
        if os.path.isdir(os.path.join(root, 'items', k)):
            s, n, size = folder(os.path.join(root, 'items', k))
            lines.append(f'{s}  {n}  {size}  {prefix}items/{k}/')
    for f in ('items/range.json', 'heads.jsonl', 'run.json'):
        p = os.path.join(root, f)
        if os.path.exists(p):
            b = content(p)
            lines.append(f'{hashlib.sha256(b).hexdigest()}  1  {len(b)}  {prefix}{f}')
    if os.path.isdir(os.path.join(root, 'probe')):
        s, n, size = folder(os.path.join(root, 'probe'))
        lines.append(f'{s}  {n}  {size}  {prefix}probe/')
    return lines


def main():
    """Full-capture lines are recomputed when raw/ holds a full capture, else kept from the committed file (a fresh
    clone after fetch.py update has only raw/update/); the update/ lines are those of the update capture on disk."""
    out = os.path.join(RAW, 'SHA256SUMS')
    old = open(out, encoding='utf-8').read().splitlines() if os.path.exists(out) else []
    head = '# sha256  files  bytes(decompressed)  path under raw/   (captures not committed; see README.md and scripts/sums.py)'
    if os.path.isdir(os.path.join(RAW, 'site')):
        full = capture_lines(RAW)
    else:
        full = [x for x in old if x and not x.startswith('#') and not x.split('  ')[-1].startswith('update/')]
    upd = capture_lines(os.path.join(RAW, 'update'), 'update/') if os.path.isdir(os.path.join(RAW, 'update')) else \
        [x for x in old if x.split('  ')[-1].startswith('update/')]
    lines = [head] + full + upd
    with open(out, 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(lines) + '\n')
    print(len(lines), 'lines', f'({len(upd)} of the update capture)')


if __name__ == '__main__':
    main()
