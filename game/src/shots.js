// shots.js — deterministic screenshot setups (?shot=cover|play|deep|finish).
// Each one builds a real mid-run state with a fixed seed: the keeper is walked
// along real corridors (exploring the map, collecting what is on the way), the
// clock is frozen, and the frame renders exactly the same every time. These are
// honest renders of the game's own code, staged at its most readable moments.

import { bfsDistances, bfsPath, revealAround, xOf, yOf } from './maze.js';
import { placeSentry } from './world.js';

/**
 * Stage `name` on `state`. `api.startLevel(level, seed)` resets the run state
 * for a fresh level; this module then walks the keeper into position.
 * Returns true when a shot was staged.
 */
export function applyShot(state, name, api) {
  const walk = (path, fraction, revealDepth = 4) => {
    const upto = Math.max(0, Math.min(path.length - 1, Math.round((path.length - 1) * fraction)));
    for (let i = 0; i <= upto; i++) {
      const idx = path[i];
      revealAround(state.level.walls, state.level.cols, state.level.rows,
        state.level.explored, idx, revealDepth);
      if (state.level.gems.has(idx)) { state.level.gems.delete(idx); state.gemsGot++; }
      if (idx === state.level.keyCell) state.hasKey = true;
    }
    const cell = path[upto];
    state.player.cell = cell;
    state.player.x = xOf(state.level.cols, cell);
    state.player.y = yOf(state.level.cols, cell);
    state.player.face = 1;
    state.steps = upto;
    return cell;
  };
  const routeViaKey = () => {
    const { level } = state;
    if (level.keyCell < 0) return level.solution;
    const toKey = bfsPath(level.walls, level.cols, level.rows, level.start, level.keyCell);
    const toExit = bfsPath(level.walls, level.cols, level.rows, level.keyCell, level.exit);
    return toKey.concat(toExit.slice(1));
  };
  // Preview like a real hover: only as far as explored corridors reach,
  // heading toward `target` — the dark never gives away its route.
  const previewTo = (target) => {
    const { level } = state;
    const distToTarget = bfsDistances(level.walls, level.cols, level.rows, target);
    const distFromPlayer = bfsDistances(level.walls, level.cols, level.rows, state.player.cell);
    let best = -1, bestScore = Infinity;
    for (let idx = 0; idx < level.explored.length; idx++) {
      if (!level.explored[idx] || distFromPlayer[idx] < 6) continue;
      const score = distToTarget[idx];
      if (score >= 0 && score < bestScore) { bestScore = score; best = idx; }
    }
    state.hoverPath = best >= 0
      ? bfsPath(level.walls, level.cols, level.rows, state.player.cell, best)
      : null;
  };
  const sentryNearPlayer = () => {
    // Park the first sentry a few route-steps from the keeper, in plain sight.
    const s = state.level.sentries[0];
    if (!s) return;
    let bestI = 0, bestD = Infinity;
    s.route.forEach((idx, i) => {
      const d = Math.hypot(xOf(state.level.cols, idx) - state.player.x,
        yOf(state.level.cols, idx) - state.player.y);
      if (d < bestD) { bestD = d; bestI = i; }
    });
    placeSentry(state.level, s, Math.min(bestI + 4, s.route.length - 1));
    revealAround(state.level.walls, state.level.cols, state.level.rows,
      state.level.explored, s.route[Math.round(s.at)], 3);
  };

  if (name === 'cover') {
    // Level 3, key in hand, two-thirds home: map half-painted, route previewed,
    // a sentry on patrol nearby, clock and score mid-run.
    api.startLevel(3, 51);
    state.score = 1450; state.best = 3200; state.flames = 3;
    walk(routeViaKey(), 0.66);
    state.timeLeft = 83;
    previewTo(state.level.exit);
    sentryNearPlayer();
    state.message = 'Key in hand — the EXIT is glowing. Mind the sentry!';
  } else if (name === 'play') {
    // Level 1, early steps: open exit, gems ahead, click-route preview showing.
    api.startLevel(1, 1);
    state.score = 200; state.best = 3200;
    walk(state.level.solution, 0.3);
    state.timeLeft = 58;
    const gem = [...state.level.gems][0];
    if (gem !== undefined) previewTo(gem);
    state.message = 'Click a corridor to walk there — or use WASD.';
  } else if (name === 'deep') {
    // Level 5, deep hedge: padlocked exit, no key yet, clock running low,
    // one flame already lost, thorns and sentries in play.
    api.startLevel(5, 7);
    state.score = 3980; state.best = 5200; state.flames = 2;
    const toKey = bfsPath(state.level.walls, state.level.cols, state.level.rows,
      state.level.start, state.level.keyCell);
    walk(toKey, 0.55);
    state.hasKey = false;
    state.timeLeft = 41;
    previewTo(state.level.keyCell);
    sentryNearPlayer();
    state.message = 'The EXIT is padlocked — the brass key is still out there.';
  } else if (name === 'finish') {
    // The moment after escaping level 2: stars, bonus, a well-painted map.
    api.startLevel(2, 1);
    state.score = 2100; state.best = 3200; state.flames = 3;
    walk(routeViaKey(), 1, 6);
    state.timeLeft = 57;
    state.lastBonus = 570;
    state.score += state.lastBonus;
    state.stars = 3;
    state.mode = 'complete';
  } else {
    return false;
  }
  state.shotMode = true;
  state.phase = 1.35; // fixed animation phase: same frame on every render
  if (state.mode !== 'complete') state.mode = 'playing';
  return true;
}
