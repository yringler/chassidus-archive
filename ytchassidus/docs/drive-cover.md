# Which videos of a source's channel do we already have?

For a source that has both a Drive and a YouTube channel (mayonei, heichalmonsey). Only videos that are neither on the Drive nor in the archive are downloaded. This list is made without a request to YouTube and without audio, from **titles and lengths**: a derivation from text, so its rows carry `method` `title_and_length` and are not a finding by audio.

- **Rule and output:** `ytchassidus/scripts/drive_cover.py` (its docstring is the definition), tests in `test_drive_cover.py`. It writes `NAME/data/youtube/drive_cover/` and `drive_cover.json`.
- **Why from text:** the channel's listing gives a title and a length in whole seconds, nothing that names the Drive file.
- **What the first version missed.** It asked for the same words and the same numbers. The Drive writes `(יט מרחשון תשפג)` or `Shiur #102 - 25 Shevat 5781` where the channel writes `(י"ט מרחשון תשפ"ג)` or `102 [פרק נב] (כ"ה שבט תשפ"א)`, and the work's name is often only in the folder. It found 33 of Heichal's videos. The rule now reads the Hebrew date in either spelling, the chapter, and the class or part number, counts the folder's words, and weighs rare words more.

## How sure

The chance rate is measured, not assumed: the same rule is run with every length shifted by 10 to 100 seconds, where a match can only be an accident. Each source has its own pass mark, the lowest at which accidents give at most 1% of the matches. HM and otzer never reach it (their titles say too little), so a video that only they have is counted as "neither" and the audio check has to find it. There can't be many: at every pass mark they give at most about 20 more matches than chance does.

| 2026-12-25 | mayonei | heichalmonsey |
|---|---|---|
| Videos | 1,159 (1,525.5 h) | 1,649 (1,891.2 h) |
| On the source's Drive | 1,066 (1,310.6 h) | 777 (675.8 h) |
| Elsewhere in the archive | 35 (73.5 h) | 148 (244.9 h) |
| **In neither** | **58 (141.5 h)** | **724 (970.4 h)** |
| Drive matches expected by chance | 9.6 | 5.8 |

- **Against the audio check.** Some videos match both a Drive file and an @chassidus video by title. In mayonei there are 264: for 255 the audio check had independently found that Drive file to be a copy of that same video. In 4 it had not held the Drive file, and in 5 it named another recording. In heichalmonsey there are 151: 105 agree, and 46 Drive files are held as copies of a recording in another collection, which neither confirms nor contradicts the match.
- **By eye:** 20 random Heichal videos; 9 were matched, all to a file of the same class. An example that the rule leaves out: `קונטרס ומעין … 25`, whose class is not on the Drive with that length.
- **By audio, still to come:** 150 of the covered videos of each channel (`in_sample`) are downloaded and compared all the same. If more than 2% are not what the row says, `"cover": false` goes into `sync.json` and every video is downloaded.
- No video id of either channel appears in the data of the archive's other sources.
