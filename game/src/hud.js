// hud.js — the sidebar and the screens around the maze: lantern time, steps,
// score, flames, the explored map that fills as you walk, a legend, and the
// title / pause / level-complete / game-over overlays.

import {
  COLORS as C, SIDE_BOX, VIEW, START_FLAMES,
  FONT_BIG, FONT_HUD, FONT_LABEL, FONT_TEXT, FONT_SMALL,
} from './config.js';
import { exploredFraction, xOf, yOf } from './maze.js';
import { roundRect, drawLanternIcon, drawGem, drawKey } from './render.js';

export const formatTime = (seconds) => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

/** Sidebar: run stats on top, explored map in the middle, legend + keys below. */
export function drawSidebar(ctx, state) {
  const { x, y, w, h } = SIDE_BOX;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fillStyle = C.panel; ctx.fill();
  ctx.strokeStyle = C.panelEdge; ctx.lineWidth = 1.5; ctx.stroke();

  const pad = 20;
  let cy = y + 18;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';

  // Level banner.
  ctx.fillStyle = C.lantern;
  ctx.font = FONT_LABEL;
  ctx.fillText(`L E V E L   ${state.level.level}   ·   ${state.level.cols} × ${state.level.rows} HEDGE`, x + pad, cy + 6);
  cy += 30;

  // Lantern time — the big number, reddening as it runs out.
  const lowTime = state.timeLeft <= 15 && state.mode === 'playing';
  const pulse = lowTime ? 0.65 + 0.35 * Math.sin(state.phase * 8) : 1;
  statBox(ctx, x + pad, cy, (w - pad * 2 - 12) / 2, 'LANTERN TIME', formatTime(state.timeLeft),
    lowTime ? `rgba(255, 107, 94, ${pulse})` : C.cream, 34);
  statBox(ctx, x + pad + (w - pad * 2 - 12) / 2 + 12, cy, (w - pad * 2 - 12) / 2,
    'STEPS', String(state.steps), C.cream, 34);
  cy += 78;
  statBox(ctx, x + pad, cy, (w - pad * 2 - 12) / 2, 'SCORE', state.score.toLocaleString('en-US'), C.lantern, 28);
  statBox(ctx, x + pad + (w - pad * 2 - 12) / 2 + 12, cy, (w - pad * 2 - 12) / 2,
    'BEST', state.best.toLocaleString('en-US'), C.dim, 28);
  cy += 72;

  // Flames (lives), gems and the key, on one row of three.
  cy = drawRunRow(ctx, state, x + pad, cy, w - pad * 2);
  cy += 14;

  // The explored map.
  cy = drawExploredMap(ctx, state, x + pad, cy, w - pad * 2);
  cy += 14;

  cy = drawLegend(ctx, state, x + pad, cy, w - pad * 2);
  drawControls(ctx, state, x + pad, y + h - 58, w - pad * 2);
}

function statBox(ctx, x, y, w, label, value, color, valueSize) {
  roundRect(ctx, x, y, w, 64, 10);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.045)'; ctx.fill();
  ctx.strokeStyle = 'rgba(30, 69, 76, 0.9)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = C.dim; ctx.font = FONT_LABEL; ctx.textAlign = 'left';
  ctx.fillText(label, x + 12, y + 16);
  ctx.fillStyle = color;
  ctx.font = `700 ${valueSize}px system-ui, "Segoe UI", sans-serif`;
  ctx.fillText(value, x + 12, y + 42);
}

