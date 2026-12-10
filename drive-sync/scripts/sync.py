#!/usr/bin/env python3
"""Mirror a public Google Drive folder of audio classes into Cloudflare R2 as normalized MP3s.

    sync.py --project NAME [--dry-run] [--limit N] [--only ID,ID] [--jobs 4] [--max-hours H]
            [--prune] [--no-crawl | --no-build] [--verify] [--tmp-dir DIR]

Re-runnable: every run re-crawls Drive, rebuilds the catalog, compares it with the manifest in
R2 (<r2_prefix>catalog/manifest.json, the record of what is uploaded) by drive_id, and does
only the work that changed. See drive-sync/docs/sync.md for the rules, the manifest schema
and how to add a project.

Credentials come only from the environment: AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY,
R2_ENDPOINT (AWS_DEFAULT_REGION defaults to "auto"). Every key written or deleted must start
with the project's r2_prefix; the R2 wrapper refuses anything else.
"""
from __future__ import annotations

import argparse
import base64
import csv
import hashlib
import json
import os
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from collections import Counter
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from contextlib import ExitStack
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import normalize_audio as na  # noqa: E402
import project  # noqa: E402

DOWNLOAD_URL = "https://drive.usercontent.google.com/download?id={}&export=download&confirm=t"
DOWNLOAD_TRIES = 5            # first try + 4 retries
AUDIO_CACHE_CONTROL = "public, max-age=2592000"   # 30 days; a changed source is re-uploaded to the same key
CATALOG_CACHE_CONTROL = "public, max-age=300"
MANIFEST_SCHEMA = 1
SAVE_EVERY_FILES = 10
SAVE_EVERY_S = 300
LOCK_STALE_S = 20 * 60        # a lock whose heartbeat is older than this is from a dead run
HEARTBEAT_S = 5 * 60
HEAVY = ("new", "retry", "changed", "reencode")

SYNC_LOG_COLS = ["started_at", "finished_at", "elapsed_s", "args", "normalizer_version", "catalog_files",
                 "manifest_before", "manifest_after", "planned", "done", "failed", "bytes_downloaded",
                 "bytes_uploaded", "audio_hours_encoded", "stopped_early"]
FILES_COLS = ["drive_id", "drive_path", "status", "r2_audio_key", "ok", "warnings", "skip_reason", "last_error",
              "missing_since", "source_format", "source_codec", "source_sample_rate", "source_channels",
              "source_bit_rate", "source_duration_s", "source_size_bytes", "source_sha256", "source_loudness_I",
              "source_true_peak", "output_duration_s", "output_size_bytes", "output_sha256", "output_loudness_I",
              "output_true_peak", "channel_strategy", "loudness_mode", "correction_pass", "normalizer_version",
              "synced_at"]


def now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def log(msg: str) -> None:
    print(f"{time.strftime('%H:%M:%S')} {msg}", flush=True)


