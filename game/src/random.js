// random.js — deterministic randomness: a seeded generator for maze layout and a
// per-cell hash for decoration, so a given seed always grows the same hedge.

/** mulberry32: tiny fast seeded PRNG, returns floats in [0, 1). */
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [0, n) from an rng. */
export function randInt(rng, n) {
  return Math.floor(rng() * n);
}

/** A shuffled copy of `items` (Fisher–Yates), leaving the original alone. */
export function shuffled(rng, items) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Pick one element, or undefined for an empty list. */
export function pick(rng, items) {
  return items.length ? items[randInt(rng, items.length)] : undefined;
}

/**
 * Stable hash of (x, y, salt) in [0, 1). Decoration (leaves, floor speckle) uses
 * this instead of Math.random so the hedge never shimmers between frames.
 */
export function cellHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
