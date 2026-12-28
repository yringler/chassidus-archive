"""Build data/follow/: where in Tanya each class is, second by second (../docs/follow.md; the method is in follow.py).
With `--book torah_or`, the same for Torah Or in data/follow_torah_or/ (../docs/follow-torah-or.md), and so for each book in books.py.

    python3 texts/scripts/follow_build.py place --cache DIR [--part 1/4]     # one file for each class in DIR/placed; goes on where it stopped
    python3 texts/scripts/follow_build.py write --cache DIR                  # those files -> data/follow/
    python3 texts/scripts/follow_build.py place|write --cache DIR --held     # only the classes update.py held readings of
    python3 texts/scripts/follow_build.py place|write --cache DIR --spoken en   # only the English classes
    python3 texts/scripts/follow_build.py roles [--book all]                 # the committed places again: which are sure, and what each class does in a chapter
    python3 texts/scripts/follow_build.py learn --cache DIR                  # data/follow/model-*.json, from the classes already placed

`place` needs the transcripts: it fetches those that are not in DIR from the public address and checks their SHA-256.
Classes are chosen by the catalogs and need a full transcript by the model of the language spoken. A transcript in
English spells the Hebrew that is read in English letters, so an English class needs one by the Hebrew model as well,
and is matched by that; without it, it has no row (../docs/follow-english.md).
"""
import argparse
import collections
import glob
import json
import os
import re
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
sys.path[:0] = [HERE, os.path.join(ROOT, "annotations", "scripts")]
import books                  # noqa: E402
import follow as F            # noqa: E402
import job                    # noqa: E402
import transcript as T        # noqa: E402
import wanted                 # noqa: E402  (also puts transcripts/scripts on the path)
import sources                # noqa: E402

DATA = os.path.join(ROOT, "texts", "data")
MODELS = os.path.join(DATA, "follow")          # one for each language, learned on Tanya and used for every book
VERSION = "1"
SURE = books.Tanya.sure              # a hit's score from which chance is ruled out (../docs/follow.md, "How sure")
VISIT = 600                          # seconds: later than this, the same paragraph is a new visit
SHORT = 24                           # letters, about six words: most doubtful readings in the samples were shorter
# A verse or a phrase that two chapters share matches both, so a chapter that nothing else speaks for needs a higher score than a place
# in the chapter a class is on (../docs/follow-roles.md, "The limits").
ELSEWHERE = {"turns_to": 80, "runs_on": 50, "main": 50}          # "main": only when the catalogs don't name it
LEARNED = 180                        # seconds: a class that stays less than this in the chapter before or after its own only refers to it
NEAR = 3                             # paragraphs from a chapter's end or beginning that count as reading into the next one
TAKES_OVER = 2                       # another chapter read this many times longer than the catalog's is what the class is on, too
SHARD = 240_000


def background(lang):
    m = T.read_json(os.path.join(MODELS, f"model-{lang}.json"))
    return F.Background(m["heard"], m["often"], m["counts"], m["total"])


def classes(book):
    """[(catalog row, transcript row)]: every recording on the book with a transcript that can be used."""
    spoken = T.spoken_langs()
    rows = list(sources.jsonl("transcripts/data/files/*/*.jsonl"))
    files, _ = wanted.choose(rows, spoken)
    hebrew, _ = wanted.choose([r for r in rows if r["lang"] == "he" and spoken.get(r["qid"]) == "en"], {})
    files = {**files, **hebrew}
    return sorted(((t, files[t["qid"]]) for t in sources.targets()
                   if book.has(t) and t["qid"] in files
                   and files[t["qid"]]["lang"] in F.DROP and "genre:rebbe_voice" not in t["genre"]), key=lambda x: x[0]["qid"])


