"""The catalog of a source that is copied as it is (sync.json "audio_mode": "copy"): one Drive (or several) and,
where sync.json has "youtube", the channel of the same source (or the channel alone). Each project's scripts/build_catalog.py calls build().

Reads raw/drive_tree.json (crawl_drive.py) and raw/drive_sizes.json (probe_sizes.py), and data/youtube/ (the channel's
committed tables, ytchassidus/scripts/build.py --project NAME). Writes
  data/items/            one row per Drive file and per video: what the source holds, with first and last seen dates
  data/catalog/files/    the Drive files in the columns drive-sync/scripts/sync.py reads
  data/catalog/folders.csv
  data/source.json       each Drive root and the name its owner gave the folder (evidence for whose classes these are)
  data/sync_state.json   the scrape point (INGESTING.md section 7)
A row is never dropped: a file or video that is no longer listed keeps its row, with status `removed`. The baseline is
the committed data/items/, so a fresh clone can resync. Nothing is read out of a title or path here (no teacher, date,
part or language): those fields are derived later, from these rows.

Identity is the Drive id or the video id. A rename or a move in Drive changes `path` and nothing else: the R2 key is
<prefix>staging/<drive_id>.<ext> and depends on the id alone.
"""
from __future__ import annotations

import json
import re
import unicodedata
from collections import Counter
from email.utils import parsedate_to_datetime
from pathlib import Path

import project
import shards
import tables

BUILT_BY = "drive-sync/scripts/source_catalog.py"
AS_IS = {"mp3", "m4a", "aac", "ogg", "oga", "opus", "amr", "m4b", "mpga"}
VIDEO = {"mp4", "mov", "avi", "mkv", "webm", "3gp", "3gpp", "m4v", "mpg", "mpeg", "wmv", "mts"}
TO_MP3 = {"wma",                      # browsers do not play it
          "wav", "flac", "aif", "aiff"}  # uncompressed or lossless: many times the size speech needs
DOCS = {"pdf", "sfk", "doc", "docx", "docm", "dotm", "dotx", "txt", "rtf", "jpg", "jpeg", "png", "gif", "zip", "rar", "xls", "xlsx",
        "ppt", "pptx", "ini", "db", "lnk", "url", "tmp", "heic", "webp", "bmp", "tif", "tiff"}
CTYPE_EXT = {"audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/wav": "wav", "audio/x-wav": "wav", "audio/wave": "wav",
             "audio/vnd.wave": "wav", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/m4a": "m4a", "audio/aac": "aac",
             "audio/ogg": "ogg", "audio/flac": "flac", "audio/x-flac": "flac", "audio/aiff": "aiff", "audio/x-aiff": "aiff",
             "audio/amr": "amr", "audio/x-ms-wma": "wma"}
ITEM_COLS = ["item_id", "kind", "status", "title", "path", "root", "ext", "content_type", "size_bytes", "duration_s",
             "modified", "upload_date", "upload_date_method", "playlists", "url", "same_size_items", "first_seen",
             "last_seen", "removed_seen", "n"]


def clean(seg: str) -> str:
    seg = "".join(ch for ch in seg if unicodedata.category(ch) != "Cc")
    return re.sub(r"\s+", " ", seg.replace("\\", "-").replace("/", "-")).strip()


def kind_of(name: str, ctype: str, icon: str) -> tuple[str, str, str]:
    """(kind, ext in the name, ext of the copy in R2). kind: audio, video, other. A type nobody knows is audio, so
    the sync looks at the bytes and decides; it is never dropped on a guess."""
    if icon.startswith("application/vnd.google-apps"):
        return "other", "", ""
    stem, dot, ext = name.rpartition(".")
    ext = ext.lower() if dot and stem and re.fullmatch(r"[A-Za-z0-9]{2,5}", ext) else ""
    if ext in VIDEO or (ctype.startswith("video/") and ext not in AS_IS | TO_MP3):
        return "video", ext, "mp3"
    if ext in TO_MP3:
        return "audio", ext, "mp3"
    if ext in AS_IS:
        return "audio", ext, ext
    if ext in DOCS or ctype.startswith(("image/", "text/")) or ctype == "application/pdf":
        return "other", ext, ""
    out = CTYPE_EXT.get(ctype, "mp3")
    return "audio", ext, "mp3" if out in TO_MP3 else out


