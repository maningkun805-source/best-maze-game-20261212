// render.js — drawing the hedge maze itself: floors that warm up as the lantern
// explores them, thick leafy hedges, the glowing exit, gems, thorns, sentries
// and the keeper. Everything is canvas shapes — the game ships no images.
// The sidebar, explored map and overlays live in hud.js.

import { COLORS as C, MAZE_BOX, TOP_BAR_H, VIEW, FONT_TITLE, FONT_LABEL, FONT_TEXT } from './config.js';
import { cellHash } from './random.js';
import { xOf, yOf } from './maze.js';

/** Pixel layout of the maze grid inside its box (centred, square cells). */
export function mazeLayout(level) {
  const cell = Math.floor(Math.min(MAZE_BOX.w / level.cols, MAZE_BOX.h / level.rows));
  const w = cell * level.cols, h = cell * level.rows;
  return { cell, w, h, x: MAZE_BOX.x + (MAZE_BOX.w - w) / 2, y: MAZE_BOX.y + (MAZE_BOX.h - h) / 2 };
}

/** Centre pixel of a cell (by index or by grid coords). */
export function cellCenter(layout, level, idx) {
  return {
    x: layout.x + (xOf(level.cols, idx) + 0.5) * layout.cell,
    y: layout.y + (yOf(level.cols, idx) + 0.5) * layout.cell,
  };
}
export const gridCenter = (layout, gx, gy) => ({
  x: layout.x + (gx + 0.5) * layout.cell,
  y: layout.y + (gy + 0.5) * layout.cell,
});