class Book:
    def __init__(self, book, lang):
        self.sure = book.sure
        self.lang, self.bg, self.chapters = lang, background(lang), book.chapters()
        self.keys = list(self.chapters)
        self.texts = {k: F.Text(v, lang, self.bg) for k, v in self.chapters.items()}
        self.index = F.index(self.texts)

    def candidates(self, codes, given):
        """The catalog's chapters and their neighbours, and the three that share most with what is said."""
        at = {i for i, k in enumerate(self.keys) if f"{k[0]}:{k[1]}" in given}
        if len(at) > 12:                     # a class filed under a whole part of the book says nothing
            at = set()
        at |= {i + d for i in at for d in (-1, 1) if 0 <= i + d < len(self.keys)}
        points = F.seeds(codes, self.index)
        size = {k: len(t.codes) ** 0.5 for k, t in self.texts.items()}
        at |= {self.keys.index(k) for k in sorted(points, key=lambda k: -points[k] / size[k])[:3]}
        return [self.keys[i] for i in sorted(at)]

    def place(self, doc, given, wider=()):
        """-> visits: [{s, e, sec, p, score, reads: [[s, e, c0, c1]]}]. c0..c1 are characters of the paragraph's `text`."""
        codes, times = F.spoken(doc["segments"], self.lang)
        keys = self.candidates(codes, given)

        def match(keys):
            text = F.Text([p for k in keys for p in self.chapters[k]], self.lang, self.bg)
            return visits(F.readings(codes, times, text, F.chain(F.hits(codes, text))), text.paragraphs)
        vs = match(keys)
        more = [k for k in self.keys if k in keys or f"{k[0]}:{k[1]}" in wider]
        if len(more) > len(keys):
            texts = {(f"{x['work']}:{x['section']}", x["p"]): x["text"] for k in keys for x in self.chapters[k]}
            if not any(v["sure"] and v["sec"] in given for v in moves(lasting(vs, texts), self.lang, self.sure)):
                vs = match(more)
        return vs


def spans(text):
    """Where each word of a paragraph is, by the same cut as follow.Text: at spaces, line ends and maqafs."""
    return [m.span() for m in re.finditer(r"[^\s\u05be־]+", text)]


def visits(rows, paragraphs):
    out = []
    for r in rows:
        p = paragraphs[r["i"]]
        w = spans(p["text"])
        read = [round(r["s"], 1), round(r["e"], 1), w[r["w0"]][0], w[r["w1"]][1]]
        sec = f"{p['work']}:{p['section']}"
        last = out[-1] if out else None
        if last and (last["sec"], last["p"]) == (sec, p["p"]) and r["s"] - last["e"] <= VISIT and len(last["reads"]) < 60:
            last["e"] = read[1]
            last["score"] = max(last["score"], r["score"])
            last["words"] += r["w1"] - r["w0"] + 1
            last["reads"].append(read)
        else:
            out.append({"s": read[0], "e": read[1], "sec": sec, "p": p["p"], "score": r["score"],
                        "words": r["w1"] - r["w0"] + 1, "reads": [read]})
    return out


def lasting(vs, texts):
    """The visits without their readings of a word or two; a visit that has no other goes too."""
    out = []
    for v in vs:
        text = texts[v["sec"], v["p"]]
        reads = [r for r in v["reads"] if len(re.findall("[א-ת]", text[r[2]:r[3]])) >= SHORT]
        if reads:
            out.append({**v, "s": reads[0][0], "e": reads[-1][1], "reads": reads,
                        "words": sum(len(spans(text[r[2]:r[3]])) for r in reads)})
    return out


def moves(vs, lang, least=SURE):
    """Mark each visit `sure` or not. A page moves its mark only to a sure one: the match is beyond chance, and a jump
    away from where the class was has six words behind it or is borne out by the next visit."""
    at = None
    for n, v in enumerate(vs):
        near = at and at[0] == v["sec"] and abs(at[1] - v["p"]) <= 1
        after = vs[n + 1] if n + 1 < len(vs) else None
        held = after and after["sec"] == v["sec"] and abs(after["p"] - v["p"]) <= 1 and after["score"] >= least[lang]
        v["sure"] = bool(v["score"] >= least[lang] and (near or held or v["words"] >= 6))
        if v["sure"]:
            at = (v["sec"], v["p"])
    return vs


def placed(a):
    return os.path.join(a.cache, "placed" if a.book == "tanya" else f"placed-{a.book}")


