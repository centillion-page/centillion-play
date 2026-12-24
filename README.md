# centillion-play

Centillion Play : A Roblox Alt, Open Sourced

Play blocky worlds in the browser, and convert your own Roblox places
(.rbxl / .rbxlx) into `.cworld.json` worlds on your device.

Live: https://play.centillion.page/

## Updating the site (the easy way)

This repo is connected to Cloudflare Pages. To update play.centillion.page:

1. Change files in this repo (or replace `index.html` / `assets/` with a
   fresh export from the Centillion Play Space: Docs → Export for
   Cloudflare Pages, then unzip over this folder).
2. Commit and push to `main`.
3. Cloudflare Pages builds and deploys automatically. No zip upload,
   no dashboard dragging.

That's it. Push = deploy.

## Cloudflare Pages settings (already set up)

- Framework preset: None
- Build command: (empty)
- Build output directory: `/` (root — `index.html` is at the repo root)
- Custom domain: `play.centillion.page`

## What's in here

- `index.html` — the whole Centillion Play app (Home / Discover / Create /
  Avatar / Convert / Play)
- `assets/` — the 8 playable worlds (`.cworld.json`), `converter.js`,
  `player.js`, Three.js, fzstd
- `_headers` — Cloudflare Pages response headers
- `favicon.svg`, `robots.txt`

## Notes

- Everything runs client-side. Converting a place file happens on the
  visitor's device; nothing is uploaded.
- Avatar and coins are session-only for now.
- Play uses real fullscreen + Pointer Lock, which is why it lives on its
  own domain instead of inside a frame.

## Update — 2026-12-24

Centillion Play is now a platform, all live at https://play.centillion.page/ :

- **9 games** incl. Steal an Egg (bots steal/slap, upgrades), Crossroads,
  Chaos Canyon and six Centillion Originals
- **Shop** — spendable credits, 23 items, persistent balance/items/badges
- **Centillion Studio** — world editor with toolbox, explorer, properties,
  playtest, publish to Discover, `.cworld.json` export/import
- **Scripts** — sandboxed part scripting with templates + Output console
- **Accounts** — Clerk Sign Up / Login (Centillion Ring, same account as
  ai.centillion.page); guest play always works
- **Chat + moderation** — Global/per-game rooms, profanity + personal-info
  filtering, report/block, mod delete/mute/ban + reports queue
- **Desktop app** — Electron shell in `desktop/` (`npm start`,
  `npm run dist:win` for a Windows installer)
- **Backend** — Cloudflare Worker (`src/worker.js`) with Durable Object
  storage for chat/moderation/cloud profiles. No D1/database setup needed.
- Full-page game with fullscreen + Pointer Lock (bloxd.io-style)

Push to `main` = deploy to play.centillion.page.
