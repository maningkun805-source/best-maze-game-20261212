// world.js — turning a bare maze into a level: where the keeper starts, where
// the glowing exit, brass key, gems, thorn pits and patrolling sentries sit.
// Placement is seeded and deliberate: the key hides in a far dead end so the
// route bends, gems reward wrong turns, thorns punish the obvious shortcut,
// and sentries patrol real corridor routes the keeper must time or avoid.

import { levelConfig, REVEAL_DEPTH } from './config.js';
import { makeRng, shuffled } from './random.js';
import {
  generateMaze, bfsDistances, bfsPath, deadEnds, farthestCell,
  revealAround, idxOf, xOf, yOf,
} from './maze.js';

/**
 * Build one level. Same (level, seed) always builds the same hedge.
 * Returns everything the renderer and the game loop need, nothing they don't.
 */
export function createLevel(level, seed) {
  const cfg = levelConfig(level);
  const { cols, rows } = cfg;
  const rng = makeRng(seed * 2654435761 + level * 40503);
  const walls = generateMaze(cols, rows, rng, cfg.braid);

  const start = idxOf(cols, 0, rows - 1);                    // bottom-left gate
  const exit = farthestCell(walls, cols, rows, start, rng).idx;
  const distFromStart = bfsDistances(walls, cols, rows, start);
  const distFromExit = bfsDistances(walls, cols, rows, exit);
  const solution = bfsPath(walls, cols, rows, start, exit) || [start, exit];
  const onSolution = new Set(solution);
  const ends = deadEnds(walls, cols, rows).filter((i) => i !== start && i !== exit);
  const taken = new Set([start, exit]);

  // The brass key: a dead end far from the start AND off the direct route, so
  // fetching it is a real detour. On level 1 the exit is open and there is none.
  let keyCell = -1;
  if (cfg.lockedExit) {
    const candidates = ends
      .filter((i) => !onSolution.has(i))
      .sort((a, b) => (distFromStart[b] + distFromExit[b]) - (distFromStart[a] + distFromExit[a]));
    keyCell = candidates[0] ?? ends[0] ?? exit;
    taken.add(keyCell);
  }

  // Gems: a couple glint along the true route (a breadcrumb for the observant),
  // the rest hide in dead ends (a wrong turn that pays) and far corridors.
  const routeGems = [0.3, 0.62]
    .map((f) => solution[Math.floor(solution.length * f)])
    .filter((i) => i !== undefined && !taken.has(i));
  const gemSpots = routeGems
    .concat(shuffled(rng, ends.filter((i) => !taken.has(i))))
    .concat(shuffled(rng, farCells(distFromStart, cols * rows * 0.45)))
    .filter((i) => !taken.has(i));
  const gems = new Set();
  for (const spot of gemSpots) {
    if (gems.size >= cfg.gems) break;
    gems.add(spot); taken.add(spot);
  }

  // Thorn pits: on or beside the tempting route, never on the start's doorstep
  // and never unavoidable — braided loops mean there is always another way.
  const thornSpots = shuffled(rng, solution.slice(4, -3))
    .concat(shuffled(rng, farCells(distFromStart, cols * rows * 0.2)));
  const traps = new Set();
  for (const spot of thornSpots) {
    if (traps.size >= cfg.traps) break;
    if (taken.has(spot) || distFromStart[spot] < 5) continue;
    traps.add(spot); taken.add(spot);
  }

  // Sentries patrol a corridor route between two distant cells, ping-ponging.
  const sentries = [];
  for (let s = 0; s < cfg.sentries; s++) {
    const a = farthestCell(walls, cols, rows, start, rng).idx;
    const b = farthestCell(walls, cols, rows, a, rng).idx;
    const route = bfsPath(walls, cols, rows, a, b) || [a, b];
    sentries.push({
      route,
      at: (route.length * (0.25 + 0.5 * rng())) | 0, // position along route (float)
      dir: rng() < 0.5 ? 1 : -1,
      speed: cfg.sentrySpeed * (0.9 + rng() * 0.25),
      x: xOf(cols, route[0]), y: yOf(cols, route[0]),
    });
  }

  const explored = new Uint8Array(cols * rows);
  revealAround(walls, cols, rows, explored, start, REVEAL_DEPTH);

  return {
    cfg, level, seed, cols, rows, walls,
    start, exit, keyCell, gems, gemsTotal: gems.size, traps, sentries,
    solution, explored,
    timeLimit: cfg.timeLimit,
  };
}

/** Cells at least `minDist` corridor-steps from the start, for scatter placement. */
function farCells(distFromStart, minDist) {
  const out = [];
  for (let i = 0; i < distFromStart.length; i++) {
    if (distFromStart[i] >= minDist) out.push(i);
  }
  return out;
}

/** Advance every sentry along its patrol route by dt seconds. */
export function moveSentries(level, dt) {
  for (const s of level.sentries) {
    if (s.route.length < 2) continue;
    s.at += s.dir * s.speed * dt;
    if (s.at >= s.route.length - 1) { s.at = s.route.length - 1; s.dir = -1; }
    if (s.at <= 0) { s.at = 0; s.dir = 1; }
    const i = Math.min(Math.floor(s.at), s.route.length - 2);
    const f = s.at - i;
    const a = s.route[i], b = s.route[i + 1];
    s.x = xOf(level.cols, a) + (xOf(level.cols, b) - xOf(level.cols, a)) * f;
    s.y = yOf(level.cols, a) + (yOf(level.cols, b) - yOf(level.cols, a)) * f;
  }
}

/** Put a sentry at a chosen point of its route (used by screenshot setups). */
export function placeSentry(level, sentry, routeIndex) {
  sentry.at = Math.max(0, Math.min(routeIndex, sentry.route.length - 1));
  moveSentries(level, 0);
}
