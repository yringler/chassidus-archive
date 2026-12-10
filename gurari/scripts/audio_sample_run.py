#!/usr/bin/env python3
"""Survey + normalization test run over a hand-picked sample of Drive files.

Produced data/audio/source_probe_sample.json and data/audio/normalize_sample.json.
The synthetic tests are copies of one sample MP3 with bytes garbled or cut out, plus fake
(HTML, empty, playlist) files, made by hand in a scratch directory.

    audio_sample_run.py WORKDIR [--jobs 4] [--skip-download] [--only probe|normalize]

WORKDIR receives the downloaded files (untrusted, named <drive_id>.bin) and the
normalized outputs (WORKDIR/out/<drive_id>.mp3). Delete it afterwards. Files are
fetched without auth from drive.usercontent.google.com (confirm=t skips the
virus-scan page) and rejected if the body is HTML or the size differs from
raw/drive_sizes.json (a capture that is not committed; recapture as raw/README.md says). Both outputs are
single JSON files under the 256 KB data cap. The format is sniffed from content by normalize_audio,
never taken from the name or the served Content-Type.
"""
import argparse
import json
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
MONO = HERE.parent.parent  # monorepo root
sys.path.insert(0, str(MONO / "drive-sync" / "scripts"))  # normalize_audio lives in the shared tooling
import normalize_audio as na  # noqa: E402

URL = "https://drive.usercontent.google.com/download?id={}&export=download&confirm=t"

# (project, drive_id, why it was picked)
SAMPLE = [
    ("gurari", "1yPdJvVAk53Wa-V-WG2m2oy8P_tDZKkrZ", "named .mp3, served application/octet-stream, Drive PDF icon"),
    ("gurari", "1LEOTijB_ScBNTa4FrrAg9d1DYbrWmFFy", "smallest mp3; SoundRecord phone-app file; tanya folder; 'Mar 10' (current-year) date"),
    ("gurari", "1MQd7RLaNF-ba3lgsJY_BwPSXJFNJXvzb", "largest mp3; likkutei sichos project folder"),
    ("gurari", "1vBCnhjEqQSchnYomKfgmnLnP3zMHO8jg", "WAV (smallest); tars\"v nyack folder"),
    ("gurari", "1ZqikcG7cwBRpRPxO4z1kQ96ieoT_kFq7", "WAV (second)"),
    ("gurari", "1w4Fb1w_JiPwjj4vsmXo77F7HGfUpqhAW", "only file in shonos folder; 2020"),
    ("gurari", "1NrSAUMfR7cra6xCznNXwS7Oy2EdsBKXb", "yiddish anash folder; 2023"),
    ("gurari", "1HRr2DIY9kofxDHDVkQC0vUQ6wE3Wug5L", "heichal menachem monsey folder; audio/mp3 icon; 2020"),
    ("gurari", "1I8rNwQb4n3m0Upjm8ejtE8WKsjG0kjGB", "yiddish yeshiva folder; audio/mp3 icon; 2019 (oldest)"),
    ("gurari", "14yrR8bBTFUF_2gTxB9VML7xEfRv2x0Tj", "english anash iyun folder; audio/mp3 icon; 2023"),
    ("gurari", "19Hen098KkJXxOmzSthQZx2PdzAtCKXdr", "english anash girsa folder; audio/mp3 icon; 2019"),
    ("gurari", "1WT9eTlc_jJi6M1Xih8wEEdRa3XAqVl1k", "english yeshiva folder; 2020"),
    ("gurari", "1w7ArKwuxlzsc3a5dmLI7s-lczOK8DcMS", "gemara folder; 'Aug 13' date"),
    ("gurari", "1NjzL__mbls5n8qJLzfKdI_Dfwhq2zUN0", "tanya english folder; 2020"),
    ("gurari", "1dcxx-gFpiWOBIIvl-BkNVH5QRFo_mpMz", "newest (12/13/25)"),
    ("gurari", "1rmJL9pj2j5VM-WLsEh1kGMb0B3abOCan", "11/5/25; tanya english"),
    ("gurari", "16F3NCkQMv_dOOG3yy1h6f1xM2VE5RqyA", "'Mar 9' date; SoundRecord phone-app file"),
    ("baras", "1lKmHaqn4aGTAPS2swcZW56dMjzUzX6aw", ".amr, served application/octet-stream"),
    ("baras", "1W7GVERcQngHyIewDLP7fz9a0Z8Oe0mNk", ".WAV farbrengen 'secretly recorded' (smallest of 3)"),
    ("baras", "1nJp4M7d5f2OeXQieCxD0TmI9hE8P0UsH", "m4a with NO extension in name"),
    ("baras", "1qTOXYwHNpphL4LZ7RGqFxZZx-3hQHb0k", "m4a, 25 MB"),
    ("baras", "1AP4eIa0F1Pq2LDenkL06WKOv9WmUk_oP", "m4a, tiny (256 KB) notes clip"),
    ("baras", "1IV_LCgoTdb2qN2XqRC631RYwkMmbrzI-", "mp3 named '... Text based class' (no extension)"),
    ("baras", "1wE2s5VRDpOr0aKs_B-1dTi-KOTDBwOY_", "mp3 with no extension, small"),
    ("baras", "1Q_PSOpioAbongQ4dbZA2ExSNhKWmhjRP", "smallest .mp3 (MIC-2008 recorder file)"),
]


