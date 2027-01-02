"""What the classes read or quote, in every sefer here, whatever they are filed under -> ../data/quoted/ (../docs/quoted.md).

    python3 texts/scripts/quoted.py find  --cache DIR [--book tanya] [--jobs 4] [--minutes 9]   # repeat until it says 0 left
    python3 texts/scripts/quoted.py write --cache DIR [--book tanya]                            # DIR -> data/quoted/
    python3 texts/scripts/quoted.py chance --cache DIR --classes 60                             # how much of it is chance

`find` takes every class that is spoken in English and has a transcript by the Hebrew model (follow-english.md). It goes on where it
stopped. `write` replaces the rows of the books it is given (all, or --book) and leaves the others as committed: a sefer added to
books.py needs only `find --book NEW` and `write --book NEW`.

follow_build.py asks which words of a class's own sefer are read, and aligns the whole class with whole chapters. Here every
sefer is asked about every class, so first only runs of RUN letters that are in few paragraphs are looked up, and only that paragraph,
with the one before and after it, is aligned with the WINDOW seconds around them. The alignment, its scores and the rules for a reading are follow.py's and follow_build.py's.
"""
import argparse
import bisect
import collections
import json
import multiprocessing
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import books              # noqa: E402
import follow as F        # noqa: E402
import follow_build as B  # noqa: E402  (puts annotations/scripts and transcripts/scripts on the path)
import job                # noqa: E402
import sources            # noqa: E402
import transcript as T    # noqa: E402
import wanted             # noqa: E402

OUT = os.path.join(B.DATA, "quoted")
VERSION = 1
RUN, FEW, TOGETHER = 8, 4, 10  # letters in a run; in at most so many paragraphs of the sefer; seconds between two different runs of one
WINDOW = 120                  # seconds aligned before and after the runs
KEEP = 50                     # the least score kept; 80 is where nearly all are real (follow-roles.md, "Matches too weak to keep")


class Finder:
    def __init__(self, name, backwards=False):
        self.book = books.BOOKS[name]()
        if backwards:                        # a text with the same words that nobody reads: what is found in it is chance
            for x in self.book.paras:
                x["text"] = " ".join(x["text"].split()[::-1])
        self.bg, self.near = B.background("he"), {}
        self.chapters = list(self.book.chapters().values())
        alone = {(c, i): F.Text([p], "he", self.bg) for c, ps in enumerate(self.chapters) for i, p in enumerate(ps)}
        self.runs = {k: v for k, v in F.index({k: t for k, t in alone.items() if len(t.codes) >= RUN}, RUN).items() if len(v) <= FEW}
        self.texts = {(f"{x['work']}:{x['section']}", x["p"]): x["text"] for x in self.book.paras}

    def around(self, at):
        """The paragraph with its neighbours in the chapter, as one text."""
        if at not in self.near:
            c, i = at
            self.near[at] = F.Text(self.chapters[c][max(0, i - 1):i + 2], "he", self.bg)
        return self.near[at]

    def windows(self, codes, times):
        """{paragraph: [(first letter, last letter)]} of the class worth aligning."""
        np = F.np
        if len(codes) < RUN:
            return {}
        said = np.convolve(codes.astype(np.int64), (22 ** np.arange(RUN))[::-1], "valid").astype(np.int64).tolist()
        at = collections.defaultdict(list)
        for i, k in enumerate(said):
            for c in self.runs.get(k, ()):
                at[c].append((float(times[i]), k))
        out, ts = {}, [float(t) for t in times]
        for c, xs in at.items():
            xs = [x for n, x in enumerate(xs) if any(y[1] != x[1] and abs(y[0] - x[0]) <= TOGETHER for y in (*xs[max(0, n - 1):n], *xs[n + 1:n + 2]))]
            if not xs:
                continue
            groups = [[xs[0]]]
            for x in xs[1:]:
                if x[0] - groups[-1][-1][0] <= 2 * WINDOW:
                    groups[-1].append(x)
                else:
                    groups.append([x])
            out[c] = [(bisect.bisect_left(ts, g[0][0] - WINDOW), bisect.bisect_right(ts, g[-1][0] + WINDOW)) for g in groups]
        return out

    def find(self, codes, times):
        """-> sure places [{s, e, sec, p, score, words, reads}], in the order of the class."""
        out = []
        for c, ws in self.windows(codes, times).items():
            text = self.around(c)
            for a, b in ws:
                vs = B.visits(F.readings(codes[a:b], times[a:b], text, F.chain(F.hits(codes[a:b], text))), text.paragraphs)
                out += [v for v in B.moves(B.lasting(vs, self.texts), "he", self.book.sure) if v["sure"] and v["score"] >= KEEP]
        best = {}                            # a place found from two neighbouring paragraphs
        for v in out:
            k = (v["sec"], v["p"], round(v["s"] / 10))
            if k not in best or v["score"] > best[k]["score"]:
                best[k] = v
        return sorted(best.values(), key=lambda v: (v["s"], v["sec"], v["p"]))


