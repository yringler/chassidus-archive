"""Kaggle kernel of the Yiddish model test (docs/yi-ab.md): the same audio through two models, each decoded two ways.

  turbo-batch  yi-whisper turbo, the archive's bulk settings (vast/worker.py: batches, loops decoded again)
  large-batch  yi-whisper large-v3, the same settings
  turbo-seq    turbo as emunas decodes: faster-whisper's own sequential mode, beam 5, VAD, no previous text, its default loop check
  large-seq    large-v3 likewise: exactly what emunas ran

Input: the private dataset with sample.json and worker.py. Output: out/<condition>__<id>.json, text only. One process per GPU; each
takes the next free task, the slow ones first.
"""
import glob
import json
import os
import subprocess
import sys
import time
import traceback
import urllib.request
from urllib.parse import quote

CONFIG = None  # @@CONFIG@@
CFG = {"deadline_s": 4500, "only": None, "seconds": None, "done": [], **(CONFIG or {})}
T0 = float(os.environ.get("AB_T0") or time.time())
WORK, TMP = "/kaggle/working", "/kaggle/temp"
OUT = WORK + "/out"
REPOS = {"yi": ("ivrit-ai/yi-whisper-large-v3-turbo-ct2", "31dd790a4f7aca71b4ed1933142306e094a77a6d"),
         "yi-large": ("ivrit-ai/yi-whisper-large-v3-ct2", "58ad8942662665e762008c268ade5022e8dcd198")}
CONDITIONS = {"large-seq": ("yi-large", "seq"), "turbo-seq": ("yi", "seq"), "large-batch": ("yi-large", "batch"),
              "turbo-batch": ("yi", "batch")}


def log(*a):
    print(f"[{time.time() - T0:7.1f}s]", *a, flush=True)


def source():
    return os.path.dirname(glob.glob("/kaggle/input/**/sample.json", recursive=True)[0])


def cuda_libs():
    import ctypes
    import nvidia.cublas
    import nvidia.cudnn
    for mod in (nvidia.cublas, nvidia.cudnn):
        for so in sorted(glob.glob(os.path.join(list(mod.__path__)[0], "lib", "*.so*"))):
            try:
                ctypes.CDLL(so, mode=ctypes.RTLD_GLOBAL)
            except OSError:
                pass


def child():
    cuda_libs()
    import numpy as np
    sys.path.insert(0, source())
    import worker as W
    W.MODELS["yi-large"] = (REPOS["yi-large"][0], "yi")
    W.decode = lambda path, limit_s=None: np.load(path)
    eng = W.Engine({**W.DEFAULT_CFG, "repair": True, "align": True}, TMP + "/models")
    sample = json.load(open(TMP + "/todo.json"))
    for cond in CONDITIONS:
        for r in sample:
            if f"{cond}__{r['id']}" in CFG["done"]:
                continue
            try:
                os.mkdir(f"{TMP}/claim-{cond}-{r['id']}")
            except FileExistsError:
                continue
            npy = f"{TMP}/{r['id']}.npy"
            while not os.path.exists(npy) and not os.path.exists(npy + ".failed"):
                time.sleep(1)
            if os.path.exists(npy + ".failed"):
                continue
            if time.time() - T0 > CFG["deadline_s"]:
                log("deadline, left out:", cond, r["id"])
                continue
            try:
                name, how = CONDITIONS[cond]
                model, _ = eng.get(name)
                t = time.time()
                if how == "batch":
                    x = eng.run(eng.prepare(npy), name)
                    segs, extra = [s[:3] for s in x["segs"]], {k: x[k] for k in ("loops", "fixed", "speech", "avg_logprob")}
                else:
                    it, _ = model.transcribe(np.load(npy), language="yi", task="transcribe", beam_size=5, vad_filter=True,
                                             condition_on_previous_text=False)
                    got = list(it)
                    segs = [[round(s.start, 2), round(s.end, 2), s.text.strip()] for s in got if s.text.strip()]
                    # one figure for each 30 s window: its segments share temperature and compression ratio
                    extra = {"temps": [[s.seek, s.temperature, round(s.compression_ratio, 2)] for s in got]}
                secs = time.time() - t
                with open(f"{OUT}/{cond}__{r['id']}.json", "w", encoding="utf-8") as f:
                    json.dump({"id": r["id"], "cond": cond, "secs": round(secs, 1), "segs": segs, **extra}, f, ensure_ascii=False)
                log(cond, r["id"], f"{r['seconds'] / secs:.1f}x")
            except Exception:  # noqa: BLE001
                log("ERROR", cond, r["id"], traceback.format_exc()[-900:])


def fetch(r):
    import numpy as np
    mp3, npy = f"{TMP}/{r['id']}.audio", f"{TMP}/{r['id']}.npy"
    try:
        q = urllib.request.Request(quote(r["url"], safe="%:/?&=#+"), headers={"User-Agent": "chassidus-archive-asr/1.0"})
        with urllib.request.urlopen(q, timeout=180) as h, open(mp3, "wb") as f:
            f.write(h.read())
        raw = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", mp3, "-ss", str(r["start"]), "-t", str(r["seconds"]),
                              "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], check=True, capture_output=True).stdout
        a = np.frombuffer(raw, np.int16).astype(np.float32) / 32768.0
        np.save(npy + ".part.npy", a)
        os.replace(npy + ".part.npy", npy)
        log("audio", r["id"], round(len(a) / 16000), "s")
    except Exception as e:  # noqa: BLE001
        open(npy + ".failed", "w").close()
        log("NOT FETCHED", r["id"], repr(e)[:200])
    if os.path.exists(mp3):
        os.remove(mp3)


def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(TMP + "/models", exist_ok=True)
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "faster-whisper==1.2.1", "ctranslate2==4.9.4",
                    "nvidia-cublas-cu12", "nvidia-cudnn-cu12==9.*"], check=True)
    from huggingface_hub import snapshot_download
    rev = {}
    for name, (repo, want) in REPOS.items():
        p = snapshot_download(repo, revision=want)
        os.symlink(p, f"{TMP}/models/{name}")
        rev[name] = [repo, os.path.basename(p)]
    sample = [dict(r) for r in json.load(open(source() + "/sample.json"))["recordings"] if not CFG["only"] or r["id"] in CFG["only"]]
    for r in sample:
        r["seconds"] = min(r["seconds"], CFG["seconds"] or r["seconds"])
    json.dump(sample, open(TMP + "/todo.json", "w"))
    json.dump({"models": rev, "config": CFG, "ran": sample}, open(WORK + "/run.json", "w"), ensure_ascii=False)
    log("models ready")
    kids = [subprocess.Popen([sys.executable, os.path.abspath(sys.argv[0]), "child"],
                             env={**os.environ, "CUDA_VISIBLE_DEVICES": str(g), "AB_T0": str(T0)}) for g in (0, 1)]
    for r in sample:
        fetch(r)
    print("exit codes", [k.wait() for k in kids])
    log("DONE", len(os.listdir(OUT)), "files of", len(sample) * len(CONDITIONS) - len(CFG["done"]))


if __name__ == "__main__":
    child() if sys.argv[1:] == ["child"] else main()
