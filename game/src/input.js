// input.js — keyboard and mouse, translated into game intents. The keeper can
// be walked step by step (WASD / arrows, hold to keep going) or sent strolling
// with a click: hovering a corridor previews the route, clicking walks it.

import { DIRS } from './config.js';
import { cellAtPixel } from './render.js';

const KEY_DIRS = {
  ArrowUp: 0, KeyW: 0,
  ArrowRight: 1, KeyD: 1,
  ArrowDown: 2, KeyS: 2,
  ArrowLeft: 3, KeyA: 3,
};

/**
 * Wire DOM events to callbacks:
 *   onDir(dirIndex|null)  held walking direction changed
 *   onHover(cell)         mouse over a maze cell (-1 = none)
 *   onClickCell(cell)     clicked a maze cell
 *   onAction(name)        'confirm' | 'pause' | 'restart' | 'mute'
 *   onAnyGesture()        first interaction (audio unlock)
 */
export function attachInput(canvas, getState, callbacks) {
  const held = []; // stack of held direction indexes, most recent last

  const emitDir = () => callbacks.onDir(held.length ? held[held.length - 1] : null);

  window.addEventListener('keydown', (e) => {
    callbacks.onAnyGesture();
    if (e.code in KEY_DIRS) {
      e.preventDefault();
      const d = KEY_DIRS[e.code];
      if (!held.includes(d)) { held.push(d); emitDir(); }
      return;
    }
    if (e.repeat) return;
    if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); callbacks.onAction('confirm'); }
    else if (e.code === 'KeyP' || e.code === 'Escape') callbacks.onAction('pause');
    else if (e.code === 'KeyR') callbacks.onAction('restart');
    else if (e.code === 'KeyM') callbacks.onAction('mute');
  });

  window.addEventListener('keyup', (e) => {
    if (!(e.code in KEY_DIRS)) return;
    const d = KEY_DIRS[e.code];
    const i = held.indexOf(d);
    if (i >= 0) held.splice(i, 1);
    emitDir();
  });
  window.addEventListener('blur', () => { held.length = 0; emitDir(); });

  // Canvas is CSS-scaled to fit the window; map pixels back to 1280×800 space.
  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  };
  const cellUnder = (e) => {
    const state = getState();
    if (!state.layout) return -1;
    const p = toCanvas(e);
    return cellAtPixel(state.layout, state.level, p.x, p.y);
  };

  canvas.addEventListener('mousemove', (e) => callbacks.onHover(cellUnder(e)));
  canvas.addEventListener('mouseleave', () => callbacks.onHover(-1));
  canvas.addEventListener('click', (e) => {
    callbacks.onAnyGesture();
    callbacks.onClickCell(cellUnder(e));
  });
  // Touch: tap a corridor to walk there (desktop-first, but harmless to allow).
  canvas.addEventListener('touchstart', (e) => {
    callbacks.onAnyGesture();
    const t = e.changedTouches[0];
    callbacks.onClickCell(cellUnder(t));
    e.preventDefault();
  }, { passive: false });
}

export const dirByIndex = (i) => DIRS[i];
