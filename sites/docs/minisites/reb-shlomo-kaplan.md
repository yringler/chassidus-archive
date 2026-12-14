# reb-shlomo-kaplan: ר' שלמה קפלן

Spec for the mini-site at `/reb-shlomo-kaplan/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Site package: `minisites/sites/reb-shlomo-kaplan/`.

## Audience
Listeners who study one text slowly with him: a maamar of the Rebbe, a mitzva of Derech Mitzvosecha, a kuntres, a sicha, session after session. Two separate audiences by language: English listeners (Sefer HaMaamarim Melukat, Samach-Vav, Kuntres Inyana, Toras Menachem) and Yiddish listeners (Derech Mitzvosecha, Torah Or, Likkutei Torah, Likkutei Sichos, farbrengens). Almost nobody listens across both.

## Purpose
The archive speaker page gives speaker×work slices; the topic mini-sites mix him with other teachers. This site is the only place where **his courses are the unit**: one page per text he taught, the sessions in order, with the hours. Around that it offers two reading orders the archive lacks: by parsha, and through the year.

## Data selection
`{"speaker": 59}` (canonical rows, sources hm and otzer; all 420 are HM). 51 more rows are non-canonical copies and are left out.

| Slice | Field | Count |
|---|---|---|
| All | `speaker(59)` | **[V]** 420 rec / 418 h |
| Yiddish / English | `l` | **[V]** 271 / 149 |
| Sefer HaMaamarim Melukat | `work` | **[V]** 90 (11 courses, by volume) |
| Derech Mitzvosecha | `work` | **[V]** 64 (9 mitzvos, 9 series) |
| Likkutei Sichos | `work` | **[V]** 42 (19 courses; 40 rows have no `piece_sid`) |
| Torah Or / Likkutei Torah | `work` | **[V]** 41 / 38 (31 / 25 courses, by `parsha`) |
| Samach-Vav | `work`, `hemshech.maamar` | **[V]** 41 (8 maamarim, in hemshechim.json order) |
| Hadranim, Toras Menachem, Kuntres Inyana, Siddur | `work` | **[V]** 26, 24, 23, 2 |
| Farbrengens | `genre:farbrengen` | **[V]** 20 rows, 9 farbrengens (5775–5782; `year` from `from_title:year`) |
| Festival talks | `genre:ideas` | **[V]** 11, Yiddish, `cal` set, no year, no course |
| On a parsha / on a day | `parsha` / `cal` | **[V]** 117 / 116 |
| Flagged | `flags` | **[V]** 5 `same_bytes_different_author` (Lehavin Inyan Neiros 5726, English), 2 `possible_mislabel`: kept, with a note on the course page |

## Courses
A course is a join over existing fields, done in the site build (`modules/lib.ts`, `courses()`); no title is read. The key of a row is the first rule that applies:

1. `piece_sid`: the maamar, all languages and runs together (233 rows, 80 courses)
2. a series whose `section_scope` is one section: that section (the 9 Derech Mitzvosecha mitzvos, 64 rows)
3. a work and either a `year` or a series without section scope: that work in that year (Kuntres Inyana yi+en, Hadran on the Rambam 5735 in three runs, Hadran on Shas 5749; 49 rows, 3 courses)
4. a series (none left over)
5. his largest unit (`units`, units.json `speaker_id` 59; ties: lowest `uid`) (57 rows, 22 courses: Likkutei Sichos and farbrengens)
6. `title_part.stem` (6 rows, 6 courses)

Result **[V]**: 120 courses (111 plus 9 farbrengens), 45 with 3 sessions or more. Inside a course the tracks are its series (`series_id`), else its languages (`l`); three texts have both languages (Kuntres Inyana, Zos Chukas 5729, Hadran on the Rambam 5735), Podo BeSholom 5726 has two English runs. Sessions are ordered by `part_no` as given (holes kept and named on the page: Samach-Vav HaChodesh has 1, 2, 3, 6), then catalog order.

Labels: piece (`Piece.label_he`, subject `label_en`), section and work subject labels (+ the year), Likkutei Sichos: parsha or day label · volume label, units: `Unit.title`, stems: `hm_event.label`.

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/` | `site:home` | totals; English and Yiddish doors (each names that language's four largest sefarim by sessions, and farbrengens if it has any, counted from `l` and `work`); start here (editorial picks in `site.json`, per language); the long courses (10+ sessions); sefer doors; this week's parsha (today box); parsha and year doors |
| `/english/`, `/yiddish/` | `site:lang` | that language's courses by sefer, collapsible, then farbrengens and festival talks; each count is that language's sessions and links to its track |
| `/sefarim/`, `/sefarim/<work>/` | `site:sefarim` | 10 sefarim; each sefer's courses in its order, under volume or parsha headings where `group` asks |
| `/courses/<key>/` | `site:course` | sessions with the number in the margin, hours, tracks, missing numbers, flag notes, previous/next in the sefer, link to `/maamarim/m/<hash>/` when other teachers taught the maamar or the Rebbe's own recording is there (other teachers counted from `Piece.speakers` without him and without the Rebbe, speaker 87, as that page counts them) |
| `/parsha/` | `site:parsha` | the parshiyos by chumash, his session count on each, empty ones greyed |
| `/parsha/<parsha>/` | `today` (by parsha) | Torah Or / Likkutei Torah, Likkutei Sichos, more; the Worker's `/today` lands here |
| `/year/`, `/year/<mm>/` | `site:year` | month tiles; farbrengens by year; festival talks under their day (`cal:MM-DD`), each day linking to it on its month page; a month's classes by day |
| `/about/` | `prose` | who he is (placeholder until the owner supplies a biography); sources |

190 pages **[V]**. No list comes near 400 rows (the largest sefer, 90 rows, is 11 courses). The `year` facet is used only for farbrengens; maamar years are never mixed in.

## Visual theme: a study notebook
Ruled off-white paper, slate ink, session numbers in a red margin column, a colored rule per language track (Yiddish brown, English blue), one highlighter yellow for the playing session.

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-indigo wa-light`; `brand_key` `#3d405b` (not used by another site).
- **Fonts:** headings David Libre; body Assistant.

```css
--wa-font-family-heading: "David Libre", "Frank Ruhl Libre", Georgia, serif;
--wa-font-family-body: "Assistant", system-ui, sans-serif;
--wa-color-surface-default: #fbf9f3; --wa-color-surface-raised: #fffdf8;
--wa-color-text-normal: #24263a; --kp-ink: #3d405b; --kp-line: #e4e9f2;
--kp-margin: #d98b8b; --kp-mark: #fff27a; --kp-yi: #8a5a2b; --kp-en: #2f6f8f;
```

## Data gaps (fix upstream in `unified/`, with a `*_method`, doc and tests)
1. **Year taught** (`taught_year`, `taught_year_method: file_name`): in the HM audio file name only, about 225 of 420 rows. Would give a "by year taught" page and date the 11 festival talks.
2. **Page reference** (`page_ref`): about 319 file names carry `page_<n>`; Torah Or / Likkutei Torah titles carry the daf.
3. **Se'if** for Kuntres Inyana and the Hadran (`section` empty; named only in titles): needed to align the Yiddish and English tracks se'if by se'if.
4. **Likkutei Sichos sicha identity**: 40 of 42 rows have no `piece_sid`; the site falls back to HM units (several units per sicha).
5. **A course record** (`course_id` + `course_method`, `missing_parts`): the join above would serve Seligson's and later speaker sites too.
6. **Biography** for /about/: not in the data.

## Acceptance
- Home total is 420 recordings, 418 h.
- Podo BeSholom 5726 shows two English tracks (7 and 8 sessions); Kuntres Inyana shows Yiddish 12 and English 11.
- Samach-Vav HaChodesh says sessions 4 and 5 are missing.
- No class appears in two courses; every non-`ideas` row is in exactly one course.

## Review (2026-12-14)
Checked against the plan, the data and the AGENTS.md rules. Counts re-counted from `sites/dist/data/v1/` (420 rows: yi 271, en 149; sefer totals 90+64+41+41+36+42+23+26+24+2 = 389, plus 20 farbrengen and 11 festival-talk rows = 420). Likkutei Torah is 38 rows by `work` but 36 on its page: two rows of Zachor (`piece:torah_or:…`, works Torah Or and Likkutei Torah) sit in their piece's owner, Torah Or. Fixed:
- The "this maamar with N other teachers" link counted the Rebbe (speaker 87) as a teacher; it now counts as the `maamarim` piece page does and names the Rebbe's recording apart.
- The festival talks on `/year/` were one flat list with no festival named; they are now under their day.
- The home language doors named their sefarim in fixed text; they are now counted from the data.
- Phone: the long-courses list overflowed the screen (three track tags on one line); the sefer doors were one card per row (ten cards). Both fixed in `theme.css`.
- "1 hours" in course stats reads "1 hour".
