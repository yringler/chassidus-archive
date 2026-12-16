#!/usr/bin/env python3
"""Capture the Telegram download into raw/ (gitignored): the channel manifest and a probe of every file.

    py mgourarie/scripts/probe_source.py --source <telegram-downloads/mgourarie> [--ffprobe PATH]

Writes
  mgourarie/raw/telegram_manifest.json   the downloader's manifest.json, copied byte for byte
  mgourarie/raw/source_probe.json        {message_id: {size, sha256, format, codec, sample_rate, channels,
                                          bit_rate, duration_s}} from ffprobe (container duration)

The media files are untrusted third-party content: they are only hashed and given to ffprobe as
`file:` arguments with the file protocol only. Nothing in them is executed. See raw/README.md.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

PROJ = Path(__file__).resolve().parents[1]
RAW = PROJ / "raw"


def probe(ffprobe: str, path: Path) -> dict:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 22), b""):
            h.update(chunk)
    out = {"size": path.stat().st_size, "sha256": h.hexdigest()}
    r = subprocess.run([ffprobe, "-v", "error", "-protocol_whitelist", "file", "-show_format", "-show_streams",
                        "-of", "json", "file:" + str(path.resolve())], capture_output=True, timeout=600)
    try:
        j = json.loads(r.stdout.decode("utf-8", "replace"))
    except json.JSONDecodeError:
        j = {}
    f = j.get("format", {})
    a = [s for s in j.get("streams", []) if s.get("codec_type") == "audio"]
    out.update({
        "format": f.get("format_name"),
        "codec": a[0].get("codec_name") if a else None,
        "sample_rate": int(a[0]["sample_rate"]) if a and a[0].get("sample_rate") else None,
        "channels": a[0].get("channels") if a else None,
        "bit_rate": int(f["bit_rate"]) if f.get("bit_rate") else None,
        "duration_s": round(float(f["duration"]), 3) if a and f.get("duration") else None,
    })
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--source", required=True, help="the downloader's channel folder (manifest.json + media/)")
    ap.add_argument("--ffprobe", default=shutil.which("ffprobe") or "ffprobe")
    a = ap.parse_args()
    src = Path(a.source)
    man_bytes = (src / "manifest.json").read_bytes()
    man = json.loads(man_bytes.decode("utf-8"))
    RAW.mkdir(exist_ok=True)
    (RAW / "telegram_manifest.json").write_bytes(man_bytes)
    res = {}
    for it in man["items"]:
        p = (src / it["file"]).resolve()
        if src.resolve() not in p.parents:
            sys.exit(f"#{it['message_id']}: file {it['file']!r} lies outside the source folder")
        res[str(it["message_id"])] = probe(a.ffprobe, p)
        print(f"#{it['message_id']} {res[str(it['message_id'])]['duration_s']}", flush=True)
    (RAW / "source_probe.json").write_text(json.dumps(res, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(res)} files probed -> {RAW / 'source_probe.json'}")


if __name__ == "__main__":
    main()
