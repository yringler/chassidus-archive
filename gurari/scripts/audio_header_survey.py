#!/usr/bin/env python3
"""Header-only survey of every file in one or more projects, without downloading audio.

Fetches the first 256 KB (more if the ID3v2 tag is bigger) and the last 128 bytes of
each Drive file with HTTP Range requests and reads them with normalize_audio's
parsers: sniffed format, ID3v2 version/encodings/pictures, ID3v1, first MPEG frame
(version, sample rate, bitrate, channel mode), Xing/Info/LAME header, WAV fmt fields.
Estimates duration from size and bitrate (CBR assumption; exact when a Xing frame
count is present). Reads each project's raw/drive_tree.json and raw/drive_sizes.json (not committed;
recapture as that project's raw/README.md says). Writes gurari/data/audio/header_survey/: sharded JSONL
plus manifest.json, keyed by hash_key(drive_id) (drive-sync/scripts/tables.py).

    audio_header_survey.py [PROJECT ...]     (default: gurari baras)
"""
import json
import struct
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
MONO = HERE.parent.parent
sys.path.insert(0, str(MONO / "drive-sync" / "scripts"))  # normalize_audio lives in the shared tooling
import normalize_audio as na  # noqa: E402
import tables  # noqa: E402

URL = "https://drive.usercontent.google.com/download?id={}&export=download&confirm=t"
HEAD = 256 * 1024


def fetch(fid, rng, tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(URL.format(fid), headers={"Range": f"bytes={rng}"})
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if i == tries - 1:
                raise
            time.sleep(2 * (i + 1))


def survey(item):
    fid, size = item["id"], item["drive_size"]
    head = fetch(fid, f"0-{HEAD - 1}")
    n = na._id3v2_total_size(head, 0)
    if n and n + 8192 > len(head) and n < size:
        head = fetch(fid, f"0-{n + 65535}")
    tail = fetch(fid, "-128") if size and size > 128 else b""
    fmt, off = na._sniff(head)
    rec = {"project": item["project"], "drive_id": fid, "name": item["name"], "path": item["path"],
           "size": size, "served_content_type": item["served_content_type"], "sniffed_format": fmt,
           "id3v2": None, "id3v1": tail[:3] == b"TAG", "first_frame": None, "xing": None, "lame": None,
           "wav_fmt": None, "wav_issues": None, "mp4_brand": None, "est_duration_s": None}
    pos, tags = 0, []
    while na._id3v2_total_size(head, pos) is not None and pos < len(head):
        try:
            tags.append(na._parse_id3v2(head, pos))
        except (struct.error, IndexError, ValueError):
            tags.append({"version": "unparsed"})
        pos += na._id3v2_total_size(head, pos)
    if tags:
        rec["id3v2"] = [{"version": t.get("version"), "size": t.get("size"), "pictures": t.get("pictures"),
                         "encodings": sorted({f.get("encoding") for f in t.get("frames", []) if f.get("encoding")}),
                         "frame_ids": [f["id"] for f in t.get("frames", [])],
                         "issues": sorted({i for f in t.get("frames", []) for i in f.get("issues", [])})}
                        for t in tags]
    if fmt == "mp3":
        j = pos
        while j < len(head) - 4:
            h = na._mpa_header(head, j)
            if h and na._mpa_header(head, j + h["size"]):
                break
            j += 1
        h = na._mpa_header(head, j)
        if h:
            rec["first_frame"] = {"offset": j, "version": h["ver"], "layer": h["layer"], "sample_rate": h["sr"],
                                  "bitrate_kbps": h["br"] // 1000, "mode": h["mode"]}
            x = na._parse_xing(head, j, h)
            audio_bytes = size - j - (128 if rec["id3v1"] else 0)
            if x:
                rec["xing"], rec["lame"] = x
                if rec["xing"]["frames"]:
                    rec["est_duration_s"] = round(rec["xing"]["frames"] * h["spf"] / h["sr"], 1)
            if rec["est_duration_s"] is None:
                rec["est_duration_s"] = round(audio_bytes * 8 / h["br"], 1)
    elif fmt == "wav":
        try:
            w = na._parse_wav(head, size)  # chunk walk stops at "data"; sizes checked against the Drive size
        except (struct.error, IndexError):
            w = {}
        rec["wav_fmt"] = w.get("fmt")
        rec["wav_issues"] = w.get("issues")
        f = w.get("fmt")
        if f and f["sample_rate"]:
            al = f["channels"] * ((f["bits_per_sample"] + 7) // 8)
            rec["est_duration_s"] = round((size - 44) / al / f["sample_rate"], 1)
    elif fmt == "mp4":
        rec["mp4_brand"] = head[off + 8:off + 12].decode("latin-1")
    elif fmt == "amr":
        rec["est_duration_s"] = None  # needs the whole file (frame walk)
    return rec


def main():
    projects = sys.argv[1:] or ["gurari", "baras"]
    items = []
    for proj in projects:
        if not (MONO / proj / "raw/drive_tree.json").exists():
            sys.exit(f"{proj}/raw/drive_tree.json missing: recapture it first (see {proj}/raw/README.md)")
        tree = json.loads((MONO / proj / "raw/drive_tree.json").read_text())
        sizes = json.loads((MONO / proj / "raw/drive_sizes.json").read_text())
        for it in (tree["items"] if isinstance(tree, dict) else tree):
            if it.get("kind") == "file":
                s = sizes.get(it["id"], {})
                items.append(dict(it, project=proj, drive_size=s.get("size"),
                                  served_content_type=s.get("content_type")))
    def safe(it):
        try:
            return survey(it)
        except Exception as e:  # record and carry on; one bad file must not stop the survey
            return {"project": it["project"], "drive_id": it["id"], "name": it["name"], "path": it["path"],
                    "error": f"{type(e).__name__}: {e}"}
    with ThreadPoolExecutor(8) as ex:
        recs = list(ex.map(safe, items))
    out = HERE.parent / "data/audio/header_survey"
    # rows with an "error" (failed fetch) lack the header columns; write_table fills them with null
    m = tables.write_table(out, recs, "drive_id", "scripts/audio_header_survey.py", shard_rows=200)
    print(f"{len(recs)} files ({', '.join(projects)}) -> {out}/ ({len(m['shards'])} shards)", file=sys.stderr)


if __name__ == "__main__":
    main()
