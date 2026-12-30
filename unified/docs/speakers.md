# Speaker records: English names, the Wolosow merge, and an audit

Data-gaps gap 18 (`../../sites/docs/integration-todo.md`). Rules: `scripts/speaker_names.py` (tests `scripts/test_speaker_names.py`), applied by the `speakers` stage (`scripts/speakers.py`). Columns: `data/README.md` "speakers/". Counts are from `data/summary.json` `facts` (`speakers_name_en_*`).

<a id="rebbe"></a>
## The Rebbe is not one of the speakers (2026-12-24)

Kavod for the Rebbe: his own recordings are a category of their own, not an entry beside the teachers who explain him. A reader's comment on the owner's post said it, pointing at "person #2 in number of recordings", and the owner agreed: "it shouldn't be compared or like, with something else".

The data could not say this before. `is_person` is false for four rows that are three different things, so a consumer either ranked the Rebbe with the teachers or called him "not one person". `role` separates them:

| `role` | Rows | What it is |
|---|---|---|
| `rebbe` | 87 | the Rebbe |
| `rebbe_collection` | 215 Sicha Yomi | the Rebbe's own sichos, a short selection for each day, which HM files under the program's name as if it were an author. The program's site is thedailysicha.com |
| `collection` | 211 Various, 205 Maros Kodesh | a name that is no one person |
| `teacher` | all others | a teacher |

Method: a hand table by HM author id (`scripts/speakers.py` `ROLES`), not a rule on names. That Sicha Yomi is the Rebbe's is the commenter's statement and agrees with the program's public descriptions; the 990 recordings were not each listened to.

**Sicha Yomi keeps its own `speaker_id`.** Its recordings are dated by the program's schedule (5786, 5787), not by when the Rebbe spoke, so merging them into 87 would put 990 clips in the wrong years of the Rebbe's recordings. Sites show it under the Rebbe. Joining each clip to its farbrengen is not done.

