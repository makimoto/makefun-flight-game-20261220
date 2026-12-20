# makefun-flight-game-20261220
[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/makimoto/makefun-flight-game-20261220/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/makimoto/makefun-flight-game-20261220/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**RedMesa Post — Canyon Mail Run** — an original flight game in plain
Canvas 2D (no engine, no libraries, no network). You fly the Mesa Hawk MH-1,
a sun-yellow low-wing taildragger mail plane, through red-rock canyon
country at midday: flat-topped mesas, a turquoise river, a railway, a
frontier town, and one plateau-top runway painted 36 with PAPI lights.

Three sorties with different jobs, plus free flight:

1. **Canyon Run** — six thick cyan rings threading the canyon, then land.
2. **River Mail** — seven rings along the river bends in a crosswind, plus
   two mail drops that only score released low over the marked fields.
3. **Mesa Return** — seven mesa rings in gusts on a light tank, where the
   touchdown grade counts triple.

The flight model rewards discipline: throttle against drag, a stall that
drops the nose (with horn), banked turns that cost speed, flaps and gear
that cost more, ground effect in the flare, fuel that burns with throttle,
damage from wing strikes and hard arrivals, and landings graded
SMOOTH / FIRM / HARD / CRASH on sink rate, bank, alignment and surface.
Chase view by default, a full cockpit view (six lit analogue gauges) on
**V**. The instrument panel always shows ALT / SPD / HDG in large numerals.

Controls: ↑ ↓ / W S climb & descend · ← → / A D bank · Shift / Ctrl power ·
G gear · F flaps · B brake · Space mail drop · V view · M mute · P pause ·
R retry leg · mouse also flies (drag to steer, wheel for power). Sound is
WebAudio synth only — engine, wind, ring chime, stall horn, touchdown thud.

## Run it

Build the dossier (copies `game/` and `screenshots/` to the output dir):

```
MAKEFUN_OUTPUT_DIR=out node main.ts
```

Then open `out/game/index.html` in a browser, or serve the folder:

```
node serve.ts            # serves ./game on http://127.0.0.1:8080 by default
```

Deterministic screenshot states for review: open the game with
`?shot=cover`, `?shot=cockpit`, `?shot=approach` or `?shot=landed`
(each accepts `&seed=7`); the frame is a real mid-sortie render and sets
`window.__shotReady` when settled.

## Layout

`game/src/` is split one job per file: `config` (tuning and palette),
`random` (seeded RNG), `terrain` (the canyon as functions), `flight` (the
MH-1 model), `missions` (sorties, drops and scoring), `render-terrain`
(pseudo-3D canyon), `render-aircraft` (the projected aeroplane),
`render-hud` (panel, gauges, cockpit, debrief), `audio`, `input`,
`shots` (staged screenshot states), `main` (boot and loop).
