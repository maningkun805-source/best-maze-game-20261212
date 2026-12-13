// maze.js — growing the hedge and answering questions about it.
// A maze is a flat array of wall bitmasks (N=1, E=2, S=4, W=8), one per cell,
// indexed idx = y * cols + x. Generation is a recursive backtracker, then a
// "braid" pass knocks some dead ends into loops so routes can be chosen —
// and so a thorn pit on one corridor can be walked around on another.

import { DIRS } from './config.js';
import { randInt, shuffled } from './random.js';

export const idxOf = (cols, x, y) => y * cols + x;
export const xOf = (cols, idx) => idx % cols;
export const yOf = (cols, idx) => Math.floor(idx / cols);

/**
 * Grow a maze of cols × rows. `braid` (0..1) is the share of dead ends that get
 * an extra opening, turning the perfect maze into one with loops and choices.
 */
export function generateMaze(cols, rows, rng, braid = 0.12) {
  const walls = new Array(cols * rows).fill(15); // every hedge standing
  const visited = new Uint8Array(cols * rows);
  const stack = [0];
  visited[0] = 1;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const cx = xOf(cols, cur), cy = yOf(cols, cur);
    const options = [];
    for (const d of DIRS) {
      const nx = cx + d.dx, ny = cy + d.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (!visited[idxOf(cols, nx, ny)]) options.push(d);
    }
    if (!options.length) { stack.pop(); continue; }
    const d = options[randInt(rng, options.length)];
    const nxt = idxOf(cols, cx + d.dx, cy + d.dy);
    walls[cur] &= ~d.bit;
    walls[nxt] &= ~d.opposite;
    visited[nxt] = 1;
    stack.push(nxt);
  }
  braidDeadEnds(walls, cols, rows, rng, braid);
  return walls;
}

/** Knock a second opening into a share of the dead ends, making loops. */
function braidDeadEnds(walls, cols, rows, rng, braid) {
  for (let idx = 0; idx < walls.length; idx++) {
    if (openDirs(walls, cols, rows, idx).length !== 1) continue;
    if (rng() >= braid) continue;
    const cx = xOf(cols, idx), cy = yOf(cols, idx);
    const closed = DIRS.filter((d) => {
      const nx = cx + d.dx, ny = cy + d.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && (walls[idx] & d.bit);
    });
    if (!closed.length) continue;
    const d = closed[randInt(rng, closed.length)];
    walls[idx] &= ~d.bit;
    walls[idxOf(cols, cx + d.dx, cy + d.dy)] &= ~d.opposite;
  }
}

/** The directions out of a cell that are not walled off: [{dir, to}]. */
export function openDirs(walls, cols, rows, idx) {
  const cx = xOf(cols, idx), cy = yOf(cols, idx);
  const out = [];
  for (const d of DIRS) {
    if (walls[idx] & d.bit) continue;
    const nx = cx + d.dx, ny = cy + d.dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    out.push({ dir: d, to: idxOf(cols, nx, ny) });
  }
  return out;
}

/** Can the keeper step from `idx` in direction `d`? Returns the cell or -1. */
export function stepTarget(walls, cols, rows, idx, d) {
  if (walls[idx] & d.bit) return -1;
  const nx = xOf(cols, idx) + d.dx, ny = yOf(cols, idx) + d.dy;
  if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) return -1;
  return idxOf(cols, nx, ny);
}

/** Breadth-first distances from `from` to every cell (-1 = unreachable). */
export function bfsDistances(walls, cols, rows, from) {
  const dist = new Int32Array(cols * rows).fill(-1);
  const queue = [from];
  dist[from] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const { to } of openDirs(walls, cols, rows, cur)) {
      if (dist[to] === -1) { dist[to] = dist[cur] + 1; queue.push(to); }
    }
  }
  return dist;
}

/** Shortest corridor path from `from` to `to`, inclusive, or null. */
export function bfsPath(walls, cols, rows, from, to) {
  if (from === to) return [from];
  const prev = new Int32Array(cols * rows).fill(-2);
  const queue = [from];
  prev[from] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const { to: nxt } of openDirs(walls, cols, rows, cur)) {
      if (prev[nxt] !== -2) continue;
      prev[nxt] = cur;
      if (nxt === to) {
        const path = [to];
        for (let p = cur; p !== -1; p = prev[p]) path.push(p);
        return path.reverse();
      }
      queue.push(nxt);
    }
  }
  return null;
}

/** Cells with exactly one way out — where keys and gems like to hide. */
export function deadEnds(walls, cols, rows) {
  const out = [];
  for (let idx = 0; idx < walls.length; idx++) {
    if (openDirs(walls, cols, rows, idx).length === 1) out.push(idx);
  }
  return out;
}

/** The cell farthest (by corridor) from `from`, ties broken by the rng. */
export function farthestCell(walls, cols, rows, from, rng) {
  const dist = bfsDistances(walls, cols, rows, from);
  let best = from, bestDist = -1;
  for (const idx of shuffled(rng, [...dist.keys()])) {
    if (dist[idx] > bestDist) { bestDist = dist[idx]; best = idx; }
  }
  return { idx: best, dist: bestDist };
}

/**
 * Flood lantern light from `from`: every cell within `depth` corridor steps is
 * marked explored. Light bends around corners but never leaks through hedges.
 */
export function revealAround(walls, cols, rows, explored, from, depth) {
  const seen = new Map([[from, 0]]);
  const queue = [from];
  explored[from] = 1;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = seen.get(cur);
    if (d >= depth) continue;
    for (const { to } of openDirs(walls, cols, rows, cur)) {
      if (seen.has(to)) continue;
      seen.set(to, d + 1);
      explored[to] = 1;
      queue.push(to);
    }
  }
}

/** How much of the maze has been explored, 0..1 — drives the map percentage. */
export function exploredFraction(explored) {
  let n = 0;
  for (const v of explored) n += v;
  return explored.length ? n / explored.length : 0;
}