def sha_json(obj) -> str:
    return hashlib.sha256(json.dumps(obj, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


class Fallback(Exception):
    """A copy/retag could not use the object in R2; re-encode from the Drive source instead."""


class DownloadError(Exception):
    pass


# ---------------------------------------------------------------- R2
class R2:
    """boto3 wrapper that only ever writes or deletes keys under one prefix."""

    def __init__(self, bucket: str, prefix: str, read_only: bool):
        import boto3
        from botocore.config import Config
        missing = [v for v in ("AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "R2_ENDPOINT") if not os.environ.get(v)]
        if missing:
            raise SystemExit(f"missing environment variable(s): {', '.join(missing)}")
        assert prefix.endswith("/") and len(prefix) > 1
        self.bucket, self.prefix, self.read_only = bucket, prefix, read_only
        self.s3 = boto3.client("s3", endpoint_url=os.environ["R2_ENDPOINT"],
                               region_name=os.environ.get("AWS_DEFAULT_REGION") or "auto",
                               config=Config(retries={"max_attempts": 8, "mode": "standard"},
                                             connect_timeout=30, read_timeout=300))
        from botocore.exceptions import ClientError
        self.ClientError = ClientError

    def check(self, key: str, write: bool = True) -> str:
        segs = key.split("/")
        if not key.startswith(self.prefix) or len(key) <= len(self.prefix) or "\x00" in key \
                or any(s in ("", ".", "..") for s in segs[:-1]) or not segs[-1]:
            raise RuntimeError(f"refusing R2 key outside {self.prefix!r}: {key!r}")
        if write and self.read_only:
            raise RuntimeError(f"refusing to write {key!r}: read-only (dry run)")
        return key

    def _code(self, e) -> str:
        return str(e.response.get("Error", {}).get("Code", ""))

    def head(self, key: str) -> dict | None:
        try:
            return self.s3.head_object(Bucket=self.bucket, Key=self.check(key, write=False))
        except self.ClientError as e:
            if self._code(e) in ("404", "NoSuchKey", "NotFound"):
                return None
            raise

    def get_bytes(self, key: str) -> bytes | None:
        try:
            return self.s3.get_object(Bucket=self.bucket, Key=self.check(key, write=False))["Body"].read()
        except self.ClientError as e:
            if self._code(e) in ("404", "NoSuchKey", "NotFound"):
                return None
            raise

    def download(self, key: str, path: Path) -> None:
        self.s3.download_file(self.bucket, self.check(key, write=False), str(path))

    def put_bytes(self, key: str, data: bytes, content_type: str, cache_control: str, if_none_match: bool = False):
        extra = {"IfNoneMatch": "*"} if if_none_match else {}
        return self.s3.put_object(Bucket=self.bucket, Key=self.check(key), Body=data, ContentType=content_type,
                                  CacheControl=cache_control, **extra)

    def put_file(self, key: str, path: Path, metadata: dict) -> None:
        """Single PUT (outputs are far below 5 GB) with Content-MD5, then HEAD to verify size and ETag."""
        size = path.stat().st_size
        md5 = hashlib.md5()
        with open(path, "rb") as fh:
            for b in iter(lambda: fh.read(1 << 20), b""):
                md5.update(b)
        assert all(str(v).isascii() for v in metadata.values()), "object metadata must be ASCII"
        with open(path, "rb") as fh:
            self.s3.put_object(Bucket=self.bucket, Key=self.check(key), Body=fh, ContentLength=size,
                               ContentType="audio/mpeg", CacheControl=AUDIO_CACHE_CONTROL, Metadata=metadata,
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


def download(fid: str, dest: Path, want_size: int) -> tuple[str, int]:
    """Download to dest; verify the byte count and that it is not an HTML page. Returns (sha256, bytes)."""
    last: Exception | None = None
    for i in range(DOWNLOAD_TRIES):
        try:
            req = urllib.request.Request(DOWNLOAD_URL.format(fid), headers={"User-Agent": "drive-sync"})
            h, n, head = hashlib.sha256(), 0, b""
            with urllib.request.urlopen(req, timeout=120) as r, open(dest, "wb") as f:
                ctype = r.headers.get("Content-Type", "")
                for chunk in iter(lambda: r.read(1 << 20), b""):
                    if len(head) < 512:
                        head += chunk[:512 - len(head)]
                    f.write(chunk)
                    h.update(chunk)
                    n += len(chunk)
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


# ---------------------------------------------------------------- plan
class Job:
    def __init__(self, action: str, drive_id: str, row: dict | None, prev: dict | None, reason: str = ""):
        self.action, self.drive_id, self.row, self.prev, self.reason = action, drive_id, row, prev, reason

    @property
    def path(self) -> str:
        return (self.row or {}).get("drive_path") or (self.prev or {}).get("drive_path") or self.drive_id


def tags_for(row: dict, cfg: dict) -> dict:
    t = {"title": row.get("title"), "artist": cfg["artist"], "album": project.album(row, cfg["album_format"]),
         "track": None if row.get("part_number") is None else str(row["part_number"]),
         "date": row.get("recorded_date"), "language": row.get("language"), "comment": row.get("drive_url")}
    return {k: v for k, v in t.items() if v not in (None, "")}


def plan(rows: list[dict], manifest: dict, cfg: dict, a) -> tuple[list[Job], Counter]:
    files = manifest["files"]
    by_id = {r["drive_id"]: r for r in rows}
    jobs, counts = [], Counter()

    def add(action, did, row, prev, reason=""):
        counts[action] += 1
        if action not in ("noop", "kept_deleted", "skipped_unchanged", "excluded"):
            jobs.append(Job(action, did, row, prev, reason))

    for r in rows:
        did, m = r["drive_id"], files.get(r["drive_id"])
        uploaded = bool(m) and m["status"] == "uploaded"
        if r.get("excluded"):
            if uploaded:
                add("delete_excluded", did, r, m, "excluded in overrides.json")
            elif m:
                add("drop", did, r, m, "excluded in overrides.json")
            else:
                add("excluded", did, r, m)
            continue
        if not r.get("r2_audio_key"):
            if uploaded:
                add("delete_not_audio", did, r, m, "catalog no longer treats it as audio")
            elif m:
                add("drop", did, r, m, "catalog no longer treats it as audio")
            continue
        if m is None:
            add("new", did, r, m)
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
        if changed:
            add("changed", did, r, m, "; ".join(changed))
        elif m.get("normalizer_version") != na.VERSION:
            add("reencode", did, r, m, f"normalizer {m.get('normalizer_version')} -> {na.VERSION}")
        elif m["status"] == "skipped":
            add("skipped_unchanged", did, r, m)
        elif m.get("missing_since") or m["r2_audio_key"] != r["r2_audio_key"] \
                or m.get("tags_sha256") != sha_json(tags_for(r, cfg)):
            moved = m["r2_audio_key"] != r["r2_audio_key"]
            retag = m.get("tags_sha256") != sha_json(tags_for(r, cfg))
            if moved or retag:
                add("move" if not retag else ("move_retag" if moved else "retag"), did, r, m,
                    f"{m['r2_audio_key']} -> {r['r2_audio_key']}" if moved else "catalog tags changed")
            else:
                add("reappeared", did, r, m, f"back in Drive (missing since {m['missing_since']})")
        else:
            add("noop", did, r, m)

    for did, m in files.items():
        if did in by_id:
            continue
        if m["status"] != "uploaded":
            add("drop", did, None, m, "no longer in Drive")
        elif a.prune:
            add("delete_pruned", did, None, m, "no longer in Drive (--prune)")
        else:
            add("kept_deleted", did, None, m)
    return jobs, counts


# ---------------------------------------------------------------- sync
class Sync:
    def __init__(self, pdir: Path, cfg: dict, a):
        self.pdir, self.cfg, self.a = pdir, cfg, a
        self.prefix = cfg["r2_prefix"]
        self.manifest_key = self.prefix + "catalog/manifest.json"
        self.lock_key = self.prefix + "catalog/sync.lock"
        self.r2: R2 | None = None
        self.mlock = threading.Lock()
        self.key_locks: dict[str, threading.Lock] = {}
        self.key_locks_guard = threading.Lock()
        self.stop = threading.Event()
        self.stats = Counter()
        self.failures: list[tuple[str, str, str]] = []
        self.unsaved = 0
        self.last_save = time.time()
        self.lock_token = f"{os.uname().nodename}:{os.getpid()}:{time.time()}"

    # ---- manifest
    def load_manifest(self) -> dict:
        empty = {"schema": MANIFEST_SCHEMA, "project": self.cfg["name"], "r2_prefix": self.prefix, "files": {}}
        if self.r2 is None:
            return empty
        raw = self.r2.get_bytes(self.manifest_key)
        if raw is None:
            log(f"no manifest at {self.manifest_key}: starting empty")
            return empty
        m = json.loads(raw)  # a corrupt manifest must stop the run, never be overwritten
        if m.get("schema") != MANIFEST_SCHEMA or m.get("r2_prefix") != self.prefix:
            raise SystemExit(f"manifest {self.manifest_key}: unexpected schema/prefix; refusing to continue")
        return m

    def save_manifest(self, force: bool = False) -> None:
        if self.a.dry_run:
            return
        with self.mlock:
            if not force and self.unsaved < SAVE_EVERY_FILES and time.time() - self.last_save < SAVE_EVERY_S:
                return
            self.manifest["updated_at"] = now()
            self.manifest["normalizer_version"] = na.VERSION
            data = json.dumps(self.manifest, ensure_ascii=False, indent=1, sort_keys=True).encode()
            self.unsaved = 0
            self.last_save = time.time()
        # one PUT replaces the object atomically: readers see the old or the new manifest, never half
        self.r2.put_bytes(self.manifest_key, data, "application/json; charset=utf-8", "no-cache")

    def record(self, did: str, entry: dict | None, superseding_key: str | None = None) -> None:
        with self.mlock:
            files = self.manifest["files"]
            if entry is None:
                files.pop(did, None)
            else:
                files[did] = entry
            if superseding_key:
                # an entry for a file gone from Drive that pointed at this key now points at someone else's object
                for odid, e in list(files.items()):
                    if odid != did and e.get("r2_audio_key") == superseding_key and odid not in self.catalog_ids:
                        log(f"  manifest: dropped {odid} (gone from Drive; its key now holds {did})")
                        files.pop(odid)
            self.unsaved += 1
        self.save_manifest()

    # ---- run lock in R2, so two people cannot sync one project at once
    def acquire_lock(self) -> None:
        body = lambda: json.dumps({"token": self.lock_token, "heartbeat": time.time(), "at": now()}).encode()  # noqa: E731
        try:
            self.r2.put_bytes(self.lock_key, body(), "application/json", "no-cache", if_none_match=True)
        except self.r2.ClientError as e:
            if self.r2._code(e) not in ("412", "PreconditionFailed"):
                raise
            cur = json.loads(self.r2.get_bytes(self.lock_key) or b"{}")
            age = time.time() - cur.get("heartbeat", 0)
            if age < LOCK_STALE_S:
                raise SystemExit(f"another sync of {self.cfg['name']} is running (lock {self.lock_key}, "
                                 f"heartbeat {age:.0f} s ago). Wait for it, or delete the lock if that run is dead.")
            log(f"taking over a stale lock (heartbeat {age / 60:.0f} min ago)")
            self.r2.put_bytes(self.lock_key, body(), "application/json", "no-cache")

        def beat():
            while not self.lock_released.wait(HEARTBEAT_S):
                try:
                    self.r2.put_bytes(self.lock_key, body(), "application/json", "no-cache")
                except Exception as e:  # noqa: BLE001
                    log(f"warning: lock heartbeat failed: {e}")
        self.lock_released = threading.Event()
        threading.Thread(target=beat, daemon=True).start()

    def release_lock(self) -> None:
        self.lock_released.set()
        cur = json.loads(self.r2.get_bytes(self.lock_key) or b"{}")
        if cur.get("token") == self.lock_token:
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

    def do_move(self, job: Job) -> dict:
        m, new_key = job.prev, job.row["r2_audio_key"]
        old_key = m["r2_audio_key"]
        with self.locked(old_key, new_key):
            self.verify_object(old_key, m)
            self.r2.copy(old_key, new_key)
            h = self.r2.head(new_key)
            if not h or owner(h) != m["drive_id"] or h["ContentLength"] != m["output"]["size_bytes"]:
                raise RuntimeError(f"copy to {new_key} did not verify")
        self.delete_owned(old_key, m["drive_id"])
        self.stats["objects_copied"] += 1
        return dict(m, r2_audio_key=new_key, drive_path=job.row["drive_path"], missing_since=None, synced_at=now())

    def do_retag(self, job: Job, tmp: Path) -> dict:
        m, row = job.prev, job.row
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
        if new_key != old_key:
            self.delete_owned(old_key, m["drive_id"])
        old_tag_warnings = set(na.build_tag(m.get("tags") or {})[2])
        warnings = [w for w in m.get("warnings") or [] if w not in old_tag_warnings] + res["warnings"]
        out_info = dict(m["output"], sha256=res["sha256"], size_bytes=res["size"])
        return dict(m, r2_audio_key=new_key, drive_path=row["drive_path"], tags=tags, tags_sha256=sha_json(tags),
                    output=out_info, warnings=warnings, missing_since=None, synced_at=now())

    def metadata(self, did: str, src_sha: str) -> dict:
        return {"drive-id": did, "source-sha256": src_sha, "normalizer-version": na.VERSION}

    # ---- the per-file work
    def run_job(self, job: Job) -> tuple[str, str]:
        """Returns (outcome, detail). Never raises for per-file problems."""
        tmp = Path(tempfile.mkdtemp(prefix="drive-sync-", dir=self.a.tmp_dir))
        try:
            return self._run_job(job, tmp)
        except Exception as e:  # noqa: BLE001  (one bad file must not stop the run)
            return self.fail(job, f"{type(e).__name__}: {e}")
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def fail(self, job: Job, err: str) -> tuple[str, str]:
        m = job.prev
        if m and m["status"] == "uploaded":
            # keep what is in R2 (still a correct copy of the old source); the job is retried next run
            entry = dict(m, last_error=err, last_error_at=now())
        else:
            entry = {"drive_id": job.drive_id, "drive_path": job.path, "status": "failed", "ok": False,
                     "r2_audio_key": None, "warnings": [], "last_error": err, "last_error_at": now(),
                     "attempts": (m or {}).get("attempts", 0) + 1,
                     "source": {"size_bytes": (job.row or {}).get("size_bytes"),
                                "drive_modified": (job.row or {}).get("drive_modified")}}
        self.record(job.drive_id, entry)
        self.failures.append((job.drive_id, job.path, err))
        return "failed", err

    def _run_job(self, job: Job, tmp: Path) -> tuple[str, str]:
        act, m, row = job.action, job.prev, job.row
        if act in ("delete_excluded", "delete_not_audio", "delete_pruned"):
            gone = self.delete_owned(m["r2_audio_key"], job.drive_id)
            self.record(job.drive_id, None)
            return "deleted", f"{m['r2_audio_key']} ({'deleted' if gone else 'was not there'}; {job.reason})"
        if act == "drop":
            self.record(job.drive_id, None)
            return "dropped", job.reason
        if act in ("move", "move_retag", "retag", "reappeared"):
            try:
                entry = self.do_move(job) if act == "move" else (
                    self.do_retag(job, tmp) if act != "reappeared" else dict(m, missing_since=None))
            except Fallback as e:
                log(f"  {job.path}: {e}; re-encoding from Drive instead")
                return self.encode(Job("reencode", job.drive_id, row, m, str(e)), tmp)
            self.record(job.drive_id, entry, superseding_key=entry["r2_audio_key"])
            return act, job.reason
        return self.encode(job, tmp)

    def encode(self, job: Job, tmp: Path) -> tuple[str, str]:
        row, m, did = job.row, job.prev, job.drive_id
        if not row.get("size_bytes"):
            return self.fail(job, "catalog has no size for this file (size probe failed); not downloading")
        src = tmp / "source.bin"   # fixed name: nothing from Drive decides a local path
        t0 = time.time()
        sha, n = download(did, src, row["size_bytes"])
        self.stats["bytes_downloaded"] += n
        src_info = {"size_bytes": n, "drive_modified": row.get("drive_modified"), "sha256": sha}

        # Same bytes as before (Drive date changed on a rename, say): no re-encode needed.
        if m and m.get("normalizer_version") == na.VERSION and (m.get("source") or {}).get("sha256") == sha \
                and m["status"] in ("uploaded", "skipped") and job.action == "changed":
            src.unlink()
            if m["status"] == "skipped":
                self.record(did, dict(m, source=dict(m["source"], **src_info), drive_path=row["drive_path"]))
                return "unchanged_source", "same bytes; still not audio"
            moved = m["r2_audio_key"] != row["r2_audio_key"]
            retag = m.get("tags_sha256") != sha_json(tags_for(row, self.cfg))
            try:
                if retag:
                    entry = self.do_retag(Job("retag", did, row, m), tmp)
                elif moved:
                    entry = self.do_move(Job("move", did, row, m))
                else:
                    entry = dict(m, missing_since=None)
                entry["source"] = dict(entry["source"], **src_info)
                self.record(did, entry, superseding_key=entry["r2_audio_key"])
                return "unchanged_source", "same bytes" + (", moved" if moved else "") + (", retagged" if retag else "")
            except Fallback as e:
                log(f"  {job.path}: {e}; re-encoding")
                download(did, src, row["size_bytes"])

        tags = tags_for(row, self.cfg)
        out = tmp / "out.mp3"
        res, err = None, None
        for attempt in (1, 2):
            try:
                res = na.normalize(src, out, tags)
                break
            except na.NormalizeError as e:
                r = e.result or {}
                sp = r.get("source") or {}
                if sp and sp.get("is_audio") is False:
                    entry = {"drive_id": did, "drive_path": row["drive_path"], "status": "skipped", "ok": False,
                             "r2_audio_key": None, "skip_reason": str(e), "warnings": [f"skipped: {e}"],
                             "source": dict(src_info, format=sp.get("sniffed_format")),
                             "normalizer_version": na.VERSION, "synced_at": now()}
                    if m and m["status"] == "uploaded":
                        self.delete_owned(m["r2_audio_key"], did)
                    self.record(did, entry)
                    return "skipped", str(e)
                err = f"NormalizeError: {e}"
                log(f"  {job.path}: {err} (attempt {attempt})")
        if res is None:
            return self.fail(job, err)

        sp, op, p = res["source"], res["output"], res["params"]
        key = row["r2_audio_key"]
        with self.locked(key, (m or {}).get("r2_audio_key")):
            self.r2.put_file(key, out, self.metadata(did, sha))
        self.stats["bytes_uploaded"] += out.stat().st_size
        self.stats["audio_seconds_encoded"] += sp.get("duration_decoded") or 0
        if m and m["status"] == "uploaded" and m["r2_audio_key"] != key:
            self.delete_owned(m["r2_audio_key"], did)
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
        self.record(did, entry, superseding_key=key)
        return job.action, (f"{n / 1e6:.1f} MB -> {out.stat().st_size / 1e6:.1f} MB, "
                            f"{(sp.get('duration_decoded') or 0) / 60:.1f} min audio, {time.time() - t0:.0f} s"
                            + ("" if res["ok"] else ", ok=false") + (f", {len(res['warnings'])} warning(s)"
                                                                      if res["warnings"] else ""))

    # ---- driver
    def execute(self, jobs: list[Job], deadline: float | None) -> Counter:
        done = Counter()
        light = [j for j in jobs if j.action not in HEAVY]
        heavy = [j for j in jobs if j.action in HEAVY]
        queue = light + heavy   # cheap R2-side changes first, so keys are free before new uploads land
        total = len(queue)
        i = 0
        with ThreadPoolExecutor(self.a.jobs) as ex:
            running = {}
            while queue or running:
                while queue and len(running) < self.a.jobs and not self.stop.is_set():
                    if deadline and time.time() > deadline:
                        log(f"--max-hours reached: not starting the remaining {len(queue)} job(s)")
                        self.stop.set()
                        self.stats["stopped_early"] = 1
                        break
                    j = queue.pop(0)
                    running[ex.submit(self.run_job, j)] = j
                if self.stop.is_set() and queue:
                    self.stats["not_started"] = len(queue)
                    queue = []
                if not running:
                    break
                fin, _ = wait(running, timeout=30, return_when=FIRST_COMPLETED)
                for f in fin:
                    j = running.pop(f)
                    outcome, detail = f.result()
                    done[outcome] += 1
                    i += 1
                    log(f"[{i}/{total}] {outcome:<16} {j.path}  {detail}")
        return done

    def write_local(self) -> None:
        rows = []
        for did, e in sorted(self.manifest["files"].items(), key=lambda kv: kv[1].get("drive_path") or kv[0]):
            s, o, p = e.get("source") or {}, e.get("output") or {}, e.get("params") or {}
            rows.append({
                "drive_id": did, "drive_path": e.get("drive_path"), "status": e["status"],
                "r2_audio_key": e.get("r2_audio_key"), "ok": e.get("ok"), "warnings": e.get("warnings") or [],
                "skip_reason": e.get("skip_reason"), "last_error": e.get("last_error"),
                "missing_since": e.get("missing_since"),
                "source_format": s.get("format"), "source_codec": s.get("codec"),
                "source_sample_rate": s.get("sample_rate"), "source_channels": s.get("channels"),
                "source_bit_rate": s.get("bit_rate"), "source_duration_s": s.get("duration_s"),
                "source_size_bytes": s.get("size_bytes"), "source_sha256": s.get("sha256"),
                "source_loudness_I": s.get("loudness_I"), "source_true_peak": s.get("true_peak"),
                "output_duration_s": o.get("duration_s"), "output_size_bytes": o.get("size_bytes"),
                "output_sha256": o.get("sha256"), "output_loudness_I": o.get("loudness_I"),
                "output_true_peak": o.get("true_peak"), "channel_strategy": p.get("channel_strategy"),
                "loudness_mode": p.get("loudness_mode"), "correction_pass": p.get("correction_pass"),
                "normalizer_version": e.get("normalizer_version"), "synced_at": e.get("synced_at"),
            })
        d = self.pdir / "data" / "audio"
        d.mkdir(parents=True, exist_ok=True)
        (d / "files.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        with (d / "files.csv").open("w", encoding="utf-8-sig", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=FILES_COLS, lineterminator="\n")
            w.writeheader()
            for r in rows:
                w.writerow({k: ("; ".join(v) if isinstance(v, list) else ("" if v is None else
                            ("yes" if v is True else "no" if v is False else v))) for k, v in r.items()})

    def upload_catalog(self) -> None:
        for name in ("files.json", "series.json"):
            data = (self.pdir / "data" / "catalog" / name).read_bytes()
            self.r2.put_bytes(self.prefix + "catalog/" + name, data, "application/json; charset=utf-8",
                              CATALOG_CACHE_CONTROL)

    def append_log(self, row: dict) -> None:
        p = self.pdir / "data" / "audio" / "sync_log.csv"
        new = not p.exists()
        with p.open("a", encoding="utf-8-sig" if new else "utf-8", newline="") as fh:
            w = csv.DictWriter(fh, fieldnames=SYNC_LOG_COLS, lineterminator="\n")
            if new:
                w.writeheader()
            w.writerow(row)


def run_step(args: list[str]) -> None:
    log("$ " + " ".join(Path(args[0]).name if i == 0 else x for i, x in enumerate(args)))
    subprocess.run([sys.executable] + args, check=True)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    project.add_project_arg(ap)
    ap.add_argument("--dry-run", action="store_true", help="crawl and plan only; no R2 writes, no local audio files")
    ap.add_argument("--limit", type=int, help="do at most N jobs (after planning, in plan order)")
    ap.add_argument("--only", help="comma-separated drive_ids; plan and act on these only")
    ap.add_argument("--jobs", type=int, default=4, help="files processed in parallel (default 4)")
    ap.add_argument("--max-hours", type=float, help="stop starting new jobs after H hours; in-flight jobs finish")
    ap.add_argument("--prune", action="store_true",
                    help="delete R2 objects of files that disappeared from Drive (default: keep them)")
    ap.add_argument("--no-crawl", action="store_true", help="reuse raw/ (skip crawl + size probe); still rebuild")
    ap.add_argument("--no-build", action="store_true", help="use data/catalog/ as it is (skip step 1 entirely)")
    ap.add_argument("--verify", action="store_true", help="HEAD every uploaded object; re-encode missing/wrong ones")
    ap.add_argument("--tmp-dir", help="where per-file temp dirs go (default: system temp)")
    ap.add_argument("--show", type=int, default=25, help="planned jobs to list per action (default 25)")
    a = ap.parse_args(argv)
    os.environ.setdefault("AWS_DEFAULT_REGION", "auto")
    t_start = time.time()
    started = now()
    deadline = t_start + a.max_hours * 3600 if a.max_hours else None
    pdir = project.project_dir(a.project)
    cfg = project.load_config(pdir)
    s = Sync(pdir, cfg, a)

    def on_signal(signum, _frame):
        if s.stop.is_set():
            raise KeyboardInterrupt
        log(f"signal {signum}: finishing in-flight files, then saving the manifest (again to abort now)")
        s.stop.set()
        s.stats["stopped_early"] = 1
    signal.signal(signal.SIGINT, on_signal)
    signal.signal(signal.SIGTERM, on_signal)

    # 1. crawl -> probe sizes -> catalog (+ overrides) -> TODO.md
    proj = ["--project", str(pdir)]
    if not a.no_build:
        if not a.no_crawl:
            run_step([str(HERE / "crawl_drive.py")] + proj)
            run_step([str(HERE / "probe_sizes.py")] + proj)
        run_step([str(pdir / "scripts" / "build_catalog.py")])
        run_step([str(HERE / "build_todo.py")] + proj)
    rows = json.loads((pdir / "data" / "catalog" / "files.json").read_text(encoding="utf-8"))
    bad = [r["r2_audio_key"] for r in rows if r.get("r2_audio_key")
           and not r["r2_audio_key"].startswith(cfg["r2_prefix"] + "audio/")]
    if bad:
        raise SystemExit(f"catalog keys outside {cfg['r2_prefix']}audio/: {bad[:3]}")
    s.catalog_ids = {r["drive_id"] for r in rows}

    # 2. manifest
    try:
        s.r2 = R2(cfg["r2_bucket"], cfg["r2_prefix"], read_only=a.dry_run)
    except SystemExit as e:
        if not a.dry_run:
            raise
        log(f"{e}; dry run continues as if R2 were empty")
    if s.r2 and not a.dry_run:
        s.acquire_lock()
    try:
        s.manifest = s.load_manifest()
        before = len(s.manifest["files"])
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
        jobs, counts = plan(prow, pman, cfg, a)
        jobs.sort(key=lambda j: (j.action in HEAVY, 0))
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
        if a.limit is not None:
            jobs = jobs[:a.limit]
        if a.dry_run:
            log("dry run: nothing written to R2")
            return 0

        # 4-5. work, saving the manifest as it goes
        done = s.execute(jobs, deadline)
        s.save_manifest(force=True)
        s.write_local()
        run_step([str(HERE / "build_todo.py")] + proj)   # audio warnings feed the review queue
        s.upload_catalog()
    finally:
        if s.r2 and not a.dry_run:
            try:
                s.save_manifest(force=True)
            finally:
                s.release_lock()

    # 6. summary + log
    st = s.stats
    summary = {
        "started_at": started, "finished_at": now(), "elapsed_s": round(time.time() - t_start),
        "args": " ".join(sys.argv[1:] if argv is None else argv), "normalizer_version": na.VERSION,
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
    return 1 if s.failures else 0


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
    """Note when an uploaded file was first seen missing from Drive (kept unless --prune)."""
    if a.dry_run or a.only:
        return
    ids = {r["drive_id"] for r in rows}
    with s.mlock:
        for did, e in s.manifest["files"].items():
            if did not in ids and e["status"] == "uploaded" and not e.get("missing_since"):
                e["missing_since"] = now()


if __name__ == "__main__":
    sys.exit(main())
