"""Build data/tanya-*.jsonl and its part of data/manifest.json from the npm package (scripts/fetch.py). See ../data/README.md.

    python3 -I texts/scripts/build.py

Run alone it leaves the places in data/follow/ behind. To take a new version of the text, run update.py.
"""
import glob
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import books          # noqa: E402
import package        # noqa: E402

DATA = os.path.normpath(os.path.join(HERE, "..", "data"))
LIMIT, LINE = 240_000, 2_000          # bytes in a file, characters in a line
SHAAR = "Tanya, Part II; Shaar HaYichud VehaEmunah"
PARTS = {          # Sefaria's reference -> our work, and its section when the part is one section
    "Tanya, Part I; Likkutei Amarim": ("tanya/likkutei_amarim", None),
    "Tanya, Part II; Shaar HaYichud VehaEmunah, Chinukh Katan": ("tanya/shaar_hayichud", "חינוך_קטן"),
    SHAAR: ("tanya/shaar_hayichud", None),
    "Tanya, Part III; Iggeret HaTeshuvah": ("tanya/igeres_hateshuva", None),
    "Tanya, Part IV; Iggeret HaKodesh": ("tanya/igeres_hakodesh", None),
    "Tanya, Part V; Kuntres Acharon": ("tanya/kuntres_acharon", None),
}


def rows(lines):
    for ref, (work, section) in PARTS.items():
        for x in lines[ref]:
            r = {"work": work, "section": section or str(x["chapter"]), "p": x["p"], "id": x["id"], "text": x["text"]}
            if package.breaks(x["text"]):
                r["breaks"] = package.breaks(x["text"])
            yield r


def main():
    files, part, size = [], [], 0
    for old in glob.glob(os.path.join(DATA, "tanya-[0-9]*.jsonl")):
        os.remove(old)

    def flush():
        files.append({"file": f"tanya-{len(files) + 1:02d}.jsonl", "rows": len(part)})
        with open(os.path.join(DATA, files[-1]["file"]), "w", encoding="utf-8", newline="\n") as f:
            f.write("".join(part))

    text = list(rows(package.book("tanya")))
    for r in text:
        line = json.dumps(r, ensure_ascii=False) + "\n"
        assert len(line) <= LINE, (r["work"], r["section"], r["p"], len(line))
        if size + len(line.encode()) > LIMIT:
            flush()
            part, size = [], 0
        part.append(line)
        size += len(line.encode())
    flush()
    path = os.path.join(DATA, "manifest.json")
    with open(path, encoding="utf-8") as f:
        man = json.load(f)
    man["texts"]["tanya"] = {"rows": sum(x["rows"] for x in files), "files": files, "source": "Sefaria", "version": package.KEHOT["title"], "version_he": package.KEHOT["he"],
                             "license": package.KEHOT["license"], "copyright": package.KEHOT["copyright"], "package": package.name(), "text_id": books.text_id(text)}
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(man, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print("tanya:", man["texts"]["tanya"]["rows"], "rows in", len(files), "files")


if __name__ == "__main__":
    main()
