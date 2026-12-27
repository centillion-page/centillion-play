# Centillion Play API

Base: `https://play.centillion.page/api` · JSON · Auth: `Authorization: Bearer <Clerk session JWT>`
(signature verified server-side against Clerk JWKS, RS256).

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/version` | – | api/app version, game count, min Android version |
| GET | `/api/games?topic=&source=&q=` | – | 123-game catalog (23 builtin + 100 Mega Drop) |
| GET | `/api/games/:id` | – | one game, e.g. `candy-gem-scramble` |
| POST | `/api/scores` | Clerk or `guestName` | `{gameId, score, guestName?}` → `{ok, best, verified}` |
| GET | `/api/leaderboard/:game?limit=20` | – | best score per player, ranked |
| GET/POST | `/api/chat?room=&after=` | Clerk or guest | existing chat |
| POST | `/api/chat/report` | – | existing |
| GET | `/api/me` · PUT `/api/me/profile` | Clerk | existing cloud profile |
| GET | `/api/users/:username` | – | existing public profile |
| GET/POST | `/api/mod/reports` · `/api/mod/action` | mod | existing moderation |

Example:
```sh
curl https://play.centillion.page/api/games?topic=candy
curl -X POST https://play.centillion.page/api/scores -H 'content-type: application/json' \
  -d '{"gameId":"candy-gem-scramble","score":120,"guestName":"Akira"}'
curl https://play.centillion.page/api/leaderboard/candy-gem-scramble
```
