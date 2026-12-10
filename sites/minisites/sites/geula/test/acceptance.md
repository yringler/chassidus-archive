# geula: acceptance (MS10, 2026-12-10, real data)

Build: selection **445** recordings, 287 h (spec 445 / 287 h); 105 pages (~85 [E], ×1.24); CSS 21.1 KB gzip; 1.9 MB.

- Daily piece: `today.json` covers 2026-12-01 to 2029-11-30 (1,096 dates); consecutive dates never repeat; the table is static, so two visitors on a date get the same page.
- English queue: R' Avtzon's digests 01–24 in number order, then R' Greenberg 1–24; Play all plays the first three in order (local stub audio).
- 0 broken internal links except `/geula/today`, which is the Worker's redirect, not a file. Outbound: 25 `/maamarim/m/<key>/` pages (all exist in the current dist; 43 rows are `piece:none` and have no page there), `/moadim/07-11/`, `/moadim/`, `/english/topics/moshiach/`.
- Side shelves (Beis HaMikdash 32, Techiyas HaMeisim 18, Galus 31, Bein HaMetzarim 166) come from the whole archive, outside the core count.
- Shots: home and the English queue, en/he × light/dark, in `shots/`.