def drive_rows(cfg: dict, tree: dict, sizes: dict, placed: dict | None = None) -> tuple[list[dict], list[dict]]:
    """(catalog rows for sync.py, folder rows) of one crawl. `placed`: {drive id: its readable key} from data/r2_layout/
    (r2_layout.py): a file with one is kept there, so sync.py moves it there from staging (action `move`); a file with none
    goes to staging/<drive id>.<ext> until the layout gives it its key."""
    by_id = {i["id"]: i for i in tree["items"]}

    def segs(it):
        out = []
        while it.get("parent"):
            out.append(clean(it["name"]))
            it = by_id[it["parent"]]
        return ([clean(it["name"])] if it["name"] else []) + out[::-1], it["id"]
    files, folders = [], []
    for it in tree["items"]:
        path, root = segs(it)
        if it["kind"] == "folder":
            folders.append({"drive_id": it["id"], "path": "/".join(path), "name": it["name"], "depth": it["depth"],
                            "child_count": it.get("child_count")})
            continue
        sz = sizes.get(it["id"]) or {}
        ctype = (sz.get("content_type") or "").split(";")[0].strip().lower()
        icon = it.get("icon_type") or ""
        kind, ext, out_ext = kind_of(it["name"], ctype, icon)
        size, flags = sz.get("size"), []
        if not sz.get("ok"):
            if icon.startswith("application/vnd.google-apps"):
                size = 0
                flags.append("google_document")       # has no bytes of its own
            elif "416" in str(sz.get("status")):
                size = 0
                flags.append("empty_file")            # byte 0 does not exist
            else:
                size = None
                flags.append("probe_failed")
        elif size == 0:
            flags.append("empty_file")
        lm = sz.get("last_modified")
        stem = clean(it["name"])
        stem = stem[: -len(ext) - 1] if ext else stem
        files.append({
            "drive_id": it["id"], "drive_url": f"https://drive.google.com/file/d/{it['id']}/view",
            "drive_root": root, "drive_path": "/".join(path), "folder_path": "/".join(path[:-1]),
            "filename": it["name"], "ext": ext, "kind": kind, "served_content_type": ctype, "size_bytes": size,
            "drive_modified": parsedate_to_datetime(lm).strftime("%Y-%m-%dT%H:%M:%SZ") if lm else None,
            "title": stem, "resource_key": it.get("resource_key"),
            "r2_audio_key": ((placed or {}).get(it["id"]) or f"{cfg['r2_prefix']}{project.audio_dir(cfg)}{it['id']}.{out_ext}")
                            if out_ext and size != 0 else "",
            "excluded": False, "flags": ";".join(flags)})
    ids = Counter(r["drive_id"] for r in files)
    assert not ids or max(ids.values()) == 1, "a Drive id is listed twice"
    return files, folders


def place(files: list[dict], placed: dict) -> int:
    """Give committed catalog rows their readable keys (no crawl needed: only the key changes). Returns how many changed."""
    n = 0
    for r in files:
        k = placed.get(r["drive_id"])
        if k and r.get("r2_audio_key") and r["r2_audio_key"] != k:
            r["r2_audio_key"] = k
            n += 1
    return n


def merge_items(old: list[dict], files: list[dict] | None, seen: str, videos: list[dict]) -> list[dict]:
    """Committed items + this crawl (`files`, None when Drive was not read) + the channel's committed rows."""
    rows = {r["item_id"]: {c: r.get(c) for c in ITEM_COLS} for r in old}
    if files is not None:
        same = Counter(f["size_bytes"] for f in files if f["size_bytes"] and f["kind"] != "other")
        now = set()
        for f in files:
            i = "drive:" + f["drive_id"]
            now.add(i)
            r = rows.setdefault(i, dict.fromkeys(ITEM_COLS))
            r.update(item_id=i, kind="drive_" + f["kind"], status="live", title=f["title"], path=f["drive_path"],
                     root=f["drive_root"], ext=f["ext"] or None, content_type=f["served_content_type"] or None,
                     modified=f["drive_modified"], url=f["drive_url"], first_seen=r["first_seen"] or seen,
                     size_bytes=f["size_bytes"] if f["size_bytes"] is not None else r["size_bytes"],
                     same_size_items=same.get(f["size_bytes"], 0) if f["kind"] != "other" else None,
                     last_seen=seen, removed_seen=None)
        for i, r in rows.items():
            if i.startswith("drive:") and i not in now and r["status"] == "live":
                r.update(status="removed", removed_seen=seen)
    for v in videos:
        i = "yt:" + v["video_id"]
        r = rows.setdefault(i, dict.fromkeys(ITEM_COLS))
        r.update(item_id=i, kind="youtube", status=v["status"], title=v["title"], duration_s=v["duration_s"],
                 upload_date=v["upload_date"], upload_date_method=v["upload_date_method"], playlists=v["playlists"],
                 url="https://www.youtube.com/watch?v=" + v["video_id"], first_seen=v["first_seen"],
                 last_seen=v["last_seen"], removed_seen=v["removed_seen"], n=v["n"])
    return list(rows.values())