function drawRunRow(ctx, state, x, y, w) {
  const colW = w / 3;
  // Flames.
  ctx.fillStyle = C.dim; ctx.font = FONT_LABEL;
  ctx.fillText('FLAMES', x, y + 6);
  for (let i = 0; i < START_FLAMES; i++) {
    const fx = x + 12 + i * 26;
    if (i < state.flames) drawLanternIcon(ctx, fx, y + 34, 11, state.phase + i);
    else {
      ctx.strokeStyle = 'rgba(157, 184, 178, 0.4)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(fx - 6, y + 26, 12, 16);
    }
  }
  // Gems.
  ctx.fillStyle = C.dim; ctx.font = FONT_LABEL;
  ctx.fillText('GEMS', x + colW, y + 6);
  drawGem(ctx, x + colW + 13, y + 34, 11, C.gem);
  ctx.fillStyle = C.cream; ctx.font = FONT_HUD;
  ctx.fillText(`${state.gemsGot} / ${state.level.gemsTotal}`, x + colW + 30, y + 35);
  // Key.
  ctx.fillStyle = C.dim; ctx.font = FONT_LABEL;
  ctx.fillText('BRASS KEY', x + colW * 2, y + 6);
  if (!state.level.cfg.lockedExit) {
    ctx.fillStyle = C.dim; ctx.font = FONT_TEXT;
    ctx.fillText('exit open', x + colW * 2, y + 35);
  } else if (state.hasKey) {
    drawKey(ctx, x + colW * 2 + 16, y + 34, 15);
    ctx.fillStyle = C.key; ctx.font = FONT_HUD;
    ctx.fillText('held', x + colW * 2 + 38, y + 35);
  } else {
    ctx.fillStyle = C.danger; ctx.font = FONT_HUD;
    ctx.fillText('not yet', x + colW * 2, y + 35);
  }
  return y + 56;
}

/**
 * The map that fills as you go: explored corridors in warm parchment, the rest
 * still night. The exit beacon always shows; the key and sentries appear only
 * once the lantern has actually seen them.
 */
function drawExploredMap(ctx, state, x, y, w) {
  const { level } = state;
  const pct = Math.round(exploredFraction(level.explored) * 100);
  ctx.fillStyle = C.dim; ctx.font = FONT_LABEL; ctx.textAlign = 'left';
  ctx.fillText('EXPLORED MAP — FILLS AS YOU WALK', x, y + 6);
  ctx.fillStyle = C.lantern; ctx.font = FONT_HUD; ctx.textAlign = 'right';
  ctx.fillText(`${pct}%`, x + w, y + 6);
  ctx.textAlign = 'left';
  const mapY = y + 18;
  const mapH = 196;
  roundRect(ctx, x, mapY, w, mapH, 10);
  ctx.fillStyle = '#08181d'; ctx.fill();
  ctx.strokeStyle = C.panelEdge; ctx.lineWidth = 1; ctx.stroke();

  const cell = Math.min((w - 16) / level.cols, (mapH - 16) / level.rows);
  const ox = x + (w - cell * level.cols) / 2;
  const oy = mapY + (mapH - cell * level.rows) / 2;
  for (let gy = 0; gy < level.rows; gy++) {
    for (let gx = 0; gx < level.cols; gx++) {
      const idx = gy * level.cols + gx;
      if (!level.explored[idx]) continue;
      ctx.fillStyle = (gx + gy) % 2 ? '#e6d29b' : '#d9c186';
      ctx.fillRect(ox + gx * cell, oy + gy * cell, cell + 0.5, cell + 0.5);
    }
  }
  // Hedge lines over the explored part, so the map reads as corridors.
  ctx.strokeStyle = '#1c4a30';
  ctx.lineWidth = Math.max(1.4, cell * 0.3);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let gy = 0; gy < level.rows; gy++) {
    for (let gx = 0; gx < level.cols; gx++) {
      const idx = gy * level.cols + gx;
      if (!level.explored[idx]) continue;
      const walls = level.walls[idx];
      const px = ox + gx * cell, py = oy + gy * cell;
      if (walls & 1) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (walls & 8) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (gy === level.rows - 1 && (walls & 4)) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      if (gx === level.cols - 1 && (walls & 2)) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
    }
  }
  ctx.stroke();

  const dot = (gx, gy, r, color, ring) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ox + (gx + 0.5) * cell, oy + (gy + 0.5) * cell, r, 0, Math.PI * 2); ctx.fill();
    if (ring) { ctx.strokeStyle = ring; ctx.lineWidth = 1.6; ctx.stroke(); }
  };
  // Exit beacon: always on the map, it is worth finding.
  const ex = xOf(level.cols, level.exit), ey = yOf(level.cols, level.exit);
  dot(ex, ey, Math.max(4, cell * 0.42), C.exit, C.exitCore);
  if (level.keyCell >= 0 && !state.hasKey && level.explored[level.keyCell]) {
    dot(xOf(level.cols, level.keyCell), yOf(level.cols, level.keyCell), Math.max(3, cell * 0.32), C.key);
  }
  for (const s of level.sentries) {
    const si = Math.round(s.y) * level.cols + Math.round(s.x);
    if (level.explored[si]) dot(s.x, s.y, Math.max(3, cell * 0.34), C.sentry, '#efe6ff');
  }
  dot(state.player.x, state.player.y, Math.max(4, cell * 0.4), C.cloak, '#fff3c4');
  return mapY + mapH;
}