def load_meta():
    meta = {}
    for proj in sorted({p for p, _, _ in SAMPLE}):
        if not (MONO / proj / "raw/drive_tree.json").exists():
            sys.exit(f"{proj}/raw/drive_tree.json missing: recapture it first (see {proj}/raw/README.md)")
        tree = json.loads((MONO / proj / "raw/drive_tree.json").read_text())
        sizes = json.loads((MONO / proj / "raw/drive_sizes.json").read_text())
        items = tree["items"] if isinstance(tree, dict) else tree
        for it in items:
            if it.get("kind") == "file":
                meta[it["id"]] = dict(it, project=proj, drive_size=sizes.get(it["id"], {}).get("size"),
                                      served_content_type=sizes.get(it["id"], {}).get("content_type"))
    return meta


def download(fid, dest: Path, want_size):
    if dest.exists() and dest.stat().st_size == want_size:
        return
    tmp = dest.with_suffix(".part")
    with urllib.request.urlopen(URL.format(fid), timeout=600) as r, open(tmp, "wb") as f:
        ctype = r.headers.get("Content-Type", "")
        while True:
            b = r.read(1 << 20)
            if not b:
                break
            f.write(b)
    if ctype.startswith("text/html"):
        tmp.unlink()
        raise RuntimeError(f"{fid}: got HTML, not the file")
    if want_size and tmp.stat().st_size != want_size:
        raise RuntimeError(f"{fid}: size {tmp.stat().st_size} != {want_size}")
    tmp.rename(dest)


