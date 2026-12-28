# Names of classes in repeated series

A source names a class for its own list. Where one teacher taught the same sefer or maamar more than once, the lists meet on the sites and in the app, and the names did not fit together. In Derech Chaim, chapter 2, Rabbi Deitch's classes read `פרק ב' – חלק א'`, `פרק ב' – חלק ב'`, then `חלק י`, `חלק יא`: one series numbers the parts of the chapter, another the classes from the start of the sefer. In Tanya, HM has `פרק לב - #1` several times, with the series only in the folder's name.

`data/class_names/` gives each such class one kind of name, built from fields the data already had. Rule: `scripts/class_names.py` (its docstring has it in full; tests `scripts/test_class_names.py`). Columns: `../data/README.md` "class_names/". The sites and the app show this `title`; what the source said is kept in `source_title`.

## The name

`<sefer> <chapter> – חלק <n> (<series>)`

| Was | Is |
|---|---|
| `ספר דרך חיים שערי תשובה חלק י` | `דרך חיים פרק ב – חלק א (תשע"ג–תשע"ד)` |
| `דרך חיים ב 2 והתחלת ג תשפא` | `דרך חיים פרק ב – חלק ב (תשפ"א)` |
| `דרך חיים שער התשובה פרק ב' – חלק א'` | `דרך חיים פרק ב – חלק א (אוצר החסידות)` |
| `ספר של בינונים פרק לב חלק ב שנת תשעד` | `תניא פרק לב – חלק ב (תשע"ד)` |
| `פרק לא - #1` | `תניא פרק לא – חלק א (סדרה 15)` |
| `מאמר גל עיני חלק א הרב דייטש שנת תשפ` | `גל עיני - תשל"ז – חלק א (נלמד תש"פ)` |

- **Which classes.** A maamar the teacher taught in two series or more; every class on a sefer he has two series of three classes or more on; else only the chapters taught twice. A copy of a recording takes its series, so one class on two sites is not two series. Farbrengens, stories, niggunim, chazaras, the daily Tanya and Hayom Yom are left out.
- **The series** is said by the first of these the data has: the years of the pass (`pass`), HM's series number (`series_no`; `היכל מנחם, סדרה 1` where HM numbers only a few of the teacher's classes, 270 of them: it is HM's count and not his), the class year (`taught_year`), the site (`source`). A pass that ran over Rosh Hashanah has both years: Igeres HaKodesh is learned from Elul to Cheshvan, and its `pass_year` alone contradicted the year in the source's own title on about 350 classes.
- **The part** is the source's number where it numbers a chapter's parts. Where the chapter was read off the transcript, the source's number counts classes, so the part is the class's place in the chapter (`counted`).
- **Nothing is lost.** Where a title has a word no field says (`סיכום`, `לעיונא`, `קטע ב`, a page), the title stays and the series goes after it (`labelled`). Derech Chaim is the exception (`rebuild` in `data/class_names_hand.json`): its extra words are gate names and notes on where a class stops.
- **Order.** 500 classes also get a new place in their source's series (`series_pos`): parts put up last first now stand in the order of their numbers.

## The rounds

`data/class_rounds/` says which of the times its teacher taught a thing each class is from: 18,567 classes, also the 4,924 that keep their title. Where a teacher has many classes on a chapter, names alone make a long list, and a source's own series can hold ten rounds under one title (chasidut.net's "פרק לב" of Rabbi Deitch's Tanya). So the archive and the app list a teacher's rounds one by one where he has more than 10 classes on a chapter or maamar, or a series mixes rounds (the owner, 2026-12-27).

- **The words** are the names' own series, with a number: `סדרה 5 · תשע"ג–תשע"ד`. The owner asked for both: years alone give no sense of scale.
- **The number** counts the teacher's series of the whole sefer by year, so series 5 is the same series in every chapter. HM's own numbers are kept where it numbers most of his classes (Rabbi Yoel Kahn's Tanya). A series with no year has no place in the count and no number, and one or two classes of some year are not a series.
- **It is not in the class's name**, which has the years already, and it moves when an earlier series is found. The id is `round` (`5773-5774`).
- **A series over two years is one round** with both years, not two parts: of 345 chapters in such series, 16 have classes of both years, and "part" is the part of the chapter.

## Counts (2026-12-27)

13,643 classes: 11,329 `built`, 277 `built_day`, 2,037 `labelled`. Series said by: class year 3,774, pass 3,490, site 3,235, number 3,144. Classes of one teacher on one thing that share a name with another: 3,434 before, 691 after.

## What it gets wrong or can't do

- **The 691.** 322 or so are one teacher's English Tanya and Igeres HaTeshuvah, where the source gives several classes one title (`Chapter 36: The Purpose of Existence`) with no number and one date. The others are mostly undated sets, or one class put up twice that no match has joined.
- **A series named by its site** (`חסידות.נט`) is one with no year and no number; it can hold more than one round of the sefer.
- **A chapter can begin at part 2**: part 1 is lost, or is on another site under that site's series and was not matched.
- **The daily classes' chapter** is as good as the section data: a class filed under the wrong chapter gets a wrong name.

## Keeping it right

Run it last, after any source's `archive_ids.py` or `unified/scripts/build.py`: `python3 -I unified/scripts/class_names.py`. `--check` says whether the table is up to date, and the sites' data build stops where a `source_title` is no longer what the source says. A correction by hand goes in `data/class_names_hand.json`, with its reason.
