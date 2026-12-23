"""Study guides (../docs/guides.md): fill the times of a chapter from its transcripts, check it, and make a page to
read it on, and write what the sites may show. Guides are in the private repository, guides/<guide_id>/chapter-NN.json.

    python3 -I annotations/scripts/guide.py fill    <chapter.json> <transcripts folder>
    python3 -I annotations/scripts/guide.py check   <chapter.json> <transcripts folder> <results folder>
    python3 -I annotations/scripts/guide.py preview <chapter.json or guide.json> <page.html>
    python3 -I annotations/scripts/guide.py publish <guide.json> <folder>    writes <folder>/<guide_id>/, the copy the sites read, or
                                                                    says what stops it. public.py does it for every guide
                                                                    in config/release.json

The transcripts folder holds <id>.json.gz, <id> being the number of the qid. Nothing here judges whether a block is
true to the class: that takes a reader who has the transcript, and a person who listens.
"""
import argparse
import glob
import html
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import transcript as T  # noqa: E402

BLOCK_KINDS = ("explanation", "question", "mashal", "story", "practice", "aside")
WHOSE = ("source", "teacher", "rebbe", "other", "unclear")
OMIT = ("logistics", "reading", "repetition", "unclear", "sensitive", "personal", "other")
WORDS = {"block": 110, "story": 150, "overview": (50, 110), "summary": 35, "in_maamar": 50, "chapter": 1900}
GAP = 45                                        # seconds of class that may go unmentioned
PAIRS = {"chapter": ("title", "line", "overview"), "section": ("title", "summary", "in_maamar"),
         "block": ("title", "question", "text", "source"), "question": ("q",), "term": ("term", "gloss")}
CLIPS = ("main", "again", "unclear")            # unclear: the class speaks here, and the transcript does not say what
HERE = os.path.dirname(os.path.abspath(__file__))
HEB = re.compile(r"[\u0590-\u05ff]")


def audios(ch):
    for sec in ch["sections"]:
        yield sec["section_id"], sec["audio"]
        for b in sec["blocks"]:
            yield b["block_id"], b["audio"]


def snap(entry, segments):
    """A writer gives the second marks of the first and last line used. s becomes the start of the first line, e the
    end of the last one, and quote its first words, so that the place can be found again in a better transcript.
    An entry that has its quote was filled before and stays: its e is an end by now, and reading it as the start of a
    line would take in the line after it."""
    if entry.get("quote"):
        return entry
    first = min(segments, key=lambda x: abs(x[0] - entry["s"]))
    upto = [x for x in segments if x[0] <= entry["e"] + 0.6] or [first]
    last = max(upto[-1], first, key=lambda x: x[0])
    words, i = [], segments.index(first)
    while len(words) < 6 and i < len(segments):
        words += segments[i][2].split()
        i += 1
    return dict(entry, s=round(first[0], 1), e=round(last[1], 1), quote=" ".join(words[:6]))


def fill(ch, segs):
    for _, entries in audios(ch):
        entries[:] = [snap(a, segs[a["qid"]]) for a in entries]
    return ch


def gaps(ch, segs, longest=GAP):
    """Stretches of class that no block uses and `omitted` does not name, inside the part of each class that the chapter
    covers. `covers` is there because a class can end one chapter of the text and begin the next."""
    out = []
    for c in ch["covers"]:
        qid, segments = c["qid"], [x for x in segs[c["qid"]] if c["s"] <= x[0] < c["e"]]
        used = [(a["s"], a["e"]) for sec in ch["sections"] for b in sec["blocks"] for a in b["audio"] if a["qid"] == qid]
        used += [(o["s"], o["e"]) for o in ch["omitted"] if o["qid"] == qid]
        at = segments[0][0]
        for s, e in sorted(used) + [(segments[-1][1],) * 2]:
            if s - at > longest:
                out.append((qid, round(at), round(s)))
            at = max(at, e)
    return out


