#!/usr/bin/env python3
"""Mirror a public Google Drive folder of audio classes into Cloudflare R2 as normalized MP3s.

    sync.py --project NAME [--dry-run] [--limit N] [--only ID,ID] [--jobs 4] [--max-hours H]
            [--prune] [--retry-quarantined] [--verify] [--reconcile] [--no-crawl | --no-build]
            [--tmp-dir DIR]

Re-runnable: every run re-crawls Drive, rebuilds the catalog, compares it with the manifest in
R2 (<r2_prefix>catalog/manifest.json, the record of what is uploaded) by drive_id, and does
only the work that changed. See drive-sync/docs/sync.md for the rules, the manifest schema
and how to add a project.

Credentials come only from the environment: AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY,
R2_ENDPOINT (AWS_DEFAULT_REGION defaults to "auto"). Every key written or deleted must start
with the project's r2_prefix; the R2 wrapper refuses anything else.

Exit status: 0 ok; 1 some files failed or size probes failed (see the summary); 2 bad usage or a
refused run; 3 the run lock was lost to another sync (this run stopped and saved nothing more).
"""
from __future__ import annotations

import argparse
import base64
import csv
import hashlib
import json
import os
import platform
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
import wave
from collections import Counter
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from contextlib import ExitStack
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import normalize_audio as na  # noqa: E402
import project  # noqa: E402
import tables  # noqa: E402

DOWNLOAD_URL = "https://drive.usercontent.google.com/download?id={}&export=download&confirm=t"
DOWNLOAD_TRIES = 5            # first try + 4 retries
AUDIO_CACHE_CONTROL = "public, max-age=2592000"   # 30 days; a changed source is re-uploaded to the same key
CATALOG_CACHE_CONTROL = "public, max-age=300"
MANIFEST_SCHEMA = 1
SAVE_EVERY_FILES = 10
SAVE_EVERY_S = 300
LOCK_STALE_S = 20 * 60        # a lock whose heartbeat is older than this is from a dead run
HEARTBEAT_S = 5 * 60
QUARANTINE_AFTER = 3          # failed attempts on the same source before the sync stops retrying it
PRUNE_MIN_MISSING_S = 24 * 3600   # --prune: missing on two crawls at least this far apart
TMP_SEGMENT = ".sync-tmp"     # <prefix>audio/.sync-tmp/<drive_id>.mp3: parking key that breaks move cycles
HEAVY = ("new", "retry", "changed", "reencode")
MOVES = ("move", "move_retag")
NO_JOB = ("noop", "kept_deleted", "skipped_unchanged", "excluded", "quarantined", "probe_failed",
          "kept_not_audio", "held")

SYNC_LOG_COLS = ["started_at", "finished_at", "elapsed_s", "args", "normalizer_version", "catalog_files",
                 "manifest_before", "manifest_after", "planned", "done", "failed", "bytes_downloaded",
                 "bytes_uploaded", "audio_hours_encoded", "stopped_early"]
FILES_COLS = ["drive_id", "drive_path", "status", "r2_audio_key", "public_url", "ok", "warnings", "skip_reason", "last_error",
              "attempts", "quarantined", "missing_since", "source_format", "source_codec", "source_sample_rate",
              "source_channels", "source_bit_rate", "source_duration_s", "source_size_bytes", "source_sha256",
              "source_drive_last_modified", "source_loudness_I", "source_true_peak", "output_duration_s",
              "output_size_bytes", "output_sha256", "output_loudness_I", "output_true_peak", "channel_strategy",
              "loudness_mode", "correction_pass", "normalizer_version", "synced_at"]
# sync.json "audio_mode": "copy": what a row of data/audio/files/ holds instead (no loudness, no encode settings)
COPY_VERSION = "copy-1"       # bump to copy every file again
COPY_COLS = ["drive_id", "drive_path", "status", "r2_audio_key", "public_url", "method", "content_type", "match_verdict",
             "same_as", "match_score", "match_method", "head_s", "tail_s", "extra_s", "contained_in", "others", "matcher", "duration_s", "warnings",
             "skip_reason", "last_error", "attempts", "quarantined", "missing_since", "source_format", "source_codec",
             "source_bit_rate", "source_channels", "source_size_bytes", "source_sha256", "output_size_bytes",
             "output_sha256", "synced_at"]
QUOTA_STOPS = False           # set by the copied sources' runs: a quota page raises QuotaError at once
CONTENT_TYPES = {"mp3": "audio/mpeg", "mp4": "audio/mp4", "ogg": "audio/ogg", "aac": "audio/aac", "amr": "audio/amr"}   # copied as they are
LOSSLESS = ("wav", "aiff", "flac")   # never copied as they are: they give an mp3, like a video
MIN_FREE_GB = 40              # copy mode stops downloading under this
DERIVE_KBPS = 64              # mono, as the archive's other mp3s made from video (INGESTING.md section 3)


def now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_ts(s: str | None) -> float | None:
    try:
        return datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc).timestamp() if s else None
    except ValueError:
        return None


def log(msg: str) -> None:
    print(f"{time.strftime('%H:%M:%S')} {msg}", flush=True)


