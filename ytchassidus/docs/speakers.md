# Speakers: who teaches in each video

The channel gives no speaker field. The only source is the video title, so the speaker is derived by a text rule in
the pipeline: `scripts/rules.py`, tested by `scripts/test_rules.py` (`python3 -I ytchassidus/scripts/test_rules.py`)
and applied by `scripts/build.py`. Every derived value carries `*_method = "title_rule"`.

| Column (`data/items/`) | Meaning |
|---|---|
| `speaker_id` | the unified speaker (`unified/data/speakers`) the title names, or null |
| `speaker_method` | `title_rule` when `speaker_id` is set |
| `speakers_named` | the unified speaker ids the title names, when it names two or more (else null). New speakers are not listed here |
| `new_speaker` | the local id of a teacher who is **not** a unified speaker (`data/new_speakers/`), or null |
| `new_speaker_method` | `title_rule` when `new_speaker` is set |

| `co_speakers`, `co_new_speakers` | the other speakers of a joint class, unified ids and local ids ("Joint titles" below); empty otherwise |

A row has `speaker_id` or `new_speaker` or neither, never both.

## Every full name (2026-12-30)

The first table left out about 500 names that stand in one or two titles each, so 598 videos showed "speaker not listed"
while their titles named the speaker. Now **every teacher a title names in full is a speaker**: ids 79 to 267 of
`NEW_SPEAKERS` (189 people), and more spellings of existing speakers in `ALIASES` / `ALIASES_EN`. Two rules came with it:

- **4d, joint titles** (`several_from_text`): below.
- **A name the title is about is not its speaker** (`ABOUT`: "של", "על", "לדמותו", "about", "of" … before the name), when a joint title is read; rules 4 and 4b do it for a mourned person.

What it did, by `unified_speaker_id` in `data/archive_ids`: **598 videos without a speaker, now 188**. 397 videos gained one, nobody
lost one, and about 10 changed: all joint titles, now under the first name in the title, but 12264, which had the wrong man.
Every new credit was read against its title.

- Right: "Siyem Hasloshim Of Reb Yoel Kahn Obm, Rabbi Shulem Ber Leviten" is Leviten (108), not Reb Yoel. "זיכרונות מהרה"ג ר' ישראל
  פרידמאן ע"ה , הרב אהרן דאלפין" is Aharon Dalfin (170).
- Not guessed: a bare surname several men have (גורארי, כהן, לנדא, סגל, קנטור, טווערסקי), and "the Tzanz-Klausenburger Rebbe", which can be either of two.
- By name alone, so worth a second look: videos 8846 and 6419, "Yosef Rosenfeld", are credited to 128, who has exactly that name.

**A full name that may be an existing speaker under another name** is held (`unified/data/source_speakers_held.json`): the class shows
the name but is under no speaker, until somebody says. Four were the same man (Yehuda, 2026-12-30): יהודה לייב שפירא is Leibel Schapiro (12), יוסף
יצחק גולדברג is Yitzchok Goldberg (120), מנדל פרלוב is Mendel Perlow (72) and מאיר שלמה קפלן is Shlomo Kaplan (59). Still held: יעקב גולדשמיט (10075?), גדליה
אוברלנד (10015?), יהודה לייב פויזנער (158?), יעקב אייזיק לנדא (80 or 142), משה ארונשטיין (10041?), יוסף צבי סגל (167?), שלום בער מאצקין (149?).

**In a resync** a title with a name no table has stays without a speaker, and nothing adds the person by itself. Read the new rows with no
speaker (`unified_speaker_id` null in `data/archive_ids`); a full name is appended to
`NEW_SPEAKERS` (never renumbered) or to the aliases. A title in any spelling the tables hold is credited by itself.

## The rule

1. **Names.** Each unified speaker (`is_person`) gives Hebrew variants exactly as `chasidut/scripts/rules.py` does
   (title prefix dropped; the full name and, for names of 3+ words, first + last word) and English variants the same
   way from `name_en` (Reb / Rabbi / Rav dropped). A variant two speakers share is dropped; one-word names never match.
   `ALIASES` (Hebrew) and `ALIASES_EN` add the channel's own spellings of unified speakers. `NEW_SPEAKERS` lists the
   teachers who are not unified speakers, with every spelling the channel uses.
2. **Normalising.** Hebrew: chasidut's `norm` (quotes and punctuation dropped, Yiddish vowel letters folded, so
   וויינפעלד = וינפלד). English: `enorm` (lower case, apostrophes and quotes dropped, `A"H` → `ah`). Names match on
   word boundaries; Hebrew names in the Hebrew text, English names in the English text.
