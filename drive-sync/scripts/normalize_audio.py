#!/usr/bin/env python3
"""Probe and normalize lecture audio to one consistent MP3 format.

Imported by the sync script; also usable from the command line:

    normalize_audio.py probe FILE
    normalize_audio.py normalize SRC DST [--title T] [--artist A] [--album B]
                                         [--track N] [--date D] [--language L]
                                         [--comment C]

Both print JSON. Exit status: 0 ok, 1 output written but ok=False (salvaged a
damaged source), 2 NormalizeError (not audio, or output failed verification).

Target (see gurari/docs/audio-normalization.md for the reasoning):
    MP3 / libmp3lame, CBR 96 kbps, mono, 44.1 kHz, Info (Xing) + LAME tag
    loudness: EBU R128, I=-18 LUFS, TP=-1.5 dBTP, LRA=11 LU; plain gain when
    the true peak allows it ("linear"), otherwise ffmpeg loudnorm dynamic mode
    tags: one ID3v2.3 tag, UTF-16 text frames, no pictures, no ID3v1; every
    source tag is dropped and only the catalog-supplied tags are written.

Stdlib + ffmpeg/ffprobe (subprocess) only. Every input file is treated as
untrusted: the format is sniffed from its bytes, ffmpeg is told which demuxer
to use (never auto-detected, so playlists and other network-capable formats
are refused) and may only open local files.
"""
from __future__ import annotations

import argparse
import ctypes
import ctypes.util
import hashlib
import json
import math
import mmap
import os
import re
import shutil
import struct
import subprocess
import sys
import threading
import unicodedata
from pathlib import Path

__all__ = ["NormalizeError", "TransientError", "NOT_AUDIO_KINDS", "not_audio_kind", "probe", "normalize",
           "retag", "build_tag", "kill_children", "TARGET", "VERSION"]

# Bump when a change here changes the output bytes for the same source and tags (target,
# filter chain, encoder settings, tag layout). sync.py re-encodes every file whose manifest
# entry has another VERSION. Do not bump for changes that leave outputs identical.
VERSION = "2"  # 2: loudness target -18 LUFS (1: -16)

FFMPEG = os.environ.get("FFMPEG", "ffmpeg")
FFPROBE = os.environ.get("FFPROBE", "ffprobe")
TIMEOUT_S = 4 * 3600  # per ffmpeg call when the duration is unknown
# when the duration is known: allow 300 s + 1 s per audio second (real runs go 10-100x real time)

TARGET = {
    "container": "mp3",
    "encoder": "libmp3lame",
    "bitrate_kbps": 96,          # mono; a kept-stereo source gets STEREO_BITRATE_KBPS
    "bitrate_mode": "CBR",
    "lame_quality": 2,           # -compression_level 2 == lame -q 2
    "sample_rate": 44100,
    "channels": 1,
    "resampler": "soxr",
    "loudness_I": -18.0,         # user decision 2026-12-10: -18 (was -16) for MP3 true-peak headroom
    "loudness_TP": -1.5,
    "loudness_LRA": 11.0,
    "id3": "ID3v2.3, UTF-16 text frames, no pictures, no ID3v1",
}
STEREO_BITRATE_KBPS = 128
KEEP_STEREO_SIDE_DB = -3.0     # keep stereo if side RMS is within 3 dB of mid RMS (corr < ~0.33)
DUAL_MONO_SIDE_DB = -40.0      # below this the channels are copies of each other
DEAD_CHANNEL_DB = 20.0         # a channel this much quieter than the other is dropped
SILENCE_DB = -50.0
SILENCE_MIN_S = 2.0
LOUDNESS_TOLERANCE_LU = 1.0
CORRECTION_THRESHOLD_LU = 0.8  # re-encode once if loudnorm's dynamic mode misses by more than this
QUIET_LUFS = -35.0             # warn: needs > 17 dB of gain to reach the -18 LUFS target
NOISY_SNR_DB = 15.0            # warn: integrated loudness minus 10th-percentile momentary loudness below this
MAX_LOST_AUDIO_S = 1.0
LOST_WARN_S = 0.1              # below this a structural/decoded difference is decoder delay, not damage
OVERSHOOT_WARN_PER_HOUR = 1000  # warn about MP3 overshoot only above this many 0 dBFS samples per hour


class NormalizeError(Exception):
    """Source is not decodable audio, or the output failed verification.

    `.result` holds whatever was gathered before the failure (may be None).
    Use not_audio_kind(e.result) to tell a positive "this is not audio" verdict from a failure.
    """

    def __init__(self, message: str, result: dict | None = None):
        super().__init__(message)
        self.result = result


class TransientError(NormalizeError):
    """ffmpeg/ffprobe was killed (signal, OOM killer, shutdown): says nothing about the file. Retry."""


# Sniffed kinds that are positively not audio. Only these may make a caller delete an earlier
# upload; "unknown" (bytes we cannot identify) is not audio for us, but is not proof either.
NOT_AUDIO_KINDS = {"pdf", "zip", "html", "playlist", "empty"}


def not_audio_kind(result: dict | None) -> str | None:
    """'pdf', 'html', ... or 'unknown' when the source was sniffed as non-audio; None otherwise.

    A file sniffed as an audio format that then fails to decode is NOT "not audio": it is a
    failure (damaged file, or a killed decoder) and must be retried, never treated as a verdict.
    """
    for i in ((result or {}).get("source") or {}).get("issues") or []:
        if i.startswith("not_audio:"):
            return i.split(":", 1)[1]
    return None


# --------------------------------------------------------------------------
# format sniffing

AUDIO_DEMUXERS = {
    "mp3": "mp3", "wav": "wav", "aiff": "aiff", "mp4": "mov", "ogg": "ogg",
    "flac": "flac", "matroska": "matroska", "aac": "aac", "amr": "amr",
    "asf": "asf", "caf": "caf",
}


def _id3v2_total_size(buf: bytes, pos: int) -> int | None:
    if buf[pos:pos + 3] != b"ID3" or len(buf) < pos + 10:
        return None
    flags = buf[pos + 5]
    sz = _synchsafe(buf[pos + 6:pos + 10])
    return 10 + sz + (10 if flags & 0x10 else 0)


def _synchsafe(b: bytes) -> int:
    return (b[0] & 0x7F) << 21 | (b[1] & 0x7F) << 14 | (b[2] & 0x7F) << 7 | (b[3] & 0x7F)


def _sniff(head: bytes) -> tuple[str, int]:
    """Return (format, offset of the payload after any leading ID3v2 tags)."""
    pos = 0
    while True:  # some files carry several ID3v2 tags back to back
        n = _id3v2_total_size(head, pos)
        if n is None:
            break
        pos += n
    b = head[pos:pos + 64]
    if not head:
        return "empty", 0
    if pos >= len(head):
        return ("mp3" if pos else "unknown"), pos  # tag larger than our window
    if b[:4] in (b"RIFF", b"RF64") and b[8:12] == b"WAVE":
        return "wav", pos
    if b[:4] == b"FORM" and b[8:12] in (b"AIFF", b"AIFC"):
        return "aiff", pos
    if b[4:8] == b"ftyp":
        return "mp4", pos
    if b[:4] == b"OggS":
        return "ogg", pos
    if b[:4] == b"fLaC":
        return "flac", pos
    if b[:4] == b"\x1a\x45\xdf\xa3":
        return "matroska", pos
    if b[:5] == b"#!AMR":
        return "amr", pos
    if b[:4] == b"\x30\x26\xb2\x75":
        return "asf", pos
    if b[:4] == b"caff":
        return "caf", pos
    if b[:5] == b"%PDF-":
        return "pdf", pos
    if b[:4] == b"PK\x03\x04":
        return "zip", pos
    low = b.lstrip()[:15].lower()
    if low.startswith((b"<!doctype", b"<html", b"<?xml", b"<head", b"<body")):
        return "html", pos
    if low.startswith(b"#extm3u") or low.startswith(b"[playlist]"):
        return "playlist", pos
    # raw MPEG audio / ADTS: look for two consecutive valid frames in the window
    i = pos
    limit = min(len(head) - 4, pos + 65536)
    while i < limit:
        j = head.find(b"\xff", i, limit)
        if j < 0:
            break
        if head[j + 1] & 0xE0 == 0xE0:
            if (head[j + 1] >> 1) & 3 == 0 and head[j + 1] & 0xF6 == 0xF0:
                return "aac", pos
            h = _mpa_header(head, j)
            if h and j + h["size"] + 4 <= len(head):
                h2 = _mpa_header(head, j + h["size"])
                if h2 and h2["sr"] == h["sr"] and h2["layer"] == h["layer"]:
                    return "mp3", pos
        i = j + 1
    return "unknown", pos


