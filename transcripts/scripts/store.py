"""Pack finished transcripts, list them in git, upload them to R2 (docs/storage.md).

    python transcripts/scripts/store.py pack                 # raw output -> packed files + manifest rows
    python transcripts/scripts/store.py upload               # what would be uploaded (changes nothing)
    python transcripts/scripts/store.py upload --confirm     # upload what is missing, check each, mark it in the manifest
    python transcripts/scripts/store.py verify               # manifest against R2 (reads only)
    python transcripts/scripts/store.py measure              # sizes per audio hour, estimate for the archive
    python transcripts/scripts/store.py adopt --run r1       # list what a bulk run published (needs no credentials)

pack      reads <raw>/recordings/ through raw_reader.py, checks every transcript, writes <packed>/transcripts/<src>/
          <id>/<model>-<revision>-<settings>.json.gz and a row in data/files/<src>/. A transcript that fails a check is
          refused and named, the others go on. A run over the first minutes only ("first1200s") is left out unless
          --include-partial, and is then marked partial.
upload    adds files whose key is free in R2. It never overwrites (If-None-Match) and never deletes; a key that holds
          other bytes is reported. After an upload a few files are fetched from the public address and compared.
adopt     a bulk run (docs/run-from-cloud.md) packs, uploads and checks by itself and leaves its rows at the public address.
          This adds them to data/files/, numbered, and fetches a few of the files to see that they are served byte for byte.
          Repeat it any time; what is listed already is left alone.
Exit code 0 when nothing was refused, missing or different; 1 otherwise; 2 when it could not run.
"""
import argparse
import collections
import concurrent.futures as cf
import gzip
import hashlib
import json
import math
import os
import re
import struct
import sys
import time
import urllib.error
import urllib.request
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
sys.path[:0] = [HERE, os.path.join(ROOT, "unified", "scripts")]
import backup as B  # noqa: E402  (the R2 class, the headers, paths, the checksum rules)
import raw_reader  # noqa: E402
import shards  # noqa: E402

FIELDS = ["n", "key", "qid", "r2_key", "bytes", "sha256", "md5", "content_id", "model", "settings", "lang", "made",
          "audio_s", "covers", "partial", "recording_s", "audio_bytes", "audio_sha256", "words", "loop_s", "flags",
          "uploaded"]
END_SLACK = 2.0        # seconds a segment may end after the audio does
LOOP_REPEATS = 0.3     # share of a segment's three-word sequences already heard in it (the runner's own rule)
LOOP_FLAG = (60, 0.05)  # flag from this many looping seconds, or this share of the audio
ARCHIVE_HOURS = 31403  # audio to be transcribed (runner's queue, 2026-12-22)
GB_MONTH = (0.015, 0.0185)   # R2 standard storage, now and from 2027-03-15


class Refused(Exception):
    pass


# ---------------------------------------------------------------- checks

def repeats(text):
    w = re.findall(r"\w+", text)
    n = len(w) - 2
    return 1 - len({tuple(w[i:i + 3]) for i in range(n)}) / n if n >= 6 else 0.0


def loop_seconds(segs):
    """Seconds of segments that repeat themselves, or say again what the segment before them said."""
    out, before = 0.0, None
    for s in segs:
        text = " ".join(re.findall(r"\w+", s[2]))
        if repeats(s[2]) > LOOP_REPEATS or (text and text == before):
            out += s[1] - s[0]
        before = text
    return round(out, 1)


