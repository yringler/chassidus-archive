# Which videos come in

The channel covers far more than this archive does: classes in Chassidus, and also history, interviews, tributes, places, songs and current events. The archive takes the classes that teach Chassidus and the farbrengens (owner, 2026-12-24). This page says how each of the 2,759 videos was sorted.

**Method: derived from text.** The listing gives a title, a length and playlists, and no description. Nothing in the source says "this is a class", so `scripts/decide.py` decides from those three (`method` `title_playlist_length`) and records the `rule` and `reason` per video. Tests: `scripts/test_decide.py`.

| Decision | Videos | Listed hours | Where |
|---|---|---|---|
| `include` | 934 | 526 | `data/youtube_decisions/` |
| `wait` (for a transcript) | 309 | 169 | `data/youtube_waiting/` |
| `exclude` | 1,516 | 193, without the 374 Shorts, which have no listed length | `data/youtube_decisions/` |

The first rule that applies wins.

| Rule | Decision | Videos | What it says |
|---|---|---|---|
| `by_hand` | exclude | 2 | Decided by the owner |
| `short`, `clip` | exclude | 374, 411 | A Short, or under 5 minutes |
| `other_series` | exclude | 35 | The "Zionism" series |
| `text_playlist` | include | 329 | In a playlist of one text (Hechaltzu, Igeres HaKodesh, a maamar …) |
| `not_a_class`, `other_playlist`, `place_playlist` | exclude | 205, 480, 9 | History, interviews, tributes, nigunim, news, places |
| `brief` | wait | 25 | 5 to 10 minutes and not one of a numbered run |
| `text_title` | include | 324 | The title names a text or the daily "Practical Chasidus" class |
| `maamar_series` | include | 51 | A numbered class in a maamar titled by its opening words |
| `risk_word` | wait | 60 | A current subject, where a class and a comment on the news can have the same title |
| `tanya_playlist` | include | 147 | In the Tanya playlist, whatever the title |
| `farbrengen_title` | include | 83 | The title says it is a farbrengen |
| `topic_title` | wait | 224 | A topic only ("Overcoming Weaknesses") |

**What it gets right and wrong.** Checked by reading titles, not by listening. Right: "Hechaltzu chptr 25- Marriage is greater than chemistry" is in. Probably too strict: many of the waiting `topic_title` videos (n 633 to 830, about 40 minutes each, almost daily) look like the same daily class under a topical title. Possibly too loose: `tanya_playlist` trusts the playlist. Left out on purpose, and easy to change: nigunim, and history talks.

**Waiting videos.** They have no row in `youtube_decisions/`, so the audio pass holds them like any undecided video. Once one has a transcript, add its number to `BY_HAND` in `scripts/decide.py` with the reason.

**A resync** finds new videos without a decision. They stay out until `decide.py` is run again and its result has been read and committed.
