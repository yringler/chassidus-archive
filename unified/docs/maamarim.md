# Maamarim: which piece a recording studies, and one piece per maamar

Pipeline d1-6, 2026-12-11; Sefer HaMaamarim year sections and the to-do list added in d1-8. The rules are in [`../scripts/pieces.py`](../scripts/pieces.py) (stage `pieces`, between `series` and `recordings`; self-tests: `python3 -I scripts/pieces.py`). The columns are in [`../data/README.md`](../data/README.md) (`pieces/`, recordings `piece_sid`, `piece_method`, `piece_raw_sid`). Counts are from `../data/summary.json` (`pieces_*` facts) unless marked. **[V]** = measured on the data, **[E]** = estimate, **[G]** = guess to check.

## What was wrong

A "piece" is one maamar (or one sicha of Likkutei Sichos): `piece:<owner>:<year or 0>:<first three words>`. Before d1-6 there were 2,350 piece subjects and 10,598 recordings carried one **[V]**. The source comparison ([../../sites/docs/source-comparison.md](../../sites/docs/source-comparison.md), gaps 1 and 2) found four faults; checking them on the data found the same, and two more.

1. **HM folder labels became the piece of every item in the folder** (`piece_method` `hm_label`, 5,689 recordings). HM category 30629 (Reb Yoel Kahn, 29 items, label `החודש הזה - אדם כי יקריב`) holds five maamarim one after another (החודש הזה, ויולך, זאת חוקת, כי עמך, אדם כי יקריב); all 29 items carried `piece:hemshech_samach_vav:0:החודש_הזה`. 95 piece folders held items whose titles open with more than one maamar **[V]**.
2. **Folders that are not maamarim minted pieces.** A leaf HM category with no owner became `piece:none:0:<label>`: 1,032 pieces, 2,246 recordings (niggun albums such as `ניח"ח #16`, 1,039 sicha excerpts of קול רבינו, story shelves, `ענינא דיומא`), and a dated one took the Rebbe as owner by its year (120 dated farbrengens of `התוועדות חסידים`, `piece:rebbe:5773:ראש_חודש_כסלו`). Speaker series labels (`ר' יואל כהן - Series #2`, 204 Derech Mitzvosecha recordings) and runs of numbered divisions (`כמה פרקים`, `מאמר א - מאמר כח`, `אות א - אות ו`) did too **[V]**.
3. **One maamar, two pieces.** HM files Hemshech Samach-Vav under the work, otzer under the rebbe and year from the title: `piece:hemshech_samach_vav:0:החודש_הזה` (HM) and `piece:rashab:5666:החודש` (otzer) were two pages for the same maamar by the same speakers. Only 254 pieces had recordings from both sites **[V]**.
4. **Pieces with no recordings.** 128 piece subjects were carried by no recording (an otzer class matched to an HM piece took the HM sid, leaving its own sid behind as a subject with counts but no rows) **[V]**.
5. *(new)* **An item in two piece folders took the alphabetically first piece** (the subjects stage merged the folders' facets and sorted them), not the nearest folder.
6. *(new)* **otzer's `dibur_year` match accepted two shared words**: `piece:torah_or:0:להבין_ענין_יפה` matched `piece:torah_or:0:להבין_ענין_לחם` because both start `להבין ענין`. 1,032 of 2,361 pieces lacked a rebbe or work: all of them the `piece:none:` pieces of fault 2.

## The rules

All four are in `pieces.py`; each writes its method.

1. **Which HM labels name a piece** (`not_a_piece`, called by the subjects stage where it types a leaf category). A leaf label is a piece only when it has an owner (rebbe or work), is not a series label or a run of division words and numerals, and sits on a maamar path: `genre:maamar` on the path, or no niggun, story, farbrengen, yechidus or daily-study genre and either an owning work or the Rebbe's recorded voice without `genre:sicha` (קול רבינו's `אחרי מות - יא' ניסן תשכ"ב` stays a piece; its `לקט שיחות` excerpts do not). Otherwise the category's `seg_type` is `title` (a folder named by its content) and it mints nothing. Not minted, by reason (category folds): no owner 2,263, genre 120, no maamar genre 14, series label 22, division 8.
2. **The piece of an HM recording**, first match wins:
   - `hemshech`: the recording is in Hemshech Samach-Vav or Ayin-Beis and [`hemshech.py`](../scripts/hemshech.py) placed it from its own title (`opening`, `opening_other_year`, `title`): the maamar's piece from `vocab/hemshechim.json`. 809 HM recordings.
   - `hm_title`: its nearest piece folder holds several maamarim (two or more distinct openings among the folder's item titles, or a label naming two, `החודש הזה - אדם כי יקריב`; 74 folders) and its own title opens with a maamar the label's first one is not: a piece from the title, with the folder's owner and year (the title's year if it has exactly one). 124.
   - `hm_label`: the folder's piece; the title agrees with the label, or says nothing either way in a folder of one maamar. 2,559.
   - `folder_ambiguous`: piece left null; the folder holds several maamarim and the title names none (`#3`). 0 today: every item in a multi-maamar folder has an opening in its title. The method stays for new data.
   - `title`: no piece folder; the title has a ד"ה and the path an owner (subjects stage, unchanged). 128.
   An item in several piece folders takes the nearest one whose label agrees with its title, else the first.
