# likkutei-torah

Mini-site for Torah Or and Likkutei Torah (spec: `sites/docs/minisites/likkutei-torah.md`). Build with `npm run build:mini -- --site likkutei-torah` from `sites/`.

| Path | What |
|---|---|
| `site.json` | Selection (works `torah_or`, `likkutei_torah`, plus gurari), routes, theme; `today` is `/week/:parsha/` |
| `data/order.json` | **Draft, for owner review.** Parts, sections and maamarim of each sefer in order |
| `modules/sefer.ts` | Reads `order.json`; puts each recording in its section and maamar |
| `modules/toc.ts` | `/torah-or/`, `/lt/`: the two-column table of contents |
| `modules/section.ts` | `/<sefer>/<section>/`: the maamarim of one parsha or festival |
| `modules/maamar.ts` | `/<sefer>/<section>/<maamar>/`: all classes on one maamar, grouped by teacher |
| `modules/teacher.ts` | `/teachers/`, `/teachers/<id>/`: one teacher through both sefarim (over 400 classes: an outline by sefer, `/teachers/<id>/torah-or/` and `/lt/`) |
| `modules/week.ts` | `/week/<parsha>/`: this week's section in each sefer (target of `/likkutei-torah/today`) |
| `modules/home.ts` | `/`: the two title pages, this week, continue, teachers |
| `content/about.*.md` | **Draft, for owner review.** About page |
| `test/` | `acceptance.md`, `outbound.json`; `shots/` is gitignored |

## Draft content for owner review

`data/order.json` was generated once from the data and then edited by hand; its `how` notes say how.

- **Section order** follows the Chumash: Torah Or is Bereishis, Shemos, then Megillas Esther; Likkutei Torah is the Pekudei additions, Vayikra, Bamidbar, Devarim, the festivals (Rosh Hashanah to Shemini Atzeres and Vezos HaBerachah), then Shir HaShirim. To check: where the Pekudei additions go, Parshas Zachor (placed after Tzav), Shoftim (no sid in the data; listed greyed), Vezos HaBerachah, and the Megillah and Shir HaShirim maamarim that the data keeps as separate sids and that are folded in here.
- **Maamarim in a section:** each maamar sits in the section most of its recordings are tagged with; two are set by hand (LT ביום השמיני עצרת, זכור את אשר). Pieces whose recordings disagree are listed under `piece_conflicts`.
- **Order of maamarim inside a section is not derived.** It is Hebrew alphabetical order, with a ביאור right after its maamar, until the owner puts in the printed order.

The about texts (`content/about.en.md`, `about.he.md`) are also drafts.
