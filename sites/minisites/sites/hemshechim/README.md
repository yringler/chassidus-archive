# hemshechim

Mini-site for Hemshech Samach-Vav and Hemshech Ayin-Beis (spec: `sites/docs/minisites/hemshechim.md`). Build with `npm run build:mini -- --site hemshechim` from `sites/`.

| Path | What |
|---|---|
| `site.json` | Selection (works `hemshech_samach_vav`, `hemshech_ayin_beis`; default sources hm, otzer, chasidut and ytchassidus (since 2026-12-21), plus gurari; no `teacher_duplicate`, `chasidut_stub`, `ytchassidus_stub`, `chasidut_deleted`), routes, theme |
| `../../../../unified/data/vocab/hemshechim.json` | **Draft, for owner review.** The maamar order of each hemshech and the rules that place recordings on each maamar (moved out of this site in pipeline d1-6; it was `data/order.json`) |
| `modules/order.ts` | Reads the data's `hemshechim.json` and each row's `hemshech` (the maamar the pipeline placed it on); builds the teachers' courses (a series, chasidut.net's included; a gurari course is its folder's `teacher.course`; a teacher's HM classes, with no series or a one-class `hm_class` series each, are one course `hm-<speaker>`), rows by maamar, then inside a maamar by `series_pos`, the years taught (`class_date.taught_year`) |
| `modules/toc.ts` | `/<hemshech>/`: the route line of maamarim, and the "how far each teacher gets" table |
| `modules/maamar.ts` | `/<hemshech>/m/<maamar>/`: all classes on one maamar, grouped by course |
| `modules/course.ts` | `/<hemshech>/course/<id>/`: one teacher's course end to end, with hours and progress |
| `modules/home.ts` | `/`: continue block, the two hemshechim, the longest courses |
| `content/about.*.md` | **Draft, for owner review.** About page |
| `test/` | `acceptance.md`, `outbound.json`; `shots/` is gitignored |

## Draft content for owner review

`unified/data/vocab/hemshechim.json` is hand-made: the data has no section sids for the hemshechim and no printed order. How each entry was derived is in its `basis`; entries whose place or grouping needs checking carry `uncertain` and show a "to check" flag on the route line.

- **Samach-Vav (44 maamarim; וישלח יעקב added and ויתן לך split from ואברהם זקן on 2026-12-17).** 5666 in calendar order from Rosh Hashanah, checked against gurari's "על הסדר" folder (maamarim 1-7) and R' Zalman Gopin's and R' Shlomo Kaplan's series; 5667 by the occasion in HM's titles and R' Altein's HM course; 5668 one maamar. To check: everything between Lech Lecha and Beshalach (only ואברהם זקן, ויתן לך and ויצא are in the data), whether זאת חוקת is Parshas Parah or Chukas, אז ישיר (Bamidbar or Beshalach), the 5667 maamarim without an occasion, and whether otzer's "ויאמר ה' תרס"ז" is HM's "ויאמר ה' לך לך - תרס"ז".
- **Ayin-Beis (43 maamarim).** Follows R' Leima Wilhelm's HM course (231 classes), which runs from בשעה שהקדימו (Shavuos 5672) by the weekly parsha to כי מראש צורים (Balak 5673). Maamarim his course lacks (ויגש, יהודה אתה, ואלה שמות, מצה זו, והיה עקב, שופטים ושוטרים 5673) are slotted in by parsha. To check: the Shavuos maamarim (עוטה אור, ויחן, אנכי, ואשים), אני לדודי (Tishrei or Elul 5673), the winter maamarim that otzer dates 5672 ("העת"ר"), and whether the two שופטים ושוטרים are one maamar.
- **Placing recordings.** Done in the data pipeline, not here (`unified/scripts/hemshech.py`, used by unified's `hemshech_maamarim/` and `gurari/data/hemshech_maamarim.json`; method per row): the opening words of the title come first (HM often files a teacher's whole course under the maamar it starts with), then otzer/HM piece sids, then the HM category, then an English title pattern. Four Samach-Vav recordings are on no maamar and are listed under "Other classes": a gurari summary class and R' Zalman Gopin's three chasidut.net topic classes.

The about texts (`content/about.en.md`, `about.he.md`) are also drafts.