function drawLegend(ctx, state, x, y, w) {
  ctx.fillStyle = C.dim; ctx.font = FONT_LABEL;
  ctx.fillText('IN THE HEDGE', x, y + 6);
  const rows = [
    ['exit', 'glowing EXIT — the way out'],
    ['gem', 'gems hide in dead ends (+100)'],
    ['thorn', 'thorn pits steal 5 seconds'],
    ['sentry', 'violet sentries cost a flame'],
  ];
  let cy = y + 24;
  for (const [kind, text] of rows) {
    const ix = x + 11;
    if (kind === 'exit') {
      ctx.fillStyle = C.exit;
      ctx.beginPath(); ctx.arc(ix, cy, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = C.exitCore;
      ctx.beginPath(); ctx.arc(ix, cy, 3, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'gem') drawGem(ctx, ix, cy, 9, C.gemAlt);
    else if (kind === 'thorn') {
      ctx.strokeStyle = C.thorn; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      for (const dx of [-7, 0, 7]) {
        ctx.beginPath(); ctx.moveTo(ix + dx, cy + 7); ctx.lineTo(ix + dx * 0.3, cy - 8); ctx.stroke();
      }
    } else {
      ctx.fillStyle = C.sentry;
      ctx.beginPath(); ctx.arc(ix, cy - 1, 8, Math.PI, 0);
      ctx.lineTo(ix + 8, cy + 8); ctx.lineTo(ix + 3, cy + 4); ctx.lineTo(ix - 2, cy + 8);
      ctx.lineTo(ix - 8, cy + 4); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = C.cream; ctx.font = FONT_SMALL;
    ctx.fillText(text, x + 30, cy + 1);
    cy += 24;
  }
  return cy;
}

function drawControls(ctx, state, x, y, w) {
  ctx.strokeStyle = 'rgba(30, 69, 76, 0.9)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x + w, y - 8); ctx.stroke();
  ctx.fillStyle = C.dim; ctx.font = FONT_SMALL;
  ctx.fillText('WASD / arrows walk · click a corridor to stroll', x, y + 8);
  ctx.fillText(`P pause · R restart level · M sound ${state.muted ? 'off' : 'on'}`, x, y + 30);
}

/** Title, pause, level-complete and game-over screens over the dimmed maze. */
export function drawOverlay(ctx, state) {
  if (state.mode === 'playing') {
    if (state.message) drawToast(ctx, state.message);
    return;
  }
  ctx.fillStyle = 'rgba(5, 16, 20, 0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const pw = 620, ph = state.mode === 'title' ? 470 : 400;
  const px = (VIEW.width - 356 - pw) / 2 + 12, py = (VIEW.height - ph) / 2 + 18;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14;
  roundRect(ctx, px, py, pw, ph, 20);
  ctx.fillStyle = 'rgba(10, 30, 36, 0.97)'; ctx.fill();
  ctx.restore();
  roundRect(ctx, px, py, pw, ph, 20);
  ctx.strokeStyle = C.lantern; ctx.lineWidth = 2; ctx.stroke();

  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const cx = px + pw / 2;
  if (state.mode === 'title') drawTitleCard(ctx, state, cx, py);
  else if (state.mode === 'paused') drawPausedCard(ctx, cx, py, ph);
  else if (state.mode === 'complete') drawCompleteCard(ctx, state, cx, py);
  else if (state.mode === 'gameover') drawGameOverCard(ctx, state, cx, py);
  ctx.textAlign = 'left';
}

function drawToast(ctx, message) {
  ctx.font = FONT_HUD;
  const w = ctx.measureText(message).width + 40;
  const x = (VIEW.width - 356 - w) / 2 + 12;
  roundRect(ctx, x, 92, w, 38, 19);
  ctx.fillStyle = 'rgba(10, 30, 36, 0.94)'; ctx.fill();
  ctx.strokeStyle = C.lantern; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = C.cream; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(message, x + w / 2, 112);
  ctx.textAlign = 'left';
}

function cardButton(ctx, cx, y, text) {
  ctx.font = FONT_HUD;
  const w = ctx.measureText(text).width + 48;
  roundRect(ctx, cx - w / 2, y - 24, w, 48, 24);
  ctx.fillStyle = C.lantern; ctx.fill();
  ctx.fillStyle = '#3a2708'; ctx.textAlign = 'center';
  ctx.fillText(text, cx, y + 1);
}

function drawTitleCard(ctx, state, cx, py) {
  drawLanternIcon(ctx, cx, py + 62, 30, state.phase);
  ctx.fillStyle = C.cream; ctx.font = FONT_BIG;
  ctx.fillText('Wick & Thicket', cx, py + 128);
  ctx.fillStyle = C.dim; ctx.font = FONT_TEXT;
  ctx.fillText('You keep the lantern. The hedge keeps everything else.', cx, py + 164);
  ctx.fillStyle = C.cream; ctx.font = FONT_TEXT;
  const lines = [
    'Walk with WASD / arrow keys, or click a corridor to stroll there.',
    'Your lantern paints the explored map as you go — the dark stays dark.',
    'From level 2 the EXIT is padlocked: fetch the brass key first.',
    'Gems reward wrong turns. Thorn pits steal time, sentries steal flames.',
    'Beat the lantern clock, level after level, as the hedge grows.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, cx, py + 208 + i * 30));
  cardButton(ctx, cx, py + 402, 'Press ENTER or click — light the lantern');
}

function drawPausedCard(ctx, cx, py, ph) {
  ctx.fillStyle = C.cream; ctx.font = FONT_BIG;
  ctx.fillText('Lantern shaded', cx, py + ph / 2 - 56);
  ctx.fillStyle = C.dim; ctx.font = FONT_TEXT;
  ctx.fillText('The hedge waits. It is very good at waiting.', cx, py + ph / 2 - 12);
  cardButton(ctx, cx, py + ph / 2 + 52, 'Press P or click — keep walking');
}

function drawCompleteCard(ctx, state, cx, py) {
  ctx.fillStyle = C.exit; ctx.font = FONT_LABEL;
  ctx.fillText(`L E V E L   ${state.level.level}   C L E A R`, cx, py + 48);
  ctx.fillStyle = C.cream; ctx.font = FONT_BIG;
  ctx.fillText('Out of the hedge!', cx, py + 92);
  // Stars: one for finishing, one for time to spare, one for a tidy route.
  for (let i = 0; i < 3; i++) {
    drawStar(ctx, cx - 56 + i * 56, py + 148, 22, i < state.stars ? C.key : 'rgba(157,184,178,0.35)');
  }
  ctx.font = FONT_TEXT; ctx.fillStyle = C.cream;
  const rows = [
    `Time left ${formatTime(state.timeLeft)}  ·  time bonus +${state.lastBonus}`,
    `Steps ${state.steps}  ·  gems ${state.gemsGot} / ${state.level.gemsTotal}  ·  map ${Math.round(exploredFraction(state.level.explored) * 100)}% explored`,
    `Score ${state.score.toLocaleString('en-US')}  ·  flames left ${state.flames}`,
  ];
  rows.forEach((line, i) => ctx.fillText(line, cx, py + 196 + i * 32));
  cardButton(ctx, cx, py + 330, `Press ENTER — level ${state.level.level + 1}, a bigger hedge`);
}

function drawGameOverCard(ctx, state, cx, py) {
  drawLanternIcon(ctx, cx, py + 58, 24, 0);
  ctx.fillStyle = C.danger; ctx.font = FONT_LABEL;
  ctx.fillText('T H E   L A N T E R N   G O E S   O U T', cx, py + 108);
  ctx.fillStyle = C.cream; ctx.font = FONT_BIG;
  ctx.fillText(state.gameOverReason || 'Lost in the thicket', cx, py + 148);
  ctx.fillStyle = C.cream; ctx.font = FONT_TEXT;
  const rows = [
    `Reached level ${state.level.level}  ·  score ${state.score.toLocaleString('en-US')}`,
    `Steps this level ${state.steps}  ·  best score ${state.best.toLocaleString('en-US')}`,
  ];
  rows.forEach((line, i) => ctx.fillText(line, cx, py + 196 + i * 32));
  cardButton(ctx, cx, py + 300, 'Press ENTER — relight and start again');
}

function drawStar(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r * 0.45 : r;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
}
