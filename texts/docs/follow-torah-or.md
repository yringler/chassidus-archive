# Follow along in Torah Or

Where in the printed text of Torah Or a class is, second by second: the whole sefer, with its supplements. The matching is the one built for Tanya ([follow.md](follow.md)). What is new is how the text is cut into maamarim, and a second try for classes that seem to be filed wrongly.

**Nothing on the sites uses it.** It is in a folder of its own, `data/follow_torah_or/`, that no site reads. The owner's decision (2026-12-24): this is data matching only, and showing it waits for the npm package with Sefaria's texts from his Emunas app.

**The text is not in the repository** (owner, 2026-12-24: it is too much of it). `scripts/fetch.py` and `build_maamarim.py` make it in `work/`, which git ignores. What is kept is where things are in it.

## The result (2026-12-24)

| | Classes tried | With sure places | None found | Transcript unusable | Hours of the timed classes | Of them, sure reading |
|---|---|---|---|---|---|---|
| Hebrew | 808 | 797 | 11 | 0 | 362 | 84 |
| Yiddish | 529 | 513 | 15 | 1 | 430 | 56 |

11,844 stays on a paragraph, 10,916 of them sure. These are all the Hebrew and Yiddish classes on Torah Or that have a full transcript. Another 44 are in English and 147 had no transcript.

## Cutting the text into maamarim

Sefaria has the Kehot text (CC-BY-NC, the version Tanya comes from) as numbered chapters with no titles. chabad.org's contents (`chabadorg/data/nodes`, book 5899302) lists the maamarim in order, and our own pieces are already linked to its ids (`data/links/early.jsonl`). Both divide the sefer into the same 31 parts: 24 of the parshiyos and special readings, and 7 supplements.

| | |
|---|---|
| **Derived** | `data/torah_or-maamarim.jsonl`: the paragraph where each entry of the contents begins and ends |
| **From** | `title_he` and `ord` in `chabadorg/data/nodes`, and the opening words of Sefaria's paragraphs |
| **By** | `place` in `scripts/build_maamarim.py`, tested in `test_maamarim.py`. No language model |
| **Why from text** | Sefaria gives no titles, and the contents gives no place in Sefaria's text |

The rule: a title matches a paragraph by the share of its words that the paragraph opens with. An abbreviation may stand for the words it shortens (`ע"ז`, "על זה"), one letter may be a misprint (the contents has "למסעיר" for "למסעיו"), `גו'` in a title stands for words left out, a few words may be passed over at a small cost, and a note in brackets before the opening may be ignored. Of all ways to place the entries of a part **in order**, the one with the best sum wins, and beginning one of Sefaria's chapters counts in favor. The order is what tells several maamarim called "ביאור על הנ"ל" apart. `likeness` is that share, so a later run can see for itself which places to accept.

**153 of the 154 entries have a place, and each of Sefaria's chapters begins one.** 141 are `sure`. The others are `likely`: their titles differ from the opening, or they begin in the middle of a chapter. An AI agent read those openings; nobody else has.

- **One was wrong** and is set by hand (`READ` in `scripts/torah_or_parts.py`, `method` `read`): "ערבים עלי" in Shemos was put at a later quotation of the same words.
- **One has no place:** "להבין שרש כל הדברים הנ"ל" in the supplement to Vayechi. No paragraph there opens with it. The supplement to Shemos has a maamar with that opening, so the contents may list it twice.

## How accurate

**Against chance.** Classes were matched with their own maamar and with text of the same length from other parts of Torah Or, where every match is false. 40 random classes a language, none of them on Miketz, which was used to choose the Yiddish limit:

| Score at least | Hebrew, own | Hebrew, wrong text | Yiddish, own | Yiddish, wrong text |
|---|---|---|---|---|
| 26 | 45.4 | 0.64 | 28.2 | 0.84 |
| 30 | 32.7 | 0.23 | 21.5 | 0.22 |
| 34 | 26.1 | 0.17 | 17.7 | 0.09 |
| 40 | 21.1 | 0.06 | 15.2 | 0.03 |

