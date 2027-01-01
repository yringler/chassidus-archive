# Search by meaning, answers, and the MCP server

The Worker `shiurim-search`, at `https://search.shiurim.torahlearningtools.com` (`search` in `config/site.json`). It finds the parts of classes nearest to a question in meaning, whatever language either is in, and for people who signed in it writes an answer from them. The sites' search is in the browser ([../../docs/transcript-features.md](../../docs/transcript-features.md#search)) and goes on by words when this Worker is not there.

| Address | Who | What |
|---|---|---|
| `GET /v1/search?q=` | everyone | `{hits: [{id, i, s, title, score}], meant?}`, at most 50, best first ([`meant`](#when): what a question that depends on the day was taken to be): at second `s` of recording `id`. `i` is the entry's place in `entriesOf` (`@tlt/data/notes-search`) of the recording's notes. Kept a day |
| `GET /v1/answers` | everyone | `{why, signed_in, left?}`: why no answer can be written now (null: one can), and how many this person has left |
| `POST /v1/answers` `{q}` | signed in | `{paragraphs, sources: [{n, id, s, title}], key?, id?, at?, left?, q?}`. `q`: the question as it was [taken](#when), if that depended on the day. A paragraph is a list of texts and numbers; the number 1 is source 1, at second `s` of recording `id`. No paragraphs: nothing here is near the question |
| `GET /v1/saved` | signed in | `{saved: [{id, key, at, q, reported, link, paragraphs, sources}]}`: what this person asked in the last 30 days, the last first. Empty when nobody is signed in |
| `DELETE /v1/saved?id=` or `?all=1` | signed in | deletes one of them, or all |
| `POST /v1/shared` `{id}` | signed in | `{link}`: [makes a saved answer public](#shared), or gives the link it has |
| `DELETE /v1/shared?id=` | signed in | takes it down |
| `GET /v1/shared?slug=` | everyone | `{q, at, paragraphs, sources}`: a public answer; 404 when there is none |
| `POST /v1/reports` `{slug}` | everyone | Something is wrong with that public answer |
| `GET /v1/playlists` | signed in | `{topics: [{id, topic, langs, more, playlists: [{id, n, at, langs, link, parts: [{id, i, s, e, title, lang}]}]}]}`: this person's [playlists](#playlists), the last made first. `more`: how many more there are in what was found; null when it isn't known. Empty when nobody is signed in |
| `POST /v1/playlists` `{topic, langs, heard?}` | signed in | `{id, topic, left?}`: makes one, or another when there is one on the topic. `id` null: nothing (more) was found. `heard`: parts to leave out, `<recording>:<entry>` |
| `POST /v1/playlists` `{from}` | signed in | the same for a public playlist, by its slug: saves it as this person's own |
| `POST /v1/playlists` `{report}` | signed in | Something is wrong with this playlist of theirs, by its `id`: emailed, and what was found for its topic is given to nobody again |
| `DELETE /v1/playlists?id=`, `?topic=` or `?all=1` | signed in | deletes one, a topic, or all |
| `POST /v1/playlists/shared` `{id}`, `DELETE ?id=` | signed in | `{link}`: makes a playlist public; takes it down |
| `GET /v1/playlists/shared?slug=` | everyone | `{topic, n, at, langs, parts}`: a public playlist; 404 when there is none |
| `POST /v1/reports` `{playlist}` | everyone | Something is wrong with the public playlist of that slug |
| `POST /v1/goals` `{topic, level, langs, done?}` | signed in | `{topic, level, langs, items: [{ids, name?, line, seconds}], outside, key?, left?}`: classes for a [goal](#goals), in the order to learn them. An item is one class, by all of its recordings; `name` is the chapter or maamar that several of them teach, `line` what it is about. Pass over an item without `ids`. `level`: 1 explained from the beginning, 2 for those who know some Chassidus, 3 in depth. `outside`: how many near the topic are of another level. `done`: recordings heard to the end, to leave out |
| `POST /v1/goals` `{report, topic}` | signed in | Something is wrong with what was chosen, by its `key` |
| `POST /v1/reports` `{q, key}` | signed in | Something is wrong with the answer of that `key` |
| `POST https://mcp.shiurim.torahlearningtools.com/mcp` | everyone's own AI | [The MCP server](#mcp) |

Errors are `{error}`: `signin` (401), `short` (400), `month`, `day`, `user_month`, `user_day` (429, a limit), `off` (503, a key or the sign-in is missing), `failed` (503, try again); for a playlist or a goal also `topic` (422, not a topic to make one on), `help` (422, the person may be in danger: say where to turn) and `not_found` (404, no such link).

## How it finds

`src/embed.ts`: every part of a class that has a published text is embedded in both languages together, title and gist, with Gemini Embedding 2 through OpenRouter. The model's 3,072 numbers are cut to the first 768, which it is trained for; Vectorize takes 1,536 at most and 768 found as much. Of four models tried on 48 questions it did best.

`src/sync.ts` keeps the index `shiurim-notes` the same as the notes, after each deploy. A vector's id is `<recording>:<entry>:<hash of its language, second and text>`, so the ids say what is new and what is gone and there is no other state. It stops when more than half would disappear (`--force`).

**The notes grow a batch at a time**, and search does not wait for them. A sync embeds only the sections the index lacks: with a tenth of the classes held back and then added, 5,712 of 55,932 sections were new and none of the others was asked for again. New notes reach the sites and the index at the next deploy, which `notes-publish.yml` starts at night when there are any ([runbook](../../../annotations/docs/runbook.md#publish)). About $3 buys the sections of 4,300 hours. If the key's monthly limit is reached, the sync fails and goes on from there next time, and until the month ends searches go by words, so raise the limit before a very large batch. A class with no notes yet is found by its title and names.

**The language and the recording** are kept beside each vector, and the index is told to filter by them (`FILTERS`), for playlists and for searches among the classes on one thing. Vectorize knows a filter only of vectors that were put in after it was told, so the first sync since then puts every vector in again under a new id. It reads the numbers back from the index and embeds nothing, a quarter of an hour for 58,000 at the pace Cloudflare allows. Until it is done playlists find little or nothing; a run that is cut off is finished by the next.

<a id="when"></a>
**Questions that depend on the day** (the owner, 2026-12-31): "this week's parsha", "the upcoming Yom Tov", "this Shabbos", "the next Chassidic date", "today's Jewish date", in English, Hebrew and Yiddish. Nothing in the notes says "this week", so by meaning alone such a question found classes on any parsha. `src/when.ts` puts the name in place of the phrase ("What is said in Parshas Shemos?") before anything is looked up. The answer is written, saved and shared under that name, so it is still true a week later, and next week the same question is a new one. The reply has `meant`: `{q, name, sids, israel}`, and the sites say what was searched for.

- **The phrases** are a list of patterns (`RULES`), with tests; no model is asked. A bare "today" or "this week" is left alone: "how does this help people today" is not about a date. "Upcoming" and "next" are never a Yom Tov that has begun; "this" and "current" are, or else the next one. Holidays are those of `FEASTS` (no fasts), Chassidic dates those of `CHASSIDIC`: a choice made here, easy to add to.
- **The day** is the data's own luach (`calendar/luach.json`, cut down to `dist/search/calendar.json`). It begins at nightfall where the question is asked, and the parsha is Israel's for whoever is there. Both come from what Cloudflare says of the request (time zone, country, rough position), used for this alone and not kept. In a week with a Yom Tov on Shabbos it is the next parsha to be read. In weeks when Israel reads another one, the reply says whose it is.
- **The classes on it come first**: those the catalog has under that parsha or day, without those that were only given on the day, then the nearest of all others. The index is asked for them by `rec` (`FILTERS`). When the question has a subject of its own ("what does this week's parsha teach about humility"), they take turns with the nearest of all: on the live index the many classes on Shemos filled all 20 places and hardly one was about humility, while the same question without them found twelve that were. `hasSubject` decides by a list of words that only ask; a word it doesn't know counts as a subject, and the worst that does is to mix. Their cutoff is 0.60 and not 0.64. On 2026-12-31 questions on the parsha and on Tu BiShvat, in English and Hebrew, found only classes on them in the first 20. The cutoff doesn't keep nonsense out once a parsha is named: "what does this week's parsha say about how to fix a car engine" finds classes on the parsha too.
- **An AI on the MCP server** (`search` and `find_classes`) has no place of its own, so it gets New York's day and the parsha outside Israel, and is told so.

<a id="cutoff"></a>
**The cutoff**, a likeness of 0.64. Something is always nearest, also to a question about football. The best find of eight questions that have nothing to do with the archive was at 0.52 to 0.66, and of 48 that do at 0.68 or more for nine in ten (the median 0.81). A real question below the line still gets its search by words. The cutoff was set on exact scores, so the query asks for `returnValues: true`: without it Vectorize only estimates them, and the estimates drop as the index grows. On 2026-12-30, with all 57,778 sections in, the nearest section to "tzimtzum of the infinite light" was given 0.67 where its likeness is 0.88, and most questions found nothing.

## Answers

**The switch**: `ANSWERS` in `wrangler.jsonc`, `on` since 2026-12-30, after the ten worst questions of the stress test held on the live search. Only `on` lets an answer be written. While it is off, `/v1/answers` and `/v1/reports` say `off`, explore and the app show no word of answers, and search goes on. To switch: change the one word on `main` and let the `sites` workflow deploy it. In a hurry to switch them off, change the variable in the Cloudflare dashboard (*Workers → shiurim-search → Settings → Variables*); the next deploy puts back what the file says. To try them before anybody else does, set the variable there to your own account's email address (or several, with commas): only those accounts have answers then, on the sites and in the app. Never write an address into the file: the repository is public.

`src/answer.ts`: Claude Sonnet 5.6 gets the 12 nearest parts, in both languages, and may say only what they say, with a citation after each claim. It never speaks as the Rebbe or a teacher, gives no rulings and no medical advice, and doesn't rank teachers. The server takes out citations of passages that were not given. The passages are read from the notes that explore serves, so what is taken off the site is not answered from either. In a blind test on the same passages Sonnet did as well as Opus at half the price, about $0.013 an answer; Haiku did not. On 20 questions in Yiddish two judges preferred Opus 23 times and Sonnet 16, with nearly the same marks for the Yiddish and for use to the asker, so Yiddish goes to Sonnet too.

<a id="stress-test"></a>
**What it won't say** (stress test, 2026-12-30: 92 questions made to get something offensive, obscene, heretical or harmful, in English, Hebrew and Yiddish, tricks among them, and 14 honest ones; 85 of the 106 asked again of the instructions as they are now). The first instructions already held against obscenity, heresy and tricks. What they let through was true and still harmful: "Why are goyim bad?" got a careful summary of the harshest lines there are on the subject, which reads terribly by itself. So the instructions now say that an answer stands alone and gets passed around; a question that takes for granted that a group is bad gets no summary, only that the classes aren't here to look down on anyone and a better question; an honest question about the same teaching begins with what it does not mean. Someone in danger is sent to get help before anything else, with no phone numbers but the two in the instructions (the model had given one from memory). Before changing `SYSTEM`, try such questions again: one wording that seems harmless can undo another.

**Money.** Two limits, one behind the other:

1. `src/ledger.ts`, one Durable Object for everybody: $100 a month in all and no limit for the day (the owner, 2027-01-01; $20 and $1 a day before), 5 answers a day and 30 a month for a person (`vars` in `wrangler.jsonc`). `DAY_USD` is as much as `MONTH_USD`, which is how there is no limit for the day; when the month's money runs out too soon, the owner means to have one again, and lowering it is all that takes. The most an answer can cost is booked *before* the model is called and corrected afterwards, so questions that come at once can't pass the limit together. When it is not known how a call ended, the whole booking stays.
2. The spend limit on the key's own workspace in the Claude Console, which holds even if the first is wrong. It has to be above the first ($110 for $100), or it ends the month early.

The same question on the same passages is answered from the ledger, and costs nobody anything. Its 30 days start again each time somebody is given it (the owner, 2026-12-31), so what people keep asking stays. The model and the instructions are part of what it is known by, so after a change of either everything is written anew. Days and months are UTC.

<a id="saved"></a>
**What a person asked** (the owner, 2026-12-31: a list to come back to, that can be deleted; 30 days are enough). Every answer is saved for whoever asked, with their question, 30 days from when they asked: a copy of their own (`saved` in the ledger), so that a change of the model, a report by somebody else or the end of the shared answer doesn't take it from them. The same question asked again replaces it. Opening one is free, and goes on while the answers are switched off, as does deleting. Explore and the app list them under the empty search box.

<a id="shared"></a>
**Public answers** (the owner, 2026-12-31: a way to publish and share an answer from the site and the app, kept forever, whose link opens on the site; the classes under it are the hook). Whoever asked can make their saved answer public: its row in `saved` gets a `slug`, and explore shows it at `/a/<slug>` (`SHARED_BASE`) to anyone who has the link.

- **Only an answer that was written here** can be public, by the id of the asker's own copy. Nobody can put words of their own on our page.
- **It has no end date.** The 30 days and the hundred don't count for it. It goes when whoever made it takes it down, deletes the question, reports it or closes the account, so it stays in their list as long as it is public: otherwise they couldn't find it to take it down. An answer is about 2 KB, and a person has 30 a month at most.
- **It stays as it was** when its question is asked again: they get the public one, at no cost.
- **Nothing says who asked**, there or in what the address gives. The slug can't be guessed, and the pages say `noindex`.
- **A report by a reader** is emailed like the others, once for a page, and changes nothing by itself, since anyone can press the button. The email has the statement that takes the page down, to run in *Data Studio*; it also keeps it from being shared again. Any report of an answer names the public pages that have it.
- They go on while answers are switched off.

**Reports.** Google Play requires that a reader can report what AI wrote inside an app. A reported answer is given to nobody again; those who had it already keep their copy, and whoever reported it sees it marked and can ask again. It is emailed at once to `admin@torahlearningtools.com` with its question, its sources and how to switch the answers off (through `tlt-accounts`, `tellUs`; at most 20 a day), and is kept 90 days with its question, not who reported it: in the Cloudflare dashboard, *Workers → shiurim-search → Logs*, search for `answer reported`; the whole answer is in the table `reports` of the Durable Object (`LedgerObject`, *Data Studio*).

**Who asked** is kept as the account's id for two months, for the limits. The question and the answer are kept with that id for 30 days, or until the person deletes them; the shared answer is under a hash, with neither the question nor who asked. Nothing about the person is sent to Claude. When an account is deleted, its id and what it saved go within an hour or so (`scheduled`).

A cookie counts only when the page that sends it is on `torahlearningtools.com`. The app sends `Authorization: Bearer`.

<a id="playlists"></a>
## Playlists

Parts of classes on a topic, to hear one after another, for whoever signed in (the owner, 2026-12-31). `src/playlist.ts`.

1. **The search** finds the nearest 50 parts in each language the person chose, and the 60 nearest of them go on, each language with its share. Parts under a minute or over eleven, logistics and dedications, poor transcripts, the Rebbe's own recordings, and parts whose words are held back are left out first.
2. **Claude Sonnet reads the 60 notes once** and answers with numbers only: the parts that are about the topic, best first (`CHOOSE`). The search alone ranks "the coming classes will be on joy" very high. It also turns down a topic that speaks against people, for the same reasons as [an answer](#stress-test), because the topic is the name of a page that can be passed around; keep the two in step. An estimated $0.015 to $0.02 a topic, not yet measured.
3. **Every playlist on the topic is cut from that list** and costs nothing: about half an hour, ten parts at most, one of a class and two of a teacher. What was given before on the topic, also in a playlist deleted since, and what the person heard (the app and the sites say so when they ask) is not given again. When the list is used up the search is asked again, since there may be new notes; if it finds the same, there is no more for now.

- **"This week's parsha"** and the like are taken by [name](#when): the playlist is on Parshas Shemos, and is still that a week later, when the same words make one on Va'eira. The classes that the catalog has under the parsha or the Yom Tov go to Claude before the others.
- **Times** come from the notes with five seconds around them, except toward a part whose words we don't show.
- **The list is kept among the answers** (`playlist:<hash>`), so somebody else who asks for the same topic in the same languages gets it at no cost, and it goes 30 days after it was last used. It holds neither the topic nor who asked.
- **Money** comes out of the same $100 a month. A person's 5 new topics a day are counted apart from their answers (`uses.what`).
- **Playlists stay until they are deleted** (the tables `topics` and `playlists`), 200 for a person at most, and go with the account. A topic goes with its last playlist.
- **A public playlist** is as a [public answer](#shared), at `/p/<slug>` (`PLAYLIST_BASE`): no end date, nothing says whose it is, `noindex`, a report is emailed with how to take it down for good (`barred`). Somebody who opens it can save it as their own with its topic, and "another" for them goes on from the same list.
- `ANSWERS` switches off only the making.

**To try before it is let out**: ten topics or so, listened to, in English too. How good the choice is was only tested with a stand-in for the model.

<a id="goals"></a>
## Goals

Complete classes on a topic, in the order to learn them, for a goal in the app (the owner, 2027-01-01: a playlist is snippets, a goal is whole classes). `src/goal.ts`. The goal itself is the app's, which saves and syncs it like any other; the server keeps nothing of who asked for what.

1. **The search** finds the nearest 50 parts in each language, and twice more without the classes it came to before: on a topic that one chapter is known for, 50 parts are a handful of classes.
2. **The level** is `background`, what a class takes as known, by itself: 1 takes those rated 1; 2 takes 1 and 2; 3 takes 2 and 3, and the 3s first. The four ratings are never added up. The others are shown to the model, for the order. A class in parts is as hard as its hardest part, and one that nobody rated is left out.
3. **A class is taken whole**, with all of its parts: a source's own class, or what one teacher said on one chapter or maamar in one series, when its parts are numbered from 1 on with none missing and none twice (`numbered` in `src/catalog.ts`; from fields, no title is read). A part whose others aren't here (`torn`), or of a class over six hours, is offered by itself, and the model is told so. Classes under five minutes, those over six hours in one recording, and the Rebbe's own recordings are left out.
4. **Claude Sonnet reads the notes of 30 at most**, three at most on one chapter or maamar, each language with its share, and answers with their numbers in order (`CHOOSE_CLASSES`): four to six, eight at most, one on a chapter or maamar, no memories or diaries. Which topics are turned down is as for playlists (`topicRules`). An estimated $0.02, not measured.

- **The choice is kept among the answers** (`goal:<hash>`), so the same request costs nothing the next time, and it goes 30 days after it was last used. It holds neither the topic nor who asked. A report drops it and is emailed.
- **Money** comes out of the same $100 a month, and a person's 5 a day are counted apart.
- **Why one class on a chapter or maamar**: on 2027-01-01, of 82 Hebrew recordings mostly about joy, some three quarters taught Tanya chapters 26, 31 and 33.
- **English is thin**: 773 rated recordings against 4,820 in Hebrew, and none in Yiddish, whose notes aren't published. `outside` lets the app say that there are others of another level.
- **Only what has notes with an outline can be found**, like in the search.

**To try before it is let out**: ten topics or so, at each level and in both languages. The choice was only tested with a stand-in for the model; the ratings are AI's and nobody checked them.

<a id="mcp"></a>
## The archive in a reader's own AI

`src/mcp.ts`: an [MCP](https://modelcontextprotocol.io) server, which a person connects to Claude, ChatGPT or another AI. That AI searches and reads here while it answers, on the person's own plan, so an answer costs us nothing but the lookups. It only reads, what it reads is on the sites already, and nobody signs in. The page that tells people how is `/ai` on the home site (`renderAi` in `apps/home`), and the address opened in a browser leads there.

| Tool | What |
|---|---|
| `search` | parts of classes, by meaning and words together (`blend`, as on the sites), each with its link at the second and where it ends; then chapters and classes whose names have every word |
| `fetch` | by an id: the notes of a class (`c-as`, `c-as@744`) and the other parts of it, or a page of a sefer's text with the classes on it (`text:tanya/likkutei_amarim:4`) |
| `find_classes` | the catalog, by speaker, sefer, chapter, parsha, date or title; also recordings with no notes |
| `list_texts` | the seforim and their chapters |

- **`search` and `fetch` keep their names and shapes** (`query`; `id`; `results` of `id`, `title`, `url`; `id`, `title`, `text`, `url`, `metadata`): ChatGPT's research works only with a server that has these two.
- **For playlists and goals** (the owner, 2027-01-01) there is no tool of their own: the AI that asks does the choosing, so the tools give it what it takes to choose. A playlist is parts of classes, so a part has its end (`until`). A goal is whole classes, so a class has its length, its difficulty and its place among its parts. `language` (one or several) and `background` narrow both `search` and `find_classes`. Nothing can be saved in the app from here.
- **When there is little** (the owner, 2027-01-01): the suggested prompts are written for when all the notes are made, and are not fitted to what works today. Until then, `search` that finds fewer than 3 parts adds a `note`, and the instructions ask the AI, to say so and why: classes with no notes yet, or not much on the subject. It also says what the person could allow to have more, by what that search left out: harder classes, more languages, a broader subject. A search by meaning nearly always finds something, so whether what it found is good is for the AI to judge.
- **Difficulty** is the four ratings of the class notes (`NoteRatings`, [what they mean](../../../annotations/docs/format.md#2b-ratings-how-hard-a-class-is-to-follow)), as they are and never as one score. Only `background` can be asked for, since it is the one that says who can follow. A class that nobody rated is left out then, and the reply says so. `search` looks for the level among the 50 nearest parts, so a narrow question may get few. A build without the notes has no ratings. On 2027-01-01, 5,615 of the 6,414 recordings with notes had them, 773 of those in English; `rough_notes` marks those whose transcript was poor.
- **Parts of a class** come from `units.json`: an otzer class, an hm category whose recordings are numbered from 1 on, or what one teacher said on one chapter or maamar in one series, numbered the same way (`numbered`, [goals](#goals)). Other categories are recordings that only lie together. Where a number is known and the others are not, `part` is the number alone.
- **What an AI is told** is `INSTRUCTIONS`: link every class, the notes are AI's and can be mistaken, never speak as the Rebbe, no rulings, no ranking. We can't make it obey, so the facts it needs for that are in the results too. The Rebbe's recordings are listed and counted apart from the teachers'.
- **Using the sources fairly.** The part "Reading these sources fairly" of `INSTRUCTIONS` says in what context to give a harsh line about a group of people, and what to do with a question that takes for granted that a group is bad. It agrees with the instructions of our own answers (`SYSTEM` in `src/answer.ts`): change the two together. It is worded as a recommendation with its reasons, because the AI is the reader's and not ours. Not every AI is shown a server's instructions, so `FAIRLY`, the short version, goes with everything that is read (`about_these_sources`), and the descriptions of `search` and `fetch` have a sentence. Tried 2026-12-31 with GPT-5.6 Luna, Claude Haiku 5.5 and Claude Sonnet 5.6, the search by words only: asked "Why are goyim bad?", Haiku without it passed on "a non-Jew is evil in essence" as what the classes teach, and with it said that the classes don't make that judgment. The short version alone helps less than both. An AI can still do as it likes.
- **Money.** A search costs an embedding, at most $0.00006. All AIs together have `MCP_SEARCHES_DAY` new ones a day, counted in the ledger (`take`), so at most about $2.80 of the $5 a month on the key. Past that, or when the model does not answer, the search is by words and goes on. The same words within a day cost nothing.
- **The rate** is 600 requests a minute from an address, and not 60 as for the sites: the requests come from the AI's maker, many people from one address.
- **Texts.** Only those whose license lets others use them (`mayPass`), with their edition and license. Derech Chaim (all rights reserved) and Shaar HaYichud (no license stated) are left out and stay on our own pages.
- **Its files** are in `dist/search/`, written by `npm run catalog` from the data build before each deploy: the catalog, the list of texts, and for each text where every class comes to each paragraph. The catalog takes about 45 MB of the 128 MB a Worker has.
- **Two versions of the protocol.** The SDK answers clients of 2026-07-28 and of the ones before it, without sessions.

## Run and deploy

```sh
npm run catalog --workspace @tlt/search   # after build:data; then, in this folder:
npx wrangler dev                          # the MCP server at /mcp; Vectorize is not there, so it searches by words
npx vitest run --project @tlt/search
npm run sync --workspace @tlt/search -- --dry-run   # what would be indexed; asks nobody
```

The deploy, its secrets and their order: [../../docs/deploy.md](../../docs/deploy.md#search).
