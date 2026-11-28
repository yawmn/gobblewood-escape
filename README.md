[![make.fun · turkey-run-game-01](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![rank](https://make.fun/badge/turkey-run-game-01/yawmn/gobblewood-escape/rank.svg)](https://make.fun/bounty/turkey-run-game-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![reward](https://make.fun/badge/turkey-run-game-01/yawmn/gobblewood-escape/reward.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)

# Gobblewood Escape

A turkey escape game for the [Make.fun bounty "Make the best turkey escape game"](https://make.fun/bounty/turkey-run-game-01) (`turkey-run-game-01`).

**Gus the turkey sprints 1,500 m from the farmhouse to Gobblewood forest at dusk, outrunning the farmer.** Thanksgiving is coming. The farmer is coming faster. Jump the fences, slide under the carving knives, dodge the ovens, hide in the haystacks — and don't get caught.

## How to play

- **Space / ↑ / click** — jump (hold for a higher jump)
- **↓ / S** — slide under the carving knives, or hold near a big haystack to **hide** inside it: the world freezes, the farmer loses ground (+3 m/s), but you stop gaining distance. Release ↓ or jump to slip out (max 3 s per hide).
- **P** — pause, **M** — mute, **R** — restart after a run ends

Three lives. Every hit costs a life and lets the farmer close 12 m; stay clean for 4 s and the gap opens back up. If the farmer reaches you, you're caught. Reach 1,500 m and Thanksgiving is cancelled.

- Corn **+10**, pumpkin **+25**, escaping **+500**
- Four phases: Farmyard (0–300 m), Cornfield (300–650 m), The Barn (650–1,000 m, haystacks to hide in), Forest Edge (1,000–1,500 m)
- Speed rises from 6.5 to 11 m/s as you run

## Run it

No build step, no network. Serve the `game/` folder with any static server and open it:

```sh
npx serve game
# or: python3 -m http.server --directory game
```

Deterministic screenshots: `game/index.html?shot=start|play|win|end&seed=1` renders a fixed frame (used for the bounty screenshots).

## Tech

Vanilla JS + Canvas 2D, ES modules. No framework, no build step, no external assets — everything (art, sound, level) is procedural. The simulation (`game/src/world.js`) is pure and importable in Node, so the same code is unit-tested headlessly and driven by a Playwright bot that plays the real game with the real keyboard.

## Files

- `game/` — the game (static, offline)
- `game/src/world.js` — pure simulation (step, spawner, collisions, scoring)
- `game/src/render.js` — Canvas 2D renderer (dusk palette, parallax, particles)
- `game/src/shots.js` — deterministic shot driver + autopilot used by QA
- `tools/sim-test.mjs` — headless sim tests (12 checks, run with `node tools/sim-test.mjs`)
- `screenshots/` — 4 bounty screenshots (title, play, win, caught)
- `main.ts` — Make.fun submission bundle (kit hand-in logic)
- `vendor/makefun-game.ts` — kit file, unchanged

## QA

- Headless sim: 12/12 pass
- Playwright bot playtest: wins the full 1,500 m run (3,092 steps, 3 lives kept, 1 hide used, 0 softlocks)
- Input latency (cold start): ~18 ms (budget 100 ms)
- 60 FPS on full Chromium, 0 console errors, 0 external requests
- Screenshots: deterministic, 0.00% pixel diff on re-render

## License

MIT
