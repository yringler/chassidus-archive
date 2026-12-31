"""One transcript file per recording, model and settings: the form in which transcripts are kept.

  <VAST_HOME>/recordings/<src>/<id>/<model>-<settings>.json     (UTF-8, one JSON object, segments one a line)

  format          2 (1 until 2026-12-22: no word times, `flags` was an optional 1 for "decoded again")
  qid, src, id    the recording, as in transcripts/data (rid:<n> -> src "rid": HM items and otzer files)
  audio           {url, bytes, sha256, duration_s}: the exact file that was heard; duration_s as decoded
  language        he | yi | en: the language token the model was given
  model           {name, repo, revision}
  settings        {id, compute, beam, batch, vad, timestamps, words, repair, engine}; `id` is the one in the file name
  date            when it was transcribed (UTC)
  speech_s, chunks, loops, loops_fixed, chunks_no_times, words, avg_logprob
  hum             share of the sound's energy below 60 Hz; above 0.3 the low end was filtered out before anything else
  segment_fields  names of the columns of `segments`
  segments        one a phrase: [start, end, text, avg_logprob, no_speech_prob, compression_ratio, flags, word_times]
                  Times are seconds in the file. The confidences and the ratio are those of the 30 s chunk it came from.
                  flags      1 decoded again after a loop; 2 no word times (alignment failed: the segment is a whole chunk);
                             4 too many or too few words for its length (singing, noise, invented text);
                             8 heard where the speech finder found no speech (only in files where it accepts under 60%)
                  word_times flat integers, three for each space-separated word of `text`, in order: start (hundredths of a
                             second after the segment's start), length (hundredths), probability (0-100). [] with flag 2.

A file is written once and never overwritten: another model or setting is another file.
"""
import json
import os
import re
import time

FIELDS = ["start", "end", "text", "avg_logprob", "no_speech_prob", "compression_ratio", "flags", "word_times"]
SHORT = {"float16": "fp16", "int8_float16": "int8fp16", "int8": "int8"}


def settings_id(cfg):
    """Everything that can change the text, in a file name: fp16-beam5-b16-vad2-words-repair.
    vad2: since 2026-12-22 evening, hum is filtered out first and low-speech files are heard past the speech finder.
    take2: heard again, because the audio at the address was replaced. A published file is never written over, so the second
    one needs a name of its own; whoever reads the transcripts takes the newest."""
    s = [SHORT.get(cfg["compute"], cfg["compute"]), f"beam{cfg['beam']}", f"b{cfg['batch']}", "vad2" if cfg["vad"] else "novad"]
    s += ["ts"] if cfg.get("ts") else []
    s += ["words"] if cfg.get("align") else []
    s += ["repair"] if cfg.get("repair") else []
    s += [f"first{int(cfg['limit_s'])}s"] if cfg.get("limit_s") else []
    s += [f"take{int(cfg['take'])}"] if cfg.get("take") else []
    return "-".join(s)


def path(home, qid, model, sid):
    src, _, i = qid.partition(":")
    if not re.fullmatch(r"[a-z]+", src) or not re.fullmatch(r"\d+", i) or not re.fullmatch(r"[a-z0-9-]+", model):
        raise ValueError(f"bad key {qid!r} {model!r}")
    return os.path.join(home, "recordings", src, i, f"{model}-{sid}.json")


def record(row, cfg, versions, urls):
    """A worker's output row -> the kept form. `urls` {qid: url} comes from our own queue, not from the host."""
    repo, rev = (versions.get("models") or {}).get(row["model"], [None, None])
    src, _, i = row["qid"].partition(":")
    au = row.get("audio") or {}
    return {"format": 2, "qid": row["qid"], "src": src, "id": int(i),
            "audio": {"url": urls.get(row["qid"]), "bytes": au.get("bytes"), "sha256": au.get("sha256"),
                      "duration_s": row["dur"]},
            "language": row["model"][:2], "model": {"name": row["model"], "repo": repo, "revision": rev},
            "settings": {"id": settings_id(cfg), "compute": cfg["compute"], "beam": cfg["beam"], "batch": cfg["batch"],
                         "vad": cfg["vad"], "timestamps": bool(cfg.get("ts")), "words": bool(cfg.get("align")),
                         "repair": bool(cfg.get("repair")),
                         "engine": f"faster-whisper {versions.get('faster-whisper')}, ctranslate2 {versions.get('ctranslate2')}"},
            "date": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(row.get("at") or time.time())),
            "speech_s": row["speech"], "chunks": row["chunks"], "loops": row["loops"], "loops_fixed": row["fixed"],
            "chunks_no_times": row.get("no_times", 0), "hum": row.get("hum", 0.0),
            "words": row["words"], "avg_logprob": row["avg_logprob"], "segment_fields": FIELDS, "segments": row["segs"]}


def dumps(rec):
    head = json.dumps({k: v for k, v in rec.items() if k != "segments"}, ensure_ascii=False)[:-1]
    body = ",\n".join(json.dumps(s[:-1], ensure_ascii=False)[:-1] + "," + json.dumps(s[-1], separators=(",", ":")) + "]"
                      for s in rec["segments"])
    return head + ', "segments": [\n' + body + "\n]}\n"


def save(home, rec):
    """Write the file unless it exists. Returns its path. Atomic: a crash leaves no half file."""
    p = path(home, rec["qid"], rec["model"]["name"], rec["settings"]["id"])
    if not os.path.exists(p):
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p + ".tmp", "w", encoding="utf-8", newline="\n") as f:
            f.write(dumps(rec))
        os.replace(p + ".tmp", p)
    return p


def check(p):
    """Reads a kept file back; raises when it is not whole."""
    with open(p, encoding="utf-8") as f:
        r = json.load(f)
    bad = r["format"] != 2 or r["words"] != sum(len(s[2].split()) for s in r["segments"])
    for s in r["segments"]:
        bad = bad or len(s) != 8 or not s[0] <= s[1] or len(s[7]) != (0 if s[6] & 2 else 3 * len(s[2].split()))
    if bad:
        raise ValueError("damaged record " + p)
    return r


def done(home, queue, sid):
    """(qid, model) pairs of the queue that are already kept with these settings."""
    return {(r["qid"], m) for r in queue for m in r["models"] if os.path.exists(path(home, r["qid"], m, sid))}
