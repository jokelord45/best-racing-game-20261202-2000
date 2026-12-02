# EMBER CIRCUIT

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/jokelord45/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/jokelord45/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Out-brake the field on the Cinder Loop. EMBER CIRCUIT is an original top-down
stock-car racer: three laps against three rivals — MIRA, KODA and VEX — on a
track with a hairpin, an S through the infield and a fast sweeper. Corners
reward braking early (flat-out through the hairpin runs you wide onto the
grass), the field gets quicker every lap, and rivals step aside to pass when
you hold them up.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network
requests: `game/` is plain static files.

## How to play

- **↑ / W** — accelerate · **↓ / S** — brake / reverse
- **← → / A D** — steer
- **P** — pause · **R** — instant restart · **Enter** — race / back to title

Three laps, checkered start line, live position (P1–P4), lap and best-lap
times, speed in km/h, sector dots, and a minimap. Off the track the grass
slows you hard; turn around and the game calls WRONG WAY. Finish all three
laps for the full results table.

## Files

- `game/src/config.js` — track shape, car tuning, rival pace
- `game/src/track.js` — the Cinder Loop centreline and lap progress
- `game/src/car.js` — car physics: braking, understeer, grass, collisions
- `game/src/rivals.js` — rival drivers: racing line, braking, overtaking
- `game/src/race.js` — race state: countdown, laps, timing, positions
- `game/src/render.js` — track, cars, HUD, minimap, screens
- `game/src/input.js` — keyboard and click input
- `game/src/shots.js` — staged screenshot scenes (real races, autopilot)
- `game/src/random.js` — seeded random numbers
- `game/src/main.js` — boot and the one loop
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

---

<sub>Entered on [make.fun](https://make.fun/?ref=jokelord50&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
