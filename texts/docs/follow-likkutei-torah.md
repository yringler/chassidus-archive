# Follow along in Likkutei Torah and Derech Mitzvosecha

Where in the printed text of these two sefarim a class is, second by second. The matching is the one built for Tanya ([follow.md](follow.md)), as it was used for Torah Or ([follow-torah-or.md](follow-torah-or.md)): read those first. This page has what is new, how accurate it is, and what it found in the catalogs.

The owner asked for both on 2026-12-24. Likkutei Torah is on the likkutei-torah site, Derech Mitzvosecha on a site of its own. **Neither text is in the repository**: `scripts/fetch.py` and `build_maamarim.py` make them in `work/`, which git ignores.

## The result (2026-12-24)

| | Classes tried | With sure places | None found | Hours of the timed classes | Of them, sure reading |
|---|---|---|---|---|---|
| Likkutei Torah, Hebrew | 546 | 537 | 9 | 300 | 68 |
| Likkutei Torah, Yiddish | 605 | 601 | 4 | 487 | 75 |
| Derech Mitzvosecha, Hebrew | 281 | 273 | 8 | 168 | 28 |
| Derech Mitzvosecha, Yiddish | 576 | 556 | 20 | 431 | 40 |

These are all the Hebrew and Yiddish classes on them that have a full transcript. Likkutei Torah: 9,495 stays on a paragraph, 8,702 of them sure, in 195 of its 278 sections. Derech Mitzvosecha: 1,691 stays, 1,579 sure, in 67 of 133 sections; its paragraphs are long, so a stay lasts longer. The pages count fewer sections, 184 and 63, because a site shows only classes whose playing file is the one that was timed.

## Cutting Likkutei Torah

By the rule of Torah Or, from chabad.org's contents and the opening words. 5,166 paragraphs in 278 sections; every piece of ours that has an id on chabad.org is linked. What differs, in `scripts/likkutei_torah_parts.py`:

- **Two of Sefaria's parts may make one of ours.** The contents lists the summary (קיצור) of Beshalach's maamar under Beshalach; Sefaria has it with the supplements.
- **Two supplements are not in the contents** (Devarim, Shir HaShirim). Each of Sefaria's chapters there is a section, with `method` `sefaria_chapter`. So is a chapter elsewhere that begins no entry: `c<chapter>` in `section`, 8 in all.
- **9 places were set by reading** (`READ`), because the rule was wrong. Most are a biur whose title is only "ביאור הנ"ל" and which opens with other words.
- **A short heading** over a maamar belongs to it, and not to the one before.
- **Four entries have no place in their part**: summaries whose text is with the supplements (two in Vayikra, one in Nitzavim, one in Shir HaShirim).

29 sections are `likely`. An AI agent read their openings; no person has.

## Cutting Derech Mitzvosecha

Sefaria's parts are the mitzvos themselves, so nothing is looked for: `method` is `sefaria_part`. Four parts are cut at Sefaria's chapters: האמנת אלקות, שורש מצות התפלה, and the maamarim and the supplements at the end. 431 paragraphs, 133 sections. The titles are Sefaria's; a maamar's title is its opening.

**The package lacks part of the sefer.** chabad.org lists eight mitzvos that are not there: מומי בהמה בקרבן, לאהבה וליראה, קרבן בן שמונת ימים, ד' שומרים, התמיד, טבילת טמאים, תלמוד תורה and פרט עוללות. Chapters 36 and 37 of שורש מצות התפלה are missing too. A class on one of these can't be followed.

`sec:derech_mitzvosecha:אהבה` is taken to be "להבין מצות אהבה" in the supplements (`hosafos/7`). Both its classes read from it.

## How accurate

**Against chance.** 40 random classes a language, matched with their own sections and with as much text from elsewhere in the same sefer:

| | Hours | Sure stays, own text | Sure stays, wrong text | Seconds, own | Seconds, wrong |
|---|---|---|---|---|---|
| Likkutei Torah, Hebrew | 22.3 | 305 | 13 | 19,579 | 323 |
| Likkutei Torah, Yiddish | 30.7 | 271 | 13 | 14,675 | 289 |
| Derech Mitzvosecha, Hebrew | 24.2 | 59 | 4 | 8,597 | 322 |
| Derech Mitzvosecha, Yiddish | 32.6 | 69 | 7 | 8,280 | 299 |