For a consumer: leave both roles out of every list, rank, chart and count of speakers, and show them apart and first. The sites do (`../../sites/docs/owner-decisions.md` #23).

<a id="sites"></a>
## A speaker's own websites (`sites`, 2026-12-28)

The owner asked for "a concept of 'this speaker has sites [x,y,z]' and that's displayed prominently on their pages". `sites` is that list: a speaker's own website or YouTube channel, any number of them.

- **By hand.** No source states it, so each speaker's list is one decision, `sites:<speaker_id>`, in `data/overrides/speakers.json`. To add a site, add it to the list there and run the build. `check_sites` refuses a relative address, an unknown kind, a missing name in either language, or an address given twice.
- **Only a site that is the speaker's own.** A page about him on someone else's site, or a source that holds his classes among others', does not belong here.
- **Apart from the sources.** A source is where our recordings came from (`sites/packages/data/src/sources.ts`). The two can meet: zichronos.app and Rabbi Dalfin's channel are both. rabbidalfin.com is not a source of ours.
- **Shown** under the speaker's name on the archive and on explore, and on his mini-site's home page and in its footer.

| Speaker | Sites | From |
|---|---|---|
| 42 Reb Yossi Paltiel | insidechassidus.org | the owner, 2026-12-21 |
| 98 Reb Michoel Seligson | zichronos.app | `../zichronos/README.md` |
| 10052 Rabbi Chaim Dalfin | rabbidalfin.com, his YouTube channel | his assistant's request, approved by the owner; `../dalfin/README.md` |

## English names (`name_en`, `name_en_method`)

**Before:** 16 of 208 speakers had `name_en` null, all of them otzer-only speakers (an otzer presenter term that matched no HM author), Rabbi Boruch Wilhelm (1587) among them. The sites make a speaker's URL slug from `name_en` (`sites/packages/data/src/slug.ts`), so these 16 had an empty slug and the bare `/speakers/<id>` path, and an English page had no English name to show.

**Why the source can't give it directly.** Otzer HaChassidus names its presenters in Hebrew only (`oz_presenter` terms: `הרב ברוך וילהלם`). HM names every author in English, but these 16 have no HM author.

**Where it comes from.** The MP3 files otzer serves carry an ID3 `artist` tag (`../otzer/data/catalog/media_id3`, 6,902 files), usually the speaker's name in English. The rule takes the most common usable tag over the files of the speaker's classes; `speaker_names.py` has the details (what counts as usable, case variants, ties, the `Rabbi` added when the tag has no title). The tag is a source fact, but choosing among a speaker's tags is a rule, so the method is `id3_artist`, not `source`.

**Style.** Each name keeps its source's title. HM styles every author "Reb …" (ר'); otzer calls every presenter הרב, and its ID3 tags say "Rabbi …". So `name_en` is "Reb Yoel Kahn" for an HM speaker and "Rabbi Boruch Wilhelm" for an otzer-only one, matching their `name_he` (ר' … / הרב …). The spelling is the tag's own: "Boruch" (298 of 716 files; 415 are tagged in Hebrew and 3 are blank), not the "Baruch" the baruch-wilhelm mini-site had guessed.

**After [V]:** 190 `hm_author`, 14 `id3_artist`, 3 `override`, 0 null (207 speakers).

| Speaker | Hebrew | `name_en` | method | evidence |
|---|---|---|---|---|
| 1547 | הרב מנחם דוברסקין | Rabbi Menachem Dobruskin | id3_artist | 17 of 17 files |
| 1548 | הרב שניאור זלמן אשכנזי | Rabbi Shneur Zalman Ashkenazi | id3_artist | 8 + 2 in lower case; `Rabbi S Z Ashkenazy` (1) is initials and rejected |
| 1552 | הרב פישל דמיחובסקי | Rabbi Fishel Dmichovsky | id3_artist | 1 of 1 |
| 1557 | הרב הערשל ווייס | Rabbi Hershel Weiss | id3_artist | 19 of 19 |
| 1574 | הרב יוסף יצחק בלינוב | Rabbi Yosef Yitzchok Belinow | id3_artist | tag `Yosef Yitzchok Belinow`; `Rabbi` added from הרב |
| 1578 | הרב עדין אבן-ישראל | Rabbi Adin Even-Yisrael | id3_artist | 47 of 47 |
| 1587 | הרב ברוך וילהלם | Rabbi Boruch Wilhelm | id3_artist | 298 Latin tags, all this spelling |
| 1681 | הרב זאב סלאווין | Rabbi Zev Slavin | id3_artist | 2 of 2 |
| 1682 | הרב אלתר אליהו פרידמן | Rabbi Alter Eliyohu Friedman | id3_artist | 2 of 2 |
| 1686 | הרב יוסף יצחק חיטריק | Rabbi Yosef Yitzchok Chitrik | id3_artist | 1 of 1 |
| 1687 | הרב דוד אופן | Rabbi Dovid Ofen | id3_artist | 3 of 3 |
| 1702 | הרב שלום דוד סגל | Rabbi Sholom Dovid Segal | id3_artist | 6 of 6 |
| 1715 | הרב מיכאל טייב | Rabbi Michoel Tayeb | id3_artist | 95 of 95 |
| 1884 | הרב אפרים פיקרסקי | Rabbi Efraim Piekarski | id3_artist | 18 `Efraim`, 7 `Ephraim` (HM spells it Ephraim) |
| 58 | ר' חיים שלום דייטש | Reb Chaim Shalom Deitch | override | owner's spelling (2026-12-15); HM and the ID3 tags spell it `Deutch` |
| 1759 | הרב שמואל רסקין | Rabbi Shmuel Raskin | override | no class in the capture, so no tag |
| 1843 | הרב יעקב יוסף קופרמאן | Rabbi Yaakov Yosef Kuperman | override | only tag `R' Y Y/Kuperman` (initials, rejected) |

What the rule can get wrong: a minority spelling may be the better one (Piekarski: the tags prefer `Efraim`, HM `Ephraim`), and a tag is whatever the uploader typed. The two hand names for 1759 and 1843 are transliterations of the Hebrew, for owner review; 58 is the owner's spelling. A `name_en:<speaker_id>` decision in `overrides/speakers.json` replaces any name.

## Reb Chaim Wolosow: HM authors 217 and 218 merged

**Before:** speakers 217 (32 recordings, 36.8 h) and 218 (24, 32.4 h), both `Reb Chaim Wolosow` / `ר' חיים וואלאסאוו`, both `hm_only`, the same slug `reb-chaim-wolosow`.

**Why.** It is not otzer: neither has an otzer term. HM itself serves the teacher under two author ids (`../chassidus/data/catalog/authors`: 217 with 33 classes, 218 with 25; both `/authors/{id}` pages answer 404, so the names come from the items). The pipeline does not merge HM authors with each other by rule (only through an otzer term), so the review queue asked (`speaker_hm_duplicate`, suggested `merge`).

**Evidence that they are one person [V].** All 56 items of both ids are in one HM category, 56077, a single course on Torah Ohr and Likkutei Torah in the English Library, and the two ids alternate through it in parsha order: 217 has Vayishlach, Vayeishev, Tetzaveh and Purim; 218 has Vayechi, Shemos, Bo through Ki Sisa, Vayakhel. One course by one teacher.

**How it is merged.** The pipeline's own mechanism: the decision `hm_authors:217,218` → `merge` in `overrides/speakers.json` (by the data-gaps team, for owner review). The id rule is unchanged (`ids.speaker_id_hm`: a merged speaker's id is its smallest HM author id), so the speaker is **217**, whose id, name and slug stay as they were; **218 is retired** and its recordings now carry `speaker_id` 217 (`speaker_method` `author`; `hm_author_ids` [217, 218], `method` `override`). No other speaker id moves. **After [V]:** speaker 217 has 56 recordings; there is no speaker 218.

## Audit of all speakers [V]

Checked on the built `data/speakers/` (207 rows), with the sites' slug rule applied to `name_en`:

| Problem | Before | After |
|---|---|---|
| `name_en` null (so the slug is empty) | 16 | 0 |
| two speakers with the same `name_en` | 1 pair (217/218) | 0 |
| two speakers with the same `name_he` | 1 pair (217/218) | 0 |
| two speakers with the same slug | 1 pair (217/218) | 0 |

Left open at the time: **Piekarski**, decided by the owner on 2026-12-22, below.

## The two Rabbis Ephraim Piekarski (owner, 2026-12-22)

The owner: "Yes, there are 2 Ephraim Piekarskis, an older who lives in CH … wrote tosfos in english, and a younger who lives in morriston". So HM's two author ids are two men, and otzer's presenter is the older one.

| Speaker | Who | Decision (`data/overrides/speakers.json`) |
|---|---|---|
| 14 `Reb Ephraim Piekarski (Crown Heights)`, ר' אפרים פיעקארסקי (קראון הייטס) | the older, of Crown Heights | `otzer_term:884` → HM author 14; `name_en:14`, `name_he:14` add the place |
| 70 `Reb Ephraim Piekarski (Morristown)`, ר' אפרים פיעקארסקי (מאריסטאון) | the younger, of Morristown | none needed: HM's names say it. `hm_authors:14,70` records that they are two |
| 1884 (otzer's `Rabbi Efraim Piekarski`) | retired: its recordings are 14's | |

- **Merge.** All 35 otzer recordings are now 14's, and the ordinary pairing rules found 34 of them to be HM recordings of his (tier A), so each class counts once: Zos Chanuka and Yud-Beis Tammuz maamarim, 1002283–1002287 = 102–106, 1002354–1002360 = 177–183, 1002373–1002376 = 192–195, 1003184 = 367, 1005458–1005461 = 221–224, 1007485–1007497 = 263–275. The one left, 1008708 (חייב אינש), is in no other source.
- **The channel** means the younger one by the bare name: all 25 of its videos that name an Ephraim Piekarski are 70's (`speaker_method` `title_name_owner`, [../../ytchassidus/docs/speakers.md](../../ytchassidus/docs/speakers.md)), except y-dh (b98rtyQQMKs), which is the older one's HM 3565. That is by the owner's word for these videos, and a rule for later ones: a later video is worth a look, so its method is its own.
- **A Hebrew name by decision.** `name_he:<id>` in the overrides sets `name_he` as `name_en:<id>` sets `name_en`; `name_he_method` says `source` or `override`.
- **Old addresses.** `data/speakers_retired.json` lists each speaker id a decision merged and each English name one replaced, with the speaker to go to (1884 → 14, 218 → 217, and the old names of 14 and 58). The sites' data build carries it (`speakers-retired.json`) and the archive writes a redirect for each old speaker page. Pages under a speaker (`/speakers/1884-…/…`) are not redirected.

## Source teachers: Rabbi Baras and the teachers other sources name (2026-12-21)

**Owner, 2026-12-21:** the 78 teachers the @chassidus channel names whom the archive did not have, "add them as archive speakers, along with Baras". Before this they were source-local: Rabbi Baras was a row the sites' data build made itself (id 9001, `BARAS_ID` in `sites/packages/data`), and the channel's teachers had only a name on their videos (`ytchassidus/data/archive_ids` `speaker_name`, method `new_speaker_title_rule` / `new_speaker_playlist`) and no speaker page. video.chasidut.net had the same gap: 140 items whose title names a teacher no speaker matched (`chasidut/data/archive_ids` `speaker_name`, method `title_speaker`).

Rule: `scripts/source_speakers.py` (tests `scripts/test_source_speakers.py`), called by the `speakers` stage after the otzer/HM rows and before the `name_en:` overrides. Its docstring has the details.

**The teachers** come from four tables, each with the source's own stable number (append-only):

| Source | Table | Teachers |
|---|---|---|
| `baras` | `../baras/sync.json` `speaker` | 1 (Rabbi Baras) |
| `ytchassidus` | `../ytchassidus/data/new_speakers/` (`new_speaker`, built by `ytchassidus/scripts/build.py` from `rules.NEW_SPEAKERS`) | 78 at the first run, 267 since 2026-12-30 (below) |
| `chasidut` | `../chasidut/data/new_speakers.json` (hand-made, 2026-12-21: the full names in chasidut's `speaker_name` that are not one of the channel's 78) | 23 |
| `drives` | `../drive-sync/data/new_speakers.json` (hand-made, 2026-12-25 to 2026-12-30: the teachers the copied Drives and channels and the linked sources name whom the archive did not have) | 33, of whom 4 are held and 1 is merged (29 יוסף יצחק כצמן, the channel's יוסף כצמאן, 10002) |

**Ids [V]:** a new range, `ids.speaker_id_source(source, n)`: Baras 9,000 + 1 = **9001** (the id the sites already used, so his URL `/speakers/9001-rabbi-baras` does not move), the channel 10,000 + `new_speaker` (10001–10078, to 10267 since 2026-12-30), chasidut 20,000 + `new_speaker` (20001–20023), the Drives 30,000 + `new_speaker` (30001–30033). Otzer-only ids (term id + 1,000) now assert they stay below 9,000.

**Same person or a new one.** Each teacher's Hebrew name and every spelling of it was screened against every otzer/HM speaker and every other source teacher with this stage's own pair rule (`pair_class`: exact, strong, weak; surname-only means another first name and is not a hit), and its English names against every `name_en`. On top of the rule, each teacher was checked by hand against chasidut's matcher (`archive_rules.SpeakerNames`, which knows Yiddish spellings, וו for ב, and short first names such as פישל for אפרים), the channel's and chasidut's titles, and the speaker chasidut already gives the same audio (the audio pass's `skipped_copy` matches). The answers are `DECISIONS` in the script, each with its evidence. A teacher the screen hits that has no decision is held, never created, and the tests fail until it is decided, so a resync cannot make a second row for an existing speaker unseen.

| Outcome | Teachers | Rows |
|---|---|---|
| own row (`method` `source_teacher`) | Baras, 68 of the channel's, 18 of chasidut's | **87** |
| merged into an existing speaker (`source_ids` on that speaker) | 8 of the channel's | 0 |
| held for review | 2 of the channel's, 5 of chasidut's | 0 |

**Merged [V]** (`DECISIONS`, `merge`; the speaker's `source_ids` lists the teacher, and the channel's videos take that speaker with `unified_speaker_method` `source_teacher_merged`):

| Channel teacher | Speaker | Evidence |
|---|---|---|
| 10 יצחק גולדברג / גולדבערג (14 videos) | 120 Reb Yitzchok Goldberg (ר' יצחק גאלדבערג) | strong; HM 120 has the 3 Tammuz 5778 farbrengen the channel has; chasidut gives its 4 copies 120 |
| 19 צבי ווייס, נפתלי צבי ווייס (14) | 1557 Rabbi Hershel Weiss | strong (הערשל is צבי); chasidut gives 6 copies of the same audio 1557 |
| 20 יוסף יצחק גורביץ (12) | 127 Reb Yosef Yitzchok Gurevitch (גורעוויטש) | the same name, Yiddish spelling; chasidut's copy is 127 |
| 34 אהרן גינסבורג / גינזבורג (6) | 118 Reb Aron Ginsberg | strong; the channel's English "Rabbi Aron Ginsberg" already matched 118; chasidut's 3 copies are 118 |
| 35 אפרים דמיחובסקי (7) | 1552 Rabbi Fishel Dmichovsky | פישל is אפרים, a rare surname; chasidut's 2 copies are 1552 |
| 49 אברהם ברוך פעווזנער (10) | 55 Reb Avrohom Baruch Pevzner (פבזנר) | וו for ב (chasidut's NAME_HAND says the same); chasidut's copy is 55 |
| 50 יצחק אייזיק לנדא (9) | 142 Reb Chaim Yitzchok Isaac Landau | weak (142's name less its first first name); 142's HM items are the 19 Kislev 5782 melave malka and the channel has his 5782 melave malka before 19 Kislev; chasidut gives 2 of the 3 copies 142. (ytchassidus/docs/speakers.md had noted "not 142" without evidence.) |
| 67 יוסף יצחק נעמינאוו (2) | 151 Reb Yosef Yitzchok Nemenov | strong (one vowel letter); the channel's נעמאנאוו already matched 151 |

**Held for review [V]** (no row; the source keeps showing the name; `data/source_speakers_held.json`). To settle one, change its `DECISIONS` entry to `merge` (with the speaker id) or `new`, and rebuild:

| Teacher | Candidates | Why it is unclear |
|---|---|---|
| ytchassidus 32 יוסף יצחק גולדברג (2 farbrengens, Monsey) | 120 | 120's name with one more first name; nothing ties them |
| ytchassidus 72 יהודה לייב שפירא (3 videos) | 12 Reb Leibel Schapiro | ליבל is a short form of יהודה לייב; the channel calls 12 "לייבל" on 300+ videos |
| chasidut 3 יעקב גולדשמיט (1 item) | 10075 Rabbi Yakov Goldschmid | ט for ד |
| chasidut 6 גדליה אוברלנד (1) | 10015 Rabbi Gedalia Oberlander | the surname cut short; almost certainly him |
| chasidut 11 מנדל פרלוב (1) | 72 Reb Mendel Perlow | ב for וו |
| chasidut 21 יהודה לייב פויזנער (1) | 158 Reb Leibel Posner | לייבל is a short form of יהודה לייב |
| chasidut 22 יעקב אייזיק לנדא (1) | 80, 142 | shares a first name with each |

Two of chasidut's names are not in its table because chasidut's own matcher gives them to a new row: הירשל ראסקין → 10042 Rabbi Tzvi Hirsh Raskin (`title_first_name_alias`) and אברהם יצחק שמטוב → 10061 Rabbi Avrohom Shemtov (`title_speaker_name` / `title_name_normalised`). Among the 78 themselves the screen found one weak pair (10 and 32, above); the other shared surnames have different first names (Groner 13 and 47, Kaplan 18 and 71, Hecht 38 and 70, Ashkenazi 3 and 46, Schapiro 58, 66 and 72, Raskin 37 and 42, Beck 56 and 69).

**Names [V].** `name_he` is the source's spelling with הרב, the title the channel's and the site's titles give every teacher (Baras: his sync.json name, הרב בראס). Four of the channel's teachers are named only in English (10007 Minkowicz, 10043 Silberberg, 10059 Weinberger, 10077 Taub): `name_he` null. `name_en`:

- `source` (21): the source's own English: Baras's sync.json, and the channel's English titles for 20 teachers, with `Rabbi` put in front: Rabbi Yaakov Winner, Yosef Katzman, Yitzchok Minkowicz, Shmuel Avtzon, Shmuel Lew, Mendel Kaplen, Yosef Kantor, Simon Jacobson, Mordechai Farkash, Levi Yitzchak Raskin, Naftali Silberberg, Yehuda Krinsky, Yosef Minkowitz, Chaim Schapiro, Moshe Weinberger, Avrohom Shemtov, Levi Garelik, JJ Hecht, Nochum Kaplan, Shais Taub.
- `transliteration` (66, **derived**): the source gives no English. The Hebrew name word by word through `WORDS`, a hand table in the script, with `Rabbi` in front. First names are spelled the archive's way (Avrohom, Yitzchok, Dovid, Sholom, Yisroel, Yakov; the test checks each against the commonest spelling of that word in the HM speakers' names, aligned word by word, one listed exception: הירש is Hirsh, where the one aligned HM name gives Heschel). Surnames are spelled by sound, in the spelling the archive or common use gives the family where there is one (Schapiro, Greenfeld, Labkowsky, Bistritzky, Kalmenson, Slavaticki). Every one is a guess for the owner to correct with a `name_en:<speaker_id>` override; the ones least sure: 10017 Shvicha (שוויכה), 10027 Vishetsky (וישצקי), 10053 Shloma (שלאמע), 10057 Hus (הוס), 10062 Marilus (מרילוס), 20001 Meizlish (מייזליש), 20013 Gerlitzky (גרליצקי), 10036 Lee (לי).

Transliterated names: 10003 Meir Ashkenazi; 10004 Zalman Leib Markowitz; 10005 Naftali Erlanger; 10006 Zushe Wolf; 10008 Yechezkel Krishevsky; 10011 Zushe Horowitz; 10012 Chaim Lieberman; 10013 Menachem Mendel Groner; 10015 Gedalia Oberlander; 10016 Aharon Breuer; 10017 Yakov Shvicha; 10021 Kalman Weinfeld; 10022 Dovid Aba Zalmanov; 10024 Menachem Mendel Gordon; 10025 Yosef Yitzchok Butman; 10026 Yosef Yitzchok Ganzburg; 10027 Michel Vishetsky; 10030 Shlomo Chaim Feldman; 10031 Meir Levinger; 10033 Nochum Greenwald; 10036 Reuven Lee; 10038 Shlomo Zalman Hecht; 10039 Shmuel Pressman; 10040 Nachman Yosef Wilhelm; 10041 Moshe Ornstein; 10042 Tzvi Hirsh Raskin; 10044 Shlomo Galperin; 10045 Menachem Mendel Greenfeld; 10046 Mordechai Shmuel Ashkenazi; 10047 Leibel Groner; 10048 Moshe Slavaticki; 10051 Menachem Mendel Itzinger; 10052 Chaim Dalfin; 10053 Dovid Shloma; 10056 Yeshaya Yosef Beck; 10057 Boruch Aharon Hus; 10060 Eliezer Brod; 10062 Yisroel Marilus; 10064 Sholom Moshe Paltiel; 10065 Chaim Shlomo Diskin; 10066 Elisha Schapiro; 10068 Zalman Gorelik; 10069 Yisroel Beck; 10073 Boruch Kahana; 10074 Mordechai Menashe Laufer; 10075 Yakov Goldschmid; 10076 Moshe Kotlarsky; 10078 Yisroel Shmotkin; 20001 Avrohom Meizlish; 20002 Mendel Morozov; 20004 Dovid Feldman; 20005 Dovid Meir Druckman; 20007 Yosef Yitzchok Silberstrom; 20008 Asher Lemel Cohen; 20009 Yosef Yitzchok Kalmenson; 20010 Eliyahu Kirschenbaum; 20012 Yosef Avrohom Heller; 20013 Avrohom Boruch Gerlitzky; 20014 Yisroel Tzvi Glitzenstein; 20015 Avrohom Shmuel Bukiet; 20016 Mendel Raskin; 20017 Shneur Zalman Labkowsky; 20018 Boruch Hertz; 20019 Mordechai Bistritzky; 20020 Meir Aharon; 20023 Moshe Lazar.

**2026-12-30: everyone a title names in full.** Yehuda asked for the classes under "speaker not listed" whose title names the speaker. The channel's table grew by 189 teachers (`new_speaker` 79–267; [../../ytchassidus/docs/speakers.md](../../ytchassidus/docs/speakers.md) "Every full name"), 188 of them rows of their own: 510 speakers now. Five are Rebbes known by title (`REBBE_HE`; 10265 Amshinover Rebbe), whose English name keeps the word "Rebbe". In the seforim archive itself 24 recordings got the speaker their title or folder names (`attributions.json`), and the 161 stories HM files under קול רבינו without an author are the Rebbe's (method `folder`). 2,260 recordings there still have none: no title names anybody in full.

**Audit after the first run [V]:** 294 speakers (207 otzer/HM + 87); `name_en` null 0; no two speakers share a `name_he`, a `name_en` or a slug (`verify.py` `check_speakers` now checks all three, and that every source teacher sits in one row under the id rule).

**Where the sources point at them [V].**
- ytchassidus (`scripts/archive_ids.py`): a video whose new teacher has a unified row takes it, `unified_speaker_method` `source_teacher` (2,060 videos) or `source_teacher_merged` (74); `speaker_method` keeps how the teacher was found (`title_rule`, `playlist`). 5 videos stay name-only (held teachers 32 and 72). Series keys keep the channel's teacher number (`n<id>`), so no series moved.
- chasidut (`scripts/archive_ids.py`): its matcher reads unified's speakers, so the rebuild gave 97 items a speaker with its usual methods (`title_speaker_name` and the rest), and one hand entry (`NAME_HAND` 'נפתלי צבי ווייס' → 1557, as the merge above) one more; no item changed from one speaker to another. 42 items keep a name only (surnames alone such as גורארי, פרקש; the held names).
- The sites' data build (`sites/packages/data`) no longer makes Baras's row: it reads 9001 from unified (`source_ids` `baras:1`) and keeps the slug in `../baras/sync.json`, so his path stays `/speakers/9001-rabbi-baras`.

What a source teacher's row lacks: `otzer_term_ids`, `hm_author_ids` are empty and `otzer_classes`, `hm_items` are 0, since neither site has them; no unified recording carries their ids (their recordings enter at the sites' data build).

## Not in any source: a speaker biography

Neither site gives one. HM's author record has names and counts only (`../chassidus/data/README.md` "catalog/authors"), otzer's presenter term a Hebrew name and a count. So there is no biography field; the mini-sites' about pages stay drafts for the owner.

## HM items whose file name names another speaker (2026-12-18)

Found while judging Reb Shalom Charitonov (25) for a mini-site. The `flags` stage already lists every HM item whose file name holds another author's name (`hm_filename_names_other_speaker`, 30 rows, each with an `attribution` review row), but a flag never changes a speaker: only `overrides/attributions.json` does (`hm_item:<id>` → `{"speaker_id": n}`; the item's `speaker_method` becomes `override`). Each group was checked against the HM category, the publisher's code in the file name (`mr494`: one code is one teacher's class, numbered in upload order), the other items of near-identical length and the MD5s (`../../chassidus/data/hosting/`).

