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

A row counts places of a class in a chapter; the last two columns count classes.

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

## Filed under one chapter, reads another

159 classes read more than twice as long, and for a minute or more, from a chapter that the catalogs don't name. Their text page is the right one, because it goes by the transcript. The archive still files them where their title says. By the owner's rule of 2026-12-24 ("the things which you can refile based on the transcript, you should refile based on the transcript") they are candidates to refile. That is **not done**: each needs a look first, since some titles count parts of a series and some teachers review the chapter before. The catalog's chapter → the one read:

- **Tanya** (114): `cn:1014` 27 → 37; `cn:10235` 8 → 9; `cn:10382` 19 → 20; `cn:10400` 21 → 22; `cn:11010` 11 → 10; `cn:11201` 15 → 14; `cn:11497` 4 → 3; `cn:11600` 6 → 5; `cn:11628` 7 → 8; `cn:11653` 11 → 12; `cn:11692` 17 → 15; `cn:11845` 30 → 31; `cn:1185` 48 → 49; `cn:11861` 31 → 29; `cn:11862` 31 → 29; `cn:11863` 31 → 29; `cn:11939` 41 → 42; `cn:12229` 8 → 9; `cn:12232` 9 → 10; `cn:12343` 17 → 16; `cn:12633` 12 → 13; `cn:12657` 19 → 18; `cn:12739` 26 → 27; `cn:13063` 13 → 12; `cn:13067` 6 → 7; `cn:13204` 11 → 10; `cn:13395` 27 → 28; `cn:13440` 1 → 29; `cn:13637` 29 → 31; `cn:13775` 38 → 51; `cn:13790` 31 → 33; `cn:14102` 3 → 4; `cn:14137` 52 → 51; `cn:14140` 8 → 51; `cn:14253` 42 → 41; `cn:14420` 8 → 7; `cn:14638` 27 → 26; `cn:14657` 27 → 26; `cn:14661` 28 → 27; `cn:14668` 29 → 28; `cn:14706` 1 → 8; `cn:14739` 11 → 12; `cn:14799` 36 → 37; `cn:14857` 2 → 12; `cn:15` 2 → 3; `cn:15031` 7 → 6; `cn:15042` 12 → 14; `cn:15070` הקדמת המלקט → 17; `cn:15153` 33 → 32; `cn:1825` 5 → 6; `cn:2575` 48 → 46; `cn:278` 11 → 26; `cn:3553` 26 → 25; `cn:372` 12 → 7; `cn:446` 4 → 5; `cn:46` 39 → 29; `cn:4760` 24 → 22; `cn:5594` 50 → 51; `cn:5867` 1 → 5; `cn:6062` 20 → 21; `cn:6064` 20 → 21; `cn:7240` 3 → 4; `cn:7790` 9 → 10; `cn:8154` 42 → 43; `cn:8160` 42 → 43; `cn:8162` 42 → 43; `cn:8174` 42 → 44; `cn:8178` 42 → 44; `cn:8191` 46 → 44; `cn:8214` 45 → 46; `cn:8215` 45 → 46; `cn:8221` 45 → 46; `cn:8667` 1 → 10; `cn:8782` 17 → 15; `cn:9566` 44 → 46; `cn:9573` 44 → 46; `cn:9804` 4 → 5; `rid:1003659` 32 → 31; `rid:1003759` 3 → 2; `rid:1004191` 11 → 12; `rid:1004192` 12 → 11; `rid:1004858` 5 → 4; `rid:1004863` 8 → 6; `rid:1004867` 9 → 7; `rid:1004869` 10 → 7; `rid:1004870` 11 → 7; `rid:1004872` 12 → 7; `rid:1005733` 3 → 33; `rid:1006345` 1, 4 → 6; `rid:1010998` 1 → 2; `rid:1011560` 11 → 12; `rid:1045918` 47 → 46; `rid:1045920` 47 → 31; `rid:11434` 28 → 27; `rid:11486` 37 → 38; `rid:11526` 44 → 43; `rid:11527` 44 → 43; `rid:2137` 1 → 2; `rid:2141` 2 → 3; `rid:2147` 3 → 4; `yt:10256` 23 → 24; `yt:4685` 27 → 28; `yt:4996` 42 → 43; `yt:5164` 46 → 48; `yt:5414` 13 → 12; `yt:5523` 22 → 21; `yt:5678` 18 → 19; `yt:5697` 26 → 25; `yt:5792` 25 → 26; `yt:6213` 5 → 2; `yt:8779` 6 → 7; `yt:9077` 36 → 35; `yt:9428` 15 → 16; `yt:9907` 16 → 17.
- **Torah Or** (34): `cn:10049` bereishis/2 → bereishis/3; `cn:10050` bereishis/2 → bereishis/3; `cn:10051` bereishis/2 → bereishis/3; `cn:10061` bereishis/2 → bereishis/3; `cn:10071` bereishis/2 → bereishis/3; `cn:10072` bereishis/2 → bereishis/3; `cn:10100` bereishis/4 → bereishis/5; `cn:10108` bereishis/4 → bereishis/5; `cn:10112` bereishis/4 → bereishis/5; `cn:10630` vayakhel/2 → vayakhel hosafos/1; `cn:10641` vayakhel/2 → vayakhel hosafos/1; `cn:10642` vayakhel/2 → vayakhel hosafos/1; `cn:10647` vayakhel/2 → vayakhel hosafos/1; `cn:10654` vayakhel/2 → vayakhel hosafos/1; `cn:10661` vayakhel/2 → vayakhel hosafos/1; `cn:11325` noach/1 → miketz/2; `cn:11332` noach/1 → noach/3; `cn:11645` shemos/7 → shemos/9; `cn:11646` shemos/7 → shemos/8; `cn:11658` shemos/7 → shemos/9; `cn:14478` miketz/4 → miketz/13; `cn:6295` miketz/3 → miketz/4; `rid:1004156` vayishlach/6 → vayishlach/5; `rid:1013223` toldos/2 → toldos/3; `rid:1013224` toldos/2 → toldos/3; `rid:1013225` toldos/2 → toldos/3; `rid:1013226` toldos/2 → toldos/3; `rid:1013350` vayechi/1 → vayechi/2; `rid:1013467` mishpatim/1 → mishpatim/4; `rid:1013468` mishpatim/1 → mishpatim/4; `rid:1013485` terumah/1 → terumah/2; `rid:2953` vayishlach/1 → vayishlach/4; `rid:49034` noach/1 → noach/3; `yt:5881` toldos/2 → toldos/3.
- **Likkutei Torah** (6): `cn:10777` emor/1 → emor/2; `cn:11008` masei/2 → masei/3; `rid:11919` vayikra/4 → vayikra/6; `rid:47916` chukas/5 → chukas/3; `rid:48847` sukkos/2 → sukkos/1; `yt:5026` kedoshim/2 → kedoshim/1.
- **Derech Mitzvosecha** (1): `rid:1801` shoresh mitzvas hatefillah/9, shoresh mitzvas hatefillah/21 → nedarim.
- **Rambam** (1): `rid:16967` ahava/seder hatefillah/4 → ahava/seder hatefillah/5.
- **Tehillim** (2): `cn:5638` sefer 1/24 → sefer 1/25; `cn:6172` sefer 2/71 → sefer 3/73.
- **Derech Chaim** (1): `cn:7371` hakdamah → 7.

`cn:7371` is not one of the mistakes: it is on the introduction, with a long digression into chapter 7.

## Rebuild

`python3 texts/scripts/follow_build.py roles --book all` (or one book). It works on the committed places, with today's catalogs, and needs the texts (`fetch.py`, `build_maamarim.py`) but no transcripts. A second run changes nothing. `write` does the same for newly matched classes, and `update.py` keeps the roles when the text's version changes. The rule is `roles` and `settle` in `scripts/follow_build.py`, tested in `scripts/test_follow.py`.
