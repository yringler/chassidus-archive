# Pass 2: facts from the first 2 minutes

Each rule reads the opening transcript (the first 120 s) of a recording and writes a field with its method `asr_opening` (`asr_intro` for the speaker) and a confidence. Every rule is one script with its tests in `scripts/test_rules.py`; `scripts/build.py` runs them and writes `data/openings/`. What the openings are, and which model wrote them: [bakeoff.md](bakeoff.md).

Why the data could not give these directly: the catalog fields come from titles and folder names, and these rows' titles do not name the piece, parsha, day or speaker (that is what makes them gap rows: [../../unified/docs/transcript-priority.md](../../unified/docs/transcript-priority.md) and `scripts/gaps.py`). The only other source is what the teacher says.

## Which transcript is read

- The routed language's turbo model (the language the data has, else this project's pass-1 label). Yiddish rows are transcribed by both the Yiddish and the Hebrew model; rows with no language by every language their LID windows point to.
- Every rule reads every opening transcript of the row except the English model's on non-English audio, first match wins, routed model first. The day rule does not read the Yiddish model's text, and a day found on a Yiddish row is at most `medium` (the bake-off found 7 wrong days in 20 Yiddish transcripts).
- Segments with a compression ratio above 2.4 (runaway loops) are dropped before any rule reads the text (`outputs.opening`).
- Text normalization (`scripts/textnorm.py`): no niqqud, unified quotes, punctuation to spaces; numbers from digits, Hebrew numerals (כ"ה), number words (שלישית, third) and letter names ("Lamed Beis", "למד בית").

## The rules

| Field(s) | Script | Rule in one line | Confidence |
|---|---|---|---|
| `piece_sid`, `piece_ext_key`, `piece_dibur` | `rule_piece.py` | the opening words of a maamar the archive knows (`unified/data/pieces` labels, `ext_maamarim` openings; narrowed to the row's own work) found in the first 300 words by spelling skeleton and fuzzy ratio ≥ 0.86; a one-word or short dibur only after ד"ה / מאמר / מיימער; several years of the same dibur resolved by a year said aloud or the row's year, else only `piece_dibur` | `high` at ratio ≥ 0.92 with a single candidate or the year said; else `medium` |
| `ls_volume`, `ls_sicha`, `ls_piece_sid` | `rule_ls.py` | "חלק <n>" / "Chelek <letters>" near "שיחות" or a sicha word; "שיחה <n>" or "the <ordinal> sicha"; the parsha from `rule_parsha`; the sid `piece:likkutei_sichos:0:v<vol>_<parsha>[_<n>]` only with both a volume and a parsha | — (evidence kept) |
| `parsha` | `rule_parsha.py` | a parsha name right after פרשת / פרשה / סדרה / parshas / portion (Hebrew by skeleton, English by transliteration skeleton: "Emeir" = Emor); never a bare name | `high`: the only one and said twice or in the first 40 words |
| `cal` | `rule_day.py` | a day number + month ("י"ט כסלו", "Chaf Hey Kislev") → `cal:MM-DD`; else a named day of `vocab/calendar.json` (one-word festival names only after חג / יום / ערב / today) → its date or its id; ערב = the day before | `high`: the only one and said twice or in the first 60 words |
| `speaker_id` | `rule_speaker.py` | an introduction (שיעור מאת / מפי, "given by", "with") + a title (הרב, ר', Rabbi, Reb) + a name matching one unified speaker by first name and surname skeleton; never after a memorial (לעילוי נשמת, in memory) | — (one match only) |

Each row also keeps the data's current value (`data_piece`, `data_parsha`, `data_cal`, `data_speaker_id`) so a reader sees at once whether the transcript fills a gap, agrees or disagrees.

## What they get right and wrong

Measured on the bake-off's 60 rows with known answers (2-minute openings; [bakeoff.md](bakeoff.md) has the per-model table). With the routed model:

| Rule | Right | Wrong | No answer | Wrong examples |
|---|---|---|---|---|
| piece (30 rows with a known piece) | 8 | 0 | 22 | — (it is silent when the class starts mid-text, which is most part-1 recordings) |
| parsha (36 with a parsha) | 12 | 2 | 22 | a class that mentions another week's parsha in its opening |
| day (23 with a day) | 5 | 5 | 13 | Yiddish transcripts: garbled numbers before a month-like word (hence the Yiddish limit above) |
| LS (rid 26814) | `v32_emor_2` from "the second sicha on Parshas Emeir in Chelek Lamed Beis" | | | |

Right examples: `rid:1013519` "ויושת המלך לאסתר את שרביט הזהב" → `piece:torah_or:0:ויושט_המלך` (ratio 1.0); `rid:1009200` "Chaf, Hay, Kislev" → `cal:03-25`; `rid:1009275` (Yiddish) "די לעצטע מימה פון פרשת קרח" → `parsha:korach`.

Counts over the pass-2 rows, with agreement against the data where it has a value: [../data/summary.json](../data/summary.json) `openings` and [apply.md](apply.md).
