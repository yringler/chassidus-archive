#!/usr/bin/env python3
"""Regenerate the review queue in TODO.md from the catalog and audio results.

TODO.md has two parts:
- Hand-written: open questions for the archive owner and cleanup ideas. Everything outside
  the GENERATED markers is preserved verbatim.
- Generated (between the markers): every file/series whose flags need a human look, grouped
  by flag, minus flags someone acknowledged in data/overrides.json ("ack_flags"), plus audio
  files the normalizer warned about (data/audio/files.json, if the sync has run).
Resolve an item by recording the decision in data/overrides.json and rebuilding; it then
drops out of the queue. Stdlib only. Run after the project's build_catalog.py (sync.py does this).

Usage: build_todo.py --project NAME
"""
from __future__ import annotations

import argparse
import json
from collections import defaultdict
from pathlib import Path

import project

BEGIN = "<!-- BEGIN GENERATED REVIEW QUEUE: written by drive-sync/scripts/build_todo.py; edits here are overwritten -->"
# marker written before the script moved to drive-sync/; still recognised so old TODO.md files update in place
LEGACY_BEGIN = "<!-- BEGIN GENERATED REVIEW QUEUE: written by scripts/build_todo.py; edits here are overwritten -->"
END = "<!-- END GENERATED REVIEW QUEUE -->"

# flag -> (why it needs a look, what to decide). Flags not listed are informational only.
FILE_FLAGS = {
    "duplicate_name": ("Two files share a name in one folder.", "Keep both, or exclude one."),
    "same_size_duplicate": ("Byte-identical size to another file: probably the same recording.",
                            "Exclude the copy, or ack if they really differ."),
    "likely_same_recording": ("Looks like the same recording in another format (e.g. WAV original + MP3 encode).",
                              "Keep the better source and exclude the other, or keep both."),
    "mislabeled_type": ("The name says one format, Drive serves another.", "Check what it really is; exclude if not audio."),
    "generic_content_type": ("Drive does not know the format; the audio pipeline sniffs it.", "Ack once the audio converted fine."),
    "name_says_missing": ("The filename itself says something is missing.", "Find the missing part, or ack."),
    "possibly_misfiled": ("Looks like it belongs in a different folder/series.", "Set series/book in overrides, or ack."),
    "root_file": ("Loose file at the top of the Drive, outside any collection.", "Set collection/subject, or ack."),
    "no_language": ("Language could not be inferred from folder names.", "Set language (en/yi/he)."),
}
SERIES_FLAGS = {
    "part_gaps": ("Shiur numbers skip; the missing ones may be absent from Drive.", "Ack if they never existed."),
    "duplicate_parts": ("The same shiur number appears more than once.", "Exclude the extra, or ack."),
    "unsorted_folder": ("The teacher marked this folder as not yet organized.", "Re-check after Drive is reorganized."),
}


def load(root: Path, rel: str):
    p = root / rel
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else None


class MarkerError(SystemExit):
    pass


def splice(text: str, generated: str) -> str:
    """Replace the generated block. Hand-written text is never dropped: with exactly one BEGIN
    followed by exactly one END the block is replaced; with neither it is appended; anything
    else (a missing, duplicated or misordered marker) is an error and nothing is written."""
    nb, ne = text.count(BEGIN), text.count(END)
    if nb == 0 and ne == 0:
        return text.rstrip() + "\n\n" + generated + "\n"
    if nb != 1 or ne != 1 or text.index(BEGIN) > text.index(END):
        raise MarkerError(f"TODO.md: expected one '{BEGIN[:40]}…' followed by one '{END}', found "
                          f"{nb} BEGIN and {ne} END marker(s). Fix the markers by hand; nothing was written.")
    return text[: text.index(BEGIN)] + generated + text[text.index(END) + len(END):]


def link(text: str, url: str) -> str:
    return f"[{text.replace('|', '/').replace(']', ')')}]({url})"


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(description="Regenerate the review queue in <project>/TODO.md")
    project.add_project_arg(ap)
    ROOT = project.project_dir(ap.parse_args(argv).project)
    TODO = ROOT / "TODO.md"
    files = load(ROOT, "data/catalog/files.json") or []
    series = load(ROOT, "data/catalog/series.json") or []
    audio = load(ROOT, "data/audio/files.json") or []
    by_id = {r["drive_id"]: r for r in files}
    out = [BEGIN, "", "## Review queue (generated)", ""]
    total = 0

    for kind, rows, flagmap in (("file", files, FILE_FLAGS), ("series", series, SERIES_FLAGS)):
        groups = defaultdict(list)
        for r in rows:
            if r.get("excluded"):
                continue
            acked = set(filter(None, (r.get("acked_flags") or "").split(";")))
            for f in filter(None, (r.get("flags") or "").split(";")):
                if f in flagmap and f not in acked:
                    groups[f].append(r)
        for f in flagmap:
            if not groups[f]:
                continue
            why, todo = flagmap[f]
            out += [f"### `{f}` ({len(groups[f])} {kind}{'s' if len(groups[f]) != 1 else ''})", "",
                    f"{why} **To resolve:** {todo}", ""]
            if kind == "file":
                out += ["| File | drive_id | Notes |", "|---|---|---|"]
                out += [f"| {link(r['drive_path'], r['drive_url'])} | `{r['drive_id']}` | {(r.get('notes') or '').replace('|', '/')} |"
                        for r in groups[f]]
            else:
                out += ["| Folder | Detail |", "|---|---|"]
                for r in groups[f]:
                    detail = f"missing: {r['missing_parts']}" if f == "part_gaps" else (
                        f"duplicates: {r['duplicate_parts']}" if f == "duplicate_parts" else f"{r['file_count']} files")
                    out.append(f"| {link(r['folder_path'] or '(root)', r['folder_drive_url'])} | {detail} |")
            out.append("")
            total += len(groups[f])

    bad = [a for a in audio if (not a.get("ok", True) or a.get("warnings")) and a.get("drive_id") in by_id
           and not by_id[a["drive_id"]].get("excluded")
           and "audio_warning" not in (by_id[a["drive_id"]].get("acked_flags") or "")]
    if bad:
        out += [f"### Audio problems ({len(bad)} files)", "",
                "The normalizer failed or warned (clipping, very quiet, partly undecodable, …), the file is not "
                "audio, or it failed 3 times and is quarantined (the sync stops retrying it until it changes "
                "in Drive or runs with `--retry-quarantined`). "
                "**To resolve:** listen, then exclude, replace in Drive, or ack with `audio_warning`.", "",
                "| File | ok | Warnings |", "|---|---|---|"]
        for a in bad:
            r = by_id[a["drive_id"]]
            w = "; ".join(a.get("warnings") or []).replace("|", "/")
            ok = "**quarantined**" if a.get("quarantined") else ("yes" if a.get("ok") else "**no**")
            out.append(f"| {link(r['drive_path'], r['drive_url'])} | {ok} | {w} |")
        out.append("")
        total += len(bad)

    if total == 0:
        out += ["Nothing waiting for review.", ""]
    out.append(END)
    generated = "\n".join(out)

    if TODO.exists():
        text = splice(TODO.read_text(encoding="utf-8").replace(LEGACY_BEGIN, BEGIN), generated)
    else:
        text = f"# TODO: {ROOT.name}\n\n" + generated + "\n"
    tmp = TODO.with_name(TODO.name + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    tmp.replace(TODO)
    print(f"TODO.md: {total} items in the review queue")


if __name__ == "__main__":
    main()
