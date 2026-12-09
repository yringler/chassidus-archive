# Accounts API: `https://api.chassidus-content.com`

NestJS on Express, DigitalOcean App Platform behind Cloudflare. It serves accounts and per-user lists only; **no catalog data comes from here**. Endpoint paths were taken from the JS bundle. Only the unauthenticated calls were exercised; no account was created.

| Method & path | Auth | Purpose / observed |
|---|---|---|
| `GET /` | no | `All is fine` (health check) |
| `GET /user-messages?page=1&limit=5&isCurrentMessages=true` | no | Announcement pop-ups; returned `{"messages":[],"total":0}` |
| `POST /logger/frontend` | no | Client logs, body `{"logs":[…]}` → 201 |
| `POST /auth/sign-in`, `POST /auth/sign-up`, `auth/sign-out`, `POST /auth/forgot-password`, `POST /auth/tokens` (refresh), `GET /auth/email?email=` | – | Email/password accounts. The app stores `accessToken` and `refreshToken` in local storage. Not tested |
| `GET /user`, `PATCH users/{id}`, `DELETE /user`, `PUT /user/password`, `PUT /user/download-agreement` | yes | Profile, account, download agreement (401 when anonymous) |
| `GET/POST/DELETE soundtracks/saved[/{id}]` | yes | "Listen Later" list (`POST soundtracks/saved/11013` → 401 when anonymous) |
| `GET soundtracks/byTrackIds?trackIds=1,2,3` | yes | Batch item lookup for saved/history (401 when anonymous) |

Notes:
- The auth header format was not verified; it is presumably `Authorization: Bearer <accessToken>`.
- Errors are NestJS style: `{"status":404,"message":"Cannot GET /docs","timestamp":…,"path":…}`. There is no Swagger at `/docs`.
- Response headers include `x-powered-by: Express`, `cf-cache-status: BYPASS`, and a Cloudflare `__cf_bm` bot-management cookie.
- Listening history and progress are kept on the client (`USER_AUDIO` in local storage, up to 100 tracks), not on this server.