def twins(row, kind, where, errors):
    for f in PAIRS[kind]:
        en, he = row.get(f + "_en"), row.get(f + "_he")
        if bool(en) != bool(he):
            errors.append(f"{where}: {f} is in one language only")
        if en and f != "term" and HEB.search(en):
            errors.append(f"{where}: {f}_en holds Hebrew letters")


def count(text):
    return len((text or "").split())


def check(ch, segs, flags):
    """flags: {qid: [the flags of its reading]}. -> (errors, warnings)"""
    err, warn, ids = [], [], []
    twins(ch, "chapter", "chapter", err)
    lo, hi = WORDS["overview"]
    if not lo <= count(ch["overview_en"]) <= hi:
        warn.append(f"overview has {count(ch['overview_en'])} words")
    sections = {s["section_id"] for s in ch["sections"]}
    if not 3 <= len(sections) <= 8:
        warn.append(f"{len(sections)} sections")
    for i, q in enumerate(ch["questions"]):
        twins(q, "question", f"question {i + 1}", err)
        if q["section_id"] not in sections:
            err.append(f"question {i + 1}: no section {q['section_id']}")
    for t in ch["terms"]:
        twins(t, "term", t["term_id"], err)
    handled = [(h["qid"], h["s"], h["e"]) for h in ch["flags_handled"]]
    total = 0
    for sec in ch["sections"]:
        where = sec["section_id"]
        ids.append(where)
        twins(sec, "section", where, err)
        if sec["on_text"] and not sec["in_maamar_en"]:
            err.append(f"{where}: on the text, with no in_maamar")
        for f in ("summary", "in_maamar"):
            if count(sec[f + "_en"]) > WORDS[f]:
                warn.append(f"{where}: {f} has {count(sec[f + '_en'])} words")
        for b in sec["blocks"]:
            where = b["block_id"]
            ids.append(where)
            twins(b, "block", where, err)
            total += count(b["text_en"])
            if b["kind"] not in BLOCK_KINDS:
                err.append(f"{where}: kind {b['kind']}")
            if not b["whose"] or not set(b["whose"]) <= set(WHOSE):
                err.append(f"{where}: whose {b['whose']}")
            if b["kind"] in ("mashal", "story") and not b["title_en"]:
                err.append(f"{where}: a {b['kind']} needs a title")
            if (b["kind"] == "question") != bool(b["question_en"]):
                err.append(f"{where}: a question, and only a question, has question_en")
            if count(b["text_en"]) > WORDS["story" if b["kind"] == "story" else "block"]:
                warn.append(f"{where}: {count(b['text_en'])} words")
            if not b["audio"]:
                err.append(f"{where}: no audio")
            unclear = any(a["role"] == "unclear" for a in b["audio"])
            if not b["text_en"] and not (unclear and (b["title_en"] or b["question_en"])):
                err.append(f"{where}: no text; a place that is not clear has a title and a clip with the role unclear")
            if b["text_en"] and all(a["role"] == "unclear" for a in b["audio"]):
                err.append(f"{where}: its text rests only on a place that is not clear")
            for a in b["audio"]:
                if a["role"] not in CLIPS:
                    err.append(f"{where}: role {a['role']}")
                for f in flags.get(a["qid"], ()):
                    if f["level"] == "note" or f["e"] <= a["s"] or f["s"] >= a["e"]:
                        continue
                    if f["level"] == "hold":
                        err.append(f"{where}: uses {f['s']}-{f['e']}, which is on hold")
                    elif (a["qid"], f["s"], f["e"]) not in handled:
                        err.append(f"{where}: {f['s']}-{f['e']} is flagged {f['category']}; say in flags_handled how")
    for where, entries in audios(ch):
        for a in entries:
            seg = segs.get(a["qid"])
            if not seg or not seg[0][0] <= a["s"] < a["e"] <= seg[-1][1] + 1:
                err.append(f"{where}: {a['s']}-{a['e']} is not in {a['qid']}")
            elif not any(abs(t - a["s"]) < 15 for t in T.Words(seg).find(a.get("quote"))):
                err.append(f"{where}: its quote is not at {a['s']}; run fill")
    covered = {c["qid"] for c in ch["covers"]}
    err += [f"{q} is used, and covers does not name it" for q in sorted(set(segs) - covered)]
    for o in ch["omitted"]:
        if o["reason"] not in OMIT:
            err.append(f"omitted {o['s']}: reason {o['reason']}")
    err += [f"{x} is used twice" for x in sorted({x for x in ids if ids.count(x) > 1})]
    err += [f"{q} {s}-{e}: no block uses it and omitted does not name it" for q, s, e in gaps(ch, segs)]
    if total > WORDS["chapter"]:
        warn.append(f"the blocks have {total} words")
    return err, warn