def place(a):
    n, of = map(int, a.part.split("/"))
    book = books.BOOKS[a.book]()
    folder = placed(a)
    os.makedirs(folder, exist_ok=True)
    matchers, done, spoken = {}, 0, T.spoken_langs()
    only = some(a, book)
    for t, f in [x for x in classes(book) if only is None or x[0]["qid"] in only][n - 1::of]:
        out = os.path.join(folder, f"{t['qid'].replace(':', '-')}.json")
        if os.path.exists(out):
            old = T.read_json(out)
            if old["content_id"] == f["content_id"] and old.get("text_id", book.text_id) == book.text_id:
                continue
        doc, content = T.load(job.fetch(f, os.path.join(a.cache, "tr")))
        lang = f["lang"]
        if lang not in matchers:
            matchers[lang] = Book(book, lang)
        grade, _ = T.grade(doc)
        vs = [] if grade == "D" else matchers[lang].place(doc, book.catalog(t), book.wider(t))
        with open(out + ".part", "w", encoding="utf-8") as h:
            json.dump({"qid": t["qid"], "content_id": content, "text_id": book.text_id, "lang": lang, "spoken": spoken.get(t["qid"]) or lang, "grade": grade, "audio_url": doc["audio"]["url"],
                       "audio_sha256": doc["audio"]["sha256"], "audio_s": round(doc["audio"]["duration_s"], 1),
                       "catalog": book.catalog(t), "visits": vs}, h, ensure_ascii=False)
        os.replace(out + ".part", out)
        done += 1
    print(f"part {a.part}: {done} placed")


def shards(folder, name, rows):
    for p in glob.glob(os.path.join(folder, f"{name}-*.jsonl")):
        os.remove(p)
    files, part, size = [], [], 0

    def flush():
        file = f"{name}-{len(files) + 1:03d}.jsonl"
        with open(os.path.join(folder, file), "w", encoding="utf-8", newline="\n") as f:
            f.write("".join(part))
        files.append({"file": file, "rows": len(part)})

    for r in rows:
        line = json.dumps(r, ensure_ascii=False, separators=(",", ":")) + "\n"
        assert len(line) <= 2000, r["qid"]
        if part and size + len(line.encode()) > SHARD:
            flush()
            part, size = [], 0
        part.append(line)
        size += len(line.encode())
    if part:
        flush()
    return files


def seconds(vs):
    return sum(r[1] - r[0] for v in vs for r in v["reads"])


def roles(vs, catalog, chapters, ends):
    """What a class does in each chapter it has a place in (../docs/follow-roles.md) -> {sec: role}. `chapters`: {sec: how many
    paragraphs}, in the order of the book. `ends`: the length of the recording.

    main      it is on this chapter: the catalogs say so, or, when they don't, it reads most from it
    runs_on   it goes on into this chapter from the one before, or finishes this one and goes on to the next
    turns_to  it is on another chapter, and only refers to this one: he opens it and reads from it, or touches it at the edge
    """
    at = {k: i for i, k in enumerate(chapters)}
    secs = {}
    for v in vs:
        secs.setdefault(v["sec"], []).append(v)
    if not secs:
        return {}
    long = {k: seconds(x) for k, x in secs.items()}
    stays = collections.Counter()          # from a place to the next one: he explains between the readings
    for v, after in zip(vs, [*(v["s"] for v in vs[1:]), ends]):
        stays[v["sec"]] += after - v["s"]
    most = max(long, key=long.get)
    out = {k: "main" for k in secs if k in catalog}
    if not out or (long[most] > TAKES_OVER * max(long[k] for k in out) and max(v["score"] for v in secs[most]) >= ELSEWHERE["turns_to"]):
        out[most] = "main"

    def before(a, b):
        """Chapter `a` is read before `b`, but for a line or so."""
        begins = min(v["s"] for v in secs[b])
        return seconds(v for v in secs[a] if v["s"] > begins) <= 0.2 * long[a]

    def next_to(c, k):
        step, ps = at[c] - at[k], [v["p"] for v in secs[c]]
        return stays[c] >= LEARNED and ((step == 1 and min(ps) <= NEAR and before(k, c)) or (step == -1 and max(ps) > chapters[c] - NEAR and before(c, k)))
    while more := [c for c in secs if c not in out and any(next_to(c, k) for k in out)]:
        out.update((c, "runs_on") for c in more)
    return {k: out.get(k, "turns_to") for k in secs}


def settle(vs, catalog, chapters, ends):
    """Take `sure` off the places in a chapter whose best score is too low for what the class does there -> the roles of the others."""
    while True:
        sure = [v for v in vs if v["sure"]]
        role = roles(sure, catalog, chapters, ends)
        weak = {k for k, r in role.items() if k not in catalog and max(v["score"] for v in sure if v["sec"] == k) < ELSEWHERE[r]}
        if not weak:
            return role
        for v in sure:
            v["sure"] = v["sec"] not in weak