(Matches an hour.) Tanya's limits are 34 for Hebrew and 26 for Yiddish. Yiddish is 30 here, because in the trial on Miketz 26 let in 1.5 false matches an hour. With the whole rule for `sure`:

| | Hours | Sure stays, own maamar | Sure stays, wrong text |
|---|---|---|---|
| Hebrew | 17.2 | 256 (12,576 seconds of reading) | 2 (19 seconds) |
| Yiddish | 32.0 | 333 (13,911 seconds) | 7 (216 seconds) |

The test gives a class one maamar to match. In the real run it has several to choose from, so there is more room for chance than these numbers show.

**Read against the transcript.** Random sure readings: 80 from Miketz, then 80 from the rest of the sefer. An AI agent, not a person, compared the marked words with what the transcript has at that second. Nobody listened.

| | Checked | Plainly the same words | Doubtful or wrong | Tanya, same check |
|---|---|---|---|---|
| Hebrew | 80 | 69 | 11 | 48 of 50 |
| Yiddish | 80 | 73 | 7 | 39 of 40 |

In most of the 18 the teacher is retelling the line in his own words, so the place is right and the marked words are not exact. About five look like the wrong place. Hebrew is weaker than Tanya, about 86% against 96%.

**The maamar.** Taking the one with the most words read:

| | Classes | The catalog's maamar | Another | The catalog gives none | No sure place |
|---|---|---|---|---|---|
| Hebrew | 808 | 598 | 64 | 135 | 11 |
| Yiddish | 529 | 455 | 15 | 43 | 16 |

So where the catalogs name a maamar and the matching finds one, they agree in 1,053 of 1,132 classes. In 20 of the other 79 the catalog's maamar is read too, only less.

**Which maamarim are tried:** as for Tanya, the catalog's, its neighbors and the three that share the most with the class. When that finds nothing sure in the catalog's maamar, or the catalog names none, the whole parsha is tried too (`wider` in `scripts/books.py`). That was added after the first full run missed places in misfiled classes; it brought in 5 more classes.

## What it found in the catalogs

Nobody has listened. In 59 classes the catalog's maamar had no sure place at all. 35 of them read from another maamar, and those are now filed there; 24 are left as they were.

**Another maamar, 35 classes, corrected 2026-12-24** (owner: the transcripts settle it; refile and note the source). None of them has a sure place in the maamar the catalog gave. Each now has the maamar it reads, with `piece_method` `transcript`, and what the catalog said is kept beside it: `piece_raw_sid` in `unified/data/recordings` and `source_title` in `recording_facts`, or `chasidut/data/refiled.json` for the `cn:` classes. The decisions, each with the words and paragraphs that were read, are in `unified/data/overrides/pieces.json` (25 classes) and `chasidut/data/overrides/pieces.json` (10). A title that named the wrong maamar names the right one now (`title_method` `transcript`, 27 titles).