def clock(s):
    return f"{int(s) // 60}:{int(s) % 60:02d}"


def inline(text):
    return re.sub(r"\*(.+?)\*", r"<i>\1</i>", html.escape(text or "", quote=False))


LABEL = {"en": {"mashal": "Mashal", "story": "Story", "practice": "In practice", "aside": "Aside", "off": "Off the text",
                "in": "In the maamar", "qs": "Questions this chapter answers", "terms": "Terms", "read": "Read chapter {n}",
                "ch": "Chapter {n}", "made": "Machine-made from the recorded classes. The recording is the source. Draft: nobody has listened to check it yet.",
                "again": "again", "class": "Class", "whole": "Read the whole maamar", "chapters": "Chapters", "contents": "Contents",
                "stories": "Stories", "meshalim": "Meshalim", "before": "Before", "after": "Next",
                "unclear": "The transcript wasn't clear enough here."},
         "he": {"mashal": "משל", "story": "סיפור", "practice": "בעבודה", "aside": "הערה", "off": "מחוץ לפנים המאמר",
                "in": "במאמר", "qs": "שאלות שהפרק עונה עליהן", "terms": "מושגים", "read": "לקריאת פרק {n}",
                "ch": "פרק {n}", "made": "נעשה במחשב מתוך השיעורים המוקלטים. ההקלטה היא המקור. טיוטה: עדיין לא נבדק בהאזנה.",
                "again": "שוב", "class": "שיעור", "whole": "לקריאת המאמר כולו", "chapters": "פרקים", "contents": "תוכן",
                "stories": "סיפורים", "meshalim": "משלים", "before": "הקודם", "after": "הבא",
                "unclear": "התמלול לא היה ברור מספיק כאן."}}
SITE = {"chabadorg": "chabad.org", "chabadlibrary": "chabadlibrary.org"}
STYLE = """:root{--bg:#fbf9f4;--ink:#1d1b16;--quiet:#5c5649;--line:#ddd6c6;--link:#3b3f9e}
@media(prefers-color-scheme:dark){:root{--bg:#17160f;--ink:#ece7da;--quiet:#a8a08c;--line:#3a372b;--link:#aab0ff}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 "Frank Ruhl Libre",Georgia,"Times New Roman",serif}
main{max-width:42rem;margin:auto;padding:1rem 1.1rem 4rem}a{color:var(--link)}h1{font-size:1.7rem;line-height:1.25;margin:.4rem 0;font-weight:500}
.quiet,.t{color:var(--quiet);font-size:.85rem}html[lang=en] .he,html[lang=he] .en{display:none}
.toc .quiet{display:block}.toc li{margin-bottom:.6rem}.step{margin-top:2rem;gap:.8rem 1.4rem}
nav{display:flex;flex-wrap:wrap;gap:.4rem 1rem;align-items:center;font-size:.9rem}button{font:inherit;color:var(--link);background:none;border:1px solid var(--line);padding:.35rem .8rem;min-height:2.5rem;cursor:pointer}
details{border-top:1px solid var(--line)}details:last-of-type{border-bottom:1px solid var(--line)}summary{cursor:pointer;padding:.8rem 0;list-style-position:outside;margin-inline-start:1.1rem}
summary b{font-size:1.12rem;font-weight:600;line-height:1.3}summary .quiet{display:block}.body{padding-bottom:1rem}
.in{border-block:1px solid var(--line);padding:.6rem 0;margin:.2rem 0 1rem}.k{color:var(--quiet);font-size:.85rem;margin-inline-end:.4rem}
.b{margin:0 0 1.1rem}.b p{margin:0}.mashal,.story{border-inline-start:2px solid var(--link);padding-inline-start:.9rem}.aside{color:var(--quiet)}
.t{white-space:nowrap}ul{padding-inline-start:1.2rem}dt{font-weight:600}dd{margin:0 0 .4rem}h2{font-size:1.05rem;margin:1.4rem 0 .3rem}
@media print{body{background:#fff;color:#000;font-size:11pt}nav,button{display:none}.page[hidden]{display:block}html[lang=en] .he[hidden],html[lang=he] .en[hidden]{display:none}.page+.page{break-before:page}.b{break-inside:avoid}}"""


