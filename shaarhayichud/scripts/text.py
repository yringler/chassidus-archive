"""The text of Shaar HaYichud, from what its site serves (../source.json), as a text that classes are followed in (../../texts/README.md).

    python3 -I shaarhayichud/scripts/text.py        (npm run fetch:texts in sites/ runs it too; it fetches the files when they are not here)

Writes the text to ../../texts/work/<book>.jsonl, which git ignores like the text of the other sefarim, the list of its chapters to
../../texts/data/, and its entry in the manifest there. A paragraph is a line of the source, with the source's permanent id: the timings of
the classes name those. The source's headings inside a chapter are not taken.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
sys.path[:0] = [os.path.join(ROOT, "linked", "scripts"), os.path.join(ROOT, "texts", "scripts")]
import books                  # noqa: E402
import package                # noqa: E402

PROJECT = "shaarhayichud"
BOOK = "shaar_hayichud_mitteler"          # the archive's id of the sefer, of which its chapters' addresses are made
CHAPTERS = 54


def hebrew(n):
    """12 -> יב. Up to 99."""
    return {15: "טו", 16: "טז"}.get(n) or " יכלמנסעפצ"[n // 10].strip() + " אבגדהוזחט"[n % 10].strip()


def dump(path, table):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.writelines(json.dumps(r, ensure_ascii=False) + "\n" for r in table)


def lines_of(nodes):
    """The lines of a chapter, in order, out of its tree of headings."""
    for n in nodes:
        if "text" in n:
            yield n
        yield from lines_of(n.get("children", []))


def rows(read=lambda path: package.read(PROJECT, path)):
    out = []
    for n in range(1, CHAPTERS + 1):
        chapter = read(f"v1/chapters/chapter_{n:02d}.json")
        if chapter is None:
            raise SystemExit(f"no chapter {n}: python3 -I linked/scripts/package.py fetch {PROJECT}")
        out += [{"work": BOOK, "section": str(n), "p": p, "id": x["id"], "text": x["text"]} for p, x in enumerate(lines_of(chapter), 1)]
    if len({r["id"] for r in out}) != len(out):
        raise ValueError("two lines have one id")
    return out


def main():
    if not package.is_here(PROJECT):          # in a build, the same files that the rows are made from
        package.fetch(PROJECT)
    text = rows()
    os.makedirs(books.WORK, exist_ok=True)
    dump(os.path.join(books.WORK, f"{BOOK}.jsonl"), text)
    count = {}
    for r in text:
        count[r["section"]] = count.get(r["section"], 0) + 1
    chapters = f"{BOOK}-chapters.jsonl"
    dump(os.path.join(books.DATA, chapters), [{"work": BOOK, "section": s, "part_he": "שער היחוד", "part_en": "Shaar HaYichud", "title_he": f"פרק {hebrew(int(s))}",
                               "sids": [f"sec:{BOOK}:{s}"], "paras": n} for s, n in count.items()])
    path = os.path.join(books.DATA, "manifest.json")
    with open(path, encoding="utf-8") as f:
        man = json.load(f)
    man["texts"][BOOK] = {"committed": False, "rows": len(text), "text_id": books.text_id(text), "maamarim": chapters, "source": "Sefaria", "version": "Neirot, 2023",
                          "version_he": "נרות, 2023", "license": "license not stated", "copyright": "neirot.com", "package": package.pinned(PROJECT)["url"]}
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(man, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(f"{BOOK}: {len(text)} paragraphs, {len(count)} chapters")


if __name__ == "__main__":
    main()
