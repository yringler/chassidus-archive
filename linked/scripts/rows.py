"""The archive's tables of a linked source, in the columns the sites' data build reads for every copied source
(`DArchiveIds` and `DriveR2` in sites/packages/data/src/inputs.ts). A source's own scripts/build.py says what each class is; this fills in
the rest, checks it and writes it.
"""
import os
import sys

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
sys.path[:0] = [os.path.join(ROOT, "unified", "scripts"), os.path.join(ROOT, "drive-sync", "scripts")]
import ids                    # noqa: E402
import shards                 # noqa: E402

BLANK = {
    "key": 0, "drive_id": "", "video_id": "", "item_id": "", "title": "", "title_method": "source", "unified_speaker_id": None, "speaker_method": "source",
    "speaker_name": "", "rebbe": [], "work": [], "section": [], "parsha": [], "cal": [], "year": [], "genre": [], "topics": [], "persons": [], "piece": [],
    "subject_methods": {}, "place": "", "place_he": "", "series_key": "", "series_method": "", "series_pos": None, "part_no": None, "part_no_method": "",
    "taught_year": None, "recorded_date": None, "recorded_cal": None, "date_precision": None, "date_method": "", "date_ceiling": None, "date_ceiling_method": "",
    "spoken_lang": None, "spoken_lang_method": "", "duration_s": 0, "quality": [], "audio_status": "ok", "audio_bytes": None, "audio_mime": "audio/mpeg",
    "course": None, "course_key": "", "course_method": "", "course_name": "", "same_as": None, "pass": None, "event": None,
}


def key(project, class_id):
    """The archive's number for a class. The recording's address is made of it, so it hangs on the source's own permanent id only."""
    return ids.hash_key(f"{project}:{class_id}")


def series_key(project, series_id):
    return f"{ids.hash_key(f'{project}|{series_id}'):x}"


def write(project, classes, series, data=None):
    """`classes`: [{class_id, url, page, ...columns}], `series`: [{series_id, name, work, lang, sids}]. `series` of a class names its series_id;
    None for a class by itself."""
    by = f"{project}/scripts/build.py"
    data = data or os.path.join(ROOT, project, "data")
    named = {s["series_id"]: s for s in series}
    archive, items, r2, members = [], [], [], {}
    for c in classes:
        c = dict(c)
        class_id, url, page, sid = c.pop("class_id"), c.pop("url"), c.pop("page"), c.pop("series")
        unknown = set(c) - set(BLANK)
        if unknown:
            raise ValueError(f"{class_id}: no column {sorted(unknown)}")
        if not url.startswith("https://") or not c["title"] or not c["duration_s"]:
            raise ValueError(f"{class_id}: needs an https address, a title and a length")
        k, of_series = key(project, class_id), {}
        if sid is not None:
            s, sk = named[sid], series_key(project, sid)
            members.setdefault(sid, []).append(c["duration_s"])
            of_series = {"series_key": sk, "series_method": "source", "course": ids.hash_key(f"course|{c['unified_speaker_id']}|s:{sk}"),
                         "course_key": f"s:{sk}", "course_method": "series", "course_name": s["name"]}
        archive.append({**BLANK, **c, "key": k, "item_id": class_id, **of_series})
        items.append({"key": k, "item_id": class_id, "kind": "class", "path": None, "status": "live", "url": page})
        r2.append({"key": k, "kind": "linked", "id": class_id, "r2_key": "", "public_url": url, "bytes": None, "mime": archive[-1]["audio_mime"]})
    if len({r["key"] for r in archive}) != len(archive):
        raise ValueError("two classes have one key")
    speakers = {c["series"]: c["unified_speaker_id"] for c in classes}
    rows = [{"key": ids.hash_key(f"{project}-series|{series_key(project, i)}"), "series_key": series_key(project, i), "name": s["name"], "name_method": "source",
             "folder": "", "speaker_id": speakers[i], "sids": s["sids"], "members": len(members[i]), "hours": round(sum(members[i]) / 3600, 1),
             "shape": "course", "shape_method": "source", "work": s["work"], "lang": s["lang"], "lang_method": "rows_all"} for i, s in named.items() if i in members]
    for name, table in (("archive_ids", archive), ("items", items), ("r2", r2), ("series", rows)):
        shards.write_shards(os.path.join(data, name), sorted(table, key=lambda r: r["key"]), "key", built_by=by)
    return archive
