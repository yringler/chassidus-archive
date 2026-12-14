# baruch-wilhelm: Rabbi Baruch Wilhelm (הרב ברוך וילהלם)

His own site at `/baruch-wilhelm/` (spec: `sites/docs/minisites/baruch-wilhelm.md`). Built with
`npm run build:mini -- --site baruch-wilhelm` from `sites/`.

## Selection

`{"speaker": 1587}`: 715 canonical recordings, 344.1 h, all otzer, all `l=he`. Four stages, by field
(`modules/lib.ts`): Tanya (his five series on `work:tanya/*`, `series_ord` order, 262), Chassidus on the
parsha (his series on `work:torah_or` and `work:likkutei_torah`, 417), Pirkei Avos (`work:pirkei_avos`, 14),
talks (`series_id` null, 22).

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
- The English name "Rabbi Baruch Wilhelm" in `site.json`: the data has no `name_en` for speaker 1587.
- The tagline and the one-line descriptions of the stages on the home page.