# --------------------------------------------------------------------------
# MPEG audio frame scanner

_BR = {
    (1, 1): [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
    (1, 2): [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
    (1, 3): [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
    (2, 1): [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
    (2, 2): [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
    (2, 3): [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
}
_SR = {3: (44100, 48000, 32000), 2: (22050, 24000, 16000), 0: (11025, 12000, 8000)}
_MODES = ("stereo", "joint_stereo", "dual_channel", "mono")


def _mpa_header(buf, i: int) -> dict | None:
    if i + 4 > len(buf):
        return None
    b0, b1, b2, b3 = buf[i], buf[i + 1], buf[i + 2], buf[i + 3]
    if b0 != 0xFF or b1 & 0xE0 != 0xE0:
        return None
    ver_bits = (b1 >> 3) & 3
    layer_bits = (b1 >> 1) & 3
    br_idx = b2 >> 4
    sr_idx = (b2 >> 2) & 3
    if ver_bits == 1 or layer_bits == 0 or br_idx in (0, 15) or sr_idx == 3:
        return None
    layer = 4 - layer_bits
    v = 1 if ver_bits == 3 else 2
    br = _BR[(v, layer)][br_idx] * 1000
    sr = _SR[ver_bits][sr_idx]
    pad = (b2 >> 1) & 1
    if layer == 1:
        spf, size = 384, (12 * br // sr + pad) * 4
    elif layer == 2:
        spf, size = 1152, 144 * br // sr + pad
    else:
        spf = 1152 if v == 1 else 576
        size = (144 if v == 1 else 72) * br // sr + pad
    return {"ver": {3: "1", 2: "2", 0: "2.5"}[ver_bits], "layer": layer, "br": br, "sr": sr,
            "spf": spf, "size": size, "mode": _MODES[b3 >> 6]}


def _scan_mp3(mm, start: int, end: int) -> dict:
    """Walk MPEG frames between start and end; report structure and junk."""
    frames = 0
    samples = 0
    br_hist: dict[int, int] = {}
    srs: set[int] = set()
    modes: set[str] = set()
    vers: set[str] = set()
    junk_bytes = 0
    zero_bytes = 0
    junk_regions = []
    midstream_tags = []
    xing = vbri = lame = None
    first = True
    pos = start
    payload_bytes = 0
    while pos < end - 4:
        h = _mpa_header(mm, pos)
        ok = False
        if h and h["size"] > 4:
            nxt = pos + h["size"]
            if nxt >= end - 4 or nxt > end:
                ok = nxt <= end + 1  # last frame (allow 1 byte short)
            else:
                h2 = _mpa_header(mm, nxt)
                ok = bool(h2 and h2["sr"] == h["sr"] and h2["layer"] == h["layer"])
            if not ok and frames > 0 and nxt <= end:
                # tolerate a frame followed by junk if it matches the stream so far
                ok = h["sr"] in srs and h["mode"] in modes
        if ok:
            if first:
                first = False
                x = _parse_xing(mm, pos, h)
                if x:
                    xing, lame = x
                    pos += h["size"]
                    continue
                if mm[pos + 36:pos + 40] == b"VBRI":
                    vbri = {"frames": struct.unpack(">I", mm[pos + 50:pos + 54])[0]}
                    pos += h["size"]
                    continue
            frames += 1
            samples += h["spf"]
            br_hist[h["br"] // 1000] = br_hist.get(h["br"] // 1000, 0) + 1
            srs.add(h["sr"])
            modes.add(h["mode"])
            vers.add(f"MPEG{h['ver']} L{h['layer']}")
            payload_bytes += h["size"]
            pos += h["size"]
            continue
        # resync: find next position with a valid frame chain
        j = pos + 1
        while j < end - 4:
            j = mm.find(b"\xff", j, end)
            if j < 0:
                j = end
                break
            hj = _mpa_header(mm, j)
            if hj:
                n2 = j + hj["size"]
                if n2 >= end - 4 or (_mpa_header(mm, n2) and _mpa_header(mm, n2)["sr"] == hj["sr"]):
                    break
            j += 1
        gap = min(j, end) - pos
        if gap > 0 and not mm[pos:pos + gap].strip(b"\x00"):
            zero_bytes += gap  # zero padding (e.g. after an ID3 tag): harmless
        elif gap > 0:
            junk_bytes += gap
            chunk = mm[pos:min(pos + gap, pos + (1 << 20))]
            kinds = [k for k, m in (("ID3v2", b"ID3"), ("ID3v1", b"TAG"), ("APE", b"APETAGEX"),
                                    ("RIFF", b"RIFF")) if m in chunk]
            if kinds:
                midstream_tags.append({"offset": pos, "kinds": kinds})
            if len(junk_regions) < 10:
                junk_regions.append({"offset": pos, "bytes": gap})
        pos = j
    sr = max(srs) if len(srs) == 1 else (sorted(srs)[0] if srs else 0)
    out = {
        "audio_frames": frames,
        "versions": sorted(vers),
        "sample_rates": sorted(srs),
        "channel_modes": sorted(modes),
        "bitrate_histogram_kbps": {str(k): v for k, v in sorted(br_hist.items())},
        "bitrate_mode": ("CBR" if len(br_hist) == 1 else "VBR") if br_hist else None,
        "xing": xing,
        "vbri": vbri,
        "lame": lame,
        "junk_bytes": junk_bytes,
        "zero_padding_bytes": zero_bytes,
        "junk_regions": junk_regions,
        "midstream_tags": midstream_tags,
        "avg_bitrate_kbps": round(payload_bytes * 8 * sr / samples / 1000, 1) if samples and sr else None,
    }
    if sr and samples:
        trim = (lame["delay"] + lame["padding"]) if lame else 0
        out["duration_structural"] = round((samples - trim) / sr, 3)
        out["frame_duration_s"] = samples / frames / sr
    else:
        out["duration_structural"] = None
        out["frame_duration_s"] = None
    return out


def _parse_xing(mm, pos: int, h: dict):
    mono = h["mode"] == "mono"
    if h["ver"] == "1":
        off = 21 if mono else 36
    else:
        off = 13 if mono else 21
    p = pos + off
    tag = bytes(mm[p:p + 4])
    if tag not in (b"Xing", b"Info"):
        return None
    flags = struct.unpack(">I", mm[p + 4:p + 8])[0]
    q = p + 8
    x = {"type": tag.decode(), "frames": None, "bytes": None, "toc": bool(flags & 4), "quality": None}
    if flags & 1:
        x["frames"] = struct.unpack(">I", mm[q:q + 4])[0]
        q += 4
    if flags & 2:
        x["bytes"] = struct.unpack(">I", mm[q:q + 4])[0]
        q += 4
    if flags & 4:
        q += 100
    if flags & 8:
        x["quality"] = struct.unpack(">I", mm[q:q + 4])[0]
        q += 4
    lame = None
    enc = bytes(mm[q:q + 9])
    if enc[:4] in (b"LAME", b"Lavc", b"Lavf", b"L3.9", b"GOGO") or enc[:4].isalpha():
        d = mm[q + 21:q + 24]
        delay = (d[0] << 4) | (d[1] >> 4)
        padding = ((d[1] & 0x0F) << 8) | d[2]
        lame = {"encoder": enc.rstrip(b"\x00 ").decode("latin-1"), "delay": delay, "padding": padding}
    return x, lame


# --------------------------------------------------------------------------
# tag parsing (ID3v2.2/2.3/2.4, ID3v1, APE) and text sanity checks

_HEB = re.compile(r"[\u0590-\u05FF]")


def _text_issues(s: str, latin1: bool) -> list[str]:
    issues = []
    if "\ufffd" in s:
        issues.append("replacement_char")
    if re.search(r"\?{3,}", s):
        issues.append("question_marks_lossy_conversion")
    if re.search(r"[\x00-\x08\x0b-\x1f\x7f]", s):
        issues.append("control_chars")
    if latin1 or not _HEB.search(s):
        if re.search(r"\u00d7[\u0080-\u00bf]", s):
            try:
                fixed = s.encode("latin-1").decode("utf-8")
                if _HEB.search(fixed):
                    issues.append("utf8_hebrew_read_as_latin1")
            except (UnicodeError, ValueError):
                pass
        elif len(re.findall(r"[\u00e0-\u00fa]", s)) >= 2:
            try:
                fixed = s.encode("latin-1").decode("cp1255")
                if len(_HEB.findall(fixed)) >= 2:
                    issues.append("cp1255_hebrew_read_as_latin1")
            except (UnicodeError, ValueError):
                pass
    return issues


def _decode_text(enc: int, data: bytes) -> str:
    try:
        if enc == 0:
            s = data.decode("latin-1")
        elif enc == 1:
            s = data.decode("utf-16") if data[:2] in (b"\xff\xfe", b"\xfe\xff") else data.decode("utf-16-le")
        elif enc == 2:
            s = data.decode("utf-16-be")
        elif enc == 3:
            s = data.decode("utf-8", errors="replace")
        else:
            s = data.decode("latin-1")
    except UnicodeError:
        s = data.decode("latin-1", errors="replace")
    return s.rstrip("\x00")


def _split_term(enc: int, data: bytes) -> tuple[bytes, bytes]:
    if enc in (1, 2):
        for i in range(0, len(data) - 1, 2):
            if data[i:i + 2] == b"\x00\x00":
                return data[:i], data[i + 2:]
        return data, b""
    i = data.find(b"\x00")
    return (data, b"") if i < 0 else (data[:i], data[i + 1:])


def _parse_id3v2(buf, pos: int) -> dict:
    major, rev, flags = buf[pos + 3], buf[pos + 4], buf[pos + 5]
    size = _synchsafe(buf[pos + 6:pos + 10])
    body = bytes(buf[pos + 10:pos + 10 + size])
    out = {"version": f"2.{major}.{rev}", "size": size, "frames": [], "pictures": 0,
           "picture_bytes": 0, "padding_bytes": 0, "issues": []}
    if flags & 0x80 and major < 4:
        body = body.replace(b"\xff\x00", b"\xff")
    i = 0
    if flags & 0x40:
        if major == 3:
            i = 4 + struct.unpack(">I", body[0:4])[0]
        elif major == 4:
            i = _synchsafe(body[0:4])
    idlen, hlen = (3, 6) if major == 2 else (4, 10)
    while i + hlen <= len(body):
        fid = body[i:i + idlen]
        if fid[0:1] == b"\x00":
            out["padding_bytes"] = len(body) - i
            break
        if not re.fullmatch(rb"[A-Z0-9]{3,4}", fid):
            out["issues"].append(f"bad_frame_id_at_{i}")
            break
        if major == 2:
            fsz = int.from_bytes(body[i + 3:i + 6], "big")
        elif major == 3:
            fsz = struct.unpack(">I", body[i + 4:i + 8])[0]
        else:
            fsz = _synchsafe(body[i + 4:i + 8])
        data = body[i + hlen:i + hlen + fsz]
        if major == 4 and len(body) >= i + 10 and body[i + 9] & 0x02:
            data = data.replace(b"\xff\x00", b"\xff")
        i += hlen + fsz
        fid_s = fid.decode()
        fr: dict = {"id": fid_s, "size": fsz}
        if fid_s in ("APIC", "PIC"):
            out["pictures"] += 1
            out["picture_bytes"] += fsz
            if data:
                enc = data[0]
                if fid_s == "APIC":
                    mime, rest = data[1:].split(b"\x00", 1) if b"\x00" in data[1:] else (data[1:], b"")
                    fr["mime"] = mime[:40].decode("latin-1")
            out["frames"].append(fr)
            continue
        if not data:
            out["frames"].append(fr)
            continue
        enc = data[0]
        if fid_s[0] == "T" or fid_s in ("COMM", "COM", "USLT", "ULT", "WXXX", "WXX"):
            fr["encoding"] = {0: "latin1", 1: "utf16", 2: "utf16be", 3: "utf8"}.get(enc, f"bad({enc})")
            if fid_s in ("COMM", "COM", "USLT", "ULT"):
                lang = data[1:4].decode("latin-1", "replace")
                desc, text = _split_term(enc, data[4:])
                fr["lang"] = lang
                fr["desc"] = _decode_text(enc, desc)[:100]
                val = _decode_text(enc, text)
            elif fid_s in ("TXXX", "TXX", "WXXX", "WXX"):
                desc, text = _split_term(enc, data[1:])
                fr["desc"] = _decode_text(enc, desc)[:100]
                val = _decode_text(enc, text) if fid_s.startswith("T") else text.decode("latin-1")
            else:
                val = _decode_text(enc, data[1:])
            fr["value"] = val[:300]
            iss = _text_issues(val, enc == 0)
            if iss:
                fr["issues"] = iss
        elif fid_s in ("PRIV", "GEOB", "UFID"):
            owner = data.split(b"\x00", 1)[0]
            fr["owner"] = owner[:60].decode("latin-1")
        out["frames"].append(fr)
    return out


_ID3V1_GENRES_NOTE = "index"  # genre stored as byte index; we only report the number


def _parse_id3v1(b: bytes) -> dict:
    def f(x):
        return x.split(b"\x00", 1)[0].decode("latin-1").rstrip()
    d = {"title": f(b[3:33]), "artist": f(b[33:63]), "album": f(b[63:93]), "year": f(b[93:97]),
         "comment": f(b[97:127]), "genre_index": b[127]}
    if b[125] == 0 and b[126] != 0:
        d["version"] = "1.1"
        d["track"] = b[126]
        d["comment"] = f(b[97:125])
    else:
        d["version"] = "1.0"
    iss = sorted({i for k in ("title", "artist", "album", "comment") for i in _text_issues(d[k], True)})
    if iss:
        d["issues"] = iss
    return d


_JUNK_PATTERNS = [
    ("title_has_file_extension", lambda k, v: k in ("TIT2", "TT2", "title") and re.search(r"\.(mp3|wav|m4a)\s*$", v, re.I)),
    ("zero_date", lambda k, v: k in ("TYER", "TDRC", "TYE", "date") and re.fullmatch(r"0+", v.strip())),
    ("empty_value", lambda k, v: not v.strip()),
    ("trial_software_tag", lambda k, v: "trial version" in v.lower()),
]


def _tag_findings(id3s: list[dict], v1: dict | None) -> list[str]:
    issues = set()
    if len(id3s) > 1:
        issues.add("multiple_id3v2_tags")
    for t in id3s:
        for fr in t["frames"]:
            for i in fr.get("issues", []):
                issues.add(f"text:{i}")
            v = fr.get("value")
            if v is not None:
                for name, pred in _JUNK_PATTERNS:
                    if pred(fr["id"], v):
                        issues.add(f"junk:{name}")
        if t["pictures"]:
            issues.add("embedded_picture")
        issues.update(t["issues"])
    if v1:
        issues.add("id3v1_present")
        for i in v1.get("issues", []):
            issues.add(f"id3v1:{i}")
    return sorted(issues)


def _tail_tags(mm, end: int) -> tuple[int, dict | None, bool, bool]:
    """Strip ID3v1 / APEv2 / Lyrics3 from the end; return (new_end, id3v1, ape, lyrics3)."""
    v1 = None
    ape = lyr = False
    if end >= 128 and mm[end - 128:end - 125] == b"TAG":
        v1 = _parse_id3v1(bytes(mm[end - 128:end]))
        end -= 128
    if end >= 15 and mm[end - 9:end] in (b"LYRICS200", b"LYRICSEND"):
        lyr = True
        if mm[end - 9:end] == b"LYRICS200":
            try:
                n = int(mm[end - 15:end - 9])
                end -= 15 + n
            except ValueError:
                pass
    if end >= 32 and mm[end - 32:end - 24] == b"APETAGEX":
        ape = True
        n = struct.unpack("<I", mm[end - 20:end - 16])[0]
        flags = struct.unpack("<I", mm[end - 12:end - 8])[0]
        end -= n + (32 if flags & 0x80000000 else 0)
    return max(end, 0), v1, ape, lyr


# --------------------------------------------------------------------------
# AMR (storage format, RFC 4867 section 5)

_AMR_NB = [12, 13, 15, 17, 19, 20, 26, 31, 5, 0, 0, 0, 0, 0, 0, 0]
_AMR_WB = [17, 23, 32, 36, 40, 46, 50, 58, 60, 5, 0, 0, 0, 0, 0, 0]


def _scan_amr(mm, size: int) -> dict:
    wb = mm[:9] == b"#!AMR-WB\n"
    i = 9 if wb else 6
    table = _AMR_WB if wb else _AMR_NB
    frames = 0
    types: dict[int, int] = {}
    while i < size:
        ft = (mm[i] >> 3) & 15
        types[ft] = types.get(ft, 0) + 1
        frames += 1
        i += 1 + table[ft]
    return {"variant": "AMR-WB" if wb else "AMR-NB", "frames": frames,
            "frame_types": {str(k): v for k, v in sorted(types.items())},
            "truncated_last_frame": i > size,
            "duration_structural": round(frames * 0.02, 3)}


# --------------------------------------------------------------------------
# WAV header


def _parse_wav(mm, size: int) -> dict:
    out = {"chunks": [], "issues": [], "info_tags": {}}
    riff_size = struct.unpack("<I", mm[4:8])[0]
    if riff_size + 8 != size:
        out["issues"].append(f"riff_size_mismatch(header={riff_size + 8},file={size})")
    i = 12
    while i + 8 <= min(size, len(mm)):
        cid = bytes(mm[i:i + 4])
        csz = struct.unpack("<I", mm[i + 4:i + 8])[0]
        out["chunks"].append({"id": cid.decode("latin-1"), "size": csz})
        if cid == b"fmt ":
            fmt, ch, sr, byterate, align, bits = struct.unpack("<HHIIHH", mm[i + 8:i + 24])
            out["fmt"] = {"format_tag": fmt, "channels": ch, "sample_rate": sr, "byte_rate": byterate,
                          "block_align": align, "bits_per_sample": bits}
            want_align = ch * ((bits + 7) // 8)
            if align != want_align:
                out["issues"].append(f"block_align_wrong(header={align},expected={want_align})")
            if byterate != sr * want_align:
                out["issues"].append(f"byte_rate_wrong(header={byterate},expected={sr * want_align})")
        elif cid == b"data":
            avail = size - (i + 8)
            out["data_bytes_header"] = csz
            out["data_bytes_present"] = min(csz, avail) if csz not in (0, 0xFFFFFFFF) else avail
            if csz in (0, 0xFFFFFFFF):
                out["issues"].append("data_size_unset")
            elif csz > avail:
                out["issues"].append(f"data_truncated(header={csz},present={avail})")
            elif avail - csz > 1:
                out["trailing_bytes_after_data"] = avail - csz - (csz & 1)
                # Is the tail more chunks (LIST, id3, ...) or audio the header forgot to count?
                # Audio data parsed as a chunk header gives a non-ASCII id or a size past EOF.
                j = i + 8 + csz + (csz & 1)
                nid = bytes(mm[j:j + 4])
                nsz = struct.unpack("<I", mm[j + 4:j + 8])[0] if j + 8 <= size else None
                chunk_like = (len(nid) == 4 and all(32 <= c < 127 for c in nid) and nsz is not None
                              and j + 8 + nsz <= size)
                f = out.get("fmt") or {}
                al = f.get("channels", 0) * ((f.get("bits_per_sample", 0) + 7) // 8)
                half_s = al * f.get("sample_rate", 0) // 2
                if not chunk_like and half_s and out["trailing_bytes_after_data"] >= half_s:
                    out["issues"].append(f"data_size_short(header={csz},file_has={avail})")
                    out["data_size_short"] = True
                    out["data_bytes_present"] = avail - (avail % al)
                    break
        elif cid == b"LIST" and mm[i + 8:i + 12] == b"INFO":
            j = i + 12
            while j + 8 <= i + 8 + csz:
                sid = bytes(mm[j:j + 4]).decode("latin-1")
                ssz = struct.unpack("<I", mm[j + 4:j + 8])[0]
                raw = bytes(mm[j + 8:j + 8 + ssz]).rstrip(b"\x00")
                try:
                    val = raw.decode("utf-8")
                except UnicodeDecodeError:
                    val = raw.decode("latin-1")
                out["info_tags"][sid] = val[:300]
                j += 8 + ssz + (ssz & 1)
        if cid == b"data" and csz in (0, 0xFFFFFFFF):
            break
        i += 8 + csz + (csz & 1)
    if "fmt" in out and out.get("data_bytes_present"):
        f = out["fmt"]
        al = f["channels"] * ((f["bits_per_sample"] + 7) // 8)
        if al and f["sample_rate"]:
            out["duration_from_data"] = round(out["data_bytes_present"] / al / f["sample_rate"], 3)
        if f["byte_rate"]:
            out["duration_players_may_show"] = round(out["data_bytes_present"] / f["byte_rate"], 3)
    return out


# --------------------------------------------------------------------------
# subprocess helpers


_CHILDREN: set = set()
_CHILDREN_LOCK = threading.Lock()


def kill_children() -> None:
    """Kill every ffmpeg/ffprobe this process started (they run in their own session)."""
    with _CHILDREN_LOCK:
        procs = list(_CHILDREN)
    for pr in procs:
        try:
            pr.kill()
        except OSError:
            pass


def _run(cmd: list[str], timeout: float | None = None) -> subprocess.CompletedProcess:
    """Run a tool in its own session, so a terminal Ctrl-C meant for the caller does not kill it."""
    t = timeout or TIMEOUT_S
    pr = subprocess.Popen(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                          start_new_session=True)
    with _CHILDREN_LOCK:
        _CHILDREN.add(pr)
    try:
        out, err = pr.communicate(timeout=t)
    except subprocess.TimeoutExpired as e:
        pr.kill()
        pr.communicate()
        raise TransientError(f"{Path(cmd[0]).name} timed out after {t:.0f}s") from e
    finally:
        with _CHILDREN_LOCK:
            _CHILDREN.discard(pr)
    if pr.returncode < 0:
        raise TransientError(f"{Path(cmd[0]).name} was killed by signal {-pr.returncode}")
    return subprocess.CompletedProcess(cmd, pr.returncode, out, err)


def _input_args(path: Path, demuxer: str, opts: tuple = ()) -> list[str]:
    return ["-protocol_whitelist", "file", *opts, "-f", demuxer, "-i", "file:" + str(path.resolve())]


def _ffprobe(path: Path, demuxer: str, opts: tuple = ()) -> dict | None:
    cmd = [FFPROBE, "-v", "error", "-hide_banner", "-protocol_whitelist", "file", *opts, "-f", demuxer,
           "-show_format", "-show_streams", "-of", "json", "file:" + str(path.resolve())]
    r = _run(cmd)
    if r.returncode != 0:
        return None
    try:
        return json.loads(r.stdout.decode("utf-8", "replace"))
    except json.JSONDecodeError:
        return None


_LOGLINE = re.compile(r"^(?:\[(?P<ctx>[^\]]+?) @ (?:0x)?[0-9a-fA-F]+\] )?\[(?P<lvl>\w+)\] (?P<msg>.*)$")
_MOMENTARY = re.compile(r"t: [\d.]+\s+TARGET:\S+ LUFS\s+M:\s*(-?[\d.]+|-?inf)")
_IGNORED_WARNINGS = ("Estimating duration from bitrate", "max_analyze_duration",
                     "Guessed Channel Layout", "Could not update timestamps")


def _parse_log(text: str) -> dict:
    errors, warnings = [], []
    vd: dict[str, dict] = {}
    silence = []
    momentary: list[float] = []
    for line in text.splitlines():
        m = _LOGLINE.match(line)
        if not m:
            continue
        ctx, lvl, msg = m.group("ctx") or "", m.group("lvl"), m.group("msg")
        if lvl in ("error", "fatal", "panic"):
            errors.append(f"{ctx}: {msg}" if ctx else msg)
        elif lvl == "warning" and not any(w in msg for w in _IGNORED_WARNINGS):
            warnings.append(f"{ctx}: {msg}" if ctx else msg)
        if ctx.startswith("volumedetect@"):
            name = ctx.split("@", 1)[1]
            d = vd.setdefault(name, {"n_samples": 0, "mean_volume": None, "max_volume": None,
                                     "histogram_0db": 0, "_sumsq": 0.0})
            mm = re.match(r"(n_samples|mean_volume|max_volume|histogram_0db): (-?[\d.]+|-?inf)", msg)
            if mm:
                k, v = mm.group(1), mm.group(2)
                if k == "n_samples":
                    d["_last_n"] = int(v)
                    d["n_samples"] += int(v)
                elif k == "mean_volume":
                    fv = float(v)
                    d["_sumsq"] += d.get("_last_n", 0) * 10 ** (fv / 10)
                    d["mean_volume"] = fv
                elif k == "max_volume":
                    fv = float(v)
                    d["max_volume"] = fv if d["max_volume"] is None else max(d["max_volume"], fv)
                else:
                    d["histogram_0db"] += int(v)
        elif ctx.startswith("ebur128@"):
            mn = _MOMENTARY.match(msg)
            if mn:
                v = float(mn.group(1))
                if v > -70:
                    momentary.append(v)
        elif ctx.startswith("silencedetect@"):
            ms = re.match(r"silence_start: (-?[\d.e+-]+)", msg)
            me = re.match(r"silence_end: (-?[\d.e+-]+) \| silence_duration: ([\d.e+-]+)", msg)
            if ms:
                silence.append([float(ms.group(1)), None])
            elif me and silence:
                silence[-1][1] = float(me.group(1))
    # merge mean volume across graph re-inits
    for d in vd.values():
        if d["n_samples"] and d["_sumsq"] > 0:
            d["mean_volume"] = round(10 * math.log10(d["_sumsq"] / d["n_samples"]), 1)
        d.pop("_sumsq", None)
        d.pop("_last_n", None)
    # ebur128 summaries (last one wins)
    loud = None
    for block in re.finditer(r"\[ebur128@\w+ @ (?:0x)?[0-9a-fA-F]+\] \[info\] Summary:(.*?)(?=\n\[|\Z)", text, re.S):
        b = block.group(1)

        def g(pat):
            mm = re.search(pat, b)
            return float(mm.group(1)) if mm else None
        loud = {"I": g(r"I:\s+(-?[\d.]+|-inf) LUFS"), "threshold": g(r"I:.*?\n\s+Threshold:\s+(-?[\d.]+) LUFS"),
                "LRA": g(r"LRA:\s+(-?[\d.]+) LU"), "TP": g(r"Peak:\s+(-?[\d.]+|-inf) dBFS")}
    # background level: 10th percentile of 400 ms momentary loudness (pauses between words)
    nf = round(sorted(momentary)[len(momentary) // 10], 1) if len(momentary) >= 20 else None
    ln = None
    mj = None
    for mj in re.finditer(r"\[loudnorm@ln @ (?:0x)?[0-9a-fA-F]+\] \[info\] \s*(\{.*?\})", text, re.S):
        pass
    if mj:
        try:
            ln = {k: (float(v) if re.fullmatch(r"-?[\d.]+|-?inf", v) else v)
                  for k, v in json.loads(mj.group(1)).items()}
        except (json.JSONDecodeError, ValueError):
            ln = None
    return {"errors": errors, "warnings": warnings, "volumedetect": vd, "silence": silence, "loudness": loud,
            "loudnorm_pass1": ln,
            "noise_floor_db": nf if nf is None or nf > -200 else None}


def _ffmpeg_cmd(path: Path, demuxer: str, loglevel: str = "info", opts: tuple = ()) -> list[str]:
    return [FFMPEG, "-nostdin", "-hide_banner", "-nostats", "-loglevel", f"repeat+level+{loglevel}",
            "-err_detect", "ignore_err"] + _input_args(path, demuxer, opts)


def _measure_graph(channels: int, mix: str, with_channels: bool, with_loudnorm: bool = False) -> str:
    tail = f"volumedetect@mix,silencedetect@sil=noise={SILENCE_DB}dB:d={SILENCE_MIN_S},"
    if with_loudnorm:  # loudnorm pass 1: gives target_offset, which pass 2 needs to land on target
        tail += (f"asplit=2[lnin][ebin];[lnin]loudnorm@ln=I={TARGET['loudness_I']}:TP={TARGET['loudness_TP']}"
                 f":LRA={TARGET['loudness_LRA']}:print_format=json,anullsink;[ebin]")
    tail += "ebur128@loud=peak=true:framelog=info[out]"
    if with_channels and channels == 2:
        return ("[0:a:0]asplit=4[a][b][c][d];"
                "[a]pan=mono|c0=c0,volumedetect@L,anullsink;"
                "[b]pan=mono|c0=c1,volumedetect@R,anullsink;"
                "[c]pan=mono|c0=0.5*c0-0.5*c1,volumedetect@S,anullsink;"
                f"[d]{mix},{tail}")
    return f"[0:a:0]{mix},{tail}" if mix else f"[0:a:0]{tail}"


def _mix_expr(channels: int, strategy: str) -> str:
    """Filter that turns the decoded stream into what we will encode."""
    if strategy == "native":
        return ""
    if strategy == "left":
        return "pan=mono|c0=c0"
    if strategy == "right":
        return "pan=mono|c0=c1"
    if channels <= 1:
        return ""
    w = 1.0 / channels
    return "pan=mono|c0=" + "+".join(f"{w:.6g}*c{i}" for i in range(channels))


def _measure(path: Path, demuxer: str, channels: int, strategy: str, with_channels: bool,
             expect_s: float | None = None, with_loudnorm: bool = False, opts: tuple = ()) -> dict:
    mix = _mix_expr(channels, strategy)
    graph = _measure_graph(channels, mix, with_channels, with_loudnorm)
    cmd = _ffmpeg_cmd(path, demuxer, opts=opts) + ["-filter_complex", graph, "-map", "[out]", "-f", "null", "-"]
    r = _run(cmd, timeout=300 + expect_s if expect_s else None)
    log = _parse_log(r.stderr.decode("utf-8", "replace"))
    log["returncode"] = r.returncode
    return log


# --------------------------------------------------------------------------
# probe


def _sha256_and_head(path: Path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        head = f.read(1 << 20)
        h.update(head)
        for chunk in iter(lambda: f.read(1 << 22), b""):
            h.update(chunk)
    return h.hexdigest(), head


def _analyze(path: Path, with_loudnorm: bool = False) -> tuple[dict, dict]:
    """Return (public probe dict, private measurements used by normalize)."""
    path = Path(path)
    if not path.is_file():
        raise FileNotFoundError(str(path))
    size = path.stat().st_size
    sha, head = _sha256_and_head(path)
    fmt, payload_off = _sniff(head)
    p: dict = {"path": str(path), "size": size, "sha256": sha, "sniffed_format": fmt,
               "is_audio": False, "issues": []}
    priv: dict = {}
    if fmt not in AUDIO_DEMUXERS:
        p["issues"].append(f"not_audio:{fmt}")
        return p, priv
    demuxer = AUDIO_DEMUXERS[fmt]
    priv["demuxer"] = demuxer

    # container-level structure (pure Python, no decoding)
    tags: dict = {"id3v2": [], "id3v1": None, "ape": False, "lyrics3": False}
    if size:
        with open(path, "rb") as f, mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ) as mm:
            pos = 0
            while _id3v2_total_size(mm, pos) is not None and pos < size:
                tags["id3v2"].append(_parse_id3v2(mm, pos))
                pos += _id3v2_total_size(mm, pos)
            if fmt == "mp3":
                end, v1, ape, lyr = _tail_tags(mm, size)
                tags.update(id3v1=v1, ape=ape, lyrics3=lyr)
                p["mp3"] = _scan_mp3(mm, pos, end)
            elif fmt == "amr":
                p["amr"] = _scan_amr(mm, size)
            elif fmt == "wav":
                p["wav"] = _parse_wav(mm, size)
                if p["wav"]["info_tags"]:
                    tags["riff_info"] = p["wav"]["info_tags"]
    tags["issues"] = _tag_findings(tags["id3v2"], tags["id3v1"])
    if tags.get("riff_info"):
        tags["issues"].append("riff_info_tags")
    p["tags"] = tags
    # a WAV whose data size is smaller than its audio: make the demuxer read to EOF
    opts = ("-ignore_length", "1") if fmt == "wav" and p["wav"].get("data_size_short") else ()
    priv["input_opts"] = opts

    fp = _ffprobe(path, demuxer, opts)
    astreams = [s for s in (fp or {}).get("streams", []) if s.get("codec_type") == "audio"]
    if not astreams:
        p["issues"].append("no_audio_stream")
        return p, priv
    a = astreams[0]
    fmt_info = fp.get("format", {})
    p.update({
        "container": fmt_info.get("format_name"),
        "codec": a.get("codec_name"),
        "sample_rate": int(a.get("sample_rate") or 0),
        "channels": int(a.get("channels") or 0),
        "channel_layout": a.get("channel_layout"),
        "bit_rate": int(a.get("bit_rate") or fmt_info.get("bit_rate") or 0) or None,
        "streams": {
            "audio": len(astreams),
            "video": sum(1 for s in fp["streams"] if s.get("codec_type") == "video"
                         and not s.get("disposition", {}).get("attached_pic")),
            "attached_pic": sum(1 for s in fp["streams"] if s.get("disposition", {}).get("attached_pic")),
        },
    })
    if fmt not in ("mp3", "wav") and fmt_info.get("tags"):
        tags["container_tags"] = {k: str(v)[:300] for k, v in fmt_info["tags"].items()}
    if fmt == "mp3" and p["mp3"]["bitrate_mode"]:
        p["bitrate_mode"] = p["mp3"]["bitrate_mode"]
    elif a.get("codec_name", "").startswith("pcm_") or fmt in ("flac",):
        p["bitrate_mode"] = "lossless"
    else:
        p["bitrate_mode"] = None

    # declared duration = what a player is likely to show
    declared = float(fmt_info.get("duration") or a.get("duration") or 0) or None
    src = "container"
    if fmt == "mp3":
        m = p["mp3"]
        if m["xing"] and m["xing"]["frames"] and m["sample_rates"]:
            trim = (m["lame"]["delay"] + m["lame"]["padding"]) if m["lame"] else 0
            spf = round(m["frame_duration_s"] * m["sample_rates"][0]) if m["frame_duration_s"] else 1152
            declared = round((m["xing"]["frames"] * spf - trim) / m["sample_rates"][0], 3)
            src = "xing"
        else:
            src = "ffprobe_estimate_from_bitrate"
    elif fmt == "wav":
        src = "wav_header"
    elif fmt == "amr":
        declared, src = p["amr"]["duration_structural"], "amr_frame_count"
    elif fmt != "wav":
        src = "container_header"
    p["duration_declared"] = round(declared, 3) if declared else None
    p["duration_declared_source"] = src

    # one decode pass: decode errors, channel comparison, loudness, silence, sample count
    ch = p["channels"]
    m = _measure(path, demuxer, ch, "mix", with_channels=True, expect_s=p["duration_declared"],
                 with_loudnorm=with_loudnorm, opts=opts)
    sr = p["sample_rate"]
    mixvd = m["volumedetect"].get("mix", {})
    p["duration_decoded"] = round(mixvd.get("n_samples", 0) / sr, 3) if sr else None
    p["decode_errors"] = {"count": len(m["errors"]), "first": m["errors"][:10],
                          "warnings_count": len(m["warnings"]), "first_warnings": m["warnings"][:10]}
    if m["returncode"] != 0 and not mixvd.get("n_samples"):
        p["issues"].append("decode_failed")
        return p, priv
    p["is_audio"] = bool(mixvd.get("n_samples"))
    if not p["is_audio"]:
        p["issues"].append("decoded_zero_samples")
        return p, priv

    ca = {"classification": "mono" if ch == 1 else ("multichannel" if ch > 2 else None)}
    strategy = "mix"
    if ch == 2:
        vd = m["volumedetect"]
        L, R, S, M = (vd.get(k, {}).get("mean_volume") for k in ("L", "R", "S", "mix"))
        ca.update({"L_rms_db": L, "R_rms_db": R, "mid_rms_db": M, "side_rms_db": S})
        if None not in (L, R, S, M):
            side_rel = round(S - M, 1)
            ca["side_minus_mid_db"] = side_rel
            if abs(L - R) >= DEAD_CHANNEL_DB:
                ca["classification"] = "dead_channel"
                strategy = "left" if L > R else "right"
            elif side_rel <= DUAL_MONO_SIDE_DB:
                ca["classification"] = "dual_mono"
            elif side_rel < KEEP_STEREO_SIDE_DB:
                ca["classification"] = "near_mono_stereo"
            else:
                ca["classification"] = "real_stereo"
                strategy = "native"
    ca["encode_strategy"] = strategy
    p["channels_analysis"] = ca
    if strategy != "mix":  # rare: measure exactly what will be encoded
        m2 = _measure(path, demuxer, ch, strategy, with_channels=False, expect_s=p["duration_decoded"],
                      with_loudnorm=with_loudnorm, opts=opts)
        loud, sil, vdm, nf, ln1 = (m2["loudness"], m2["silence"], m2["volumedetect"].get("mix", {}),
                                   m2["noise_floor_db"], m2["loudnorm_pass1"])
    else:
        loud, sil, vdm, nf, ln1 = m["loudness"], m["silence"], mixvd, m["noise_floor_db"], m["loudnorm_pass1"]
    p["loudness"] = dict(loud or {}, measured_on={"mix": "mono_downmix" if ch > 1 else "mono",
                                                   "native": "native_channels", "left": "left_channel",
                                                   "right": "right_channel"}[strategy])
    p["clipped_samples"] = sum(m["volumedetect"].get(k, {}).get("histogram_0db", 0)
                               for k in (("L", "R") if ch == 2 else ("mix",)))
    p["peak_dbfs"] = vdm.get("max_volume")
    p["background_lufs_p10"] = nf
    p["snr_estimate_db"] = round(loud["I"] - nf, 1) if loud and loud.get("I") is not None and nf is not None else None
    dec = p["duration_decoded"]
    lead = trail = 0.0
    internal = []
    for s, e in sil:
        e_ = dec if e is None else e
        if s <= 0.05:
            lead = e_
        elif e is None or e_ >= dec - 0.05:
            trail = dec - s
        else:
            internal.append(e_ - s)
    p["silence"] = {"threshold_db": SILENCE_DB, "min_s": SILENCE_MIN_S, "leading_s": round(lead, 2),
                    "trailing_s": round(trail, 2), "internal_count": len(internal),
                    "internal_total_s": round(sum(internal), 1),
                    "longest_internal_s": round(max(internal), 1) if internal else 0.0}
    priv.update(strategy=strategy, loudness=loud, loudnorm_pass1=ln1)

    # lost-audio estimate (for salvage decisions)
    lost = 0.0
    if fmt == "mp3":
        mp = p["mp3"]
        if mp["duration_structural"]:
            lost = max(lost, mp["duration_structural"] - dec)
        if mp["frame_duration_s"]:
            lost = max(lost, len(m["errors"]) * mp["frame_duration_s"])
            nonmeta_junk = mp["junk_bytes"] if not mp["midstream_tags"] else 0
            if nonmeta_junk and mp["avg_bitrate_kbps"]:
                lost = max(lost, nonmeta_junk * 8 / (mp["avg_bitrate_kbps"] * 1000))
    elif fmt == "amr":
        lost = max(lost, p["amr"]["duration_structural"] - dec, len(m["errors"]) * 0.02)
    elif fmt == "wav" and p["wav"].get("duration_from_data"):
        lost = max(lost, p["wav"]["duration_from_data"] - dec, 0.0)
    elif declared:
        lost = max(lost, declared - dec)
        lost = max(lost, len(m["errors"]) * 0.025)
    p["lost_audio_estimate_s"] = round(max(lost, 0.0), 3)

    # issue codes
    iss = p["issues"]
    if p["decode_errors"]["count"]:
        iss.append("decode_errors")
    if fmt == "mp3":
        mp = p["mp3"]
        if mp["junk_bytes"]:
            iss.append("junk_bytes_between_frames")
        if mp["midstream_tags"]:
            iss.append("tags_inside_audio_stream")
        if len(mp["sample_rates"]) > 1:
            iss.append("mixed_sample_rates")
        if not mp["xing"] and not mp["vbri"]:
            iss.append("no_xing_header_vbr" if mp["bitrate_mode"] == "VBR" else "no_xing_header")
        if mp["xing"] and mp["xing"]["frames"] and abs(mp["xing"]["frames"] - mp["audio_frames"]) > 1:
            iss.append("xing_frame_count_wrong")
    if fmt == "wav":
        iss.extend(f"wav:{i.split('(')[0]}" for i in p["wav"]["issues"])
    if p["duration_declared"] and dec and abs(p["duration_declared"] - dec) > max(1.0, 0.01 * dec):
        iss.append("declared_duration_mismatch")
    if p.get("streams", {}).get("video"):
        iss.append("has_video_stream")
    if p.get("streams", {}).get("attached_pic"):
        iss.append("attached_picture")
    if (p["loudness"].get("TP") or -99) > 0:
        iss.append("true_peak_over_0dBFS")
    if p["clipped_samples"] > 0.0001 * mixvd.get("n_samples", 1):
        iss.append("clipping")
    if p["silence"]["leading_s"] >= 5:
        iss.append("leading_silence")
    if p["silence"]["trailing_s"] >= 5:
        iss.append("trailing_silence")
    if p["sample_rate"] and p["sample_rate"] < 32000:
        iss.append("low_sample_rate")
    if loud and loud.get("I") is not None and loud["I"] < QUIET_LUFS:
        iss.append("very_quiet")
    if p["snr_estimate_db"] is not None and p["snr_estimate_db"] < NOISY_SNR_DB:
        iss.append("noisy")
    if ca["classification"] in ("dual_mono", "dead_channel", "real_stereo"):
        iss.append(f"channels:{ca['classification']}")
    iss.extend(f"tag:{t}" for t in tags["issues"])
    return p, priv


def probe(path: Path) -> dict:
    """JSON-serializable facts about a file (one decode pass)."""
    return _analyze(Path(path))[0]


# --------------------------------------------------------------------------
# ID3v2.3 writer

_LANG_MAP = {"he": "heb", "iw": "heb", "hebrew": "heb", "yi": "yid", "yiddish": "yid",
             "en": "eng", "english": "eng", "עברית": "heb", "אידיש": "yid", "אנגלית": "eng"}


def _clean(s: str) -> str:
    s = unicodedata.normalize("NFC", str(s))
    s = re.sub(r"[\x00-\x08\x0b-\x1f\x7f]", "", s)
    return re.sub(r"\s+", " ", s).strip()


def _utf16(s: str) -> bytes:
    return b"\xff\xfe" + s.encode("utf-16-le")


def _frame(fid: str, payload: bytes) -> bytes:
    return fid.encode() + struct.pack(">I", len(payload)) + b"\x00\x00" + payload


def _build_id3v23(tags: dict[str, str], warnings: list[str]) -> tuple[bytes, dict]:
    known = {"title", "artist", "album", "track", "date", "language", "comment"}
    for k in sorted(set(tags) - known):
        warnings.append(f"tag key {k!r} ignored (not supported)")
    t = {k: _clean(v) for k, v in tags.items() if k in known and v is not None and _clean(v)}
    frames = []
    written = {}

    def text(fid, val):
        frames.append(_frame(fid, b"\x01" + _utf16(val)))
        written[fid] = val

    if "title" in t:
        text("TIT2", t["title"])
    if "artist" in t:
        text("TPE1", t["artist"])
    if "album" in t:
        text("TALB", t["album"])
    if "track" in t:
        if not re.fullmatch(r"\d+(/\d+)?", t["track"]):
            warnings.append(f"track {t['track']!r} is not N or N/M; written as-is")
        text("TRCK", t["track"])
    lang3 = "und"
    if "language" in t:
        lv = t["language"].lower()
        code = _LANG_MAP.get(lv, lv if re.fullmatch(r"[a-z]{3}", lv) else None)
        if code is None:
            warnings.append(f"language {t['language']!r} is not an ISO 639-2 code; written as-is")
            code = t["language"]
        else:
            lang3 = code
        text("TLAN", code)
    if "date" in t:
        d = t["date"]
        mm = re.fullmatch(r"(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?", d)
        if mm:
            text("TYER", mm.group(1))
            if mm.group(3):
                text("TDAT", mm.group(3) + mm.group(2))
        else:
            payload = b"\x01" + _utf16("DATE") + b"\x00\x00" + _utf16(d)
            frames.append(_frame("TXXX", payload))
            written["TXXX:DATE"] = d
            warnings.append(f"date {d!r} is not YYYY[-MM[-DD]]; stored in TXXX:DATE")
    if "comment" in t:
        payload = b"\x01" + lang3.encode("latin-1")[:3].ljust(3, b" ") + b"\xff\xfe\x00\x00" + _utf16(t["comment"])
        frames.append(_frame("COMM", payload))
        written["COMM"] = t["comment"]
    body = b"".join(frames)
    if not body:
        return b"", written
    n = len(body)
    ss = bytes([(n >> 21) & 0x7F, (n >> 14) & 0x7F, (n >> 7) & 0x7F, n & 0x7F])
    return b"ID3\x03\x00\x00" + ss + body, written


def build_tag(tags: dict[str, str]) -> tuple[bytes, dict, list[str]]:
    """The ID3v2.3 tag normalize() writes for `tags`: (tag bytes, frames written, warnings)."""
    warnings: list[str] = []
    tag_bytes, written = _build_id3v23(tags or {}, warnings)
    return tag_bytes, written, warnings


def retag(src: Path, dst: Path, tags: dict[str, str]) -> dict:
    """Replace the tag of an MP3 that normalize() wrote, without re-encoding.

    normalize() writes exactly one ID3v2.3 tag followed by the LAME-encoded audio, so
    swapping the tag gives the same bytes normalize() would give for the new tags. Raises
    NormalizeError if `src` does not look like a normalize() output (tag, then an MPEG frame).
    Returns {"tags_written", "warnings", "size", "sha256"}.
    """
    src, dst = Path(src), Path(dst)
    data = src.read_bytes()
    start = _id3v2_total_size(data, 0) or 0
    if _mpa_header(data, start) is None:
        raise NormalizeError("retag: source is not a normalize() output (expected one tag, then MPEG audio)")
    tag_bytes, written, warnings = build_tag(tags)
    tmp = dst.with_name(f".{dst.name}.{os.getpid()}.tmp")
    out = tag_bytes + data[start:]
    tmp.write_bytes(out)
    os.replace(tmp, dst)
    return {"tags_written": written, "warnings": warnings, "size": len(out),
            "sha256": hashlib.sha256(out).hexdigest()}


# --------------------------------------------------------------------------
# normalize

_TOOL_VERSIONS: dict | None = None


def tool_versions() -> dict:
    global _TOOL_VERSIONS
    if _TOOL_VERSIONS is None:
        v: dict = {}
        for name, exe in (("ffmpeg", FFMPEG), ("ffprobe", FFPROBE)):
            try:
                r = subprocess.run([exe, "-version"], capture_output=True, timeout=30)
                lines = r.stdout.decode("utf-8", "replace").splitlines()
                v[name] = lines[0] if lines else None
                if name == "ffmpeg":
                    v["libs"] = {ln.split()[0]: ln.split("/")[-1].strip().replace(" ", "")
                                 for ln in lines if ln.startswith("lib")}
            except (OSError, subprocess.SubprocessError):
                v[name] = None
        for lib, fn in (("mp3lame", "get_lame_version"), ("soxr", "soxr_version")):
            try:
                so = ctypes.util.find_library(lib)
                f = getattr(ctypes.CDLL(so), fn)
                f.restype = ctypes.c_char_p
                v[lib] = f().decode()
            except (OSError, AttributeError, TypeError):
                v[lib] = None
        v["python"] = sys.version.split()[0]
        _TOOL_VERSIONS = v
    return _TOOL_VERSIONS


def normalize(src: Path, dst: Path, tags: dict[str, str]) -> dict:
    src, dst = Path(src), Path(dst)
    warnings: list[str] = []
    sp, priv = _analyze(src, with_loudnorm=True)
    if not sp["is_audio"]:
        if not_audio_kind({"source": sp}):
            raise NormalizeError(f"source is not decodable audio ({', '.join(sp['issues']) or sp['sniffed_format']})",
                                 {"ok": False, "source": sp})
        # sniffed as audio but nothing decoded: a damaged file or a broken tool, never a "not audio" verdict
        raise NormalizeError(f"source looks like {sp['sniffed_format']} but did not decode "
                             f"({', '.join(i for i in sp['issues'] if not i.startswith('tag:'))})",
                             {"ok": False, "source": sp})
    loud = priv.get("loudness") or {}
    if loud.get("I") is None or loud["I"] <= -70 or loud.get("TP") is None:
        raise NormalizeError("source has no measurable loudness (silent?)", {"ok": False, "source": sp})
    strategy = priv["strategy"]
    channels_out = 2 if strategy == "native" and sp["channels"] == 2 else 1
    bitrate = STEREO_BITRATE_KBPS if channels_out == 2 else TARGET["bitrate_kbps"]
    if strategy == "native":
        warnings.append("source has genuinely different channels; kept stereo at "
                        f"{STEREO_BITRATE_KBPS} kbps")
    elif strategy in ("left", "right"):
        warnings.append(f"one channel is >= {DEAD_CHANNEL_DB:g} dB quieter; used the {strategy} channel only")

    I_t, TP_t, LRA_t = TARGET["loudness_I"], TARGET["loudness_TP"], TARGET["loudness_LRA"]
    ln1 = priv.get("loudnorm_pass1") or {}
    # pass-1 values: loudnorm's own measurement when we have it (same EBU R128 numbers as
    # ebur128, plus target_offset), else ebur128's
    meas = {"I": ln1.get("input_i", loud["I"]), "TP": ln1.get("input_tp", loud["TP"]),
            "LRA": ln1.get("input_lra", loud["LRA"]), "threshold": ln1.get("input_thresh", loud["threshold"])}
    offset0 = ln1.get("target_offset", 0.0) if isinstance(ln1.get("target_offset"), float) else 0.0
    gain = I_t - meas["I"]
    linear = meas["TP"] + gain <= TP_t
    mix = _mix_expr(sp["channels"], strategy)
    layout = "stereo" if channels_out == 2 else "mono"

    def make_chain(offset: float) -> str:
        if linear:
            level = f"volume=volume={gain:.2f}dB:precision=double"
        else:
            level = (f"loudnorm=I={I_t}:TP={TP_t}:LRA={LRA_t}:measured_I={meas['I']}:measured_TP={meas['TP']}"
                     f":measured_LRA={meas['LRA']}:measured_thresh={meas['threshold']}:offset={offset:.2f}"
                     f":linear=true:print_format=json")
        # aformat=fltp before soxr: soxr at precision=28 on loudnorm's double output hangs at EOF
        # in ffmpeg 6.1 (reproduced); default soxr precision (20 bit) on float is far below MP3 noise
        return ",".join(x for x in (mix, level, "aformat=sample_fmts=fltp",
                                    f"aresample={TARGET['sample_rate']}:resampler=soxr",
                                    f"aformat=sample_fmts=fltp:sample_rates={TARGET['sample_rate']}"
                                    f":channel_layouts={layout}") if x)

    params = {**TARGET, "bitrate_kbps": bitrate, "channels": channels_out,
              "channel_strategy": strategy,
              "loudness_mode": "linear_gain" if linear else "loudnorm_dynamic",
              "linear_gain_db": round(gain, 2) if linear else None,
              "measured": meas, "loudnorm_offset": None if linear else round(offset0, 2),
              "correction_pass": False, "filter_chain": make_chain(offset0)}
    if sp["lost_audio_estimate_s"] >= LOST_WARN_S or sp["decode_errors"]["count"]:
        warnings.append(f"source partially damaged: {sp['decode_errors']['count']} decode error(s), "
                        f"~{sp['lost_audio_estimate_s']:.2f} s of audio lost or damaged; salvaged the rest")
    for code, text in (("very_quiet", f"very quiet source (I={loud['I']} LUFS): +{gain:.1f} dB of gain raises its noise too"),
                       ("noisy", f"noisy source: loudness is only ~{sp.get('snr_estimate_db')} dB above the background"),
                       ("clipping", f"source is clipped ({sp.get('clipped_samples')} full-scale samples); cannot be undone"),
                       ("true_peak_over_0dBFS", f"source true peak {loud.get('TP')} dBTP is over 0 (clipped/overloaded)"),
                       ("low_sample_rate", f"source is {sp.get('sample_rate')} Hz; upsampled, no added bandwidth"),
                       ("leading_silence", f"{sp['silence']['leading_s']} s of leading silence kept (never trimmed)"),
                       ("trailing_silence", f"{sp['silence']['trailing_s']} s of trailing silence kept (never trimmed)")):
        if code in sp["issues"]:
            warnings.append(text)
    if (sp.get("wav") or {}).get("data_size_short"):
        w = sp["wav"]
        warnings.append(f"WAV header counts {w['data_bytes_header']} bytes of audio but the file holds "
                        f"{w['data_bytes_present']}; decoded all of it (header length ignored)")
    if sp.get("streams", {}).get("audio", 1) > 1:
        warnings.append("source has several audio streams; used the first")
    if sp.get("streams", {}).get("video"):
        warnings.append("source has a video stream; discarded")
    tag_bytes, written = _build_id3v23(tags or {}, warnings)
    params["tags_written"] = written

    def encode(chain: str) -> None:
        dst.parent.mkdir(parents=True, exist_ok=True)
        tmp_audio = dst.with_name(f".{dst.name}.{os.getpid()}.audio.tmp")
        tmp_final = dst.with_name(f".{dst.name}.{os.getpid()}.tmp")
        try:
            cmd = _ffmpeg_cmd(src, priv["demuxer"], opts=priv.get("input_opts", ())) + [
                "-filter_complex", f"[0:a:0]{chain}[out]", "-map", "[out]",
                "-map_metadata", "-1", "-map_chapters", "-1",
                "-c:a", "libmp3lame", "-b:a", f"{bitrate}k", "-compression_level", str(TARGET["lame_quality"]),
                "-ar", str(TARGET["sample_rate"]), "-ac", str(channels_out),
                "-id3v2_version", "0", "-write_id3v1", "0", "-write_xing", "1",
                "-fflags", "+bitexact", "-flags:a", "+bitexact",
                "-f", "mp3", "-y", "file:" + str(tmp_audio.resolve())]
            r = _run(cmd, timeout=300 + (sp["duration_decoded"] or TIMEOUT_S))
            if r.returncode != 0 or not tmp_audio.exists():
                err = r.stderr.decode("utf-8", "replace").strip().splitlines()[-5:]
                raise NormalizeError(f"encode failed: {' | '.join(err)}",
                                     {"ok": False, "source": sp, "params": params})
            mj = re.search(r'"normalization_type" : "(\w+)"', r.stderr.decode("utf-8", "replace"))
            if mj:
                params["loudnorm_reported_mode"] = mj.group(1)
                if mj.group(1) != "dynamic":
                    params["loudness_mode"] = "loudnorm_" + mj.group(1)
            with open(tmp_final, "wb") as out, open(tmp_audio, "rb") as inp:
                out.write(tag_bytes)
                shutil.copyfileobj(inp, out, 1 << 22)
            os.replace(tmp_final, dst)
        finally:
            for t in (tmp_audio, tmp_final):
                try:
                    t.unlink()
                except FileNotFoundError:
                    pass

    encode(params["filter_chain"])
    op = probe(dst)
    oi = (op.get("loudness") or {}).get("I")
    if not linear and oi is not None and abs(oi - I_t) > CORRECTION_THRESHOLD_LU:
        # loudnorm's dynamic mode can still miss (heavy limiting eats loudness): one corrective
        # re-encode with the miss added to the offset. Deterministic: same input, same two passes.
        params["first_pass_output_I"] = oi
        params["loudnorm_offset"] = round(offset0 + (I_t - oi), 2)
        params["correction_pass"] = True
        params["filter_chain"] = make_chain(offset0 + (I_t - oi))
        encode(params["filter_chain"])
        op = probe(dst)

    result = {"ok": True, "source": sp, "output": op, "warnings": warnings, "params": params,
              "tool_versions": tool_versions()}

    # verification
    problems = []
    loudness_ok = False
    if not op["is_audio"] or op["sniffed_format"] != "mp3":
        problems.append("output is not a decodable mp3")
    else:
        if op["decode_errors"]["count"]:
            problems.append(f"output has {op['decode_errors']['count']} decode errors")
        sd, od = sp["duration_decoded"], op["duration_decoded"]
        if od is None or abs(od - sd) > max(0.5, 0.001 * sd):
            problems.append(f"duration mismatch: source {sd}s, output {od}s")
        oi = (op.get("loudness") or {}).get("I")
        loudness_ok = oi is not None and abs(oi - I_t) <= LOUDNESS_TOLERANCE_LU
        if not loudness_ok:
            # per the lead: hard-to-level recordings (very short, very quiet, very noisy, huge LRA)
            # are kept and flagged, not rejected
            warnings.append(f"loudness off target: output {oi} LUFS, target {I_t} +/- {LOUDNESS_TOLERANCE_LU}")
        mp = op.get("mp3") or {}
        if not (mp.get("xing") and mp["xing"]["type"] == "Info" and mp.get("lame")):
            problems.append("output lacks Info/LAME header")
        if mp.get("bitrate_mode") != "CBR" or op.get("sample_rate") != TARGET["sample_rate"] \
                or op.get("channels") != channels_out:
            problems.append("output stream parameters differ from target")
        if mp.get("junk_bytes"):
            problems.append("output has junk between frames")
        if len(op["tags"]["id3v2"]) > (1 if tag_bytes else 0) or op["tags"]["id3v1"]:
            problems.append("output tag layout unexpected")
        # loudnorm holds the PCM to TP_t, but MP3 coding of limited speech overshoots by
        # ~1.5-2.5 dB on isolated transients (measured); report it, do not fail on it
        otp = (op.get("loudness") or {}).get("TP")
        params["output_full_scale_samples"] = op.get("clipped_samples")
        hours = (op.get("duration_decoded") or 0) / 3600
        if op.get("clipped_samples") and op["clipped_samples"] > OVERSHOOT_WARN_PER_HOUR * max(hours, 0.1):
            warnings.append(f"MP3 overshoot: {op['clipped_samples']} output samples reach 0 dBFS "
                            f"(true peak {otp} dBTP); a 16-bit decoder clips them")
    result["verification"] = {"passed": not problems, "problems": problems,
                              "loudness_within_tolerance": bool(op.get("is_audio") and loudness_ok)}
    if problems:
        try:
            dst.unlink()
        except FileNotFoundError:
            pass
        result["ok"] = False
        raise NormalizeError("output failed verification: " + "; ".join(problems), result)
    if sp["lost_audio_estimate_s"] >= MAX_LOST_AUDIO_S:
        result["ok"] = False
    return result


# --------------------------------------------------------------------------
# CLI


def _main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    p1 = sub.add_parser("probe", help="print facts about FILE as JSON")
    p1.add_argument("file", type=Path)
    p2 = sub.add_parser("normalize", help="normalize SRC into DST (MP3) and print the result as JSON")
    p2.add_argument("src", type=Path)
    p2.add_argument("dst", type=Path)
    for k in ("title", "artist", "album", "track", "date", "language", "comment"):
        p2.add_argument(f"--{k}")
    a = ap.parse_args(argv)
    if a.cmd == "probe":
        print(json.dumps(probe(a.file), ensure_ascii=False, indent=2))
        return 0
    tags = {k: getattr(a, k) for k in ("title", "artist", "album", "track", "date", "language", "comment")
            if getattr(a, k) is not None}
    try:
        res = normalize(a.src, a.dst, tags)
    except NormalizeError as e:
        print(json.dumps({"ok": False, "error": str(e), "result": e.result}, ensure_ascii=False, indent=2))
        return 2
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0 if res["ok"] else 1


if __name__ == "__main__":
    sys.exit(_main())
