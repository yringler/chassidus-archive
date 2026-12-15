# gopin — ר' זלמן גופין

Spec for the mini-site at `/gopin/`. Conventions: [../concept-minisites.md](../concept-minisites.md). Considered under the AGENTS.md rule "Speaker mini-sites" (over 250 counted hours); verdict: yes, 731.6 h.

## Audience
Listeners who learn Chassidus with Reb Zalman Gopin: a Yiddish listener following his Tanya from chapter 18 or his Hemshech Samach-Vav, a Hebrew listener starting Tanya from chapter 1, someone who wants a short concept class or a class for the coming holiday.

## Purpose
The archive's speaker page is 927 flat rows. He teaches ordered courses, most of them once in Yiddish and once in Hebrew. This site is that course catalogue: a Yiddish track and a Hebrew track, each course with its classes in order, and three views nobody else has: Tanya coverage across both languages, the Samach-Vav depth gauge, and Sefer HaMaamarim by year.

## Data selection
`{"speaker": 40}` (canonical rows only).

| Slice | Filter | Count |
|---|---|---|
| All | `speaker(40)` | **[V]** 927 rec / 731.6 h (build prints 732 h); he 520 / 375.9 h, yi 407 / 355.7 h. Since d1-13: 924 / 728 h (three copies paired, data gap 10) |
| Tanya | `has(work,"work:tanya")` | **[V]** 290 / 257 h: Likkutei Amarim 225 (Hebrew only: ch. 1–8, 25, 31–32; Yiddish only: 34–36, 38–53; both: 18–24, 33, 37; neither: 9–17, 26–30), Shaar HaYichud 51 (he, ch. 1–11 and the intro), Igeres HaKodesh 14 (yi, 20 and 25) |
| Samach-Vav | `has(work,"work:hemshech_samach_vav")` | **[V]** 178 / 181 h; every row placed by `hemshech.maamar`: yi 10 of 42 maamarim (1–8, 12–13), he 7 (1–5, 12, 14) |
| Sefer HaMaamarim | `work:sefer_hamaamarim`, not Melukat | **[V]** 139 rows over 8 years (5643, 5659–5662, 5664, 5665, 5670); Melukat 11 rows, 3 maamarim of the Rebbe |
| Kuntres HaAvoda | `work:kuntres_haavoda` | **[V]** 58 / 10 h, chapters 1–5 |
| Torah Or, Likkutei Torah, Derech Mitzvosecha | | **[V]** 69, 17, 3 |
| Through the year | `has(cal,"*")` | **[V]** 409 rows on 23 days and months (Rosh Hashana 110, Purim 46, Sukkos 44 …) |
| Topics | no `work`, no `cal` | **[V]** 91 rows (89 with a topic) |
| Courses | the sources' own series (`series_method` `hm_series_label`, `hm_speaker_work`, `otzer_group`), rows by `series_ids`, mirrors folded | **[V]** 15 courses (yi 7, he 8); since d1-13 183 rows in no course (yi 99, he 84) |

