# Contributing

Thanks for your interest in seasonfall!

## Getting started

You need Node.js 18 or newer.

```sh
npm install   # downloads the Electron binary (~100 MB) on first install
npm test      # unit tests for season resolution, particles, and CLI parsing
```

## Preview and run

```sh
npm run preview   # browser preview of the renderer at http://localhost:4173
npm start         # run the real desktop overlay
npm start -- --season autumn --density 1.5
```

In the browser preview, `?season=spring|summer|autumn|winter` forces a
season and `P` pauses. On the desktop, F9 toggles pause, the tray icon
(right-click near the system clock) offers pause/season/quit, and
Ctrl+C in the terminal stops the app.

## Style notes

- Seasonal tuning lives in `src/seasons.js` as data — balancing a
  season should be a data-only diff.
- `src/particles.js` is a pure simulation with no DOM/canvas access;
  the renderer in `src/renderer/` only draws the state it produces.
- Keep dependencies minimal: Electron is the only runtime dependency.

## Pull requests

Please run `npm test` before submitting, and include a screenshot or
short clip for any visual change.
