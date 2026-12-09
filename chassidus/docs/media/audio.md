# Audio hosting and storage

## Where

`https://media.heichalapp.com`, a Cloudflare R2 public bucket on a custom domain. Evidence: R2's "Object not found … enable Public access" 404 page, `server: cloudflare`, MD5 ETags, no S3 or other origin headers.

## URL pattern

```
https://media.heichalapp.com/{filePath}{fileName}.mp3

filePath = "{first two digits of id}/{id}/"   100 → "10/100/", 6446 → "64/6446/", 11013 → "11/11013/", 49198 → "49/49198/"
fileName = per-item slug from the JSON; NOT derivable from the id
           e.g. "6-21_toldos_vsipurim_the_rebbe_maharash_reb_yosef_wineberg_sywr06_part_21"
```

- Take both values from the item JSON (`/items/{id}` or any `/categories/{id}/pages/{n}` entry). The bundle builds the URL exactly as `` `${MEDIA_CDN}/${filePath}${fileName}.mp3` ``.
- `fileName` can contain `'` and `,`, so percent-encode it.
- Link items (`linkType != null`) have no file; follow `linkTarget`.

```bash
curl -s --compressed https://json.heichalapp.com/items/11013 \
  | jq -r '"https://media.heichalapp.com/" + .filePath + (.fileName|@uri) + ".mp3"'
curl -I "https://media.heichalapp.com/11/11013/6-21_toldos_vsipurim_the_rebbe_maharash_reb_yosef_wineberg_sywr06_part_21.mp3"
# → 200, audio/mpeg, content-length 9061704, accept-ranges: bytes
```

```ts
function audioUrl(item: { filePath: string | null; fileName: string | null }): string | null {
  if (item.filePath === null || item.fileName === null) return null; // link item
  return `https://media.heichalapp.com/${item.filePath}${encodeURIComponent(item.fileName)}.mp3`;
}
```

## Access

The URLs are public and permanent: not signed, no expiry, no token or cookie. A plain `curl -I` returns 200; the browser fetches them with only a `Range: bytes=0-` header.

## Format

Three files were checked with 4 KB Range requests and `file`: all MPEG-1 Layer III, **64 kbps CBR, 44.1 kHz, mono**, with an ID3v2.3 tag. Sizes: 9,061,704 bytes for 1,132 s (exactly 64 kbps), 9,454,717 bytes, 2,433,583 bytes. `Last-Modified` is around June 2024 for the bulk upload.

## Delivery

Progressive download over HTTP Range (`206 Partial Content`, `content-range: bytes 0-9061703/9061704`), played by `expo-av`. **No HLS/DASH.** Cached MP3s show `cf-cache-status: HIT`, `cache-control: max-age=14400`.

## Download policy

- There is no separate download URL. The app's Download button saves the same MP3.
- On web, it first requires sign-in (`SIGN_IN_BEFORE_PROCEED` modal) and acceptance of the download agreement (`PUT /user/download-agreement`).
- `isAllowDownload:false` (seen on recordings of the Rebbe) hides the button. This is UI policy only; the file stays publicly fetchable.

<a id="legal"></a>
## Legal

The download agreement says the shiurim are owned by Heichel Menachem, may be downloaded for private use only, and may not be used for publishing or marketing. Get permission before redistributing or bulk-mirroring.

## Not present

No video, no RSS/podcast feed (nothing in the bundle or on any domain).
