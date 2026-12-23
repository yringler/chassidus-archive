# Overlap: what the archive already had

Every file of this source was compared with every other one, with all 278 of Heichal Menachem's chazaras, and with the archive's other recordings that could be the same. All of it by audio (2026-12-23). Data: `data/audio_pairs/`, `data/audio_pairs.json`, `data/speech/`, `data/other_overlap.json`, `data/other_matches.json`; what follows from it for each file: `data/archive_ids/` `same_as_*`.

## The answer

| Of our 719 files | Files | Hours | Hours of speech |
|---|---:|---:|---:|
| **New:** no recording in the archive shares them | 113 | 79.0 | 71.5 |
| **Longer** than the archive's copy, and now the main one | 77 | 89.2 | 88.4 |
| Copy of a Heichal Menachem recording | 369 | 336.6 | 282.9 |
| Copy of another file of this source | 144 | 100.1 | 76.5 |
| Copy of a YouTube recording the archive has | 2 | 1.1 | 1.1 |
| Blank tape, or too faint to hear | 14 | 6.9 | 0 |

The longer ones add about 13 hours to what the archive's copies hold, so **the archive gains about 85 hours of speech** (71.5 + 13), in 190 main recordings. Of the new files, 64 are podcast episodes (48.7 hours), 40 Drive tapes (27.2) and 9 from the index's bucket (3.1).

Of Heichal Menachem's 278, 217 share audio with a file here. 61 do not: mostly half-hour classes on the parsha or the day, not reviews of one farbrengen.

## Lengths say nothing

INGESTING.md asks for a length comparison with a shifted control first. It has no signal here: too many recordings of about one tape side.

| Equal length within | Our files (of 715) with one | The same with every length shifted (8 shifts of 20 to 90 s) |
|---|---:|---:|
| 1 s | 622 | 621 to 632 |
| 2 s | 657 | 658 to 671 |
| 5 s | 694 | 689 to 699 |

## The comparison by audio

`scripts/match_audio.py`, in two passes over loudness envelopes (a level in dB every 0.25 s):

1. **Search.** One minute of each file, every five minutes, is looked for in every other file, at 13 speeds from 0.88 to 1.12, since cassette decks rarely ran at one speed. No titles are used, so a wrong title cannot hide a match. Two windows with r of 0.6 or more that agree on one line (place, time and speed) make a pair worth reading: 1,257 pairs.
2. **Close reading.** Both files of the pair are followed along that line, a minute every 30 seconds. That gives how much of each is in the other, and the stretches only one has.

**The two kinds of pair are far apart.** The 1,051 that are one recording have at least 11 matching windows on each side. The 206 that are not never have more than 3 in a row. The rule's line is 6 in a row, or half of a short file.

**A check that does not depend on the audio.** Of the 216 podcast and Heichal Menachem pairs, 213 name the same year in their titles. Two of the other three are the episode "Bosi Legani 5745", made up of pieces of several chazaras. The last is HM's "ז' ניסן, פ' מצורע תש"מ", which is the episode of 5741 minute for minute, and 7 Nissan was the Shabbos of Metzora in 5741: HM's title has the wrong year.

### Blank tape

Many Drive files run on after the chazara ends, and some B sides are empty. A minute of blank tape is at 20 to 49 dB and hardly moves (a deviation under 3 dB). Speech is above 50 dB and moves by 5 to 14. Few minutes fall between. Without this test blank tape counted as audio the other copy lacked, and 23 more files looked new. `speech_s` gives each file's minutes that are not blank: 520 of our 613 hours.

A file with none is flagged `blank`. That means nothing at speaking level: faint speech under the noise is possible, and no one has listened.

## Which copy is the main one

The owner's rule: the longer version. In order:

- Files that hold each other whole are one group. The archive's own (HM) stays main in it.
- A file that holds all of the archive's copy, and more, becomes the main one (`main_method` `event_audio_longer`, 77 files).
- **Cut a little differently.** 30 files and HM recordings are at least 80% inside a longer one and have at most 5 minutes of their own (up to 4.5; 0.9 hours in all). They join it, and `own_audio_s` says how much each has that the main one lacks. The rule is `settle` in `archive_ids.py`.
- Files that share less stay apart, as recordings of their own.

## The archive's other recordings

Unified's other recordings of R' Yoel Kahn, chasidut.net's and the YouTube channel's were listed as candidates if the title says chazara, or if they are a farbrengen of 5740 to 5752, or if they name a year and no sefer: 63 recordings. All 63 were heard (`scripts/other_overlap.py`).

- 7 YouTube videos share audio with ours. Two are the same as an episode, one is longer than the episode, three are shorter, and one, a five-hour evening (`9969`), has the 20 minutes of an episode in it. That episode stays a recording of its own: under the evening's title nobody would find it. One (`8173`) equals an episode that also holds HM's copy.
- One HM recording (19591) is another HM recording (2848) under a second id. It is reported here for unified, and nothing was changed there.
- A chazara under another speaker's name, or with a title that says neither a year nor chazara, was not a candidate and would be missed.

## Wrong names in the Drive

The audio checks the uploader's names against the episodes: 312 agree and 62 do not. 49 of the 62 are in the folder **5743, which is mostly 5741's tapes**. The files keep their own name in `tape` and `tape_note`; the farbrengen is the audio's.
