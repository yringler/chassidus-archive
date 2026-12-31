"""The checker (../docs/format.md section 6). Says what is wrong with one result, in words an agent can act on.

    python3 -I annotations/scripts/check.py <transcript.json[.gz]> <core.json> <items.json> [--from S --to S]

Nothing here judges whether a summary is true: that is the test's job. It catches broken shape, times that are wrong,
words that were not copied from the transcript, and a transcript that was not read to its end.
"""
import argparse
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import transcript as T  # noqa: E402

LANGS = ("he", "yi", "en")
KINDS = {
    "recording": ("class", "farbrengen", "sicha", "maamar", "story", "announcement", "music", "other"),
    "setting": ("class", "public_event", "private_farbrengen", "unclear"),
    "speakers": ("one", "several_unlabelled", "labelled"),
    "outline": ("intro", "dedication", "logistics", "reading", "explanation", "discussion", "story", "questions",
                "recap", "sicha", "maamar", "niggun", "lchaim", "unclear"),
    "moment": ("story", "mashal", "example", "question", "definition", "vort", "custom", "practical",
               "textual_note"),
    "whose": ("source", "teacher", "rebbe", "student", "unclear"),
    "category": ("women", "other_religions", "other_groups", "named_person", "politics", "crude", "health_legal",
                 "private", "other", "chabad_dispute", "private_matter", "living_person", "dedication"),
}
N, S, B, L, LN = "number", "text", "true/false", "list of texts", "list of numbers"


def opt(t):
    return ("null or", t)


def maybe(t):
    """A field added after v1.0: results written before it do not have it."""
    return ("absent or", t)


def many(d, lo=0, hi=None):
    return ("rows", d, lo, hi)


CORE = {
    "recording": {"kind": KINDS["recording"], "setting": KINDS["setting"], "speakers": KINDS["speakers"],
                  "teacher_heard": opt(S), "teacher_quote": opt(S), "occasion_heard": opt(S), "occasion_quote": opt(S),
                  "part_heard": opt(S), "continues": opt(S), "sessions": LN, "ends_midway": opt(S)},
    "card": opt({"title_en": S, "title_he": S, "line_en": S, "line_he": S, "summary_en": opt(S), "summary_he": opt(S),
                 "questions": many({"q_en": S, "q_he": S, "s": N}, 0, 5), "translates": opt(("all", "some", "none")),
                 "assumes_en": opt(S), "assumes_he": opt(S)}),
    "covers": many({"s": N, "e": N, "work_heard": opt(S), "place_heard": opt(S), "guess": opt(S),
                    "mode": ("reads", "explains", "reviews"), "first_words": opt(S), "last_words": opt(S)}),
    "outline": many({"s": N, "e": N, "kind": KINDS["outline"], "title_en": S, "title_he": S, "gist_en": S, "gist_he": S,
                     "ideas": L, "on_words": opt(S), "place_heard": maybe(opt(S)), "depth": (1, 2, 3), "stands_alone": B}),
    "quality": {"score": (1, 2, 3, 4, 5), "garbled": many({"s": N, "e": N, "note": S}), "insufficient": B},
    "ratings": maybe(opt({"background": (1, 2, 3), "complexity": (1, 2, 3), "kabbalah": (1, 2, 3), "explained": (1, 2, 3)})),
}
RATED = (1, 2)       # the first version of the instructions that asks for ratings
ITEMS = {
    "moments": many({"kind": KINDS["moment"], "s": N, "e": N, "quote": S, "title_en": S, "title_he": S, "gist_en": S,
                     "gist_he": S, "teaches_en": opt(S), "teaches_he": opt(S), "ideas": L, "persons": L,
                     "whose": ("some of", KINDS["whose"]), "adds_en": opt(S), "adds_he": opt(S),
                     "stands_alone": B, "hedged": B, "prompted": B}),
    "citations": many({"s": N, "quote": S, "heard": opt(S), "guess": opt(S), "role": ("quoted", "referenced", "self"),
                       "conf": ("high", "medium", "low")}),
    "mentions": many({"s": N, "type": ("person", "day", "date", "place", "teacher"), "heard": S, "guess": opt(S),
                      "role": opt(("today", "spoken_about"))}),
    "terms_heard": L,
    "flags": many({"s": N, "e": N, "category": KINDS["category"], "level": ("note", "trim", "hold"), "reason": S,
                   "touches": ("some of", ("card", "outline", "moments", "citations", "mentions")), "public_title_en": opt(S),
                   "public_title_he": opt(S), "public_text_en": opt(S), "public_text_he": opt(S)}),
}
STORY = {"extent": ("full", "brief", "alluded"), "basis": ("was_there", "heard_from", "read", "not_said"),
         "heard_from": opt(S), "place": opt(S), "when": opt(S)}