3. **otzer** keeps its class's piece from the title's ד"ה and the match against HM (`dibur_year` 2,070 recordings, `dibur_only` 1,287, `none` 769), now against the HM recordings' own pieces, and a hit must open with the class's words or be opened by them (fault 6). A recording of a hemshech placed from its title takes the maamar's piece (`hemshech`, 664).
4. **One piece per maamar.** Every sid a recording's evidence names (`piece_raw_sid`) is joined with the others that name the same maamar; the group is one row of `pieces/` and its canonical sid is what `piece_sid` carries. Joins, in order, with the count of alias sids each joined:
   - `vocab` (68): the sids listed together under one maamar in `vocab/hemshechim.json` (`pieces`), plus that maamar's own sid (the listed sid owned by the hemshech's work, else `piece:<work>:0:<its first words>`).
   - `otzer_hm` (122): an otzer class's sid and the one HM sid it matched.
   - `same_words` (43): the same words by spelling skeleton, with an abbreviation written out (`והי'` = והיה) and a trailing study-mode or part marker dropped (`לגירסא`, `לעיונא`, `סיכום`, `קטע`, `באמצע`, `חלק`); same rebbe family; owners equal, or a work and its rebbe; years equal, or an undated work's piece and a dated one whose year the work's recordings carry.
   - `prefix` (49): one sid's words open the other's (two words, or one when only one piece of that rebbe and year starts with it) and only one group fits.
   A join never merges two hemshech maamarim. The canonical sid is the maamar's own sid, else one an HM recording carries, else one owned by a work, else the one with most recordings. A piece exists only when a recording carries it.

`pieces/` also files each piece: `rebbe` (the owner's rebbe, every row), `work` (the sid's owner, `work_method` `sid`, 441; else the single most specific work most of its recordings carry, `recordings`, 266; else null, 337), `year` (`sid` 605, `vocab` 83, else null 356), `kind` (`maamar` 1,028, `sicha` 16), `list_ref` (the hemshechim.json entry). The subjects tree still hangs a piece from the owner its sid names; the `recordings` work is in `pieces/` for a site that wants to file it under the work.

## Before and after

| | Before | After |
|---|---|---|
| Piece subjects | 2,350 | 1,044 |
| without rebbe or work | 1,032 | 0 |
| carried by no recording | 128 | 0 |
| with recordings from both sites | 254 | 374 |
| Recordings with a piece | 10,598 | 8,410 |
| HM `hm_label` | 5,689 | 2,559 |
| sites `pieces.json` rows (`kind`) | 2,361 (1,308 maamar, 1,032 category, 17 sicha, 4 label) | 1,052 (1,036 maamar, 16 sicha) |

The 2,188 recordings that lost a piece are the non-maamar folders of fault 2 (1,039 קול רבינו sicha excerpts, 711 niggunim, 344 with no genre: Derech Mitzvosecha series labels 208, Kuntres uMaayan `מאמר א - מאמר כח` 68, Kuntres Etz HaChaim `אות א` 25, `ענינא דיומא` 24, halacha shelves 13; 105 farbrengens, 19 yechidus, 16 stories) **[V]**. Of the 5,689 old `hm_label` rows, 2,491 keep the same piece, 751 are now `hemshech` (420 of them on a different maamar), 124 `hm_title`, 68 `hm_label` on the canonical sid of an alias, 9 `title` **[V]**.