3. **Longest match.** A match lying inside a longer one is dropped. Before this, "הרב יוסף יצחק גורארי" also matched
   "יצחק גורארי" (the 3-word variant of Reb Yitzchok Meir Gurary) and 35 videos were ambiguous.
4. **One person or none.** One person named → that person. Two or more → if all but one are followed by a mourner's
   honorific (ע"ה, ז"ל, זצ"ל, נ"ע, OBM, A"H, Z"L), the one left; otherwise none.
   - 4b. One person named, followed by a mourner's honorific, in a memorial or interview title (שלושים, יארצייט,
     זיכרונות מ…, קווים לדמותו, לע"נ, ראיון עם, Shloshim, Zicronos of, Memories, Interview) → none.
   - 4c. A panel (פאנל, Panel) → none.

5. **Names in another spelling, and the description (2026-12-22).** A video these rules leave with nobody is read once more by `scripts/ingest_rules.py` `TitleSpeakers`: a known speaker's name in another spelling, in the title (`title_name_*`, `title_speaker_name`, `title_surname_*`), and where the title credits nobody, in the video's own description (`desc_*`). Rule, counts and names left: [archive-ingest.md](archive-ingest.md) "Data gaps of the mini-site replan" 4.
6. **The playlist** ("Playlists" below) comes last: a teacher the video's own words name beats it.
7. **A person's decision** comes before all of them: one video (`ingest_rules.VIDEO_SPEAKERS`, method `video_map`), or whom the channel means by a name two men have (`OWNER_NAMES`, method `title_name_owner`, or `desc_name_owner` when the description names him).

`speaker_method` / `new_speaker_method` say which step gave the speaker, in this order: `video_map`, `title_rule`, `title_*`, `desc_*`, `playlist`, and last `title_surname_channel` (a bare surname as the channel uses it, where no playlist names him in full).

## Before and after

| | before | after |
|---|---|---|
| unified speaker (`speaker_id`) | 7,223 items, 5,871 h | **9,235 items, 7,648 h** |
| new speaker (`new_speaker`) | – | **2,121 items, 1,319 h** (78 teachers) |
| any speaker | 7,223 items, 5,871 h | **11,356 items, 8,968 h** (86% of hours) |
| no speaker | 5,569 items, 4,613 h | **1,436 items, 1,517 h** |
| `speakers_named` (2+ unified) | 118 | 107 |

Unified speakers who gained most: Reb Yossi Paltiel (42) 23 → 731 videos (53 → 631 h, almost all English titles);
Reb Yossi Jacobson (23) 6 → 271; Reb Leibel Schapiro (12) 110 → 313; Reb Moshe Eliyohu Gourarie (73) 97 → 190;
Reb Yakov Moshe Wallberg (44) 97 → 175; Reb Fishel Oster (60) 16 → 74; Reb Yosef Yitzchok Gurary (33) 3 → 42.

Changed attributions (51 videos that had a speaker before): almost all are rule 4/4b catching titles where the old
rule took the only *known* name, which was the subject or one of two teachers:
- "סיום השלושים של הרב יואל כהן ע"ה, הרב אליעזר ברוד" was Reb Yoel Kahn; now new speaker אליעזר ברוד (60).
- "ג' פתגמים מהרב יואל כהן ע"ה - פרשת וארא הרב יעקב ווינער" was Yoel Kahn; now Yaakov Winner (1).
- "התוועדות דידן נצח ה' טבת עם הרב מנחם מענדל גרונר - הרב מנחם מענדל גלוכובסקי" was Gluckowski (202); now none
  (two teachers).

## Aliases (unified speakers under the channel's spellings)

Each was checked against titles on the channel and against namesakes in `unified/data/speakers`.