def drive_record(m, why):
    name = m["name"]
    ext = name.rsplit(".", 1)[1].lower() if "." in name and len(name.rsplit(".", 1)[1]) <= 4 else None
    return {"project": m["project"], "drive_id": m["id"], "name": name, "path": m["path"],
            "name_extension": ext, "icon_type": m.get("icon_type"),
            "served_content_type": m["served_content_type"], "drive_size": m["drive_size"],
            "drive_modified": m.get("drive_modified"), "why_sampled": why}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("workdir", type=Path)
    ap.add_argument("--jobs", type=int, default=4)
    ap.add_argument("--skip-download", action="store_true")
    ap.add_argument("--only", choices=["probe", "normalize"])
    ap.add_argument("--synthetic", type=Path, help="dir of hand-damaged test files to normalize too")
    a = ap.parse_args()
    meta = load_meta()
    wd = a.workdir
    (wd / "out").mkdir(parents=True, exist_ok=True)
    outdir = HERE.parent / "data/audio"
    outdir.mkdir(parents=True, exist_ok=True)

    if not a.skip_download:
        with ThreadPoolExecutor(6) as ex:
            list(ex.map(lambda s: download(s[1], wd / f"{s[1]}.bin", meta[s[1]]["drive_size"]), SAMPLE))

    if a.only in (None, "probe"):
        def do_probe(s):
            t = time.time()
            p = na.probe(wd / f"{s[1]}.bin")
            p["path"] = None  # local scratch path is meaningless; see drive.path
            return {"drive": drive_record(meta[s[1]], s[2]), "probe_seconds": round(time.time() - t, 2),
                    "probe": p}
        with ThreadPoolExecutor(a.jobs) as ex:
            recs = list(ex.map(do_probe, SAMPLE))
        (outdir / "source_probe_sample.json").write_text(json.dumps(
            {"generated_by": "scripts/audio_sample_run.py", "module": "drive-sync/scripts/normalize_audio.py",
             "tool_versions": na.tool_versions(), "files": recs}, ensure_ascii=False, indent=1) + "\n")
        print(f"probed {len(recs)} files", file=sys.stderr)

    if a.only in (None, "normalize"):
        def do_norm(s):
            m = meta[s[1]]
            folder = m["path"].rsplit("/", 2)
            tags = {"title": m["name"].rsplit(".", 1)[0] if "." in m["name"][-5:] else m["name"],
                    "album": folder[-2] if len(folder) >= 2 else "", "comment": f"drive:{m['id']}"}
            t = time.time()
            rec = {"drive": drive_record(m, s[2]), "tags_in": tags}
            try:
                r = na.normalize(wd / f"{s[1]}.bin", wd / "out" / f"{s[1]}.mp3", tags)
                rec["error"] = None
            except na.NormalizeError as e:
                r = e.result or {}
                rec["error"] = str(e)
            rec["seconds"] = round(time.time() - t, 2)
            rec.update(summarize(r))
            return rec
        t0 = time.time()
        with ThreadPoolExecutor(a.jobs) as ex:
            recs = list(ex.map(do_norm, SAMPLE))
        wall = time.time() - t0
        # determinism: re-run two files serially and compare hashes
        det = []
        for s in [x for x in SAMPLE if x[1] in ("1LEOTijB_ScBNTa4FrrAg9d1DYbrWmFFy", "1HRr2DIY9kofxDHDVkQC0vUQ6wE3Wug5L",
                                               "1lKmHaqn4aGTAPS2swcZW56dMjzUzX6aw")]:
            first = next(r for r in recs if r["drive"]["drive_id"] == s[1])
            tags = first["tags_in"]
            t = time.time()
            try:
                r2 = na.normalize(wd / f"{s[1]}.bin", wd / "out" / f"{s[1]}.rerun.mp3", tags)
            except na.NormalizeError as e:
                r2 = e.result or {"output": {}, "source": {}}
            fsha = (first.get("output") or {}).get("sha256")
            rsha = (r2.get("output") or {}).get("sha256")
            det.append({"drive_id": s[1], "first_sha256": fsha, "rerun_sha256": rsha,
                        "identical": bool(fsha) and fsha == rsha,
                        "serial_seconds": round(time.time() - t, 2),
                        "audio_seconds": (r2.get("source") or {}).get("duration_decoded")})
        synth = []
        if a.synthetic:
            for f in sorted(a.synthetic.iterdir()):
                if f.suffix != ".mp3" or ".out" in f.name:
                    continue
                t = time.time()
                rec = {"file": f.name, "size": f.stat().st_size}
                try:
                    r = na.normalize(f, a.synthetic / f"{f.stem}.out.mp3", {"title": f.stem})
                    rec["error"] = None
                except na.NormalizeError as e:
                    r = e.result or {}
                    rec["error"] = str(e)
                rec["seconds"] = round(time.time() - t, 2)
                rec.update(summarize(r))
                synth.append(rec)
        hours = sum((r.get("source") or {}).get("duration_decoded") or 0 for r in recs) / 3600
        cpu = sum(r["seconds"] for r in recs if r.get("source", {}).get("duration_decoded"))
        timing = {"jobs": a.jobs, "wall_seconds": round(wall, 1), "audio_hours": round(hours, 3),
                  "wall_seconds_per_audio_hour": round(wall / hours, 1) if hours else None,
                  "sum_per_file_seconds": round(cpu, 1),
                  "per_file_seconds_per_audio_hour": round(cpu / hours, 1) if hours else None}
        (outdir / "normalize_sample.json").write_text(json.dumps(
            {"generated_by": "scripts/audio_sample_run.py", "target": na.TARGET,
             "tool_versions": na.tool_versions(), "timing": timing, "determinism": det, "files": recs,
             "synthetic_tests": synth},
            ensure_ascii=False, indent=1) + "\n")
        print(json.dumps({"timing": timing, "determinism": det}, indent=1))


def summarize(r):
    def s(p):
        if not p:
            return None
        keep = ("sniffed_format", "is_audio", "codec", "sample_rate", "channels", "bit_rate", "bitrate_mode",
                "duration_declared", "duration_decoded", "lost_audio_estimate_s", "loudness", "peak_dbfs",
                "silence", "issues", "size", "sha256", "clipped_samples", "background_lufs_p10", "snr_estimate_db")
        d = {k: p.get(k) for k in keep if k in p}
        d["decode_error_count"] = (p.get("decode_errors") or {}).get("count")
        if p.get("channels_analysis"):
            d["channel_classification"] = p["channels_analysis"].get("classification")
        return d
    return {"ok": r.get("ok", False), "warnings": r.get("warnings", []), "params": r.get("params"),
            "verification": r.get("verification"), "source": s(r.get("source")), "output": s(r.get("output"))}


if __name__ == "__main__":
    main()
