# Crosswalk: which Telegram recordings the archive already has

`scripts/crosswalk.py` decides, for each of the 186 catalogued messages, whether the same recording is already in the archive: a gurari Drive file (the archive R' Gourarie's students keep of his classes, which links on to chassidus.com and unified/), or a chassidus.com (HM) item directly. Results are in `data/crosswalk/archive/` (one row per message) and `data/crosswalk/summary.json`. A matched message is a link in the catalog, not a new upload.

[V] marks a fact checked on the data of 2026-12-16. [E] marks an estimate or inference.

## Result

| Tier | Messages | Method |
|---|---:|---|
| A | 163 | 152 `seq_chain` (an in-order run of same-length files), 11 `audio_envelope` (a re-cut copy found by audio) |
| B | 10 | `duration_book`: the only same-book gurari file with that length |
| C | 1 | `hm_duration_only`: #5, a chassidus.com item of the same speaker with nearly the same length, unconfirmed |
| dup | 1 | #40 is a byte-identical repost of #39 |
| none | 11 | Not in the archive |

All 173 tier A and B matches are gurari files; 63 of those gurari files also have a chassidus.com item in gurari's own HM crosswalk (tier A or B there), so the row carries `hm_item_id` and `unified_rid` [V]. No message matched an HM item without a gurari file.

By category [V]:

| Category | A | B | C | dup | none |
|---|---:|---:|---:|---:|---:|
| Maamarim (130) | 116 | 6 | | 1 | 7 |
| Tanya (47) | 46 | | | | 1 |
| Sichos (6) | 1 | 4 | | | 1 |
| Moadim (2) | | | | | 2 |
| Halacha (1) | | | 1 | | |