| Spelling(s) | Unified | Why |
|---|---|---|
| יוסף יצחק ג'ייקובסון / גייקובסון / יעקובסון / יעקבסאן; YY Jacobson | 23 Reb Yossi Jacobson | unified spells יעקבסאהן; parsha and maamar classes as his |
| הרב ווכטר / וועכטר | 82 Reb Mendel Wechter | surname-only form for his Derech Mitzvosecha and Likkutei Sichos classes; no other Wechter in unified |
| הרב דייטש, דיישט, דיייטש | 58 Reb Chaim Shalom Deitch | surname-only and typos; the only Deitch |
| הרב גופין | 40 Reb Zalman Gopin | surname-only, his farbrengen and Derech Mitzvosecha series. Namesake 121 Yosef Yitzchok Gopin (3 HM items) appears on the channel only with his full name |
| הרב אופן | 36 Reb Yosef Yitzchok Ofen | surname-only Likkutei Torah classes and Sukkos farbrengens, as his; namesake 1687 Dovid Ofen has 1 class |
| יעקב לייב / ליב אלטיין | 9 Reb Leibel Altein | his full name |
| משה אליהו גוראריה, משה גוראריה, Moshe Gurary, Moshe E. Gourarie | 73 | spelling with final ה |
| יוסף יצחק גוראריה | 33 Reb Yosef Yitzchok Gurary | spelling |
| נתן גוראריה; Nossen/Nosson Gurary/Gourarie | 47 Reb Noson Gurary | spellings |
| משה וואלבערג / וולבערג; Moshe Wolberg | 44 Reb Yakov Moshe Wallberg | the channel also writes "הרב יעקב משה וואלבערג" for the same teacher |
| מיכאל (אהרן) זליגסון, הרב זליגסון | 98 Reb Michoel Seligson | |
| יוסף ישעי(') ברוין; Yosef Yeshaya Braun | 65 | |
| מנחם דוברוסקין, מנחם דוב דוברסקין | 1547 | |
| מנחם מענדל גלוכבסקי, הרב גלוכובסקי; Glukowsky | 202 | |
| ברוך ווילעלם | 1587 Rabbi Boruch Wilhelm | |
| משה הרסון / הערסון | 132 Reb Moshe Herson | |
| מענדל פערלאוו | 72 Reb Mendel Perlow | |
| אהרן דוד גאנץ; Aron David Ganz, Aaron Dovid Gancz | 32 Reb Aharon David Ganz | unified spells גאנז |
| Yosef Paltiel, Yossi Palteil, "Rabbi Paltiel" | 42 Reb Yossi Paltiel | surname-only only in his English series (Hayom Yom, Rebbe Rashab biography, Torah insights). Namesake 48 Aba Paltiel is not named in English on the channel |
| Leibel Shapiro / Shopiro, Lable Shapiro, Leib Schapiro | 12 Reb Leibel Schapiro | |
| Yisrael Friedman | 10 | |
| Shlomo Kaplen | 59 | |
| Shulem / Sholem Ber Levine | 74 Reb Sholom Ber Levin | the 770 library talks |
| Yisrael / Yisreal Deren | 109 | |
| Ezra Shochet / Schochet | 52 Reb Ezra Shochat | not 93 Immanuel Schochet |
| Yosef Klyan, Yossi Klyne | 66 Reb Yosef Klyne | |
| Osher Farkash | 85 Reb Asher Farkash | |
| Nissen Mangel | 53 | |
| Monis Friedman | 64 Reb Manis Friedman | |

**Left out on purpose** (namesakes; not attributed, listed here):
- "הרב פרקש" alone (156 videos, 97 h, Yiddish parsha talks 5783–5786): Reb Asher Farkash (85), Reb Yekusiel Farkash
  (34) and the channel's Rabbi Mordechai Farkash (new 29) and Rabbi Zalman Farkash all appear. Most likely Asher, but
  the title cannot say.
- "הרב גורארי" alone (16 videos, 23 h, farbrengens 5774–5775): six Gurarys are unified speakers.
- Ephraim Piekarski (25 videos, 46.4 h): two men of one name. **Owner, 2026-12-22:** the channel means the younger, of Morristown (70), by the bare name; y-dh (b98rtyQQMKs) is the older one, of Crown Heights (14). `OWNER_NAMES`, method `title_name_owner`; a later video with the name gets the same, and its method marks it for a look.
- יצחק גולדברג (new 10, 14 videos, 44 h) may be unified 120 Reb Yitzchok Goldberg (9 HM items) and אהרן גינסבורג
  (new 34) may be unified 118 Reb Aron Ginsberg (1 HM item; one English title "Rabbi Aron Ginsberg" does match 118).
  Both are kept as new speakers with `maybe_unified` set, until someone confirms.
- Michoel Gourarie (3 English titles) may be unified 68 Michoel Gurary (1 HM item); not aliased.

## New speakers (`data/new_speakers/`)

**Since 2026-12-21 they are unified speakers** (owner: "add them as archive speakers"; `unified/scripts/source_speakers.py`, [../../unified/docs/speakers.md](../../unified/docs/speakers.md) "Source teachers"): 68 have a speaker row of their own, id 10,000 + `new_speaker`; 8 were found to be existing speakers and are merged into them (10 → 120, 19 → 1557, 20 → 127, 34 → 118, 35 → 1552, 49 → 55, 50 → 142, 67 → 151); 32 and 72 are held for review. The items keep `new_speaker` (this table stays the channel's own list, and the title rule leaves out their unified rows so the two never compete); `archive_ids.py` maps each to its unified id. A new teacher added here in a resync is screened by unified against every speaker before it gets a row.

78 teachers at the first run (267 since 2026-12-30) the channel names who are not unified speakers: 2,121 videos, 1,319 h. Columns: `new_speaker` (local id,
1..N, numbered by hours at the first build on 2026-12-18; stable from now on, append only), `name_he` (the channel's
commonest Hebrew spelling, null for 4 teachers named only in English), `name_en` (the channel's English spelling,
when it uses one), `variants_he`, `variants_en`, `maybe_unified`, `note`, `items`, `hours`, `first_upload`,
`last_upload` (upload dates are `listing_relative`, see the items' `upload_date_method`). The names are the channel's
spellings; no English names were invented (unified's `name_en` for the others is a marked transliteration).

The largest (all under the 250-hour mini-site line):

| id | Name | Videos | Hours | What |
|---|---|---|---|---|
| 1 | יעקב ווינער (Yaakov Winner) | 234 | 120.4 | "Thought for the Week" (English); Yoel Kahn's sayings (Hebrew) |
| 2 | יוסף כצמאן / כאצמן (Yosef Katzman) | 438 | 97.7 | daily Hayom Yom, farbrengens, interviews |
| 3 | מאיר אשכנזי | 106 | 77.2 | halacha (Pesach, Shabbos, "טועמים הלכה") |
| 4 | זלמן לייב מארקאוויטש | 337 | 63.4 | daily Hayom Yom 5784–5785 |
| 5 | נפתלי ערלנגר | 36 | 61.2 | farbrengens |
| 6 | זושא וולף | 83 | 58.7 | Likkutei Sichos, farbrengens |
| 7 | Yitzchok Minkowicz | 69 | 56.9 | English maamarim / Kabbalah talks 5781 |
| 8 | יחזקאל קרישבסקי | 63 | 56.8 | halacha |
| 9 | שמואל אבצן (Shmuel Avtzon) | 51 | 44.6 | maamarim (not unified Gershon or Yonah Avtzon) |
| 10 | יצחק גולדברג | 14 | 44.2 | farbrengens (maybe unified 120) |
| 11 | זושא הורביץ | 46 | 43.6 | Tanya |
| 12 | חיים ליבערמאן | 32 | 36.9 | Torah Or |
| 13 | מנחם מענדל גרונר | 23 | 34.3 | farbrengens |
| 14 | שמואל לו (Shmuel Lew) | 25 | 27.4 | farbrengens, memories |
| 15 | גדליה אובערלנדער | 30 | 24.6 | halacha |
| 17 | יעקב שוויכה | 99 | 21.1 | short halacha clips |

## Playlists (after the title rule)

`rules.playlist_speaker`, applied in `build.py` once every playlist is captured. A playlist's teacher is the one unified speaker its title names (method `title`, 300 playlists) or, failing that, the speaker of at least 90% of at least 3 of its videos whose own words name one, when those are at least half of all its videos (`members`). A video whose title names nobody, and not two people, takes its playlists' teacher when they agree on one: `speaker_method` / `new_speaker_method` **`playlist`**.

- **Check:** on videos whose own title names a teacher, the playlist's teacher agrees on 5,862 and disagrees on 12.
- **Filled:** 305 videos with a unified speaker and 18 with a new teacher (323 videos, 219 h).
- **Silence counts (2026-12-22).** The `members` rule used to ask only the videos that name somebody. Playlist 498 (מאמרים של ראש השנה) holds 13 maamarim of four teachers; three named one teacher and the ten silent ones were given to him too, all 13 wrong: R' Kaplan 7, R' Gopin 3, R' Wechter 2 and R' Wilhelm 1 (their descriptions name them; the owner confirmed n 993). Tested on the rows whose title or description names somebody: in the 1 playlist where the teacher is named by less than half of the videos, 0 of 13 credits were right; in the 16 where he is named by 55% or more, 24 of 24. So the line is half. The videos that rest on `members` with nothing in their own words (14) are all in playlists whose title carries his surname, and stay.
- **The video's own words win (2026-12-22).** A playlist's teacher is not given to a video that credits somebody else (`TitleSpeakers.other_than`): another speaker, or a full name no speaker has that shares no word with his. y-1v3 ('התוועדות יב תמוז עם הרה״ח ר׳ הלל זלצמן') was credited to R' Mendel Wechter by its playlist and has no speaker now; 7wz, 7xk and 7y5 are R' Shlomo Zarchi, not R' Leibel Schapiro. A bare or misspelt name is not somebody else ('הרב מענדל', 'הרב משה גןרארי').
- **Decided one by one**, title and description disagreeing: n 5904 is R' Manis Friedman (the description quotes him in full; the title's name is his subject); n 1346 names two men and has none; n 1582 stays R' Wechter's (part 5 of his series, 1571–1575); n 4774 stays R' Zushe Alperovitz's (its description only quotes another).
- **chasidut.net** has no such rule: its teacher comes from the site's own teacher list or from the text, never from what other items of a list say, and a name in the title already beat the list. A description that credits another teacher did not, when his name was in a spelling the first text rule does not know: 3 rows of R' Deitch's list, now fixed (`chasidut/scripts/archive_ids.py`, review kind `speaker_title_over_list`): c-7bs is R' Nochum Greenwald, c-7bt R' Dovid Dubov, c-7q2 R' Wechter.
- **After it (first run):** unified speaker 9,540 videos (7,855 h), new teacher 2,139 (1,331 h), **no speaker 1,113 (1,298 h)**. The table above and "What is left" are from before this step.

## Joint titles (2+ people named)

Almost all are joint farbrengens: "התוועדות ה' טבת - הרב חיים שלום דייטש, הרב יוסף צבי סגל",
"הרב לייבל אלטיין והרב פישל אסטער". Until 2026-12-30 they had no speaker. Now (rule 4d) the class is under **the one the title names
first**, method `title_first_of_several`, and the others are in `co_speakers`, in the title's order: 112 videos. A video has one
speaker in every table and total, so a joint class is counted once; the sites name everybody on its page and list it on the
others' pages under "Together with other speakers". A panel still has none (4c): its title rarely names everyone. A joint video is
kept out of the event pairing by speaker, since another part of the evening may be under the other man. The memorial
pattern (one name with ע"ה, the speaker without) is handled by rule 4.

## What is left unattributed

**Since 2026-12-30: 188 videos** ("Every full name" above): titles with no name, panels, bare surnames and people the title is about. The table is the first run's.

1,436 videos, 1,517 h. By pattern (counted on the built items):

| Pattern | Videos | Hours | Why |
|---|---|---|---|
| A teacher's name that is in no table | ~560 | ~530 | about 500 different names, nearly all named once or twice (a guest at one farbrengen). Below the bar for a table entry |
| Hebrew title with no name at all | 482 | 472 | series parts: דרך מצוותיך 62, מאמר 66, ליקוטי תורה 54, ליקוטי שיחות 54, תורה אור 40, התוועדות 51, other 148. Many sit beside named parts of the same series (e.g. "דרך מצוותיך … הרב ווכטר"), but the title alone cannot say; playlists may |
| "הרב פרקש" alone | 156 | 97 | namesakes, above |
| Two or more teachers (joint) | 71 + ~30 | 170 + ~75 | above |
| Panels (rule 4c) | 29 | 50 | several speakers |
| Memorial subject only (rule 4b) | 34 | 24 | the speaker is someone the tables do not know |
| English title with no name | 32 | 31 | panels, "Thought for the Week" parts without a name |
| "הרב גורארי" alone | 16 | 23 | namesakes, above |

## Known errors of the rule

- A joint farbrengen that names two guests, one of them on the new-teacher list and one not, is credited to the one on the list ("Yud Tes Kislev Farbrengen with Rav Moshe Weinberger, Rabbi Dov Ber Pinson"). `speakers_named` lists unified speakers only, so such titles are not flagged.

- A deceased teacher's own old recording in a memorial-looking title would lose its speaker (4b), e.g. a talk by
  Reb Yoel Kahn replayed under a "יארצייט" title. The test titles keep the common false triggers out ("סיפורים וזיכרונות עם
  הרב אהרן יעקב שווי ע"ה" still goes to 37).
- A subject named without an honorific, beside an unknown speaker, still gets the video: "יארצייט הרה"ח ר' יואל כהן
  … הרב חיים דלפין" is fine (Delfin is a new speaker, so two names → none), but "What is Chassidus?, By Reb Elimelech
  Tzvibel, (Translated By Reb Yisreal Deren)" goes to Deren because "Tzvibel" is not a spelling of 77.
- Stories about tzaddikim name them as "ר' …" without a table entry, so they do not compete; if one were added to a
  table, a title like "סיפורי צדיקים … ר' אלימלך מליזענק זצ"ל, הרב שלמה זלמן העכט ע"ה" would rely on rule 4.
