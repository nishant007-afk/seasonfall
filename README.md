# seasonfall

Seasonal falling leaves, cherry blossoms, snow and dandelion seeds,
as a transparent, click-through overlay that gently falls over your
whole desktop — and automatically switches with the seasons.

- **Spring** — cherry blossom petals drifting on a light breeze
- **Summer** — sunlit pollen motes and the odd drifting seed
- **Autumn** — red and gold leaves spiralling down
- **Winter** — layered snowfall, near flakes large, far flakes faint

It draws on a transparent always-on-top window that never takes focus
and forwards every click to the app underneath, so your desktop stays
fully usable while the weather happens around your windows. Particles
scatter softly around your mouse. No screen-recording permission is
needed on any platform.

## Preview

<table>
  <tr>
    <td><img src="docs/images/spring.png" alt="Cherry blossom petals falling" width="320"></td>
    <td><img src="docs/images/autumn.png" alt="Russet leaves falling" width="320"></td>
  </tr>
  <tr>
    <td><img src="docs/images/summer.png" alt="Golden pollen motes in sunlight" width="320"></td>
    <td><img src="docs/images/winter.png" alt="Snow falling" width="320"></td>
  </tr>
</table>

## Usage

No install needed:

```sh
npx seasonfall
```

Or install it:

```sh
npm i -g seasonfall
seasonfall
```

That runs the current season automatically, picked from the current
month every time you launch it. If you leave it running across a month
boundary, it switches to the new season by itself. Press **F9** to pause or
resume the falling particles, **Ctrl+C** in the terminal to stop, or
right-click the seasonfall tray icon near the system clock to pause,
switch season, or quit.

Works on Windows, macOS and Linux, across all monitors.

## Options

```
--season <name>      auto (default), spring, summer, autumn (fall), winter
--hemisphere <name>  north (default) or south — flips auto seasons by 6 months
--density <number>   particle density multiplier, 0.25 to 3 (default 1)
--wind <number>      extra sideways drift in px/s, -150 to 150 (default 0)
--speed <number>     fall speed multiplier, 0.25 to 3 (default 1)
--list               list seasons and exit
--version            print version and exit
--help               show help
```

Examples:

```sh
seasonfall --season winter                 # snow, whatever the date
npx seasonfall --season spring --density 1.5
seasonfall --wind -40 --speed 0.7          # drift left, slower
seasonfall --hemisphere south              # seasons flipped (e.g. Sydney)
```

## Programmatic use

`start(options)` spawns the overlay as a child process and returns it:

```js
const { start } = require('seasonfall');

const child = start({ season: 'winter', density: 1.5 });
// ...later
child.kill();
```

Pure helpers are also exported for reuse and testing:

```js
const { resolveSeason, SEASONS, parseArgs } = require('seasonfall');

resolveSeason({ season: 'auto', hemisphere: 'north', date: new Date() });
// -> 'spring' | 'summer' | 'autumn' | 'winter' depending on the date
```

## Browser preview

The overlay renderer is a plain canvas page, so you can preview any
season in a browser without launching Electron:

```sh
npm run preview
# http://localhost:4173/                  current season (auto)
# http://localhost:4173/?season=winter&density=1.5
```

In the preview, press **P** to pause. On the real desktop overlay the
pause key is **F9**.

## How it works

- `src/seasons.js` — all seasonal particle data (shapes, colours,
  speeds, counts). Tuning a season is a data-only change.
- `src/particles.js` — pure particle simulation (no DOM/canvas),
  testable in Node.
- `src/season-resolver.js` — meteorological season by month, with a
  southern-hemisphere flip.
- `assets/` — custom artwork sprites (watercolor petals, leaves,
  dandelion seeds, snowflake) with transparent backgrounds.
- `src/renderer/` — canvas renderer: artwork sprites with depth-of-field
  blur and motion trails, plus pollen motes and soft snow.
- `src/main.js` — Electron main process: one transparent,
  click-through, always-on-top window per display, plus the F9
  global pause shortcut.

## Requirements

- Node.js >= 18 (for the CLI / `npx`)
- Windows 10+, macOS 12+, or a modern Linux desktop

## License

MIT
