import { makeRng } from '../sim/rng.ts';
import type { ThemeId } from '../sim/island.ts';
import { musicBus } from './audio.ts';

/** A tune is only a mode, chords and a rhythm. The melody grows from a fixed seed, so it is the same every time. */
interface Tune {
  bpm: number;
  /** MIDI number of the tonic. */
  root: number;
  scale: number[];
  /** Chord root of each bar, as a scale degree. */
  chords: number[];
  lead: OscillatorType;
  /** Kick, snare and hi-hat, 16 steps per bar. */
  drums: [string, string, string];
  bass: string;
  seed: number;
  /** How busy the melody is, from 0 to 1. */
  busy: number;
}
const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10], DORIAN = [0, 2, 3, 5, 7, 9, 10], PHRYGIAN = [0, 1, 4, 5, 7, 8, 10], PENTA = [0, 2, 4, 7, 9, 12, 14], LYDIAN = [0, 2, 4, 6, 7, 9, 11];
const MARCH: Tune['drums'] = ['x.......x.......', '....x.......x.xx', 'x.x.x.x.x.x.x.x.'];
const LIGHT: Tune['drums'] = ['x.....x...x.....', '....x.......x...', '..x...x...x...x.'];
const SLOW: Tune['drums'] = ['x...............', '........x.......', '....x.......x...'];
const DRIVE: Tune['drums'] = ['x...x...x...x...', '....x.......x...', 'x.xxx.xxx.xxx.xx'];

const TUNES: Record<ThemeId | 'title' | 'boss', Tune> = {
  title: { bpm: 104, root: 60, scale: MAJOR, chords: [0, 4, 5, 3, 0, 4, 3, 4], lead: 'triangle', drums: MARCH, bass: 'x...x...x...x.x.', seed: 21, busy: 0.6 },
  meadow: { bpm: 112, root: 62, scale: MAJOR, chords: [0, 3, 4, 0, 5, 3, 4, 4], lead: 'triangle', drums: LIGHT, bass: 'x.....x.x.....x.', seed: 3, busy: 0.65 },
  beach: { bpm: 118, root: 65, scale: PENTA, chords: [0, 2, 3, 2, 0, 2, 3, 0], lead: 'sine', drums: ['x..x..x.x..x..x.', '....x.......x...', '..x...x...x...x.'], bass: 'x..x..x.x..x..x.', seed: 14, busy: 0.7 },
  wharf: { bpm: 126, root: 57, scale: DORIAN, chords: [0, 3, 0, 6, 0, 3, 6, 0], lead: 'square', drums: MARCH, bass: 'x..x..x.x..x..x.', seed: 8, busy: 0.75 },
  plaza: { bpm: 108, root: 55, scale: MAJOR, chords: [0, 0, 3, 4, 5, 3, 4, 0], lead: 'square', drums: MARCH, bass: 'x...x...x...x...', seed: 31, busy: 0.55 },
  lakes: { bpm: 96, root: 60, scale: LYDIAN, chords: [0, 1, 0, 4, 5, 1, 4, 0], lead: 'sine', drums: LIGHT, bass: 'x.......x.......', seed: 12, busy: 0.5 },
  snow: { bpm: 90, root: 64, scale: MAJOR, chords: [5, 3, 0, 4, 5, 3, 4, 4], lead: 'sine', drums: SLOW, bass: 'x.......x.......', seed: 40, busy: 0.45 },
  swamp: { bpm: 88, root: 52, scale: DORIAN, chords: [0, 0, 6, 0, 3, 0, 6, 4], lead: 'triangle', drums: ['x.....x.........', '........x.....x.', '..x...x...x...x.'], bass: 'x.....x.....x...', seed: 17, busy: 0.4 },
  graveyard: { bpm: 84, root: 57, scale: MINOR, chords: [0, 5, 3, 4, 0, 5, 1, 4], lead: 'triangle', drums: SLOW, bass: 'x.......x...x...', seed: 23, busy: 0.4 },
  volcano: { bpm: 132, root: 50, scale: PHRYGIAN, chords: [0, 1, 0, 6, 0, 1, 3, 1], lead: 'sawtooth', drums: DRIVE, bass: 'x.xxx.xxx.xxx.xx', seed: 5, busy: 0.6 },
  castle: { bpm: 120, root: 50, scale: MINOR, chords: [0, 5, 2, 6, 0, 3, 4, 4], lead: 'square', drums: DRIVE, bass: 'x.x.x.x.x.x.x.x.', seed: 9, busy: 0.6 },
  cell: { bpm: 100, root: 53, scale: MINOR, chords: [0, 0, 5, 4, 0, 3, 5, 4], lead: 'triangle', drums: ['x.....x.x.......', '....x.......x...', 'x...x...x...x...'], bass: 'x.....x.x...x...', seed: 51, busy: 0.5 },
  icecave: { bpm: 92, root: 61, scale: DORIAN, chords: [0, 3, 6, 0, 5, 3, 6, 4], lead: 'sine', drums: SLOW, bass: 'x.......x.....x.', seed: 58, busy: 0.55 },
  forge: { bpm: 124, root: 48, scale: PHRYGIAN, chords: [0, 0, 1, 0, 6, 0, 1, 0], lead: 'square', drums: ['x...x...x...x...', '..x...x...x...x.', 'x.x.x.x.x.x.x.x.'], bass: 'x..xx..xx..xx.x.', seed: 77, busy: 0.55 },
  crypt: { bpm: 80, root: 54, scale: PHRYGIAN, chords: [0, 1, 0, 5, 3, 1, 5, 4], lead: 'sine', drums: ['x.........x.....', '........x.......', '....x.......x...'], bass: 'x.........x.....', seed: 90, busy: 0.4 },
  boss: { bpm: 144, root: 52, scale: MINOR, chords: [0, 0, 5, 6, 0, 0, 3, 4], lead: 'sawtooth', drums: DRIVE, bass: 'x.xxx.xxx.xxx.xx', seed: 66, busy: 0.8 },
};
export type TuneId = keyof typeof TUNES;

