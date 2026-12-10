# Catalog summary

All figures are **[V]** and come from the site's own data. Regenerate them from `data/catalog/*` if you need different cuts.

## Classes by language
| Language | Classes |
|---|---|
| לשון הקודש | 1,848 |
| אידיש | 1,253 |
| English | 9 |

These are the site's own language counts, and they cover all 3,110 classes. The 15 classes with no speaker (12 Yiddish Tanya classes and 3 Lashon HaKodesh maamarim) are the difference from the 3,095 found by speaker; the earlier 1,845 / 1,241 counted only those 3,095.

## Site counts per term vs the catalog
`data/taxonomy/term_counts/` holds the site's `results_count` for all 579 terms next to the number of catalog classes carrying the term. They agree for 541 terms: every speaker, language and subject, 341 of 369 books and 130 of 140 topics. The 38 exceptions (28 `oz_litwork`, 10 `oz_topic`) all have `results_count` > `catalog_count`, and they are group terms such as תניא (758 vs 31), ספרי אדמו"ר הזקן (1,229 vs 37), פרשיות השבוע (945 vs 57) and the five books of the Torah. The site's query includes child terms, while a class carries only its leaf term, so these are parent terms of the book/topic hierarchy. `terms.json` has no parent field, so the hierarchy itself is not captured.

## Classes by subject (`oz_subject`)
| Subject | Classes |
|---|---|
| מאמרים (Maamarim) | 888 |
| תניא (Tanya) | 748 |
| פרשה ומועדים (Parsha & Moadim) | 447 |
| תו"א / לקו"ת (Torah Or / Likkutei Torah) | 438 |
| שיחות (Sichos) | 234 |
| קונטרסים (Kuntreisim) | ~126 |
| נושאים בחסידות (Nos'im b'Chassidus) | 114 |
| דרך מצותיך (Derech Mitzvosecha) | 60 |

## Top speakers
The full table, with Hebrew names, is in `data/catalog/by_presenter.csv`.

| Speaker | Classes | Audio files | Hours known | GB known |
|---|---|---|---|---|
| R' Yoel Kahn | 665 | 2,089 | 881 | 24.2 |
| R' Mendel Wechter | 610 | 675 | 387 | 25.3 |
| R' Chaim Shalom Deitsch | 316 | 1,308 | 748 | 12.0 |
| R' Boruch Wilhelm | 281 | 507 | 286 | 11.7 |
| R' Yosef Yitzchok Offen | 236 | 591 | 541 | 18.0 |
| R' Zalman Gopin | 179 | 837 | 667 | 31.2 |
| R' Asher Farkash | 176 | 439 | 266 | 12.2 |
| R' Leibel Altein | 148 | 412 | 202 | 5.5 |
| R' Shalom Charitonow | 88 | 99 | 53 | 1.5 |
| R' Elimelech Zwiebel | 44 | 256 | 145 | 8.4 |

- Next come Feldman (39), Alperovitz (37), Michoel Taib (36), Greenglass (28) and Naftali Greenfeld (24).
- 17 speakers have exactly one class. R' Shmuel Raskin has none.
- "Hours known" and "GB known" exclude the 2013 files that have no metadata, so for early speakers they undercount.

## Top topics, by number of files
- Rosh Hashana: 458
- Geula & Moshiach: 393
- Tefilla: 350
- Shavuos: 310
- Purim: 251

## Top books (`oz_litwork`), by number of files
- Hemshech Samech-Vov: 537
- Sefer HaMaamarim Taf-Reish-Nun-Tes: 164
- Hemshech Ayin-Beis: 137
- Likkutei Sichos: 129

## Multi-part classes
- The classes have 8,829 parts in total (8,786 for the 3,095 classes with a speaker).
- The largest has 54 parts.

## Companion PDFs
- 2,257 classes link a PDF in the `pdf` column.
- The PDFs are source texts, such as Tanya chapters and an annotated (מבואר) Torah Or/Likkutei Torah, plus "במשנת החסידות" newsletters.

## Courtesy credits (content sources)
- chassidus.net (חסידות.נט)
- Heichal Menachem Boro Park
- chassidus.tv
- Yahadus.tv
- "Shiurei HaRav Wechter"
