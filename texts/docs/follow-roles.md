# What a class does in a chapter

A class on chapter 11 opens the sefer at chapter 1 for two minutes and goes back. The matching ([follow.md](follow.md)) is right that he reads there, but it is not a class on chapter 1. This says which chapters a class is on, in the field `role`, and takes out matches that are only a shared phrase.

The owner asked on 2026-12-28 why the pages of Derech Chaim chapters 1 and 2 listed classes on the introduction and on later chapters, and said how it should be: a page is for "I want a class for this chapter", and a class that opens another chapter in service of its own is "just a reference". That would belong in a complete reference index, which these pages are not.

## The roles

`role` in each entry of `chapters` in `data/follow*/classes-*.jsonl`:

| Role | The class | On the chapter's page |
|---|---|---|
| `main` | is on this chapter: the catalogs say so. Or it reads from this one more than 2 times as long as from any that they name, or they name none and it reads most from this one | yes |
| `runs_on` | is on the chapter before or after, and goes on into this one or finishes it first | yes, under a heading of their own, with the second where this chapter begins |
| `turns_to` | is on another chapter and only refers to this one | no. It stays in the data |

`runs_on` needs all of these:

- this chapter is the one right before or after a chapter that the class is on (or runs on into);
- the reading touches the edge: one of the first 3 paragraphs of the next chapter, or of the last 3 of the one before;
- the two are read in the order of the sefer, but for a fifth of the reading;
- the class stays there 3 minutes or more, his explanations included. In less than that he finishes a line, or announces what comes next time.

The 3 minutes are a choice, made by looking at how long such classes stay: of the 344 that pass the other three tests 65 stay less than a minute, 85 less than two, and 104 less than three.

## Matches too weak to keep

Two chapters often quote one verse or use one phrase. A class on the one then got a place in the other. In samples of about 100 such places, read against the transcripts by an AI agent (nobody listened):

- a single place in a distant chapter with a score under 50 is nearly always only a shared phrase;
- from 50 to 80 about half are real;
- from 80 nearly all are.

So a chapter that the catalogs don't name keeps its places only when its best score is 80 (`turns_to`) or 50 (`main`, `runs_on`). The others lose `sure`. Of a new sample of 32 that were kept, about 30 are plainly right and 2 are doubtful (`rid:1004187`, `rid:17299`).

What is still wrong: a real reading with a score from 50 to 80 in a distant chapter is now lost, about as often as a false one is removed. Such a place was a reference in any case, and no page would list it.

## The result (2026-12-28)

A row counts places of a class in a chapter; the last two columns count classes. The table is from before the refiling below, which moves the roles of 132 classes.

| | Before | Too weak | `turns_to` | `main` | `runs_on` | Classes timed before | Now |
|---|---|---|---|---|---|---|---|
| Tanya | 7,267 | 931 | 510 | 5,641 | 185 | 5,617 | 5,582 |
| Torah Or | 1,588 | 168 | 41 | 1,361 | 18 | 1,353 | 1,349 |
| Likkutei Torah | 1,438 | 220 | 33 | 1,173 | 12 | 1,177 | 1,169 |
| Derech Mitzvosecha | 912 | 32 | 9 | 871 | 0 | 829 | 826 |
| Rambam | 3,407 | 191 | 115 | 3,096 | 5 | 3,129 | 3,095 |
| Tehillim | 999 | 32 | 21 | 945 | 1 | 943 | 943 |
| Derech Chaim | 303 | 19 | 28 | 239 | 17 | 244 | 238 |
| **Together** | **15,914** | **1,593** | **757** | **13,326** | **238** | **13,292** | **13,202** |

The chapters' pages list 13,564 of the 15,914: 2,350, or 15%, are gone. On the likkutei-torah site 52 maamarim have no text page any more, and on derech-mitzvosecha 9: every class they listed only refers to them, or shares a phrase with them. A text page is made only where a class is on the text. The counts "with sure places" in the docs of each sefer are from before this rule.

Examples from Derech Chaim:

- `cn:11555`, on chapter 11, reads chapter 1 from 1:15 to 3:35: `turns_to`. This is the class the owner found on chapter 1.
- `cn:13255`, the introduction part 4, finishes it and learns chapter 1 from 20:55 to its end: `runs_on`.
- `cn:11286`, on chapter 5, touches chapter 6 at the end for 34 seconds: `turns_to`.
- `cn:1589`, `1592`, `3435`, `3442`, `6245` and `13330`, on chapters after 16, which the package doesn't have, had a sentence each from an earlier chapter. They have no places now.