/** Eight eighth notes per bar, null for a rest. Repeats as A A' B A', which is what makes it sound like a song. */
function compose(t: Tune): (number | null)[][] {
  const rng = makeRng(t.seed);
  const phrase = (chords: number[]) => {
    let at = chords[0] + 4;
    return chords.map((c) => Array.from({ length: 8 }, (_, i) => {
      const strong = i % 4 === 0;
      if (!strong && rng() > t.busy) return null;
      if (strong) {
        // Strong beats land on the chord note closest to the previous one
        const tones = [0, 2, 4, 7, 9].map((d) => c + d);
        const near = tones.sort((a, b) => Math.abs(a - at) - Math.abs(b - at));
        at = near[rng() < 0.7 ? 0 : 1];
      } else at += rng() < 0.5 ? -1 : 1;
      at = Math.max(1, Math.min(12, at));
      return at;
    }));
  };
  const a = phrase(t.chords.slice(0, 4)), b = phrase(t.chords.slice(4));
  const ending = [...a.slice(0, 3), [t.chords[3] + 4, null, t.chords[3] + 2, null, 7, null, null, null]];
  return [...a, ...ending, ...b, ...ending];
}

let current: { id: TuneId; tune: Tune; melody: (number | null)[][]; step: number; next: number } | null = null;

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const pitch = (t: Tune, degree: number) => t.root + t.scale[((degree % 7) + 7) % 7] + 12 * Math.floor(degree / 7);

export function playMusic(id: TuneId | null): void {
  if (id === (current?.id ?? null)) return;
  current = id && { id, tune: TUNES[id], melody: compose(TUNES[id]), step: 0, next: 0 };
}

function schedule(): void {
  const bus = musicBus();
  if (!bus || !current) return;
  const { ctx, out, noise } = bus, { tune, melody } = current;
  const sixteenth = 60 / tune.bpm / 4;
  if (current.next < ctx.currentTime) current.next = ctx.currentTime + 0.08;
  const note = (type: OscillatorType, freq: number, at: number, dur: number, peak: number, slide = freq) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (slide !== freq) o.frequency.exponentialRampToValueAtTime(slide, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + dur + 0.02);
  };
  const hit = (at: number, dur: number, peak: number, freq: number) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise;
    f.type = 'highpass';
    f.frequency.value = freq;
    g.gain.setValueAtTime(peak, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(f).connect(g).connect(out);
    s.start(at, Math.random() * 0.8, dur + 0.02);
  };
  while (current.next < ctx.currentTime + 0.35) {
    const at = current.next, bar = Math.floor(current.step / 16) % melody.length, i = current.step % 16;
    const chord = tune.chords[bar < 8 ? bar % 4 : bar < 12 ? 4 + (bar % 4) : bar % 4];
    // Square and sawtooth waves are harsher, so turn them down
    const loud = tune.lead === 'square' ? 0.2 : tune.lead === 'sawtooth' ? 0.17 : 0.5;
    if (i % 2 === 0) {
      const n = melody[bar][i / 2];
      if (n !== null) note(tune.lead, hz(pitch(tune, n) + 12), at, sixteenth * 2.6, loud);
      if (i % 4 === 2) for (const d of [0, 2, 4]) note('triangle', hz(pitch(tune, chord + d)), at, sixteenth * 1.8, 0.1);
    }
    if (tune.bass[i] === 'x') note('triangle', hz(pitch(tune, chord) - 24), at, sixteenth * 2.2, 0.62);
    if (tune.drums[0][i] === 'x') note('sine', 130, at, 0.14, 0.8, 42);
    if (tune.drums[1][i] === 'x') hit(at, 0.11, 0.3, 1600);
    if (tune.drums[2][i] === 'x') hit(at, 0.035, 0.11, 7000);
    current.step++;
    current.next += sixteenth;
  }
}
setInterval(schedule, 90);