QUESTION = {"answer_en": opt(S), "answer_he": opt(S)}
ID_RE = re.compile(r"\b(?:rid|yt|cn|gu|ba|mg|zi):\d+|\b(?:piece|work|sec|person|concept|year|cal|genre|parsha|rebbe):[\w\u0590-\u05ff]")
NEAR = 45            # seconds between a stated time and where the copied words are
FAR = 180            # the same, when the words were said only once, so there is no doubt where
GAP = 60             # seconds an outline may leave between two sections
END_SHARE = 0.05     # some copied words must come from this last part
SHORT, MEDIUM = 5 * 60, 15 * 60
QUIET = 10           # words a minute: under this a stretch is silence or a niggun, and nobody is asked to account for it
SUNG = 40            # the same for the end of a recording that the outline calls a niggun or l'chaims, or a long unreadable ending

TALK = 10 * 60       # seconds at the end, of talk after the class or of unreadable text, that need no copied words, however dense


def pace(segs, a, b):
    """Words a minute in the lines that start between a and b."""
    return sum(len(T.norm(s[2])) for s in segs if a + 1 < s[0] < b - 1) / max((b - a) / 60, 1e-9)


def fits(v, t, where, err):
    if t is N:
        ok = isinstance(v, (int, float)) and not isinstance(v, bool)
    elif t is S:
        ok = isinstance(v, str) and bool(v.strip())
    elif t is B:
        ok = isinstance(v, bool)
    elif t is L:
        ok = isinstance(v, list) and all(isinstance(x, str) and x.strip() for x in v)
    elif t is LN:
        ok = isinstance(v, list) and all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in v)
    elif isinstance(t, dict):
        if not isinstance(v, dict):
            err.append(f"{where}: must be an object")
            return
        for k in t:
            if k not in v and isinstance(t[k], tuple) and t[k][0] == "absent or":
                continue
            if k not in v:
                err.append(f"{where}: {k} is missing")
            else:
                fits(v[k], t[k], f"{where}.{k}", err)
        extra = sorted(set(v) - set(t))
        if extra:
            err.append(f"{where}: unknown field {', '.join(extra)}")
        return
    elif t[0] == "absent or":
        fits(v, t[1], where, err)
        return
    elif t[0] == "null or":
        if v is not None:
            fits(v, t[1], where, err)
        return
    elif t[0] == "rows":
        if not isinstance(v, list):
            err.append(f"{where}: must be a list")
            return
        if len(v) < t[2] or (t[3] is not None and len(v) > t[3]):
            err.append(f"{where}: {len(v)} rows; allowed {t[2]} to {t[3]}")
        for i, x in enumerate(v):
            fits(x, t[1], f"{where}[{i}]", err)
        return
    elif t[0] == "some of":
        ok = isinstance(v, list) and all(x in t[1] for x in v) and (bool(v) or where.endswith("touches"))
        t = "one or more of " + ", ".join(t[1])
    else:
        ok = any(v == x and type(v) is type(x) for x in t)
        t = "one of " + ", ".join(map(str, t))
    if not ok:
        err.append(f"{where}: {json.dumps(v, ensure_ascii=False)[:60]} should be {t}")


