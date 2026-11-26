# EMBERWING — Valley Firebomber (v2, real 3D)

[![best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/Riial/makefun-flight-game-v2/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/Riial/makefun-flight-game-v2/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

A water-bomber flight game in a dusk valley, rendered in hand-written
WebGL — no engine, no library. Fly the rings, douse the fires, bring
the crates home.

## Play

Open `game/index.html` in a browser, or serve the repo root:

```sh
node serve.ts --port 8080
# then open http://localhost:8080/index.html
```

## Controls

- **W / S** — throttle up / down
- **↑ / ↓** — pitch
- **← / →** — bank (turn)
- **Q / E** — rudder
- **Space** — scoop water over the lake / drop water or a crate
- **F** — flaps
- **C** — camera (chase / close / far)
- **P** — pause, **M** — mute, **R** — back to the menu

## Missions

1. **Ring Run** — thread six gold rings down the valley, then land on the
   main strip.
2. **Fire Line** — scoop water from the lake, douse all three fire fronts,
   then land on the main strip.
3. **Ridge Rescue** — drop a supply crate inside each marked circle on the
   east ridge, then land on the short strip.

## Screenshots

Deterministic states for the dossier, via `?shot=`:

- `?shot=cover&seed=1` — ring run, ring 2 of 6 ahead
- `?shot=fire&seed=1` — fire line, mid-drop over the first front
- `?shot=approach&seed=1` — short final to the main strip, flaps down
- `?shot=menu&seed=1` — mission select over the valley

`?autotest=1` flies mission 1 hands-free and reports the result in
`document.title` and a `<pre id="autotest">` node.

## Tech

Zero dependencies. WebGL1 with hand-written shaders (Lambert sun +
dusk fog + specular lake glint), a heightmap terrain mesh, a low-poly
plane built from prisms, and a DOM HUD. One file, one job: `game/src/`
holds `config`, `input`, `physics`, `world`, `render`, `missions`,
`audio`, `shots`, and `main`.

## License

MIT.
