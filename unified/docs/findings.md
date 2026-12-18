# Findings

Each claim is marked **[V]** (verified on the data), **[E]** (an estimate or judgement) or **[G]** (a guess that still needs checking), and cites the `data/` file it rests on. Counts are from the build recorded in `../data/summary.json`. "HM" is chassidus.com (Heichal Menachem), "otzer" is otzerhachassidus.com.

## Yoel Kahn's Tanya on otzer is HM's "Series #1"

- **[V]** otzer's Yoel Kahn Tanya classes are HM's **"Series # 1 נלמד במיוחד להשיעורים בטלפון"** (path אידיש › ספרים › אדמו"ר הזקן › תניא › … › ר' יואל כהן), one such category under each part of Tanya. The four otzer series link to them at tier A (`data/series_links/`, `data/series/`):

  | otzer series | Part of Tanya | HM category | tier-A files landing there | share |
  |---|---|---|---|---|
  | 1001068 | Likkutei Amarim | 717 | 275 | 0.905 |
  | 1001261 | Shaar HaYichud VehaEmunah | 690 | 73 | 1.000 |
  | 1004833 | Igeres HaTeshuva | 664 | 79 | 0.929 |
  | 1004745 | Igeres HaKodesh | 651 | 40 | 0.976 |

- **[V]** Further Likkutei Amarim and Igeres HaTeshuva files land in HM's summary series, "Series # 16 - סיכום" (category 707, 29 files) and "Series # 9 - סיכום" (672, 6 files). Those links are tier B because their share is small (`data/series_links/`).
- **[V]** Of the 524 files in the four series, 503 are tier-A matches (`data/matches/`).
- **[V]** The 21-class set 6718–6756 (23 files, 13.7 h, one class per chapter) has no HM counterpart. None of its files reaches tier A: 20 are C, 2 are X and 1 has no candidate (`data/matches/`). It is otzer series 1006718, which is listed in `series_unplaced` in `data/summary.json`. **[G]** It may be another year of the phone classes, or HM files cut differently; a transcript of the first two minutes would show which.

## Provenance: HM is the source of the shared recordings

- **[V]** 293 of the 524 Yoel Kahn Tanya files carry "Zirkind" (Dovid Zirkind of Heichal Menachem) in their ID3 tags; 162 have an ID3 credit only, 131 an ID3 credit and a courtesy line, and 231 no credit (`data/matches/` `hm_credit`).
- **[V]** Across all tier-A matches, the HM credit sits in the ID3 fields `encoded_by` (1,096 files), `copyright_message` (830) and `publisher` (187). A handful of credits are in `url_artist`, `title`, `comment` and `composer` (`../otzer/data/catalog/` ID3 table).
- **[V]** Most tier-A matches carry no HM credit at all: 1,150 of 2,080 have none, 558 have an ID3 credit, 45 a courtesy line and 327 both (`data/matches/` `hm_credit`). 242 otzer files credited HM but had no confident match (tier B, `hm_credit_only`). Since 2026-12-18 the rule `hm_credit_offset` pairs 228 HM-credited files at tier A: the HM item at otzer's −3 s offset whose facets agree (the same parsha, section, day or maamar), checked against a shifted-window control and by audio ([pairing.md](pairing.md)). 88 credited files remain at tier B (56 `hm_credit_only`, 29 `score`, 3 `title_part_edit`; `data/matches/`, `hm_credit_only` in `data/summary.json`; transcript reason `hm_credit_no_match`).
- **[E]** The credits name HM, so HM recorded these classes and otzer re-hosts them. That does not make otzer's current files HM's files: they are re-encoded (next section).
- **[V]** Dates cannot settle direction. 17,303 of HM's files carry the `Last-Modified` date 3 Jun 2024, and the rest cluster on a few days in 2025 and 2026 (`../chassidus/data/hosting/`). **[E]** These are migration dates, so they show when files were moved, not when they were first published.

## The +3 s offset

- **[V]** HM's copy of a shared recording is about 3 s longer than otzer's. The median `dd` (otzer duration minus HM duration) of tier-A matches is −3.0 s, and it is −3.0 s at every bitrate (128, 56, 32, 8, 64, 96 and 192 kbps, and unknown). Every tier-A `dd` lies within [−4, −2] s (`data/matches/`).
- **[V]** No file is byte-identical across the sites. No otzer MD5 equals any HM MD5, and none of the 1,586 tier-A pairs whose sizes are both known has equal sizes (`../otzer/data/catalog/`, `../chassidus/data/hosting/`).
- **[G]** The 3 s is an intro or outro HM adds, or trims otzer makes. The first two minutes of both copies would show which (transcript reason `dup_ambiguous`, `docs/transcript-priority.md`).

## How much of otzer HM also holds

- **[V]** 2,080 otzer files (23.2% of 8,971) are tier-A matches to an HM recording, and 640 more are tier B: 2,720 (30.3%) in all (`data/matches/`).
- **[V]** 356 otzer class-to-HM-category alignments are accepted, covering 1,766 files (`data/class_matches/`).
- **[E]** About a quarter of otzer is recordings HM also holds; how much more is settled by the tier-B rows of the review queue (`data/review/`, kinds `match_class`, `match_multi_hit`).

## Speakers

- **[V]** 43 of otzer's 58 presenters match an HM author: 28 identically once titles are removed, 14 as the one HM spelling variant, and Piekarski matches two HM authors (an open review question, kind `speaker_ambiguous`). 15 are otzer-only (`data/speakers/`).
- **[V]** Boruch Wilhelm (281 otzer classes) is otzer-only. HM has no author of that name; the surname matches other Wilhelms, who are different people (`data/speakers/`, review kind `speaker_no_match`).
- **[V]** A surname alone is never a merge key: the rules need the whole name. The independent check found all 14 strong merges right and no wrong merge among the speakers it reviewed; the 28 exact merges are exact normalized-name matches and were not individually hand-checked (`docs/method.md`).

## HM's structure

- **[V]** HM has two real libraries, Yiddish/Hebrew (`yi`, 19,997 recordings) and English (`en`, 6,180). The `he` library is empty (`data/recordings/` `lang`). **[E]** The two share one category skeleton but hold different recordings.
- **[V]** HM's tree is faceted: 10,266 of 26,178 HM recordings sit in more than one category, so a recording's facets are the union over all its paths (`data/recordings/`).
- **[V]** HM duplicates within itself: 839 clusters of items sharing one URL, and 255 clusters of the same file uploaded under different URLs (`data/clusters/`, kinds `hm_same_url` and `hm_same_md5`).

## otzer's structure

- **[V]** otzer's term hierarchy, which its API does not expose, can be rebuilt from term order and counts: all 38 group terms reconcile exactly (`data/otzer_term_tree.json`).
- **[V]** otzer has duplicates too: 6 same-MD5 clusters and 23 near clusters (`data/clusters/`). Some recordings were uploaded under two classes, for example Ki HaMitzvah under classes 4423 and 6303, whose files both match HM 1000–1004 (`data/matches/`).

## Subjects: persons and the user's topic decisions

- **[V]** The user decided that a recording's **persons** are the people it is about, not its speaker: a figure of Tanach, a Tanna, a Rishon or Acharon, a tzaddik, a Rebbe or one of his family, or a named chassid. They are their own facet (`person:` sids, `data/vocab/`), and 975 HM recordings have one (`data/recordings/` `persons`). **[V]** otzer's labels name no such people, so no otzer recording has persons.
- **[V]** The user's topic decisions are recorded in `docs/llm-label-mapping.md`. For example, יראת שמים and יראת השם are one topic, `topic:yiras_shamayim`. The topic list is in `data/vocab/`, and the mapping from every source label in `data/subject_sources/`.
