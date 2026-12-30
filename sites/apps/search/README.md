# Search by meaning, and answers

The Worker `shiurim-search`, at `https://search.shiurim.torahlearningtools.com` (`search` in `config/site.json`). It finds the parts of classes nearest to a question in meaning, whatever language either is in, and for people who signed in it writes an answer from them. The sites' search is in the browser ([../../docs/transcript-features.md](../../docs/transcript-features.md#search)) and goes on by words when this Worker is not there.

| Address | Who | What |
|---|---|---|
| `GET /v1/search?q=` | everyone | `{hits: [{id, i, s, title, score}]}`, at most 50, best first: at second `s` of recording `id`. `i` is the entry's place in `entriesOf` (`@tlt/data/notes-search`) of the recording's notes. Kept a day |
| `GET /v1/answers` | everyone | `{why, signed_in, left?}`: why no answer can be written now (null: one can), and how many this person has left |
| `POST /v1/answers` `{q}` | signed in | `{paragraphs, sources: [{n, id, s, title}], key?, left?}`. A paragraph is a list of texts and numbers; the number 1 is source 1, at second `s` of recording `id`. No paragraphs: nothing here is near the question |
| `POST /v1/reports` `{q, key}` | signed in | Something is wrong with the answer of that `key` |

Errors are `{error}`: `signin` (401), `short` (400), `month`, `day`, `user_month`, `user_day` (429, a limit), `off` (503, a key or the sign-in is missing), `failed` (503, try again).

## How it finds

`src/embed.ts`: every part of a class that has a published text is embedded in both languages together, title and gist, with Gemini Embedding 2 through OpenRouter. The model's 3,072 numbers are cut to the first 768, which it is trained for; Vectorize takes 1,536 at most and 768 found as much. Of four models tried on 48 questions it did best.

`src/sync.ts` keeps the index `shiurim-notes` the same as the notes, after each deploy. A vector's id is `<recording>:<entry>:<hash of its second and text>`, so the ids say what is new and what is gone and there is no other state. It stops when more than half would disappear (`--force`).

**The notes grow a batch at a time**, and search does not wait for them. A sync embeds only the sections the index lacks: with a tenth of the classes held back and then added, 5,712 of 55,932 sections were new and none of the others was asked for again. Results reach the site at the next deploy, because a push to the private repository starts none ([runbook](../../../annotations/docs/runbook.md#publish)). About $3 buys the sections of 4,300 hours. If the key's monthly limit is reached, the sync fails and goes on from there next time, and until the month ends searches go by words, so raise the limit before a very large batch. A class with no notes yet is found by its title and names.

<a id="cutoff"></a>
**The cutoff**, a likeness of 0.64. Something is always nearest, also to a question about football. The best find of eight questions that have nothing to do with the archive was at 0.52 to 0.66, and of 48 that do at 0.68 or more for nine in ten (the median 0.81). A real question below the line still gets its search by words.

## Answers

`src/answer.ts`: Claude Sonnet 5.6 gets the 12 nearest parts, in both languages, and may say only what they say, with a citation after each claim. It never speaks as the Rebbe or a teacher, gives no rulings and no medical advice, and doesn't rank teachers. The server takes out citations of passages that were not given. The passages are read from the notes that explore serves, so what is taken off the site is not answered from either. In a blind test on the same passages Sonnet did as well as Opus at half the price, about $0.013 an answer; Haiku did not. On 20 questions in Yiddish two judges preferred Opus 23 times and Sonnet 16, with nearly the same marks for the Yiddish and for use to the asker, so Yiddish goes to Sonnet too.

**Money.** Two limits, one behind the other:

1. `src/ledger.ts`, one Durable Object for everybody: $9 a month and $1 a day in all, 5 answers a day and 30 a month for a person (`vars` in `wrangler.jsonc`). The most an answer can cost is booked *before* the model is called and corrected afterwards, so questions that come at once can't pass the limit together. When it is not known how a call ended, the whole booking stays.
2. The spend limit of $10 a month on the key's own workspace in the Claude Console, which holds even if the first is wrong.

The same question on the same passages is answered from the ledger for 30 days, and costs nobody anything. Days and months are UTC.

**Reports.** Google Play requires that a reader can report what AI wrote inside an app. A reported answer is given to nobody again, and is kept 90 days with its question, not who reported it: in the Cloudflare dashboard, *Workers → shiurim-search → Logs*, search for `answer reported`; the whole answer is in the table `reports` of the Durable Object (`LedgerObject`, *Data Studio*).

**Who asked** is kept as the account's id for two months, for the limits. The question is not kept; the answer is, under a hash. Neither is sent to Claude with anything about the person. When an account is deleted its id goes within a day (`scheduled`).

A cookie counts only when the page that sends it is on `torahlearningtools.com`. The app sends `Authorization: Bearer`.

## Run and deploy

```sh
npx vitest run --project @tlt/search
npm run sync --workspace @tlt/search -- --dry-run   # what would be indexed; asks nobody
```

The deploy, its secrets and their order: [../../docs/deploy.md](../../docs/deploy.md#search).
