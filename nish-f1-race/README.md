# Nish F1 Race

A platform-independent browser racing game built with Three.js and plain JavaScript. It runs in a modern browser on Windows, macOS, Linux, Android and iOS; no platform-specific game build is needed.

## Run in a browser

- Open `index.html` in a desktop browser for the online version.
- Open `nish-f1-race-offline.html` for the single-file edition. Its first run needs internet to save the 3D engine in the browser; later runs can work offline in that same browser.
- `src/` contains the readable split version of the game.

## Install as an app

Host this folder on an HTTPS web address, then open that address in a supported browser and choose its install or add-to-home-screen option. The web app manifest and service worker cache the game files and the 3D engine for later offline launches. Browser installation options vary by device. The `file://` edition remains available for desktop use but cannot register a service worker.

## Controls

ACC (Arrow Up / E), BRAKE (Space / Arrow Down), WINGS (W / Shift), camera (C). Touch controls are available on phones and tablets.

All team, driver and brand names in the game are made up.