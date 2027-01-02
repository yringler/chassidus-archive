# What the new classes say: transcripts in a resync

The owner, 2026-12-30: a full ingest includes the transcript of every new Hebrew or English class, and what follows from it: duplicates, the sefer, and the facts the title leaves out. This is lane `listen` of `/resync`, after the sources are in and before the sites are built.

## The steps

1. **`listen.py queue`** lists the recordings that have no transcript yet, wherever they came from, so a class missed by one run is picked up by the next.
   - Hebrew and English only: the owner stopped new Yiddish transcripts on 2026-12-23. A class whose language is not known is heard by the Hebrew model alone; its words then settle the language where they can (`settle_open.py`, run in lane `wrap`). A Yiddish class's text by that model is not readable and nothing reads it; the readers of transcripts pass over a file by another language's model.
   - `data/no_text.json` holds the recordings that cannot give a transcript (silent, or not speech), with the reason. Without it they would be tried again on every run.
2. **`transcripts/scripts/kaggle_full.py`** makes them on Kaggle's free GPUs, and `store.py` packs, uploads and lists them: [transcripts/docs/kaggle-full.md](../../transcripts/docs/kaggle-full.md).
   - **English classes are then heard a second time by the Hebrew model** (owner, 2027-01-01). It writes in Hebrew letters what the teacher reads and quotes, which is what the printed texts can be matched with: [texts/docs/follow-english.md](../../texts/docs/follow-english.md). Nothing shows that transcript, and it never stands for the class's own. Its queue is `bulk_queue.py named Q-HE.jsonl.gz --run enhe`, made after the English transcripts are listed; the rest is the same `push`, `collect`, `pack` and `upload` under another run name (`kaggle_full.py` reads plain lines: `gunzip` the queue first).
3. **`listen.py read`** says what the words add. It uses no language model: each part is a rule another project has, with its tests.

| Part | Rule | What it finds |
|---|---|---|
| Copies | `transcripts/scripts/vast/same_talk.py` | The same recording under another id, also when it was cut or re-encoded. The words of both have to run at one constant distance in time. Compared with the recordings that could be the same: the teacher's own of about its length, on its chapter or maamar or with its title, and any teacher's of its exact length |
| Sefer and chapter | `texts/scripts/follow_build.py` | The printed words the class reads from, in seven sefarim: Tanya, Torah Or, Likkutei Torah, Derech Mitzvosecha, Rambam, Tehillim, Derech Chaim. Hebrew print, so it hears little in an English class |
| Opening | `transcripts/scripts/rule_*.py` | The day, parsha, teacher, maamar and Likkutei Sichos volume said in the first two minutes |

It files nothing. Every line with a `why` is for whoever runs the lane to decide.

## How many copies it finds

Measured 2026-12-31 on the 60 copies already confirmed whose other recording can be looked up, knowing only the teacher, the length and the file's name: the right recording is among those compared for 55. The 5 missed have more of their teacher's recordings nearer in length than the 200 that are compared. The comparison itself is `same_talk.py`'s ([measured there](../../transcripts/docs/vast.md)). Two recordings can be compared only when one model heard both, so a Yiddish class is compared with little.

## How far to trust the sefer

The rule never sees what the catalog says, so it can disagree with it. It names a sefer when at least 30 seconds are read from it, with a score of 80 or more, and at least twice as long as from any other.

Measured 2026-12-31 on 56 Hebrew classes picked at random, whose sefer the catalogs know (`listen.py measure 60 OUT`, about 5 minutes on 4 processors):

| Classes | Named, and right | Named, and otherwise | Not named |
|---|---|---|---|
| 26 on one of the seven sefarim | 21 | 0 | 5 |
| 30 on another sefer | (cannot be) | 2 | 28 |

The 2 are classes on another sefer that read Tanya aloud for 4 minutes: a class in Kuntres HaAvoda, and one in a maamar of the Rebbe. So where the catalog has no sefer, the rule is good but not proof, and where the catalog names another, the catalog is usually right. That is why nothing is filed unread.

## Where a decision is filed

Never in a built file, always in the source's own hand decisions, with the reason:

| Source | File |
|---|---|
| A copied Drive or channel (heichalmonsey, alperowitz, klyne, kaplan, greenwald, mayonei, dalfin) | A copy: `<project>/data/settled_pairs.jsonl`, by `settle.py --add`. A subject or a teacher: a rule in `<project>/data/fields_map.json` whose `re` fits that one file |
| chassidus.com, otzer | `unified/data/overrides/pieces.json` (maamar, chapter), `recordings.json`, `attributions.json` (teacher) |
| chasidut.net | `chasidut/data/overrides/pieces.json`, `transcript_duplicates.json` |
| @chassidus | `ytchassidus/data/overrides/pieces.json` |

What `read` said is kept in `resync/data/heard/<date>.jsonl`, so a later reader can see why.
