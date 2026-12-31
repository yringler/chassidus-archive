"""Write the tables of a linked source's places in a text (places.py makes the rows): `<project>/data/follow/`, as in ../../texts/data/follow/."""
import os

import rows          # noqa: F401  (puts shards on the path)
import shards

MAX_BYTES = 240_000


def write(project, text, text_id, classes, visits, data=None):
    out = os.path.join(data or os.path.join(rows.ROOT, project, "data"), "follow")
    os.makedirs(out, exist_ok=True)
    for old in os.listdir(out):
        os.remove(os.path.join(out, old))
    files = {}
    for name, table in (("classes", classes), ("visits", visits)):
        parts, size = [[]], 0
        for line in (shards.dumps_row(r) + "\n" for r in table):
            n = len(line.encode())
            if size + n > MAX_BYTES:
                parts.append([])
                size = 0
            parts[-1].append(line)
            size += n
        files[name] = [{"file": f"{name}-{i:03d}.jsonl", "rows": len(p)} for i, p in enumerate(parts, 1)]
        for f, p in zip(files[name], parts):
            with open(os.path.join(out, f["file"]), "w", encoding="utf-8", newline="\n") as fh:
                fh.writelines(p)
    shards.write_small_json(os.path.join(out, "manifest.json"), {"version": "1", "text": text, "text_id": text_id, "built_by": f"{project}/scripts/build.py", "files": files})
