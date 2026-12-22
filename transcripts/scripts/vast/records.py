"""One transcript file per recording, model and settings: the form in which transcripts are kept.

  <VAST_HOME>/recordings/<src>/<id>/<model>-<settings>.json     (UTF-8, one JSON object, segments one a line)

  format          1
  qid, src, id    the recording, as in transcripts/data (rid:<n> -> src "rid": HM items and otzer files)
  audio           {url, bytes, sha256, duration_s}: the exact file that was heard
  language        he | yi | en: the language token the model was given
  model           {name, repo, revision}
  settings        {id, compute, beam, batch, vad, timestamps, align, repair, engine}; `id` is the one in the file name
  date            when it was transcribed (UTC)
  speech_s, chunks, loops, loops_fixed, words, avg_logprob
  segment_fields  names of the columns of `segments`
  segments        one a phrase (align) or one a 30 s chunk; confidences and ratio are the chunk's:
                  [start, end, text, avg_logprob, no_speech_prob, compression_ratio(, 1 if decoded again)]

A file is written once and never overwritten: another model or setting is another file.
"""
import json
import os
import re
import time

FIELDS = ["start", "end", "text", "avg_logprob", "no_speech_prob", "compression_ratio", "repaired"]
SHORT = {"float16": "fp16", "int8_float16": "int8fp16", "int8": "int8"}


def settings_id(cfg):
    """Everything that can change the text, in a file name: fp16-beam5-b16-vad-repair."""
    s = [SHORT.get(cfg["compute"], cfg["compute"]), f"beam{cfg['beam']}", f"b{cfg['batch']}", "vad" if cfg["vad"] else "novad"]
    s += ["ts"] if cfg.get("ts") else []
    s += ["align"] if cfg.get("align") else []
    s += ["repair"] if cfg.get("repair") else []
    s += [f"first{int(cfg['limit_s'])}s"] if cfg.get("limit_s") else []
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
    return {"format": 1, "qid": row["qid"], "src": src, "id": int(i),
            "audio": {"url": urls.get(row["qid"]), "bytes": au.get("bytes"), "sha256": au.get("sha256"),
                      "duration_s": row["dur"]},
            "language": row["model"][:2], "model": {"name": row["model"], "repo": repo, "revision": rev},
            "settings": {"id": settings_id(cfg), "compute": cfg["compute"], "beam": cfg["beam"], "batch": cfg["batch"],
                         "vad": cfg["vad"], "timestamps": bool(cfg.get("ts")), "align": bool(cfg.get("align")),
                         "repair": bool(cfg.get("repair")),
                         "engine": f"faster-whisper {versions.get('faster-whisper')}, ctranslate2 {versions.get('ctranslate2')}"},
            "date": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(row.get("at") or time.time())),
            "speech_s": row["speech"], "chunks": row["chunks"], "loops": row["loops"], "loops_fixed": row["fixed"],
            "words": row["words"], "avg_logprob": row["avg_logprob"], "segment_fields": FIELDS, "segments": row["segs"]}


def dumps(rec):
    head = json.dumps({k: v for k, v in rec.items() if k != "segments"}, ensure_ascii=False)[:-1]
    body = ",\n".join(json.dumps(s, ensure_ascii=False) for s in rec["segments"])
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
    if r["format"] != 1 or any(len(s) < 6 for s in r["segments"]) or r["words"] != sum(len(s[2].split()) for s in r["segments"]):
        raise ValueError("damaged record " + p)
    return r


def done(home, queue, sid):
    """(qid, model) pairs of the queue that are already kept with these settings."""
    return {(r["qid"], m) for r in queue for m in r["models"] if os.path.exists(path(home, r["qid"], m, sid))}