def shape(core, items):
    """Errors of form alone. `quote_s` is written by code and may be there when a saved result is checked again."""
    err = []
    if isinstance(items, dict):
        items = {k: [{f: x for f, x in r.items() if f != "quote_s"} if isinstance(r, dict) else r for r in v]
                 if k in ("moments", "citations") and isinstance(v, list) else v for k, v in items.items()}
    fits(core, CORE, "core", err)
    rows = items.get("moments") if isinstance(items, dict) else None
    plain = items
    if isinstance(rows, list):
        kept = []
        for i, m in enumerate(rows):
            extra = {"story": STORY, "question": QUESTION}.get(m.get("kind"), {}) if isinstance(m, dict) else {}
            if extra:
                fits({k: m[k] for k in extra if k in m}, extra, f"items.moments[{i}]", err)
                m = {k: v for k, v in m.items() if k not in extra}
            kept.append(m)
        plain = dict(items, moments=kept)
    fits(plain, ITEMS, "items", err)
    return err


def unrated(core, instructions):
    """The error, in a list, when a result of instructions that ask for ratings ("v1.2-daily") has none."""
    asked = tuple(map(int, re.match(r"v(\d+)\.(\d+)", instructions).groups())) >= RATED
    if asked and not core.get("ratings") and not core["quality"]["insufficient"]:
        return ["core: ratings is missing; give all four, or set quality.insufficient"]
    return []


def tidy(core, items):
    """Put right, in place, what code can without guessing, so that no agent is asked to: a quote over 8 words keeps its
    first 8, "med" is medium, an empty text is null, nothing under 15 seconds stands alone."""
    def blank(x):
        for k, v in (x.items() if isinstance(x, dict) else enumerate(x) if isinstance(x, list) else ()):
            if isinstance(v, str) and not v.strip():
                x[k] = None
            blank(v)
    blank(core)
    blank(items)
    for part in ("moments", "citations"):
        for r in items.get(part) or []:
            if r.get("conf") == "med":
                r["conf"] = "medium"
            if r.get("stands_alone") and r["e"] - r["s"] < 15:
                r["stands_alone"] = False
            kept, n = [], 0
            for w in (r.get("quote") or "").split():
                if n + len(T.norm(w)) > 8:
                    break
                kept.append(w)
                n += len(T.norm(w))
            if kept:
                r["quote"] = " ".join(kept)
    return core, items


def strings(x, where=""):
    if isinstance(x, str):
        yield where, x
    elif isinstance(x, dict):
        for k, v in x.items():
            yield from strings(v, f"{where}.{k}")
    elif isinstance(x, list):
        for i, v in enumerate(x):
            yield from strings(v, f"{where}[{i}]")


def twins(x, where=""):
    """Errors where a text is in one language only, or the Hebrew one is not Hebrew. Sites show the visitor's language."""
    if isinstance(x, list):
        for i, v in enumerate(x):
            yield from twins(v, f"{where}[{i}]")
    elif isinstance(x, dict):
        for k, v in x.items():
            he = k[:-3] + "_he"
            if k.endswith("_en") and he in x and (v is None) != (x[he] is None):
                yield f"{where}.{he if v else k} is null and its twin is not"
            if k.endswith("_he") and isinstance(v, str) and not T.HEB.search(v):
                yield f"{where}.{k} is not in Hebrew: {v[:40]!r}"
            yield from twins(v, f"{where}.{k}")