def classes():
    """[transcript row]: every class spoken in English, by the Hebrew model."""
    spoken = T.spoken_langs()
    rows = [r for r in sources.jsonl("transcripts/data/files/*/*.jsonl") if r["lang"] == "he" and spoken.get(r["qid"]) == "en"]
    files, _ = wanted.choose(rows, {})
    drop = {t["qid"] for t in sources.targets() if "genre:rebbe_voice" in t["genre"]}
    return [files[q] for q in sorted(files) if q not in drop]


_finders = {}


def one(x):
    f, todo, cache = x
    doc, content = T.load(job.fetch(f, os.path.join(cache, "tr")))
    codes, times = F.spoken(doc["segments"], "he")
    bad = T.grade(doc)[0] == "D"
    for name in todo:
        if name not in _finders:
            _finders[name] = Finder(name)
        m = _finders[name]
        path = place(cache, name, f["qid"])
        with open(path + ".part", "w", encoding="utf-8") as h:
            json.dump({"qid": f["qid"], "content_id": content, "text_id": m.book.text_id, "audio_s": round(doc["audio"]["duration_s"], 1),
                       "unusable": bad, "places": [] if bad else m.find(codes, times)}, h, ensure_ascii=False)
        os.replace(path + ".part", path)


def place(cache, name, qid):
    return os.path.join(cache, "quoted-" + name, qid.replace(":", "-") + ".json")


def current(path, content, text_id):
    if not os.path.exists(path):
        return False
    d = T.read_json(path)
    return (d["content_id"], d["text_id"]) == (content, text_id)


def find(a, names):
    end, ids = time.time() + a.minutes * 60, {n: books.BOOKS[n]().text_id for n in names}
    for n in [*names]:
        os.makedirs(os.path.join(a.cache, "quoted-" + n), exist_ok=True)
    jobs = []
    for f in classes():
        todo = [n for n in names if not current(place(a.cache, n, f["qid"]), f["content_id"], ids[n])]
        if todo:
            jobs.append((f, todo, a.cache))
    done = 0
    with multiprocessing.Pool(a.jobs) as pool:
        for _ in pool.imap_unordered(one, jobs, 4):
            done += 1
            if time.time() > end:
                pool.terminate()
                break
    print(f"{done} classes searched, {len(jobs) - done} left", flush=True)


def by_chance(x):
    f, cache = x
    doc, _ = T.load(job.fetch(f, os.path.join(cache, "tr")))
    codes, times = F.spoken(doc["segments"], "he")
    out = []
    for back in (False, True):
        for name in books.BOOKS:
            if (name, back) not in _finders:
                _finders[name, back] = Finder(name, back)
        out.append([v["score"] for v in apart([v for name in books.BOOKS for v in _finders[name, back].find(codes, times)])])
    return doc["audio"]["duration_s"], out


def chance(a):
    """Places an hour by score, in the texts and in the same texts with the words of each paragraph in reverse order."""
    import random
    fs = random.Random(a.seed).sample(classes(), a.classes)
    with multiprocessing.Pool(a.jobs) as pool:
        got = list(pool.imap_unordered(by_chance, [(f, a.cache) for f in fs]))
    hours = sum(g[0] for g in got) / 3600
    print(f"{len(got)} classes, {hours:.1f} hours")
    for lo, hi in ((50, 60), (60, 80), (80, 10 ** 9)):
        n = [sum(lo <= s < hi for g in got for s in g[1][k]) for k in (0, 1)]
        print(f"  score {lo}{'+' if hi > 999 else f' to {hi - 1}'}: {n[0]} in the texts, {n[1]} in the reversed ones")


