# Wick & Thicket — a lantern maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/maningkun805-source/best-maze-game-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/maningkun805-source/best-maze-game-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)


You keep the lantern. The hedge keeps everything else.

**Wick & Thicket** is an original maze game for desktop Chrome: guide the
lantern keeper through a procedurally grown hedge labyrinth, level after
level, before the lantern clock burns down. It is plain static files — open
`game/index.html` (or serve `game/` with any static server) and play offline.
No build step, no network requests, no libraries, no image or audio files:
every hedge, gem and sound is drawn or synthesized in code.

## How to play

- **Walk** with **WASD / arrow keys** (hold to keep going), or **click a
  corridor** to stroll there — hovering previews the route as dotted lantern
  light. You can only plan routes through corridors you have explored.
- **The explored map fills as you walk.** Your lantern floods light a few
  corridor steps around you, bending around corners but never through
  hedges; explored paths stay warm on the map, the rest stays night.
- **Reach the glowing EXIT** before the lantern time runs out. The exit is
  always marked — from level 2 it is padlocked, and the **brass key** hides
  in a far dead end, so the route bends.
- **Wrong turns cost, and sometimes pay.** Gems (+100) hide in dead ends;
  thorn pits steal 5 seconds; violet sentries patrol real corridor routes
  and a catch costs a lantern flame, 10 seconds, and a trip back to the gate.
  You have 3 flames for the whole run.
- Each level the hedge grows, gains loops, thorns and more sentries. Level
  clear pays a time bonus and up to 3 stars (finish / time to spare / tidy
  route). **P** pauses, **R** restarts the level, **M** mutes the
  synthesized WebAudio sound.

The run is timed and counted throughout: lantern time, steps, score, gems,
flames and map percentage are always on the sidebar.

## Source layout

| File | Job |
| --- | --- |
| `game/index.html` | Page shell and canvas |
| `game/src/config.js` | Every tunable number and colour, level scaling |
| `game/src/random.js` | Seeded PRNG and per-cell decoration hash |
| `game/src/maze.js` | Recursive-backtracker generation, braiding, BFS paths, lantern reveal |
| `game/src/world.js` | Level placement: exit, key, gems, thorns, sentry patrols |
| `game/src/render.js` | Drawing the hedge, keeper, sentries, exit, pickups |
| `game/src/hud.js` | Sidebar stats, explored map, legend, overlay screens |
| `game/src/input.js` | Keyboard/mouse intents, click-to-walk |
| `game/src/audio.js` | WebAudio oscillator sound effects |
| `game/src/shots.js` | Deterministic `?shot=cover\|play\|deep\|finish` screenshot staging |
| `game/src/main.js` | Game loop, movement, rules |
| `main.ts` | Hands the entry in: copies `game/` + `screenshots/`, writes `dossier.json` |
| `vendor/makefun-game.ts` | The kit's dossier library, unchanged |

## Screenshots

`screenshots/` holds four real renders of the game in headless Chrome
(1280×800), staged with the deterministic `?shot=` modes above: the cover
(level 3, key in hand), an early level-1 stroll, a deep level-5 hedge, and
the level-clear screen.
