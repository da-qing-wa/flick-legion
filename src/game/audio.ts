/** All sound effects and music are synthesized live. There are no audio files. */
import { store } from './store.ts';

let ctx: AudioContext | null = null;
let out: GainNode;
let musicOut: GainNode;
let noise: AudioBuffer;
const LEVEL = { sound: 0.5, music: 0.16 };
const off = { sound: localStorage.getItem('muted') === '1', music: localStorage.getItem('musicOff') === '1' };

/** Browsers only allow sound after the first tap. */
export function unlockAudio(): void {
  if (!ctx) {
    ctx = new AudioContext();
    out = ctx.createGain();
    musicOut = ctx.createGain();
    out.gain.value = off.sound ? 0 : LEVEL.sound;
    musicOut.gain.value = off.music ? 0 : LEVEL.music;
    // Sending several units flying at once piles up sounds, so limit the peak to avoid clipping
    const limit = new DynamicsCompressorNode(ctx, { threshold: -9, knee: 6, ratio: 14, attack: 0.002, release: 0.12 });
    out.connect(limit);
    musicOut.connect(limit);
    limit.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== 'running') void ctx.resume();
}

/** For the music. Null until sound is unlocked. */
export const musicBus = () => (ctx && ctx.state === 'running' ? { ctx, out: musicOut, noise } : null);

export const isOff = (kind: 'sound' | 'music') => off[kind];
export function toggle(kind: 'sound' | 'music'): void {
  off[kind] = !off[kind];
  store(kind === 'sound' ? 'muted' : 'musicOff', off[kind] ? '1' : '0');
  if (ctx) (kind === 'sound' ? out : musicOut).gain.value = off[kind] ? 0 : LEVEL[kind];
}

/** Goes silent while the page is in the background. */
document.addEventListener('visibilitychange', () => { if (ctx) void (document.hidden ? ctx.suspend() : ctx.resume()); });

function envelope(peak: number, dur: number, delay: number): GainNode {
  const g = ctx!.createGain(), t = ctx!.currentTime + delay;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(out);
  return g;
}

function tone(type: OscillatorType, from: number, to: number, dur: number, peak: number, delay = 0): void {
  if (!ctx) return;
  const o = ctx.createOscillator(), t = ctx.currentTime + delay;
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  o.connect(envelope(peak, dur, delay));
  o.start(t);
  o.stop(t + dur + 0.02);
}

function hiss(filter: BiquadFilterType, from: number, to: number, dur: number, peak: number, q = 1): void {
  if (!ctx) return;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), t = ctx.currentTime;
  s.buffer = noise;
  f.type = filter;
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  s.connect(f).connect(envelope(peak, dur, 0));
  s.start(t, Math.random() * 0.5, dur + 0.05);
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));

export const sfx = {
  launch(power: number) { hiss('bandpass', 500 + power * 500, 1800, 0.22, 0.25 + power * 0.3, 1.4); tone('triangle', 180, 420, 0.12, 0.2); },
  hit(force: number) { const f = clamp(force); tone('sine', 190, 48, 0.2, 0.5 + f * 0.5); hiss('lowpass', 2600, 300, 0.12, 0.35 + f * 0.4); tone('square', 820 + Math.random() * 160, 560, 0.09, 0.08 + f * 0.08); },
  bump(force: number) { tone('sine', 240, 90, 0.11, 0.15 + clamp(force) * 0.35); },
  wood(force: number) { tone('triangle', 330, 140, 0.1, 0.2 + clamp(force) * 0.4); hiss('bandpass', 1200, 500, 0.06, 0.2); },
  arrow() { hiss('highpass', 2400, 5200, 0.16, 0.3); },
  arrowHit() { tone('triangle', 520, 170, 0.09, 0.4); hiss('bandpass', 2400, 900, 0.07, 0.4); },
  fire() { hiss('bandpass', 300, 900, 0.5, 1.5, 0.8); },
  boom() { tone('sine', 130, 30, 0.55, 1); hiss('lowpass', 1800, 90, 0.5, 0.9); },
  splash() { hiss('lowpass', 3200, 260, 0.55, 0.8); tone('sine', 420, 110, 0.22, 0.25); tone('sine', 300, 720, 0.1, 0.12, 0.2); },
  grave() { tone('sine', 110, 60, 0.3, 0.5); },
  turn() { tone('triangle', 660, 660, 0.09, 0.14); tone('triangle', 990, 990, 0.12, 0.14, 0.08); },
  click() { tone('triangle', 700, 500, 0.05, 0.18); },
  sizzle() { hiss('highpass', 5200, 1200, 0.7, 0.6); hiss('lowpass', 900, 120, 0.4, 0.6); },
  fall() { tone('sine', 900, 140, 0.8, 0.3); hiss('bandpass', 900, 200, 0.7, 0.5, 1.2); },
  ice() { tone('triangle', 1900, 2600, 0.12, 0.16); tone('triangle', 2500, 1700, 0.2, 0.14, 0.05); hiss('highpass', 5000, 7000, 0.18, 0.18); },
  zap() { tone('sawtooth', 1400, 90, 0.22, 0.4); hiss('highpass', 3000, 900, 0.3, 0.6); tone('square', 90, 60, 0.3, 0.25, 0.03); },
  wind() { hiss('bandpass', 400, 1900, 0.45, 2.4, 2.2); },
  gun() { tone('square', 260, 40, 0.16, 0.5); hiss('lowpass', 5200, 260, 0.3, 1); },
  magic() { tone('sine', 520, 1240, 0.22, 0.25); tone('triangle', 780, 1860, 0.22, 0.12, 0.04); },
  swap() { tone('sine', 1300, 300, 0.2, 0.3); tone('sine', 300, 1300, 0.2, 0.3, 0.1); },
  heal() { [660, 880, 1100].forEach((f, i) => tone('sine', f, f, 0.22, 0.2, i * 0.06)); },
  raise() { tone('sawtooth', 70, 150, 0.5, 0.25); tone('triangle', 210, 330, 0.5, 0.2, 0.08); },
  horn() { tone('sawtooth', 294, 294, 0.16, 0.16); tone('sawtooth', 440, 440, 0.34, 0.18, 0.15); },
  clank() { tone('square', 1250, 1150, 0.16, 0.16); tone('triangle', 2100, 1900, 0.22, 0.22); hiss('highpass', 4000, 2500, 0.06, 0.4); },
  spring() { tone('triangle', 180, 760, 0.16, 0.4); tone('sine', 760, 340, 0.2, 0.22, 0.12); },
  rumble() { tone('sine', 70, 28, 0.9, 1); hiss('lowpass', 700, 80, 0.9, 1); },
  coin() { tone('square', 988, 988, 0.07, 0.1); tone('square', 1319, 1319, 0.2, 0.1, 0.07); },
  upgrade() { [523, 659, 784, 1047].forEach((f, i) => tone('square', f, f, 0.12, 0.09, i * 0.06)); },
  deny() { tone('square', 200, 150, 0.14, 0.14); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.35, 0.28, i * 0.13)); },
  lose() { [440, 370, 311, 233].forEach((f, i) => tone('triangle', f, f * 0.97, 0.4, 0.26, i * 0.17)); },
};
