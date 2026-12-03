# neon-midnight-circuit

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Ajot00/neon-midnight-circuit/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Ajot00/neon-midnight-circuit/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

NEON MIDNIGHT CIRCUIT — a top-down night circuit racer. Three laps under the
floodlights on a neon-edged loop with a hairpin, an S-curve complex and a fast
sweeper. Six cars, eight glowing boost pads, off-track slowdown, barrier
scrapes with sparks, and a boost combo that pays for brave driving. All art is
procedural canvas, all sound is synthesised WebAudio; the game runs offline
from its own files.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — arrows or WASD to drive, Enter to start,
R to restart, M to mute, Esc for the title screen. No input? The demo race
starts by itself after a few seconds on the title screen.

## How it plays

- **3 laps, 6 racers.** You start last (6th); the race is an overtake story.
- **Corners reward braking early.** The hairpin and the S-curves punish
  flat-out driving; the sweeper rewards carrying speed.
- **8 boost pads** on the racing line. Each one fires a boost and grows the
  BOOST COMBO; a near-miss overtake grows it too. The combo pays points, so
  brave lines pay and timid ones do not.
- **Off the road you bog down** (grass and runoff cut your top speed hard)
  and the barriers scrape sparks off your paint and bleed speed.
- **5 AI rivals with their own personalities** — top speed, corner nerve and
  mistake rate — plus mild rubber-banding, so the field stays close for a
  whole race. Checkpoints plus the checkered line stop lap-cutting: a lap
  only counts when every checkpoint was passed in order.
- **Live numbers everywhere:** lap, speed in km/h, position, race time, best
  lap, last-lap delta, points, boost combo — and a minimap with all six cars.

## Files

- `game/index.html` — page shell + HUD overlay
- `game/src/track.js` — the circuit: spline, road, checkpoints, boost pads, stands
- `game/src/physics.js` — car physics: accel, drift, off-track, barriers, boost
- `game/src/ai.js` — rival drivers: racing line, skill, mistakes, rubber-banding
- `game/src/race.js` — countdown, laps, positions, timing, combo scoring, results
- `game/src/render.js` — canvas renderer: track, cars, headlights, minimap
- `game/src/audio.js` — synthesised engine, boost, scrape and beeps
- `game/src/input.js` — keyboard + mouse input
- `game/src/attract.js` — demo autopilot (plays the real game, same input path)
- `game/src/main.js` — game loop and wiring
- `main.ts` — entry program: copies game/ + screenshots/ to /output, writes dossier.json