def check(raw, known=None):
    """Refuse what cannot be a sound transcript; return (loop seconds, flags) for what can. `known` is the recording's
    row in sources.py, when there is one."""
    dur, segs, flags = raw.audio["duration_s"], raw.segments, []
    if not isinstance(dur, (int, float)) or not dur > 0:
        raise Refused("no audio length")
    if not segs or not any(s[2].strip() for s in segs):
        raise Refused("no text")
    before = 0.0
    for i, s in enumerate(segs):
        if len(s) < 6 or not all(isinstance(x, (int, float)) and math.isfinite(x) for x in (s[0], s[1], *s[3:6])):
            raise Refused(f"segment {i}: a time or confidence is missing")
        if not isinstance(s[2], str) or s[0] < 0 or s[1] < s[0]:
            raise Refused(f"segment {i}: ends before it starts, or has no text")
        if s[0] < before:
            raise Refused(f"segment {i} starts at {s[0]}, before the one in front of it ({before})")
        if s[1] > dur + END_SLACK:
            raise Refused(f"segment {i} ends at {s[1]}, after the audio does ({dur})")
        before = s[0]
    identified = isinstance(raw.audio["bytes"], int) and re.fullmatch(r"[0-9a-f]{64}", raw.audio["sha256"] or "")
    if raw.limit_s:
        if not identified:
            flags.append("audio_not_identified")
    else:
        if not identified:
            raise Refused("a full transcript needs its audio's size and sha256")
        if known and known["dur"] and abs(known["dur"] - dur) > max(5, 0.01 * known["dur"]):
            flags.append("length_differs")        # from the catalog's: a cut download, or a wrong catalog
        if known and known["bytes"] and known["bytes"] != raw.audio["bytes"]:
            flags.append("size_differs")
    if known is None:
        flags.append("not_in_catalog")
    if sum(s[1] - s[0] for s in segs) < 0.5 * (raw.speech_s or 0):
        flags.append("speech_without_text")
    if any(len(s) == 8 and s[6] & raw_reader.NO_TIMES for s in segs):
        flags.append("words_without_times")
    loop = loop_seconds(segs)
    if loop >= LOOP_FLAG[0] or loop >= LOOP_FLAG[1] * dur:
        flags.append("loops")
    return loop, flags


# ---------------------------------------------------------------- packing

def r2_key(raw):
    return f"transcripts/{raw.src}/{raw.id}/{raw.model}-{raw.revision[:7]}-{raw.settings}.json.gz"


def document(raw):
    """The kept file: everything the runner wrote, with a note and the stretch covered. One segment a line."""
    if "note" in raw.doc or "coverage" in raw.doc:
        raise Refused("the runner now writes `note` or `coverage` itself: update store.py")
    head = {"note": f"Machine transcript by {raw.repo}, {raw.made[:10]}. Not corrected by a person: words, names and "
                    "quotations can be wrong.",
            **{k: v for k, v in raw.doc.items() if k != "segments"},
            "coverage": {"from_s": 0, "to_s": raw.audio["duration_s"], "partial": bool(raw.limit_s)}}
    body = ",\n".join(json.dumps(s, ensure_ascii=False) if len(s) < 8 else     # word times without spaces
                      json.dumps(s[:7], ensure_ascii=False)[:-1] + "," + json.dumps(s[7], separators=(",", ":")) + "]"
                      for s in raw.segments)
    return (json.dumps(head, ensure_ascii=False)[:-1] + ', "segments": [\n' + body + "\n]}\n").encode("utf-8")


def gz(data):
    """gzip with a fixed header (no name, no time, no system), so the bytes depend only on the content and on the zlib
    build. Another build (zlib-ng in Python 3.14 on Windows, plain zlib elsewhere) may pack the same content into other
    bytes: `content_id` is what tells that two files say the same."""
    c = zlib.compressobj(9, zlib.DEFLATED, -15)
    return (b"\x1f\x8b\x08\0\0\0\0\0\x02\xff" + c.compress(data) + c.flush()
            + struct.pack("<II", zlib.crc32(data), len(data) & 0xFFFFFFFF))


