// audio.js — procedural WebAudio sound, no audio files.
// Engine hum (two detuned oscillators whose pitch follows speed), a boost
// whoosh (filtered noise sweep), a wall-scrape buzz, and countdown beeps.
// Everything is created lazily on the first user gesture; every call is
// guarded so a browser without audio (or a headless run) never breaks the game.

let ctx = null;
let engineOscA = null;
let engineOscB = null;
let engineGain = null;
let noiseBuffer = null;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return true;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    engineOscA = ctx.createOscillator();
    engineOscB = ctx.createOscillator();
    engineOscA.type = 'sawtooth';
    engineOscB.type = 'square';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineOscA.connect(filter);
    engineOscB.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOscA.start();
    engineOscB.start();
    return true;
  } catch {
    ctx = null;
    return false;
  }
}

// Engine pitch + volume follow the player's speed (0..1 of top speed).
export function engineSound(speedNorm, boosting) {
  if (!ctx || !engineGain) return;
  try {
    const t = ctx.currentTime;
    const freq = 52 + speedNorm * 190 + (boosting ? 60 : 0);
    engineOscA.frequency.setTargetAtTime(freq, t, 0.06);
    engineOscB.frequency.setTargetAtTime(freq * 1.5, t, 0.06);
    engineGain.gain.setTargetAtTime(0.028 + speedNorm * 0.05, t, 0.08);
  } catch { /* audio is decoration; never break the game */ }
}

function blip(freq, dur, type, vol, when = 0) {
  if (!ctx) return;
  try {
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  } catch { /* ignore */ }
}

export function beepCount() { blip(440, 0.12, 'sine', 0.16); }
export function beepGo() { blip(880, 0.3, 'sine', 0.22); blip(1320, 0.2, 'sine', 0.1, 0.02); }
export function beepLap() { blip(660, 0.1, 'triangle', 0.14); blip(990, 0.16, 'triangle', 0.14, 0.09); }
export function beepFinish() {
  [523, 659, 784, 1047].forEach((f, i) => blip(f, 0.22, 'triangle', 0.15, i * 0.11));
}

export function boostWhoosh() {
  if (!ctx || !noiseBuffer) return;
  try {
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(500, t);
    f.frequency.exponentialRampToValueAtTime(4200, t + 0.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    src.connect(f);
    f.connect(g);
    g.connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.6);
  } catch { /* ignore */ }
}

export function scrapeBuzz() {
  if (!ctx || !noiseBuffer) return;
  try {
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    src.connect(f);
    f.connect(g);
    g.connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.2);
  } catch { /* ignore */ }
}
