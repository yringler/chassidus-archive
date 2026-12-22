# chassidus-archive

This is a monorepo for archiving and migrating Chassidus content. Each top-level folder is one project, and each project has a `README.md` index (plus an `index.json` where useful) so a person or an AI agent can find data quickly.

| Folder | What |
|---|---|
| [otzer/](otzer/README.md) | otzerhachassidus.com: a survey of hosting and structure, a full catalog of its 3,095 shiurim and ~9k audio files, and crawl scripts |
| [chassidus/](chassidus/README.md) | chassidus.com → chassidus-content.com (Heichal Menachem): stack, static JSON catalog API on Cloudflare R2, catalog structure and size estimates (~26k classes), MP3 hosting, enumeration plan |
| [chabadorg/](chabadorg/README.md) | chabad.org Torah Texts: table-of-contents metadata (ids, titles, order, URLs) of 11 Chassidus books from its JSON API, incl. Melukat, Toras Menachem, Likkutei Sichos, Torah Ohr, Likkutei Torah, Hayom Yom. Metadata only |
| [chabadlibrary/](chabadlibrary/README.md) | chabadlibrary.org/books (Lubavitch library): book trees down to each maamar/sicha with date line, order and first page (Ayin-Beis, Melukat by printed volume, Toras Menachem 5710–5733, Rayatz SHM, Toras Shmuel …), plus six-word openings of selected maamarim. Metadata only |
| [unified/](unified/README.md) | One view of both archives: unified speakers, subjects, series and recordings, cross-site and within-site duplicate matches, misattribution flags, a review queue with hand-editable overrides, and a ranked list of recordings where a transcript would most improve the taxonomy |
| [gurari/](gurari/README.md) | Rabbi Gurari's shiurim (Yiddish/English) on a public Google Drive: 679 files, ~490 h. Catalog, review TODO, and a live mirror to R2 as normalized MP3s |
| [baras/](baras/README.md) | Rabbi Baras's classes (mostly English) on a public Google Drive: 199 files of mixed formats, ~100 h. Same structure as gurari |
| [mgourarie/](mgourarie/README.md) | Rabbi Gurari's shiurim on his Telegram channel t.me/mgourarie (same teacher as gurari/): 186 recordings, 173 already in gurari (crosswalk by duration and audio), 10 new ones (5.4 h) uploaded to R2 as normalized MP3s |
| [zichronos/](zichronos/README.md) | zichronos.app, "Zichronos of the Rebbe": stories of the Rebbe told by Rabbi Michoel A. Seligson. 916 recordings (492 listed: 228 full, 233 short, 31 Hebrew; ~176 h), 1,506 installments, Rabbi Seligson's 237-subject index, with each recording's month/day of the year, parts and audio metadata |
| [chasidut/](chasidut/README.md) | video.chasidut.net (behind chasidut.net): R' Chaim Shalom Deitsch's shiurim and other teachers' classes since 2009. Metadata catalog of all 12,104 items (~7,757 h) by category, subcategory and speaker, with media HEAD status and sizes, and an estimate of how much the archive lacks (at least ~3,800 h). Metadata only |
| [ytchassidus/](ytchassidus/README.md) | The @chassidus YouTube channel: shiurim and farbrengens of many teachers, 2013–2026. Metadata catalog of all 12,792 videos (10,484 h) from its listings, with speakers (78 teachers not in the archive) and an estimate of how much is new (~7,170 h, 6,757–7,822). Every video went through the audio check against the archive: 10,100 have an mp3 in R2, 2,692 are copies of recordings already held |
| [hebrewbooks/](hebrewbooks/README.md) | hebrewbooks.org: the Kehot table of contents (מפתח) of Hemshech Samach-Vav and Ayin-Beis, 154 maamarim with occasion and page, compared with our hand-made hemshech order (one small owner-approved capture; permission request pending) |
| [drive-sync/](drive-sync/README.md) | Tooling, not an archive: the re-runnable Drive → R2 sync and audio normalizer used by gurari/ and baras/ |
| [sites/](sites/README.md) | Design for four public websites on Cloudflare Workers over the data above: a prerendered static archive, an interactive explorer, a landing page and a mini-site collection, with one shared data layer. Design docs and build plan only; no site code yet |
| [downloader/](downloader/README.md) | Tooling, not an archive: a desktop app (Windows, Mac, Linux; .NET 10 + Avalonia) for finding shiurim in the archive by sefer, topic, day, speaker, series or search, and downloading the chosen ones. Reads the archive site's open data (`/data/v1/`); no download-everything button |
| [transcripts/](transcripts/README.md) | Speech models over the archive's audio on Kaggle (ivrit.ai Whisper turbo for Hebrew and Yiddish, Whisper turbo for English, VoxLingua107 language ID): the primary spoken language of every recording in every source, compared with the languages the data had, and the piece, parsha, sicha, day and speaker that the first 2 minutes settle. Derived fields only; a runner, runbook and apply list |

Adding a new source: [INGESTING.md](INGESTING.md).
