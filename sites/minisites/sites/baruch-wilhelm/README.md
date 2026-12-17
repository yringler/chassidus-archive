# baruch-wilhelm: Rabbi Boruch Wilhelm (הרב ברוך וילהלם)

His own site at `/baruch-wilhelm/` (spec: `sites/docs/minisites/baruch-wilhelm.md`). Built with
`npm run build:mini -- --site baruch-wilhelm` from `sites/`.

## Selection

`{"speaker": 1587}`: 735 canonical recordings, 353 h: 716 otzer (`l=he`) and 19 chasidut.net (mostly `l=yi`). Four stages, by field
(`modules/lib.ts`): Tanya (his five series on `work:tanya/*`, `series_ord` order, 262), Chassidus on the
parsha (his series on `work:torah_or` and `work:likkutei_torah`, 417), Pirkei Avos (`work:pirkei_avos`, 14),
talks (`series_id` null, 22, plus his 19 chasidut.net talks: chasidut is a default source since 2026-12-18, and chasidut.net files each talk as its own one-row category).

## Routes

| Route | Module | |
|---|---|---|
| `/` | `site:home` | start here, this week's parsha, continue, the syllabus (stages with progress and next part) |
| `/tanya/`, `/tanya/:book/` | `site:tanya` | the five books with coverage; one book as a course by chapter (long books in runs of 10 chapters) |
| `/parsha/`, `/parsha/:parsha/` | `site:parsha` | every chumash and parsha as a grid; one parsha's maamarim, a group per class |
| `/avos/` | `site:course` | Pirkei Avos by chapter |
| `/talks/` | `site:talks` | the talks by subject (`topics`, else `cal`) |
| `/about/` | `prose` | draft, for owner review |

`today: "/parsha/:parsha/"`: the Worker's `/baruch-wilhelm/today` opens this week's parsha, or the next
one he taught within 60 days, else the home page.

## Draft content, for owner review

- `content/about.{en,he}.md`: who he is (and that he is not R' Leima Wilhelm).
- The name: the home page's heading reads the speaker record (speaker 1587, `name_he` / `name_en` "Rabbi Boruch Wilhelm", `name_en_method` `id3_artist`; `unified/docs/speakers.md`). `site.json` `name` (the header and the collection's registry, which the framework reads from site.json only) repeats it, and the build warns if the two differ (`lib.ts` `speakerName`).
- The tagline and the one-line descriptions of the stages on the home page.
