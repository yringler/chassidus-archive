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
| Reb Chaim Shalom Deutch (58) | 966.9 | 966.9 | 0 | 1,555 |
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
