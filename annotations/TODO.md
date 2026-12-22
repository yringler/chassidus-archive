# TODO: annotations

What waits for the transcripts, or for a person. Move an answered item to **Done**, with the date.

## When the transcripts are in

1. **Settle the maamar of 36 recordings whose titles don't say it** (owner, 2026-12-22: probably settled by the transcripts). Each title fits two or three maamarim, and until now only listening could tell. No recording below had a full transcript on 2026-12-22. An agent reads the start of the transcript, and the place where the class opens the text, beside the maamarim it could be, and says which, with the quote that shows it. Where the transcript doesn't settle it, the recording stays here for a person.

   | Recordings | Filed on now | Which is it? |
   |---|---|---|
   | 48847 | ושאבתם מים בששון (ב) | [(א)](https://www.chabad.org/7441217) or [(ב)](https://www.chabad.org/7441218). Its opening minutes say that two begin alike |
   | 47442 | בהעלותך את הנרות (א) | [(א)](https://www.chabad.org/7441091) or [(ב)](https://www.chabad.org/7441093) |
   | 47949 | צו את בני ישראל (א) | [(א)](https://www.chabad.org/7441134) or [(ב)](https://www.chabad.org/7441136) |
   | 45297 | וידבר ה׳ (Bamidbar) | the first or the second of these words in Bamidbar; unified has one piece for both |
   | 48379 | תקעו בחדש שופר (א) | [(א)](https://www.chabad.org/7441201) or [(ב)](https://www.chabad.org/7441202) |
   | 2212, 1003551–1003553 | ביום השמיני עצרת (Shemini Atzeres) | Likkutei Torah has two there; unified has one piece for both, with no link |
   | chasidut.net 14810, 14812, 14814, 14815 | nothing | אלה מסעי [(א)](https://www.chabad.org/7441144), [(ב)](https://www.chabad.org/7441145) or [(ג)](https://www.chabad.org/7441147) |
   | chasidut.net 8814, 9577 | כי ביום הזה יכפר (א) | [(א)](https://www.chabad.org/7441042) or [(ב)](https://www.chabad.org/7441043) |
   | 6482 (the Rebbe himself) | באתי לגני 5733, מאמר א׳ | מאמר א׳ or מאמר ב׳ of 10 Shevat 5733 |
   | 1045773, 1045775–1045780 | Likkutei Sichos 20, 19 Kislev, no number | which sicha of that volume |
   | 1002532–1002543, 1009450 | זאת חוקת 5729 (Melukat) | that maamar, or another: otzer tags them Parshas Parah, and Melukat's is of Chukas-Balak |

   **Where the answer goes:** main archive, `unified/data/overrides/pieces.json` (`rids`; `label_he` when the maamar has no piece yet), then `unified/scripts/build.py`; chasidut.net, `items` in `chasidut/data/archive_map.json`, then `chasidut/scripts/archive_ids.py`. Then the rebuilds that follow, and the "Still open" table of [../texts/docs/data-errors.md](../texts/docs/data-errors.md).

   The same read can check every other recording filed by an opening that two maamarim share, not only these.

## Done