def write_source(pdir: Path, titles: list[dict], seen: str, roots: list[dict] = ()) -> None:
    told = {r["id"]: {k: r[k] for k in ("label", "about", "teacher", "place", "place_method", "evidence") if r.get(k)} for r in roots}
    rows = [{"drive_root": t["id"], "title": t["title"], "title_method": t.get("method", "drive_folder_page_title"), "read": seen,
             **told.get(t["id"], {})} for t in titles]
    (pdir / "data" / "source.json").write_text(json.dumps({"built_by": BUILT_BY, "drive_roots": rows}, ensure_ascii=False,
                                                          indent=1) + "\n", encoding="utf-8", newline="\n")


def build(pdir: Path) -> dict:
    pdir = Path(pdir)
    cfg = project.load_config(pdir)
    tree_p, sizes_p = pdir / "raw" / "drive_tree.json", pdir / "raw" / "drive_sizes.json"
    files = None
    seen = None
    lay = pdir / "data" / "r2_layout"
    placed = {r["id"]: r["r2_key"] for r in shards.read_shards(str(lay)) if r["kind"] == "drive"} if (lay / "manifest.json").exists() else {}
    if tree_p.exists() and sizes_p.exists():
        tree = json.loads(tree_p.read_text(encoding="utf-8"))
        if not tree.get("complete"):
            raise SystemExit(f"{tree_p}: the crawl is not complete")
        files, folders = drive_rows(cfg, tree, json.loads(sizes_p.read_text(encoding="utf-8")), placed)
        seen = tree["crawled_at"][:10]
        tables.save(pdir, "files", files, BUILT_BY)
        tables.write_csv(pdir / "data" / "catalog" / "folders.csv", folders, list(folders[0]))
        tables.record_crawl(pdir, tree)
        if tree.get("root_titles"):
            write_source(pdir, tree["root_titles"], seen, cfg.get("drive_roots") or ())
    elif (cfg.get("drive_roots") or cfg.get("drive_root_id")) and tables.load(pdir, "files") is None:
        raise SystemExit(f"{pdir}: no Drive capture and no committed catalog: run crawl_drive.py and probe_sizes.py")
    elif placed:   # no capture here (raw/ is not committed): the committed catalog still takes the layout's keys
        kept = tables.load(pdir, "files", default=[])
        if place(kept, placed):
            tables.save(pdir, "files", kept, BUILT_BY)
    yt = pdir / "data" / "youtube"
    videos = shards.read_shards(str(yt / "items")) if (yt / "items" / "manifest.json").exists() else []
    old = tables.read_table(pdir / "data" / "items") or []
    rows = merge_items(old, files, seen, videos)
    tables.write_table(pdir / "data" / "items", rows, "item_id", BUILT_BY, 200)
    if videos:
        head = {"project": pdir.name}
        for c in json.loads((yt / "sync_state.json").read_text(encoding="utf-8"))["captures"]:
            shards.record_capture(str(pdir / "data" / "sync_state.json"),
                                  dict(c, what=f"{cfg['youtube']['channel']}: {c['what']}"), **head)
    c = Counter((r["kind"], r["status"]) for r in rows)
    print(f"{pdir.name}: {len(rows)} items: " + ", ".join(f"{k} {s} {n}" for (k, s), n in sorted(c.items())))
    return dict(c)