def apart(places):
    """One place for one stretch of speech: where several texts have the words said, the best match stands, and `also` names the others."""
    out = []
    for v in sorted(places, key=lambda v: -v["score"]):
        twin = next((w for w in out if overlap(v, w) > 0.5), None)
        if twin:
            if v["sec"] != twin["sec"] and v["sec"] not in twin["also"] and len(twin["also"]) < 5:
                twin["also"].append(v["sec"])
        else:
            out.append({**v, "also": []})
    return sorted(out, key=lambda v: (v["s"], v["sec"], v["p"]))


def overlap(a, b):
    """The share of the shorter reading's seconds in which both are read."""
    both = sum(max(0, min(x[1], y[1]) - max(x[0], y[0])) for x in a["reads"] for y in b["reads"])
    return both / max(0.1, min(B.seconds([a]), B.seconds([b])))


def write(a, names):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, "manifest.json")
    old = T.read_json(path) if os.path.exists(path) else {"books": {}, "files": {}}
    was = {k: [r for x in old["files"].get(k, []) for r in books._lines(os.path.join(OUT, x["file"]))] for k in ("classes", "places")}
    kept = collections.defaultdict(list)
    for v in was["places"]:
        if v["book"] not in names:
            kept[v["qid"]].append(v)
    ids, heads, rows = {n: books.BOOKS[n]().text_id for n in names}, [], []
    for f in classes():
        q, mine, head = f["qid"], [], None
        for n in names:
            d = T.read_json(place(a.cache, n, q))
            assert (d["content_id"], d["text_id"]) == (f["content_id"], ids[n]), f"{q}: run find again for {n}"
            head = head or {"qid": q, "content_id": d["content_id"], "audio_s": d["audio_s"], "unusable": d["unusable"]}
            mine += [{"book": n, **v} for v in d["places"]]
        mine = apart(mine + kept[q])
        heads.append({**head, "places": len(mine), "strong": sum(v["score"] >= 80 for v in mine), "books": sorted({v["book"] for v in mine if v["score"] >= 80})})
        rows += [{"qid": q, **{k: v[k] for k in ("book", "s", "e", "sec", "p", "score", "also", "reads")}} for v in mine]
    text_ids = {**old["books"], **ids}
    files = {"classes": B.shards(OUT, "classes", heads), "places": B.shards(OUT, "places", rows)}
    strong = [h for h in heads if h["strong"]]
    by = collections.Counter(b for h in heads for b in h["books"])
    with open(path, "w", encoding="utf-8", newline="\n") as h:
        json.dump({"version": VERSION, "books": {n: text_ids[n] for n in books.BOOKS if n in text_ids}, "keep": KEEP,
                   "counts": {"classes": len(heads), "unusable": sum(x["unusable"] for x in heads), "with_a_place": sum(x["places"] > 0 for x in heads),
                              "with_a_strong_place": len(strong), "places": len(rows), "strong_places": sum(x["strong"] for x in heads),
                              "classes_by_book": dict(sorted(by.items()))}, "files": files}, h, indent=1)
        h.write("\n")
    print(json.dumps(T.read_json(path)["counts"]))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("cmd", choices=("find", "write", "chance"))
    ap.add_argument("--cache", required=True)
    ap.add_argument("--book", choices=list(books.BOOKS), action="append")
    ap.add_argument("--jobs", type=int, default=os.cpu_count())
    ap.add_argument("--minutes", type=float, default=1e6, help="find: stop after so long; run it again to go on")
    ap.add_argument("--classes", type=int, default=60, help="chance: how many classes, at random")
    ap.add_argument("--seed", type=int, default=1)
    a = ap.parse_args()
    if a.cmd == "chance":
        return chance(a)
    (find if a.cmd == "find" else write)(a, a.book or list(books.BOOKS))


if __name__ == "__main__":
    main()