def times(b, x, by_qid, unclear=False):
    out = []
    for a in b["audio"]:
        if (a["role"] == "unclear") != unclear:
            continue
        c, at = by_qid.get(a["qid"]), clock(a["s"])
        if c:
            url = html.escape(f"{c['audio_url']}#t={int(a['s'])},{int(a['e'])}")
            at = f'<a href="{url}" target="_blank" rel="noopener">▶ {LABEL[x]["class"]} {c["n"]} · <bdi>{at}</bdi></a>'
        out.append((LABEL[x]["again"] + " " if a["role"] == "again" else "") + at)
    return '<span class="t">' + ", ".join(out) + "</span>"


def block_html(b, x, by_qid):
    lab = f'<span class="k">{LABEL[x][b["kind"]]}</span>' if b["kind"] in LABEL[x] else ""
    head = b["question_" + x] or b["title_" + x]
    head = f"<b>{inline(head)}</b>" if head else ""
    top = f"<p>{lab}{head}</p>" if lab or head else ""
    text = f'<p>{inline(b["text_" + x])} {times(b, x, by_qid)}</p>' if b["text_" + x] else ""
    if any(a["role"] == "unclear" for a in b["audio"]):
        text += f'<p class="quiet">{LABEL[x]["unclear"]} {times(b, x, by_qid, True)}</p>'
    return f'<div class="b {b["kind"]}" id="{x}-{b["block_id"]}">{top}{text}</div>'


def reads(row, x):
    return " · ".join(f'<a href="{html.escape(t["url"])}">{SITE.get(t["site"], t["site"])}</a>' for t in row["text_links"])


def terms_html(terms, x):
    return "<dl>" + "".join(f'<dt>{inline(t["term_" + x])}</dt><dd>{inline(t["gloss_" + x])}</dd>' for t in terms) + "</dl>"


def chapter_html(ch, x, by_qid):
    L, n = LABEL[x], ch["n"]
    out = [f'<p class="quiet">{L["ch"].format(n=n)}</p><h1 id="{x}-ch{n}">{inline(ch["title_" + x])}</h1>',
           f'<p class="quiet">{L["made"]}</p><p>{L["read"].format(n=n)}: {reads(ch, x)}</p><p>{inline(ch["overview_" + x])}</p>',
           f'<h2>{L["qs"]}</h2><ul>' + "".join(f'<li><a href="#{x}-{q["section_id"]}">{inline(q["q_" + x])}</a></li>' for q in ch["questions"]) + "</ul>"]
    for i, s in enumerate(ch["sections"]):
        off = "" if s["on_text"] else f'<span class="k">{L["off"]}</span>'
        opens = f' <span class="quiet" dir="rtl" lang="he">({html.escape(s["opening_words_he"], quote=False)}…)</span>' if s.get("opening_words_he") else ""
        inm = f'<div class="in"><span class="k">{L["in"]}</span>{inline(s["in_maamar_" + x])}{opens}</div>' if s["in_maamar_" + x] else ""
        out.append(f'<details id="{x}-{s["section_id"]}"{" open" if not i else ""}><summary>{off}<b>{inline(s["title_" + x])}</b>'
                   f'<span class="quiet">{inline(s["summary_" + x])} <bdi>{clock(s["audio"][0]["s"])}</bdi></span></summary><div class="body">{inm}'
                   + "".join(block_html(b, x, by_qid) for b in s["blocks"]) + "</div></details>")
    out.append(f'<details><summary><b>{L["terms"]}</b></summary>{terms_html(ch["terms"], x)}</details>')
    return "".join(out)


