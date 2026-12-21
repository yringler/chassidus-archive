# Pairing duplicates (data gap 10)

The speaker mini-sites (2026-12-14) found recordings counted twice: Reb Meilich Zwiebel's otzer copies of his HM classes at tier B/C, Reb Leibel Altein's otzer classes cut into more files than his HM classes, Reb Fishel Oster's second HM uploads, one Gopin pair inside a tier-A mirror, and a Baruch Wilhelm file that is byte-identical to another ([integration-todo.md](../../sites/docs/integration-todo.md) row 10). This page says why each stayed unpaired, the rules added, what they pair, and what is left. The rules are in `scripts/pairing.py` (tests: `python3 -I scripts/test_pairing.py`); `clusters.py` and `class_matches.py` call them. The anchors are in `scripts/verify.py` (`GAP10_*`).

The sites count a recording once when it is a non-canonical member of a **tier-A** cluster (`sites/packages/data`, `speakers.json` `total`). So a pair counts as a duplicate only at tier A, and tier A still means the same audio.

## Why they stayed unpaired

| Case | Why |
|---|---|
| Reb Meilich (speaker 77) | No byte evidence: otzer and HM never share an MD5 (different encodes; the same byte size across the sites is a coincidence, 196 hits, almost all different lengths). The score rule wants HM 1.5–4.5 s longer than otzer, the class alignment the same. His otzer copies (encoded by a third party, ID3 "Leuvdechu b'emas") run from 3 s shorter to 15 s longer than HM (tags and trims), and many 20–140 s longer. So the best duration candidate was usually another class of the same length (`J` 0, wrong part), and the right one was B or out of the window |
| Reb Leibel (9) | otzer cut a tape-side recording into a long and a short file (Nar Chanukah: 17 otzer files, 9 HM). No single otzer file has the length of an HM file; the HM file is the sum of two |
| Reb Fishel (60) | HM holds 36 of his shiurim twice, uploaded with differently formatted file names (`..._5785_to177-d` and `... - 5785 - TO177-D`) and lengths 3–4 s apart. `hm_near` wants the same file name and lengths within 1 s; 11 more with identical names were `hm_near`, tier B, which the sites do not count |
| Gopin 6053 / 1007755 | Both otzer copies (1007755, 1011250) were tier A to 6053, but the two otzer files also had an `otzer_near` edge (B). A cluster took its weakest edge's tier, so the cluster was B and the sites ignored it. Same for Ofen 6172 / 1005936 / 1010999 |
| Baruch Wilhelm 1013273 | otzer's Vayeshev part 2 file is byte-identical to Vayishlach part 2 (1013259), so `otzer_same_md5` merged them: the right audio match, but it said Vayeshev part 2 is Vayishlach part 2. A wrong file at the source |

## Rules

