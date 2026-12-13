// audio.js — every sound is synthesized with WebAudio oscillators; the game
// ships no audio files. A soft pluck for steps, a chime for gems, a low thud
// for hedges and thorns, a little arpeggio when the exit is reached.

let ctx = null;
let muted = false;

/** Create/resume the context on a user gesture (browser autoplay rules). */
export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

export function toggleMute() {
  muted = !muted;
  return muted;
}
export const isMuted = () => muted;

/** One enveloped oscillator note. */
function tone(freq, { type = 'sine', dur = 0.15, vol = 0.12, delay = 0, slide = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export const sfx = {
  step() { tone(190 + Math.random() * 40, { type: 'triangle', dur: 0.06, vol: 0.035 }); },
  bump() { tone(82, { type: 'sine', dur: 0.16, vol: 0.16, slide: -30 }); },
  gem() { tone(1180, { dur: 0.14, vol: 0.1 }); tone(1770, { dur: 0.2, vol: 0.08, delay: 0.06 }); },
  key() {
    tone(880, { type: 'triangle', dur: 0.14, vol: 0.12 });
    tone(1320, { type: 'triangle', dur: 0.22, vol: 0.12, delay: 0.09 });
  },
  thorn() { tone(220, { type: 'sawtooth', dur: 0.25, vol: 0.09, slide: -140 }); },
  caught() {
    tone(392, { type: 'sawtooth', dur: 0.3, vol: 0.1, slide: -200 });
    tone(196, { type: 'sawtooth', dur: 0.45, vol: 0.1, delay: 0.12, slide: -80 });
  },
  locked() { tone(330, { type: 'square', dur: 0.1, vol: 0.05 }); tone(262, { type: 'square', dur: 0.16, vol: 0.05, delay: 0.1 }); },
  tick() { tone(1560, { dur: 0.05, vol: 0.05 }); },
  win() {
    [523, 659, 784, 1047].forEach((f, i) =>
      tone(f, { type: 'triangle', dur: 0.32, vol: 0.13, delay: i * 0.11 }));
  },
  lose() {
    [392, 330, 262, 196].forEach((f, i) =>
      tone(f, { type: 'triangle', dur: 0.4, vol: 0.12, delay: i * 0.16 }));
  },
};
