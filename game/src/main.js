// main.js — Wick & Thicket's game loop and rules. It owns the run state
// (level, keeper, clock, steps, score, flames), moves the keeper smoothly
// cell to cell, and decides what pickups, thorns, sentries and the exit do.
// Drawing lives in render.js/hud.js, maze maths in maze.js/world.js.

import {
  PLAYER_SPEED, REVEAL_DEPTH, TRAP_TIME_COST, SENTRY_TIME_COST,
  START_FLAMES, GEM_SCORE, KEY_SCORE, DIRS,
} from './config.js';
import { createLevel, moveSentries } from './world.js';
import { bfsPath, openDirs, revealAround, stepTarget, xOf, yOf } from './maze.js';
import { drawScene } from './render.js';
import { drawSidebar, drawOverlay } from './hud.js';
import { attachInput } from './input.js';
import { applyShot } from './shots.js';
import { unlockAudio, toggleMute, isMuted, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const announce = (text) => { if (statusEl) statusEl.textContent = text; };

const state = {
  mode: 'title',           // title | playing | paused | complete | gameover
  level: null,
  runSeed: Math.floor(Math.random() * 1e9),
  player: { cell: 0, x: 0, y: 0, face: 1, moving: false },
  heldDir: null,
  autoPath: [],            // remaining cells of a click-to-walk route
  hoverPath: null,         // previewed route under the mouse
  steps: 0,
  score: 0,
  best: loadBest(),
  flames: START_FLAMES,
  timeLeft: 0,
  hasKey: false,
  gemsGot: 0,
  message: '',
  messageT: 0,
  floaters: [],
  hurtT: 0,
  shake: 0,
  invulnT: 0,
  phase: 0,
  frame: 0,
  layout: null,
  muted: false,
  shotMode: false,
  lastBonus: 0,
  stars: 0,
  gameOverReason: '',
  scoreAtLevelStart: 0,
  flamesAtLevelStart: START_FLAMES,
  deadEndsSeen: new Set(),
  bumpCooldown: 0,
  lastWholeSecond: -1,
};

function loadBest() {
  try { return Number(localStorage.getItem('wick-thicket-best')) || 0; } catch { return 0; }
}
function saveBest() {
  if (state.score > state.best) {
    state.best = state.score;
    try { localStorage.setItem('wick-thicket-best', String(state.best)); } catch { /* private mode */ }
  }
}

/** Fresh level, keeper at the gate, clock full. Keeps score/flames of the run. */
function startLevel(levelNum, seed = state.runSeed) {
  state.level = createLevel(levelNum, seed);
  const { level } = state;
  state.player = {
    cell: level.start,
    x: xOf(level.cols, level.start),
    y: yOf(level.cols, level.start),
    face: 1, moving: false,
  };
  state.heldDir = null;
  state.autoPath = [];
  state.hoverPath = null;
  state.steps = 0;
  state.timeLeft = level.timeLimit;
  state.hasKey = false;
  state.gemsGot = 0;
  state.floaters = [];
  state.hurtT = 0; state.shake = 0; state.invulnT = 0;
  state.deadEndsSeen = new Set();
  state.scoreAtLevelStart = state.score;
  state.flamesAtLevelStart = state.flames;
  state.lastWholeSecond = -1;
  say(level.cfg.lockedExit
    ? `Level ${levelNum}: the EXIT is padlocked — find the brass key.`
    : `Level ${levelNum}: reach the glowing EXIT.`);
}

function newRun() {
  state.runSeed = Math.floor(Math.random() * 1e9);
  state.score = 0;
  state.flames = START_FLAMES;
  startLevel(1);
  state.mode = 'playing';
  announce('Level 1. Reach the glowing exit.');
}

function say(text, seconds = 3.2) {
  state.message = text;
  state.messageT = seconds;
}

function floater(cell, text, color) {
  state.floaters.push({
    x: xOf(state.level.cols, cell), y: yOf(state.level.cols, cell),
    text, color, t: 1,
  });
}

// ---- movement -------------------------------------------------------------
// The keeper glides between cell centres; rules trigger on arrival.

let stepFrom = null;   // {x, y} grid position the current step started from
let stepTo = null;     // cell index being walked into
let stepT = 0;         // 0..1 progress of the current step

function beginStep(target) {
  stepFrom = { x: state.player.x, y: state.player.y };
  stepTo = target;
  stepT = 0;
  state.player.cell = target;
  state.player.moving = true;
  const dx = xOf(state.level.cols, target) - stepFrom.x;
  if (dx !== 0) state.player.face = Math.sign(dx);
}

function updateMovement(dt) {
  const { level, player } = state;
  if (stepTo !== null) {
    stepT += dt * PLAYER_SPEED;
    const tx = xOf(level.cols, stepTo), ty = yOf(level.cols, stepTo);
    const t = Math.min(1, stepT);
    const ease = t * t * (3 - 2 * t); // smoothstep: soft start and landing
    player.x = stepFrom.x + (tx - stepFrom.x) * ease;
    player.y = stepFrom.y + (ty - stepFrom.y) * ease;
    if (t >= 1) {
      const arrived = stepTo;
      stepTo = null;
      player.moving = false;
      state.steps++;
      sfx.step();
      onArrive(arrived);
    }
    return;
  }
  // Idle: follow the click-route, else the held key.
  if (state.autoPath.length) {
    beginStep(state.autoPath.shift());
    return;
  }
  if (state.heldDir !== null) {
    const target = stepTarget(level.walls, level.cols, level.rows, player.cell, DIRS[state.heldDir]);
    if (target >= 0) beginStep(target);
    else if (state.bumpCooldown <= 0) {
      state.bumpCooldown = 0.38;
      state.shake = Math.max(state.shake, 0.22);
      sfx.bump();
      say('Hedge. It does not negotiate.', 1.4);
    }
  }
}

/** Everything that happens when the keeper steps onto a cell. */
function onArrive(cell) {
  const { level } = state;
  revealAround(level.walls, level.cols, level.rows, level.explored, cell, REVEAL_DEPTH);

  if (level.gems.has(cell)) {
    level.gems.delete(cell);
    state.gemsGot++;
    state.score += GEM_SCORE;
    floater(cell, `+${GEM_SCORE} gem`, '#ff9ec4');
    sfx.gem();
    announce(`Gem collected, ${state.gemsGot} of ${level.gemsTotal}.`);
  }
  if (cell === level.keyCell && !state.hasKey) {
    state.hasKey = true;
    state.score += KEY_SCORE;
    floater(cell, `+${KEY_SCORE} brass key!`, '#ffd23e');
    say('Brass key in hand — the EXIT will open now.');
    sfx.key();
    announce('Brass key collected. Reach the exit.');
  }
  if (level.traps.has(cell)) {
    level.traps.delete(cell); // sprung thorns do not bite twice
    state.timeLeft -= TRAP_TIME_COST;
    state.hurtT = 0.8;
    state.shake = Math.max(state.shake, 0.5);
    floater(cell, `−${TRAP_TIME_COST}s thorns!`, '#ff6b5e');
    say('Thorn pit! The hedge steals your time.');
    sfx.thorn();
  }
  if (cell === level.exit) {
    if (level.cfg.lockedExit && !state.hasKey) {
      say('Padlocked. The brass key is somewhere in the hedge…');
      floater(cell, 'locked', '#ffd23e');
      sfx.locked();
    } else {
      completeLevel();
      return;
    }
  }
  // A dead end you can feel coming: name it once, so the wrong turn registers.
  if (openDirs(level.walls, level.cols, level.rows, cell).length === 1
      && cell !== level.start && cell !== level.exit && !state.deadEndsSeen.has(cell)) {
    state.deadEndsSeen.add(cell);
    floater(cell, 'dead end', '#9db8b2');
  }
}

function completeLevel() {
  state.lastBonus = Math.round(state.timeLeft) * 10;
  state.score += state.lastBonus;
  const par = state.level.solution.length * 1.9;
  state.stars = 1
    + (state.timeLeft > state.level.timeLimit * 0.25 ? 1 : 0)
    + (state.steps <= par ? 1 : 0);
  state.mode = 'complete';
  state.autoPath = [];
  saveBest();
  sfx.win();
  announce(`Level ${state.level.level} complete. Score ${state.score}.`);
}

function gameOver(reason) {
  state.mode = 'gameover';
  state.gameOverReason = reason;
  state.autoPath = [];
  saveBest();
  sfx.lose();
  announce(`Game over. ${reason}. Score ${state.score}.`);
}

/** A sentry catches the keeper: a flame and ten seconds, back to the gate. */
function sentryCatch() {
  state.flames--;
  state.timeLeft -= SENTRY_TIME_COST;
  state.hurtT = 1;
  state.shake = 1;
  floater(state.player.cell, `caught! −${SENTRY_TIME_COST}s`, '#c4a8ff');
  sfx.caught();
  if (state.flames <= 0) {
    gameOver('The sentries snuffed every flame');
    return;
  }
  say(`A sentry drags you back to the gate. ${state.flames} flame${state.flames === 1 ? '' : 's'} left.`);
  const { level } = state;
  stepTo = null;
  state.autoPath = [];
  state.player.cell = level.start;
  state.player.x = xOf(level.cols, level.start);
  state.player.y = yOf(level.cols, level.start);
  state.player.moving = false;
  state.invulnT = 2.5;
  revealAround(level.walls, level.cols, level.rows, level.explored, level.start, REVEAL_DEPTH);
  announce(`Caught by a sentry. ${state.flames} flames left.`);
}

// ---- per-frame update ------------------------------------------------------

function update(dt) {
  state.frame++;
  if (state.shotMode) return; // frozen frame for screenshots
  state.phase += dt;
  state.bumpCooldown = Math.max(0, state.bumpCooldown - dt);
  state.hurtT = Math.max(0, state.hurtT - dt * 1.6);
  state.shake = Math.max(0, state.shake - dt * 2.4);
  state.invulnT = Math.max(0, state.invulnT - dt);
  if (state.messageT > 0) {
    state.messageT -= dt;
    if (state.messageT <= 0) state.message = '';
  }
  for (const f of state.floaters) f.t -= dt * 0.75;
  state.floaters = state.floaters.filter((f) => f.t > 0);

  if (state.mode !== 'playing') return;

  state.timeLeft -= dt;
  const whole = Math.ceil(state.timeLeft);
  if (whole !== state.lastWholeSecond) {
    state.lastWholeSecond = whole;
    if (whole <= 10 && whole > 0) sfx.tick();
  }
  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    gameOver('The lantern burned down');
    return;
  }

  updateMovement(dt);
  if (state.mode !== 'playing') return; // arrival may have completed the level
  moveSentries(state.level, dt);
  if (state.invulnT <= 0) {
    for (const s of state.level.sentries) {
      if (Math.hypot(s.x - state.player.x, s.y - state.player.y) < 0.45) {
        sentryCatch();
        break;
      }
    }
  }
}