def check(doc, core, items, lo=0.0, hi=None, window=False):
    """-> (errors, warnings, fixes). fixes = {"moments[3].s": seconds}: start times, and the ends of covers, that the
    copied words settle. Each moment and citation also gets `quote_s`, where its copied words are, in the fixes."""
    err, warn, fix = shape(core, items), [], {}
    if err:
        return err, warn, fix
    err += list(twins(core, "core")) + list(twins(items, "items"))
    segs = T.cut(doc["segments"], lo, hi if hi is not None else 1e12)
    end = hi if hi is not None else doc["audio"]["duration_s"]
    words, length = T.Words(segs), end - lo
    outline = core["outline"]
    first = min(lo, segs[0][0]) if segs else lo             # the first line of a window may start before it
    for rows in (core["covers"], outline, items["moments"], items["flags"], core["quality"]["garbled"], items["citations"],
                 items["mentions"]):
        for r in rows:
            if first - 1 <= r["s"] < lo:
                r["s"] = lo
    core["recording"]["sessions"] = [lo if first - 1 <= s < lo else s for s in core["recording"]["sessions"]]

    for where, rows in (("covers", core["covers"]), ("outline", outline), ("moments", items["moments"]),
                        ("flags", items["flags"]), ("garbled", core["quality"]["garbled"])):
        for i, r in enumerate(rows):
            if end < r["e"] <= end + 60:        # rounded up past the end
                r["e"] = end
            if where in ("garbled", "flags") and r["e"] == r["s"]:         # one line
                r["s"], r["e"] = max(lo, r["s"] - 1), min(end, r["s"] + 5)
            if not lo - 1 <= r["s"] < r["e"] <= end + 5:
                err.append(f"{where}[{i}]: {r['s']}-{r['e']} is not a stretch inside {lo:.0f}-{end:.0f}")
    for where, rows in (("citations", items["citations"]), ("mentions", items["mentions"]),
                        ("card.questions", (core["card"] or {}).get("questions", []))):
        for i, r in enumerate(rows):
            if not lo - 1 <= r["s"] <= end + 5:
                err.append(f"{where}[{i}]: {r['s']} is outside {lo:.0f}-{end:.0f}")

    for r in items["moments"] + items["citations"]:          # a letter copied wrong: put the transcript's words back
        if not words.find(r["quote"]):
            r["quote"] = words.close(r["quote"], r["s"]) or r["quote"]
    for c in core["covers"]:
        for k, at in (("first_words", c["s"]), ("last_words", c["e"])):
            if c[k] and not words.find(c[k]):
                c[k] = words.close(c[k], at) or c[k]
    for i, o in enumerate(outline):             # a place he did not say in the section is not his: leave it out
        q = o.get("place_heard")
        if q and not any(o["s"] - NEAR <= t <= o["e"] + 1 for t in words.find(q)):
            o["place_heard"] = None
            warn.append(f"outline[{i}]: place_heard {q!r} is not said there; left out")
    last = 0.0
    for where, rows in (("moments", items["moments"]), ("citations", items["citations"])):
        for i, r in enumerate(rows):
            n = len(T.norm(r["quote"]))
            if n == 2 and where == "moments":           # one word short: the transcript's next word completes it
                r["quote"] = words.longer(r["quote"], r["s"]) or r["quote"]
                n = len(T.norm(r["quote"]))
            inside = [t for t in words.find(r["quote"]) if r["s"] - 1 <= t <= r.get("e", 0) + 1]
            at = inside[0] if inside else words.nearest(r["quote"], r["s"])
            if not (2 if where == "citations" else 3) <= n <= 8:       # a source's name can be two words
                err.append(f"{where}[{i}]: quote has {n} words; copy 3 to 8")
            elif at is None:
                err.append(f"{where}[{i}]: these words are not in the transcript: {r['quote']!r}")
            elif inside:                        # anywhere inside the moment will do: its start stands
                fix[f"{where}[{i}].quote_s"] = round(at, 1)
                last = max(last, at)
            elif abs(at - r["s"]) > (FAR if len(words.find(r["quote"])) == 1 else NEAR):
                err.append(f"{where}[{i}]: the quote is at {at:.0f}, not {r['s']}")
            else:
                fix[f"{where}[{i}].s"] = fix[f"{where}[{i}].quote_s"] = round(at, 1)
                last = max(last, at)
    for m in items["mentions"]:                 # a name or a place where it was said also shows the end was read
        at = words.nearest(m["heard"], m["s"])
        if at is not None and abs(at - m["s"]) <= NEAR:
            last = max(last, at)
    for g in core["quality"]["garbled"]:        # so do the words it quotes from a garbled line
        for q in re.findall(r'"([^"]+)"', g["note"]):
            at = words.nearest(q, g["s"]) if len(T.norm(q)) > 1 else None
            if at is not None and abs(at - g["s"]) <= NEAR:
                last = max(last, at)
    for i, c in enumerate(core["covers"]):
        for k in ("first_words", "last_words"):
            if c[k] and not words.find(c[k]):
                err.append(f"covers[{i}]: {k} are not in the transcript: {c[k]!r}")
            elif c[k]:
                at = words.nearest(c[k], c["e"] if k == "last_words" else c["s"])
                last = max(last, at)
                if k == "last_words" and c["s"] < at < c["e"]:      # the reading ends there, not where the class does
                    fix[f"covers[{i}].e"] = round(min(c["e"], at + 10), 1)
    for s in core["recording"]["sessions"]:
        if not lo - 1 <= s <= end:
            err.append(f"recording.sessions: {s} is outside {lo:.0f}-{end:.0f}")
    for k in ("teacher", "occasion"):
        q = core["recording"][f"{k}_quote"]
        if core["recording"][f"{k}_heard"] and not q:
            err.append(f"recording.{k}_heard needs {k}_quote")
        if q and not words.find(q):
            err.append(f"recording.{k}_quote is not in the transcript: {q!r}")

    insufficient = core["quality"]["insufficient"]
    if length >= MEDIUM and not insufficient:
        if not outline:
            err.append("outline is empty")
        prev = lo
        for i, o in enumerate(outline):
            if o["s"] < prev - 1:
                err.append(f"outline[{i}] starts at {o['s']}, before the last one ends ({prev})")
            elif o["s"] > prev + GAP and pace(segs, prev, o["s"]) >= QUIET:
                err.append(f"outline leaves {prev:.0f}-{o['s']:.0f} out")
            if len(o["ideas"]) > 3:
                err.append(f"outline[{i}]: at most 3 ideas")
            prev = o["e"]
        final = segs[-1][1] if segs else end
        if outline and prev < final - GAP:
            err.append(f"outline stops at {prev:.0f}; the speech goes on to {final:.0f}")
    elif length < MEDIUM and outline:
        err.append("a recording under 15 minutes has no outline: leave the list empty")
    if window:                      # one part of a long recording: its card is written from the joined parts
        core["card"] = None
    card = core["card"]
    if not window and not card and not insufficient:
        err.append("card is null; write it, or set quality.insufficient")
    if card and length < SHORT and (card["summary_en"] or card["summary_he"]):
        err.append("a recording under 5 minutes has a title and one line only: summaries null")
    if card and length >= SHORT and not (card["summary_en"] and card["summary_he"]):
        err.append("card needs summary_en and summary_he")
    for k, most, soft in (("line_en", 40, 25), ("summary_en", 120, 90)):
        n = len((card or {}).get(k, "").split()) if (card or {}).get(k) else 0
        if n > soft:
            (err if n > most else warn).append(f"card.{k} has {n} words; at most {soft}")
    if length >= MEDIUM and not insufficient and segs:
        words_end = segs[-1][1]                 # below, line starts are rounded: the pages show whole seconds, and so do the sections
        sung = None
        for o in reversed(outline):             # an ending that is only sung, or l'chaims called out, has nothing to copy
            if o["kind"] not in ("niggun", "lchaim"):
                break
            sung = o["s"]
        if sung is not None and pace(segs, sung, words_end) < SUNG:
            words_end = max([s[1] for s in segs if round(s[0]) < sung] or [lo])
        o = outline[-1] if outline else None    # nor has talk or a dedication after the class, marked as such and as a part to cut off
        if o and o["kind"] in ("logistics", "dedication") and words_end - TALK <= o["s"] < words_end and any(
                f["level"] in ("trim", "hold") and f["s"] < o["e"] and f["e"] > o["s"] for f in items["flags"]):
            words_end = max([s[1] for s in segs if round(s[0]) < o["s"]] or [lo])
        for g in sorted(core["quality"]["garbled"], key=lambda g: -g["s"]):     # nor has an ending of words that make no sense,
            if g["s"] < words_end <= g["e"] + GAP and (words_end - TALK <= g["s"] or pace(segs, g["s"], words_end) < SUNG):
                words_end = max([s[1] for s in segs if round(s[0]) < g["s"]] or [lo])       # in one stretch or several in a row
        if last < words_end - max(END_SHARE * length, 90):
            err.append(f"nothing was copied from the last part (after {words_end - max(END_SHARE * length, 90):.0f}). Read to the "
                       "end, then set last_words of the last covers row, or a citation or moment from there")

    for i, f in enumerate(items["flags"]):
        if f["level"] == "trim" and not f["public_text_en"]:
            err.append(f"flags[{i}]: trim needs public_text_en and public_text_he")
        if f["level"] != "note" and not (f["public_title_en"] and f["public_title_he"]):
            err.append(f"flags[{i}]: {f['level']} needs public_title_en and public_title_he")
    if len(items["terms_heard"]) > 10:
        err.append("terms_heard: at most 10")
    for where, s in list(strings(core, "core")) + list(strings(items, "items")):
        if ID_RE.search(s):
            err.append(f"{where}: looks like an archive id: {s[:40]!r}. Write what was heard")

    alone = [m["stands_alone"] for m in items["moments"]]
    if len(alone) >= 6 and sum(alone) > len(alone) / 2:
        warn.append(f"stands_alone is true for {sum(alone)} of {len(alone)} moments")
    if length >= MEDIUM and not items["flags"]:
        warn.append("no flags")
    prose = [o["gist_en"] for o in outline]
    if len(prose) >= 4 and sum("the teacher" in p.lower() or "the class" in p.lower() for p in prose) > len(prose) / 2:
        warn.append("most gists describe the teacher or the class; say what is taught")
    for where, s in list(strings(core["card"], "card")) + list(strings(outline, "outline")) + \
            list(strings(items["moments"], "moments")):
        if where.rsplit(".", 1)[-1].endswith("_en"):
            if T.HEB.search(s):
                warn.append(f"{where}: Hebrew letters in English prose")
            if re.search(r"\bGod\b", s):
                warn.append(f"{where}: write G-d")
        if where.endswith("_he") and "השיעור לומד" in s:
            warn.append(f"{where}: write בשיעור נלמד")
    return err, warn, fix


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("transcript")
    ap.add_argument("core")
    ap.add_argument("items")
    ap.add_argument("--from", dest="lo", type=float, default=0.0)
    ap.add_argument("--to", dest="hi", type=float)
    ap.add_argument("--window", action="store_true")
    a = ap.parse_args(argv)
    with open(a.transcript, "rb") as f:
        doc, _ = T.load(f.read())
    core, items = (T.read_json(p) for p in (a.core, a.items))
    tidy(core, items)
    err, warn, _ = check(doc, core, items, a.lo, a.hi, a.window)
    for x in err:
        print("ERROR", x)
    for x in warn:
        print("warn ", x)
    print(f"{len(err)} errors, {len(warn)} warnings")
    return 1 if err else 0


if __name__ == "__main__":
    sys.exit(main())
