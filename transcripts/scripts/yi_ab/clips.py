"""Kaggle CPU kernel: cuts the listening page's clips, 32 s each, mono mp3. A page in the Claude app can't load audio from another site,
so ab.py puts these inside it."""
import os
import subprocess
import urllib.request
from urllib.parse import quote

CLIPS = []  # @@CLIPS@@   [number, url, start]
have = {}
for i, url, at in CLIPS:
    if url not in have:
        have[url] = f"/tmp/{len(have)}.audio"
        q = urllib.request.Request(quote(url, safe="%:/?&=#+"), headers={"User-Agent": "chassidus-archive-asr/1.0"})
        with urllib.request.urlopen(q, timeout=180) as h, open(have[url], "wb") as f:
            f.write(h.read())
    out = f"/kaggle/working/q{i}.mp3"
    subprocess.run(["ffmpeg", "-nostdin", "-y", "-v", "error", "-i", have[url], "-ss", str(at), "-t", "32", "-ac", "1", "-ar", "22050",
                    "-b:a", "32k", "-map_metadata", "-1", out], check=True)
    print(i, os.path.getsize(out), flush=True)
