# Which videos come in

The channel covers far more than this archive does: classes in Chassidus, and also history, interviews, tributes, places, songs and current events. The archive takes the classes that teach Chassidus, the farbrengens, history of chassidim or close to it, such as another gadol's dealings with Chabad (owner, 2026-12-24), and his nigunim (owner, 2026-12-27). This page says how each of the 2,759 videos was sorted.

**Method: derived from text.** The listing gives a title, a length and playlists, and no description. Nothing in the source says "this is a class", so `scripts/decide.py` decides from those three (`method` `title_playlist_length`) and records the `rule` and `reason` per video. Tests: `scripts/test_decide.py`.

| Decision | Videos | Listed hours | Where |
|---|---|---|---|
| `include` | 1,569 | 687 | `data/youtube_decisions/` |
| `wait` | 0 | 0 | `data/youtube_waiting/`, only when something waits |
| `exclude` | 1,190 | 202, without the 374 Shorts, which have no listed length | `data/youtube_decisions/` |

The first rule that applies wins.

| Rule | Decision | Videos | What it says |
|---|---|---|---|
| `by_hand` | exclude | 3 | Decided by the owner |
| `short` | exclude | 374 | A Short |
| `nigunim_playlist` | include | 65 | In his Nigunim playlist, whatever the length |
| `nigun_title` | include | 5 | Titled "Nigun …", outside the playlist |
| `clip` | exclude | 378 | Under 5 minutes |
| `other_series` | exclude | 35 | The "Zionism" series |
| `text_playlist` | include | 329 | In a playlist of one text (Hechaltzu, Igeres HaKodesh, a maamar …) |
| `not_a_class` | exclude | 38 | The title says it is something else: a person, a place, a song |
| `news` | exclude | 18 | The title is about current events |
| `other_playlist` | exclude | 46 | The playlist says it is something else |
| `chassidic_history` | include | 493 | The title names chassidim, a Rebbe or Chabad, or the video is in a playlist about them |
| `other_history` | exclude | 3 | History with no link to chassidim |
| `history_unclear` | wait | 89 | History, and the title does not say whether chassidim come into it |
| `brief` | wait | 31 | 5 to 10 minutes and not one of a numbered run |
| `text_title` | include | 325 | The title names a text or the daily "Practical Chasidus" class |
| `maamar_series` | include | 51 | A numbered class in a maamar titled by its opening words |
| `risk_word` | wait | 60 | A current subject, where a class and a comment on the news can have the same title |
| `tanya_playlist` | include | 147 | In the Tanya playlist, whatever the title |
| `farbrengen_title` | include | 83 | The title says it is a farbrengen |
| `topic_title` | wait | 186 | A topic only ("Overcoming Weaknesses") |

A `wait` is then settled by the owner's review: 366 videos waited, and the owner went through them by title (2026-12-24). A yes comes in (`owner_yes`, 71 videos, 21 hours); everything else stays out (`owner_not_yes`, 295). The answers are in `data/owner_review.jsonl`, by video id, with `answer` null where none was given. The review settles only waiting videos.

**What it gets right and wrong.** Checked by reading titles, not by listening. Right: "Hechaltzu chptr 25- Marriage is greater than chemistry" is in. Possibly too loose: `tanya_playlist` trusts the playlist. `chassidic_history` goes by names in the title, so a talk that only mentions one of them in passing is in as well. Nigunim: `nigunim_playlist` trusts the playlist; the owner took out one video in it, his answer to a viral song ("You Bekeshe"). Clips of a nigun at a farbrengen or a wedding, outside the playlist and not titled "Nigun …", stay out.

**New waiting videos.** A video that waits has no row in `youtube_decisions/`, so the audio pass holds it. Settle it with a row in `data/owner_review.jsonl`, or by number in `BY_HAND`.

**A resync** finds new videos without a decision. They stay out until `decide.py` is run again and its result has been read and committed.
