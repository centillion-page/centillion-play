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