More than in Torah Or, where it was 2 of 256 and 7 of 333. The 26 in Likkutei Torah are nearly all phrases that the sefer itself uses in many places ("וכולא קמי' כלא חשיב", "כתר"ך עמודי אור") or a verse. In the real run the class's own text is there too and takes them. The limits are Torah Or's: 34 for Hebrew, 30 for Yiddish.

**Read against the transcript.** 40 random sure readings of each. An AI agent compared the marked words with what the transcript has at that second. Nobody listened.

| | Plainly the same words | Doubtful or wrong |
|---|---|---|
| Likkutei Torah, Hebrew | 34 | 6 |
| Likkutei Torah, Yiddish | 39 | 1 |
| Derech Mitzvosecha, Hebrew | 38 | 2 |
| Derech Mitzvosecha, Yiddish | 36 | 4 |

In most of the 13 the teacher is retelling the line.

**The section.** Taking the one with the most words read:

| | Classes | The catalog's | Another | The catalog gives none | No sure place |
|---|---|---|---|---|---|
| Likkutei Torah, Hebrew | 546 | 396 | 39 | 102 | 9 |
| Likkutei Torah, Yiddish | 605 | 548 | 9 | 44 | 4 |
| Derech Mitzvosecha, Hebrew | 281 | 245 | 2 | 26 | 8 |
| Derech Mitzvosecha, Yiddish | 576 | 544 | 6 | 6 | 20 |

In 13 of the 48 in Likkutei Torah, and 3 of the 8 in Derech Mitzvosecha, the catalog's section is read too, only less.

## What it found in the catalogs

**Nothing here was changed.** The owner's word to refile by the transcript was about Torah Or's 35 classes. These wait for one of their own. Nobody has listened.

### Likkutei Torah: another maamar, 25 classes

None has a sure place in the maamar the catalog gives.

| Classes | The catalog says | They read from |
|---|---|---|
| `cn:10782`, `10787`, `10792`, `10794`, `10795`, `10796`, `10799`, `10800`, `10802` | Bamidbar, וידבר ה' אל משה במדבר סיני (1) | וידבר אלקים את כל הדברים (17) |
| `cn:10803` | the same | בשעה שהקדימו (14), then 17 |
| `cn:11112` | Reeh, ראה אנכי נותן (1) | Eikev, ויאכילך את המן (1) |
| `cn:11299` to `11302` | Sukkos, the second ושאבתם מים בששון (2) | the first (1) |
| `rid:1003547` to `1003549` | Sukkos, ביום השמיני עצרת (4) | Shemini Atzeres, ביום השמיני שלח את העם (4) |
| `rid:1003550` | the same | Shemini Atzeres, להבין ענין יו"ט שני (8) |
| `rid:1003551`, `1003552` | Shemini Atzeres, ביום השמיני עצרת (2) | ביום השמיני שלח את העם (4) |
| `rid:1003553` | the same | Sukkos, ביום השמיני עצרת (4) |
| `rid:4176`, `4178` | Tzav, להבין מ"ש בהגדה מצה זו (6) | ששת ימים תאכל מצות (7) |
| `yt:7169` | Shir HaShirim, קול דודי (14) | Behar, כי תבואו אל הארץ (1) |

**The biur, 7 classes.** Filed under a maamar and read only from the biur on it, which has no id in our data: `rid:1003530` to `1003532` (bamidbar/18), `rid:1010774` (pekudei/2), `rid:1013584` to `1013586` (shemini/2).

**Too little to say, 3 classes:** `rid:118`, `rid:1009832`, `rid:1009833`.

### Derech Mitzvosecha: another section, 4 classes

| Class | The catalog says | It reads from |
|---|---|---|
| `cn:5482` | שורש מצות התפלה | ספירת העומר |
| `rid:1801` | שורש מצות התפלה | נדרים, 108 words |
| `rid:6564`, `rid:6565` | אחדות ה', the first two of the series | האמנת אלקות, chapters 1 and 2. Later parts of the series do read אחדות ה', so these may be its introduction |

`yt:12232` has too little to say.

**Classes with no mitzvah in the catalog.** 32 have one by what they read:

| They read from | Classes |
|---|---|
| ספירת העומר | `cn:12917`, `12920`, `12926`, `12936`, `12943`, `12945`, `12952`, `12954`, `yt:5086` |
| ציצית | `cn:15044` to `15048`, `cn:15050` |
| שביעית | `cn:15049`, `15051`, `15052`, `15053` |
| חמץ ומצה | `yt:3324`, `4914`, `4926`, `4983` |
| אכילת חמץ | `cn:2389` |
| נר חנוכה | `cn:756`, `cn:9048` |
| the maamarim, 1 and 2 | `yt:12749`, `12767`, `12781` |
| the maamarim, 10 | `yt:12674`, `12740` |
| the maamarim, 12 (one short reading) | `cn:13965` |

ספירת העומר has no `sec:` id of its own in the archive yet.

## Rebuild

As for Torah Or, with `--book likkutei_torah` or `--book derech_mitzvosecha`. About an hour and a half and 50 minutes on 4 processors.
