"""Prompts, transcripts and existing guides for the open-model test (../../docs/open-models.md).

    python3 build.py OUT                 # OUT/<id>/prompt.txt, transcript.txt (+ reference.md where a guide exists)

Reads only public files: the emunas and shaar-hayichud-sections repositories at the commits in items.json, and the archive's
transcripts in R2. So the rented computer and the session that judges build the same prompts, byte for byte (SHA-256 printed).
"""
import concurrent.futures
import gzip
import hashlib
import json
import os
import re
import sys
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = "https://raw.githubusercontent.com/"


def get(url):
    r = urllib.request.Request(url, headers={"User-Agent": "batch-runner/1.0"})
    for i in range(4):
        try:
            return urllib.request.urlopen(r, timeout=90).read()
        except urllib.error.HTTPError as e:
            if e.code == 404 or i == 3:
                raise
        except OSError:
            if i == 3:
                raise


def clock(s):
    s = int(s)
    return f"{s // 3600}:{s // 60 % 60:02d}:{s % 60:02d}" if s >= 3600 else f"{s // 60:02d}:{s % 60:02d}"


def words(t):
    return len(t.split())


def lines(ws, longest=45):
    """[(start, word)] -> lines that end at a sentence, once they have 12 words."""
    out, cur = [], []
    for s, w in ws:
        cur.append((s, w))
        if (len(cur) >= 12 and re.search(r"[.?!:]$", w)) or len(cur) >= longest:
            out.append((cur[0][0], " ".join(x for _, x in cur)))
            cur = []
    return out + ([(cur[0][0], " ".join(x for _, x in cur))] if cur else [])


def guide(title, overview, sections):
    p = ["# " + title, overview]
    for h, paras in sections:
        p.append("## " + h)
        p += [f"[{clock(s)}] {t}" for s, t in paras]
    return "\n\n".join(p) + "\n"


def clean(t):
    return re.sub(r"\s+", " ", t.replace("*", "")).strip()


def shaar(it, sha):
    base = f"{RAW}yringler/shaar-hayichud-sections/{sha}/data/"
    st = json.loads(get(f"{base}study/{it['series']}/{it['chapter']}.json"))
    lec = {a["lecture"] for s in st["sections"] for p in s["passages"] for b in p["blocks"] for a in b["audio"]}
    assert len(lec) == 1, lec
    name = urllib.parse.quote(urllib.parse.quote(lec.pop(), safe="") + ".json", safe="")
    tr = json.loads(get(base + "transcripts/" + name))["result"]["timestamps"]
    starts = [w["start"] for w in tr]
    try:
        rt = json.loads(get(base + "retimed/" + name))["words"]
        if len(rt) == len(tr):
            starts = [(w[0] if isinstance(w, list) else w["start"]) for w in rt]
    except urllib.error.HTTPError:
        pass
    last, ws = 0.0, []
    for s, w in zip(starts, tr):
        last = s if s is not None else last
        ws.append((last, w["word"]))
    text = []

    def walk(n):
        for x in n:
            walk(x.get("children") or [])
            if x.get("text"):
                text.append(x["text"])
    walk(json.loads(get(f"{base}chapters/{it['chapter']}.json")))
    secs = []
    for s in st["sections"]:
        paras = []
        for p in s["passages"]:
            for b in p["blocks"]:
                t = clean(b["text"])
                if b.get("question"):
                    t = clean(b["question"]) + " " + t
                i = b["audio"][0]["words"][0]
                paras.append((ws[i][0], t))
        if paras:
            secs.append((clean(s["title"]), paras))
    return lines(ws), "\n".join(text), guide(clean(st["title"]), clean(st["overview"]), secs)


def emunas(it, sha):
    base = f"{RAW}whyredevprojects/emunas/{sha}/data/derived/shiurim/{it['shiur']}/"
    tr, at = [], {}
    for m in re.finditer(r"^\[([^\]|]+):(\d+)\|([\d:]+)\] (.*)$", get(base + "input.txt").decode(), re.M):
        t = 0
        for x in m[3].split(":"):
            t = t * 60 + int(x)
        tr.append((t, m[4]))
        at[m[1], int(m[2])] = t
    assert len({r for r, _ in at}) == 1, "one recording only"
    rec = next(iter(at))[0]
    x, w = json.loads(get(base + "extraction.json")), json.loads(get(base + "writeup.json"))
    s = x["summary"]
    over = s.get("abstract", s).get("en") if isinstance(s.get("abstract", s), dict) else s["en"]
    title = s["title"]["en"] if isinstance(s.get("title"), dict) else it["about"]
    secs = [(clean(b["heading"]), [(at[rec, min(p["evidence"]["segs"])], clean(p["text"])) for p in b["paragraphs"]]) for b in w["en"]]
    return tr, "", guide(clean(title), clean(over), secs)


def archive(it, _):
    d = json.loads(gzip.decompress(get("https://chassidus.torahlearningtools.com/" + it["r2_key"])))
    f = d["segment_fields"]
    a, t = f.index("start"), f.index("text")
    ws = [(s[a], s[t].strip()) for s in d["segments"] if s[t].strip()]
    return ws, "", None


def one(it, cfg, out):
    tr, text, ref = {"shaar": shaar, "emunas": emunas, "archive": archive}[it["from"]](it, cfg["commits"].get(it["from"]))
    n = it.get("words") or int(round(words(ref), -1))
    body = "\n".join(f"[{clock(s)}] {t}" for s, t in tr)
    with open(os.path.join(HERE, "prompt.md"), encoding="utf-8") as h:
        p = h.read()
    note = ("\nThe printed text learned in the class is given before the transcript. Use it to recognize misheard words; do not teach "
            "from it what he did not say.\n") if text else ""
    for k, v in (("WORDS", str(n)), ("TEXTNOTE", note), ("ABOUT", it["about"]), ("TEXT", f"PRINTED TEXT\n\n{text}\n\n" if text else ""),
                 ("TRANSCRIPT", body)):
        p = p.replace("{" + k + "}", v)
    d = os.path.join(out, it["id"])
    os.makedirs(d, exist_ok=True)
    for name, v in (("prompt.txt", p), ("transcript.txt", (f"PRINTED TEXT\n\n{text}\n\nTRANSCRIPT\n\n" if text else "") + body), ("reference.md", ref)):
        if v:
            with open(os.path.join(d, name), "w", encoding="utf-8") as h:
                h.write(v)
    return it["id"], hashlib.sha256(p.encode()).hexdigest()[:12], words(body), n, round(tr[-1][0] / 60)


def main(out):
    with open(os.path.join(HERE, "items.json"), encoding="utf-8") as h:
        cfg = json.load(h)
    with concurrent.futures.ThreadPoolExecutor(6) as ex:
        for r in ex.map(lambda it: one(it, cfg, out), cfg["items"]):
            print(*r)


if __name__ == "__main__":
    main(sys.argv[1])
