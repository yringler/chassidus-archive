"""Export the sharded catalogs to full CSV files (UTF-8 with BOM, for Excel).

    python3 scripts/export_csv.py

Writes data/export/media.csv and data/export/shiurim.csv. data/export/ is gitignored:
these files are over the 256 KB cap and are rebuilt from the shards on demand."""
import csv, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shards import read_manifest, read_shards

base = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..') + '/'
out = base + 'data/export/'
os.makedirs(out, exist_ok=True)
for name in ['media', 'shiurim']:
    d = base + 'data/catalog/' + name
    rows = read_shards(d)
    with open(out + name + '.csv', 'w', newline='', encoding='utf-8-sig') as f:
        w = csv.DictWriter(f, fieldnames=read_manifest(d)['fields'])
        w.writeheader()
        w.writerows(rows)
    print(name, len(rows), 'rows ->', 'data/export/' + name + '.csv')
