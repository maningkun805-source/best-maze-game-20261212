// config.js — every tunable number and colour for Wick & Thicket, in one place.
// The maze, the keeper and the HUD all read from here so the look stays coherent.

export const VIEW = { width: 1280, height: 800 };          // fixed internal canvas size
export const TOP_BAR_H = 64;                               // title / objective strip
export const MAZE_BOX = { x: 24, y: 84, w: 872, h: 692 };  // where the hedge maze is drawn
export const SIDE_BOX = { x: 916, y: 84, w: 340, h: 692 };// HUD + explored map panel

export const PLAYER_SPEED = 6.2;      // cells per second while walking
export const REVEAL_DEPTH = 4;        // lantern light floods this many corridor steps
export const TRAP_TIME_COST = 5;      // seconds a thorn pit steals
export const SENTRY_TIME_COST = 10;   // seconds a sentry catch steals (plus one flame)
export const START_FLAMES = 3;        // lantern flames = lives for the whole run
export const GEM_SCORE = 100;
export const KEY_SCORE = 250;

// Direction table. Wall bits in a cell: N=1, E=2, S=4, W=8 (bit set = hedge there).
export const DIRS = [
  { name: 'north', dx: 0, dy: -1, bit: 1, opposite: 4 },
  { name: 'east',  dx: 1, dy: 0,  bit: 2, opposite: 8 },
  { name: 'south', dx: 0, dy: 1,  bit: 4, opposite: 1 },
  { name: 'west',  dx: -1, dy: 0, bit: 8, opposite: 2 },
];

// One row per level band: the maze grows, then locks, thorns and sentries join in.
// Later levels keep the last row's hazards and keep growing to a cap.
export function levelConfig(level) {
  const cols = Math.min(15 + level * 2, 33);
  const rows = Math.min(11 + level * 2, 23);
  return {
    level,
    cols,
    rows,
    lockedExit: level >= 2,                       // brass key needed from level 2 on
    gems: 4 + level,                              // collectibles tucked into dead ends
    traps: level >= 2 ? 2 + level : 0,            // thorn pits on tempting shortcuts
    sentries: level >= 3 ? Math.min(1 + Math.floor((level - 3) / 2), 4) : 0,
    sentrySpeed: 1.55 + level * 0.12,             // cells per second along their patrol
    braid: 0.10 + Math.min(level, 6) * 0.015,     // fraction of dead ends knocked into loops
    timeLimit: Math.round(38 + cols * rows * 0.16), // lantern seconds for the level
  };
}

export const COLORS = {
  night: '#07161a',        // page / backdrop
  panel: '#0d2429',        // sidebar panel
  panelEdge: '#1e454c',
  cream: '#f3e9cf',        // main text
  dim: '#9db8b2',          // secondary text
  floorLit: '#e6d29b',     // explored corridor, warm in lantern light
  floorLitAlt: '#dcc488',
  floorDark: '#14303a',    // unexplored corridor
  floorDarkAlt: '#12303a',
  hedge: '#1c4a30',        // wall body
  hedgeTop: '#2f7d4c',     // wall highlight ridge
  hedgeDark: '#123322',    // wall shadow side
  leaf: '#3f9e5f',
  lantern: '#ffb84d',      // keeper's lantern + accents
  lanternCore: '#fff3c4',
  cloak: '#b8433a',        // keeper's red cloak
  cloakDark: '#8c2f28',
  exit: '#37e0a0',         // glowing way out
  exitCore: '#d8fff0',
  key: '#ffd23e',
  gem: '#ff5fa2',
  gemAlt: '#4dd8ff',
  thorn: '#c73e4e',
  sentry: '#8a5cff',       // violet patrol wraiths
  sentryDark: '#5a38b8',
  danger: '#ff6b5e',
  path: '#fff3c4',         // click-to-walk preview dots
};

export const FONT_TITLE = '700 34px Georgia, "Times New Roman", serif';
export const FONT_BIG = '700 40px Georgia, "Times New Roman", serif';
export const FONT_HUD = '700 15px system-ui, "Segoe UI", sans-serif';
export const FONT_LABEL = '700 11px system-ui, "Segoe UI", sans-serif';
export const FONT_TEXT = '400 14px system-ui, "Segoe UI", sans-serif';
export const FONT_SMALL = '400 12.5px system-ui, "Segoe UI", sans-serif';
