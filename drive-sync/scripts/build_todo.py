#!/usr/bin/env python3
"""Regenerate the review queue in TODO.md from the catalog and audio results.

TODO.md has two parts:
- Hand-written: open questions for the archive owner and cleanup ideas. Everything outside
  the GENERATED markers is preserved verbatim.
- Generated (between the markers): every file/series whose flags need a human look, grouped
  by flag, minus flags someone acknowledged in data/overrides.json ("ack_flags"), plus the audio
  triage of data/audio/files/ (if the sync has run): one row per file only for an actionable result
  (see audio_issues()), and one paragraph of counts for everything else.
Resolve an item by recording the decision in data/overrides.json and rebuilding; it then
drops out of the queue. Stdlib only. Run after the project's build_catalog.py (sync.py does this).
Reads data/catalog/files/, data/catalog/series/ and data/audio/files/ (sharded JSONL; tables.py).

Usage: build_todo.py --project NAME
"""
from __future__ import annotations

import argparse
import re
import statistics
from collections import Counter, defaultdict

import project
import tables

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


# ---- audio triage
# Clipping is "severe" when this fraction of the source's samples sit at full scale (0 dBFS).
# Chosen from baras (2026-12-10): 158 of 199 sources have some clipping, median 0.038%, 90th percentile
# 0.11%; the 14 at 0.15% or more are the worst 9% of the clipped files (7% of all) and stand apart
# (the next lower is 0.13%). The normalizer itself warns from 0.01%. Clipping cannot be repaired.
SEVERE_CLIP_FRACTION = 0.0015
CLIP_RE = re.compile(r"^source is clipped \((\d+) full-scale samples\)")
# warnings that need a person (listen; exclude, replace in Drive, or ack)
ACTION_WARNINGS = (("noisy", re.compile(r"^noisy source")), ("very_quiet", re.compile(r"^very quiet source")),
                   ("loudness_off_target", re.compile(r"^loudness off target")),
                   ("update_failed", re.compile(r"^update failed")))
# informational: never a row of their own, only counted in the summary
INFO_WARNINGS = (("true_peak_over_0", re.compile(r"^source true peak .* is over 0")),
                 ("upsampled", re.compile(r"^source is \d+ Hz; upsampled")))


def clip_fraction(a: dict) -> float | None:
    """Full-scale samples / (source duration x sample rate x channels counted), or None if not clipped/unknown.
    The normalizer counts full-scale samples per channel for stereo and on the mono mix otherwise."""
    n = next((int(m.group(1)) for w in a.get("warnings") or [] if (m := CLIP_RE.match(w))), None)
    dur, sr, ch = a.get("source_duration_s"), a.get("source_sample_rate"), a.get("source_channels")
    if n is None or not dur or not sr:
        return None
    return n / (dur * sr * (2 if ch == 2 else 1))


def audio_issues(a: dict) -> list[str]:
    """Why this audio result needs a person; empty if it does not. Only these get a row in TODO.md:
    failed, quarantined, ok=false (undecodable stretch, or not audio), noisy, very quiet, loudness off target,
    a failed update, and clipping at SEVERE_CLIP_FRACTION or more."""
    out = []
    if a.get("quarantined"):
        out.append("**quarantined** after repeated failures" + (f": {a['last_error']}" if a.get("last_error") else ""))
    elif a.get("status") == "failed":
        out.append("**failed**" + (f": {a['last_error']}" if a.get("last_error") else ""))
    elif a.get("status") == "skipped":
        out.append("skipped, not audio" + (f": {a['skip_reason']}" if a.get("skip_reason") else ""))
    elif a.get("ok") is False:
        out.append("**ok=false**: 1 s or more of the source could not be decoded")
    for w in a.get("warnings") or []:
        if any(rx.match(w) for _, rx in ACTION_WARNINGS):
            out.append(w)
    f = clip_fraction(a)
    if f is not None and f >= SEVERE_CLIP_FRACTION:
        out.append(f"severe clipping: {f:.2%} of samples at full scale")
    return out


def warning_kind(w: str) -> str:
    for name, rx in ACTION_WARNINGS + INFO_WARNINGS:
        if rx.match(w):
            return name
    if CLIP_RE.match(w):
        return "clipped"
    if w.startswith("skipped:"):          # a skipped (not audio) file: already a row of its own
        return "skipped"
    return re.sub(r"\d[\d.,]*", "N", w.split(":")[0]).strip()