## Pages and navigation
| Route | Module | Content |
|---|---|---|
| `/` | `site:home` | two track doors (Yiddish / Hebrew, hours, recordings, courses), start here, this season (the visitor's month, from `local_date`), doors into the sefarim and the year |
| `/yi/`, `/he/` | `site:courses` | one track's courses in reading order (`series_ord`), span from `start_section`/`end_section`, classes, parts, hours, local progress; below, the track's rows in no course (yi 101, he 84) in closed groups by sefer (first `work`), the year (`cal`) and topics, so the track's count on the home door is all on the page |
| `/courses/`, `/courses/:series/` | `site:courses`, `site:course` | both tracks side by side; one course: its classes in order, each a closed group of its parts headed by its chapter (`Subject.n`) and `Unit.title` |
| `/tanya/`, `/tanya/:book/:n/` | `site:tanya` | the coverage grid (every numbered chapter of each part, a Yiddish and a Hebrew mark with its parts, gaps shown); a chapter: the two tracks side by side, prev/next, link to `/tanya/<part>/<n>/` |
| `/samach-vav/`, `/samach-vav/:maamar/` | `site:samachvav` | the gauge (42 cells a row per track, from `hemshechim.json`); a maamar: two columns, link to `/hemshechim/samach-vav/m/<key>/` |
| `/rashab/`, `/rashab/:year/` | `site:rashab` | years of Sefer HaMaamarim (year sections, `Subject.short`); a year: its maamarim (`piece_sid`) with "read the maamar" (`Piece.ext_url`); Melukat under its own heading on the index |
| `/kuntres-haavoda/`, `/torah-or/` | `site:work` | per work, its sections (the row's most specific `section`) as closed groups of classes |
| `/moadim/`, `/moadim/:cal/` | `site:moadim` | days by month (the day subject's parent); a day: two columns |
| `/inyanim/`, `/inyanim/:topic/` | `site:inyanim` | topics of 5+ rows as doors, smaller ones in place; each row under its largest topic |
| `/about/` | `prose` | draft from the catalog only, for owner review |

125 pages, 6 MB. No list reaches 2 pages.

## Visual theme: two columns of one page
An open sefer with a Yiddish column and a Hebrew column. Quiet and studious: David Libre headings over Heebo. One colour per track used everywhere (door, grid cell, chip, column rule).

- **Web Awesome:** `wa-theme-default wa-palette-default wa-brand-purple wa-light`; brand key `#5b2a86` (deep violet; passes the brand-scale check).
- **Fonts:** `david-libre`, `heebo`, `source-serif-4`.
- **Tokens:** `--ms-track-yi` `#8a5a00` (warm ochre; dark `#e3b25c`), `--ms-track-he` `#5b2a86` (dark `#c3a2ec`), `--ms-track-on`, soft tints for the doors, `--ms-gap` for untaught cells; paper surface `#fbf9f4` / `#17141c`.
- **Signature:** the Tanya coverage grid and the Samach-Vav gauge, rows of small cells.
- **Group:** `voices`.

## Data gaps
Switched to the data's fields on 2026-12-14 (`../integration-todo.md`, "Data gaps from the speaker mini-sites"):
1. **Course membership of canonical rows** (row 4, Done): a course's rows are the rows that list its series in `series_ids` (own, or `cluster` for the canonical row of a mirrored course: 1007594 101 rows, 1007585 9, 1008770 7, 1003465 12). The site no longer resolves `Series.r` through `cluster.canonical` to find members; it still maps a mirrored row to its copy's place in `Series.r` to play the course in order, since a row's `series_pos` is its place in its own `series_id` only. Series with the same rows fold into one course (630 / 1007732, 640 / 1007718, 19324 / 1006023); the `Series.links` tier-A join and "the first series' rows" are gone. The new series kinds are left out of the course list on purpose: `hm_class` (an HM class made a series: here it stays a class inside its course, e.g. the ten Samach-Vav maamar classes 30600–30611 inside 1007594) and `otzer_subject` (his parsha and topic talks, still on the track pages by sefer, year and topic).
2. **Unclustered copy** (row 10, Done): HM 6053 / otzer 1007755 are tier A now; ch. 23 lists the part once.
3. **Primary class** (row 12, Done): a row's class is `UnitRef.primary`, not "the unit holding most of his rows".
4. **Classes titled with his name** (row 12, Done): 19166 and 19145 are `סדר השתלשלות` and `השגת החיוב-השגת השלילה` (`title_method` `speaker_parent`); the site's fallback to the first row's title is gone.
6. **Torah Or sections are siblings**: still siblings, but sections now carry `Subject.level`; the Torah Or and Kuntres HaAvoda pages file a row under its section that is not a whole `book`, so a Vaera row goes under Vaera by level rather than by which has fewer recordings. Kuntres HaAvoda rows now carry one chapter each (row 6).

Still open:
5. **Possible duplicates in Torah Or / Likkutei Torah** (1332 / 1007569, 3273 / 54047, 1193 / 34519; class series 34469 was merged into 1332 in row 26, its 8 recordings are there now): not confirmed; for row 10's tier-B pairs and a listen.
6. **Parsha sections parented to their sefer** (`sec:torah_or:vaera` under `sec:torah_or:sefer_shemos`): not in the data; `level` is enough for this site.
7. **Dates**: only 16 of his 924 rows carry a stated year (`class_date.taught_year`), so the site shows none: no "latest" feed or order by when he taught.
8. **Hand content:** the about text (no biography in any source, row 14) and the start-here list (owner review).

## Acceptance
- Home total 927 (canonical), Yiddish 407 and Hebrew 520 on the doors.
- Every count links to the page that lists exactly those rows.
- The Tanya grid shows chapters 9–17 and 26–30 of Likkutei Amarim as gaps.
- The Samach-Vav gauge links each taught maamar to its page and to the hemshechim site's page.