def front_html(guide, chapters, x):
    """The way in: what the guide is, its chapters, and the stories, meshalim and terms by chapter."""
    L = LABEL[x]
    out = [f'<h1 id="{x}-front">{inline(guide["title_" + x])}</h1><p>{inline(guide["line_" + x])}</p><p class="quiet">{L["made"]}</p>',
           f'<p>{inline(guide["overview_" + x])}</p><p>{L["whole"]}: {reads(guide, x)}</p><h2>{L["chapters"]}</h2><ol class="toc">']
    out += [f'<li value="{c["n"]}"><a href="#{x}-ch{c["n"]}">{inline(c["title_" + x])}</a><span class="quiet">{inline(c["line_" + x])}</span></li>' for c in chapters]
    out.append("</ol>")
    for kind, label in (("story", "stories"), ("mashal", "meshalim")):
        rows = [(c["n"], b) for c in chapters for s in c["sections"] for b in s["blocks"] if b["kind"] == kind]
        out.append(f'<details><summary><b>{L[label]}</b> <span class="k">{len(rows)}</span></summary><ul>' + "".join(
            f'<li><a href="#{x}-{b["block_id"]}">{inline(b["title_" + x])}</a> <span class="k">{L["ch"].format(n=n)}</span></li>' for n, b in rows) + "</ul></details>")
    terms = {t["term_id"]: t for c in reversed(chapters) for t in c["terms"]}
    out.append(f'<details><summary><b>{L["terms"]}</b> <span class="k">{len(terms)}</span></summary>'
               + terms_html(sorted(terms.values(), key=lambda t: t["term_" + x].casefold()), x) + "</details>")
    return "".join(out)


def step_html(chapters, i, x):
    """Before, contents, after: the foot of chapter i."""
    def to(j, mark):
        return f'<a href="#{x}-ch{chapters[j]["n"]}">{mark}: {inline(chapters[j]["title_" + x])}</a>' if 0 <= j < len(chapters) else ""
    L = LABEL[x]
    return f'<nav class="step">{to(i - 1, L["before"])}<a href="#{x}-front">{L["contents"]}</a>{to(i + 1, L["after"])}</nav>'


