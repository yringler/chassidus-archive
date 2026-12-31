"""The envelopes every copied source compares with, on this computer and in R2. Shared by sync.py (Drive files) and
ytchassidus/scripts/audio_pass.py (videos).

Local copy: drive-sync/work/envelopes/ (gitignored). R2 copy: <prefix>catalog/envelopes/<drive|yt>/<id>.npy of each
project. At the start of a run whatever R2 has and this computer does not is fetched, so a fresh clone needs no
audio to be downloaded again. The manifests say which envelope belongs to which bytes and which files are held copies.
"""
from __future__ import annotations

import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import audio_match
import project

WORK = Path(__file__).resolve().parents[1] / "work" / "envelopes"
TEACHER = {"alperowitz": 27, "klyne": 66, "greenwald": 10033, "kaplan": 59}    # one teacher's Drive: whom to listen to when a path names nobody
MANIFESTS = ("catalog/manifest.json", "catalog/youtube.json")


def copied_projects(root: Path = project.MONOREPO) -> list[dict]:
    out = []
    for p in sorted(root.glob("*/sync.json")):
        cfg = json.loads(p.read_text(encoding="utf-8"))
        if cfg.get("audio_mode") == "copy":
            out.append(cfg)
    return out


def recorded(manifest: dict, name: str) -> dict:
    """{item: (sha256, root)} of the files a manifest says were compared."""
    out = {}
    for i, e in (manifest.get("files") or {}).items():
        x = e.get("match") or {}
        if x.get("matcher") and x.get("verdict"):
            kind = "yt" if "video_id" in e else "drive"
            out[f"{name}/{kind}:{e.get('video_id') or i}"] = (x.get("sha256"), x["same_as"] if x["verdict"] in audio_match.HOLD else None)
    return out


def fill(store: audio_match.Store, reader, projects: list[dict], log=print) -> int:
    """Fetch the envelopes R2 has and the store lacks. reader(cfg) -> an R2 wrapper that can read that prefix."""
    n = 0
    for cfg in projects:
        r2 = reader(cfg)
        want = {}
        for m in MANIFESTS:
            raw = r2.get_bytes(cfg["r2_prefix"] + m)
            if raw:
                want.update(recorded(json.loads(raw), cfg["name"]))
        todo = [(i, v) for i, v in want.items() if i not in store.index.env]

        def one(t):
            item, (sha, root) = t
            b = r2.get_bytes(f"{cfg['r2_prefix']}catalog/envelopes/{item.split('/', 1)[1].replace(':', '/')}.npy")
            if b:
                store.put(item, audio_match.unpack(b), sha, root)
            return bool(b)
        if todo:
            with ThreadPoolExecutor(8) as ex:
                got = sum(ex.map(one, todo))
            log(f"envelopes of {cfg['name']}: {got} of {len(todo)} fetched from R2")
            n += got
    return n


def matcher(cfg: dict, r2, log=print, folder: Path = WORK, archive: bool = True) -> audio_match.Matcher:
    import sync
    store = audio_match.Store(folder)
    log(f"envelopes on this computer: {store.load()}")
    fill(store, lambda c: sync.R2(c["r2_bucket"], c["r2_prefix"], read_only=True, client=r2.s3), copied_projects(), log)
    if not archive:
        return audio_match.Matcher(store, None)
    import archive_probes
    log(f"archive probes: {archive_probes.pull(r2.s3, cfg['r2_bucket'])} taken from R2, {len(archive_probes.load())} here")
    log("loading the archive's recordings to compare with")
    return audio_match.Matcher(store, audio_match.Archive(TEACHER.get(cfg["name"])))