/** Which cell is under a canvas pixel? -1 when outside the maze. */
export function cellAtPixel(layout, level, px, py) {
  const gx = Math.floor((px - layout.x) / layout.cell);
  const gy = Math.floor((py - layout.y) / layout.cell);
  if (gx < 0 || gy < 0 || gx >= level.cols || gy >= level.rows) return -1;
  return gy * level.cols + gx;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** The whole frame: backdrop, title bar, maze. HUD/overlays are drawn after. */
export function drawScene(ctx, state) {
  drawBackdrop(ctx, state);
  drawTopBar(ctx, state);
  const layout = mazeLayout(state.level);
  state.layout = layout;
  ctx.save();
  if (state.shake > 0) {
    const s = state.shake * 6;
    ctx.translate((cellHash(7, state.frame, 1) - 0.5) * s, (cellHash(9, state.frame, 2) - 0.5) * s);
  }
  drawMazePanel(ctx, layout);
  drawFloors(ctx, state, layout);
  drawPathPreview(ctx, state, layout);
  drawPickupsAndHazards(ctx, state, layout);
  drawHedges(ctx, state, layout);
  drawExit(ctx, state, layout); // after hedges: the EXIT sign is never buried
  drawSentries(ctx, state, layout);
  drawKeeper(ctx, state, layout);
  drawFloaters(ctx, state, layout);
  ctx.restore();
  if (state.hurtT > 0) drawHurtVignette(ctx, state.hurtT);
}

function drawBackdrop(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  g.addColorStop(0, '#0a2229');
  g.addColorStop(1, C.night);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Fireflies drifting over the hedge tops — deterministic, phase-driven.
  for (let i = 0; i < 42; i++) {
    const fx = cellHash(i, 3, 11) * VIEW.width + Math.sin(state.phase * 0.6 + i) * 9;
    const fy = cellHash(i, 5, 12) * VIEW.height + Math.cos(state.phase * 0.45 + i * 1.7) * 7;
    const tw = 0.25 + 0.55 * Math.abs(Math.sin(state.phase * 1.3 + i * 2.1));
    ctx.fillStyle = `rgba(255, 214, 120, ${0.16 * tw})`;
    ctx.beginPath(); ctx.arc(fx, fy, 2.1, 0, Math.PI * 2); ctx.fill();
  }
}

function objectiveText(state) {
  const { level } = state;
  if (state.mode === 'complete') return 'The way out is found — onward, deeper into the hedge.';
  if (level.cfg.lockedExit && !state.hasKey) return 'Find the brass key, then reach the glowing EXIT.';
  if (level.cfg.lockedExit) return 'Key in hand — reach the glowing EXIT before the lantern dies.';
  return 'Reach the glowing EXIT. Gems hide where the hedge lies to you.';
}

function drawTopBar(ctx, state) {
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  // Little lantern mark beside the title.
  drawLanternIcon(ctx, 40, TOP_BAR_H / 2, 13, state.phase);
  ctx.fillStyle = C.cream;
  ctx.font = FONT_TITLE;
  ctx.fillText('Wick & Thicket', 64, TOP_BAR_H / 2 - 4);
  ctx.fillStyle = C.dim;
  ctx.font = FONT_LABEL;
  ctx.fillText('A  L A N T E R N   M A Z E', 66, TOP_BAR_H / 2 + 20);

  // Objective pill on the right of the bar.
  const text = objectiveText(state);
  ctx.font = FONT_TEXT;
  const w = ctx.measureText(text).width + 36;
  const x = VIEW.width - 24 - w;
  roundRect(ctx, x, 14, w, 36, 18);
  ctx.fillStyle = 'rgba(13, 36, 41, 0.92)'; ctx.fill();
  ctx.strokeStyle = C.panelEdge; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = C.exit;
  ctx.beginPath(); ctx.arc(x + 18, 32, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.cream;
  ctx.fillText(text, x + 30, 33);
}

export function drawLanternIcon(ctx, x, y, r, phase = 0) {
  const glow = ctx.createRadialGradient(x, y, 1, x, y, r * 2.6);
  glow.addColorStop(0, 'rgba(255, 184, 77, 0.55)');
  glow.addColorStop(1, 'rgba(255, 184, 77, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 2;
  ctx.strokeRect(x - r * 0.55, y - r * 0.75, r * 1.1, r * 1.5);
  ctx.beginPath(); ctx.arc(x, y - r * 0.95, r * 0.4, Math.PI, 0); ctx.stroke();
  const flicker = 0.85 + 0.15 * Math.sin(phase * 9);
  ctx.fillStyle = C.lantern;
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.12, r * 0.3 * flicker, r * 0.48 * flicker, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = C.lanternCore;
  ctx.beginPath(); ctx.ellipse(x, y + r * 0.2, r * 0.14, r * 0.24, 0, 0, Math.PI * 2); ctx.fill();
}

function drawMazePanel(ctx, layout) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 28; ctx.shadowOffsetY = 10;
  roundRect(ctx, layout.x - 10, layout.y - 10, layout.w + 20, layout.h + 20, 16);
  ctx.fillStyle = '#0a1e24'; ctx.fill();
  ctx.restore();
  roundRect(ctx, layout.x - 10, layout.y - 10, layout.w + 20, layout.h + 20, 16);
  ctx.strokeStyle = C.panelEdge; ctx.lineWidth = 1.5; ctx.stroke();
}

function drawFloors(ctx, state, layout) {
  const { level } = state;
  const { cell } = layout;
  for (let gy = 0; gy < level.rows; gy++) {
    for (let gx = 0; gx < level.cols; gx++) {
      const idx = gy * level.cols + gx;
      const lit = level.explored[idx];
      const alt = (gx + gy) % 2 === 0;
      ctx.fillStyle = lit ? (alt ? C.floorLit : C.floorLitAlt) : (alt ? C.floorDark : C.floorDarkAlt);
      ctx.fillRect(layout.x + gx * cell, layout.y + gy * cell, cell + 0.5, cell + 0.5);
      // Speckle: pebbles on lit paths, faint moss in the dark.
      for (let k = 0; k < 2; k++) {
        const px = layout.x + (gx + 0.18 + cellHash(gx, gy, k) * 0.64) * cell;
        const py = layout.y + (gy + 0.18 + cellHash(gy, gx, k + 4) * 0.64) * cell;
        ctx.fillStyle = lit ? 'rgba(140, 108, 58, 0.28)' : 'rgba(70, 130, 120, 0.20)';
        ctx.beginPath(); ctx.arc(px, py, Math.max(1.2, cell * 0.045), 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  // The keeper's entrance gate, so the start of the run stays readable.
  const s = cellCenter(layout, level, level.start);
  ctx.strokeStyle = 'rgba(90, 70, 50, 0.8)';
  ctx.lineWidth = Math.max(2, cell * 0.07);
  ctx.beginPath();
  ctx.arc(s.x, s.y, cell * 0.32, Math.PI * 0.15, Math.PI * 0.85, true);
  ctx.stroke();
}

/** Dotted preview of the click-to-walk route under the mouse. */
function drawPathPreview(ctx, state, layout) {
  const path = state.autoPath?.length ? state.autoPath : state.hoverPath;
  if (!path || path.length < 2 || state.mode !== 'playing') return;
  const { level } = state;
  ctx.save();
  path.forEach((idx, i) => {
    if (i === 0) return;
    const p = cellCenter(layout, level, idx);
    const last = i === path.length - 1;
    ctx.fillStyle = last ? C.lantern : 'rgba(255, 243, 196, 0.85)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, last ? layout.cell * 0.17 : layout.cell * 0.09, 0, Math.PI * 2);
    ctx.fill();
    if (last) {
      ctx.strokeStyle = C.lantern; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, layout.cell * 0.3, 0, Math.PI * 2); ctx.stroke();
    }
  });
  ctx.restore();
}

function drawPickupsAndHazards(ctx, state, layout) {
  const { level } = state;
  const { cell } = layout;
  // Thorn pits — only where the lantern has been; the dark keeps its secrets.
  for (const idx of level.traps) {
    if (!level.explored[idx]) continue;
    const p = cellCenter(layout, level, idx);
    ctx.fillStyle = 'rgba(90, 26, 34, 0.35)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, cell * 0.38, cell * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = C.thorn; ctx.lineWidth = Math.max(2, cell * 0.07); ctx.lineCap = 'round';
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + cellHash(idx, k, 7);
      const bx = p.x + Math.cos(a) * cell * 0.26, by = p.y + Math.sin(a) * cell * 0.2;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(p.x + Math.cos(a + 0.5) * cell * 0.08, p.y - cell * 0.3);
      ctx.stroke();
    }
  }
  // Gems glinting in the dead ends.
  for (const idx of level.gems) {
    if (!level.explored[idx]) continue;
    const p = cellCenter(layout, level, idx);
    const bob = Math.sin(state.phase * 2.4 + idx) * cell * 0.05;
    drawGem(ctx, p.x, p.y + bob, cell * 0.3, idx % 2 ? C.gem : C.gemAlt);
  }
  // The brass key, if it is still out there and the lantern has seen it.
  if (level.keyCell >= 0 && !state.hasKey && level.explored[level.keyCell]) {
    const p = cellCenter(layout, level, level.keyCell);
    const bob = Math.sin(state.phase * 2.8) * cell * 0.06;
    drawKey(ctx, p.x, p.y + bob, cell * 0.42);
  }
}

export function drawGem(ctx, x, y, r, color) {
  const glow = ctx.createRadialGradient(x, y, 1, x, y, r * 2.2);
  glow.addColorStop(0, 'rgba(255,255,255,0.35)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.72, y - r * 0.15);
  ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.72, y - r * 0.15);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.34, y - r * 0.15); ctx.lineTo(x, y + r * 0.3);
  ctx.lineTo(x - r * 0.34, y - r * 0.15);
  ctx.closePath(); ctx.fill();
}

export function drawKey(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.6);
  ctx.strokeStyle = C.key; ctx.lineWidth = Math.max(3, r * 0.22); ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(255, 210, 62, 0.8)'; ctx.shadowBlur = 12;
  ctx.beginPath(); ctx.arc(-r * 0.45, 0, r * 0.42, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-r * 0.05, 0); ctx.lineTo(r * 0.85, 0);
  ctx.moveTo(r * 0.55, 0); ctx.lineTo(r * 0.55, r * 0.4);
  ctx.moveTo(r * 0.85, 0); ctx.lineTo(r * 0.85, r * 0.52);
  ctx.stroke();
  ctx.restore();
}

/** The way out: a glowing arch with an EXIT sign, padlocked until keyed. */
function drawExit(ctx, state, layout) {
  const { level } = state;
  const { cell } = layout;
  const p = cellCenter(layout, level, level.exit);
  const pulse = 0.75 + 0.25 * Math.sin(state.phase * 3.2);
  const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, cell * 1.9);
  glow.addColorStop(0, `rgba(55, 224, 160, ${0.5 * pulse})`);
  glow.addColorStop(1, 'rgba(55, 224, 160, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(p.x, p.y, cell * 1.9, 0, Math.PI * 2); ctx.fill();

  // Stone arch.
  ctx.strokeStyle = '#e9f7ee'; ctx.lineWidth = Math.max(3, cell * 0.13); ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(p.x, p.y + cell * 0.28, cell * 0.34, Math.PI, 0);
  ctx.moveTo(p.x - cell * 0.34, p.y + cell * 0.28); ctx.lineTo(p.x - cell * 0.34, p.y + cell * 0.44);
  ctx.moveTo(p.x + cell * 0.34, p.y + cell * 0.28); ctx.lineTo(p.x + cell * 0.34, p.y + cell * 0.44);
  ctx.stroke();
  ctx.fillStyle = C.exit;
  ctx.beginPath(); ctx.arc(p.x, p.y + cell * 0.05, cell * 0.17 * pulse + cell * 0.05, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.exitCore;
  ctx.beginPath(); ctx.arc(p.x, p.y + cell * 0.05, cell * 0.08, 0, Math.PI * 2); ctx.fill();

  // EXIT sign above the arch — the way out is never a guessing game.
  ctx.font = `700 ${Math.max(11, cell * 0.34)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const locked = level.cfg.lockedExit && !state.hasKey;
  const label = 'EXIT';
  const w = ctx.measureText(label).width + (locked ? 34 : 14);
  // Keep the sign inside the maze: below the arch when the exit hugs the top.
  const nearTop = yOf(level.cols, level.exit) < 2;
  const ly = nearTop ? p.y + cell * 0.78 : p.y - cell * 0.62;
  roundRect(ctx, p.x - w / 2, ly - cell * 0.24, w, cell * 0.48, 6);
  ctx.fillStyle = 'rgba(6, 40, 30, 0.92)'; ctx.fill();
  ctx.strokeStyle = locked ? C.key : C.exit; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = C.exitCore;
  ctx.fillText(label, p.x - (locked ? 9 : 0), ly + 1);
  if (locked) drawPadlock(ctx, p.x + w / 2 - 13, ly, Math.max(7, cell * 0.2));
}

/** A little brass padlock, drawn (not typed) so it renders everywhere. */
export function drawPadlock(ctx, x, y, r) {
  ctx.strokeStyle = C.key; ctx.lineWidth = Math.max(2, r * 0.32); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x, y - r * 0.25, r * 0.55, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = C.key;
  roundRect(ctx, x - r * 0.75, y - r * 0.25, r * 1.5, r * 1.25, r * 0.25);
  ctx.fill();
  ctx.fillStyle = '#6b4e08';
  ctx.beginPath(); ctx.arc(x, y + r * 0.3, r * 0.22, 0, Math.PI * 2); ctx.fill();
}

/** Thick leafy hedges on every walled edge, each edge drawn once. */
function drawHedges(ctx, state, layout) {
  const { level } = state;
  const { cell } = layout;
  const thick = Math.max(7, cell * 0.36);
  ctx.lineCap = 'round';
  const segments = [];
  for (let gy = 0; gy <= level.rows; gy++) {           // horizontal edges
    for (let gx = 0; gx < level.cols; gx++) {
      const walled = gy === 0 ? (level.walls[gx] & 1)
        : gy === level.rows ? (level.walls[(gy - 1) * level.cols + gx] & 4)
        : (level.walls[gy * level.cols + gx] & 1);
      if (walled) segments.push([layout.x + gx * cell, layout.y + gy * cell,
        layout.x + (gx + 1) * cell, layout.y + gy * cell, gx, gy, 1]);
    }
  }
  for (let gy = 0; gy < level.rows; gy++) {            // vertical edges
    for (let gx = 0; gx <= level.cols; gx++) {
      const walled = gx === 0 ? (level.walls[gy * level.cols] & 8)
        : gx === level.cols ? (level.walls[gy * level.cols + gx - 1] & 2)
        : (level.walls[gy * level.cols + gx] & 8);
      if (walled) segments.push([layout.x + gx * cell, layout.y + gy * cell,
        layout.x + gx * cell, layout.y + (gy + 1) * cell, gx, gy, 2]);
    }
  }
  const pass = (color, width, dy) => {
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segments) { ctx.moveTo(x1, y1 + dy); ctx.lineTo(x2, y2 + dy); }
    ctx.stroke();
  };
  pass(C.hedgeDark, thick, thick * 0.22);   // shadow side
  pass(C.hedge, thick, 0);                  // body
  pass(C.hedgeTop, thick * 0.45, -thick * 0.2); // sunlit ridge
  // Leaf speckle along the ridge.
  for (const [x1, y1, x2, y2, gx, gy, salt] of segments) {
    for (let k = 0; k < 3; k++) {
      const t = 0.15 + cellHash(gx * 3 + k, gy, salt) * 0.7;
      const lx = x1 + (x2 - x1) * t, ly = y1 + (y2 - y1) * t - thick * 0.18;
      ctx.fillStyle = cellHash(gx, gy * 3 + k, salt + 5) > 0.5 ? C.leaf : C.hedgeTop;
      ctx.beginPath(); ctx.arc(lx, ly, Math.max(1.6, cell * 0.07), 0, Math.PI * 2); ctx.fill();
    }
  }
}

/** Violet sentries on patrol; in the dark you see only their eyes coming. */
function drawSentries(ctx, state, layout) {
  const { level, player } = state;
  const { cell } = layout;
  for (const s of level.sentries) {
    const p = gridCenter(layout, s.x, s.y);
    const cellIdx = Math.round(s.y) * level.cols + Math.round(s.x);
    const seen = level.explored[cellIdx];
    const near = Math.hypot(s.x - player.x, s.y - player.y) < 6;
    if (!seen && !near) continue;
    if (!seen) { // eyes in the dark: a warning, not a surprise
      ctx.fillStyle = 'rgba(190, 160, 255, 0.9)';
      for (const off of [-0.11, 0.11]) {
        ctx.beginPath(); ctx.arc(p.x + off * cell, p.y, Math.max(2, cell * 0.06), 0, Math.PI * 2); ctx.fill();
      }
      continue;
    }
    const bob = Math.sin(state.phase * 3 + s.at) * cell * 0.05;
    const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, cell * 1.1);
    glow.addColorStop(0, 'rgba(138, 92, 255, 0.4)');
    glow.addColorStop(1, 'rgba(138, 92, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(p.x, p.y, cell * 1.1, 0, Math.PI * 2); ctx.fill();
    // Wraith body with a tattered hem.
    ctx.fillStyle = C.sentry;
    ctx.beginPath();
    ctx.arc(p.x, p.y - cell * 0.08 + bob, cell * 0.3, Math.PI, 0);
    const hemY = p.y + cell * 0.34 + bob;
    ctx.lineTo(p.x + cell * 0.3, hemY);
    for (let k = 1; k <= 4; k++) {
      ctx.lineTo(p.x + cell * 0.3 - (k - 0.5) * cell * 0.15, hemY - cell * 0.13);
      ctx.lineTo(p.x + cell * 0.3 - k * cell * 0.15, hemY);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = C.sentryDark;
    ctx.beginPath(); ctx.arc(p.x, p.y - cell * 0.1 + bob, cell * 0.21, Math.PI, 0); ctx.fill();
    // Eyes, looking along the patrol.
    ctx.fillStyle = '#efe6ff';
    for (const off of [-0.11, 0.11]) {
      ctx.beginPath();
      ctx.ellipse(p.x + off * cell, p.y - cell * 0.12 + bob, cell * 0.055, cell * 0.085, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** The lantern keeper: red cloak, hood, and the light that maps the hedge. */
function drawKeeper(ctx, state, layout) {
  const { player } = state;
  const { cell } = layout;
  const p = gridCenter(layout, player.x, player.y);
  const invulnBlink = state.invulnT > 0 && Math.floor(state.phase * 10) % 2 === 0;

  // Lantern light pooling on the path.
  const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, cell * 2.6);
  glow.addColorStop(0, 'rgba(255, 196, 92, 0.42)');
  glow.addColorStop(0.55, 'rgba(255, 176, 77, 0.16)');
  glow.addColorStop(1, 'rgba(255, 176, 77, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(p.x, p.y, cell * 2.6, 0, Math.PI * 2); ctx.fill();

  ctx.save();
  if (invulnBlink) ctx.globalAlpha = 0.45;
  const bob = player.moving ? Math.abs(Math.sin(state.phase * 11)) * cell * 0.07 : 0;
  // Ground shadow.
  ctx.fillStyle = 'rgba(40, 30, 10, 0.35)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + cell * 0.36, cell * 0.3, cell * 0.11, 0, 0, Math.PI * 2); ctx.fill();
  // Cloak.
  ctx.fillStyle = C.cloak;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - cell * 0.42 - bob);
  ctx.quadraticCurveTo(p.x + cell * 0.34, p.y - cell * 0.05 - bob, p.x + cell * 0.3, p.y + cell * 0.36 - bob);
  ctx.quadraticCurveTo(p.x, p.y + cell * 0.46 - bob, p.x - cell * 0.3, p.y + cell * 0.36 - bob);
  ctx.quadraticCurveTo(p.x - cell * 0.34, p.y - cell * 0.05 - bob, p.x, p.y - cell * 0.42 - bob);
  ctx.fill();
  ctx.fillStyle = C.cloakDark;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - cell * 0.42 - bob);
  ctx.quadraticCurveTo(p.x + cell * 0.34, p.y - cell * 0.05 - bob, p.x + cell * 0.3, p.y + cell * 0.36 - bob);
  ctx.quadraticCurveTo(p.x + cell * 0.08, p.y + cell * 0.4 - bob, p.x, p.y + cell * 0.2 - bob);
  ctx.closePath(); ctx.fill();
  // Hood and face.
  ctx.fillStyle = C.cloakDark;
  ctx.beginPath(); ctx.arc(p.x, p.y - cell * 0.24 - bob, cell * 0.21, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f6d9b8';
  ctx.beginPath(); ctx.arc(p.x + player.face * cell * 0.04, p.y - cell * 0.21 - bob, cell * 0.135, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#33241a';
  for (const off of [-0.05, 0.05]) {
    ctx.beginPath();
    ctx.arc(p.x + (player.face * 0.04 + off) * cell, p.y - cell * 0.22 - bob, Math.max(1.4, cell * 0.028), 0, Math.PI * 2);
    ctx.fill();
  }
  // Lantern held out front.
  drawLanternIcon(ctx, p.x + player.face * cell * 0.36, p.y + cell * 0.08 - bob, cell * 0.2, state.phase);
  ctx.restore();
}

/** Rising score / penalty text where it happened ("+100", "−5s thorns!"). */
function drawFloaters(ctx, state, layout) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const f of state.floaters) {
    const p = gridCenter(layout, f.x, f.y);
    const rise = (1 - f.t) * layout.cell * 0.9;
    ctx.font = `700 ${Math.max(14, layout.cell * 0.42)}px system-ui, sans-serif`;
    ctx.globalAlpha = Math.min(1, f.t * 2);
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(7, 22, 26, 0.85)';
    ctx.strokeText(f.text, p.x, p.y - layout.cell * 0.5 - rise);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, p.x, p.y - layout.cell * 0.5 - rise);
    ctx.globalAlpha = 1;
  }
}

function drawHurtVignette(ctx, hurtT) {
  const g = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.32,
    VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.78);
  g.addColorStop(0, 'rgba(199, 62, 78, 0)');
  g.addColorStop(1, `rgba(199, 62, 78, ${0.42 * Math.min(1, hurtT)})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}