## Refiled by the transcript: 132 classes

163 classes read, for a minute or more, mostly from a chapter that the catalogs didn't name. (The first count here, 159, left out the 4 letters of Igeres Hakodesh that were filed under the chapter of Likkutei Amarim with the same number.) The owner's rule is of 2026-12-24, "the things which you can refile based on the transcript, you should refile based on the transcript", and on 2026-12-28 the owner said yes to doing it here. Each one was looked at: the site's own title, the chapters that the teacher names, and all the places the class reads. No one listened to them.

- **Refiled** when the class doesn't teach the chapter it was filed under, and does teach the other. In many the source's title was right and only its folder wrong (`cn:1014`, "פרק לז", in the folder of chapter 27). In the others, marked `*`, the title named the wrong chapter too, and that word of it is changed; the part number stays the source's.
- **Left** when the class teaches both, or when the transcript can't say.

What the source said is kept: `refiled.json` in `chasidut/data/` and `ytchassidus/data/`, and `sections_refiled.json` and `piece_raw_sid` in `unified/data/`. The method is `transcript`. The decisions, each with its evidence: `chasidut/data/overrides/pieces-02.json`, `ytchassidus/data/overrides/pieces.json`, `unified/data/overrides/pieces-02.json`.

| Sefer | Filed under → reads |
|---|---|
| Igeres Hateshuva (6) | 2 → 3: `cn:15`*, `rid:2141`; 9 → 10: `cn:12232`*; 11 → 10: `cn:13204`*; 1 → 2: `rid:2137`; 3 → 4: `rid:2147` |
| Likkutei Amarim (56) | 39 → 29: `cn:46`*; 27 → 37: `cn:1014`; 48 → 49: `cn:1185`; 48 → 46: `cn:2575`; 50 → 51: `cn:5594`*; 9 → 10: `cn:7790`*; 42 → 43: `cn:8154`, `cn:8160`, `cn:8162`; 42 → 44: `cn:8174`*, `cn:8178`*; 46 → 44: `cn:8191`; 45 → 46: `cn:8214`*, `cn:8215`*, `cn:8221`*; 44 → 46: `cn:9566`*, `cn:9573`*; 19 → 20: `cn:10382`*; 21 → 22: `cn:10400`; 6 → 5: `cn:11600`; 7 → 8: `cn:11628`*; 11 → 12: `cn:11653`; 17 → 15: `cn:11692`*; 30 → 31: `cn:11845`*; 31 → 29: `cn:11861`*, `cn:11862`*, `cn:11863`*; 12 → 13: `cn:12633`*; 19 → 18: `cn:12657`*; 26 → 27: `cn:12739`*; 13 → 12: `cn:13063`; 29 → 31: `cn:13637`; 38 → 51: `cn:13775`; 31 → 32: `cn:13790`; 52 → 51: `cn:14137`*; Igeres Hateshuva 8 → 51: `cn:14140`*; 42 → 41: `cn:14253`; 8 → 7: `cn:14420`*; 27 → 26: `cn:14638`*, `cn:14657`*; 28 → 27: `cn:14661`*; 29 → 28: `cn:14668`*; 36 → 37: `cn:14799`*; 7 → 6: `cn:15031`*; 12 → 14: `cn:15042`; הקדמת המלקט → 17: `cn:15070`; 33 → 32: `cn:15153`*; 44 → 43: `rid:11526`*, `rid:11527`*; 32 → 31: `rid:1003659`*; 27 → 28: `yt:4685`*; 46 → 48: `yt:5164`*; 22 → 21: `yt:5523`*; 18 → 19: `yt:5678`*; 5 → 2: `yt:6213`*; 36 → 35: `yt:9077`* |
| Igeres Hakodesh (24) | 11 → 26: `cn:278`; 12 → 7: `cn:372`*; 26 → 25: `cn:3553`; 24 → 22: `cn:4760`; 1 → 5: `cn:5867`*; 20 → 21: `cn:6062`, `cn:6064`; 3 → 4: `cn:7240`; 1 → 10: `cn:8667`; 17 → 15: `cn:8782`*; 15 → 14: `cn:11201`; 17 → 16: `cn:12343`*; 27 → 28: `cn:13395`; 1 → 29: `cn:13440`*; 1 → 8: `cn:14706`*; 2 → 12: `cn:14857`; 3 → 2: `rid:1003759`*; 13 → 12: `yt:5414`*; Likkutei Amarim 24 → 24: `yt:5652`*; Likkutei Amarim 25 → 25: `yt:5675`*, `yt:5679`*, `yt:5687`*; Likkutei Amarim 26 → 25: `yt:5697`*; 25 → 26: `yt:5792`* |
| Kuntres Acharon (3) | 5 → 6: `cn:1825`; 8 → 9: `cn:10235`; 4 → 3: `cn:11497` |
| Tehillim (2) | 24 → 25: `cn:5638`*; 71 → 73: `cn:6172`* |
| Torah Or (27) | bereishis/2 → bereishis/3: `cn:10049`*, `cn:10050`*, `cn:10051`*, `cn:10061`*, `cn:10071`*, `cn:10072`*; bereishis/4 → bereishis/5: `cn:10100`*, `cn:10108`*, `cn:10112`*; vayakhel/2 → vayakhel hosafos/1: `cn:10641`*, `cn:10642`*, `cn:10647`*, `cn:10654`*, `cn:10661`*; noach/1 → noach/3: `cn:11332`*, `rid:49034`*; shemos/7 → shemos/8: `cn:11646`*; vayishlach/6 → vayishlach/5: `rid:1004156`*; toldos/2 → toldos/3: `rid:1013223`, `rid:1013224`, `rid:1013225`, `rid:1013226`, `yt:5881`; vayechi/1 → vayechi/2: `rid:1013350`; mishpatim/1 → mishpatim/4: `rid:1013467`, `rid:1013468`; terumah/1 → terumah/2: `rid:1013485` |
| Likkutei Torah (3) | masei/2 → masei/3: `cn:11008`*; chukas/5 → chukas/3: `rid:47916`; sukkos/2 → sukkos/1: `rid:48847` |
| Shaar HaYichud (11) | 6 → 7: `cn:13067`*; 11 → 12: `cn:14739`, `rid:1004191`*; 12 → 11: `rid:1004192`*; 5 → 4: `rid:1004858`*; 8 → 6: `rid:1004863`*; 9 → 7: `rid:1004867`*; 10 → 7: `rid:1004869`*; 11 → 7: `rid:1004870`*; 12 → 7: `rid:1004872`*; 1 → 2: `rid:1010998` |