def row_of(raw, data, packed, known, loop, flags):
    return {"n": None, "key": raw_reader.SOURCES[raw.src] * 10 ** 13 + raw.id, "qid": raw.qid, "r2_key": r2_key(raw),
            "bytes": len(packed), "sha256": B.sha(packed), "md5": hashlib.md5(packed).hexdigest(),
            "content_id": B.sha(data)[:16], "model": f"{raw.repo}@{raw.revision[:7]}", "settings": raw.settings,
            "lang": raw.lang, "made": raw.made, "audio_s": raw.audio["duration_s"],
            "covers": [0, raw.audio["duration_s"]], "partial": bool(raw.limit_s),
            "recording_s": known["dur"] if known else None, "audio_bytes": raw.audio["bytes"],
            "audio_sha256": raw.audio["sha256"], "words": raw.doc["words"], "loop_s": loop, "flags": flags,
            "uploaded": None}


# ---------------------------------------------------------------- the manifest: data/files/<src>/

def load(folder):
    """{src: [rows]}, each source's rows in order of n."""
    out = {}
    for src in raw_reader.SOURCES:
        d = os.path.join(folder, src)
        if os.path.exists(os.path.join(d, "manifest.json")):
            out[src] = shards.read_shards(d)
    return out


def save(folder, src, rows):
    m = shards.write_shards(os.path.join(folder, src), [{c: r[c] for c in FIELDS} for r in rows], "n", shard_rows=500,
                            built_by="transcripts/scripts/store.py")
    size = os.path.getsize(os.path.join(folder, src, "manifest.json"))
    if size > 0.8 * shards.MAX_SMALL_JSON_BYTES:
        B.say(f"NOTE: data/files/{src}/manifest.json is {size:,} bytes of the {shards.MAX_SMALL_JSON_BYTES:,} allowed; "
              "split this source soon.")
    return m


def catalog():
    import sources
    return sources.by_qid()


def packed_path(a, row):
    return os.path.join(B.win(a.packed), *row["r2_key"].split("/"))


# ---------------------------------------------------------------- commands

def cmd_pack(a):
    if B.inside(a.packed, ROOT) or B.inside(a.packed, a.raw):
        raise B.CannotRun("--packed must be outside the repository and outside the runner's folder.")
    files = raw_reader.find(a.raw)
    if not files:
        raise B.CannotRun(f"No transcripts under {a.raw} (looked in its recordings folder).")
    known = catalog() if a.catalog else {}
    man = load(a.manifest)
    by_key = {r["r2_key"]: r for rows in man.values() for r in rows}
    n, refused, flagged, touched = collections.Counter(), [], [], set()
    for path in files:
        try:
            raw = raw_reader.read(path)
            if raw.limit_s and not a.include_partial:
                n["left out: only the first part of a recording"] += 1
                continue
            loop, flags = check(raw, known.get(raw.qid))
            data = document(raw)
            packed = gz(data)
            row, old = row_of(raw, data, packed, known.get(raw.qid), loop, flags), by_key.get(r2_key(raw))
            if old and old["content_id"] != row["content_id"]:
                raise Refused("this recording already has a transcript by this model with these settings, and it says "
                              "something else. The first is kept; give the new run another settings id to keep both")
        except (raw_reader.BadRaw, Refused) as e:
            refused.append(f"{os.path.relpath(path, a.raw)}: {e}")
            continue
        except OSError as e:
            refused.append(f"{os.path.relpath(path, a.raw)}: cannot be read ({e.strerror})")
            continue
        if old and old["uploaded"]:
            n["already in R2"] += 1
            continue
        p = packed_path(a, row)
        if not os.path.exists(p) or B.read(p) != packed:
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p + ".part", "wb") as f:
                f.write(packed)
            os.replace(p + ".part", p)
        n["  with no audio size and checksum (allowed for a partial run only)"] += "audio_not_identified" in flags
        if set(flags) - {"audio_not_identified"}:
            flagged.append(f"{row['r2_key']}: {', '.join(flags)}" + (f" ({loop:g} s)" if "loops" in flags else ""))
        if old:
            n["packed before, waiting for upload"] += 1
            if old["sha256"] != row["sha256"]:      # another zlib build: nothing is online yet, so the row may follow
                old.update({c: row[c] for c in ("bytes", "sha256", "md5")})
                touched.add(raw.src)
            continue
        rows = man.setdefault(raw.src, [])
        row["n"] = rows[-1]["n"] + 1 if rows else 1
        rows.append(row)
        by_key[row["r2_key"]] = row
        touched.add(raw.src)
        n["packed now"] += 1
    for src in sorted(touched):
        save(a.manifest, src, man[src])
    for k, v in (+n).items():
        B.say(f"{v:>8,}  {k}")
    if flagged:
        B.show(f"{len(flagged):>8,}  packed, but worth a look:", flagged, 20)
    if refused:
        B.show(f"{len(refused):>8,}  REFUSED, not packed:", refused, 50)
    return not refused