| Classes | The catalogs said | They read from |
|---|---|---|
| `rid:1003424` to `rid:1003433` (`…430` rests on one short reading, 16 words, that falls between its neighbours') | Miketz, ענין חנוכה | ת"ר מצות נר חנוכה, the maamar after it |
| `rid:6552` to `rid:6558` | Miketz, ת"ר מצות נר חנוכה | נר חנוכה מצוה להניחה |
| `cn:6679`, `6684`, `6688`, `6702`, `6712`, `6714`, `6718`, `rid:1008708`, `1010415`, `1013506` to `1013509` | Megillas Esther, חייב אינש לבסומי (entry 12) | the other חייב אינש לבסומי (entry 8) |
| `cn:10447`, `cn:10455` | Yisro, the second זכר את יום השבת | the first |
| `rid:6507` | Miketz, the first רני ושמחי | the second |
| `cn:13716` | Megillas Esther, ויושט המלך לאסתר | ומרדכי יצא מלפני המלך, before parts 2 to 4 of its series, which do read ויושט המלך |
| `rid:1013259` | Vayishlach, וישלח יעקב מלאכים | Vayeshev, וישב יעקב בארץ |

- **The first זכור את יום השבת had no id.** It is `piece:torah_or:0:זכור_את_יום_א` now, in `chasidut/data/pieces`, with chabad.org's entry (7440955).
- **`rid:1013259` is the same file, byte for byte, as `1013273`**, part 2 of וישב יעקב. So otzer has no part 2 of וישלח יעקב. The two are not joined as one recording: that stays as it was decided for a wrong file at the source ([pairing.md](../../unified/docs/pairing.md)).
- **The first רני ושמחי** had two ids, one from each site: HM's (א), whose only recording was `6507`, and otzer's (הא'). They are one now.

**The biur, 21 classes.** They are filed under a maamar and read only from the biur on it, which has no id in our data: `cn:10049`, `10050`, `10051`, `10061`, `10071`, `10072`, `10100`, `10108`, `10112`, `10641`, `10642`, `10647`, `10661`, `11332`, `11646`, `rid:49034`, `1013223`, `1013224`, `1013350`, `1013485`, `yt:5881`. These are not mistakes so much as something the data can't say yet.

**Too little to say, 3 classes:** `cn:10084`, `cn:14478`, `yt:9902`.

**Pieces with no link to chabad.org.** The classes under these all read from one entry, which is likely the piece: `תנו_רבנן` (miketz/4), `להבין_ענין_הברכות` (bereishis/8), `להבין_מארזל` and `כי_טובים_דודך` (shemos/5), `עכ_קראו` (megillas_esther_hosafos/4), `כי_אברהם_לא` (megillas_esther/5), `וכל_העם_שומעים` (yisro/10), `זכור_את_השבת` (yisro/7), `יהודה_אחיך` (vayechi/1), `וארא_את_האבות` (vaera/1), `וקיבל_היהודים` (megillas_esther/10), `הנה_אברהם` (lech_lecha/1), `ולהבין_כללות_ענין` (vayishlach/4), `וה_הולך_לפניהם` (beshalach/6). `חייב_אינש_לבסומי`, `רני_ושמחי` and `להבין_למה_לעתיד` each cover two different maamarim.

## Tried and left out

**Spelling out abbreviations** (tried on Miketz). 18% of the words there are abbreviated (`בחי'`, `ע"י`, `אוא"ס`), and a teacher says them in full. A table of about 120 of them made every score higher, false ones too. At the same rate of false matches it found about 3% more seconds of reading in Hebrew and none in Yiddish, so it isn't worth keeping. The matcher already passes over the letters it can't find, and the words that abbreviations stand for are the common ones, which prove little.

## When the text changes

Positions in `visits-*.jsonl` are characters of `text` in `work/torah_or.jsonl`, and mean nothing in another text. `text_id` in both manifests is a hash of that text. `follow_build.py place` matches a class again when its `text_id` is not the current one, `write` refuses places from another text, and a test compares the two manifests. Where a text comes from is known only to `scripts/fetch.py`, `torah_or_parts.py` and `build_maamarim.py`; the matching asks `scripts/books.py`.

The owner's direction (also 2026-12-24) is that such an update should one day run by itself, estimate how good the new match is and accept what is above a threshold, perhaps as a build artifact published to a worker of its own. That is not built. `likeness`, `score` and `text_id` are there for it.

## Rebuild

```
pip install numpy numba
python3 -I texts/scripts/fetch.py torah_or                                             # 31 requests, about 1.5 minutes
python3 -I texts/scripts/build_maamarim.py
python3 texts/scripts/follow_build.py place --book torah_or --cache DIR --part 1/4     # and 2/4, 3/4, 4/4 at the same time: about 50 minutes on 4 processors
python3 texts/scripts/follow_build.py write --book torah_or --cache DIR
python3 texts/scripts/test_maamarim.py
```

The build prints every entry it can't place and every chapter that begins no entry. Look at those, and at rows with `conf` `likely`.