function render() {
  drawScene(ctx, state);
  drawSidebar(ctx, state);
  drawOverlay(ctx, state);
}

let lastTs = performance.now();
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  update(dt);
  render();
  requestAnimationFrame(frame);
}

// ---- input wiring ----------------------------------------------------------

attachInput(canvas, () => state, {
  onAnyGesture: unlockAudio,
  onDir(dir) {
    if (dir !== null) state.autoPath = []; // keys override a click-route
    state.heldDir = dir;
  },
  onHover(cell) {
    if (state.mode !== 'playing' || cell < 0 || cell === state.player.cell
        || !state.level.explored[cell]) {
      state.hoverPath = null;
      return;
    }
    state.hoverPath = bfsPath(state.level.walls, state.level.cols, state.level.rows,
      state.player.cell, cell);
  },
  onClickCell(cell) {
    if (state.mode !== 'playing') { confirm(); return; }
    if (cell < 0) return;
    if (!state.level.explored[cell]) {
      say('Too dark to plan a route there — walk closer first.', 2);
      return;
    }
    const path = bfsPath(state.level.walls, state.level.cols, state.level.rows,
      state.player.cell, cell);
    if (path && path.length > 1) {
      state.autoPath = path.slice(1);
      state.hoverPath = null;
    }
  },
  onAction(name) {
    if (name === 'confirm') confirm();
    else if (name === 'pause') {
      if (state.mode === 'playing') { state.mode = 'paused'; announce('Paused.'); }
      else if (state.mode === 'paused') state.mode = 'playing';
    } else if (name === 'restart') {
      if (state.mode === 'playing' || state.mode === 'paused') {
        state.score = state.scoreAtLevelStart;
        state.flames = state.flamesAtLevelStart;
        startLevel(state.level.level);
        state.mode = 'playing';
        say('Level restarted — same hedge, fresh lantern.');
      }
    } else if (name === 'mute') {
      state.muted = toggleMute();
      say(state.muted ? 'Sound off.' : 'Sound on.', 1.6);
    }
  },
});

function confirm() {
  if (state.mode === 'title') {
    state.mode = 'playing';
    announce('Level 1. Reach the glowing exit.');
  } else if (state.mode === 'paused') {
    state.mode = 'playing';
  } else if (state.mode === 'complete') {
    startLevel(state.level.level + 1);
    state.mode = 'playing';
  } else if (state.mode === 'gameover') {
    newRun();
  }
}

// ---- boot ------------------------------------------------------------------

const params = new URLSearchParams(location.search);
startLevel(1);
const shot = params.get('shot');
if (shot) applyShot(state, shot, { startLevel });
state.muted = isMuted();
requestAnimationFrame(frame);