| Method | Where | Tier | Rule |
|---|---|---|---|
| cluster tier | clusters | — | An edge whose ends are already joined by stronger edges (applied first) joins nothing and no longer lowers the cluster's tier; its kind still goes in `method` |
| `hm_same_name` | clusters (edge kind and cluster `kind`) | A | Two HM items of one author whose file names have the same words in any order (case, separators, punctuation ignored), with a recording code (1–4 letters then 2–4 digits: TO177, LT240, mr478; not page/part/volume numbers), lengths within 5 s, bytes and URL different. It replaces the pair's `hm_near` edge |
| md5 conflict | clusters → flags | — | Two otzer files with one MD5 whose titles name different maamarim (the words after ד"ה differ, neither a prefix of the other) are not joined; flag `otzer_same_bytes_different_title` (B) |
| `part_sum` | class_matches (`matches.method`, `class_matches.method`, edge kind `part_sum`) | A | An otzer class not accepted by the alignment: runs of 1–3 consecutive files (in `part_ids` order, or in title part order when that aligns more) align in order to one HM category of the speaker, each run's summed length within hm − sum ∈ [1.5, 4.5] s (the single-file offset), at least 3 runs, at least one of 2+ files, and a run that agrees on chapter or opening words (`xref.dibur_match`), or a mean J ≥ 0.8. Each file of a run is matched to the run's HM item; `dd` is the run's sum − hm. Two or more tier-A files of one class on one HM item make `part_sum` edges, so the cluster's `method` says it; the sites get `Cluster.parts` |
| `title_part` | class_matches | A | One otzer file and one HM item of its speaker agree on everything the titles state: opening words (`dibur_match`; for a title with no ד"ה, all of at least 2 content words in the HM title or path), part number (both state one, equal), chapters not contradicted, year when both state one; hm − otzer ∈ [−15, +6.5] s. The HM item is the only such candidate within that window, no tier-A file of another recording claims it, and the class has one timed file or at least 2 of its files (this rule or tier A) in one HM category |
| `title_part_edit` | class_matches | **B** | The same title test with the otzer file longer by more than 15 s and at most 6% (and no candidate within 15 s). Most likely the same lecture edited differently, possibly a different recording: not the same audio by any measure the data has. Out of clusters, not counted as a duplicate, until a person confirms it |
| `hm_credit_offset` (2026-12-18) | class_matches | A | An otzer file that credits HM, below A by the score: of its candidates with otzer − HM in [−4.5, −1.5] s, the only one whose facets or opening words agree, numbers not contradicted, its class supporting it, no other claimant. Section below |
| `hm_long_offset` (2026-12-21) | class_matches | A | An otzer file below A whose titles agree with one HM recording of its speaker (title_part's title test) that is 9.5–14.5 s longer, no other recording agreeing in the whole search window, its class supporting it, no other claimant. Section below |
| `event_parts` (2026-12-21) | chasidut and ytchassidus `archive_ids` (`same_as_method`) | A | One farbrengen in parts in one source and whole, or cut differently, in another: the same speaker, day and class year, and the two sums of lengths within 5%. Section below |

Every rule skips tier-A rows and override rows. `part_sum` runs before `title_part`, both after the multi-hit hold. A `part_sum` class is one claimant in `matches.multi_hit`.

**Why the source cannot say it directly.** Neither site links its copy to the other's, the files differ in bytes, and the length offset between them varies by uploader. The only evidence is lengths, titles and order, so each rule is a pipeline derivation with its method recorded in `matches.method`, `class_matches.method` and `clusters.method`.

## Counts

| | Before | After |
|---|---|---|
| matches tier A | 2,080 | 2,344 (title_part 194, part_sum 63, hand 10) |
| matches tier B | 640 | 649 (title_part_edit 150 lifted out of B/C/X and no_candidate) |
| cross_site clusters | 2,069 | 2,300 (40 with `part_sum`) |
| hm_near pairs / clusters | 17 / 15 | 6 / 4 |
| hm_same_name pairs / clusters | — | 47 / 45 (all Reb Fishel; 11 were hm_near) |
| otzer_same_md5 groups | 6 | 5 (1013259 / 1013273 flagged instead) |
| clusters tier A | — | 3,447 |
| class_matches accepted (tier A) | — | 403 |

By speaker (files, hours of the otzer files paired):

| Speaker | title_part | part_sum | title_part_edit (B) |
|---|---|---|---|
| Reb Yoel Kahn (8) | 109, 60.3 h | — | 42, 39.2 h |
| Reb Meilich Zwiebel (77) | 69, 37.2 h | — | 98, 59.2 h |
| Reb Leibel Altein (9) | 2, 1.9 h | 51, 26.8 h (+10 by hand, 6.0 h) | 1, 1.0 h |
| Reb Michoel Golomb (26) | 2, 1.9 h | 12, 7.3 h | 4, 3.9 h |
| R' Yaakov Landau (80) | 11, 3.8 h | — | — |
| Gopin (40) | 1, 1.0 h | — | 3, 4.5 h |

Counted hours (`total.hours` in the data build's `speakers.json`, canonical non-duplicate rows), every speaker over 250 h plus the others that changed, before and after this pass:

| Speaker (id) | Before | After | Change | Recordings |
|---|---|---|---|---|
| Reb Yoel Kahn (8) | 3,442.5 | 3,382.2 | −60.3 | 4,787 → 4,678 |
| The Rebbe (87) | 2,363.0 | 2,363.0 | 0 | 5,636 |
| Reb Chaim Shalom Deitch (58) | 966.9 | 966.9 | 0 | 1,555 |
| Reb Zalman Gopin (40) | 731.6 | 728.4 | −3.2 | 927 → 924 |
| Reb Yosef Yitzchok Ofen (36) | 680.7 | 679.2 | −1.5 | 711 → 709 |
| Reb Leibel Altein (9) | 595.8 | 562.7 | −33.1 | 825 → 764 |
| Reb Moshe Eliyohu Gourarie (73) | 517.7 | 517.7 | 0 | 701 |
| Reb Elazar Nisan Rubin (99) | 501.2 | 501.2 | 0 | 1,018 |
| Reb Mendel Wechter (82) | 444.2 | 444.2 | 0 | 820 |
| Reb Shlomo Kaplan (59) | 417.6 | 417.6 | 0 | 420 |
| Reb Fishel Oster (60) | 396.3 | 364.9 | −31.4 | 587 → 541 |
| Reb Leima Wilhelm (13) | 365.8 | 365.8 | 0 | 378 |
| Reb Yossi Jacobson (23) | 345.2 | 345.2 | 0 | 437 |
| Rabbi Baruch Wilhelm (1587) | 344.1 | 344.4 | +0.3 | 715 → 716 (1013273 no longer merged) |
| Reb Shloime Schwartzberg (214) | 324.0 | 324.0 | 0 | 1,017 |
| Reb Meilich Zwiebel (77) | 319.4 | 282.1 | −37.3 | 572 → 503 |
| Reb Asher Farkash (85) | 309.4 | 309.4 | 0 | 531 |
| Reb Zushe Alperovitz (27) | 284.5 | 284.5 | 0 | 275 |
| Reb Michoel Golomb (26) | 150.9 | 142.0 | −8.9 | 211 → 198 |
| R' Yaakov Landau (80) | 16.1 | 12.3 | −3.8 | 43 → 32 |

No speaker crosses 250 h. Reb Meilich stays above it at 282.1 h; confirming his 98 tier-B `title_part_edit` pairs would take off about 59 h more.

Hand decisions (`data/overrides/matches.json`, `by` "team 6 (gap 10), checked by hand"): Reb Leibel's Etz HaChaim, otzer class 1944 against HM 30666, 10 files. The `part_sum` runs fit (1+2 = HM 1244 at 3.6 s, 5+6 = 1246 at 3.4 s, 25+26 = 1257 at 3.8 s, and four single files 3.0–3.5 s), but the rule's title test misses it: otzer says קונטרס עץ החיים, HM קונטרס עץ חיים, so J is 0.5.

## Examples

Right (a hand-checked sample of 20 new pairs, drawn with seed 10, all right on titles, part numbers, file names and lengths; no audio was played):
- title_part: otzer 1005756 ושבתה הארץ חלק ג' (1,926 s) = HM 5367 `03-veshavsa_haaretz_..._rsb076_part_3` (1,924 s); 1002082 אני לדודי תשכ"ו חלק ד' (2,063 s) = HM 1783 `..._mr034_part_4` (2,052 s); 1006245 Tanya ch. 8 part 1 (910 s) = HM 6253 (915 s, R' Yaakov Landau).
- part_sum: otzer 1001907 + 1001908 (2,666.7 + 1,021.3 s) = HM 837 והר סיני - 2 (3,691 s); 1001677 + 1001678 (2,819.5 + 286.8 s) = HM 1303 קול דודי - 5 (3,110 s); 1002001 + 1002002 = HM 802 לולב וערבה - 3 (3,479 s, Golomb).
- hm_same_name: 20148 / 47639 `17-yisro_moshe_yidaber_..._to189` (2,569 / 2,572 s); 25681 / 47685 `..._lt264`.
- Cluster tier: 6053 / 1007755 / 1011250 and 6172 / 1005936 / 1010999 are tier A.

Wrong or doubtful:
- Without the opening-words requirement `part_sum` paired otzer class 3877 (קונטרס העבודה פרק ב') with HM Kuntres UMaayan maamar 11 (4488 …): lengths fit, J 0.5 on the word קונטרס, and the languages conflicted. The rule now wants opening words, a chapter or J ≥ 0.8; 3877 is a `verify.py` anchor that must not be A.
- `title_part` allows otzer 15 s longer. Reb Meilich's otzer copies of one class run from 3 s shorter to 140 s longer than HM, so the line at 15 s is a convention: inside it the audio is at least 99% the same; outside it (`title_part_edit`) it is not shown to be.
- Reb Fishel 20023 / 47616 (TO181, "page 23a" / "page 23b", 3 s apart) is very likely one upload, but its file names differ in one word, so it is not paired.

## Left open

- **title_part_edit, 150 files at tier B** (Reb Meilich 98, 59.2 h; Reb Yoel Kahn 42, 39.2 h). If a person confirms them as the same recordings (listening to a few, then `matches.json` `class:<id>` or `file:<id>` decisions), Reb Meilich's counted hours fall by about another 59 h, below 250.
- Reb Leibel's other half-part classes whose cuts overlap by 10–20 s (otzer's halves sum to more than the HM file: Nar Chanukah parts 5–14, Kol Dodi parts 9–10), and the remaining Etz HaChaim files: about 20 h.
- Reb Meilich's remaining B/C rows are mostly duration coincidences with other classes (J 0, wrong part); they stay as the score left them.
- Baruch Wilhelm 1013273 keeps its row unclustered and flagged; the source has to replace the file.

## hm_credit_offset: HM-credited otzer copies (2026-12-18)

Found while judging Reb Shalom Charitonov (speaker 25) for a mini-site ([../../sites/docs/minisites/speaker-review.md](../../sites/docs/minisites/speaker-review.md)): 73 of his 99 otzer files credit HM in their ID3 tags or class courtesy (`matches.hm_credit`), are 3 s shorter than one of his HM items, and still sat at tier B (`hm_credit_only` 53, `score` 20), so the sites counted them twice. The score keeps them below A because his otzer titles (Yiddish, `א חסידיש'ער געדאנק אויפן פרשה – פרשת שלח – בענין …`) share few words with HM's English file names, so J is 0–0.4, and the speaker's other HM items of about the same length make the lead small.

**The rule** (`pairing.hm_credit_offset`, after `title_part`; method `hm_credit_offset`, tier A). An otzer file that credits HM, is below A by the score (`score` or `hm_credit_only`; never an override, a `multi_hit` hold, a `rejected_by_seq` file or a `title_part_edit` pair), whose speaker has HM authors and whose class no alignment accepted. Of its candidates (the speaker's HM items, one per within-site cluster, as `matches` found them) take those with `dd` = otzer − HM in **[−4.5, −1.5] s**. Among them, the pick is the **only one whose facets agree** with the otzer class's (the same parsha, section, day or a piece's opening words: `subjects.otzer_facets` / `item_facets`, or `xref.dibur_match`), and whose chapter and part numbers do not contradict the title. A candidate whose facets contradict (a different work, section, parsha, date or year) never agrees; one that agrees but whose part number differs still counts as a rival, because otzer and HM number parts differently and the right item must not drop out to leave a wrong one alone. Then, as for `title_part`: the pick's class supports it (a class of one timed file, or 2 of the class's files, picks or tier A, in one HM category), no tier-A file of another recording claims the HM item, and no two such files pick it.

**Why the window.** Every tier-A pair confirmed by the class alignment (`seq`, 1,760) has dd in [−4, −2]: −3 on 1,152 (to 0.25 s), −2 on 264, −4 on 7, the rest in between (HM's durations are whole seconds). The window is otzer's strict window, `class_matches.STRICT`.

**Why it needs agreeing facets.** A first version took a lone candidate in the window without them. Its shifted-window control (the same rule over [−7.5, −4.5] and [−1.5, +1.5] s, where the true copy is not) still found 21–28 chance pairs per window, and the audio check below found one of them in the real window (6318, a 12 Sivan shiur paired with a Lag BaOmer one). Of the lone picks only one lacked agreeing facets, and it was wrong too (8943, a Haazinu shiur paired with a Chanuka maamar of the same length). Requiring agreement costs nothing measurable and takes the control down to chance level.

**Evidence** (`python3 -I` over the build before the rule; the counting scripts were throwaway):

| Check | Result |
|---|---|
| Promotions, window [−4.5, −1.5] | 228 files of 316 eligible |
| Control: the same rule with the window shifted (3 s wide) | [−7.5, −4.5]: 2, [−6.5, −3.5]: 3, [−1.5, +1.5]: 1 (and [−2.5, +0.5]: 32, but that window holds the −2 s copies). About 1% of 228 |
| Confirmed pairs: the rule run on the 778 HM-credited files already tier A by `seq`, `part_sum`, `title_part` or a hand override, ignoring their tier | picks the same HM recording 536 times, a different one 0 times, none 242 |
| Audio, by `chasidut/scripts/audio_check.py`'s envelope method (`hm_profile`: start, middle and end windows of the otzer file against HM ±, second-best window score; same ≥ 0.7, different < 0.4) on 30 random promoted pairs (seeds 20261218 and 20261219) | 27 same (0.71–0.95), 3 unclear (0.53–0.61) with the same-copy offset signature (HM 3.8 s ahead at the start, 3.5 s at the middle, 3.2 s at the end: HM's spoken intro, and a slightly different trim), 0 different. 8 control-window pairs as decoys: all different (0.19–0.24, offsets scattered). 2 of the first sample are no longer promoted: 6318 (different, above) and 9091 (same; it lost its pick when its lone candidate's facets did not agree) |
| Two old `verify.py` anchors | 1006683 → HM 2839 and 1006684 → HM 2853 were listed as "must not be tier A". Both are same by audio (0.95, 0.90). 1006684's old best candidate, 2813, was wrong; the rule picks 2853. They moved from `NOT_A` to `CREDIT_A` |

The audio fragments were fetched by HTTP Range requests (0.5 s apart per host) into a scratch folder and deleted.

**Promoted, by speaker** (files, hours of the otzer files):

| Speaker | Files | Hours |
|---|---|---|
| Reb Yoel Kahn (8) | 116 | 36.3 |
| Reb Shalom Charitonov (25) | 68 | 30.5 |
| Reb Leibel Altein (9) | 41 | 17.4 |
| Reb Shmuel Heber (11) | 1 | 1.1 |
| Reb Nachman Schapiro (17) | 1 | 0.8 |
| Reb Zushe Wilhelm (56) | 1 | 0.8 |
| **All** | **228** | **86.9** |

Most are the otzer series `א חסידיש'ער געדאנק אויפן פרשה` (HM's `ph…-t` parsha thoughts), Pirkei Avos mishnayos, and single-file shiurim on a day (Purim, Menachem Av, Yud Beis Tamuz, Yom Kippur).

Counted hours after this pass and the attribution fixes of [speakers.md](speakers.md) (`total.hours`, sites data build; before → after): Reb Yoel Kahn 3,779.4 → 3,743.1, Reb Leibel Altein 579.5 → 562.1, Reb Shlomo Kaplan 542.3 → 548.7 (+6.4 h, the 10 items of the Zos Chukas series), **Reb Shalom Charitonov 256.7 → 219.9** (−30.5 h by this rule, −6.4 h by the attribution fix: now under 250), Reb Nachman Schapiro 86.4 → 85.6, Reb Shmuel Heber 18.4 → 17.3, Reb Zushe Wilhelm 1.7 → 0.8. No one else changes; no one else crosses 250 h.

**Left.** 56 credited files stay `hm_credit_only` at B and 29 `score` at B: several candidates agree, none does, or the class does not support the pick. `matches_hm_credit_offset_files` in `summary.json` counts the rule's pairs. Tests: `test_pairing.py` `CreditOffset`; anchors: `verify.py` `CREDIT_A`, `CREDIT_NOT_A`.

## hm_long_offset: HM copies about 12 s longer (2026-12-21)

Found on the Reb Noson Gurary mini-site ([../../sites/docs/minisites/reb-noson.md](../../sites/docs/minisites/reb-noson.md), data gap 2): otzer 1009312–1009314, Tanya chapter 1 parts 2–4, are 11–12 s shorter than HM 5959–5961, while part 1 (1009311 / 5958, 3 s) was already clustered. The owner (2026-12-21): "yeah, same". Some uploaders' HM files run about 12 s longer than otzer's copy, outside every window the rules above use (title_part allows HM at most 6.5 s longer).

**The rule** (`pairing.hm_long_offset`, after `hm_credit_offset`; method `hm_long_offset`, tier A). An otzer file below A (not an override, a `multi_hit` hold or a `title_part_edit` pair), whose class no alignment accepted, of a speaker with HM authors. Its titles must agree with an HM recording of the speaker by title_part's test without the lengths (`pairing.titles_agree`: the maamar's opening words or every content word, the same part number, chapters not contradicted, the same year when both state one). That recording must be HM **9.5–14.5 s longer** (`LONG_WINDOW`, 12 s ± 2.5), and no other recording of the speaker may agree anywhere from title_part_edit's floor (otzer up to 6% longer) to the top of the band, so a file with a nearer or a farther agreeing copy gets nothing. Then, as for `hm_credit_offset`: the class supports the pick (one timed file, or two of its files in one HM category), no tier-A file of another recording claims the HM recording, and no two files pick it.

**Why the band.** Over every otzer file below A, the title-agreeing HM candidates by hm − otzer (whole seconds; `python3 -I` over the build before the rule, a throwaway script): 0–4 per second from −40 to +40 s, and a peak of 13 at +11 to +14 s (11: 1, 12: 5, 13: 5, 14: 2), two courses: Reb Noson's Tanya chapter 1 and Reb Zalman Gopin's חייב אינש (Torah Or, Megillas Esther, otzer class 7498 / HM 6528–6537, +12 to +15 s).

**Control.** The same rule with the band moved, 5 s wide each: [14.5, 19.5], [19.5, 24.5], [24.5, 29.5], [29.5, 34.5] and [−24.5, −19.5] pair nothing; [−29.5, −24.5] pairs 1 (Reb Meilich's ויולך part 2, otzer 25 s longer, his usual edit); [4.5, 9.5] pairs 4, all R' Yaakov Landau's Tanya classes at +5 to +7 s (listed below, not adopted). The title test and the uniqueness do the work; the band only says which offset the owner accepted.

**Counts.** 12 files, 8.3 h of otzer audio (`matches_hm_long_offset_files` in `summary.json`; `verify.py` anchors `LONG_A`, `LONG_NOT_A`; tests `test_pairing.py` `LongPick`):

| Speaker | Files | Hours | Pairs |
|---|---|---|---|
| Reb Zalman Gopin (40) | 9 | 5.1 | חייב אינש parts 2–10: otzer 1007499–1007507 = HM 6529–6537, +12 to +14 s |
| Reb Noson Gurary (47) | 3 | 3.1 | Tanya ch. 1 parts 2–4: 1009312 = 5959 (+12), 1009313 = 5960 (+11), 1009314 = 5961 (+12) |

**Right** (by titles, part numbers and lengths; no audio was played): all 12 name the same maamar or chapter and the same part as their HM item, in order, at one steady offset per course.

**Not taken, for the owner:**
- Reb Gopin's חייב אינש part 1 (otzer 1007498 / HM 6528) is +15.0 s, just outside the band; its 9 siblings are paired.
- Reb Yoel Kahn's Shaar HaYichud ch. 8 part 1 (1004863 / HM 712, +14 s) agrees with another of his recordings in the search window too, so it is ambiguous.
- R' Yaakov Landau's Tanya (1006229 / 6238, 1006237 / 6246, 1006255 / 6263 at +7 s; 1006230 / 6239 at +5 s): the same titles at an offset between title_part's and this band. Probably the same recordings; a wider band, or the owner's word, would pair them.

## event_parts: one evening in parts and whole (2026-12-21)

Found on the Reb Noson Gurary mini-site (data gap 1): six farbrengens are on HM in parts and again on chasidut.net or YouTube whole, or cut into different parts, and were counted twice. No item-to-item rule finds these, because no single part is as long as the whole. The owner (2026-12-21; [INGESTING.md](../../INGESTING.md) §2): "if the event dates and titles and length is the same - I'd say it's a no brainer", for every speaker.

**The rule** (`pairing.event_pairs`, called by `../../chasidut/scripts/archive_ids.py` and `../../ytchassidus/scripts/archive_ids.py`; not a unified stage, because no farbrengen is in parts on one of otzer and HM and whole on the other: the survey found none).
- **The event** (`pairing.event_keys`): the speaker, the day (`cal:MM-DD`, read from the title or HM's category title by each pipeline's rules) and the class year (`taught_year`; unified `recording_dates` for otzer and HM). The title and the occasion are the same fact here: a farbrengen's title names its occasion and year, and that is where the day and year come from. A row with two days (12–13 Tammuz; y-47r, 18 Elul and Rosh Hashana) is in both events.
- **The rows**: farbrengens only (`genre:farbrengen`; dated classes never share a day across sources: 0 groups). Copies are the lower source's rows (chasidut.net below otzer and HM; YouTube below all three) that the sites count and that are not yet a tier-A copy. Targets are the higher source's counted rows (a unified cluster's canonical row; chasidut rows not a tier-A copy, not a stub, deleted, duplicate or lost) less those a tier-A copy of the copy's source already joins (directly, or a YouTube video through its chasidut item). One source at a time: HM, otzer, then (for YouTube) chasidut.net.
- **The test**: under one event the copies and the targets met there are one evening when their **sums of lengths are within 5% of the larger** (`EVENT_TOL`). Either side may be one row or several (1:1 included: one part against one part of the same event and length).
- **Guards**: a row met under two events with different company is ambiguous, and none of its groups is taken; a group holding a pair an audio check found different is not taken (chasidut `hm_pass` verdict `different`, `overrides/duplicates.json` `checked_different`, a YouTube `audio_pass` candidate scoring below 0.4); a YouTube video that fits evenings in two sources (which are therefore not one recording) is left, review kind `event_parts_ambiguous`.
- **The join**: each copy row becomes a tier-A copy of the target its span overlaps most (both sides laid end to end in part order and scaled to one total: `pairing.assign_parts`), so the sites cluster it as they cluster any tier-A copy (`chasidut_match`, `ytchassidus_match`) and count the evening once, as the target source's rows. Every part of the evening is listed: chasidut `same_as_rids`, YouTube `same_as_ids` (new column). Method `event_parts`; review kind `event_parts` gives both sums and the difference.

**Why 5%.** Copies of one evening that an audio check confirmed differ in total length by 0.1% to 3% when both cover the whole evening (R' Kaplan's Chof Av 5775, Chanukah 5779, Tes-Yud Kislev 5781; Gopin's 2 Iyar 5773: `../../chasidut/docs/archive-ingest.md` "Audio checks"), and the owner's own examples run to 4.1% (24 Teves 5781). A shifted-year control (the same comparison with the copy's year moved by ±1, ±2, +3: 284 comparisons of different evenings of one speaker and occasion) passes 2.5% of them at 1%, 3.5% at 2% and at 3%, 8.1% at 5%. Over the real events, 25 of 139 comparisons pass at 1%, 42 at 3% and 58 at 5% (before the guards). Most of a group's evidence is the event; the length guards against one copy lacking a part, or a second farbrengen the same day.

**Counts** (`archive_ids.json` `event_parts` in each project):

| Copies | Targets | Groups | Rows | Hours de-duplicated | Shapes (copies:targets) | Largest difference |
|---|---|---|---|---|---|---|
| chasidut.net | HM | 23 | 31 | 60.1 | 1:2 7, 1:3 6, 1:4 2, 2:2 2, 2:3 5, 2:4 1 | 528 s (4.9%) |
| YouTube | HM 14, chasidut.net 13 | 27 | 31 | 70.8 | 1:1 12, 1:2 6, 1:3 6, 1:4 1, 2:2 1, 4:4 1 | 491 s (4.1%) |

Both together, with `hm_long_offset`, take 139.2 h off the speakers' counted totals (sites data build, `speakers.json` `total.hours`). Every speaker that changed:

| Speaker (id) | Before | After | Change | Recordings |
|---|---|---|---|---|
| Reb Yoel Kahn (8) | 3,994.2 | 3,972.3 | −21.9 | 5,252 → 5,238 |
| Reb Noson Gurary (47) | 262.8 | 246.6 | −16.2 | 281 → 271 |
| Reb Yosef Yitzchok Gurary (33) | 146.3 | 133.5 | −12.8 | 80 → 72 |
| Reb Nachman Schapiro (17) | 206.8 | 198.8 | −8.0 | 209 → 207 |
| Reb Pinye Korf (41) | 52.8 | 45.6 | −7.2 | 44 → 41 |
| Reb Avrohom Man (39) | 49.9 | 43.2 | −6.7 | 27 → 25 |
| Reb Yitzchok Goldberg (120) | 62.7 | 57.1 | −5.6 | 30 → 28 |
| Reb Zalman Gopin (40) | 1,231.5 | 1,226.4 | −5.1 | 1,288 → 1,279 |
| Reb Yechezkel Sofer (28) | 252.9 | 248.3 | −4.6 | 286 → 285 |
| Reb Chaim Shalom Deitch (58) | 4,849.0 | 4,844.8 | −4.2 | 8,712 → 8,710 |
| Reb Yosef Yitzchok Ofen (36) | 775.3 | 771.4 | −3.9 | 779 → 778 |
| Reb Yakov Moshe Wallberg (44) | 245.1 | 241.6 | −3.5 | 177 → 176 |
| Reb Yossi Jacobson (23) | 686.1 | 682.8 | −3.3 | 711 → 710 |
| Reb Yisroel Friedman (10) | 131.4 | 128.2 | −3.2 | 117 → 116 |
| Reb Ezra Shochat (52) | 42.7 | 39.6 | −3.1 | 37 → 35 |
| Reb Leibel Schapiro (12) | 167.4 | 164.4 | −3.0 | 446 → 444 |
| Reb Aaron Eliezer Ceitlin (106) | 11.7 | 8.7 | −3.0 | 10 → 9 |
| Reb Shlomo Kaplan (59) | 637.7 | 635.0 | −2.7 | 605 → 604 |
| Reb Shneur Zalman Wilschanski (182) | 6.7 | 4.0 | −2.7 | 5 → 4 |
| Reb Chaim Shaul Brook (105) | 13.0 | 10.5 | −2.5 | 12 → 11 |
| Reb Eliyahu Landau (141) | 50.8 | 48.4 | −2.4 | 36 → 35 |
| Reb Meilich Zwiebel (77) | 305.5 | 303.1 | −2.4 | 519 → 518 |
| Reb Aba Paltiel (48) | 9.0 | 6.8 | −2.2 | 9 → 8 |
| Reb Tzvi Wilhelm (180) | 5.0 | 2.8 | −2.2 | 5 → 4 |
| Reb Zushe Alperovitz (27) | 416.4 | 414.3 | −2.1 | 354 → 353 |
| Reb Nisan Mangel (53) | 15.9 | 14.2 | −1.7 | 12 → 11 |
| Reb Shalom Charitonov (25) | 287.3 | 285.8 | −1.5 | 366 → 365 |
| Reb Tzvi Grunblatt (125) | 18.6 | 17.5 | −1.1 | 14 → 13 |
| Reb Leibel Altein (9) | 670.0 | 669.6 | −0.4 | 1,619 → 1,618 |

No speaker crosses the 300-hour mini-site line (Reb Meilich stays above it at 303.1 h). **Reb Noson Gurary goes from 262.8 to 246.6 h**: 3.1 h by `hm_long_offset` and 13.1 h by `event_parts`, five of the six evenings the mini-site listed. The sixth, Lag BaOmer 5777, does not pass (below), which is why the total is not the 244 h the mini-site estimated.

**Right** (titles, days, years and lengths; no audio was played):
- Reb Noson: 19 Kislev 5776, chasidut parts 1–2 (c-6z2, c-6z5: 8,905 s) = HM #2–#3 (13011, 13012: 8,915 s), cut at a different point; part 3 (c-6z6 = HM 13013) was already paired by audio. 18 Elul 5777, c-8n9 (8,847 s) = HM 12333–12335 (8,873 s, +26 s). 18 Elul 5781, y-47r (7,820 s) = HM 12314–12315 (7,935 s, +115 s). 1 Elul 5774, c-5n3 + c-5mk (9,864 s) = HM 12299–12301 (10,214 s, +350 s, 3.4%). 24 Teves 5781, y-2eu (11,616 s) = HM 13355–13357 (12,107 s, +491 s, 4.1%).
- Reb Yosef Yitzchok Gurary's 3 Tammuz 5777, four YouTube parts (y-jj … y-jm) = four chasidut parts, each 1 s apart; the audio pass never compared them.
- Reb Yoel Kahn's Yud Shvat 5771, y-6ej (12,697 s) = HM 13467–13469 (12,756 s); Chanukah 5771, y-38y = HM 13288–13289 (+7 s).
- Reb Pinye Korf's 12–13 Tammuz 5773 and 5778: y-2r2 and c-9db each = HM's two parts, 1.0% and 1.1% apart.

**Wrong or doubtful:**
- The audio guard blocked two groups that the lengths alone would have taken: Reb Yoel Kahn's Lag BaOmer 5773 (chasidut c-4az + c-4b0 against HM 12056–12057, 4.1%: c-4b0 was compared with both HM parts, of nearly its length, and found different) and R' Nachman Yosef Twersky's 24 Teves 5776 (c-72a + c-74p against HM 13368–13370, 3.8%). So one speaker can have two different recordings of one occasion and year: the event is strong evidence, not proof.
- The same Lag BaOmer 5773: the YouTube video y-3xb fits both HM's parts (+118 s) and chasidut's (−250 s), which the audio says differ, so it is left (`event_parts_ambiguous`).
- The 1:1 pairs (12, all YouTube against chasidut.net or HM) are the owner's rule with one part on each side. Six are within 0.6% (1–54 s: copies the audio pass did not compare); six differ by 0.9–3.2% (y-fl, y-ms, y-vd, y-36t, y-lb, y-1wa) and rest on the event and title alone. If the owner meant the rule for parts against a whole only, these 12 (31.0 h) are the ones to drop.
- The test reads lengths, so a copy that lacks a part, or holds an extra one, stays out even when it is the same evening (Kaplan's c-a3z holds 1,871 s more than HM's parts by audio).

**Not taken, for the owner:**
- Lag BaOmer 5777, Reb Noson: c-89l (7,780 s) against HM 12029–12031 (11,763 s): 34% apart. HM #1 + #2 (7,937 s) is 2% from it, so the chasidut copy may be the first two parts only: an audio check would say.
- Yud-Beis Tammuz 5781, Reb Yosef Klyne (66): HM 12259–12263 (5 parts, 15,417 s) against y-433 + y-434 (2 parts, 13,773 s): 10.7% apart. A candidate for an audio check.
- 19 more groups between 5% and 10% (the nearest: Reb Yoel Kahn's 24 Teves 5775, chasidut 2 parts against HM 3, 5.04%; R' Shlomo Zarchi's 12–13 Tammuz 5775, 5.1%; R' Avraham Sternberg's 20 Cheshvan 5782, 5.4%; Reb Shalom Charitonov's 6 Tishrei 5781, 5.4%). A wider tolerance would take them; at 10% the shifted control passes about 1 in 7 different evenings (37 of 240, measured on the data after this rule).
- Within one source (one evening uploaded both whole and in parts on chasidut.net, or on YouTube) is not looked at.

Tests: `test_pairing.py` `EventParts` (the Reb Noson examples, the tolerance's edge, other speaker, day or year, two days, one group under two keys, ambiguity, the audio guard, part order).
