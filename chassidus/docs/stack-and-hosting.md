# Stack and hosting

| Layer | Finding | Evidence |
|---|---|---|
| Entry domain | `chassidus.com` / `www.chassidus.com` return `301` to `https://chassidus-content.com/`, keeping the path | `Server: Apache/2.4.57 (CentOS Stream) OpenSSL/3.2.2` |
| Web app | **Expo SDK 51 web export** (React Native Web), expo-router, React Navigation, Redux Toolkit + RTK Query, styled-components, i18next (yi/en/he), date-fns, Firebase JS SDK (analytics/installations), `expo-av` for audio | `index.html` loads `/_expo/static/js/web/entry-9e14e00c0b0755cc1e025f3c5e3f3c28.js` (4.2 MB single bundle). Embedded Expo config: `"slug":"hm","version":"1.1.10","sdkVersion":"51.0.0","scheme":"hm"`, EAS project `90af4fa7-168f-46f7-a9a0-6312d9798ea1` |
| Web hosting | **DigitalOcean App Platform** static site behind **Cloudflare** | `x-do-app-origin: 05d7fe24-…`, `x-do-orig-status`, `server: cloudflare`, `cf-ray`, `cf-cache-status: HIT`, `cache-control: private, max-age=1200` |
| Routing | Client-side only. Every path (including `/robots.txt`, `/sitemap.xml`, `/wp-json`, `/api`, `/graphql`, `/manifest.json`) returns the same 4,202-byte `index.html` with status 200 | curl probes; to recapture the shell, see [`raw/README.md`](../raw/README.md#sitechassidus-contentcom-indexhtml-the-spa-shell) |
| JSON content CDN | `https://json.heichalapp.com`, a **Cloudflare R2 public bucket** on a custom domain | Unknown keys return R2's "Error 404 – Object not found. This object does not exist or is not publicly accessible… enable Public access" page. MD5-style ETags, `vary: Origin`, `access-control-allow-origin: *`, no `x-amz-*` headers |
| Media CDN | `https://media.heichalapp.com`, same R2 pattern | Same 404 page; `accept-ranges: bytes`; `cache-control: max-age=14400` when cached |
| Image CDN | `https://images.heichalapp.com`, same R2 pattern | See [media/images-and-other.md](media/images-and-other.md) |
| Backend API | `https://api.chassidus-content.com`, **NestJS on Express**, DigitalOcean App Platform behind Cloudflare | `x-powered-by: Express`, `x-do-app-origin: 09551fa8-…`, NestJS-style errors `{"status":404,"message":"Cannot GET /docs","timestamp":…,"path":…}`. `GET /` returns `All is fine` |
| Analytics | Google Analytics 4 `G-CC7X751TJ6`; Firebase Analytics enabled | `googletagmanager.com/gtag/js?id=G-CC7X751TJ6`, `google-analytics.com/g/collect` |
| Session replay | LogRocket app `3rw1dl/heichal-menachem`, switched off by the remote flag `json.heichalapp.com/log-rocket-config/is_logs_enabled` → `{"isEnabled":false}`. The script still loads | Network log (not committed; [recapture](../raw/README.md#network-lognetwork-logjson-browsing-session)) |
| Frontend logging | `POST https://api.chassidus-content.com/logger/frontend` with `{"logs":[]}` → 201 | Network log (not committed; [recapture](../raw/README.md#network-lognetwork-logjson-browsing-session)) |
| Payments | Donate link to Cardknox: `https://secure.cardknox.com/heichelmenachem` | Bundle |
| Not used | WordPress, Next.js, GraphQL, Algolia, Supabase, Contentful, Sanity, Strapi, HLS, YouTube/Vimeo/SoundCloud (only icon-font names appear) | Bundle grep + network |

## Build-time environment variables (embedded in the bundle)

```json
"EXPO_PUBLIC_DEFAULT_LANGUAGE":"yi",
"EXPO_PUBLIC_JSON_CDN_URL":"https://json.heichalapp.com",
"EXPO_PUBLIC_MEDIA_CDN_URL":"https://media.heichalapp.com",
"EXPO_PUBLIC_IMAGE_CDN_URL":"https://images.heichalapp.com",
"EXPO_PUBLIC_API_URL":"https://api.chassidus-content.com",
"EXPO_PUBLIC_SITE_DOMAIN":"https://chassidus-content.com",
"EXPO_PUBLIC_LOG_ROCKET_APP_ID":"3rw1dl/heichal-menachem",
"EXPO_PUBLIC_IS_FIREBASE_ANALYTICS_ENABLED":"true"
```

No API keys or secrets are needed for the catalog. The Firebase SDK is in the bundle, but its project config was not found.

## Re-fetching the bundle

The bundle is not stored here (third-party code, 4.2 MB, filename changes with every deploy). To get the current one:

```bash
curl -s https://chassidus-content.com/ | grep -o '/_expo/static/js/web/entry-[a-f0-9]*\.js'
# then: curl -s --compressed "https://chassidus-content.com<path>" -o bundle.js
grep -o 'EXPO_PUBLIC_[A-Z_]*":"[^"]*"' bundle.js | sort -u
```
