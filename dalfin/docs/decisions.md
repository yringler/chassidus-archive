# Which videos come in

The channel covers far more than this archive does: classes in Chassidus, and also history, interviews, tributes, places, songs and current events. The archive takes the classes that teach Chassidus, the farbrengens, and history of chassidim or close to it, such as another gadol's dealings with Chabad (owner, 2026-12-24). This page says how each of the 2,759 videos was sorted.

**Method: derived from text.** The listing gives a title, a length and playlists, and no description. Nothing in the source says "this is a class", so `scripts/decide.py` decides from those three (`method` `title_playlist_length`) and records the `rule` and `reason` per video. Tests: `scripts/test_decide.py`.

| Decision | Videos | Listed hours | Where |
|---|---|---|---|
| `include` | 1,428 | 658 | `data/youtube_decisions/` |
| `wait` (for a transcript) | 366 | 169 | `data/youtube_waiting/` |
| `exclude` | 965 | 61, without the 374 Shorts, which have no listed length | `data/youtube_decisions/` |

The first rule that applies wins.

| Rule | Decision | Videos | What it says |
|---|---|---|---|
| `by_hand` | exclude | 2 | Decided by the owner |
| `short`, `clip` | exclude | 374, 411 | A Short, or under 5 minutes |
| `other_series` | exclude | 35 | The "Zionism" series |
| `text_playlist` | include | 329 | In a playlist of one text (Hechaltzu, Igeres HaKodesh, a maamar …) |
| `not_a_class` | exclude | 59 | The title says it is something else: a person, a place, a song |
| `nigunim_playlist` | exclude | 17 | Songs, until the owner decides |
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

**What it gets right and wrong.** Checked by reading titles, not by listening. Right: "Hechaltzu chptr 25- Marriage is greater than chemistry" is in. Probably too strict: many of the waiting `topic_title` videos (n 633 to 830, about 40 minutes each, almost daily) look like the same daily class under a topical title. Possibly too loose: `tanya_playlist` trusts the playlist. `chassidic_history` goes by names in the title, so a talk that only mentions one of them in passing is in as well. Left out on purpose, and easy to change: nigunim.

**Waiting videos.** They have no row in `youtube_decisions/`, so the audio pass holds them like any undecided video. Once one has a transcript, add its number to `BY_HAND` in `scripts/decide.py` with the reason.

**A resync** finds new videos without a decision. They stay out until `decide.py` is run again and its result has been read and committed.