**Not in the archive (11):** Padah Vesholom 5739 shiurim 1–3 (#54–56), Basi LeGani 5740 sikum 1–2 (#78–79), the 2 Sivan and Kinus Torah talks (#111, #133), Tanya perek 17 part B (#218), Basi LeGani 5722 shiurim 4–5 (#222–223), and the `.docx` (#130). gurari has these maamarim, but not these recordings: its Padah Vesholom 5739 and Margalia shiurim are Yiddish Monsey classes 3,600–4,400 s long; its Basi LeGani 5722 folder stops at Shiur 3 [V]. #218, #222 and #223 were compared by audio with every same-book gurari file within 400 s and scored at most 0.17 [V].

**Re-cuts the first run missed (2026-12-16).** The first build searched re-cuts only within 200 s of length and ±150 s of lag, and called #143 (Vayechulu 4) and #186 (Ki Yishalcha shiur 4) new; both were uploaded. The owner listened to #143 and confirmed it is gurari's `ויכולו תרס"ו/Shiur 4 (43-4)`; its Telegram copy has 160 s more at the start (r 0.985 at lag −160 s). #186 is gurari's English `ד"ה כי ישאלך תשל"ח/Shiur 4`, 324 s longer at the end (r 0.931 at lag 0). The search is now 400 s / ±400 s (`RECUT_S`, `LAG_RECUT`); the rerun found these two and no others, and `upload.py --prune-matched` removed the two uploads (recorded as `removed_matched` in the manifest and `data/audio/files/`).

## Method

1. **Durations.** The Telegram file's container duration (ffprobe) against each gurari file's duration, decoded by the gurari sync where it has run, else gurari's header estimate. gurari's MP3s are re-encodes of the same Drive originals, and the decoded lengths of the same recording agree to within ±0.07 s (the spread of every match below) [V]. A gurari file is a candidate when it is within 0.25 s.
2. **Tier A, sequence.** For each Telegram series (in structure order) and each gurari folder (in part order), the longest chain of candidate pairs that rises on both sides, each step at most 4 places. Every pair in a chain of 3 or more is tier A. A run of three same-length files in the same order is not a coincidence (see chance, below).
3. **Tier B, single candidate.** Outside every chain: exactly one candidate, and its book agrees (the same maamar; for Tanya also the same perek).
4. **Audio check** (`--audio`). For every A and B pair, and for every unmatched message against each same-book gurari file within 400 s of its length (`RECUT_S`), 4 minutes of the Telegram original (from 300 s) are decoded, and the same stretch of the gurari MP3 is fetched from the public bucket with one HTTP Range request. Both become loudness envelopes (250 ms frames, dB), cross-correlated over a lag of ±15 s (±400 s for the re-cut search, `LAG_RECUT`, so a copy with up to 400 s more at the start still lines up). r ≥ 0.7 is the same recording, r < 0.4 a different one. A re-cut copy found this way is tier A, `audio_envelope`; an A or B pair under 0.4 would be dropped.
5. **HM.** A gurari match carries gurari's own HM crosswalk row (`gurari/data/crosswalk/hm`). An unmatched message is tried against the HM pool directly, with gurari's windows and title agreement.
6. **Another speaker** (#5, included by the owner's rule; see [catalog.md](catalog.md#other-speakers)) is not matched against gurari. It is compared with every chassidus.com item of its speaker.

### Calibration and chance

- **The audio check separates cleanly.** Of 330 pairs compared, every pair that should be the same scored 0.695–0.996 and every pair of different recordings 0.118–0.223 (154 pairs); nothing fell between 0.23 and 0.69 [V]. (#40, the byte-identical repost of #39, scores 0.946 against #39's gurari file, as it should.) Before the full run: #25 against `באתי לגני תשי"ט/Shiur 1` 0.831 (same), against `Shiur 2` 0.124 (different). The lowest same-recording score, 0.695, is a tier A Tanya pair (#141, perek 1 part 1): it sits inside a 46-long in-order chain, so it stays. **No A or B match was dropped by audio** [V].
- **Chance runs.** Steps 1–3 re-run with every Telegram duration shifted by ±45, ±60 and ±90 s find no tier A at any shift and one tier B, at +60 s [V]. So about 0 of the 163 A and about 0.2 of the 10 B matches are expected by chance without the audio check; with it, all 10 B pairs scored 0.835–0.923 [V].
- **Candidates.** 137 messages have exactly one gurari file within 0.25 s, 29 have two or three, 19 have none [V]. The chains decide among several.

## Examples

**Right.**
- The ten Basi LeGani 5719 shiurim (#25–#28, #31–#36) chain with `אנגלית - אנ''ש - גירסא/ד"ה באתי לגני תשי''ט/Shiur 1`–`10`, each 0.01–0.04 s shorter, audio r 0.83–0.90. #27 and #28 were posted in the order 4, 3; the structure has them right, and the chain agrees.
- The 46 Tanya shiurim chain with `תניא - אנגלית/1. Likkutei Amorim/Shiur 1`–`46`; the channel's own `Shiur N` captions skip and repeat, but the perek order of the structure lines up with gurari's.
- #194, posted with no caption and placed at Tanya perek 9 part B by the owner's listening, has the length of gurari's `Shiur 25 (Perek 9 (2))` and sits in the chain: two independent sources agree.
- #128 (Vayechulu 1) is 0.7 s shorter than gurari's `ויכולו תרס"ו/Shiur 1 (41)`, too far for step 1, but the envelopes match at lag 0 (r 0.916): the same recording, trimmed at the end.
- #217 (Tanya 17 part A) is 33.7 s shorter than gurari's `Shiur 46 (Perek 17 (1))` and matches at a lag of 33 s (r 0.978): gurari's copy has 33 s more at the start.

**Wrong, or would have been.**
- #17 and #19 (Basi LeGani 5711 shiurim 2 and 4) have exactly the same length, 2,233.96 s, and so do gurari's Shiur 2 and Shiur 4. By duration alone each could be either. The chain order puts each with its own number, and the audio confirms it: #17–Shiur 2 r 0.847, #19–Shiur 4 r 0.796, while #17 against #19 does not correlate (r ≤ 0.19 at three offsets) [V]. These are two recordings cut at the same length, not a duplicate (see [catalog.md](catalog.md#anomalies)).
- #73 and #133 differ by only 0.085 s but are different recordings (r 0.056) [V]: a near-equal length on its own means nothing.
- #120 (Shaar Hayichud perek 7) and #131 (Likkutei Sichos 14, Vezos Habracha) match gurari files in the Yiddish Monsey collection (`אידיש - היכל מנחם מונסי/שער היחוד והאמונה/Shiur 15`, r 0.936; `לקוטי שיחות חלק יד ברכה .../Shiur 1 (1-4)`, r 0.813), 7–27 s apart in length. A guess from the English series names would have looked only at the English folders. Their `language` is gurari's `yi`.
- #5's 0.8 s gap to chassidus.com item 3891 (`משא הארון בכתף - #5`, Reb Shlomo Kaplan's Derech Mitzvosecha class, 3,194 s) is probably chance: HM lengths are whole seconds, and with 473 items of his a 1–2 s hit is likely [E]. Its title is unrelated, so it is tier C, and #5 is not uploaded until someone compares the audio (TODO).

## Re-running

```sh
MGOURARIE_SOURCE=<download folder> py mgourarie/scripts/crosswalk.py --audio   # fetches only pairs not cached
py mgourarie/scripts/crosswalk.py           # from the cache in raw/audio_check.json
py mgourarie/scripts/crosswalk.py --check   # rebuild and compare with the committed tables
```
