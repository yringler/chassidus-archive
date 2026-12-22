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
| `hm_long_offset` (2026-12-21) | class_matches | A | An otzer file below A whose titles agree with one HM recording of its speaker (title_part's title test) that is 4.5–15.5 s longer, no other recording agreeing in the whole search window, its class supporting it, no other claimant. Section below |
| `event_parts` (2026-12-21) | chasidut and ytchassidus `archive_ids` (`same_as_method`) | A | One farbrengen in parts in one source and whole, or cut differently, in another: the same speaker, day and class year, and the two sums of lengths within 5%. Section below |
| `event_audio` (2026-12-22) | chasidut `event_audio.py` verdicts, applied by `event_pairs` in chasidut and ytchassidus `archive_ids` | A | An event group whose audio, searched whole file against whole files, is the same recording, or whose copies' audio the other side contains; it comes before the lengths. A group the audio finds different is never paired. Section below |
| `event_audio_longer` (2026-12-22) | chasidut `event_audio.py` `longer`, applied by `event_pairs` in chasidut and ytchassidus `archive_ids` | A | The copy holds the whole of what it is the same as, and more: paired, and the copy is the main row of the cluster (`main_method`). "The longer version is the main one" below |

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

## hm_long_offset: HM copies 5–15 s longer (2026-12-21)

Found on the Reb Noson Gurary mini-site ([../../sites/docs/minisites/reb-noson.md](../../sites/docs/minisites/reb-noson.md), data gap 2): otzer 1009312–1009314, Tanya chapter 1 parts 2–4, are 11–12 s shorter than HM 5959–5961, while part 1 (1009311 / 5958, 3 s) was already clustered. The owner (2026-12-21): "yeah, same". Some uploaders' HM files run about 12 s longer than otzer's copy, outside every window the rules above use (title_part allows HM at most 6.5 s longer). The band was first 9.5–14.5 s; the same day the owner looked at the pairs just outside it (Gopin's חייב אינש part 1 at +15 s, R' Yaakov Landau's Tanya at +5 to +7 s, listed below) and said "outside of the 9.5 whatever second range, I would say pair them", so it is now **4.5–15.5 s**.

**The rule** (`pairing.hm_long_offset`, after `hm_credit_offset`; method `hm_long_offset`, tier A). An otzer file below A (not an override, a `multi_hit` hold or a `title_part_edit` pair), whose class no alignment accepted, of a speaker with HM authors. Its titles must agree with an HM recording of the speaker by title_part's test without the lengths (`pairing.titles_agree`: the maamar's opening words or every content word, the same part number, chapters not contradicted, the same year when both state one). That recording must be HM **4.5–15.5 s longer** (`LONG_WINDOW`), and no other recording of the speaker may agree anywhere from title_part_edit's floor (otzer up to 6% longer) to the top of the band, so a file with a nearer or a farther agreeing copy gets nothing. Then, as for `hm_credit_offset`: the class supports the pick (one timed file, or two of its files in one HM category), no tier-A file of another recording claims the HM recording, and no two files pick it.

**Why the band.** Over every otzer file below A, the title-agreeing HM candidates by hm − otzer (whole seconds; `python3 -I` over the build before the rule, a throwaway script): 0–4 per second from −40 to +40 s, and a peak of 13 at +11 to +14 s (11: 1, 12: 5, 13: 5, 14: 2), two courses: Reb Noson's Tanya chapter 1 and Reb Zalman Gopin's חייב אינש (Torah Or, Megillas Esther, otzer class 7498 / HM 6528–6537, +12 to +15 s). The band runs from just below Landau's +5 s to just above Gopin's +15 s, the offsets the owner named.

**Why widen rather than list the pairs by hand.** The owner's word covers the offsets next to the band, not five particular files, and a band with a control says what else it would take. The control with the wide band: the same rule with the band moved by its own width, 11 s each, pairs nothing in [26.5, 37.5] or [−37.5, −26.5]; 2 in [15.5, 26.5] (Reb Meilich's זאת חוקת תשכ"ט מסלול אחרת parts 2–3, otzer 1012801 / HM 5404 at +20 s and 1012802 / 5405 at +17 s, his edited versions) and 1 in [−26.5, −15.5] (his ויולך part 2, 1005740 / 5354, otzer 25 s longer). Inside [4.5, 15.5] it takes exactly the 12 pairs of the first band and the 5 the owner named, nothing else. So the rule finds about one chance pair per 11 s band away from the copies, and all three it found are one speaker's edited versions, 2–10 s past the band's ends. (With the first band, 5 s wide: [14.5, 19.5], [19.5, 24.5], [24.5, 29.5], [29.5, 34.5] and [−24.5, −19.5] paired nothing, [−29.5, −24.5] 1, [4.5, 9.5] 4, all Landau's.) The title test and the uniqueness do the work; the band only says which offset the owner accepted.

**Counts.** 17 files, 10.9 h of otzer audio (`matches_hm_long_offset_files` in `summary.json`; `verify.py` anchors `LONG_A`, `LONG_NOT_A`; tests `test_pairing.py` `LongPick`):

| Speaker | Files | Hours | Pairs |
|---|---|---|---|
| Reb Zalman Gopin (40) | 10 | 5.9 | חייב אינש parts 1–10: otzer 1007498–1007507 = HM 6528–6537, +12 to +15 s |
| Reb Noson Gurary (47) | 3 | 3.1 | Tanya ch. 1 parts 2–4: 1009312 = 5959 (+12), 1009313 = 5960 (+11), 1009314 = 5961 (+12) |
| R' Yaakov Landau (80) | 4 | 1.9 | Tanya: 1006229 = 6238 (ch. 1 part 1, +7), 1006230 = 6239 (ch. 1 part 2, +5), 1006237 = 6246 (ch. 4 part 2, +7), 1006255 = 6263 (ch. 32 part 1, +7) |

**Right** (by titles, part numbers and lengths; no audio was played): all 17 name the same maamar or chapter and the same part as their HM item, at one steady offset per course.

**Hours** (sites `speakers.json` `total.hours`, widening the band on the data of the event_parts rebuild): Reb Zalman Gopin 1,226.4 → 1,225.7 (1,279 → 1,278 recordings), R' Yaakov Landau 14.1 → 12.2 (33 → 29). No one else changes.

**Not taken:** Reb Yoel Kahn's Shaar HaYichud ch. 8 part 1 (1004863 / HM 712, +14 s) agrees with another of his recordings in the search window too, so it is ambiguous and stays unpaired (owner: unless the rule can tell which one it is; it cannot: `verify.py` `LONG_NOT_A`).

## event_parts: one evening in parts and whole (2026-12-21)

Found on the Reb Noson Gurary mini-site (data gap 1): six farbrengens are on HM in parts and again on chasidut.net or YouTube whole, or cut into different parts, and were counted twice. No item-to-item rule finds these, because no single part is as long as the whole. The owner (2026-12-21; [INGESTING.md](../../INGESTING.md) §2): "if the event dates and titles and length is the same - I'd say it's a no brainer", for every speaker.

**The rule** (`pairing.event_pairs`, called by `../../chasidut/scripts/archive_ids.py` and `../../ytchassidus/scripts/archive_ids.py`; not a unified stage, because no farbrengen is in parts on one of otzer and HM and whole on the other: the survey found none).
- **The event** (`pairing.event_keys`): the speaker, the day (`cal:MM-DD`, read from the title or HM's category title by each pipeline's rules) and the class year (`taught_year`; unified `recording_dates` for otzer and HM). The title and the occasion are the same fact here: a farbrengen's title names its occasion and year, and that is where the day and year come from. A row with two days (12–13 Tammuz; y-47r, 18 Elul and Rosh Hashana) is in both events.
- **The rows**: farbrengens only (`genre:farbrengen`; dated classes never share a day across sources: 0 groups). Copies are the lower source's rows (chasidut.net below otzer and HM; YouTube below all three) that the sites count and that are not yet a tier-A copy. Targets are the higher source's counted rows (a unified cluster's canonical row; chasidut rows not a tier-A copy, not a stub, deleted, duplicate or lost) less those a tier-A copy of the copy's source already joins (directly, or a YouTube video through its chasidut item). One source at a time: HM, otzer, then (for YouTube) chasidut.net.
- **The test**: under one event the copies and the targets met there are one evening when their **sums of lengths are within 5% of the larger** (`EVENT_TOL`). Either side may be one row or several. **1:1 included** (owner, 2026-12-21, asked about the 1:1 pairs below: "one part against one part is [a] part"): one part against one part of the same event and length is the same recording too.
- **Guards**: a row met under two events with different company is ambiguous, and none of its groups is taken; a group holding a pair an audio check found different is not taken (chasidut `hm_pass` verdict `different`, `overrides/duplicates.json` `checked_different`, a YouTube `audio_pass` candidate scoring below 0.4); a YouTube video that fits evenings in two sources (which are therefore not one recording) is left, review kind `event_parts_ambiguous`; an event the owner left open (`EVENT_OPEN`, below) is never paired.
- **The join**: each copy row becomes a tier-A copy of the target its span overlaps most (both sides laid end to end in part order and scaled to one total: `pairing.assign_parts`), so the sites cluster it as they cluster any tier-A copy (`chasidut_match`, `ytchassidus_match`) and count the evening once, as the target source's rows. Every part of the evening is listed: chasidut `same_as_rids`, YouTube `same_as_ids` (new column). Method `event_parts`; review kind `event_parts` gives both sums and the difference.

**Why 5%.** Copies of one evening that an audio check confirmed differ in total length by 0.1% to 3% when both cover the whole evening (R' Kaplan's Chof Av 5775, Chanukah 5779, Tes-Yud Kislev 5781; Gopin's 2 Iyar 5773: `../../chasidut/docs/archive-ingest.md` "Audio checks"), and the owner's own examples run to 4.1% (24 Teves 5781). A shifted-year control (the same comparison with the copy's year moved by ±1, ±2, +3: 284 comparisons of different evenings of one speaker and occasion) passes 2.5% of them at 1%, 3.5% at 2% and at 3%, 8.1% at 5%. Over the real events, 25 of 139 comparisons pass at 1%, 42 at 3% and 58 at 5% (before the guards). Most of a group's evidence is the event; the length guards against one copy lacking a part, or a second farbrengen the same day.

**Counts** (`archive_ids.json` `event_parts` in each project):

| Copies | Targets | Groups | Rows | Hours de-duplicated | Shapes (copies:targets) | Largest difference |
|---|---|---|---|---|---|---|
| chasidut.net | HM | 23 | 31 | 60.1 | 1:2 7, 1:3 6, 1:4 2, 2:2 2, 2:3 5, 2:4 1 | 528 s (4.9%) |
| YouTube | HM 15, chasidut.net 14 | 29 | 33 | 76.1 | 1:1 13, 1:2 6, 1:3 6, 1:4 2, 2:2 1, 4:4 1 | 491 s (4.1%) |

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
- Reb Noson: 19 Kislev 5776, chasidut parts 1–2 (c-6z2, c-6z5: 8,905 s) = HM #2–#3 (13011, 13012: 8,915 s), cut at a different point; part 3 (c-6z6 = HM 13013) was already paired by audio. 18 Elul 5777, c-8n9 (8,847 s) = HM 12333–12335 (8,873 s, +26 s). 18 Elul 5781, y-47r (7,820 s) = HM 12314–12315 (7,935 s, +115 s) (wrong: the 2026-12-22 audio check finds y-47r nowhere in HM's parts; unpaired, `event_audio` below). 1 Elul 5774, c-5n3 + c-5mk (9,864 s) = HM 12299–12301 (10,214 s, +350 s, 3.4%). 24 Teves 5781, y-2eu (11,616 s) = HM 13355–13357 (12,107 s, +491 s, 4.1%).
- Reb Yosef Yitzchok Gurary's 3 Tammuz 5777, four YouTube parts (y-jj … y-jm) = four chasidut parts, each 1 s apart; the audio pass never compared them.
- Reb Yoel Kahn's Yud Shvat 5771, y-6ej (12,697 s) = HM 13467–13469 (12,756 s); Chanukah 5771, y-38y = HM 13288–13289 (+7 s).
- Reb Pinye Korf's 12–13 Tammuz 5773 and 5778: y-2r2 and c-9db each = HM's two parts, 1.0% and 1.1% apart.

**Wrong or doubtful:**
- The audio guard blocked two groups that the lengths alone would have taken: Reb Yoel Kahn's Lag BaOmer 5773 (chasidut c-4az + c-4b0 against HM 12056–12057, 4.1%: c-4b0 was compared with both HM parts, of nearly its length, and found different) and R' Nachman Yosef Twersky's 24 Teves 5776 (c-72a + c-74p against HM 13368–13370, 3.8%). So one speaker can have two different recordings of one occasion and year: the event is strong evidence, not proof. (Overturned 2026-12-22: searched over whole files, both groups are the same recording; the older check compared one file to one file near an expected offset. `event_audio` below.)
- The same Lag BaOmer 5773: the YouTube video y-3xb fits both HM's parts (+118 s) and chasidut's (−250 s), which the audio says differ. It was left as `event_parts_ambiguous`; now the event is owner-open (below).
- The 1:1 pairs (13 since the gap-rules rebuild, 31.5 h, all YouTube against chasidut.net or HM) rest on the event and the length alone; several differ by 0.9–3.2% (y-fl, y-ms, y-vd, y-36t, y-lb, y-1wa) where the others are within 0.6%. The owner kept them (2026-12-21: one part against one part is a part).
- The test reads lengths, so a copy that lacks a part, or holds an extra one, stays out even when it is the same evening (Kaplan's c-a3z holds 1,871 s more than HM's parts by audio).

**To settle later, e.g. with transcripts** (owner, 2026-12-21; since 2026-12-22 the audio check below settled most of them: the `Audio` notes give each verdict, and the data's `to_settle` now lists only what is still open). The 5% tolerance stays ("I'll leave it 5 for now ... might eventually sort through or fix up with transcripts"), and the owner will not listen to the three audio checks this rule raised. Every group in either list stays unpaired and is listed in the data: `archive_ids.json` `event_parts.to_settle` in [chasidut](../../chasidut/data/archive_ids.json) and [ytchassidus](../../ytchassidus/data/archive_ids.json) (`why` `near` or `owner_open`, `event` speaker:day:year, `copies`, `copy_s`, `target_src`, `targets`, `target_s`, `diff_s` = targets − copies, `pct`, `note`), written by `pairing.event_pairs(notes=…)` on every build, so a group that changes or gets paired leaves the list by itself.

*Owner-open* (`pairing.EVENT_OPEN`: never paired, always listed):

| Event | Copies | Targets | Lengths (s) | Why open |
|---|---|---|---|---|
| Reb Noson Gurary (47), Lag BaOmer 5777 | chasidut c-89l | HM 12029, 12030, 12031 | 7,780 / 11,763 (34%) | HM #1 + #2 (7,937 s) is within 2% of c-89l: it may be the first two parts only. Also the YouTube video y-hw (3,883 s) of the same evening. **Audio: c-89l = HM #1 + #2, y-hw = HM #3; paired** |
| Reb Yosef Klyne (66), Yud-Beis Tammuz 5781 | YouTube y-433, y-434 | HM 12259–12263 | 13,773 / 15,417 (10.7%) | Two videos against five HM parts, 1,644 s apart: one side may lack a part. **Audio: the videos are in HM 12259–12262; HM 12263 is in neither; paired** |
| Reb Yoel Kahn (8), Lag BaOmer 5773 | YouTube y-3xb | HM 12056, 12057; chasidut c-4az, c-4b0 | 8,879 / 8,997 (1.3%); / 8,629 (2.8%) | It fits both, and an audio check found chasidut's c-4b0 different from both HM parts, so it is one of them at most. **Audio: all three are one recording; paired** |

*Near* (`why` `near`: sums 5–10% apart, `EVENT_NEAR`), 19 groups:

| Event (speaker:day:year) | Copies | Targets | Copies s | Targets s | Diff s | % |
|---|---|---|---|---|---|---|
| 8:cal:04-24:5775 | c-60u, c-60v | HM 13385–13387 | 7,784 | 8,197 | +413 | 5.0 |
| 86:cal:10-12/13:5775 | c-6jc, c-6je | HM 12240–12242 | 10,027 | 10,564 | +537 | 5.1 |
| 173:cal:02-20:5782 | y-32u | HM 12553, 12554 | 7,569 | 8,004 | +435 | 5.4 |
| 25:cal:01-06:5781 | y-233, y-234 | HM 12374–12376 | 10,830 | 11,454 | +624 | 5.5 |
| 120:cal:10-03:5781 | y-2ud | HM 12193, 12194, 12196 | 8,130 | 7,660 | −470 | 5.8 |
| 8:cal:01-15:5774 | y-2zf | HM 12462–12464 | 10,919 | 10,249 | −670 | 6.1 |
| 58:cal:10-03:5773 | y-1rs, y-1ru | c-4fm, c-4fu, c-4fv, c-4fz | 17,233 | 18,373 | +1,140 | 6.2 |
| 77:cal:12-18:5776 | y-dm | c-7mn | 6,882 | 7,343 | +461 | 6.3 |
| 8:cal:02-20:5777 | y-ep | c-7t1 | 6,452 | 5,920 | −532 | 8.2 |
| 8:cal:01-15:5775 | c-5qn, c-5qp | HM 12465–12468 | 9,120 | 8,367 | −753 | 8.3 |
| 86:cal:04-05:5782 | y-3a0 | HM 13297–13299 | 9,288 | 10,166 | +878 | 8.6 |
| 141:cal:04-24:5773 | c-3xn, c-3xr, c-3xt | HM 13341–13343 | 10,893 | 9,945 | −948 | 8.7 |
| 36:cal:01-15:5771 | c-19j, c-19k, c-19l, c-19m | HM 12498–12501 | 17,095 | 15,559 | −1,536 | 9.0 |
| 58:cal:10-03:5770 | y-8jo | c-zk, c-zp, c-zw, c-100, c-103 | 15,800 | 17,400 | +1,600 | 9.2 |
| 9:cal:10-03:5772 | y-it | HM 12164 | 1,840 | 1,670 | −170 | 9.2 |
| 36:cal:01-15:5787 | y-9no | HM 48970–48972 | 12,273 | 11,129 | −1,144 | 9.3 |
| 8:cal:01-15:5773 | c-3o3, c-3o6 | HM 12454–12461 | 10,316 | 11,408 | +1,092 | 9.6 |
| 13:cal:05-10:5780 | c-aj5, c-ajg | HM 13436–13438 | 10,751 | 11,901 | +1,150 | 9.7 |
| 86:cal:08-18:5779 | c-9zn | HM 12032–12034 | 10,357 | 9,342 | −1,015 | 9.8 |

A wider tolerance would take them; at 10% the shifted control passes about 1 in 7 different evenings (37 of 240), so some of these are surely two evenings. A transcript of each side's opening and closing minutes would settle each one.

**Not looked at:** one evening uploaded both whole and in parts within one source (chasidut.net, or YouTube).

Tests: `test_pairing.py` `EventParts` (the Reb Noson examples, the tolerance's edge and the near list, the owner-open events, other speaker, day or year, two days, one group under two keys, ambiguity, the audio guard, part order).

## event_audio: the event groups checked by audio (2026-12-22)

The owner (2026-12-22): settle the event pairs by comparing audio, no transcripts, no GPU; audio evidence comes before metadata. Every group `event_parts` paired (chasidut 23, YouTube 29, the 13 one-to-one pairs among them) and every group it left open (the 19 near groups and the three owner-open events) was compared, whole file against whole files, and the verdicts now decide the pairing.

**What was compared** (`../../chasidut/scripts/event_audio.py`; groups read from the committed data by `groups`): the groups above, the groups the pairing formed once verdicts applied (a copy left over from a partial group, the YouTube video of an evening whose other parts chasidut.net took), the groups the older one-file-to-one-file guard had blocked (listed as `audio_guard`, so the whole-file check decides), and three extras: the 17 `hm_long_offset` pairs, Reb Yoel Kahn's 1004863 against its two HM candidates (712, ch. 8 part 1; 595, the introduction part 1, whose title no chapter contradicts), and Paltiel's 10 Shvat 5785 on the channel. 106 groups, 340 files, 11.7 GB of audio (and 32 files, 1.4 GB, for the calibration) fetched once by HTTP Range requests (HM, otzer, R2 for chasidut.net and the channel; YouTube itself never) and reduced to loudness envelopes; no audio file was kept.

**The comparison.** Each file's loudness envelope (dB per 0.25 s, 8 kHz mono, as `audio_check.py`). From every file on each side, 120-s windows every 300 s (at least 6 a file); each window is searched at every lag across the whole of every file on the other side, not near an expected offset, and its best Pearson r and place are kept. Both directions are searched. A window **counts** when r ≥ 0.6 and it is **anchored**: another counting window of the same file lands in the same other file at an offset (other time − own time) within 60 s. A copy repeats its offset window after window, give or take a cut; a chance match lands anywhere in hours of audio. A file is `full` when at least half its windows count and no stretch of 15 minutes or more is unmatched (`GAP_S`: the scale of a part; shorter unmatched stretches are edits, damage or a window astride a cut, and are listed in `missing`), `none` at 10% or less, `part` otherwise. The group's verdict:

| Verdict | When | Effect on pairing (`pairing.event_pairs(audio=)`) |
|---|---|---|
| `same` | every file on both sides full | paired, method `event_audio`, whatever the lengths, the owner-open list or the older guard say |
| `partial` | every file on one side full: that side's audio is contained in the other's | the copies whose own audio is covered are paired (`event_audio`) with the targets their audio met; a copy that holds audio the other side lacks stays counted and is listed (`audio_partial_copy_fuller`) for the owner |
| `different` | no file on either side met | never paired; a paired group is unpaired. Listed `audio_different`: not the same recording. It may still be the same evening recorded on another device; only a transcript would say |
| `unclear` | anything else | no change: open stays open (listed), paired stays paired (listed `audio_unclear`) |

**Calibration** (`event_audio.py calibrate`; `../../chasidut/data/event_audio.json` `calibration`). Known same: the 16 longest one-to-one pairs the earlier audio passes called same at ≥ 0.9 (chasidut `hm_pass`, YouTube `audio_pass`; 546 windows). Known different: 40 pairs of event groups of one speaker in different years, one group's copies against the other's targets (2,360 windows). Searched over whole files, chance runs high: known-different windows reach r 0.907 (median 0.302, 99th percentile 0.754), so a bare threshold cannot work (one that excluded them all would miss half the known-same windows). Anchoring does: no known-different window anchors at r ≥ 0.4 within 60 s (6 windows at 0.35, 71 at 0.3), while 99.1% of known-same windows count at 0.6. With the thresholds above, all 16 known-same pairs come out `same` (32 files `full`) and all 40 known-different pairs `different` (163 files `none`). The older thresholds (SAME 0.7, DIFF 0.4 at a narrow lag) do not carry over and are not used.

**Verdicts** (`../../chasidut/data/event_audio/`, one row per group; `../../chasidut/data/event_audio_files/`, one row per file of a group: coverage, missing stretches, where it was met, offsets, scores):

| Groups | same | partial | different | unclear |
|---|---|---|---|---|
| paired by `event_parts` (incl. regrouped) | 52 | 3 | 2 | 0 |
| open (near, owner-open, guard-blocked, left over) | 13 | 7 | 4 | 3 |
| extra (hm_long_offset, 1004863, Paltiel) | 17 | 0 | 4 | 1 |

**What changed** (against the data before this check):
- **Confirmed**: 27 chasidut items (49.9 h) and 32 YouTube videos (73.9 h) that `event_parts` had paired are `event_audio` now, unchanged; 2 more keep their pair with corrected targets (c-81b now joins HM 13429, the part its audio is in; c-4oh joins HM 12462–12463 only).
- **Newly paired** (`event_audio`), 12 chasidut items (18.1 h) and 12 videos (26.2 h):
  - Reb Yoel Kahn, Lag BaOmer 5773: c-4az + c-4b0 = HM 12056–12057, and y-3xb = the same. The older narrow-lag check had called c-4b0 different from both HM parts; over whole files it is HM's evening throughout.
  - R' Nachman Yosef Twersky, 24 Teves 5776: c-72a + c-74p = HM 13368–13370, also blocked by the older check before.
  - Reb Noson Gurary, Lag BaOmer 5777: **c-89l is exactly HM #1 + #2** (12029–12030), and **y-hw is HM #3** (12031). The evening is counted once now, as HM's three parts.
  - Reb Yosef Klyne, Yud-Beis Tammuz 5781: y-433 + y-434 are in HM 12259–12262; HM's last part (12263, 15 min) and 22 minutes of 12262 are in neither video.
  - Near groups the audio found the same recording: c-60u + c-60v (HM 13385–13387), c-6jc + c-6je (HM 12240–12242; HM 12242 has 17 minutes the copies lack), c-9zn, c-aj5 + c-ajg, y-233 + y-234, y-2zf, y-32u, y-3a0, y-dm, y-ep, y-8jo (= c-zk … c-103; c-100 has 17 minutes at its start the video lacks).
- **Unpaired** (`audio_different`, to settle with transcripts): c-a9w (Reb Yosef Yitzchok Ofen, 15 Tishrei 5780, 3.8 h) against HM 12540–12543, and y-47r (Reb Noson Gurary, 18 Elul 5781, 2.2 h) against HM 12314–12315: the lengths matched within 3.3% and 1.5%, the audio matches nowhere.
- **Unpaired, the copy holds more** (`audio_partial_copy_fuller`): c-4on (Reb Yoel Kahn, 15 Tishrei 5774, 1.5 h) is HM 12464 plus 17 minutes at its end that HM lacks; its pair is dropped rather than hide those minutes.

Speaker totals (sites `speakers.json` `total.hours`, before → after), every speaker that changed; −36.6 h in all:

| Speaker (id) | Before | After | Change | Recordings |
|---|---|---|---|---|
| Reb Yoel Kahn (8) | 3,971.8 | 3,961.4 | −10.4 | 5,237 → 5,231 |
| Reb Shlomo Zarchi (86) | 206.6 | 198.4 | −8.2 | 119 → 115 |
| Reb Chaim Shalom Deitch (58) | 4,844.8 | 4,840.4 | −4.4 | 8,710 → 8,709 |
| Reb Yosef Klyne (66) | 363.4 | 359.6 | −3.8 | 199 → 197 |
| Reb Shalom Charitonov (25) | 285.8 | 282.8 | −3.0 | 365 → 363 |
| Reb Leima Wilhelm (13) | 558.3 | 555.4 | −2.9 | 532 → 530 |
| Reb Nachman Yosef Twersky (57) | 56.1 | 53.4 | −2.7 | 56 → 54 |
| Reb Avrohom Sternberg (173) | 7.0 | 4.9 | −2.1 | 7 → 6 |
| Reb Meilich Zwiebel (77) | 303.1 | 301.2 | −1.9 | 518 → 517 |
| Reb Noson Gurary (47) | 246.7 | 245.6 | −1.1 | 272 → 271 |
| Reb Yosef Yitzchok Ofen (36) | 771.4 | 775.3 | +3.9 | 778 → 779 |

No one crosses the 300-hour mini-site line (Reb Meilich stays above it at 301.2 h; Reb Yosef Klyne at 359.6 h).

**Still to settle with transcripts** (in `archive_ids.json` `event_parts.to_settle`, `why` and `audio` say which):
- `audio_different`, not the same recording; the same evening on another device is possible: c-19j … c-19m against HM 12498–12501 (Ofen, 15 Tishrei 5771), c-3o3 + c-3o6 against HM 12454–12461 (Reb Yoel Kahn, 15 Tishrei 5773), c-5qn + c-5qp against HM 12465–12468 (Reb Yoel Kahn, 15 Tishrei 5775), y-9no against HM 48970–48972 (Ofen, 15 Tishrei 5787), and the two unpaired above (c-a9w, y-47r).
- `audio_unclear` or open: c-3xn + c-3xr + c-3xt against HM 13341–13343 (R' Eliyahu Landau, 24 Teves 5773: c-3xr and c-3xt are HM 13342 and the first half of 13343, but c-3xn's first 42 minutes are not in HM, and 13343's second half is in no copy); y-1rs + y-1ru against c-4fm … c-4fz (Deitch, 3 Tammuz 5773: y-1rs is c-4fm + c-4fu + part of c-4fv, but each side has 15–17-minute stretches the other lacks).

**For the owner:** (the first point was answered the same day: "The longer version is the main one" below)
- The copy holds more than the archive: c-4on (17 minutes after HM 12464 ends), y-2ud (Reb Yitzchok Goldberg, 3 Tammuz 5781: 17 minutes HM 12193–12196 lack; HM 12195 is not in the group), y-it (Reb Leibel Altein, 3 Tammuz 5772: about 7 minutes at its start and 7 in its middle that HM 12164 lacks). They stay counted separately; the shared audio is counted twice until you decide.
- Reb Yoel Kahn's 1004863 matches neither HM 712 nor HM 595 anywhere: it is not either recording, and stays unpaired.
- The 17 `hm_long_offset` pairs are all the same recording by audio.
- Paltiel's 10 Shvat 5785 on the channel: Part 1 + Part 2 (y-813, y-81b) and part one … Six (y-820 … y-82x) share much of their audio (parts one, 2, 5 and Six are found in Part 1 or Part 2), but parts 3 and 4 (y-824, y-829) are in neither, and Part 1 holds about 35 minutes the six parts lack: two edits of overlapping material, `unclear`. The whole 10–11 Shevat video (y-81i) and #1, #3, #4 (y-83d, y-83p, y-84r) share nothing with Part 1 + 2: other evenings or other recordings. Nothing is changed for these (both sides are channel videos; event_parts does not pair within one source).

**Not checked:** nothing in the groups lacked audio. Groups within one source are not formed (as before).

Tests: `../../chasidut/scripts/test_event_audio.py` (windows, parts against a whole, a missing part, other audio, the verdicts; `python -E`, it needs numpy); `test_pairing.py` `EventAudio` (same over lengths and the owner-open list, partial takes covered copies with the targets their audio met, the copy holding more is listed, different unpairs, unclear changes nothing, a check applying after another pairing took targets).

### event_day and the longer version (2026-12-22, later the same day)

**Every shared day.** Before, a group whose two sums of lengths were more than 10% apart was not even listed. Now each group of one speaker, day and class year that two sources both have is listed (`event_day`, `event_pairs(day_notes=True)`) until the audio decides it, never its date or its lengths. The channel had 39 such groups (33 against HM, 6 against chasidut.net) and chasidut.net 24 against HM; otzer none. They were compared exactly as above, with 5 groups that the channel's newly named speakers formed within 5% (y-2ab, y-2s6, y-4o, y-9z, y-hl: all `same`): 293 more files, 8.0 GB, envelopes only. Verdicts of the 63 `event_day` groups (`event_audio/` has 96 new rows, because what a pairing leaves over is checked again as a group of its own):

| Copies | same | partial, inside the other side | partial, the copy side has more | different | unclear |
|---|---|---|---|---|---|
| YouTube (39) | 4 | 12 | 4 | 16 | 3 |
| chasidut.net (24) | 5 | 7 | 5 | 3 | 4 |

- Same: y-2zy (R' Yosef Yitzchok Gurary, Sukkos 5782, 4.4 h) = HM 12478–12482; y-iu + y-iv (R' Gurevitch, 3 Tammuz 5772) = HM's eight parts; y-19h (R' Man, 19 Kislev 5779) = HM 13234–13237; y-3ys (Reb Yoel Kahn, Lag BaOmer 5772) = HM 12051–12055, while y-2o9 of the same day is another recording.
- Different: 16 of the channel's, 10 of them Reb Yoel Kahn's (one day and year, two evenings or two devices). Both stay counted, listed `audio_different`.
- A copy that shares no audio with the other side, in a group whose other copies do, is now noted `audio_different`, no longer `audio_partial_copy_fuller`.

**A hole in the parts** (`gap_targets`). HM numbers an evening's parts across its speakers. y-2ud (R' Yitzchok Goldberg, 3 Tammuz 5781) held "17 minutes HM lacks" between parts 4 and 6: they are HM 12195, part 5, which HM files under R' Leibel Altein. With it the verdict is `same`: y-2ud is a copy of HM 12193–12196 and nothing is extra. So before a copy is called longer, a group with an uncovered copy is checked again with the parts of the same day that fill the holes in its numbers.

**The longer version is the main one** (owner, 2026-12-22: "pair them and make the longer version the main one - yes for now, but add a TODO (pending transcripts) to see what the extra 13 minutes is"). Method `event_audio_longer` (`pairing.LONGER`); chasidut and ytchassidus `archive_ids` `main_method`.

- **When** (`event_audio.longer_of`, `timeline`): a copy that is not covered holds every target it met whole, and it alone does. It is read again closely (60-s windows every 30 s, in order), so each target gets its place on the copy's time line. If a target has 60 s or more that the copy lacks, or 5 minutes lie side by side and do not match, nothing changes: both stay listed. That is why y-v7 is not the main row over HM 13341–13343 (HM holds 12 minutes it lacks), though it is over chasidut.net's three parts.
- **What joins:** only the recordings inside it. c-4on holds HM 12464, so HM 12462 and 12463 (c-4oh) stay as they were. A copy inside a longer recording of one source and longer than one of another joins the longest (y-1sg: inside c-auc).
- **In the data:** the row keeps `same_as_*` for what it holds, `main_method` says it is the canonical row of the cluster, and it takes the fields it lacks from what it holds (`from_contained_copy`: y-it's day, 2012-06-23, from HM 12164). The sites' data build reads `main_method` (`Cluster.canonical_method`); the held recordings stay linked and playable from it.

| Main row | Holds | Its extra audio (start–end in the main row) | Hours no longer counted twice |
|---|---|---|---|
| c-4on, Reb Yoel Kahn, Sukkos 5774 | HM 12464 | 0:00–2:34, 1:11:29–1:29:25 | 1.1 |
| y-it, R' Leibel Altein, 3 Tammuz 5772 | HM 12164 | 0:00–1:45 (the rest of the 2:50 difference is pauses HM cut) | 0.5 |
| c-auc, R' Yossi Paltiel, 3 Tammuz 5780 | HM 12214 | 0:00–1:34, 47:41–2:29:02 | 0.8 |
| y-v7, R' Eliyahu Landau, 24 Teves 5773 | c-3xn, c-3xr, c-3xt | 44:00–49:06, 1:14:03–1:18:20, 2:32:49–2:35:38, 3:06:00–3:17:33 | 3.0 |

y-it was thought to hold about 14 minutes more; read closely it is 1:45 at the start, and what looked like a gap in its middle is the same audio with the pauses trimmed.

> **TODO, open, pending transcripts (owner, 2026-12-22):** see what the extra audio of these four is. Each is in `archive_ids.json` `event_parts.to_settle` with `why` `extra_audio`, the ids, and `extra`, the [start, end] seconds in the longer file, so a transcript run can go straight to it. The rule is "yes for now" until then.

**What changed** (against the first event_audio run): 24 more channel videos and 20 more chasidut.net items are `event_audio`, 5 rows are main rows, none was unpaired. The sites count 31,459.4 h, down 77.3 (the headline total; the new speaker names move hours between speakers and do not change it). By speaker, net of the videos the new name rule gives them: Reb Yoel Kahn (−9.3 h, 3,952.1), R' Yossi Paltiel (−6.1), R' Fishel Oster (−5.4), R' Yosef Yitzchok Gurary (−4.4), R' Yisroel Friedman (−4.3), R' Man (−3.2), R' Gurevitch (−3.2), R' Landau (−3.0), R' Goldberg (−2.5), R' Ofen (−2.4) and others less. Nobody crosses 300 hours.

> **Since the elastic reading (below):** c-5pq is no longer a main row. Its "extra" 55 minutes are HM 12510 and 12514, which HM plays faster: it is a plain copy of HM 12510–12514. The four above still hold audio nobody else has.

**Still open** (before the elastic reading, below)**:** `unclear` c-7v1 … c-7vl (Deitch, 19 Kislev 5777), c-9ml … c-9qe (Reb Yoel Kahn, 19 Kislev 5779), c-5pr + c-5sg (Ofen, Sukkos 5773), y-7i (R' Lazar, 3 Tammuz 5775) and y-a6 (Ofen, Sukkos 5772): each side has stretches the other lacks. y-v7 against HM 13341–13343 likewise.

Tests: `test_event_audio.py` (a longer copy, a target cut inside, both sides with extra audio, other audio in the middle, a target met in two copies), `test_pairing.py` `EventAudio` (the longer copy is the main row, its evening's other parts stay, both sides extra changes nothing, a hole in the parts, day notes), and the data package's `real.test.ts` (canonical, linked, counted once by the longer one).


## The elastic reading: a copy played faster (2026-12-22)

R' Ephraim Piekarski's y-2y3 is HM 4582–4589, by the owner's ear, and the check above said `different`: HM plays the class in 64 minutes, the channel in 73. HM trims the pauses and speeds some recordings up, by a little here and more there, so no 120-s window keeps its shape, and the offset moves all the time. (The other known miss, y-3cz = HM 13347–13349, was no miss of the comparison: the video had no speaker, so it was in no group. With one it is `same`.)

**The rule** (`../../chasidut/scripts/event_audio.py` `elastic`, `chains`; `search` `elastic` in the data). It runs only on a group the windows leave `different` or `unclear`, or in which a copy is not covered. Each file is read against each file of the other side: 30-s windows of the shorter one every 20 s, searched over the longer one played at 12 speeds (0.80 to 1.24), then the longest chain of windows whose places run forward in both files, each step at 0.75 to 1.4 times the other's pace. The stretch a chain spans is covered; states and verdicts are then judged as before. The result stands only when it settles more than the windows did, and not when a copy that is a main row would lose extra audio that no chain explains.

| Pairs (`event_audio.py calibrate-elastic`) | Longest chain |
|---|---|
| 16 known the same | 98% or more of the file's windows |
| 1,200 of other evenings (another year; half of them led by a file under 10 minutes) | 12 windows at most (one pair; 9 or fewer in 1,191) |

So a chain counts from **18 windows** (6 minutes), or in a short file from 6 when it takes in 70% of it (0 of the 1,200 pass), and one of 4 or more over half of a file counts only right beside a chain already found in the same longer file (the next short part of an evening; 1 of the 1,200 would pass, without the neighbour it also needs). y-2y3 is all eight parts in order, at 1.10 to 1.18.

**How often.** Not often. It decided 10 of the 194 event groups, and 3 of the 95 class matches below. In nearly all, HM's copy is the faster one, by 2–15%, and not evenly; y-4c4 is the other way (HM 1–3% slower). Among the 72 one-to-one class matches with HM, the lengths differ by more than 2% in about ten.

| Newly paired (`event_audio`) | Is | Was |
|---|---|---|
| c-5pr, and c-5pq whole (R' Ofen, Sukkos 5773) | HM 12507–12514 | `unclear`; c-5pq a main row over 12511–12513 |
| y-a6 (R' Ofen, Sukkos 5772, 4.8 h) | HM 12502–12506 | `unclear` |
| y-4c4 (R' Zwiebel, Sukkos 5758, 1.5 h) | HM 12389–12390 | `different` |
| c-7vl (R' Deitch, 19 Kislev 5777) | in HM 13040 and 13042 | `unclear` |
| c-9qd, c-9qe (Reb Yoel Kahn, 19 Kislev 5779) | HM 13090–13091 | `unclear` |
| y-1rs (R' Deitch, 3 Tammuz 5773) | c-4fm, c-4fu, c-4fv | `unclear` |

An `unclear` group now pairs the copies it covers whole (`pairing.event_pairs`): such a copy is inside what it met, whatever the rest of the evening is. c-5sg, c-9ml and y-1ru stay as they were, listed. R' Landau's c-3xr and c-3xt (24 Teves 5773) are in HM 13342–13343 too, but the longer y-v7 holds them whole with c-3xn, so they stay its copies: an item a main row holds is not also joined to a recording with less of the evening (`archive_ids.event_audio`).

## class_audio: classes that are the same recording (2026-12-22)

The channel's audio pass chose what to compare each video with before its rows had a course. With courses, a video and a class of HM, otzer or chasidut.net can be seen to be one teacher on one maamar, sefer or run (`event_audio.class_groups`): the same language, no other class year, and

- one part number and lengths within 2% (within 20% when both state the same class year), or no part number on one side and lengths within 2%; at most the 4 nearest in length;
- or a class HM has in parts, the parts' lengths adding up to 75–103% of the video;
- or a pair a person found (`HAND_PAIRS`: y-2y3; c-7mf = HM 3565).

None is paired for its lengths: each was read by the check above, whole file against whole file, and only what the audio confirms is a copy (`class_audio`, tier A). 468 pairs:

| Compared | Same | Different | Unclear |
|---|---:|---:|---:|
| one part number on both | 62 | 246 | |
| no part number on one side | 25 | 112 | |
| a class in parts at HM | 6 | 14 | 1 (y-2nb against HM 2406 + 4269; it is 165–167) |
| found by a person | 2 | | |

So 88 more channel videos (88.9 h) are copies, 79 of HM, 7 of chasidut.net, 2 of otzer: R' Shlomo Kaplan 37 (37.3 h), Reb Yoel Kahn 14 (16.4 h), R' Leibel Altein 12 (11.9 h), R' Deitch 7 (5.9 h) and others. The 358 pairs of near-equal length that turned out to be different classes are why no length decides alone.

**Two uploads of one class on the channel** (`reuploads`): one teacher, lengths within 6 s, the same day or titles that share 60% of the words he does not use often, and no other part, section, parsha, maamar or day. 127 pairs, 47 the same (29.6 h), 80 different. Of the 47, 43 have the same length to the second and the other four differ by 2 to 5 s, so a wider line would find little; R' Altein's Hayom Yom of one day in two years, which are the same length surprisingly often, are different recordings in all but 2 cases.

The second upload is a tier-A copy of the first (`same_as_src` `yt`, method `reupload`), so no site shows or counts it twice.

Spot check: all 9 class pairs found by the elastic reading or in parts, and 28 random ones of the rest, against both titles: 0 wrong.

Tests: `test_event_audio.py` (parts played faster with pauses trimmed, beside another evening), `test_pairing.py` (`test_unclear_covered_copies`).