In Torah Or and Likkutei Torah most are classes on the biur of a maamar, which had no name of its own in our data. 7 maamarim are new for this: the biurim on מים רבים (Noach), יהודה אתה and הבאים ישרש יעקב, להבין בתוספת ביאור ענין וייצר, להבין שרשי הדברים ע"פ קחו מאתכם תרומה, לבאר ענין המסעות, and the first ויקחו אליך of Chukas. The two names of the biur on מים רבים of Toldos are one now.

### Left as they were: 31 classes

| Class | Why |
|---|---|
| `cn:11939`, `cn:12229`, `cn:14102`, `cn:446`, `cn:9804`, `yt:4996`, `yt:8779`, `yt:9428`, `yt:9907`, `yt:10256` | They finish the chapter they are filed under and go on into the next, and most of their titles name both. Each is on both chapters' lists |
| `cn:10630`, `cn:10777`, `cn:11645`, `cn:6295`, `rid:11919`, `rid:16967`, `yt:5026` | The same, from a maamar into its biur or into another one, or from chapter 4 of Seder HaTefillah into 5 |
| `rid:11434`, `rid:11486` | Rabbi Jacobson's titles name the chapter that the class comes to at its end (28), or sums up (37) |
| `rid:2953` | Reads the first four maamarim of Vayishlach in order, and begins with the one it is filed under |
| `rid:1006345` | A review of Tanya's first five chapters, filed under all five |
| `rid:1045918`, `rid:1045920` | Two of three talks before Pesach on chapter 47, which quote 46 and 31 |
| `rid:1005733` | Comes to Shaar HaYichud 3 after an opening from Likkutei Amarim 33 |
| `rid:1011560` | Talks about chapter 11 without reading from it, and then begins 12 |
| `cn:7371` | On the introduction of Derech Chaim, with a long digression into chapter 7 |
| `rid:1801` | Part 13 of שורש מצות התפלה; parts 12 and 14 read it in order |
| `cn:11010`, `cn:11325`, `cn:11658`, `cn:14478` | Too little is read to say |

## Rebuild

`python3 texts/scripts/follow_build.py roles --book all` (or one book). It works on the committed places, with today's catalogs, and needs the texts (`fetch.py`, `build_maamarim.py`) but no transcripts. A second run changes nothing. `write` does the same for newly matched classes, and `update.py` keeps the roles when the text's version changes. The rule is `roles` and `settle` in `scripts/follow_build.py`, tested in `scripts/test_follow.py`.
