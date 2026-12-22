"""Download the open Hebrew texts from Sefaria, and the tables of contents of Tanya on chabad.org and chabadlibrary.org
(ids and headings, no text), into raw/ (gitignored). See ../raw/README.md.

    python3 -I texts/scripts/fetch.py
"""
import hashlib
import json
import os
import subprocess
import time
import urllib.parse
import urllib.request

RAW = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "raw"))
API = "https://www.sefaria.org/api/v3/texts/"
# file name -> Sefaria's reference; the file name is the last part of the work's id in unified/data/vocab
TANYA = {
    "likkutei_amarim": "Tanya, Part I; Likkutei Amarim.1-53",
    "shaar_hayichud": "Tanya, Part II; Shaar HaYichud VehaEmunah",
    "chinuch_katan": "Tanya, Part II; Shaar HaYichud VehaEmunah, The Education of the Child",
    "igeres_hateshuva": "Tanya, Part III; Iggeret HaTeshuvah",
    "igeres_hakodesh": "Tanya, Part IV; Iggeret HaKodesh",
    "kuntres_acharon": "Tanya, Part V; Kuntres Acharon",
}
# tables of contents. chabadlibrary answers in brotli whatever is asked, so curl fetches them (../../chabadlibrary/raw/README.md)
TOC = {
    "chabadorg-6237": "https://www.chabad.org/api/v2/chabadorg/torahtexts/book-navigation/6237",
    **{f"chabadlibrary-340131000{i}": f"https://chabadlibrary.org/books/api/main?path=340131000{i}" for i in range(1, 6)},
}
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"


def main():
    os.makedirs(os.path.join(RAW, "toc"), exist_ok=True)
    os.makedirs(os.path.join(RAW, "tanya"), exist_ok=True)
    sums = []
    for name, ref in TANYA.items():
        url = API + urllib.parse.quote(ref.replace(" ", "_")) + "?version=hebrew"
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "chassidus-texts/1.0"}), timeout=90) as r:
            data = r.read()
        json.loads(data)
        path = f"tanya/{name}.json"
        with open(os.path.join(RAW, path), "wb") as f:
            f.write(data)
        sums.append(f"{hashlib.sha256(data).hexdigest()}  {path}")
        time.sleep(2)
    for name, url in TOC.items():
        data = subprocess.run(["curl", "-fsS", "--compressed", "-m", "60", "-A", UA, url], check=True, capture_output=True).stdout
        json.loads(data)
        path = f"toc/{name}.json"
        with open(os.path.join(RAW, path), "wb") as f:
            f.write(data)
        sums.append(f"{hashlib.sha256(data).hexdigest()}  {path}")
        time.sleep(5.5)
    with open(os.path.join(RAW, "SHA256SUMS"), "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(sums) + "\n")
    print("\n".join(sums))


if __name__ == "__main__":
    main()