| HM items | HM author | File name names | Evidence | Decision |
|---|---|---|---|---|
| 48310–48319 (10; זאת חוקת - תשכ"ט #1–12, category 63406, 6.4 h) | 25 Charitonov | Reb Shlomo Kaplan (59): `…_reb_shlomo_kaplan_5784_mr494_part_N` on all ten | The code sits in Kaplan's run (mr489–mr493 and mr497–mr498 are his, mr495–mr496 Charitonov's), and Kaplan's file names carry a year after his name (229 of his 543, against 22 of Charitonov's 358). No copy elsewhere | **Reverted 2026-12-17**: kept as 25 Charitonov (`confirm: true`); see the note below |
| 48411–48415 (5; להבין ענין נרות חנוכה תשכ"ו, Series #7, category 63417) | 8 Yoel Kahn | Kaplan: `…_reb_shlomo_kaplan_mr498_part_N` | The same MD5 as Kaplan's own 48406–48410 (author 59, the same file names), already one `hm_same_md5` cluster each: a third upload of his mr498 | **Applied**: speaker 59. Counted hours do not move (the items were never canonical) |
| 48924–48933 (10; ונחה עליו תשי"ד, category 63452) | 77 Zwiebel | Reb Yoel Kahn: `…_reb_yoel_kahn_mr518_part_N` | The same MD5 as Reb Meilich Zwiebel's own 5248–5257 (`…_reb_meilich_zwiebel_mr261_part_N`), already clustered. The bytes are Zwiebel's, so the author is right and the file names are wrong (mr518 is Charitonov's code in the same category) | **Kept** (confirmed 2026-12-18): `{"speaker_id": 77, "confirm": true}` closes the review rows |
| 48800–48801 (2; Podo BeSholom 5726, English Library) | 60 Oster | Charitonov: `…_reb_shalom_charitonov_mr508_part_N` | Only the file name. No copy anywhere (Charitonov's own Podo BeSholom, mr507, is 10 parts of other lengths), and HM files it in the English Library, where Oster has 401 item placements and Charitonov 32 | **Kept** Oster (decided 2026-12-18, below) |
| 19648 (1, category 56077 "Trending") | 60 Oster | Reb Berel Korf: `…ryy32_part_2` | The same MD5 as 19628 (author 78 Korf, file name `test`) | **Reassigned** to Korf (78) (decided 2026-12-18, below) |
| 19952 (1; התוועדות - ו' תשרי, category 29149) | 36 Ofen | Korf: `…ryy32_part_5` | The same MD5 and file name as Korf's 19951. The listing is Ofen's farbrengen with Korf's file attached | **Reassigned** to Korf (78) (decided 2026-12-18, below) |
| 19600 (1; התוועדות ר"ח מנחם אב) | none | Reb Pinye Korf: `1_av_5772_01_reb_pinye_korf_his086_part_1` | The same URL as Pinye Korf's 12266, already one `hm_same_url` cluster | **Reassigned** to Pinye Korf (41) (decided 2026-12-18, below) |

The applied decisions are in `data/overrides/attributions.json` with the evidence in each `note`; the review queue marks their rows `decided`. The flags themselves stay (they compare the file name with the HM author, which is a source fact). Speaker totals after the fix (sites data build): Kaplan 542.3 → 548.7 h, Charitonov loses the same 6.4 h; with the `hm_credit_offset` pairs ([pairing.md](pairing.md)) Charitonov is at 219.9 h, under 250.

### The open cases decided (2026-12-18)

The owner delegated these. Each was weighed on the file name against the HM author, MD5 and size twins (`../../chassidus/data/hosting/`), the publisher's upload-code run, the HM folder, the part lengths and bit rates of each candidate's other uploads, and otzer copies. No audio comparison was needed: where a duplicate existed the MD5 already proves it, and where none existed there was nothing to compare against (the envelope check proves "same recording", not "same voice"). The decisions and their evidence are in `data/overrides/attributions.json`; the review rows read `decided`.

**The upload codes carry the previous teacher's name forward.** HM's English "Podo BeSholom (5726)" batch runs mr503 Gourarie (English), mr504, mr505 Kaplan, mr506 Gourarie (Yiddish), mr507 Charitonov (Yiddish), mr508. mr504's file names say `reb_moshe_gourarie`, the name on mr503; mr508's say `reb_shalom_charitonov`, the name on mr507. In both, HM's author, HM's folder and the recording's shape agree with each other against the file name. Part lengths over each teacher's other `mr`-coded uploads (parts over 10 minutes, the disputed items left out):

| Speaker | mr parts | median | 10th–90th percentile | in 1,300–1,450 s | in 3,400–4,800 s |
|---|---|---|---|---|---|
| 59 Kaplan | 154 | 3,686 s | 3,070–4,681 s | 0 | 102 |
| 73 Gourarie | 78 | 2,486 s | 1,747–3,556 s | 2 | 10 |
| 60 Oster | 245 | 1,420 s | 1,269–1,580 s | 117 | 4 |
| 25 Charitonov | 150 | 2,351 s | 2,116–2,591 s | 0 | 6 |

| HM items | HM author | File name names | Evidence | Decision |
|---|---|---|---|---|
| 48443–48449 (7; Podo BeSholom (5726) #1–7, mr504) | 59 Kaplan | Gourarie: `…_reb_moshe_gourarie_mr504_part_N` | HM files them in Kaplan's own folder, Podo BeSholom (5726) > Series 1 (63422), beside his Series 2 (63424, mr505); Gourarie's English Podo BeSholom is mr503 (63421, 4 parts). Parts of 3,499–4,782 s, Kaplan's length (table); 112–128 kbps like Kaplan's mr511 (112) and mr497 (112/192), where Gourarie's mr uploads are 56/64. No MD5 or duration twin, no otzer copy | **Kept** Kaplan: `confirm` decisions. Not flagged before (below) |
| 48800–48801 (2; Podo BeSholom (5726) #1–2, mr508) | 60 Oster | Charitonov: `…_reb_shalom_charitonov_mr508_part_N` | Oster's slot in the batch (his own English Library folder 63428); 1,326 s and 1,419 s, Oster's part length (117 of his 245 mr parts are in 1,300–1,450 s, none of Charitonov's 150); Charitonov's Podo BeSholom is the Yiddish mr507 (10 parts, 2,222–2,712 s). English Library: Oster's 381 recordings with a known language are all English; Charitonov has 32 English Library items, none of this length. No MD5 twin, no otzer copy | **Kept** Oster: `confirm` decisions |
| 19648 (1) | 60 Oster ("Project Likutei Sichos", English Library "Trending") | Reb Berel Korf | The same MD5 and size as Korf's 19628; the file name is his `ryy32` series (Ki Imcha HaSelicha 5709), whose parts 4 and 5 (19646, 19951) are his in the Yiddish library | **Reassigned** to Korf (78): the listing carries his file, and a recording's speaker is whoever is in the file |
| 19952 (1) | 36 Ofen ("התוועדות - ו' תשרי") | Reb Berel Korf | The same MD5, size and file name as Korf's 19951 | **Reassigned** to Korf (78), the same reason |
| 19600 (1) | none | Reb Pinye Korf | The same URL, MD5, size and file name as Pinye Korf's 12266 (א׳ מנחם אב ה׳תשע״ב #1) | **Reassigned** to Pinye Korf (41) |
| 48924–48933 (10, above) | 77 Zwiebel | Yoel Kahn | The bytes are Zwiebel's own 5248–5257 | **Kept** Zwiebel: `confirm` decisions, so the review rows close |

A `confirm` decision (`{"speaker_id": n, "confirm": true}`, `data/README.md` "overrides") records "the author is right, the file name is wrong": it closes the review row, leaves the speaker and `speaker_method` (`author`) as they were, and is never reported stale. The flags stay, since they state a source fact.

**Totals.** 19648, 19952 and 19600 are non-canonical members of their duplicate clusters (19628, 19951 and 12266 are canonical), so no counted total moves (sites data build: Oster 368.8 h, Ofen 732.9 h, Berel Korf 110.2 h, Pinye Korf 42.3 h; Kaplan 548.7 h, Charitonov 219.9 h, Gourarie 531.4 h). Berel Korf's speaker record lists two more HM items, Pinye Korf's one more. A listing moved to the file's speaker keeps its own title, which describes the listing, not the file, so the cluster facet fill no longer lets it fill the file's own rows (`rec_facts.cluster_sources`, [recording-facts.md](recording-facts.md)): without that, 19648's Likkutei Sichos 24 / Vayelech facets would have spread to Korf's canonical 19628. 19952 now takes the Sefer HaMaamarim 5709 section of its twin 19951 and joins Korf's weekly-class series 391490078. 19648 keeps `spoken_lang` `en` (`hm_library_en`, from the listing's English Library folder), though the file is a Yiddish-library class; no `language` override was added because Korf's language is not stated anywhere.

**For the owner: the mr494 decision looks wrong by the same evidence.** 48310–48319 (author 25 Charitonov, file names `reb_shlomo_kaplan_5784_mr494`) were reassigned to Kaplan with the owner's approval, on the upload-code run and the year after the name. The same copy-forward pattern explains both: mr493, the code before, is Kaplan's. Against Kaplan: the parts run 2,111–2,411 s, below Kaplan's 10th percentile (3,070 s) and inside Charitonov's range (median 2,351 s); they are 192 kbps like Charitonov's mr496; HM files them in the Yiddish library's Sefer HaMaamarim Melukat part 4 (63406), next to Charitonov's mr495 and mr496 (Tefilah LeMoshe 5729, 63408/63409); and Kaplan already has his own Yiddish זאת חוקת תשכ"ט (4278–4286, 9 parts of 3,178–3,553 s) and an English one (mr492). **The owner reverted it on 2026-12-17**: the ten decisions now read `{"speaker_id": 25, "confirm": true}`. (Reverting meant deleting the ten `hm_item:48310`–`48319` decisions (or answering them `{"speaker_id": 25, "confirm": true}`.) That puts Charitonov at about 226 h, still under 250, and Kaplan at about 542 h.

## File-name names: the flag matcher (2026-12-18)

The `hm_filename_names_other_speaker` flag only searched file names for each author's full `name_en` slug (`reb_moshe_eliyohu_gourarie`), so a file name with a shorter form (`reb_moshe_gourarie`, 52 items) never matched, which is why mr504 was never flagged. The matcher now reads the names HM's file names actually use (`flags.filename_names`, tests `scripts/test_flags.py`):

- a **name run** is the letters-only words after `reb`, `rabbi` or `harav`, up to the first word with a digit or a stop word (`part`, `page`, `chapter`, a month …), so `…_page_116_reb_moshe_gourarie_mr504_part_1` gives `moshe_gourarie` and `… - reb fishel oster - 5785` gives `fishel_oster`;
- a run belongs to a **speaker** (HM authors mapped to speakers, so Wolosow's two author ids count together) when that speaker's items carry it on at least 3 items and at least 80% of the items carrying it; each author's `name_en` also counts unless the files give the run to someone else. 215 runs;
- a file name names a speaker when one of its runs, or the longest 2+-word prefix of a run, is in the table.

**Rerun [V]:** 37 `hm_filename_names_other_speaker` rows, the 30 from before and 7 new, all Kaplan's mr504 (decided above). No earlier flag dropped. Runs left out of the table because no speaker holds 80% of them are people a file is about, not speakers: the Nikolayev chassidim of the Heichal Neginah niggunim (`aharon_charitonow`, `sholom_charitonow`, `avrohom_charitonow`, `hillel_paritcher_heichal_neginah`, `peretz_motchkin` …), almost all on items with no HM author. So no new unclear cases.
