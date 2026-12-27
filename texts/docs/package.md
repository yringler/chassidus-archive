# Where the text comes from, and what happens when it changes

The text of Tanya and Torah Or comes from the npm package [seforim-offline](https://www.npmjs.com/package/seforim-offline), which is Sefaria's text in the Kehot edition. So do Likkutei Torah, Derech Mitzvosecha and, from 0.2.0 on, the Rambam ([follow-rambam.md](follow-rambam.md)), and from 0.3.0 on Tehillim with Rashi ([follow-tehillim.md](follow-tehillim.md)), in other editions. From 0.4.0 on it also has Derech Chaim, which was read from a scan ([follow-derech-chaim.md](follow-derech-chaim.md)). [source.json](../source.json) pins one version of it by npm's hash of the file. Here only Tanya is committed (`data/tanya-*.jsonl`); the others are read from the package when they are needed (owner, 2026-12-24).

The switch (0.1.0, 2026-12-24) changed no word and moved no place: all 92,117 readings in Tanya and 37,197 in Torah Or are the same characters as before.

## A new version

Places are `[from second, to second, first character, last character]` of a line, so any change of the text can move them. `scripts/update.py` takes a new version and moves them, by comparing the old text with the new. It uses no language model and no audio, and takes about 20 seconds.

1. It builds the old text from the version pinned until now, and checks by `text_id` that the places are in it.
2. It builds the new text. Torah Or is cut into maamarim again, and the run **stops** if a maamar now begins at another line, since its number would mean something else.
3. For each reading it finds the line by its permanent id, and the words in it by their letters (`scripts/carry.py`). Points, spaces and punctuation count for nothing.
4. The **score** is the share of letters that the reading has in common in the two texts: what was lost and what came in between both lower it. 1 is every letter.
5. If the score is under 0.9, the reading is looked for in the other lines that are new or changed, because a line may have been cut in two, joined to another, or moved. Two places equally good count as none.
6. From 0.9 up it is moved. Under 0.9 it goes to `held-*.jsonl`, which no site reads, so a page shows nothing there instead of a guess.
7. `follow_build.py place --held` and `write --held` match the classes with held readings again from their transcripts, as the first time.

The report also names the classes worth matching again because words were **added** where they read. Moving can't find words that were not in the old text.

`.github/workflows/texts-update.yml` does all of this once a week and opens a pull request when there is a new version. Merging it is what changes the sites. It has not run on GitHub yet; the steps were rehearsed by hand on a made-up version 0.2.0 with five edited lines: 31 readings were held, and matching their 16 classes again left none.

## The threshold

`scripts/carry_check.py` changes the text in ways whose right answer is known and compares. 150 lines of each book for each kind of edit, up to five readings a line, 1,415 readings a kind (seed 7). A move counts as wrong when the marked letters and the right ones have less than 80% in common.

| Edit | Moved at 0.9 or more | Of them wrong |
|---|---|---|
| ו and י come and go in a tenth of the words | 1,415 | 0 |
| one word in twenty replaced, left out or added | 1,285 | 1 |
| the same, and the line stands elsewhere under a new id | 1,262 | 1 |
| the line cut in two | 1,063 | 0 |
| a clause added and another left out | 816 | 0 |
| one word in four replaced, left out or added | 283 | 4 |
| other words altogether | 0 | 0 |

Over all of them, by threshold:

| Score at least | Moved, of 9,905 | Wrong |
|---|---|---|
| 0.7 | 8,170 | 875 |
| 0.8 | 7,431 | 367 |
| 0.85 | 6,849 | 135 |
| **0.9** | **6,124** | **6** |
| 0.95 | 5,105 | 1 |

A real update should be much gentler than this: most lines won't change at all, and a line that didn't change keeps its places exactly. The edits are made up, so the numbers say how the rule behaves, not how Sefaria edits. The score says how well a place was **moved**. How sure the place was to begin with is `score` in `visits-*.jsonl`, and moving doesn't change it.

`kept` on a visit is the lowest score of its readings, multiplied over updates, so slow drift can be seen.

## The Worker

`sites/apps/texts` builds one file for each chapter or maamar, with its text and its places together, and the pages of the Tanya and likkutei-torah sites load them from there: [its README](../../sites/apps/texts/README.md).

## What is missing

- **Line breaks.** The package has a space where Sefaria has a line break inside a paragraph. `breaks` ([data/README.md](../data/README.md)) puts back the one after the heading הגהה. A field in the package would be better.
- **The words added** in a new version are not matched by themselves; `--qids` does it for the classes in the report. The opening clause of Igeres Hakodesh 23, paragraph 4, which was missing here until 2026-12-24, was done that way: 7 of the 8 classes that read the paragraph read the clause too.
