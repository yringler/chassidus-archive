"""Download the open Hebrew texts from Sefaria into raw/ (gitignored). See ../raw/README.md.

    python3 -I texts/scripts/fetch.py [tanya|torah_or]
"""
import hashlib
import json
import os
import sys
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

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from torah_or_parts import PARTS      # noqa: E402

TORAH_OR = {name: ref for name, (ref, _) in PARTS.items()}
BOOKS = {"tanya": TANYA, "torah_or": TORAH_OR}


def main():
    book = sys.argv[1] if len(sys.argv) > 1 else "tanya"
    os.makedirs(os.path.join(RAW, book), exist_ok=True)
    listed = os.path.join(RAW, "SHA256SUMS")
    with open(listed, encoding="utf-8") as f:
        sums = [x for x in f.read().splitlines() if x and not x.split("  ")[1].startswith(book + "/")]
    for name, ref in BOOKS[book].items():
        url = API + urllib.parse.quote(ref.replace(" ", "_")) + "?version=hebrew"
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "chassidus-texts/1.0"}), timeout=90) as r:
            data = r.read()
        json.loads(data)
        path = f"{book}/{name}.json"
        with open(os.path.join(RAW, path), "wb") as f:
            f.write(data)
        sums.append(f"{hashlib.sha256(data).hexdigest()}  {path}")
        time.sleep(2)
    with open(listed, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(sums) + "\n")
    print("\n".join(sums))


if __name__ == "__main__":
    main()
