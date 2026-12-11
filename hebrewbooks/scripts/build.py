#!/usr/bin/env python3
"""Build hebrewbooks/data/hemshech_toc.json from the captured מפתח pages.

Reads   data/volumes.json            which pages are the מפתח, the offset and its anchors
        data/toc_corrections.json    hand corrections of OCR misreadings, each checked
                                     against a rendered image of the page
        raw/toc/<id>_<n>.pdf         captures (scripts/fetch_toc.py; not committed)
Writes  data/hemshech_toc.json

Steps (see docs/hemshech-toc.md):
 1. tocparse.parse_page: word boxes from `pdftotext -bbox` -> rows by column position.
 2. Generic OCR normalisations (the same for every row): the word כר -> כו׳ and
    וגר -> וגו׳ (the OCR reads ו׳ as ר); ASCII ' and " -> ׳ and ״; ' ,X' -> ', X'.
 3. Row-specific corrections from toc_corrections.json. Each names the OCR value it
    replaces, and the build fails if that value is not what the parser produced, so a
    correction can never silently apply to the wrong text.
 4. Checks, all of which must pass: row numbers run 1, 2, 3 … across the volumes of a
    hemshech; printed pages rise; Ayin-Beis section ranges are contiguous (each starts
    one after the last ended); every anchor page agrees with the offset.

Usage: python3 -I hebrewbooks/scripts/build.py [--check]   (--check: build, compare, don't write)
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import tocparse  # noqa: E402

PROJECT = os.path.dirname(HERE)
DATA = os.path.join(PROJECT, "data")
RAW = os.path.join(PROJECT, "raw", "toc")
OUT = os.path.join(DATA, "hemshech_toc.json")
PAGEFEED = "https://beta.hebrewbooks.org/pagefeed/hebrewbooks_org_{id}_{n}.pdf"

# year headings as printed in these מפתחות (Kehot spells 5674 תרד״ע and 5675 העת״ר)
YEARS = {"תרס״ו": 5666, "תרס״ז": 5667, "תרס״ח": 5668, "תער״ב": 5672, "תער״ג": 5673,
         "תרד״ע": 5674, "העת״ר": 5675}


def normalise(s):
    s = s.replace("'", "׳").replace('"', "״")
    s = re.sub(r"(?<!\S)כר(?!\S)", "כו׳", s)
    s = re.sub(r"(?<!\S)וגר(?!\S)", "וגו׳", s)
    s = re.sub(r"\s+,(?=\S)", ", ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def split_content(content):
    """'<dibur> כו׳ <summary> - (<sections>)' -> dibur, summary, sections."""
    sections = None
    m = re.search(r"\s*-?\s*\(([^()]*)\)?\s*$", content)
    if m and re.search(r"[־-]", m.group(1)):
        sections = m.group(1).replace(" ", "").replace("-", "־")
        content = content[: m.start()]
    content = re.sub(r"\s*-\s*$", "", content).strip()
    m = re.search(r"(?<!\S)כו׳(?!\S)", content)
    if m:
        dibur, summary = content[: m.start()].strip(), content[m.end():].strip()
    else:
        dibur, summary = content, ""
    return dibur, summary, sections


def load(name):
    with open(os.path.join(DATA, name), encoding="utf-8") as f:
        return json.load(f)


def build():
    vols = load("volumes.json")["volumes"]
    corr = load("toc_corrections.json")["corrections"]
    used = set()

    def correct(book_id, key, field, value):
        hits = [i for i, c in enumerate(corr) if c["book_id"] == book_id and c["key"] == key and c["field"] == field]
        if not hits:
            return value, False
        if len(hits) > 1:
            raise SystemExit(f"two corrections for {book_id} {key} {field}")
        c = corr[hits[0]]
        if c["ocr"] != value:
            raise SystemExit(f"correction {book_id} {key} {field}: expected OCR {c['ocr']!r}, parser gave {value!r}")
        used.add(hits[0])
        return c["value"], True

    rows, errors = [], []
    expected_no = {}
    last_section = {}
    for v in vols:
        bid, hem = v["book_id"], v["hemshech"]
        year_he, year, year_method = normalise(v["year_at_start"]["he"]), v["year_at_start"]["year"], v["year_at_start"]["method"]
        prev_page = 0
        for n in v["toc_pages"]:
            pdf = os.path.join(RAW, f"{bid}_{n}.pdf")
            if not os.path.exists(pdf):
                raise SystemExit(f"missing capture {pdf}; run scripts/fetch_toc.py")
            for it in tocparse.parse_page(tocparse.page_words(pdf)):
                if it["kind"] == "heading":
                    text, _ = correct(bid, it["text"], "heading", it["text"])
                    if text not in YEARS:
                        errors.append(f"{bid} p{n}: unknown year heading {text!r}")
                        continue
                    year_he, year, year_method = text, YEARS[text], "toc_heading"
                    continue
                if it["kind"] == "trailer":
                    continue
                want = expected_no.get(hem, 1)
                want_he = tocparse.to_hebrew_numeral(want)
                num_ocr = it["num_raw"].rstrip(".")
                key = want_he
                fixed = []
                num, f = correct(bid, key, "no", num_ocr)
                if f:
                    fixed.append("no")
                if num != want_he:
                    errors.append(f"{bid} p{n}: row number {num!r} (OCR {num_ocr!r}), expected {want_he!r}: {it['content_raw'][:40]}")
                expected_no[hem] = want + 1

                vals = {}
                content = normalise(it["content_raw"])
                content, f = correct(bid, key, "content", content)
                if f:
                    fixed.append("content")
                dibur, summary, sections = split_content(content)
                said = normalise(it["said_raw"])
                page = it["page_raw"].strip()
                for field, val in (("dibur", dibur), ("summary", summary), ("sections", sections),
                                   ("said", said), ("page_printed", page)):
                    nv, f = correct(bid, key, field, val)
                    if f:
                        fixed.append(field)
                    vals[field] = nv

                try:
                    page_num = tocparse.hebrew_numeral(vals["page_printed"])
                except (ValueError, KeyError) as e:
                    errors.append(f"{bid} {key}: page {vals['page_printed']!r}: {e}")
                    page_num = None
                if page_num is not None and page_num <= prev_page:
                    errors.append(f"{bid} {key}: page {vals['page_printed']} ({page_num}) not after {prev_page}")
                if page_num:
                    prev_page = page_num
                sec_first = sec_last = None
                if hem == "ayin-beis":
                    s = vals["sections"]
                    m = re.fullmatch(r"([א-ת]+)־([א-ת]+)", s or "")
                    if not m:
                        errors.append(f"{bid} {key}: sections {s!r} unreadable")
                    else:
                        try:
                            sec_first, sec_last = tocparse.hebrew_numeral(m.group(1)), tocparse.hebrew_numeral(m.group(2))
                        except ValueError as e:
                            errors.append(f"{bid} {key}: sections {s!r}: {e}")
                        else:
                            if sec_first != last_section.get(hem, 0) + 1 or sec_last < sec_first:
                                errors.append(f"{bid} {key}: sections {s} ({sec_first}-{sec_last}) do not follow {last_section.get(hem, 0)}")
                            last_section[hem] = sec_last
                elif vals["sections"]:
                    errors.append(f"{bid} {key}: unexpected sections {vals['sections']!r}")

                note = None
                if "*" in vals["dibur"]:
                    vals["dibur"] = vals["dibur"].replace("*", "")
                    note = next((normalise(x["text"]) for x in v.get("notes", []) if x["attached_to"] == want_he), None)
                    if note is None:
                        errors.append(f"{bid} {key}: footnote mark without a note in volumes.json")
                row = {
                    "hemshech": hem,
                    "book_id": bid,
                    "volume": v["volume"],
                    "no": want,
                    "no_he": want_he,
                    "dibur": vals["dibur"],
                    "summary": vals["summary"],
                    "said": vals["said"] or None,
                    "year": year,
                    "year_he": year_he,
                    "year_method": year_method,
                }
                row.update({"sections": vals["sections"], "section_first": sec_first, "section_last": sec_last})
                row.update({
                    "page_printed": vals["page_printed"],
                    "page_printed_n": page_num,
                    "pdf_page": page_num + v["offset"] if page_num else None,
                    "pdf_page_method": "offset_measured",
                    "toc_pdf_page": n,
                    "source_url": PAGEFEED.format(id=bid, n=n),
                    "text_method": "ocr_text_layer+visual_fix" if fixed else "ocr_text_layer",
                    "fixed_fields": fixed,
                    "note": note,
                })
                rows.append(row)
        for a in v["anchors"]:
            if tocparse.hebrew_numeral(a["printed"]) + v["offset"] != a["pdf_page"]:
                errors.append(f"{bid}: anchor pdf {a['pdf_page']} printed {a['printed']} disagrees with offset {v['offset']}")
    for i, c in enumerate(corr):
        if i not in used:
            errors.append(f"unused correction: {c}")
    return rows, errors


def main(argv):
    rows, errors = build()
    for e in errors:
        print("ERROR", e, file=sys.stderr)
    if errors:
        raise SystemExit(f"{len(errors)} errors")
    doc = {
        "about": "One row per maamar in the Kehot מפתח of each volume, as printed. Built by hebrewbooks/scripts/build.py from the מפתח pages of HebrewBooks ids 58811 (Samach-Vav) and 58807-58809 (Ayin-Beis); columns in hebrewbooks/data/README.md.",
        "rows": rows,
    }
    # one row per line
    text = "{\n" + '"about":' + json.dumps(doc["about"], ensure_ascii=False) + ',\n"rows":[\n' + \
        ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n]}\n"
    if "--check" in argv:
        with open(OUT, encoding="utf-8") as f:
            same = f.read() == text
        print("up to date" if same else "differs")
        raise SystemExit(0 if same else 1)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(text)
    by = {}
    for r in rows:
        by[(r["book_id"], r["volume"])] = by.get((r["book_id"], r["volume"]), 0) + 1
    print(f"wrote {os.path.relpath(OUT, PROJECT)}: {len(rows)} rows", by, f"{len(text.encode())} bytes")


if __name__ == "__main__":
    main(sys.argv[1:])
