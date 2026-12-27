# Centillion Play — Android

WebView wrapper (package `page.centillion.play`) around the offline PWA build,
plus a native API client for `https://play.centillion.page/api/*` (see `../API.md`).

## Build in Android Studio
1. Open this `android/` folder in Android Studio (Giraffe+), let Gradle sync.
2. Copy the web build into `app/src/main/assets/`:
   `index.html`, `app.js`, `sw.js`, `manifest.webmanifest`, `favicon.svg`, `assets/`
   (from the repo root — all 123 games are embedded/procedural, so this is fully offline).
3. Run ▶ on a device/emulator, or Build → Build APK(s) / Generate Signed Bundle.

## JS bridge — `window.CentillionAndroid`
```js
CentillionAndroid?.version()          // "1.0.0"
CentillionAndroid?.haptic(30)         // vibrate ms
CentillionAndroid?.fullscreen(true)
CentillionAndroid?.share("Play Steal an Egg!", "https://play.centillion.page/")
CentillionAndroid?.setClerkToken(jwt) // enables authed native API calls
```

## Native API
`CentillionApi.kt`: `version()`, `games(topic, q)`, `game(id)`,
`leaderboard(gameId)`, `postScore(gameId, score, guestName)`, `chat()`, `me()`.

## Caveat
Clerk sign-in/chat need an https origin and may not work from `file://` assets;
guest + offline play works. For full online features load
`https://play.centillion.page/` in the WebView instead (one line in MainActivity).