def sha_json(obj) -> str:
    return hashlib.sha256(json.dumps(obj, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


class Fallback(Exception):
    """A copy/retag could not use the object in R2; re-encode from the Drive source instead."""


class QuotaError(Exception):
    """Drive says a file's download quota is used up (copy mode only): the run stops; try again a day later."""


class DownloadError(Exception):
    pass


class LockLost(Exception):
    pass


# ---------------------------------------------------------------- R2
class R2:
    """boto3 wrapper that only ever writes or deletes keys under one prefix."""

    def __init__(self, bucket: str, prefix: str, read_only: bool, client=None):
        from botocore.exceptions import ClientError
        self.ClientError = ClientError
        assert prefix.endswith("/") and len(prefix) > 1
        self.bucket, self.prefix, self.read_only = bucket, prefix, read_only
        if client is not None:   # tests
            self.s3 = client
            return
        import boto3
        from botocore.config import Config
        missing = [v for v in ("AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "R2_ENDPOINT") if not os.environ.get(v)]
        if missing:
            raise SystemExit(f"missing environment variable(s): {', '.join(missing)}")
        self.s3 = boto3.client("s3", endpoint_url=os.environ["R2_ENDPOINT"],
                               region_name=os.environ.get("AWS_DEFAULT_REGION") or "auto",
                               config=Config(retries={"max_attempts": 8, "mode": "standard"},
                                             connect_timeout=30, read_timeout=300))

    def check(self, key: str, write: bool = True) -> str:
        segs = key.split("/")
        if not key.startswith(self.prefix) or len(key) <= len(self.prefix) or "\x00" in key \
                or any(s in ("", ".", "..") for s in segs[:-1]) or not segs[-1]:
            raise RuntimeError(f"refusing R2 key outside {self.prefix!r}: {key!r}")
        if write and self.read_only:
            raise RuntimeError(f"refusing to write {key!r}: read-only (dry run)")
        return key

    def code(self, e) -> str:
        return str(e.response.get("Error", {}).get("Code", ""))

    def _missing(self, e) -> bool:
        return self.code(e) in ("404", "NoSuchKey", "NotFound")

    def head(self, key: str) -> dict | None:
        try:
            return self.s3.head_object(Bucket=self.bucket, Key=self.check(key, write=False))
        except self.ClientError as e:
            if self._missing(e):
                return None
            raise

    def get(self, key: str) -> tuple[bytes, str] | None:
        """(body, ETag) or None."""
        try:
            r = self.s3.get_object(Bucket=self.bucket, Key=self.check(key, write=False))
            return r["Body"].read(), r.get("ETag", "")
        except self.ClientError as e:
            if self._missing(e):
                return None
            raise

    def get_bytes(self, key: str) -> bytes | None:
        r = self.get(key)
        return r[0] if r else None

    def list_keys(self, sub: str) -> list[str]:
        out, token = [], None
        prefix = self.prefix + sub   # reads only; listing never leaves the project prefix
        assert prefix.startswith(self.prefix) and ".." not in prefix.split("/")
        while True:
            kw = {"Bucket": self.bucket, "Prefix": prefix}
            if token:
                kw["ContinuationToken"] = token
            r = self.s3.list_objects_v2(**kw)
            out += [o["Key"] for o in r.get("Contents", [])]
            if not r.get("IsTruncated"):
                return out
            token = r["NextContinuationToken"]

    def download(self, key: str, path: Path) -> None:
        self.s3.download_file(self.bucket, self.check(key, write=False), str(path))

    def put_bytes(self, key: str, data: bytes, content_type: str, cache_control: str,
                  if_none_match: bool = False, if_match: str | None = None) -> str:
        """Returns the new ETag. if_none_match / if_match make the PUT conditional (412 on conflict)."""
        extra = {}
        if if_none_match:
            extra["IfNoneMatch"] = "*"
        if if_match:
            extra["IfMatch"] = if_match
        r = self.s3.put_object(Bucket=self.bucket, Key=self.check(key), Body=data, ContentType=content_type,
                               CacheControl=cache_control, **extra)
        return r.get("ETag", "")

    def put_file(self, key: str, path: Path, metadata: dict, content_type: str = "audio/mpeg") -> None:
        """Single PUT (outputs are far below 5 GB) with Content-MD5, then HEAD to verify size and ETag."""
        size = path.stat().st_size
        md5 = hashlib.md5()
        with open(path, "rb") as fh:
            for b in iter(lambda: fh.read(1 << 20), b""):
                md5.update(b)
        assert all(str(v).isascii() for v in metadata.values()), "object metadata must be ASCII"
        with open(path, "rb") as fh:
            self.s3.put_object(Bucket=self.bucket, Key=self.check(key), Body=fh, ContentLength=size,
                               ContentType=content_type, CacheControl=AUDIO_CACHE_CONTROL, Metadata=metadata,
                               ContentMD5=base64.b64encode(md5.digest()).decode())
        h = self.head(key)
        if not h or h["ContentLength"] != size or h.get("ETag", "").strip('"') != md5.hexdigest():
            raise RuntimeError(f"upload verification failed for {key!r}: "
                               f"{h and h['ContentLength']} bytes, ETag {h and h.get('ETag')}")

    def copy(self, src: str, dst: str) -> None:
        self.check(src, write=False)
        self.s3.copy_object(Bucket=self.bucket, Key=self.check(dst), CopySource={"Bucket": self.bucket, "Key": src},
                            MetadataDirective="COPY")

    def delete(self, key: str) -> None:
        self.s3.delete_object(Bucket=self.bucket, Key=self.check(key))


def owner(h: dict | None) -> str | None:
    return (h or {}).get("Metadata", {}).get("drive-id")


# ---------------------------------------------------------------- Drive download
def looks_html(head: bytes) -> bool:
    h = head.lstrip()[:200].lower()
    return h.startswith(b"<!doctype html") or h.startswith(b"<html") or b"<head" in h[:100]


def download(fid: str, dest: Path, want_size: int, rkey: str | None = None) -> tuple[str, int]:
    """Download to dest; verify the byte count and that it is not an HTML page. Returns (sha256, bytes)."""
    last: Exception | None = None
    for i in range(DOWNLOAD_TRIES):
        try:
            req = urllib.request.Request(DOWNLOAD_URL.format(fid), headers={"User-Agent": "drive-sync", **(
                {"X-Goog-Drive-Resource-Keys": f"{fid}/{rkey}"} if rkey else {})})
            h, n, head = hashlib.sha256(), 0, b""
            with urllib.request.urlopen(req, timeout=120) as r, open(dest, "wb") as f:
                ctype = r.headers.get("Content-Type", "")
                for chunk in iter(lambda: r.read(1 << 20), b""):
                    if len(head) < 512:
                        head += chunk[:512 - len(head)]
                    f.write(chunk)
                    h.update(chunk)
                    n += len(chunk)
            if QUOTA_STOPS and n < 100_000 and b"Quota exceeded" in Path(dest).read_bytes():
                raise QuotaError("Drive: download quota exceeded")
            if ctype.startswith("text/html") or looks_html(head):
                raise DownloadError(f"got an HTML page ({ctype}), not the file")
            if n != want_size:
                raise DownloadError(f"got {n} bytes, catalog says {want_size}")
            return h.hexdigest(), n
        except (OSError, urllib.error.URLError, DownloadError, ValueError) as e:
            last = e
            if i < DOWNLOAD_TRIES - 1:
                time.sleep(5 * 2 ** i)
    raise DownloadError(f"download failed after {DOWNLOAD_TRIES} tries: {last}")


def add_wav_header(src: Path, rate: int, channels: int) -> None:
    """Put the header back on a WAV that lost it: 16-bit samples alone (`raw_pcm` in sync.json, docs/sync.md)."""
    out = src.with_suffix(".wavtmp")
    with src.open("rb") as f, out.open("wb") as g:
        w = wave.open(g, "wb")
        w.setnchannels(channels), w.setsampwidth(2), w.setframerate(rate)
        while b := f.read(1 << 22):
            w.writeframesraw(b)
        w.close()
    os.replace(out, src)


def get_source(cfg: dict, row: dict, dest: Path) -> tuple[str, int]:
    """One catalog file's bytes: from the public Drive, or off the mounted drive (local_drive.py). (sha256, bytes)"""
    if cfg.get("drive_local"):
        import local_drive
        try:
            return local_drive.fetch(cfg, row["drive_id"], dest, row["size_bytes"])
        except local_drive.LocalDriveError as e:
            raise DownloadError(f"reading the mounted drive failed: {e}")
        except OSError as e:       # the drive itself refuses (it gives no reason: a quota, signed out, offline): stop the run
            raise QuotaError(f"the mounted drive refuses to read ({e.strerror})")
    return download(row["drive_id"], dest, row["size_bytes"], *([row["resource_key"]] if row.get("resource_key") else []))


# ---------------------------------------------------------------- plan
class Job:
    def __init__(self, action: str, drive_id: str, row: dict | None, prev: dict | None, reason: str = "",
                 dst_key: str | None = None):
        self.action, self.drive_id, self.row, self.prev, self.reason = action, drive_id, row, prev, reason
        self.dst_key = dst_key   # move target when it is not the catalog key (a parking hop)

    @property
    def path(self) -> str:
        return (self.row or {}).get("drive_path") or (self.prev or {}).get("drive_path") or self.drive_id


def source_facts(src: Path) -> dict:
    """{"format", "video", "codec", "channels", "bit_rate"} of a downloaded file, from its bytes; codec None: no audio."""
    with src.open("rb") as fh:
        fmt = na._sniff(fh.read(1 << 20))[0]
    out = {"format": fmt, "video": False, "codec": None, "channels": None, "bit_rate": None}
    info = na._ffprobe(src, na.AUDIO_DEMUXERS[fmt]) if fmt in na.AUDIO_DEMUXERS else None
    streams = (info or {}).get("streams", [])
    audio = [x for x in streams if x.get("codec_type") == "audio"]
    if audio:
        a = audio[0]
        out.update(codec=a.get("codec_name"), channels=a.get("channels"),
                   bit_rate=int(a.get("bit_rate") or info["format"].get("bit_rate") or 0) or None,
                   video=any(x.get("codec_type") == "video" and not x.get("disposition", {}).get("attached_pic") for x in streams))
    return out


def copies(cfg: dict) -> bool:
    return cfg.get("audio_mode") == "copy"


def version(cfg: dict) -> str:
    """What a manifest entry was made by: a mismatch does the file again."""
    return COPY_VERSION if copies(cfg) else na.VERSION


def lossless_copy(cfg: dict, m: dict | None) -> bool:
    """An entry whose upload is still the lossless source itself (copied before those became mp3s)."""
    return bool(m) and copies(cfg) and m["status"] == "uploaded" and m.get("method") == "copy" \
        and (m.get("source") or {}).get("format") in LOSSLESS


def tags_for(row: dict, cfg: dict) -> dict:
    if copies(cfg):
        return {}                 # the bytes are the source's own: a new title in Drive changes nothing in R2
    t = {"title": row.get("title"), "artist": cfg["artist"], "album": project.album(row, cfg["album_format"]),
         "track": None if row.get("part_number") is None else str(row["part_number"]),
         "date": row.get("recorded_date"), "language": row.get("language"), "comment": row.get("drive_url")}
    return {k: v for k, v in t.items() if v not in (None, "")}


def source_id(row: dict, lm: str | None) -> dict:
    """What the catalog says about a source's identity (no download needed)."""
    return {"size_bytes": row.get("size_bytes"), "drive_modified": row.get("drive_modified"), "drive_last_modified": lm}


def same_source(a: dict | None, b: dict | None) -> bool:
    if not a or not b:
        return False
    return all(a.get(k) == b.get(k) or a.get(k) is None or b.get(k) is None
               for k in ("size_bytes", "drive_modified", "drive_last_modified", "sha256"))


class Ctx:
    """Crawl facts the planner needs beyond the catalog rows."""

    def __init__(self, last_modified: dict | None = None, parents: dict | None = None, folder_ids: set | None = None,
                 folder_paths: set | None = None, crawl_ts: float | None = None, crawl_complete: bool = False):
        self.last_modified = last_modified or {}   # drive_id -> Drive's Last-Modified header (probe)
        self.parents = parents or {}               # drive_id -> parent folder id (this crawl)
        self.folder_ids = folder_ids or set()      # folders listed in this crawl
        self.folder_paths = folder_paths or set()  # their sanitized paths (catalog folders.csv)
        self.crawl_ts = crawl_ts                   # when this crawl ran
        self.crawl_complete = crawl_complete       # crawler validated every folder page


def plan(rows: list[dict], manifest: dict, cfg: dict, a, ctx: Ctx | None = None) -> tuple[list[Job], Counter]:
    ctx = ctx or Ctx()
    files = manifest["files"]
    by_id = {r["drive_id"]: r for r in rows}
    jobs, counts = [], Counter()
    retry_q = getattr(a, "retry_quarantined", False)

    def add(action, did, row, prev, reason=""):
        counts[action] += 1
        if action not in NO_JOB:
            jobs.append(Job(action, did, row, prev, reason))

    for r in rows:
        did, m = r["drive_id"], files.get(r["drive_id"])
        uploaded = bool(m) and m["status"] == "uploaded"
        lm = ctx.last_modified.get(did)
        if r.get("excluded"):
            if uploaded:
                add("delete_excluded", did, r, m, "excluded in overrides.json")
            elif m:
                add("drop", did, r, m, "excluded in overrides.json")
            elif r.get("r2_audio_key"):
                # an upload that never reached the manifest (killed run) may still be there
                add("check_excluded", did, r, m, "excluded; removing any unrecorded upload")
            else:
                add("excluded", did, r, m)
            continue
        if r.get("size_bytes") in (None, -1):
            # the size probe failed: we know nothing new about this file; never act on it
            add("probe_failed", did, r, m, "size probe failed")
            continue
        if not r.get("r2_audio_key"):
            # the catalog positively says "not audio" (name and served type). An upload is only
            # removed with --prune; a positive sniff after download removes it otherwise.
            if uploaded:
                add("delete_not_audio" if a.prune else "kept_not_audio", did, r, m,
                    "catalog no longer treats it as audio")
            elif m:
                add("drop", did, r, m, "catalog no longer treats it as audio")
            continue
        if m is None:
            add("new", did, r, m)
            continue
        if m.get("quarantined") and not retry_q and same_source(m.get("attempt_source"), source_id(r, lm)):
            add("quarantined", did, r, m, m.get("last_error", ""))
            continue
        if m["status"] == "failed":
            add("retry", did, r, m, m.get("last_error", ""))
            continue
        src = m.get("source") or {}
        changed = []
        if src.get("size_bytes") != r.get("size_bytes"):
            changed.append(f"size {src.get('size_bytes')} -> {r.get('size_bytes')}")
        if src.get("drive_modified") != r.get("drive_modified"):
            changed.append(f"modified {src.get('drive_modified')} -> {r.get('drive_modified')}")
        if lm and src.get("drive_last_modified") and src["drive_last_modified"] != lm:
            changed.append(f"Last-Modified {src['drive_last_modified']} -> {lm}")
        if lm and not src.get("drive_last_modified") and not changed:
            src["drive_last_modified"] = lm   # backfill entries made before the probe recorded it
        if changed:
            add("changed", did, r, m, "; ".join(changed))
        elif m.get("normalizer_version") != version(cfg):
            add("reencode", did, r, m, f"normalizer {m.get('normalizer_version')} -> {version(cfg)}")
        elif lossless_copy(cfg, m):
            add("reencode", did, r, m, "a lossless file copied as it is: an mp3 takes its place")
        elif m["status"] == "held":
            add("held", did, r, m)   # confirmed by audio as a recording we have: never uploaded while unchanged
        elif m["status"] == "skipped":
            add("skipped_unchanged", did, r, m)
        else:
            moved = m["r2_audio_key"] != r["r2_audio_key"]
            retag = m.get("tags_sha256") != sha_json(tags_for(r, cfg))
            if moved or retag:
                add("move" if not retag else ("move_retag" if moved else "retag"), did, r, m,
                    f"{m['r2_audio_key']} -> {r['r2_audio_key']}" if moved else "catalog tags changed")
            elif m.get("missing_since"):
                add("reappeared", did, r, m, f"back in Drive (missing since {m['missing_since']})")
            else:
                add("noop", did, r, m)

    for did, m in files.items():
        if did in by_id:
            continue
        if m["status"] != "uploaded":
            add("drop", did, None, m, "no longer in Drive")
            continue
        why = prune_blocker(m, ctx) if a.prune else "no --prune"
        if why:
            add("kept_deleted", did, None, m, why)
        else:
            add("delete_pruned", did, None, m, f"gone from Drive since {m['missing_since']} (--prune)")
    return jobs, counts


def prune_blocker(m: dict, ctx: Ctx) -> str | None:
    """Why a file missing from Drive may not be deleted yet (None = it may)."""
    if not ctx.crawl_complete:
        return "crawl not validated as complete (re-crawl with the current crawl_drive.py)"
    first = parse_ts(m.get("missing_since"))
    if first is None or ctx.crawl_ts is None or ctx.crawl_ts - first < PRUNE_MIN_MISSING_S:
        return "not yet missing on two crawls 24 h apart"
    parent = m.get("drive_parent_id")
    if parent:
        if parent not in ctx.folder_ids:
            return "its parent folder is not in this crawl"
    else:
        folder = (m.get("drive_path") or "").rpartition("/")[0]
        if folder not in ctx.folder_paths:
            return "its parent folder is not in this crawl"
    return None


def order_moves(jobs: list[Job], files: dict, prefix: str) -> list[list[Job]]:
    """Waves of moves such that no move lands on a key another pending move still has to vacate.

    A chain (A takes B's key, B takes C's key) runs C, then B, then A. A cycle (a swap) is broken
    by parking one member at <prefix>audio/.sync-tmp/<drive_id>.mp3 first.
    """
    src = {j.drive_id: files[j.drive_id]["r2_audio_key"] for j in jobs}
    pending = list(jobs)
    waves: list[list[Job]] = []
    while pending:
        busy = {src[k.drive_id] for k in pending}
        ready = [j for j in pending if j.row["r2_audio_key"] not in busy or src[j.drive_id] == j.row["r2_audio_key"]]
        if ready:
            waves.append(ready)
            pending = [j for j in pending if j not in ready]
            continue
        c = min(pending, key=lambda j: j.drive_id)
        tmp = f"{prefix}audio/{TMP_SEGMENT}/{c.drive_id}.mp3"
        waves.append([Job("move", c.drive_id, c.row, files[c.drive_id], "parked to break a key cycle", dst_key=tmp)])
        src[c.drive_id] = tmp
    return waves


# ---------------------------------------------------------------- sync
class Sync:
    def __init__(self, pdir: Path, cfg: dict, a, r2: R2 | None = None):
        self.pdir, self.cfg, self.a = pdir, cfg, a
        self.prefix = cfg["r2_prefix"]
        self.manifest_key = self.prefix + "catalog/manifest.json"
        self.lock_key = self.prefix + "catalog/sync.lock"
        self.r2: R2 | None = r2
        self.manifest: dict | None = None
        self.catalog_ids: set = set()
        self.ctx = Ctx()
        self.mlock = threading.Lock()
        self.save_lock = threading.Lock()     # one manifest PUT at a time, newest snapshot last
        self.key_locks: dict[str, threading.Lock] = {}
        self.key_locks_guard = threading.Lock()
        self.stop = threading.Event()         # start no new jobs
        self.abort = threading.Event()        # second Ctrl-C: kill encoders, workers save nothing
        self.lock_lost = threading.Event()    # another run took the lock: write nothing more
        self.lock_held = False
        self.lock_etag = ""
        self.lock_released = threading.Event()
        self.matcher = None                   # copy mode: audio_match.Matcher, set by main()
        self.compared = {}                    # copy mode: compare_pass.py answers not yet in the manifest
        self.version = version(cfg)
        self.stats = Counter()
        self.failures: list[tuple[str, str, str]] = []
        self.unsaved = 0
        self.last_save = time.time()
        self.lock_token = f"{platform.node()}:{os.getpid()}:{time.time()}"

    # ---- manifest
    def load_manifest(self) -> dict:
        empty = {"schema": MANIFEST_SCHEMA, "project": self.cfg["name"], "r2_prefix": self.prefix, "files": {}}
        if self.r2 is None:
            return empty
        raw = self.r2.get_bytes(self.manifest_key)
        if raw is None:
            log(f"no manifest at {self.manifest_key}: starting empty")
            return empty
        try:
            m = json.loads(raw)
        except ValueError as e:  # a corrupt manifest must stop the run, never be overwritten
            raise SystemExit(f"manifest {self.manifest_key} is not valid JSON ({e}); refusing to continue")
        if m.get("schema") != MANIFEST_SCHEMA or m.get("r2_prefix") != self.prefix:
            raise SystemExit(f"manifest {self.manifest_key}: unexpected schema/prefix; refusing to continue")
        return m

    def save_manifest(self, force: bool = False, worker: bool = False) -> None:
        if self.a.dry_run or self.manifest is None or self.r2 is None or self.lock_lost.is_set():
            return
        if worker and self.abort.is_set():
            return
        with self.save_lock:
            with self.mlock:
                if not force and self.unsaved < SAVE_EVERY_FILES and time.time() - self.last_save < SAVE_EVERY_S:
                    return
                self.manifest["updated_at"] = now()
                self.manifest["normalizer_version"] = self.version
                data = json.dumps(self.manifest, ensure_ascii=False, indent=1, sort_keys=True).encode()
                self.unsaved = 0
                self.last_save = time.time()
            if self.lock_lost.is_set():
                return
            # one PUT replaces the object atomically: readers see the old or the new manifest, never half.
            # save_lock keeps an older snapshot from landing after a newer one.
            self.r2.put_bytes(self.manifest_key, data, "application/json; charset=utf-8", "no-cache")

    def current(self, did: str) -> dict | None:
        with self.mlock:
            return (self.manifest or {}).get("files", {}).get(did)

    def record(self, did: str, entry: dict | None, superseding_key: str | None = None) -> None:
        with self.mlock:
            files = self.manifest["files"]
            if entry is None:
                files.pop(did, None)
            else:
                parent = self.ctx.parents.get(did)
                if parent:
                    entry["drive_parent_id"] = parent
                files[did] = entry
            if superseding_key:
                # an entry for a file gone from Drive that pointed at this key now points at someone else's object
                for odid, e in list(files.items()):
                    if odid != did and e.get("r2_audio_key") == superseding_key and odid not in self.catalog_ids:
                        log(f"  manifest: dropped {odid} (gone from Drive; its key now holds {did})")
                        files.pop(odid)
            self.unsaved += 1
        self.save_manifest(worker=True)

    # ---- run lock in R2, so two people cannot sync one project at once
    def _lock_body(self) -> bytes:
        return json.dumps({"token": self.lock_token, "heartbeat": time.time(), "at": now()}).encode()

    def _precondition_failed(self, e) -> bool:
        return self.r2.code(e) in ("412", "PreconditionFailed")

    def acquire_lock(self) -> None:
        try:
            self.lock_etag = self.r2.put_bytes(self.lock_key, self._lock_body(), "application/json", "no-cache",
                                               if_none_match=True)
        except self.r2.ClientError as e:
            if not self._precondition_failed(e):
                raise
            got = self.r2.get(self.lock_key)
            if got is None:
                raise SystemExit("the run lock vanished while taking it; try again")
            body, etag = got
            cur = json.loads(body or b"{}")
            age = time.time() - cur.get("heartbeat", 0)
            if age < LOCK_STALE_S:
                raise SystemExit(f"another sync of {self.cfg['name']} is running (lock {self.lock_key}, "
                                 f"heartbeat {age:.0f} s ago). Wait for it, or delete the lock if that run is dead.")
            log(f"taking over a stale lock (heartbeat {age / 60:.0f} min ago)")
            try:  # atomic: only if nobody refreshed or took it since we read it
                self.lock_etag = self.r2.put_bytes(self.lock_key, self._lock_body(), "application/json",
                                                   "no-cache", if_match=etag)
            except self.r2.ClientError as e2:
                if self._precondition_failed(e2):
                    raise SystemExit("another sync took over the stale lock first; not starting") from None
                raise
        self.lock_held = True
        threading.Thread(target=self._beat_loop, daemon=True).start()

    def heartbeat(self) -> None:
        """Refresh the lock, conditional on it still being ours. On loss: stop everything."""
        try:
            self.lock_etag = self.r2.put_bytes(self.lock_key, self._lock_body(), "application/json", "no-cache",
                                               if_match=self.lock_etag)
        except self.r2.ClientError as e:
            if not self._precondition_failed(e) and self.r2.code(e) not in ("404", "NoSuchKey"):
                raise
            self.lock_lost.set()
            self.stop.set()
            self.lock_held = False
            log("ERROR: the run lock was taken by another sync; starting no new work and saving nothing more")

    def _beat_loop(self) -> None:
        while not self.lock_released.wait(HEARTBEAT_S):
            if self.lock_lost.is_set():
                return
            try:
                self.heartbeat()
            except Exception as e:  # noqa: BLE001
                log(f"warning: lock heartbeat failed: {e}")

    def release_lock(self) -> None:
        self.lock_released.set()
        if not self.lock_held or self.r2 is None:
            return
        self.lock_held = False
        got = self.r2.get(self.lock_key)
        if got and json.loads(got[0] or b"{}").get("token") == self.lock_token:
            self.r2.delete(self.lock_key)

    def locked(self, *keys: str) -> ExitStack:
        st = ExitStack()
        for k in sorted({k for k in keys if k}):
            with self.key_locks_guard:
                lk = self.key_locks.setdefault(k, threading.Lock())
            st.enter_context(lk)
        return st

    # ---- R2 operations on existing objects
    def delete_owned(self, key: str, did: str) -> bool:
        """Delete key only if the object there belongs to did (its drive-id metadata)."""
        if not key:
            return False
        with self.locked(key):
            h = self.r2.head(key)
            if h is None:
                return False
            if owner(h) != did:
                log(f"  not deleting {key}: it now holds {owner(h)}, not {did}")
                return False
            self.r2.delete(key)
            return True

    def verify_object(self, key: str, m: dict) -> dict:
        h = self.r2.head(key)
        if h is None:
            raise Fallback(f"{key} is missing from R2")
        if owner(h) != m["drive_id"] or h["ContentLength"] != (m.get("output") or {}).get("size_bytes"):
            raise Fallback(f"{key} holds another object (drive-id {owner(h)}, {h['ContentLength']} bytes)")
        return h

    def do_move(self, job: Job) -> tuple[dict, str]:
        """Server-side copy. Returns (new entry, old key to delete once the entry is recorded)."""
        m = self.current(job.drive_id) or job.prev
        old_key = m["r2_audio_key"]
        new_key = job.dst_key or job.row["r2_audio_key"]
        with self.locked(old_key, new_key):
            self.verify_object(old_key, m)
            if new_key != old_key:
                self.r2.copy(old_key, new_key)
                h = self.r2.head(new_key)
                if not h or owner(h) != m["drive_id"] or h["ContentLength"] != m["output"]["size_bytes"]:
                    raise RuntimeError(f"copy to {new_key} did not verify")
        self.stats["objects_copied"] += 1
        return (dict(m, r2_audio_key=new_key, drive_path=job.row["drive_path"], missing_since=None, synced_at=now()),
                old_key)

    def do_retag(self, job: Job, tmp: Path) -> tuple[dict, str]:
        m = self.current(job.drive_id) or job.prev
        row = job.row
        old_key, new_key = m["r2_audio_key"], row["r2_audio_key"]
        tags = tags_for(row, self.cfg)
        with self.locked(old_key, new_key):
            self.verify_object(old_key, m)
            cur = tmp / "current.mp3"
            self.r2.download(old_key, cur)
            if hashlib.sha256(cur.read_bytes()).hexdigest() != m["output"]["sha256"]:
                raise Fallback(f"{old_key} does not match the manifest's output sha256")
            out = tmp / "retagged.mp3"
            res = na.retag(cur, out, tags)
            self.r2.put_file(new_key, out, self.metadata(m["drive_id"], m["source"]["sha256"]))
            self.stats["bytes_uploaded"] += res["size"]
        old_tag_warnings = set(na.build_tag(m.get("tags") or {})[2])
        warnings = [w for w in m.get("warnings") or [] if w not in old_tag_warnings] + res["warnings"]
        out_info = dict(m["output"], sha256=res["sha256"], size_bytes=res["size"])
        return (dict(m, r2_audio_key=new_key, drive_path=row["drive_path"], tags=tags, tags_sha256=sha_json(tags),
                     output=out_info, warnings=warnings, missing_since=None, synced_at=now()), old_key)

    def metadata(self, did: str, src_sha: str) -> dict:
        return {"drive-id": did, "source-sha256": src_sha, "normalizer-version": self.version}

    # ---- the per-file work
    def run_job(self, job: Job) -> tuple[str, str]:
        """Returns (outcome, detail). Never raises for per-file problems."""
        if self.abort.is_set() or self.lock_lost.is_set():
            return "not_started", "run aborted"
        tmp = Path(tempfile.mkdtemp(prefix="drive-sync-", dir=self.a.tmp_dir))
        try:
            return self._run_job(job, tmp)
        except QuotaError as e:             # not this file's fault: nothing is recorded against it
            if not self.stop.is_set():
                log(f"QUOTA: {e}; stopping. Run again in a day")
            self.stop.set()
            return "not_started", str(e)
        except na.TransientError as e:
            return self.fail(job, f"TransientError: {e}", transient=True)
        except Exception as e:  # noqa: BLE001  (one bad file must not stop the run)
            return self.fail(job, f"{type(e).__name__}: {e}")
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def fail(self, job: Job, err: str, transient: bool = False, sha: str | None = None) -> tuple[str, str]:
        self.failures.append((job.drive_id, job.path, err))
        if self.abort.is_set():
            return "failed", err + " (aborted; not recorded)"
        # the CURRENT entry, not the plan-time snapshot: this job may already have recorded a new upload
        m = self.current(job.drive_id)
        row = job.row or {}
        sid = dict(source_id(row, self.ctx.last_modified.get(job.drive_id)), sha256=sha)
        prev_attempts = (m or {}).get("attempts", 0) if same_source((m or {}).get("attempt_source"), sid) else 0
        attempts = prev_attempts + (0 if transient else 1)
        extra = {"last_error": err, "last_error_at": now(), "attempts": attempts, "attempt_source": sid,
                 "quarantined": attempts >= QUARANTINE_AFTER}
        if m and m.get("r2_audio_key") and m["status"] == "uploaded":
            # keep what is in R2 (a correct copy of the old source) and its key; retried next run
            entry = dict(m, **extra)
        else:
            entry = dict({"drive_id": job.drive_id, "drive_path": job.path, "status": "failed", "ok": False,
                          "r2_audio_key": None, "warnings": [],
                          "source": {"size_bytes": row.get("size_bytes"), "drive_modified": row.get("drive_modified")}},
                         **extra)
        if entry["quarantined"]:
            log(f"  {job.path}: failed {attempts} times on the same source; quarantined until it changes")
        self.record(job.drive_id, entry)
        return "failed", err

    def _run_job(self, job: Job, tmp: Path) -> tuple[str, str]:
        act, row, did = job.action, job.row, job.drive_id
        m = self.current(did) or job.prev
        if act in ("delete_excluded", "delete_not_audio", "delete_pruned", "check_excluded"):
            keys = {k for k in ((m or {}).get("r2_audio_key"), (row or {}).get("r2_audio_key")) if k}
            gone = [k for k in sorted(keys) if self.delete_owned(k, did)]
            if m:
                self.record(did, None)
            if act == "check_excluded" and not gone:
                return "excluded", "nothing in R2"
            return "deleted", f"{', '.join(gone) or 'nothing was there'} ({job.reason})"
        if act == "drop":
            self.record(did, None)
            return "dropped", job.reason
        if act in ("move", "move_retag", "retag", "reappeared"):
            try:
                if act == "move":
                    entry, old_key = self.do_move(job)
                elif act == "reappeared":
                    entry, old_key = dict(m, missing_since=None), None
                else:
                    entry, old_key = self.do_retag(job, tmp)
            except Fallback as e:
                log(f"  {job.path}: {e}; re-encoding from Drive instead")
                return self.encode(Job("reencode", did, row, m, str(e)), tmp)
            # record first, then delete: a crash in between leaves a duplicate, never a dangling entry
            self.record(did, entry, superseding_key=entry["r2_audio_key"])
            if old_key and old_key != entry["r2_audio_key"] and not (act == "move" and getattr(self.a, "keep_old", False)):
                self.delete_owned(old_key, did)
            return act, job.reason
        return self.encode(job, tmp)

    def encode(self, job: Job, tmp: Path) -> tuple[str, str]:
        row, did = job.row, job.drive_id
        m = self.current(did) or job.prev
        if not row.get("size_bytes"):
            return self.fail(job, "catalog has no size for this file (size probe failed); not downloading")
        early = self.compared.get(did) if copies(self.cfg) else None
        if early and early["match"]["verdict"] == "same" and job.action in ("new", "retry"):
            x = early["match"]
            self.put_envelope(f"drive:{did}")
            self.record(did, {"drive_id": did, "drive_path": row["drive_path"], "ok": True, "warnings": [], "status": "held",
                              "r2_audio_key": None, "normalizer_version": self.version, "tags": {}, "tags_sha256": sha_json({}),
                              "synced_at": now(), "match": x, "source": {
                                  "size_bytes": row["size_bytes"], "drive_modified": row.get("drive_modified"), "sha256": x["sha256"],
                                  "drive_last_modified": self.ctx.last_modified.get(did), "duration_s": x["duration_s"],
                                  **{k: early.get(k) for k in ("format", "codec", "channels", "bit_rate")}}})
            return "held", f"same as {x['same_as']} (compared earlier)"
        if copies(self.cfg) and shutil.disk_usage(tmp).free < MIN_FREE_GB * 1e9:
            self.stop.set()
            raise na.TransientError(f"under {MIN_FREE_GB} GB free on the disk: stopping")
        if self.a.max_gb and self.stats["bytes_downloaded"] >= self.a.max_gb * 1e9:
            self.stop.set()
            return "not_started", "--max-gb reached"
        src = tmp / "source.src"   # fixed name: nothing from Drive decides a local path. Not .bin: ffmpeg may take that for a text screen
        t0 = time.time()
        sha, n = get_source(self.cfg, row, src)
        self.stats["bytes_downloaded"] += n
        src_info = {"size_bytes": n, "drive_modified": row.get("drive_modified"), "sha256": sha,
                    "drive_last_modified": self.ctx.last_modified.get(did)}

        # Same bytes as before (Drive date changed on a rename, say): no re-encode needed.
        if m and m.get("normalizer_version") == self.version and (m.get("source") or {}).get("sha256") == sha \
                and m["status"] in ("uploaded", "skipped", "held") and job.action == "changed" \
                and not lossless_copy(self.cfg, m):
            src.unlink()
            if m["status"] in ("skipped", "held"):
                self.record(did, dict(m, source=dict(m["source"], **src_info), drive_path=row["drive_path"]))
                return "unchanged_source", "same bytes; still " + ("a copy" if m["status"] == "held" else "not audio")
            moved = m["r2_audio_key"] != row["r2_audio_key"]
            retag = m.get("tags_sha256") != sha_json(tags_for(row, self.cfg))
            try:
                old_key = None
                if retag:
                    entry, old_key = self.do_retag(Job("retag", did, row, m), tmp)
                elif moved:
                    entry, old_key = self.do_move(Job("move", did, row, m))
                else:
                    entry = dict(m, missing_since=None)
                entry["source"] = dict(entry["source"], **src_info)
                for k in ("last_error", "last_error_at", "attempts", "attempt_source", "quarantined"):
                    entry.pop(k, None)
                self.record(did, entry, superseding_key=entry["r2_audio_key"])
                if old_key and old_key != entry["r2_audio_key"]:
                    self.delete_owned(old_key, did)
                return "unchanged_source", "same bytes" + (", moved" if moved else "") + (", retagged" if retag else "")
            except Fallback as e:
                log(f"  {job.path}: {e}; re-encoding")
                get_source(self.cfg, row, src)

        if copies(self.cfg):
            return self.copy_as_is(job, src, src_info, m, tmp, t0)
        tags = tags_for(row, self.cfg)
        out = tmp / "out.mp3"
        res, err = None, None
        for attempt in (1, 2):
            try:
                res = na.normalize(src, out, tags)
                break
            except na.TransientError:
                raise   # killed decoder: run_job records it without counting an attempt
            except na.NormalizeError as e:
                kind = na.not_audio_kind(e.result)
                sp = (e.result or {}).get("source") or {}
                if kind and kind in na.NOT_AUDIO_KINDS or (kind and not (m and m["status"] == "uploaded")):
                    # positively not audio (or unidentifiable bytes for a file never uploaded): skip it
                    entry = {"drive_id": did, "drive_path": row["drive_path"], "status": "skipped", "ok": False,
                             "r2_audio_key": None, "skip_reason": str(e), "warnings": [f"skipped: {e}"],
                             "source": dict(src_info, format=sp.get("sniffed_format")),
                             "normalizer_version": na.VERSION, "synced_at": now()}
                    self.record(did, entry)
                    if m and m["status"] == "uploaded":
                        self.delete_owned(m["r2_audio_key"], did)
                    return "skipped", str(e)
                if kind:  # unidentifiable bytes where an upload exists: keep it, flag for a person
                    return self.fail(job, f"source bytes not recognised ({e}); keeping the earlier upload", sha=sha)
                err = f"NormalizeError: {e}"
                log(f"  {job.path}: {err} (attempt {attempt})")
        if res is None:
            return self.fail(job, err, sha=sha)

        sp, op, p = res["source"], res["output"], res["params"]
        key = row["r2_audio_key"]
        with self.locked(key, (m or {}).get("r2_audio_key")):
            if self.lock_lost.is_set() or self.abort.is_set():
                return "not_uploaded", "run stopped before the upload"
            self.r2.put_file(key, out, self.metadata(did, sha))
        self.stats["bytes_uploaded"] += out.stat().st_size
        self.stats["audio_seconds_encoded"] += sp.get("duration_decoded") or 0
        loud_s, loud_o = sp.get("loudness") or {}, op.get("loudness") or {}
        tv = res["tool_versions"]
        entry = {
            "drive_id": did, "drive_path": row["drive_path"], "status": "uploaded", "r2_audio_key": key,
            "ok": res["ok"], "warnings": res["warnings"],
            "source": dict(src_info, format=sp.get("sniffed_format"), codec=sp.get("codec"),
                           sample_rate=sp.get("sample_rate"), channels=sp.get("channels"),
                           bit_rate=sp.get("bit_rate"), duration_s=sp.get("duration_decoded"),
                           loudness_I=loud_s.get("I"), true_peak=loud_s.get("TP"), issues=sp.get("issues")),
            "output": {"sha256": op.get("sha256"), "size_bytes": op.get("size"),
                       "duration_s": op.get("duration_decoded"), "loudness_I": loud_o.get("I"),
                       "true_peak": loud_o.get("TP"), "loudness_range": loud_o.get("LRA")},
            "params": {k: p.get(k) for k in ("bitrate_kbps", "channels", "sample_rate", "channel_strategy",
                                              "loudness_mode", "linear_gain_db", "loudnorm_offset",
                                              "correction_pass", "output_full_scale_samples")},
            "tags": tags, "tags_sha256": sha_json(tags), "normalizer_version": na.VERSION,
            "tools": {"ffmpeg": (tv.get("ffmpeg") or "").split(" Copyright")[0], "mp3lame": tv.get("mp3lame"),
                      "soxr": tv.get("soxr")},
            "seconds": round(time.time() - t0, 1), "synced_at": now(),
        }
        # record the new upload before removing the old key (see _run_job)
        self.record(did, entry, superseding_key=key)
        if m and m["status"] == "uploaded" and m.get("r2_audio_key") and m["r2_audio_key"] != key:
            self.delete_owned(m["r2_audio_key"], did)
        return job.action, (f"{n / 1e6:.1f} MB -> {out.stat().st_size / 1e6:.1f} MB, "
                            f"{(sp.get('duration_decoded') or 0) / 60:.1f} min audio, {time.time() - t0:.0f} s"
                            + ("" if res["ok"] else ", ok=false") + (f", {len(res['warnings'])} warning(s)"
                                                                      if res["warnings"] else ""))

    def copy_as_is(self, job: Job, src: Path, src_info: dict, m: dict | None, tmp: Path, t0: float) -> tuple[str, str]:
        """Copy mode: compare first, then upload the source's own bytes. A video, a WMA or a
        lossless file (LOSSLESS) gives an mp3 of its audio.
        A file the comparison confirms as a recording we already have is `held`: recorded, never uploaded."""
        row, did = job.row, job.drive_id
        raw = (self.cfg.get("raw_pcm") or {}).get(did)
        if raw:
            add_wav_header(src, raw["sample_rate"], raw["channels"])
        facts = source_facts(src)
        fmt, video = facts["format"], facts.pop("video")
        base = {"drive_id": did, "drive_path": row["drive_path"], "ok": True, "warnings": [], "r2_audio_key": None,
                "source": dict(src_info, **facts), "normalizer_version": self.version, "tags": {},
                "tags_sha256": sha_json({}), "synced_at": now()}
        if fmt in na.NOT_AUDIO_KINDS:
            self.record(did, dict(base, status="skipped", ok=False, skip_reason=f"not_audio:{fmt}"))
            return "skipped", f"not audio: {fmt}"
        if not facts["codec"]:
            return self.fail(job, f"no audio stream found (bytes look like {fmt})", sha=src_info["sha256"])
        early = (self.compared.get(did) or {}).get("match")
        if self.matcher.archive is None and self.a.compared_only and not (early and early["sha256"] == src_info["sha256"]):
            return "not_started", "its bytes changed since it was compared: left for a full run"
        match = early if early and early["sha256"] == src_info["sha256"] else self.matcher.check(
            f"{self.cfg['name']}/drive:{did}", src, row["drive_path"], src_info["size_bytes"], src_info["sha256"], na.FFMPEG)
        base["match"] = match
        base["source"]["duration_s"] = match["duration_s"]
        if match["duration_s"] < 1:
            return self.fail(job, "nothing decoded", sha=src_info["sha256"])
        self.put_envelope(f"drive:{did}")
        if match["verdict"] == "same":
            # an earlier upload of this file (its old bytes) is left where it is: this run deletes nothing
            if m and m.get("r2_audio_key"):
                base["warnings"].append(f"an earlier version is in R2 at {m['r2_audio_key']}")
            self.record(did, dict(base, status="held", seconds=round(time.time() - t0, 1)))
            return "held", f"same as {match['same_as']} (r {match['score']}, {match['method']})"
        derive = video or fmt not in CONTENT_TYPES
        out, ctype, method = src, CONTENT_TYPES.get(fmt), "copy"
        if derive:
            out, ctype, method = tmp / "out.mp3", "audio/mpeg", "derived_from_video" if video else f"derived_from_{fmt}"
            r = na._run([na.FFMPEG, "-nostdin", "-hide_banner", "-loglevel", "error"]
                        + na._input_args(src, na.AUDIO_DEMUXERS[fmt])
                        + ["-map", "0:a:0", "-vn", "-ac", "1", "-ar", "44100", "-c:a", "libmp3lame", "-b:a",
                           f"{DERIVE_KBPS}k", "-map_metadata", "-1", "-y", str(out)])
            if r.returncode or not out.exists():
                return self.fail(job, f"ffmpeg: {r.stderr.decode('utf-8', 'replace').strip()[-200:]}", sha=src_info["sha256"])
            got = float((na._ffprobe(out, "mp3") or {}).get("format", {}).get("duration") or 0)
            if abs(got - match["duration_s"]) > max(2, 0.01 * match["duration_s"]):
                return self.fail(job, f"the mp3 lasts {got:.0f} s, the source {match['duration_s']:.0f} s", sha=src_info["sha256"])
        key = row["r2_audio_key"]
        if derive and not key.endswith(".mp3"):
            return self.fail(job, f"the catalog's key is {key}, but this file becomes an mp3: rebuild the catalog", sha=src_info["sha256"])
        if self.lock_lost.is_set() or self.abort.is_set():
            return "not_uploaded", "run stopped before the upload"
        with self.locked(key):
            self.r2.put_file(key, out, dict(self.metadata(did, src_info["sha256"]), method=method), ctype)
        size = out.stat().st_size
        self.stats["bytes_uploaded"] += size
        self.stats["audio_seconds_encoded"] += match["duration_s"]
        entry = dict(base, status="uploaded", r2_audio_key=key, method=method, content_type=ctype,
                     output={"sha256": hashlib.sha256(out.read_bytes()).hexdigest() if derive else src_info["sha256"],
                             "size_bytes": size, "duration_s": match["duration_s"]},
                     seconds=round(time.time() - t0, 1))
        self.record(did, entry, superseding_key=key)
        if m and m["status"] == "uploaded" and m.get("r2_audio_key") and m["r2_audio_key"] != key:
            self.delete_owned(m["r2_audio_key"], did)
        return job.action, (f"{match['verdict']}" + (f" ({match['same_as']}, r {match['score']})" if match["same_as"] else "")
                            + f"; {size / 1e6:.1f} MB, {match['duration_s'] / 60:.0f} min, {time.time() - t0:.0f} s")

    def put_envelope(self, item: str) -> None:
        """The file's envelope in R2, so a later resync from a fresh clone compares without downloading again."""
        p = self.matcher.store.path(f"{self.cfg['name']}/{item}")
        self.r2.put_bytes(f"{self.prefix}catalog/envelopes/{item.replace(':', '/')}.npy", p.read_bytes(),
                          "application/octet-stream", "no-cache")

    # ---- driver
    def batches(self, jobs: list[Job]) -> list[list[Job]]:
        """R2-only work first (deletes, in-place retags), then moves in dependency waves, then encodes."""
        light = [j for j in jobs if j.action not in HEAVY and j.action not in MOVES]
        moves = [j for j in jobs if j.action in MOVES]
        heavy = [j for j in jobs if j.action in HEAVY]
        with self.mlock:
            files = dict(self.manifest["files"])
        return [b for b in [light] + order_moves(moves, files, self.prefix) + [heavy] if b]

    def execute(self, jobs: list[Job], deadline: float | None) -> Counter:
        done = Counter()
        total = len(jobs)
        i = 0
        with ThreadPoolExecutor(self.a.jobs) as ex:
            for batch in self.batches(jobs):
                queue = list(batch)
                running = {}
                while queue or running:
                    while queue and len(running) < self.a.jobs and not self.stop.is_set():
                        if deadline and time.time() > deadline:
                            log(f"--max-hours reached: not starting the remaining job(s)")
                            self.stop.set()
                            self.stats["stopped_early"] = 1
                            break
                        j = queue.pop(0)
                        running[ex.submit(self.run_job, j)] = j
                    if self.stop.is_set() and queue:
                        self.stats["not_started"] += len(queue)
                        queue = []
                    if not running:
                        break
                    fin, _ = wait(running, timeout=5, return_when=FIRST_COMPLETED)
                    for f in fin:
                        j = running.pop(f)
                        outcome, detail = f.result()
                        done[outcome] += 1
                        i += 1
                        log(f"[{i}/{total}] {outcome:<16} {j.path}  {detail}")
                if self.stop.is_set():
                    break
        # the with-block returns only after every worker has stopped
        return done

    def write_local(self) -> None:
        rows = []
        for did, e in sorted(self.manifest["files"].items(), key=lambda kv: kv[1].get("drive_path") or kv[0]):
            s, o, p = e.get("source") or {}, e.get("output") or {}, e.get("params") or {}
            rows.append({
                "drive_id": did, "drive_path": e.get("drive_path"), "status": e["status"],
                "r2_audio_key": e.get("r2_audio_key"),
                "public_url": project.public_url(self.cfg, e.get("r2_audio_key")) if e["status"] == "uploaded" else "",
                "ok": e.get("ok"), "warnings": e.get("warnings") or [],
                "skip_reason": e.get("skip_reason"), "last_error": e.get("last_error"),
                "attempts": e.get("attempts"), "quarantined": bool(e.get("quarantined")),
                "missing_since": e.get("missing_since"),
                "source_format": s.get("format"), "source_codec": s.get("codec"),
                "source_sample_rate": s.get("sample_rate"), "source_channels": s.get("channels"),
                "source_bit_rate": s.get("bit_rate"), "source_duration_s": s.get("duration_s"),
                "source_size_bytes": s.get("size_bytes"), "source_sha256": s.get("sha256"),
                "source_drive_last_modified": s.get("drive_last_modified"),
                "source_loudness_I": s.get("loudness_I"), "source_true_peak": s.get("true_peak"),
                "output_duration_s": o.get("duration_s"), "output_size_bytes": o.get("size_bytes"),
                "output_sha256": o.get("sha256"), "output_loudness_I": o.get("loudness_I"),
                "output_true_peak": o.get("true_peak"), "channel_strategy": p.get("channel_strategy"),
                "loudness_mode": p.get("loudness_mode"), "correction_pass": p.get("correction_pass"),
                "normalizer_version": e.get("normalizer_version"), "synced_at": e.get("synced_at"),
            })
            if copies(self.cfg):
                x = e.get("match") or {}
                rows[-1].update(method=e.get("method"), content_type=e.get("content_type"), match_verdict=x.get("verdict"),
                                same_as=x.get("same_as"), match_score=x.get("score"), match_method=x.get("method"),
                                head_s=x.get("head_s"), tail_s=x.get("tail_s"), extra_s=x.get("extra_s"),
                                contained_in=x.get("contained_in"), others=x.get("others") or [],
                                matcher=x.get("matcher"), duration_s=s.get("duration_s"))
            if e.get("last_error") and e["status"] == "uploaded":
                rows[-1]["warnings"] = rows[-1]["warnings"] + [f"update failed: {e['last_error']}"]
        # data/audio/files/: sharded JSONL keyed by hash_key(drive_id); full CSV in data/export/ (gitignored)
        tables.save(self.pdir, "audio_files", [{c: r[c] for c in (COPY_COLS if copies(self.cfg) else FILES_COLS)} for r in rows],
                    "drive-sync/scripts/sync.py")
        d = self.pdir / "data" / "audio"
        for old in ("files.json", "files.csv"):   # pre-shard layout
            (d / old).unlink(missing_ok=True)
        tables.export(self.pdir, ["audio_files"])

    def upload_catalog(self) -> None:
        # R2 keeps one JSON file per table (rows in path order, no `key` column): what consumers read
        # files.json adds public_url: sync.json public_base_url + the encoded key, only for files the manifest records as
        # uploaded at that key (so never for excluded, skipped, failed or not-yet-synced rows). It is not in the committed
        # catalog shards: percent-encoded Hebrew would push rows past the 2,000-char line cap (data/audio/files has it).
        man = self.manifest["files"]

        def url(r):
            e = man.get(r["drive_id"]) or {}
            ok = e.get("status") == "uploaded" and e.get("r2_audio_key") == r.get("r2_audio_key") and not r.get("excluded")
            return project.public_url(self.cfg, r.get("r2_audio_key")) if ok else ""
        for name in ("files", "series"):
            rows = tables.load(self.pdir, name, default=[])
            if name == "files":
                rows = [dict(r, public_url=url(r)) for r in rows]
            data = tables.as_json(rows)
            self.r2.put_bytes(self.prefix + "catalog/" + name + ".json", data, "application/json; charset=utf-8",
                              CATALOG_CACHE_CONTROL)

    def append_log(self, row: dict) -> None:
        p = self.pdir / "data" / "audio" / "sync_log.csv"
        p.parent.mkdir(parents=True, exist_ok=True)
        new = not p.exists()
        with p.open("a", encoding="utf-8-sig" if new else "utf-8", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=SYNC_LOG_COLS, lineterminator="\n")
            if new:
                w.writeheader()
            w.writerow(row)

    # ---- reconcile: what is in R2 that the manifest does not explain
    def reconcile(self, rows: list[dict], delete: bool) -> dict:
        # a copied source has objects in staging/ and, once r2_layout.py has given them readable keys, in audio/
        keys = [k for d in sorted({project.audio_dir(self.cfg), "audio/"}) for k in self.r2.list_keys(d)]
        files = self.manifest["files"]
        by_key = {e["r2_audio_key"]: did for did, e in files.items() if e.get("r2_audio_key")}
        cat_key = {r["drive_id"]: r.get("r2_audio_key") for r in rows}

        def classify(k):
            h = self.r2.head(k)
            if h is None:
                return k, "vanished", None
            did = owner(h)
            if by_key.get(k) and by_key[k] == did:
                return k, "ok", did
            if not did:
                return k, "no_drive_id_metadata", did      # not written by this sync: never deleted
            e = files.get(did)
            if e and e.get("r2_audio_key") == k:
                return k, "ok", did
            if cat_key.get(did) == k and (e is None or not e.get("r2_audio_key")):
                return k, "unrecorded_upload", did         # a killed run's upload; the next sync redoes it
            if e is None:
                return k, "orphan_unknown_drive_id", did
            return k, "orphan_stale_key", did              # this file now lives at another key
        with ThreadPoolExecutor(8) as ex:
            res = list(ex.map(classify, keys))
        report = Counter(c for _, c, _ in res)
        present = set(keys)
        missing = [(did, e["r2_audio_key"]) for did, e in files.items()
                   if e.get("status") == "uploaded" and e.get("r2_audio_key") not in present]
        report["manifest_entry_without_object"] = len(missing)
        for k, c, did in res:
            if c not in ("ok",):
                log(f"  reconcile {c:<26} {k}  (drive-id {did})")
        for did, k in missing:
            log(f"  reconcile {'manifest_entry_without_object':<26} {k}  (drive-id {did}; --verify re-encodes it)")
        if delete:
            for k, c, did in res:
                if c in ("orphan_unknown_drive_id", "orphan_stale_key") and self.delete_owned(k, did):
                    report["deleted"] += 1
        return dict(report)


def run_step(args: list[str]) -> None:
    log("$ " + " ".join(Path(args[0]).name if i == 0 else x for i, x in enumerate(args)))
    subprocess.run([sys.executable] + args, check=True)


def crawl_ctx(pdir: Path) -> Ctx:
    tree_p = pdir / "raw" / "drive_tree.json"
    if not tree_p.exists():
        raise SystemExit(f"{tree_p}: missing. Raw captures are not committed; run without --no-crawl "
                         "(or see raw/README.md) to recapture")
    tree = json.loads(tree_p.read_text(encoding="utf-8"))
    sizes_p = pdir / "raw" / "drive_sizes.json"
    sizes = json.loads(sizes_p.read_text(encoding="utf-8")) if sizes_p.exists() else {}
    folders_csv = pdir / "data" / "catalog" / "folders.csv"
    paths = set()
    if folders_csv.exists():
        with folders_csv.open(encoding="utf-8-sig") as fh:
            paths = {r["path"] for r in csv.DictReader(fh)}
    items = tree["items"]
    return Ctx(last_modified={k: v.get("last_modified") for k, v in sizes.items() if v.get("last_modified")},
               parents={i["id"]: i.get("parent") for i in items if i["kind"] == "file"},
               folder_ids={i["id"] for i in items if i["kind"] == "folder"}, folder_paths=paths,
               crawl_ts=parse_ts(tree.get("crawled_at")), crawl_complete=bool(tree.get("complete")))


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    project.add_project_arg(ap)
    ap.add_argument("--dry-run", action="store_true", help="crawl and plan only; no R2 writes, no local audio files")
    ap.add_argument("--limit", type=int, help="do at most N jobs (after planning, in plan order)")
    ap.add_argument("--only", help="comma-separated drive_ids; plan and act on these only")
    ap.add_argument("--jobs", type=int, default=4, help="files processed in parallel (default 4)")
    ap.add_argument("--max-hours", type=float, help="stop starting new jobs after H hours; in-flight jobs finish")
    ap.add_argument("--prune", action="store_true",
                    help="delete R2 objects of files gone from Drive (on two crawls 24 h apart, parent folder "
                         "still listed) or no longer audio by name/type; with --reconcile, delete orphans")
    ap.add_argument("--keep-old", action="store_true",
                    help="a move copies but leaves the old key in place (so the deployed sites keep working until they "
                         "read the new keys); delete the old keys later with --reconcile --prune")
    ap.add_argument("--retry-quarantined", action="store_true", help="retry files that failed 3 times")
    ap.add_argument("--reconcile", action="store_true",
                    help="list <prefix>audio/ (and staging/) and report objects the manifest does not explain; no other work")
    ap.add_argument("--mounted", action="store_true", help="this run reads the files through Google Drive for "
                    "desktop (local_drive.py) instead of the public download; the listing stays public")
    ap.add_argument("--max-gb", type=float, help="stop starting new jobs after G GB of downloads (Drive has a daily quota)")
    ap.add_argument("--compared-only", action="store_true",
                    help="copy mode: only files compare_pass.py has finished; the rest wait")
    ap.add_argument("--no-crawl", action="store_true", help="reuse raw/ (skip crawl + size probe); still rebuild")
    ap.add_argument("--moves-only", action="store_true",
                    help="only server-side moves to the catalog's keys: no crawl, no raw/ needed, no download, no delete "
                         "of anything missing; for a computer without the Drive capture")
    ap.add_argument("--no-build", action="store_true", help="use data/catalog/ as it is (skip step 1 entirely)")
    ap.add_argument("--verify", action="store_true", help="HEAD every uploaded object; re-encode missing/wrong ones")
    ap.add_argument("--tmp-dir", help="where per-file temp dirs go (default: system temp)")
    ap.add_argument("--show", type=int, default=25, help="planned jobs to list per action (default 25)")
    a = ap.parse_args(argv)
    if a.moves_only and (a.prune or a.verify):
        ap.error("--moves-only does not go with --prune or --verify")
    os.environ.setdefault("AWS_DEFAULT_REGION", "auto")
    t_start = time.time()
    started = now()
    deadline = t_start + a.max_hours * 3600 if a.max_hours else None
    pdir = project.project_dir(a.project)
    cfg = project.load_config(pdir)
    if a.mounted:
        cfg["drive_local"] = True       # the files only; the listing stays the public one, whose names are complete
    s = Sync(pdir, cfg, a)

    signals = {"n": 0}

    def on_signal(signum, _frame):
        signals["n"] += 1
        s.stop.set()
        s.stats["stopped_early"] = 1
        if signals["n"] == 1:
            log(f"signal {signum}: finishing in-flight files, then saving the manifest (again to abort)")
        elif signals["n"] == 2:
            log("second signal: killing encoders; workers stop without saving, then the manifest is saved once")
            s.abort.set()
            na.kill_children()
        else:
            raise KeyboardInterrupt
    signal.signal(signal.SIGINT, on_signal)
    signal.signal(signal.SIGTERM, on_signal)

    # 1. crawl -> probe sizes -> catalog (+ overrides) -> TODO.md
    proj = ["--project", str(pdir)]
    if not a.no_build and not a.reconcile:
        if not a.no_crawl and not a.moves_only:
            run_step([str(HERE / "crawl_drive.py")] + proj)
            run_step([str(HERE / "probe_sizes.py")] + proj)
        run_step([str(pdir / "scripts" / "build_catalog.py")])
        run_step([str(HERE / "build_todo.py")] + proj)
    rows = tables.load(pdir, "files")
    if rows is None:
        raise SystemExit(f"{pdir}/data/catalog/files/: no catalog (run without --no-build to build it)")
    # a copied source's file is in staging/ until r2_layout.py gives it its readable key under audio/ (source_catalog.py)
    dirs = tuple(cfg["r2_prefix"] + d for d in {project.audio_dir(cfg), "audio/"})
    bad = [r["r2_audio_key"] for r in rows if r.get("r2_audio_key") and not r["r2_audio_key"].startswith(dirs)]
    if bad:
        raise SystemExit(f"catalog keys outside {' or '.join(dirs)}: {bad[:3]}")
    s.catalog_ids = {r["drive_id"] for r in rows}
    s.ctx = Ctx() if a.moves_only or a.reconcile else crawl_ctx(pdir)   # neither uses the crawl
    only_ids = set(filter(None, (a.only or "").split(",")))
    probe_failed = [r for r in rows if r.get("size_bytes") in (None, -1) and (not only_ids or r["drive_id"] in only_ids)]
    if probe_failed:
        log(f"WARNING: the size probe failed for {len(probe_failed)} file(s); they are left alone this run "
            f"(no download, no delete). First: {', '.join(r['drive_path'] for r in probe_failed[:5])}")

    # 2. manifest
    try:
        s.r2 = R2(cfg["r2_bucket"], cfg["r2_prefix"], read_only=a.dry_run)
    except SystemExit as e:
        if not a.dry_run:
            raise
        log(f"{e}; dry run continues as if R2 were empty")
    rc = 0
    counts: Counter = Counter()
    done: Counter = Counter()
    before = 0
    try:
        if s.r2 and not a.dry_run:
            s.acquire_lock()
        s.manifest = s.load_manifest()
        before = len(s.manifest["files"])

        if a.reconcile:
            if not s.r2:
                raise SystemExit("--reconcile needs R2 credentials")
            rep = s.reconcile(rows, delete=a.prune and not a.dry_run)
            log("reconcile: " + json.dumps(rep))
            return 0

        if a.prune and len(rows) < 0.5 * before:
            raise SystemExit(f"--prune refused: the crawl found {len(rows)} files but the manifest has {before}; "
                             "a partial crawl would delete good objects")

        # 3. plan
        only = set(filter(None, (a.only or "").split(",")))
        prow = [r for r in rows if not only or r["drive_id"] in only]
        pman = dict(s.manifest, files={k: v for k, v in s.manifest["files"].items() if not only or k in only})
        if only - {r["drive_id"] for r in rows} - set(s.manifest["files"]):
            log(f"warning: --only ids not in the catalog or manifest: {sorted(only - s.catalog_ids)}")
        if a.verify and s.r2:
            verify_uploaded(s, pman)
        jobs, counts = plan(prow, pman, cfg, a, s.ctx)
        if a.moves_only:
            jobs = [j for j in jobs if j.action == "move"]
        else:
            mark_missing(s, rows, a)
        log(f"plan for {cfg['name']}: {len(prow)} catalog rows, {before} manifest entries -> "
            + ", ".join(f"{k}={v}" for k, v in sorted(counts.items())))
        by_act: dict[str, list[Job]] = {}
        for j in jobs:
            by_act.setdefault(j.action, []).append(j)
        for act, js in by_act.items():
            for j in js[:a.show]:
                log(f"  {act:<16} {j.path}  {j.reason}")
            if len(js) > a.show:
                log(f"  {act:<16} … and {len(js) - a.show} more")
        heavy_bytes = sum((j.row or {}).get("size_bytes") or 0 for j in jobs if j.action in HEAVY)
        log(f"to download and encode: {sum(1 for j in jobs if j.action in HEAVY)} files, {heavy_bytes / 1e9:.2f} GB")
        jobs.sort(key=lambda j: j.action in HEAVY)
        if copies(cfg):
            global QUOTA_STOPS
            QUOTA_STOPS = True
            import compare_pass
            early = compare_pass.load(cfg["name"])
            s.compared = {r["drive_id"]: early[r["drive_id"]] for r in rows if compare_pass.fits(early.get(r["drive_id"]), r)}
            if a.compared_only:
                wait = len(jobs)
                jobs = [j for j in jobs if j.action not in HEAVY or j.drive_id in s.compared]
                log(f"--compared-only: {len(jobs)} job(s) now, {wait - len(jobs)} not compared yet")
        if a.limit is not None:
            jobs = jobs[:a.limit]
        if a.dry_run:
            log("dry run: nothing written to R2")
            return 1 if probe_failed else 0

        if copies(cfg) and any(j.action in HEAVY for j in jobs):
            import match_store
            s.matcher = match_store.matcher(cfg, s.r2, log, archive=not a.compared_only)
            s.compared = {i: x for i, x in s.compared.items() if f"{cfg['name']}/drive:{i}" in s.matcher.store.index.env}
            if a.compared_only:
                jobs = [j for j in jobs if j.action not in HEAVY or j.drive_id in s.compared]

        # 4-5. work, saving the manifest as it goes
        done = s.execute(jobs, deadline)
        if s.lock_lost.is_set():
            raise LockLost()
        s.save_manifest(force=True)
        try:
            s.write_local()
        except ValueError as e:   # a shard cap (row over 2,000 chars, shard over 256 KB): R2 is fine, report it
            log(f"ERROR: data/audio/files/ not rewritten: {e}")
            rc = 1
        run_step([str(HERE / "build_todo.py")] + proj)   # audio warnings feed the review queue
        s.upload_catalog()
    except LockLost:
        log("ERROR: run lock lost to another sync; this run's last changes were not saved to the manifest")
        rc = 3
    finally:
        try:
            if s.manifest is not None and s.r2 and not a.dry_run and not s.lock_lost.is_set():
                s.save_manifest(force=True)
        except Exception as e:  # noqa: BLE001  (never mask the error that got us here)
            log(f"ERROR: final manifest save failed: {e}")
            rc = rc or 1
        finally:
            if s.r2 and not a.dry_run:
                try:
                    s.release_lock()
                except Exception as e:  # noqa: BLE001
                    log(f"warning: could not release the run lock: {e}")
    if rc == 3:
        return rc

    # 6. summary + log
    st = s.stats
    if probe_failed:
        counts["probe_failed"] = len(probe_failed)
    summary = {
        "started_at": started, "finished_at": now(), "elapsed_s": round(time.time() - t_start),
        "args": " ".join(sys.argv[1:] if argv is None else argv), "normalizer_version": s.version,
        "catalog_files": len(rows), "manifest_before": before, "manifest_after": len(s.manifest["files"]),
        "planned": ";".join(f"{k}={v}" for k, v in sorted(counts.items())),
        "done": ";".join(f"{k}={v}" for k, v in sorted(done.items())),
        "failed": len(s.failures), "bytes_downloaded": st["bytes_downloaded"], "bytes_uploaded": st["bytes_uploaded"],
        "audio_hours_encoded": round(st["audio_seconds_encoded"] / 3600, 3),
        "stopped_early": "yes" if st["stopped_early"] else "",
    }
    s.append_log(summary)
    log("summary: " + json.dumps(summary, ensure_ascii=False))
    if st["not_started"]:
        log(f"{st['not_started']} job(s) not started; run again to continue")
    for did, path, err in s.failures:
        log(f"FAILED {did} {path}: {err}")
    if probe_failed:
        log(f"WARNING: {len(probe_failed)} size probe(s) failed; those files were not checked this run")
    return 1 if s.failures or probe_failed or rc else 0


def verify_uploaded(s: Sync, man: dict) -> None:
    """--verify: an uploaded entry whose object is missing or not its own becomes a re-encode."""
    ups = [(k, e) for k, e in man["files"].items() if e["status"] == "uploaded"]

    def chk(kv):
        k, e = kv
        h = s.r2.head(e["r2_audio_key"])
        return k, (h is not None and owner(h) == k and h["ContentLength"] == (e.get("output") or {}).get("size_bytes"))
    with ThreadPoolExecutor(8) as ex:
        bad = [k for k, ok in ex.map(chk, ups) if not ok]
    log(f"--verify: {len(ups)} uploaded objects checked, {len(bad)} missing or wrong")
    for k in bad:
        man["files"][k] = dict(man["files"][k], normalizer_version="verify-failed")


def mark_missing(s: Sync, rows: list[dict], a) -> None:
    """Note the crawl at which an uploaded file was first seen missing from Drive (kept unless --prune)."""
    if a.dry_run or a.only:
        return
    ids = {r["drive_id"] for r in rows}
    seen = datetime.fromtimestamp(s.ctx.crawl_ts, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") \
        if s.ctx.crawl_ts else now()
    with s.mlock:
        for did, e in s.manifest["files"].items():
            if did not in ids and e["status"] == "uploaded" and not e.get("missing_since"):
                e["missing_since"] = seen


if __name__ == "__main__":
    sys.exit(main())
