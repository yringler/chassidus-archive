# Images and other content types

## Images: `https://images.heichalapp.com` (R2)

| URL | Content |
|---|---|
| `/authors/{authorId}` | Speaker photo, JPEG or PNG, **no file extension**. `/authors/0` is a placeholder |
| `/categories/{sectionId}.png` | Sidebar section icons (e.g. `104.png`) |

## Text, PDF, transcripts

None. Items have `hasBookVersion: true/false` and the player shows a "View Sefer" button, but its handler opens a "feature is not available yet" modal (`ModalContent.FEATURE_IS_NOT_AVAILABLE`). No book or PDF URLs exist.

## Static info

The About page links to Google Drive (publications folder, photos, a "Chassidus Via Telephone" PDF). These links are hardcoded in the bundle.

## Video, RSS, podcasts

None found.