def preview(ch, classes=(), guide=None):
    """One page with both languages, to review a chapter, or with `guide` and a list of chapters the whole guide: its
    front page, then one chapter at a time on the screen and all of them in print. The sites have their own pages; here
    a time opens the recording at its second."""
    by_qid = {c["qid"]: c for c in classes}
    pages = [lambda x: chapter_html(ch, x, by_qid)] if not guide else (
        [lambda x: front_html(guide, ch, x)]
        + [lambda x, i=i, c=c: chapter_html(c, x, by_qid) + step_html(ch, i, x) for i, c in enumerate(ch)])
    both = "".join(f'<section class="page {x}" lang="{x}" dir="{"rtl" if x == "he" else "ltr"}">{fn(x)}</section>' for fn in pages for x in ("en", "he"))
    script = """const r=document.documentElement,q=s=>[...document.querySelectorAll(s)];
const show=p=>q('.page').forEach(x=>x.hidden=x.lang===p.lang?x!==p:q('.page.'+x.lang).indexOf(x)!==q('.page.'+p.lang).indexOf(p));
const go=()=>{const e=document.getElementById(location.hash.slice(1));if(!e)return;const p=e.closest('.page'),d=e.closest('details');r.lang=p.lang;show(p);if(d)d.open=true;
if(e.tagName==='H1')scrollTo(0,0);else e.scrollIntoView()};
document.getElementById('l').onclick=()=>{r.lang=r.lang==='en'?'he':'en';scrollTo(0,0)};
document.getElementById('a').onclick=()=>{const d=q('.page.'+r.lang+':not([hidden]) details'),o=d.some(x=>!x.open);d.forEach(x=>x.open=o)};
show(q('.page.en')[0]);addEventListener('hashchange',go);go();addEventListener('beforeprint',()=>q('details').forEach(x=>x.open=true));"""
    return (f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<title>{html.escape((guide or ch)["title_en"])}</title><style>{STYLE}</style></head><body><main><nav><button id="l">עברית / English</button>'
            f'<button id="a">Open or close all / פתח או סגור הכל</button></nav>{both}</main><script>{script}</script></body></html>')


def pairs(row, kind):
    return {f"{f}_{x}": row.get(f"{f}_{x}") for f in PAIRS[kind] for x in ("en", "he")}


def shown(ch):
    """A chapter as it may be published: these fields and no others (../data/README.md)."""
    def block(b):
        return {"block_id": b["block_id"], "ord": b["ord"], "kind": b["kind"], **pairs(b, "block"), "whose": b["whose"],
                "audio": [{k: a[k] for k in ("qid", "s", "e", "role")} for a in b["audio"]]}

    def section(s):
        return {"section_id": s["section_id"], "ord": s["ord"], "on_text": s["on_text"], **pairs(s, "section"),
                "opening_words_he": s.get("opening_words_he"), "starts": {k: s["audio"][0][k] for k in ("qid", "s")},
                "blocks": [block(b) for b in s["blocks"]]}
    return {"n": ch["n"], **pairs(ch, "chapter"), "text_links": [{k: t[k] for k in ("site", "url")} for t in ch["text_links"]],
            "class_seconds": ch["class_seconds"], "questions": [{"section_id": q["section_id"], **pairs(q, "question")} for q in ch["questions"]],
            "terms": [{"term_id": t["term_id"], **pairs(t, "term")} for t in ch["terms"]], "sections": [section(s) for s in ch["sections"]]}


def texts(row, where=""):
    """Every written text of a published chapter, with the id it stands under."""
    if isinstance(row, list):
        for x in row:
            yield from texts(x, where)
    elif isinstance(row, dict):
        where = row.get("block_id") or row.get("section_id") or row.get("term_id") or where
        for k, v in row.items():
            if isinstance(v, str) and k[-3:] in ("_en", "_he"):
                yield where, v
            elif isinstance(v, (list, dict)):
                yield from texts(v, where)


def switched_off(guide, off):
    """Its teacher, one of its classes or their source is switched off in config/rights.json."""
    return guide["teacher_id"] in off["speakers"] or any(c["qid"] in off["recordings"] or c["qid"].split(":")[0] in off["sources"] for c in guide["classes"])


