# chassidus-archive

This is a monorepo for archiving and migrating Chassidus content. Each top-level folder is one project, and each project has a `README.md` index (plus an `index.json` where useful) so a person or an AI agent can find data quickly.

| Folder | What |
|---|---|
| [otzer/](otzer/README.md) | otzerhachassidus.com: a survey of hosting and structure, a full catalog of its 3,095 shiurim and ~9k audio files, and crawl scripts |
| [chassidus/](chassidus/README.md) | chassidus.com → chassidus-content.com (Heichal Menachem): stack, static JSON catalog API on Cloudflare R2, catalog structure and size estimates (~26k classes), MP3 hosting, enumeration plan |
| [unified/](unified/README.md) | One view of both archives: unified speakers, subjects, series and recordings, cross-site and within-site duplicate matches, misattribution flags, a review queue with hand-editable overrides, and a ranked list of recordings where a transcript would most improve the taxonomy |
