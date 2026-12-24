# Centillion Play — Desktop App

The desktop app is a thin Electron shell around https://play.centillion.page/
so it always runs the latest deployed game, with real fullscreen and
Pointer Lock.

## Run it (dev)

```bash
cd desktop
npm install
npm start
```

## Build installers

```bash
npm run dist:win    # Windows .exe installer (NSIS)
npm run dist:mac    # macOS .dmg
npm run dist:linux  # Linux AppImage
```

Installers land in `desktop/dist/`.

## Automatic builds

Pushing to `main` (or running the workflow manually) triggers
`.github/workflows/desktop.yml`, which builds Windows, macOS and Linux
installers on GitHub Actions and uploads them as workflow artifacts.
Tag a release (`v1.0.0`) to attach them to a GitHub Release.

## Point at a different URL

```bash
CENTILLION_PLAY_URL=http://localhost:8099/ npm start
```