def publish(folder, out):
    """-> what stops it, or [] when the guide is written to `out`. A person who is not on an approved list stops it."""
    import names as N
    import public as P
    import results as R
    guide = T.read_json(os.path.join(folder, "guide.json"))
    gid = guide["guide_id"]
    if gid not in P.config("release")["guides"]:
        return [f"{gid} is not in guides in config/release.json"]
    if switched_off(guide, P.config("rights")["off"]):
        return [f"{gid}: its teacher, a class or a source is switched off in config/rights.json"]
    repo = os.path.abspath(os.path.join(folder, "..", ".."))
    allowed, read = N.load(repo) | {N.key(n) for n in guide["names_checked"]["names"]}, {}
    for c in guide["classes"]:
        read[c["qid"]] = R.load(repo, c["qid"], R.current(repo, c["qid"], R.approved(repo)))
    chapters = [shown(T.read_json(os.path.join(folder, f"chapter-{n:02d}.json"))) for n in guide["chapters"]]
    top = {"guide_id": gid, "site": guide["site"], "slug": guide["slug"], "teacher_id": guide["teacher_id"], "piece_sid": guide["piece_sid"], **pairs(guide, "chapter"),
           "text_links": [{k: t[k] for k in ("site", "url")} for t in guide["text_links"]],
           "classes": [{"qid": c["qid"], "n": c["n"], "title_en": c["title_en"], "title_he": c["title_he"], "rough": P.rough(read[c["qid"]][0])} for c in guide["classes"]],
           "chapters": guide["chapters"]}
    people = P.Names({k: [x for _, items in read.values() for x in items[k]] for k in ("mentions", "moments")}, allowed)
    held = [f"{gid} {where}: names a person who is not on an approved list: {text[:120]}" for row in [top, *chapters] for where, text in texts(row) if people.held(text)]
    if held:
        return held
    os.makedirs(os.path.join(out, gid), exist_ok=True)
    for name, row in [("guide", top), *((f"chapter-{c['n']:02d}", c) for c in chapters)]:
        with open(os.path.join(out, gid, name + ".json"), "w", encoding="utf-8", newline="\n") as f:
            json.dump(row, f, ensure_ascii=False, indent=1)
            f.write("\n")
    return []


def main():
    p = argparse.ArgumentParser()
    p.add_argument("command", choices=("fill", "check", "preview", "publish"))
    p.add_argument("chapter")
    p.add_argument("rest", nargs="*")
    a = p.parse_args()
    if len(a.rest) != {"preview": 1, "fill": 1, "check": 2, "publish": 1}[a.command]:
        p.error("see the top of this file for what each command takes")
    if a.command == "publish":
        stops = publish(os.path.dirname(os.path.abspath(a.chapter)), a.rest[0])
        print("\n".join(stops) or "written")
        return 1 if stops else 0
    ch = T.read_json(a.chapter)
    if a.command == "preview":
        folder = os.path.dirname(a.chapter)
        beside = os.path.join(folder, "guide.json")
        guide = ch if "chapters" in ch else T.read_json(beside) if os.path.exists(beside) else None
        if guide is ch:
            ch = [T.read_json(os.path.join(folder, f"chapter-{n:02d}.json")) for n in guide["chapters"]]
        with open(a.rest[0], "w", encoding="utf-8") as f:
            f.write(preview(ch, guide["classes"] if guide else (), guide if isinstance(ch, list) else None))
        return 0
    segs = {}
    for qid in sorted({e["qid"] for _, es in audios(ch) for e in es}):
        with open(os.path.join(a.rest[0], qid.split(":")[1] + ".json.gz"), "rb") as f:
            segs[qid] = T.load(f.read())[0]["segments"]
    if a.command == "fill":
        with open(a.chapter, "w", encoding="utf-8") as f:
            json.dump(fill(ch, segs), f, ensure_ascii=False, indent=1)
            f.write("\n")
        return 0
    flags = {}
    for qid in segs:
        src, i = qid.split(":")
        for name in ch["made"]["readings"]:
            for path in glob.glob(os.path.join(a.rest[1], src, i[-2:], i, name + ".items.json")):
                flags[qid] = T.read_json(path)["flags"]
        if qid not in flags:
            print(f"error: no reading of {qid} is named in made.readings, so its flags are unknown")
            return 1
    err, warn = check(ch, segs, flags)
    print("\n".join([f"error: {x}" for x in err] + [f"warning: {x}" for x in warn]))
    print(f"{len(err)} errors, {len(warn)} warnings")
    return 1 if err else 0


if __name__ == "__main__":
    sys.exit(main())