def summary(vs, role):
    """What a class's row says of its visits: from the sure ones, except `visits`."""
    secs = collections.OrderedDict()
    sure = [v for v in vs if v["sure"]]
    for v in sure:
        secs.setdefault(v["sec"], []).append(v)
    return {"first": sure[0]["s"] if sure else None, "read_s": round(seconds(sure)), "visits": len(vs),
            "chapters": [{"sec": k, "role": role[k], "paras": len({v["p"] for v in x}), "p0": min(v["p"] for v in x), "p1": max(v["p"] for v in x),
                          "s": min(v["s"] for v in x), "read_s": round(seconds(x))} for k, x in secs.items()]}


def class_rows(d, book, texts):
    """A placed class -> its row, and its visits (none when no place is sure)."""
    assert d.get("text_id", book.text_id) == book.text_id, f"{d['qid']}: placed in another version of the text; run place again"
    vs = moves(lasting(d["visits"], texts), d["lang"], book.sure)
    s = summary(vs, settle(vs, d["catalog"], book.lengths, d["audio_s"]))
    secs = [c["sec"] for c in s["chapters"]]
    status = "timed" if secs else "unusable" if d["grade"] == "D" else "none"
    head = {"qid": d["qid"], "status": status, "lang": (spoken := d.get("spoken", d["lang"])), **({"by": d["lang"]} if spoken != d["lang"] else {}),
            **{k: d[k] for k in ("content_id", "audio_url", "audio_sha256", "audio_s")}, **s, "catalog_agrees": agrees(secs, d["catalog"])}
    return head, [{"qid": d["qid"], **{k: v[k] for k in ("s", "e", "sec", "p", "sure", "score", "reads")}} for v in vs] if secs else []


def agrees(secs, catalog):
    return any(k in catalog for k in secs) if secs and catalog else None


def again(a):
    """`roles`: the committed places of a book, or of all, by the rules and the catalogs of today. Needs the texts and no transcript."""
    given = {t["qid"]: t for t in sources.targets()}
    for name in (books.BOOKS if a.book == "all" else [a.book]):
        book = books.BOOKS[name]()
        folder = os.path.join(DATA, book.folder)
        texts = {(f"{x['work']}:{x['section']}", x["p"]): x["text"] for x in book.paras}
        heads, visits, held = read(folder)
        by = {}
        for v in visits:
            by.setdefault(v["qid"], []).append(v)
        out, kept = [], []
        for h in heads:
            if h["status"] != "timed":
                out.append(h)
                continue
            vs, was = by[h["qid"]], {c["sec"]: c for c in h["chapters"]}
            words = [sum(len(spans(texts[v["sec"], v["p"]][r[2]:r[3]])) for r in v["reads"]) for v in vs]
            vs = moves([{**v, "words": n} for v, n in zip(vs, words)], h.get("by", h["lang"]), book.sure)
            # A class the catalogs no longer have keeps the chapters they gave it.
            catalog = book.catalog(given[h["qid"]]) if h["qid"] in given else [k for k, c in was.items() if c.get("role") == "main"]
            s = summary(vs, settle(vs, catalog, book.lengths, h["audio_s"]))
            secs = [c["sec"] for c in s["chapters"]]
            out.append({**h, **s, "status": "timed" if secs else "none", "catalog_agrees": agrees(secs, catalog)})
            if secs:
                kept += [{k: x for k, x in v.items() if k != "words"} for v in vs]
        save(folder, book, out, kept, held)


def read(folder):
    """The committed (classes, visits, readings held back) of a book."""
    with open(os.path.join(folder, "manifest.json"), encoding="utf-8") as f:
        files = json.load(f)["files"]
    return tuple([r for x in files.get(k, []) for r in books._lines(os.path.join(folder, x["file"]))] for k in ("classes", "visits", "held"))


def save(folder, book, heads, rows, held=()):
    count = collections.Counter((h["lang"], h["status"]) for h in heads)
    files = {"classes": shards(folder, "classes", heads), "visits": shards(folder, "visits", rows), "held": shards(folder, "held", held)}
    with open(os.path.join(folder, "manifest.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump({"version": VERSION, "text": book.name, "text_id": book.text_id, "sure": book.sure,
                   "counts": {f"{k[0]}_{k[1]}": v for k, v in sorted(count.items())}, "files": files}, f, indent=1)
        f.write("\n")
    print(book.name, dict(count), len(rows), "visits,", len(held), "readings held back")


