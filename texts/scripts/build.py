"""Build data/tanya-*.jsonl and data/manifest.json from raw/tanya/*.json (scripts/fetch.py). See ../data/README.md.

    python3 -I texts/scripts/build.py
"""
import html
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
RAW, DATA = (os.path.normpath(os.path.join(HERE, "..", d)) for d in ("raw", "data"))
LIMIT, LINE = 240_000, 2_000          # bytes in a file, characters in a line
PARTS = ("likkutei_amarim", "chinuch_katan", "shaar_hayichud", "igeres_hateshuva", "igeres_hakodesh", "kuntres_acharon")
BREAK = "\n"


def clean(s):
    """Sefaria's HTML as plain pointed text. The page markers go, but not words inside one (Igeres Hakodesh 23:4); a line break stays."""
    s = re.sub(r"</?i\b[^>]*>", " ", s)
    s = re.sub(r"<br\s*/?>", BREAK, s)
    s = html.unescape(re.sub(r"<[^>]+>", "", s)).replace("\u200f", "")
    return BREAK.join(" ".join(x.split()) for x in s.split(BREAK)).strip()


def rows():
    for part in PARTS:
        with open(os.path.join(RAW, "tanya", part + ".json"), encoding="utf-8") as f:
            v = json.load(f)["versions"][0]
        assert v["license"] == "CC-BY-NC" and v["versionTitle"] == "Kehot Publication Society", (part, v["license"])
        chapters = [v["text"]] if isinstance(v["text"][0], str) else v["text"]
        for n, chapter in enumerate(chapters, 1):
            work = "tanya/shaar_hayichud" if part == "chinuch_katan" else f"tanya/{part}"
            for p, s in enumerate(chapter, 1):
                s = clean(s)
                if s:
                    yield {"work": work, "section": "חינוך_קטן" if part == "chinuch_katan" else str(n), "p": p, "text": s}


def main():
    os.makedirs(DATA, exist_ok=True)
    files, buf, size, total = [], [], 0, 0

    def flush():
        nonlocal buf, size
        name = f"tanya-{len(files) + 1:02d}.jsonl"
        with open(os.path.join(DATA, name), "w", encoding="utf-8", newline="\n") as f:
            f.write("".join(buf))
        files.append({"file": name, "rows": len(buf)})
        buf, size = [], 0

    for r in rows():
        line = json.dumps(r, ensure_ascii=False) + "\n"
        assert len(line) <= LINE, (r["work"], r["section"], r["p"], len(line))
        n = len(line.encode())
        if size + n > LIMIT:
            flush()
        buf.append(line)
        size += n
        total += 1
    flush()
    path, texts = os.path.join(DATA, "manifest.json"), {}
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            texts = json.load(f)["texts"]                 # the other texts have their own scripts
    texts["tanya"] = {"rows": total, "files": files, "source": "Sefaria", "version": "Kehot Publication Society",
                      "license": "CC-BY-NC", "copyright": "© Kehot Publication Society"}
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump({"texts": texts}, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(total, "rows,", files)


if __name__ == "__main__":
    main()
