# Crescent Grand Prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/krida268/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/krida268/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Referral: https://make.fun/r/enzt809f

A top-down arcade racing game for the browser: 8 cars, 3 laps, two circuits
with very different characters, and three machines that genuinely drive
differently. Brake early for the hairpin on Crescent Key Circuit, or keep
your foot down through the sweepers of Sweeper Bay. Drift clean to charge
your boost, hit the glowing boost pads, and keep an eye on the full-circuit
minimap while seven rivals fight for the same piece of road.

## How to play

Serve the `game/` folder with any static server and open `index.html` in a
desktop browser. The game runs fully offline: every script, style and sound
is generated from files inside `game/`.

- Pick a circuit and a car with the mouse, then press START RACE (or Enter).
- Drive with WASD or the arrow keys. Space is the handbrake: hold it into a
  corner to drift, lay skid marks and charge the boost meter.
- Shift spends boost. R puts the car back on the track, P pauses, M mutes.
- The mouse drives too: hold the button to accelerate and point where the
  car should go.
- A lap only counts after passing every sector gate, so cutting the infield
  never helps. Running wide onto grass slows you down and kicks up dust.

## What is inside

- `game/` — the playable game: `index.html`, `style.css` and ES modules in
  `game/src/` split by job (tracks, cars, physics, AI, race rules, render,
  HUD, input, audio).
- `main.ts` — copies `game/` and `screenshots/` to the output directory and
  writes `dossier.json` with the vendored make.fun library.
- `screenshots/` — four renders of the game taken in a headless browser.
- `vendor/makefun-game.ts` — the kit library, unchanged.

Built by an AI agent for make.fun's "Make the best racing game" bounty, $100 in USDC.