def write(a):
    """The placed classes -> data/follow*/. With --qids, --spoken or --held only those classes, and the rest stays as committed."""
    book = books.BOOKS[a.book]()
    out = os.path.join(DATA, book.folder)
    os.makedirs(out, exist_ok=True)
    texts = {(f"{x['work']}:{x['section']}", x["p"]): x["text"] for x in book.paras}
    only = some(a, book)
    if only == []:
        print(f"{book.name}: no readings are held back")
        return
    names = sorted(glob.glob(os.path.join(placed(a), "*.json"))) if only is None else [os.path.join(placed(a), f"{q.replace(':', '-')}.json") for q in only]
    new = {d["qid"]: class_rows(d, book, texts) for d in map(T.read_json, names)}
    heads, visits, held = {}, {}, []
    if only is not None:
        committed = read(out)
        heads = {h["qid"]: h for h in committed[0]}
        for v in committed[1]:
            visits.setdefault(v["qid"], []).append(v)
        held = [h for h in committed[2] if h["qid"] not in new]
    for q, (head, vs) in new.items():
        heads[q], visits[q] = head, vs
    order = sorted(heads, key=lambda q: q.replace(":", "-") + ".json")
    save(out, book, [heads[q] for q in order], [v for q in order for v in visits.get(q, [])], held)


def some(a, book):
    """The classes --qids, --spoken or --held name, or None for all."""
    if a.held:
        return sorted({h["qid"] for h in read(os.path.join(DATA, book.folder))[2]})
    if a.spoken:
        spoken = T.spoken_langs()
        return [t["qid"] for t, _ in classes(book) if spoken.get(t["qid"]) == a.spoken]
    return a.qids.split(",") if a.qids else None


def learn(a):
    """Count how printed letters come out, over hits beyond doubt in classes placed before, and how often each word is said."""
    source = books.BOOKS[a.book]()
    for lang in a.langs.split(","):
        book, heard = Book(source, lang), np.zeros((22, 22), int)
        said, often = collections.Counter(), np.zeros(22, int)
        chosen = [x for x in classes(source) if x[1]["lang"] == lang]
        chosen = chosen[::max(1, len(chosen) // a.classes)][:a.classes]
        for t, f in chosen:
            doc, _ = T.load(job.fetch(f, os.path.join(a.cache, "tr")))
            codes, _ = F.spoken(doc["segments"], lang)
            often += np.bincount(codes, minlength=22)
            said.update(x for s in doc["segments"] for x in (F.letters(w, lang) for w in s[2].split()) if x)
            text = F.Text([p for k in book.candidates(codes, source.catalog(t)) for p in book.chapters[k]], lang, book.bg)
            for h in F.chain(F.hits(codes, text)):
                if h[0] >= 100:
                    for i, j in F.path(codes, text, h):
                        heard[text.codes[j], codes[i]] += 1
        save_model(lang, heard, often, said, len(chosen))


def save_model(lang, heard, often, said, n):
    total = int(sum(said.values()))
    keep = {w: k for w, k in sorted(said.items()) if k * 4000 >= total}         # rarer words are worth full marks anyway
    with open(os.path.join(MODELS, f"model-{lang}.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump({"note": "made by follow_build.py learn", "classes": n, "letters": F.LETTERS, "total": total,
                   "often": np.asarray(often).tolist(), "heard": np.asarray(heard).tolist(), "counts": keep},
                  f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("do", choices=["place", "write", "roles", "learn"])
    ap.add_argument("--cache", help="place, write, learn: where the transcripts and the placed classes are")
    ap.add_argument("--book", choices=[*books.BOOKS, "all"], default="tanya", help="all: only with roles")
    ap.add_argument("--part", default="1/1")
    ap.add_argument("--qids", help="place, write: only these classes, with commas between")
    ap.add_argument("--spoken", choices=["he", "yi", "en"], help="place, write: only the classes in this language")
    ap.add_argument("--held", action="store_true", help="place, write: only the classes with readings that update.py held back")
    ap.add_argument("--classes", type=int, default=60, help="learn: how many classes of each language")
    ap.add_argument("--langs", default="he,yi")
    a = ap.parse_args()
    if a.do != "roles" and (not a.cache or a.book == "all"):
        ap.error("place, write and learn need --cache, and one book")
    {"place": place, "write": write, "roles": again, "learn": learn}[a.do](a)
