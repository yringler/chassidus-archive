#!/usr/bin/env python3
"""Upload the Telegram recordings that are not already in the archive to R2, as normalized MP3s.

    py mgourarie/scripts/upload.py --source <telegram-downloads/mgourarie> --dry-run
    py mgourarie/scripts/upload.py --source <telegram-downloads/mgourarie> [--jobs 4] [--only 57,128]

Reuses drive-sync's pieces rather than its Drive sync (this source is a local folder, not a Drive):
  normalize_audio.normalize()   the archive's encoder (96 kbps mono MP3, -18 LUFS, ID3v2.3; VERSION recorded)
  sync.tags_for()               the archive's tags (title, artist, album, track, date, language, comment);
                                the comment is the t.me link, the way gurari's is the Drive link
  sync.R2                       the boto3 wrapper with the prefix guard: it refuses any key outside `mgourarie/`
  project.album / public_url    album template and public URL
It deletes nothing unless --prune-matched is given (see Uploader.prune_matched): then, and only then, it removes
an upload whose message the crosswalk has since matched to a recording already in the archive.

Plan per catalog row with an r2_audio_key (data/catalog/files/: messages not already in the archive):
  noop     the R2 manifest has it uploaded from the same source sha256, normalizer VERSION and tags, and a HEAD
           of the key shows this source and the recorded size
  retag    same source and VERSION, other tags: download the MP3, swap the tag (normalize_audio.retag), upload
  new      anything else: normalize the original and upload
State lives in R2 at mgourarie/catalog/manifest.json (drive-sync's manifest schema, keyed by source_id), saved
after every 5 files and at the end, so a killed run resumes where it stopped. Every real run then writes
data/audio/files/ (sharded JSONL) and appends data/audio/sync_log.csv, and puts the catalog in R2 as
mgourarie/catalog/files.json and series.json.

Credentials come only from the environment (AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, R2_ENDPOINT).
The originals are untrusted: each is copied into a fresh temp folder under a fixed name and handed to normalize(),
which sniffs the format and gives ffmpeg an explicit demuxer and the file protocol only.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import shutil
import sys
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

PROJ = Path(__file__).resolve().parents[1]
MONO = PROJ.parent
sys.path.insert(0, str(MONO / "drive-sync" / "scripts"))
import normalize_audio as na  # noqa: E402
import project  # noqa: E402
import sync as ds  # noqa: E402
import tables  # noqa: E402

BUILT_BY = "mgourarie/scripts/upload.py"
AUDIO_COLS = ["source_id", "layout_path", "status", "r2_audio_key", "public_url", "ok", "warnings", "last_error",
              "source_format", "source_codec", "source_sample_rate", "source_channels", "source_bit_rate",
              "source_duration_s", "source_size_bytes", "source_sha256", "source_loudness_I", "source_true_peak",
              "output_duration_s", "output_size_bytes", "output_sha256", "output_loudness_I", "output_true_peak",
              "channel_strategy", "loudness_mode", "correction_pass", "normalizer_version", "synced_at"]
LOG_COLS = ["started_at", "finished_at", "elapsed_s", "args", "normalizer_version", "catalog_to_upload",
            "manifest_before", "manifest_after", "planned", "done", "failed", "bytes_uploaded", "audio_hours_encoded"]


def now() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for c in iter(lambda: f.read(1 << 22), b""):
            h.update(c)
    return h.hexdigest()


def tags_of(row: dict, cfg: dict) -> dict:
    # the comment is the t.me link (gurari's is the Drive link); the artist is the row's speaker
    return ds.tags_for({**row, "drive_url": row["source_url"]}, {**cfg, "artist": row["artist"] or cfg["artist"]})


class Uploader:
    def __init__(self, cfg, rows, src_root: Path, dry: bool, jobs: int):
        self.cfg, self.rows, self.src_root, self.dry, self.jobs = cfg, rows, src_root, dry, jobs
        self.prefix = cfg["r2_prefix"]
        self.mkey = self.prefix + "catalog/manifest.json"
        self.r2 = None
        if not dry or all(ds.os.environ.get(v) for v in ("AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "R2_ENDPOINT")):
            self.r2 = ds.R2(cfg["r2_bucket"], self.prefix, read_only=dry)
        self.manifest = self.load_manifest()
        self.lock = threading.Lock()
        self.since_save = 0
        self.stats = {"bytes_uploaded": 0, "audio_seconds": 0.0}

    def load_manifest(self) -> dict:
        empty = {"schema": 1, "project": self.cfg["name"], "r2_prefix": self.prefix, "source": "telegram",
                 "normalizer_version": na.VERSION, "files": {}}
        if not self.r2:
            return empty
        b = self.r2.get_bytes(self.mkey)
        if b is None:
            return empty
        return json.loads(b.decode("utf-8"))   # unparseable -> raise: never overwrite a manifest we cannot read

    def save_manifest(self) -> None:
        if self.dry:
            return
        with self.lock:
            self.manifest["updated_at"] = now()
            self.manifest["normalizer_version"] = na.VERSION
            data = json.dumps(self.manifest, ensure_ascii=False, indent=1, sort_keys=True).encode("utf-8")
        self.r2.put_bytes(self.mkey, data, "application/json", "no-cache")

    def plan(self, row: dict) -> str:
        m = self.manifest["files"].get(row["source_id"])
        if not m or m.get("status") != "uploaded" or m.get("r2_audio_key") != row["r2_audio_key"]:
            return "new"
        if (m.get("source") or {}).get("sha256") != row["sha256"] or m.get("normalizer_version") != na.VERSION:
            return "new"
        if m.get("tags_sha256") != ds.sha_json(tags_of(row, self.cfg)):
            return "retag"
        return "noop"

    def verify_head(self, row: dict) -> bool:
        m = self.manifest["files"][row["source_id"]]
        h = self.r2.head(row["r2_audio_key"])
        md = (h or {}).get("Metadata") or {}
        return bool(h) and h["ContentLength"] == m["output"]["size_bytes"] and md.get("source-id") == row["source_id"]

    def metadata(self, row: dict, sha: str) -> dict:
        return {"source-id": row["source_id"], "source-sha256": sha, "normalizer-version": na.VERSION}

    def run_one(self, row: dict, action: str) -> tuple[str, str]:
        t0 = time.time()
        sid, key = row["source_id"], row["r2_audio_key"]
        tags = tags_of(row, self.cfg)
        with tempfile.TemporaryDirectory(prefix="mgourarie-") as td:
            tmp = Path(td)
            if action == "retag":
                m = self.manifest["files"][sid]
                cur = tmp / "cur.mp3"
                self.r2.download(key, cur)
                if sha256_file(cur) != m["output"]["sha256"]:
                    action = "new"     # the object is not what the manifest says: re-encode
                else:
                    res = na.retag(cur, tmp / "out.mp3", tags)
                    self.r2.put_file(key, tmp / "out.mp3", self.metadata(row, row["sha256"]))
                    entry = dict(m, tags=tags, tags_sha256=ds.sha_json(tags), synced_at=now(),
                                 output=dict(m["output"], sha256=res["sha256"], size_bytes=res["size"]))
                    self.record(sid, entry)
                    return "retag", "retagged"
            src = tmp / "source.bin"
            shutil.copyfile(self.src_root / row["_file"], src)
            sha = sha256_file(src)
            if sha != row["sha256"] or src.stat().st_size != row["size_bytes"]:
                raise RuntimeError(f"source differs from the catalog (sha256 {sha[:12]}…, {src.stat().st_size} bytes)")
            res = na.normalize(src, tmp / "out.mp3", tags)
            sp, op, p = res["source"], res["output"], res["params"]
            self.r2.put_file(key, tmp / "out.mp3", self.metadata(row, sha))
            out_size = (tmp / "out.mp3").stat().st_size
        loud_s, loud_o, tv = sp.get("loudness") or {}, op.get("loudness") or {}, res["tool_versions"]
        entry = {
            "source_id": sid, "layout_path": row["layout_path"], "status": "uploaded", "r2_audio_key": key,
            "ok": res["ok"], "warnings": res["warnings"],
            "source": {"size_bytes": row["size_bytes"], "sha256": sha, "format": sp.get("sniffed_format"),
                       "codec": sp.get("codec"), "sample_rate": sp.get("sample_rate"), "channels": sp.get("channels"),
                       "bit_rate": sp.get("bit_rate"), "duration_s": sp.get("duration_decoded"),
                       "loudness_I": loud_s.get("I"), "true_peak": loud_s.get("TP"), "issues": sp.get("issues")},
            "output": {"sha256": op.get("sha256"), "size_bytes": op.get("size"), "duration_s": op.get("duration_decoded"),
                       "loudness_I": loud_o.get("I"), "true_peak": loud_o.get("TP"), "loudness_range": loud_o.get("LRA")},
            "params": {k: p.get(k) for k in ("bitrate_kbps", "channels", "sample_rate", "channel_strategy", "loudness_mode",
                                              "linear_gain_db", "loudnorm_offset", "correction_pass",
                                              "output_full_scale_samples")},
            "tags": tags, "tags_sha256": ds.sha_json(tags), "normalizer_version": na.VERSION,
            "tools": {"ffmpeg": (tv.get("ffmpeg") or "").split(" Copyright")[0], "mp3lame": tv.get("mp3lame"),
                      "soxr": tv.get("soxr")},
            "seconds": round(time.time() - t0, 1), "synced_at": now(),
        }
        with self.lock:
            self.stats["bytes_uploaded"] += out_size
            self.stats["audio_seconds"] += sp.get("duration_decoded") or 0
        self.record(sid, entry)
        return "new", f"{row['size_bytes'] / 1e6:.1f} MB -> {out_size / 1e6:.1f} MB, {(sp.get('duration_decoded') or 0) / 60:.0f} min"

    def record(self, sid: str, entry: dict) -> None:
        with self.lock:
            self.manifest["files"][sid] = entry
            self.since_save += 1
            due = self.since_save >= 5
            if due:
                self.since_save = 0
        if due:
            self.save_manifest()

    def run(self, only=None) -> dict:
        todo = [r for r in self.rows if not only or r["message_id"] in only]
        plan = []
        for r in todo:
            a = self.plan(r)
            if a == "noop" and not self.dry and not self.verify_head(r):
                a = "new"
            plan.append((r, a))
        counts = {}
        for _, a in plan:
            counts[a] = counts.get(a, 0) + 1
        print("plan:", counts)
        for r, a in plan:
            if a != "noop":
                print(f"  {a:<6} {r['r2_audio_key']}  ({r['source_duration_s'] / 60:.0f} min, {r['size_bytes'] / 1e6:.1f} MB)")
        if self.dry:
            return {"planned": counts, "done": {}, "failed": []}
        done, failed = {}, []
        work = [(r, a) for r, a in plan if a != "noop"]
        with ThreadPoolExecutor(self.jobs) as ex:
            futs = {ex.submit(self.run_one, r, a): r for r, a in work}
            for i, f in enumerate(as_completed(futs), 1):
                r = futs[f]
                try:
                    out, detail = f.result()
                except Exception as e:      # recorded, retried next run
                    out, detail = "failed", f"{type(e).__name__}: {e}"
                    failed.append(r["source_id"])
                    with self.lock:
                        prev = self.manifest["files"].get(r["source_id"])
                        if not prev or prev.get("status") != "uploaded":
                            self.manifest["files"][r["source_id"]] = {"source_id": r["source_id"], "status": "failed",
                                                                      "layout_path": r["layout_path"], "r2_audio_key": None,
                                                                      "last_error": detail, "synced_at": now()}
                done[out] = done.get(out, 0) + 1
                print(f"[{i}/{len(work)}] {out:<6} {r['layout_path']}  {detail}", flush=True)
        self.save_manifest()
        return {"planned": counts, "done": done, "failed": failed}

    def prune_matched(self, catalog: list[dict]) -> list[str]:
        """Remove uploads that turned out to be in the archive already.

        An upload is removed only when its catalog row now has no r2_audio_key because the crosswalk matched it
        (same_as_gurari_drive_id or same_as_hm_item_id set), the key is under this project's prefix (the R2 wrapper
        refuses anything else), and a HEAD shows the object there is this message's (source-id metadata).
        The manifest entry stays, as status `removed_matched`, so the history of what was once public is kept.
        """
        by_sid = {r["source_id"]: r for r in catalog}
        removed = []
        for sid, e in sorted(self.manifest["files"].items()):
            r = by_sid.get(sid)
            if e.get("status") != "uploaded" or not r or r.get("r2_audio_key"):
                continue
            match = r.get("same_as_gurari_drive_id") or r.get("same_as_hm_item_id")
            if not match:
                continue
            key = e["r2_audio_key"]
            print(f"  prune  {key}  (now matched: {match})")
            if self.dry:
                removed.append(sid)
                continue
            h = self.r2.head(key)
            if h is not None:
                if ((h.get("Metadata") or {}).get("source-id")) != sid:
                    print(f"    not deleting {key}: the object there is not {sid}")
                    continue
                self.r2.delete(key)
            self.manifest["files"][sid] = dict(e, status="removed_matched", removed_at=now(), removed_key=key,
                                               r2_audio_key=None, removed_reason=f"matched {match}")
            removed.append(sid)
        if removed and not self.dry:
            self.save_manifest()
        return removed

    def write_local(self) -> None:
        rows = []
        for sid, e in sorted(self.manifest["files"].items(), key=lambda kv: kv[1].get("layout_path") or kv[0]):
            s, o, p = e.get("source") or {}, e.get("output") or {}, e.get("params") or {}
            rows.append({
                "source_id": sid, "layout_path": e.get("layout_path"), "status": e["status"],
                "r2_audio_key": e.get("r2_audio_key"),
                "public_url": project.public_url(self.cfg, e.get("r2_audio_key")) if e["status"] == "uploaded" else "",
                "ok": e.get("ok"), "warnings": e.get("warnings") or [], "last_error": e.get("last_error"),
                "source_format": s.get("format"), "source_codec": s.get("codec"), "source_sample_rate": s.get("sample_rate"),
                "source_channels": s.get("channels"), "source_bit_rate": s.get("bit_rate"),
                "source_duration_s": s.get("duration_s"), "source_size_bytes": s.get("size_bytes"),
                "source_sha256": s.get("sha256"), "source_loudness_I": s.get("loudness_I"),
                "source_true_peak": s.get("true_peak"), "output_duration_s": o.get("duration_s"),
                "output_size_bytes": o.get("size_bytes"), "output_sha256": o.get("sha256"),
                "output_loudness_I": o.get("loudness_I"), "output_true_peak": o.get("true_peak"),
                "channel_strategy": p.get("channel_strategy"), "loudness_mode": p.get("loudness_mode"),
                "correction_pass": p.get("correction_pass"), "normalizer_version": e.get("normalizer_version"),
                "synced_at": e.get("synced_at"),
            })
        tables.write_table(PROJ / "data" / "audio" / "files", rows, "source_id", BUILT_BY, shard_rows=100)
        tables.write_csv(PROJ / "data" / "export" / "audio_files.csv", rows, AUDIO_COLS)

    def upload_catalog(self) -> None:
        files = tables.read_table(PROJ / "data" / "catalog" / "files")
        files.sort(key=lambda r: tables.natural_key(r["layout_path"] or str(r["message_id"])))
        up = {sid for sid, e in self.manifest["files"].items() if e.get("status") == "uploaded"}
        for r in files:
            r["public_url"] = project.public_url(self.cfg, r["r2_audio_key"]) if r["source_id"] in up else ""
        series = tables.read_table(PROJ / "data" / "catalog" / "series")
        series.sort(key=lambda r: tables.natural_key(r["layout_folder"]))
        for name, rows in (("files.json", files), ("series.json", series)):
            self.r2.put_bytes(self.prefix + "catalog/" + name, tables.as_json(rows), "application/json; charset=utf-8",
                              "public, max-age=300")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--source", required=True, help="the downloader's channel folder (manifest.json + media/)")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--jobs", type=int, default=4)
    ap.add_argument("--only", help="comma-separated message ids")
    ap.add_argument("--prune-matched", action="store_true",
                    help="also delete uploads whose message the crosswalk now matches to the archive (see prune_matched)")
    a = ap.parse_args()
    cfg = json.loads((PROJ / "sync.json").read_text(encoding="utf-8"))
    pre = cfg["r2_prefix"]
    assert pre == "mgourarie/", "this uploader only writes under mgourarie/"
    man = json.loads((PROJ / "raw" / "telegram_manifest.json").read_text(encoding="utf-8"))
    files_by_mid = {i["message_id"]: i["file"] for i in man["items"]}
    src_root = Path(a.source).resolve()
    catalog = tables.read_table(PROJ / "data" / "catalog" / "files")
    rows = [r for r in catalog if r["r2_audio_key"] and r["excluded"] != "yes"]
    for r in rows:
        assert r["r2_audio_key"].startswith(pre + "audio/"), r["r2_audio_key"]
        p = (src_root / files_by_mid[r["message_id"]]).resolve()
        assert src_root in p.parents, p
        r["_file"] = files_by_mid[r["message_id"]]
    rows.sort(key=lambda r: tables.natural_key(r["layout_path"]))
    only = {int(x) for x in a.only.split(",")} if a.only else None
    t0, started = time.time(), now()
    up = Uploader(cfg, rows, src_root, a.dry_run, a.jobs)
    before = len(up.manifest["files"])
    res = up.run(only)
    if a.prune_matched:
        pruned = up.prune_matched(catalog)
        print(f"{'would prune' if a.dry_run else 'pruned'}: {len(pruned)}")
        if pruned:
            res["done"]["pruned"] = len(pruned)
    if a.dry_run:
        print(f"dry run: {len(rows)} rows to upload in the catalog, {sum(r['source_duration_s'] for r in rows) / 3600:.1f} h of source audio")
        return
    up.write_local()
    up.upload_catalog()
    log = PROJ / "data" / "audio" / "sync_log.csv"
    new = not log.exists()
    with open(log, "a", encoding="utf-8-sig" if new else "utf-8", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=LOG_COLS, lineterminator="\n")
        if new:
            w.writeheader()
        w.writerow({"started_at": started, "finished_at": now(), "elapsed_s": round(time.time() - t0),
                    "args": " ".join(x for x in sys.argv[1:] if not x.startswith("--source") and x != a.source),
                    "normalizer_version": na.VERSION, "catalog_to_upload": len(rows), "manifest_before": before,
                    "manifest_after": len(up.manifest["files"]),
                    "planned": ";".join(f"{k}={v}" for k, v in sorted(res["planned"].items())),
                    "done": ";".join(f"{k}={v}" for k, v in sorted(res["done"].items())),
                    "failed": ";".join(res["failed"]), "bytes_uploaded": up.stats["bytes_uploaded"],
                    "audio_hours_encoded": round(up.stats["audio_seconds"] / 3600, 2)})
    print("done:", res["done"], "failed:", res["failed"])
    sys.exit(1 if res["failed"] else 0)


if __name__ == "__main__":
    main()
