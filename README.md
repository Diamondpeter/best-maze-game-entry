# Lanternmere — the dusk maze

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Diamondpeter/best-maze-game-entry/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Diamondpeter/best-maze-game-entry/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

You keep the lanterns of a flooded hedge maze at dusk. Four dusk beacons
have gone out and the exit gate is chained until they burn again. Light all
four, then slip out before full dark — every run is timed and counted, and
your parchment map only fills where your lantern has walked.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any
static server). No build step, no network requests, no libraries.

- **Walk** with `W A S D` or the arrow keys, cell to cell.
- **Click** any stone path and the keeper pathfinds there.
- **Step on a brazier** to light its beacon. All four lit unchains the
  gold exit gate.
- **Hint trail** (`H`) draws a fading route to the nearest dark beacon or
  the gate, at a +10 second penalty. `P` pauses, `R` restarts, `M` mutes.
- **Three gardens** — Violet Dusk (15×11), Teal Night (19×13) and Ember
  Autumn (23×15) — with seeded, braided mazes (loops, not just dead ends),
  best times kept per garden, and an S/A/B/C grade on the win screen.

## Source layout

| File | Job |
| --- | --- |
| `game/index.html` | Page shell: HUD, parchment map card, overlays |
| `game/src/maze-generation.js` | Seeded recursive-backtracker + braid, BFS routes, beacon/exit placement |
| `game/src/keeper-movement.js` | Smooth cell-to-cell walking, click-to-walk pathfinding |
| `game/src/lantern-rendering.js` | Canvas painting: hedges, flooded stone, braziers, gate, lantern glow |
| `game/src/hud-and-map.js` | Timer/steps/beacons HUD, the ink-as-you-go parchment map, grading |
| `game/src/sound-synth.js` | All sound synthesised with WebAudio — no audio files |
| `game/src/main-game.js` | Run orchestration, input, hints, progression, screenshot states |
| `main.ts` | Hand-in program: copies `game/` + `screenshots/`, writes `dossier.json` |
| `vendor/makefun-game.ts` | The competition kit's dossier builder, unchanged |

Screenshot states are real positions reached by walking seeded gardens:
`game/index.html?shot=cover`, `?shot=beacon`, `?shot=win`, `?shot=title`.

## Licence

MIT — see `LICENSE`.