def compare(rows, online):
    """Manifest rows against the R2 listing: (same, missing, different)."""
    same, missing, different = [], [], []
    for r in rows:
        at = online.get(r["r2_key"])
        (missing if at is None else same if at == (r["bytes"], r["md5"]) else different).append(r)
    return same, missing, different


def public_check(base, rows):
    """Fetch files as a browser and as the backup script would, and compare the bytes. Returns the problems."""
    bad = []
    for r in rows:
        for enc in ("identity", "gzip, deflate, br, zstd"):
            q = urllib.request.Request(base.rstrip("/") + "/" + r["r2_key"],
                                       headers={"User-Agent": B.USER_AGENT, "Accept-Encoding": enc})
            try:
                with urllib.request.urlopen(q, timeout=60) as x:
                    if B.sha(x.read()) != r["sha256"] or x.headers.get("Content-Encoding"):
                        bad.append(f"{r['r2_key']} (Accept-Encoding: {enc}): other bytes than were uploaded")
            except OSError as e:
                bad.append(f"{r['r2_key']} (Accept-Encoding: {enc}): {getattr(e, 'code', type(e).__name__)}")
    return bad


def cmd_upload(a):
    man = load(a.manifest)
    wait = [r for rows in man.values() for r in rows if not r["uploaded"]]
    if not wait:
        B.say("Nothing is waiting for upload.")
        return True
    r2 = B.R2(a.r2_env)
    there, todo, different = compare(wait, r2.list())
    local, lost = [], []
    for r in todo:
        p = packed_path(a, r)
        (local if os.path.exists(p) and B.sha(B.read(p)) == r["sha256"] else lost).append(r)
    size = sum(r["bytes"] for r in local)
    B.say(f"Waiting for upload: {len(wait):,}. Already in R2: {len(there):,}. To upload: {len(local):,}, {B.size_text(size)}, "
          f"{sum(r['audio_s'] for r in local) / 3600:,.1f} hours of audio.")
    if different:
        B.show("In R2 with other contents; left alone:", [r["r2_key"] for r in different])
    if lost:
        B.show("No sound packed file on this computer; run pack again:", [r["r2_key"] for r in lost])
    if not a.confirm:
        B.show("Would upload:", [f"{r['r2_key']}  {r['bytes']:,} bytes" for r in local])
        B.say(f"Headers: Content-Type {B.CONTENT_TYPE}; Cache-Control {B.CACHE_CONTROL}; no Content-Encoding.")
        B.say("\nNOTHING WAS UPLOADED. Add --confirm to upload.")
        return not (different or lost)
    failed, sent = [], []

    def mark(r):
        r["uploaded"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())

    for r in there:
        problem = r2.differs(r)
        failed.append(f"{r['r2_key']}: {problem}") if problem else mark(r)

    def one(r):
        r2.add(r, B.read(packed_path(a, r)))

    try:
        with cf.ThreadPoolExecutor(a.workers) as ex:
            jobs = {ex.submit(one, r): r for r in local}
            try:
                for i, f in enumerate(cf.as_completed(jobs), 1):
                    r = jobs[f]
                    try:
                        f.result()
                        mark(r)
                        sent.append(r)
                    except B.Exists:
                        failed.append(f"{r['r2_key']}: appeared in R2 meanwhile, left alone")
                    except B.CannotRun as e:
                        failed.append(f"{r['r2_key']}: {e}")
                        if len(failed) >= 20:
                            raise B.CannotRun(f"Too many failures, the last: {e} What was uploaded is marked; "
                                              "run it again.") from None
                    if i % 500 == 0:
                        B.say(f"  {i:,} of {len(local):,}")
            finally:
                for f in jobs:
                    f.cancel()
    finally:
        for src, rows in man.items():      # also after a failure: what is in R2 is marked
            save(a.manifest, src, rows)
    B.say(f"Uploaded and checked in R2: {len(sent):,}.")
    if failed:
        B.show("FAILED:", failed)
    bad = public_check(a.base_url, sent[:a.public_check])
    if bad:
        B.show("The public address does not serve these byte for byte, so backups would fail:", bad)
    elif sent and a.public_check:
        B.say(f"Fetched {min(len(sent), a.public_check)} of them from the public address: byte for byte the same.")
    B.say("Commit transcripts/data/files/, then run backup.py.")
    return not (failed or bad or different or lost)