def audio_section(audio: list[dict], by_id: dict) -> tuple[list[str], int]:
    """The audio part of the queue: actionable rows, then a paragraph of counts. Returns (lines, rows listed)."""
    live = [a for a in audio if a.get("drive_id") in by_id and not by_id[a["drive_id"]].get("excluded")]
    if not live:
        return [], 0
    acked = {a["drive_id"] for a in live if "audio_warning" in (by_id[a["drive_id"]].get("acked_flags") or "")}
    listed = [(a, iss) for a in live if a["drive_id"] not in acked and (iss := audio_issues(a))]
    out = []
    if listed:
        out += [f"### Audio problems ({len(listed)} file{'s' if len(listed) != 1 else ''})", "",
                "Listed only when a person can act: the file failed or is quarantined (the sync stops retrying it "
                "until it changes in Drive or runs with `--retry-quarantined`), is not audio, could not be fully "
                "decoded, is noisy or very quiet, missed the loudness target, or is severely clipped "
                f"(≥ {SEVERE_CLIP_FRACTION:.2%} of samples at full scale). "
                "**To resolve:** listen, then exclude, replace in Drive, or ack with `audio_warning`.", "",
                "| File | ok | Issues |", "|---|---|---|"]
        for a, iss in listed:
            r = by_id[a["drive_id"]]
            ok = "**quarantined**" if a.get("quarantined") else ("yes" if a.get("ok") else "**no**")
            out.append(f"| {link(r['drive_path'], r['drive_url'])} | {ok} | {'; '.join(iss).replace('|', '/')} |")
        out.append("")
    # the rest, as counts
    n = len(live)
    kinds = Counter(k for a in live for k in {warning_kind(w) for w in a.get("warnings") or []})
    fr = [f for a in live if (f := clip_fraction(a)) is not None]
    severe = sum(f >= SEVERE_CLIP_FRACTION for f in fr)
    parts = []
    if kinds["clipped"]:
        med = f", median {statistics.median(fr):.3%} of samples" if fr else ""
        parts.append(f"{kinds['clipped']} of {n} sources {'has' if kinds['clipped'] == 1 else 'have'} some clipping{med}; it cannot be repaired, so a file "
                     f"is listed above only at {SEVERE_CLIP_FRACTION:.2%} or more ({severe} file{'s' if severe != 1 else ''})")
    if kinds["true_peak_over_0"]:
        parts.append(f"{kinds['true_peak_over_0']} {'has' if kinds['true_peak_over_0'] == 1 else 'have'} a source true peak over 0 dBTP (informational; "
                     "the output is limited to −1.5 dBTP)")
    if kinds["upsampled"]:
        parts.append(f"{kinds['upsampled']} {'was' if kinds['upsampled'] == 1 else 'were'} recorded below 44.1 kHz and upsampled (informational)")
    other = sorted((k, v) for k, v in kinds.items()
                   if k not in {"clipped", "true_peak_over_0", "upsampled", "skipped"} | {x for x, _ in ACTION_WARNINGS})
    if other:
        parts.append("other warnings, not listed per file: " + ", ".join(f"{k} {v}" for k, v in other))
    if acked:
        parts.append(f"{len(acked)} acknowledged with `audio_warning` (not listed)")
    clean = sum(1 for a in live if not a.get("warnings") and a.get("ok") is not False and a.get("status") == "uploaded")
    out += [f"**Audio summary** ({n} synced files, {len(listed)} listed above, {clean} with no warning at all): "
            + ("; ".join(parts) if parts else "no warnings") + ".", ""]
    return out, len(listed)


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
    files = tables.load(ROOT, "files", default=[])
    series = tables.load(ROOT, "series", default=[])
    audio = tables.load(ROOT, "audio_files", default=[])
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
            noun = kind if len(groups[f]) == 1 else ("series" if kind == "series" else kind + "s")
            out += [f"### `{f}` ({len(groups[f])} {noun})", "",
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

    lines, n_audio = audio_section(audio, by_id)
    out += lines
    total += n_audio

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