Piece pages (the archive's `pieces.json`: canonical recordings, copies folded; speaker ids) **[V]**:

| Maamar (Samach-Vav) | Before | After |
|---|---|---|
| החודש הזה | HM page 69 (8, 40, 77), otzer `piece:rashab:5666:החודש` 10 (8, 77) | one page, 49 (8, 40, 59, 77) |
| ויולך | 18 (77) | 74 (8, 59, 77) |
| זאת חוקת | 23 (40, 77) | 75 (8, 40, 59, 77) |
| כי עמך | otzer `piece:rashab:5666:כי_עמך` 18 | 41, under the work |
| אדם כי יקריב | none | 11 (8, 59) |
| יום טוב של ראש השנה | 108 + otzer `piece:rashab:5666:יום_טוב_של` 29 | 107 on one page (adds speakers 36, 73) |
| גדול יהיה (5722) | 15, plus 3 more pieces (`לגירסא`, `לעיונא`, `גדול_יהיה`) | 65 on one page |

R. Yoel Kahn's 49 on the old החודש הזה page counted folder 30629's other four maamarim; now his 20 are on החודש הזה and the rest on their own pages. Speaker 59 (R. Shlomo Kaplan's English classes) joins through `hemshech` (`title` placement).

## Examples: right and doubtful

Right: folder 30629's items go to their five maamarim (`hemshech`); folder 30679 `יו"ט של ר"ה - לכל תכלה` (5659, 34 items) splits into seven maamarim (`hm_title`: שובה ישראל, לולב וערבה, וביום השמיני, פקדת הארץ, יחיינו מיומים, וביאור הענין, לכל תכלה); `piece:rebbe:5747:החודש` joins `piece:rebbe:5747:החודש_הזה_לכם` (`prefix`); `piece:rebbe:5720:לך_אמר_ליבי` joins `לך_אמר_לבי` (`same_words`); `piece:rashab:5672:אתם_נצבים` joins Ayin-Beis's `אתם_נצבים` (`same_words`: work and rebbe, the work's recordings carry 5672).

Doubtful or wrong:
- LT folders `להבין הטעם` (34822, 1249): their items are titled after the maamar the להבין continues (`שוש תשיש - כ.`, `אדם כי יקריב - ב.`), so they go to שוש תשיש / אדם כי יקריב (`hm_title`) and the folder's own sid is dropped (one of 4 folder sids no recording carries, `pieces_folder_sids_dropped`). Whether a להבין is its own maamar is an owner question.
- `piece:torah_or:0:מי_כה` gathers four spellings (`מי_כה_אלוקינו`, `אלקינו`, `אלוקנו`) by `prefix`; right if Torah Or has one maamar that opens so **[G]**.
- `piece:rebbe:5731:ארבעה_ראשי_שנים` (HM) and otzer's `piece:sefer_hamaamarim_melukat:0:ארבעה_ראשי_שנים` stay apart: the otzer class carries no year, so the undated work piece cannot be dated.
- `piece:rebbe:5737:שובה_ישראל_הא` / `_הב` and `piece:rebbe:5742:עשרה_שיושבין_הא` / `_הב` stay apart from their base: `הא`/`הב` are not in the marker list (they may be parts or years) **[G]**.
- Labels still carry the folder's date (`את ה' האמרת - תש"ל`, `אלה הדברים - ער"ח אב תשל"ו`): the label is the folder label's first maamar, not cleaned of its occasion.

## What is left null, and why

- **Non-maamar folders** (2,188 recordings above): they are not maamarim. Kuntres uMaayan's `מאמר N` and Kuntres Etz HaChaim's `אות N` are numbered sections since d1-7 (owner decision 5, below).
- **English HM titles of maamarim with a year** (d1-7: placed by transliteration against the external lists, `chabadorg_translit_year`, 431 recordings; [external-sources.md](external-sources.md)). As found in d1-6: 528 HM recordings in a `genre:maamar` path have an English title and no piece; 480 of them carry a year (title `(5714)` or a year facet): 277 Toras Menachem, 213 Sefer HaMaamarim Melukat, 10 Sefer HaMaamarim **[V]**. `VeNacha Oluv (5714)` is ונחה עליו of תשי"ד; a list of the Rebbe's maamarim by year (Toras Menachem, Melukat) with transliterated openings would place them (method e.g. `chabadorg_translit_year`, below). The subjects stage gives an English label no piece id on purpose (it could never meet its Hebrew sibling by words).
- **otzer `none`** (769 recordings, 247 classes): their opening matches no HM piece. They keep their own sid as a piece (filed under rebbe and year); a canonical list would join or confirm them.

## Hook for canonical lists

**Done in pipeline d1-7**: the `ext_sources` stage, [external-sources.md](external-sources.md). The plan as written before it:

Identity is a union of sids with a method per join, so an external list of maamarim plugs in as one more join before `otzer_hm`: for each list entry, the sids of the recordings it places (by opening and year, or by transliteration and year), joined under one method named for the list and the rule, with `list_ref` = `<list>:<entry id>` on the piece. A join never merges two entries of one list. Candidates, none fetched here:

- **chabad.org Torah Texts** ([chabad-org-texts.md](chabad-org-texts.md)): Sefer HaMaamarim Melukat, 211 maamarim with stable article ids. Matching our 2,579 Melukat recordings by opening plus year places 2,092 on one article. On the d1-6 pieces those 2,092 carry 141 pieces in 131 articles, and a `chabadorg_title` join would merge 11 more pairs in 10 articles **[V]** (before d1-6: 21 pairs in 18 articles; `same_words` and `prefix` now make the other 10). Of the 11, the like spellings are right (`מרגלא_בפומי` / `בפומיה`, `בשעה_שעלה_למרום` / `_משה`); 3 pair different years (`באתי לגני` 5711 / 5731, 5720 / 5740; `ויגש אליו יהודה` 5725 / 5728) and 2 pair different openings (`להבין ענין פסח` / `שמחת`, `זה היום מסלול` / `תחלת`), which a year check and a three-word check would refuse. Its English Toras Menachem titles would take `chabadorg_translit_year`.
- **chabadlibrary.org** ([chabadlibrary.md](chabadlibrary.md)): Hemshech Ayin-Beis in order (141 maamarim with occasion, year, first page), Melukat 214, Toras Menachem 5710–5733. It would settle the `uncertain` Ayin-Beis entries of hemshechim.json; no Samach-Vav.
- **hebrewbooks.org** ([hebrewbooks.md](hebrewbooks.md)): the Kehot 2018 מפתח of ספר המאמרים תרס"ו. Not to be fetched (its terms); its findings are owner questions below.

## Hand joins (owner, 2026-12-18)

Some sections hold several maamarim with one opening, and the sources name them each their own way, so neither `same_words` nor `prefix` can join the right sids. Likkutei Torah Tzav has three ששת ימים תאכל מצות (chabad.org's list, ord 7–9). HM labels them `ששת ימים (א) - יג.` and `(ב) - טו.`; otzer titles say `ששת ימים`, `ששת ימים הא'`, `(השני)`, `(השלישי)`. Before this, they were 8 pieces. `data/overrides/pieces.json` (key = the canonical sid, decision = the sids that name the same maamar) joins them with method `owner_join` (`pieces.run`, before `otzer_hm`):

- `ששת_ימים_א` ← `ששת_ימים`, `ששת_ימים_הא`. otzer's bare ששת ימים is HM's (א): the same recordings by cluster (2045, 2034, 5129–5132), and R' Kaplan's otzer 1007064–69 are HM 119–124 to the second.
- `ששת_ימים_ב` ← `ששת_ימים_השני`: the same recordings (clusters 369, 6497).
- `ששת_ימים_השלישי` stays the third. The two singletons stay apart, because nothing says which they are: `ששת_ימים_ג` (an HM `שיעור שבועי` row) and `ששת_ימים_תאכל` (an English HM row).

**[V]** 26 recordings changed piece, 3 pieces left, and 22 otzer rows now also match chabad.org's table of contents (`chabadorg_toc_parsha`). A sid in a decision that no recording or subject carries fails the build. A join the rules already make is reported stale.

## Splits and joins (2026-12-22)

A piece's sid is its first three words, so two maamarim of one sefer that open the same way fell on one sid. Their titles do say which is meant (`(ב)`, `הב'`, the parsha), but in too many ways for a rule: `(א)` can also be a part. Each case was therefore checked by hand against chabad.org's table of contents and the daf in HM's titles, and written in `data/overrides/pieces.json` as an object, `{"rids": [...], "label_he": "..."}`: these recordings study this maamar (`piece_method` `split`; the label's `label_method` is `override`). A piece named this way is never joined back by its words. The rule is in `pieces.py`; tests in `scripts/test_sections.py`.

**[V]** Eleven new pieces:

| Piece | Recordings | Its twin |
|---|---|---|
| `piece:torah_or:0:מים_רבים_תולדות` | 10 | מים רבים of Noach |
| `piece:torah_or:0:בעצם_היום_הזה_לך_לך` | 2 | of Bo |
| `piece:likkutei_torah:0:צו_את_בני_ישראל_ב` | 3 | the first, daf 75 |
| `piece:likkutei_torah:0:ביום_השמיני_עצרת_דרושים_לשמיני_עצרת` | 4 | of the maamarim for Sukkos |
| `piece:likkutei_torah:0:כי_ביום_הזה_ב` | 1 | the first |
| `piece:likkutei_torah:0:ושאבתם_מים_בששון_א` | 2 | the second, which kept the old sid |
| `piece:likkutei_torah:0:בהעלותך_את_הנרות_ב` | 9 | the first |
| `piece:likkutei_torah:0:אם_בחוקותי_תלכו_ב` | 1 | the first |
| `piece:likkutei_torah:0:תקעו_בחדש_שופר_ב` | 1 | the first |
| `piece:likkutei_torah:0:אלה_מסעי_ב` | 1 | (א) and (ג), which HM names |
| `piece:rebbe:5733:באתי_לגני_מאמר_ב` | 3 | מאמר א' |

- **Moved to a maamar that was there already** (`rids` with no label): otzer's bare `ויאמר ה'` to its three maamarim (Noach `ויאמר_ה_הן`, Shemos `ויאמר_גו_מי`, Va'era `ויאמר_ה_אל`), two `וידבר ה'` of Chukas to `וידבר_וגו_זאת`, 19582 and 1008700 to `אלה_מסעי_א` and `_ג`. In the first three groups the same recording is on HM under the right name (one cluster).
- **Joined** (`owner_join`): Rayatz 5703 `יוט_של_רה` with `יום_טוב_של`; Rayatz 5687 `קרוב_השם` with `קרוב_הוי_לכל`; Likkutei Torah `הנה_פקודי_המשכן` with `אלה_פקודי_המשכן`; Bamidbar's `וידבר_ה_אל` with `וידבר_ה`. The word rule cannot open `יו"ט של ר"ה` or read `השם` as `הוי'`.
- **יו"ט של ר"ה, 29 Elul 5732.** Said on the eve of Rosh Hashanah 5733: HM's titles say 5732, chabad.org files it under 5733, chabadlibrary's heading names both. It is one piece, `piece:rebbe:5733:יוט_של_רה`, 15 recordings.
- **זאת חוקת 5729.** See to-do 2 below.
- **Not a maamar:** 2477, `piece:maharash:5631:קדושים_תהיו`, is a class on the Sefas Emes, Kedoshim 5631. It has no piece now (`overrides/recordings.json`, `"piece": []`).

What is not known: five HM recordings titled only `Likutei Torah`, 1003182 and 6482 may be of the other maamar ([../../texts/docs/data-errors.md](../../texts/docs/data-errors.md), "Still open"). They stayed where they were.

## Ayin-Beis: the maamarim of 5675 (2026-12-22)

`vocab/hemshechim.json` had ויגש, יהודה אתה, ואלה שמות and מצה זו under 5673, placed there by their parsha and marked uncertain. Their HM and otzer titles say העת"ר, which is 5675, and so do their headings in chabadlibrary.org's Ayin-Beis (3601330095–97, 3601330109). They now have `year` 5675 and stand after the maamarim of 5673, in that list's order.

The entry `ואלה שמות – וידבר אלקים` was two maamarim: HM keeps them in one folder, but its titles count each from 1 (753, 1180–85; 1186–88), and chabadlibrary has two entries (Shemos, 3601330097; Va'era, 3601330098). וידבר אלקים is now its own maamar, `piece:hemshech_ayin_beis:0:וידבר_אלקים`, section `sec:hemshech_ayin_beis:vayedaber_elokim`, 3 HM recordings. That makes 44 Ayin-Beis maamarim in the list.

chabadlibrary has a second maamar of 5675 that opens וידבר אלקים (3601330117, Shavuos), so the words alone give no link: `ext` in `overrides/pieces.json` names Va'era's, 3601330098. In `hemshechim.json` ours is labelled `וידבר אלקים אל משה`, and its pattern refuses `וידבר אלקים את`, so the two stay apart. Our list lacks the Shavuos one: that is an open review row (`hemshech_source_diff`), and no recording we know of is on it.

וידבר אלקים's three recordings had the folder's parsha, Shemos; `overrides/recordings.json` gives them Va'era. otzer's 21 recordings of the other four keep `year:5672`: that is the year otzer gives the whole hemshech, and the maamar's own year, 5675, is on the piece.

## Open questions for the owner

1. The hemshech lists against the Kehot מפתח. The `hebrewbooks/` project (on the integration branch, not in this tree; `hebrewbooks/docs/hemshech-toc.md`, `hebrewbooks/data/hemshech_toc.json`, `hebrewbooks/data/vocab_crosswalk.json`) read the מפתח of both hemshechim: Samach-Vav has 61 maamarim (5666–5668), Ayin-Beis 93 through Vayeshev 5675. Of our `vocab/hemshechim.json` entries, 37 Samach-Vav and 39 Ayin-Beis match one row each; **19 Samach-Vav and 8 Ayin-Beis מפתח rows are missing from our list** (e.g. כי ידעתיו, וישלח יעקב, נר חנוכה, ויגש אליו, יהודה אתה, וילך איש, כי כאשר השמים in 5666; זאת חקת, וידבר פנחס … את הוי׳ האמרת in 5673); 6 Samach-Vav occasions disagree (החודש הזה is Bo, before ויולך; כי עמך is Vayakhel-Pekudei; אשריכם is Noach; קדוש אתה is the second day of Rosh Hashanah; והי׳ אור הלבנה is Tazria-Metzora; פנים בפנים is the second night of Shavuos) and 6 entries are out of order; two of our entries are two maamarim each (`ואברהם זקן – ויתן לך`, `בסוכות תשבו – ביום השמיני`); 2 Samach-Vav and 4 Ayin-Beis entries of ours have no מפתח row. The pieces stage files recordings by `list_ref` from hemshechim.json as it stands, so every one of these changes moves pieces: a missing maamar's recordings stay unfiled by the hemshech (they keep their own piece, with no `list_ref`), and a merged entry gives two maamarim one `list_ref`. hemshechim.json is not edited here (the owner reviews it). Once it is, a rebuild refiles the pieces with no code change; the מפתח number could also become a `list_ref` of its own (method `toc_number`, see the hook above).
2. **Decided (owner, 2026-12-11): a להבין is its own maamar.** It gets its own piece, separate from the maamar it follows. HM items in a piece folder whose title opens `להבין` and names no opening the folder label shares take `piece:<owner>:0:להבין_הטעם_<first word of the maamar>` with `piece_method` `hm_lehavin` (`pieces.py` `item_piece`; self-test). **[V]** 8 recordings, 2 pieces (`piece:likkutei_torah:0:להבין_הטעם_אדם`, `_שוש`).
   **Settled (owner, 2026-12-22): these eight are classes on the maamar itself.** Their titles and file names name it, its daf and the course's theme (276 `isarusah_dilaila_1_adam_ki_yakriv_page_2a_…`, 280 `isarusah_dilaila_2_sos_tasis_page_20a_…`); only the folder says להבין הטעם. `overrides/pieces.json` joins `להבין_הטעם_אדם` to אדם כי יקריב (276–279) and `להבין_הטעם_שוש` to שוש תשיש (280–283); `piece_raw_sid` keeps the id the folder gave. The rule stays for any later להבין folder. (280–283 also got their parsha and section corrected, Vayikra → Tazria.)
3. **Decided (owner, 2026-12-11): `לגירסא` / `לעיונא` are one maamar with two classes.** They keep one piece. Each recording has `study_mode` (`girsa` | `iyun`) with `study_mode_method`, so a site can show the two classes side by side under the maamar. The method is `title` when the recording's title says so (`text_fields.study_mode`, tested), or `piece_raw_sid` when only the folder label it came from says so. **[V]** 80 `girsa`, 73 `iyun`.
4. **Decided (owner, 2026-12-11): the pieces whose work comes from their recordings are filed under that work.** In the subjects tree, a piece's `parent_sid` is the work's volume section when the data has one (`sec:<work>:v<volume>`, e.g. a Melukat volume), else `work:<work>`, else `rebbe:<rebbe>`. Since d1-8 a Sefer HaMaamarim piece with a year hangs under its year section instead (owner decision 6, below). The method stays visible:
   - a piece an external list confirms has `work_method` set to that list's method (`chabadorg_title_year`, `cl_opening_year`, …);
   - the rest keep `recordings`, and the sites carry `work_method` so a maamar page can say the sefer is inferred.

   Of the 266, 46 are confirmed by a list, 18 are found in another list (`work_list`), and 202 have no list entry. Details: [external-sources.md](external-sources.md). **[V]** 218 pieces keep `work_method` `recordings` (some of the 266 joined or were confirmed).
5. **Decided (owner, 2026-12-11): Kuntres uMaayan `מאמר N` and Etz HaChaim `אות N` are numbered sections.** `vocab/works.json` gives each work `numbered` and `section_words`. The subjects stage turns a title's `מאמר N` / `אות N` into `sec:<work>:N` (`text_fields.numbered_division`, tested), and the recordings hang under them. **[V]** Kuntres uMaayan: 90 of 90 recordings. Etz HaChaim: the 25 HM `אות` recordings. (2026-12-18: on 18 English rows the generic `Perek N` rule had won, giving the perek as the section; fixed, and HM's `Mamar N` folders now give the section: [sections.md](sections.md) "Kuntres uMaayan: the maamar before the perek".) otzer's `חלק N` classes are class parts, not sections.

6. **Decided (owner, 2026-12-11): Sefer HaMaamarim is navigable by year.** Done in pipeline d1-8: see "Sefer HaMaamarim by year" below.
7. **Decided (owner, 2026-12-11): capture the first pages of the 214 Melukat entries on chabadlibrary.org.** Done (C3, 214 requests): the two Melukat lists now align by opening and year, 210 of 211 maamarim ([external-sources.md](external-sources.md)).

## Sefer HaMaamarim by year (pipeline d1-8)

> Since 2026-12-30 each Rebbe's Sefer HaMaamarim is a work of its own, `work:sefer_hamaamarim_<rebbe>` under `rebbe:<rebbe>`, and a year is `sec:sefer_hamaamarim_<rebbe>:<year>` ([authors.md](authors.md)). The Rebbe level below is gone. `pieces.py` still makes the sids of this section, and `authors.py` renames them at the end of `recordings`; the rules and counts here are otherwise as they were.

`work:sefer_hamaamarim` is one work in the data, but in print it is four series of one volume per Hebrew year, one series per Rebbe: the Rebbe Maharash's (in Toras Shmuel, `ספר המאמרים תרכ"ז`), the Rashab's (תרמ"ג–תרע"ט), the Rayatz's (תר"פ–תש"י) and the Rebbe's (תשי"א–). The data mixes all four **[V]**: of the 3,072 recordings tagged with the work, 1,360 carry `rebbe:rebbe`, 1,224 `rebbe:rashab`, 425 `rebbe:rayatz`, 57 `rebbe:maharash`, and 5 two Rebbeim (the Rayatz's `ספר המאמרים פר"ת`, tagged Rashab and Rayatz). Its 206 pieces are Rashab 115, Rayatz 55, the Rebbe 26, Maharash 10. A year alone does not name a volume: 5680 has a ספר המאמרים of the Rashab and one of the Rayatz.

So the sections follow the printed series, a Rebbe level and a year level:

- `sec:sefer_hamaamarim:<rebbe>` (label `ספר המאמרים – אדמו"ר מהרש"ב` / `Sefer HaMaamarim – The Rebbe Rashab`, short label the Rebbe's name), parent `work:sefer_hamaamarim`;
- `sec:sefer_hamaamarim:<rebbe>:<year>` (label `ספר המאמרים תרנ"ט` / `Sefer HaMaamarim 5659`, short label `תרנ"ט` / `5659`, `short_method` `year_section`), parent the Rebbe's section. `n` stays null: `n` is a chapter number that sites show as a numeral in a chapter grid, and a year is not one. The year is the sid's tail, so a site orders the years by it (as it orders numbered sections).

Which Rebbeim have a year series is data: `vocab/works.json` gives `sefer_hamaamarim` `year_series` `["maharash", "rashab", "rayatz", "rebbe"]`. The rules are `pieces.py` `year_sections` and `year_section_rows` (self-tests `python3 -I scripts/pieces.py`):

- **a piece** whose `work` is `sefer_hamaamarim`, with a `year` and a `rebbe` of the series, hangs under `sec:sefer_hamaamarim:<rebbe>:<year>` (its `parent_sid`; `pieces/` is unchanged). **[V]** All 206 pieces of the work, none left on the work itself.
- **a recording** gets the section in `section`, with `section_method` (new column, `{sid: method}`):
  - `piece`: its piece hangs under that year. **[V]** 1,818.
  - `work_year`: no piece, or a piece with no work; tagged `work:sefer_hamaamarim` and no other maamar work (so not the 1,200 also tagged Melukat, whose maamarim are filed under Melukat), exactly one year; the Rebbe is its one series Rebbe tag, else the Rebbe of the year (`rebbes.json` `years`). **[V]** 45 (19 of them the Rayatz's `Bosi LeGani - 5710`).
  - A recording whose piece is filed under another work (Melukat, Toras Menachem, kuntresim) gets no year section.
- **Sections:** **[V]** 59 years under 4 Rebbeim: Maharash 6 (5626–5634, 57 recordings), Rashab 16 (5643–5679, 1,225), Rayatz 16 (5680–5710, 422), the Rebbe 21 (5711–5748, 159). The largest: תרס"ה 224, תרנ"ט 220, תר"ע 124, תרמ"ג 112. One year (the Rebbe's 5742) has a recording and no piece.

Doubtful: the year is the piece's own (its sid, else a list); a recording tagged with the work by an otzer term `ספר המאמרים תרנ"ט` has that year, which is the volume's year, not always the year the maamar was said (a volume can print a maamar said earlier). The 5 recordings tagged with two Rebbeim all have a piece, so the piece's Rebbe decides.

The sites read the sections: the archive's Sefer HaMaamarim page lists the four Rebbeim, each Rebbe's page lists the years (short labels), each year page its maamarim; the maamarim mini-site's Sefer HaMaamarim page nests years under the Rebbeim (it had nested years under decades, from the piece years).

## To do (deferred by the owner, 2026-12-11)

Questions the owner put off. Each says what the data shows and what would settle it. **[V]** counts are from the d1-8 build.

1. **Five sefer disagreements between a list and the recordings.** The recordings file these maamarim under one sefer and an external list under another (`pieces/` `work` vs `work_list`; [external-sources.md](external-sources.md)). They keep the recordings' work (`work_method` `recordings`).
   - `piece:rebbe:5729:ועל_הנסים` ועל הנסים תשכ"ט: recordings Melukat (1 HM); list Toras Menachem.
   - `piece:rebbe:5729:זאת_חוקת` זאת חוקת תשכ"ט: recordings Melukat (51 HM, 22 otzer); list Toras Menachem (chabadlibrary 11200011660, `זאת חוקת התורה … ויקחו אליך`, ש"פ תשא, פרשת פרה, ח"י אדר). See 2. Settled 2026-12-22: the list entry is Melukat's.
   - באתי לגני תשי"ט: filed under Toras Menachem by its recordings in d1-6; the list entry is Melukat. Since d1-7 `piece:rebbe:5719:באתי_לגני` is Melukat (`chabadorg_title_year`), so this one is settled by the list; the same shape now shows on `piece:rebbe:5716:אשרי_תבחר_ותקרב` (recordings Toras Menachem, 20 HM; list Melukat, chabad.org 3140493).
   - `piece:rebbe:5748:בורא_ניב_שפתים` בורא ניב שפתים תשמ"ח: recordings kuntresim (3 otzer); list Melukat.
   - `piece:rebbe:5720:לך_אמר_ליבי` לך אמר ליבי תש"כ: recordings kuntresim (4 HM, 22 otzer); list Melukat.

   Known: Melukat reprints maamarim first printed as kuntresim or in Toras Menachem, so both can be true. To settle: the owner picks, per maamar, the sefer a reader should find it under (an override of `work`, or a rule "a list entry wins over the recordings").
2. **Zos Chukas 5729: one maamar or two?** (Settled 2026-12-22, but for 13 recordings: HM files them under Melukat, Tammuz–Elul, and otzer calls them Melukat, and Melukat has only the maamar of Chukas-Balak. The two pieces are one, `piece:rebbe:5729:זאת_חוקת`, 81 recordings, linked by hand to chabad.org 3140534. otzer tags 13 of them Parshas Parah, 1002532–43 and 1009450: somebody has to listen. What follows is as it was found.) `piece:rebbe:5729:זאת_חוקת` (73 recordings, HM folder `זאת חוקת - תשכ"ט`) and `piece:rebbe:5729:וידבר_זאת_חוקת` (3 HM recordings `Zos Chukas`/`Vayedaber Zos Chukas HaTorah`, minted by transliteration on chabad.org Melukat 3140534 `וידבר זאת חוקת`). The lists show **two** maamarim of 5729 that open with these words: `זאת חוקת התורה … ויקחו אליך` (ש"פ תשא, פרשת פרה, ח"י אדר; Toras Menachem only) and `וידבר ה' אל משה גו' זאת חוקת` (ש"פ חוקת-בלק, י"ב תמוז; Melukat and Toras Menachem). The 73 recordings of the first piece carry both occasions: 32 + 9 `cal:10-12` (12 Tammuz), 12 + 1 `cal:parshas_parah`. So the piece probably joins two maamarim, and the 3-recording piece is the 12 Tammuz one. To settle: someone who knows the maamarim (or the HM folders' audio) says which folder is which; the 12 Tammuz recordings would then join `וידבר_זאת_חוקת`, and the Parah ones keep `זאת_חוקת` under Toras Menachem.
3. **B'Chof Hei B'Kislev 5716: 14 recordings to place by hand.** HM items 47762–47768 and 48134–48140, `1-B'Chof Hei B'Kislev (5716)` … `7-`, two copies of one 7-part class, `genre:maamar`, year 5716, no piece. The opening is spelled with letter names (Chof Hei = כ"ה, `בכ"ה בכסליו`), which the transliteration rule does not read. No list entry of 5716 opens `בכ"ה בכסליו` (the captured Toras Menachem 5716 first pages have none; Torah Ohr has `בכ"ה בכסליו יומי דחנוכה`, the Alter Rebbe's), so even a rule that read letter names would find nothing to match. To settle: the owner says which maamar it is (a Chanukah maamar of 5716 opening בכ"ה בכסליו, or one that cites it), and the 14 get that piece by an override.
4. **Bosi LeGani 5744 and 5745: in no list.** HM `Bosi LeGani (5744)` 16 recordings (47864–47871, 48065–48072; the first 8 also tagged 5716), `Bosi LeGani (5745)` 9 (48860–48868); no piece. The lists in the repo stop short: chabadlibrary Toras Menachem ends at 5733, and Melukat has no באתי לגני of these years. To settle: a list of the Rebbe's maamarim of 5734–5752 (Toras Menachem `התוועדויות` volumes, or chabad.org's Sefer HaMaamarim 5744/5745 pages), or an owner decision to mint `piece:rebbe:5744:באתי_לגני` and `5745` from the titles.
5. **Torah Ohr / Likkutei Torah: 114 of 291 pieces have no place in the book.** **[V]** 177 of 291 pieces of the two works have `ext_ord`. The rest match no chabad.org leaf uniquely: usually a ביאור, or a second maamar with the same opening in one parsha. To settle: chabadlibrary's Likkutei Torah and Torah Ohr column pages (about 1,700 requests at 2.5 s, about 70 minutes) would give each maamar's first words and its column, enough to tell the two apart. Needs the owner's approval of the capture.
6. **194 `hemshech_source_diff` review rows await the owner's edits to `vocab/hemshechim.json`.** **[V]** 194 rows in `review/` (18 entries that differ from the Kehot מפתח, 19 Samach-Vav and 54 Ayin-Beis מפתח rows we lack, 103 chabadlibrary Ayin-Beis differences; [external-sources.md](external-sources.md) "Hemshech lists"). The pipeline does not edit the owner's list. To settle: the owner edits hemshechim.json; a rebuild refiles the pieces with no code change.

## Effect on the sites

The sites read `piece_sid` and the subjects as before. `sites/packages/data` takes the three new `piece_method` values and maps a teacher file's `u_piece` through `pieces/` `alias_sids` (8 gurari/baras sids now land on the canonical piece; 5 of them, 67 rows, had a piece page of their own before, e.g. gurari's `piece:rashab:5666:יום_טוב_של` 27 rows → `piece:hemshech_samach_vav:0:יוט_של_רה`). The reb-yoel Derech Mitzvosecha section pages group by series instead of by the series-label pieces that no longer exist. `check:consumable`: 216 failures against 215 before; the archive `page-slice` R1 cell rises 46 → 49 because two speaker-by-work pages now group by maamar with series subheadings (R. Leibel Altein, Hemshech Samach-Vav: 20 maamarim instead of 2 years; R. Yosef Yitzchok Ofen, Torah Or, twice: `מי כה` now 5 recordings in 3 series). That is a layout weight on a better split, left for the site owners.