def fetch_public(url):
    """Bytes, or None when there is no such file."""
    q = urllib.request.Request(url, headers={"User-Agent": B.USER_AGENT, "Accept-Encoding": "identity"})
    for k in range(4):
        try:
            with urllib.request.urlopen(q, timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            why = e.code
        except OSError as e:
            why = type(e).__name__
        time.sleep(2 * (k + 1))
    raise B.CannotRun(f"The public address does not answer ({why}).")


def sound_row(r):
    """Is this a manifest row like ours? The listing is public, so it is read like anything from outside."""
    return (isinstance(r, dict) and set(r) == set(FIELDS) and bool(B.KEY_RE.fullmatch(str(r["r2_key"])))
            and re.fullmatch(r"[0-9a-f]{64}", str(r["sha256"])) and re.fullmatch(r"[0-9a-f]{32}", str(r["md5"]))
            and isinstance(r["bytes"], int) and r["bytes"] > 0 and bool(r["uploaded"])
            and str(r["r2_key"]).split("/")[1:3] == str(r["qid"]).split(":")
            and str(r["qid"]).split(":")[0] in raw_reader.SOURCES)


def cmd_adopt(a):
    base = a.base_url.rstrip("/") + "/transcripts/_public/"
    if not re.fullmatch(r"[a-z0-9]{1,12}", a.run or ""):
        raise B.CannotRun("--run: the bulk run's name, for example r1")
    n, gap, rows = 0, 0, []
    while gap < 5:                          # a number can be skipped after a crash
        data = fetch_public(f"{base}files/{a.run}/{n:05d}.jsonl.gz")
        n += 1
        if data is None:
            gap += 1
            continue
        gap = 0
        rows += [json.loads(x) for x in gzip.decompress(data).splitlines() if x.strip()]
    if not rows:
        raise B.CannotRun(f"Run {a.run} has published no list yet.")
    man = load(a.manifest)
    have = {r["r2_key"]: r for rs in man.values() for r in rs}
    new, odd, touched = [], [], set()
    for r in rows:
        if not sound_row(r):
            odd.append(f"{str(r)[:80]}: not a row of ours")
            continue
        old = have.get(r["r2_key"])
        if old and old["uploaded"]:
            if old["sha256"] != r["sha256"]:
                odd.append(f"{r['r2_key']}: listed with other contents")
            continue
        src = r["qid"].split(":")[0]
        rs = man.setdefault(src, [])
        if old:
            old.update({k: v for k, v in r.items() if k != "n"})
        else:
            r["n"] = rs[-1]["n"] + 1 if rs else 1
            rs.append(r)
            have[r["r2_key"]] = r
        touched.add(src)
        new.append(r)
    for src in sorted(touched):
        save(a.manifest, src, man[src])
    B.say(f"The run lists {len(rows):,} transcripts. New in data/files/: {len(new):,}, "
          f"{sum(r['audio_s'] for r in new) / 3600:,.1f} hours of audio.")
    if odd:
        B.show("NOT TAKEN:", odd)
    step = max(1, len(new) // max(1, a.public_check))
    look = new[::step][:a.public_check]
    bad = public_check(a.base_url, look)
    if bad:
        B.show("The public address does not serve these byte for byte:", bad)
    elif look:
        B.say(f"Fetched {len(look)} of them from the public address: byte for byte the same.")
    B.say("Commit transcripts/data/files/, then run backup.py.")
    return not (odd or bad)


def cmd_verify(a):
    rows = [r for rows in load(a.manifest).values() for r in rows]
    online = B.R2(a.r2_env).list()
    up = [r for r in rows if r["uploaded"]]
    same, missing, different = compare(up, online)
    stray = sorted(set(online) - {r["r2_key"] for r in rows})
    B.say(f"In the manifest as uploaded: {len(up):,}. In R2 with the right size and checksum: {len(same):,}. "
          f"Waiting for upload: {len(rows) - len(up):,}.")
    for title, items in (("MISSING in R2 (backup.py --restore puts them back):", [r["r2_key"] for r in missing]),
                         ("DIFFERENT in R2:", [r["r2_key"] for r in different]),
                         ("In R2 but not in the manifest:", stray)):
        if items:
            B.show(title, items)
    return not (missing or different or stray)


def cmd_measure(a):
    per = collections.defaultdict(lambda: [0, 0, 0, 0.0])
    for path in raw_reader.find(a.raw):
        try:
            raw = raw_reader.read(path)
            packed = len(gz(document(raw)))
        except (raw_reader.BadRaw, Refused):
            continue
        for k in (raw.lang, "all"):
            for i, v in enumerate((1, os.path.getsize(path), packed, raw.audio["duration_s"] / 3600)):
                per[k][i] += v
    if not per:
        raise B.CannotRun(f"No transcripts under {a.raw}.")
    B.say(f"{'':6}{'files':>7}{'hours':>9}{'raw KB/h':>11}{'packed KB/h':>13}")
    for k in sorted(per, key=lambda k: (k == "all", k)):
        n, r, p, h = per[k]
        B.say(f"{k:6}{n:>7,}{h:>9.1f}{r / h / 1000:>11.1f}{p / h / 1000:>13.1f}")
    n, r, p, h = per["all"]
    big, small = r / h * a.hours, p / h * a.hours
    B.say(f"{a.hours:,} hours, one transcript each: {B.size_text(big)} raw, {B.size_text(small)} packed; R2 storage "
          + ", then ".join(f"${small / 1e9 * g:.3f}" for g in GB_MONTH) + " a month.")
    return True


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("command", choices=("pack", "upload", "verify", "measure", "adopt"))
    ap.add_argument("--run", help="adopt: the bulk run's name")
    ap.add_argument("--raw", default="~/vast-transcripts", help="the runner's folder (read only)")
    ap.add_argument("--packed", default="~/transcripts-packed", help="where packed files are kept on this computer")
    ap.add_argument("--manifest", default=B.REPO_LIST)
    ap.add_argument("--include-partial", action="store_true", help="pack: also runs over the first part of a recording")
    ap.add_argument("--no-catalog", dest="catalog", action="store_false", help="pack: do not compare with the catalogs")
    ap.add_argument("--confirm", action="store_true", help="upload: really upload")
    ap.add_argument("--r2-env", default="~/r2.env")
    ap.add_argument("--base-url", default=os.environ.get("TRANSCRIPTS_BASE_URL") or B.PUBLIC_BASE)
    ap.add_argument("--public-check", type=int, default=3, metavar="N", help="upload: fetch N files back publicly")
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--hours", type=int, default=ARCHIVE_HOURS, help="measure: the archive's hours")
    a = ap.parse_args(argv)
    a.raw, a.packed = (os.path.abspath(os.path.expanduser(x)) for x in (a.raw, a.packed))
    return B.run({"pack": cmd_pack, "upload": cmd_upload, "verify": cmd_verify, "measure": cmd_measure,
                  "adopt": cmd_adopt}[a.command], a)


if __name__ == "__main__":
    sys.exit(main())
