import { UNITS } from './units.ts';
import type { Point, Shot, World } from './world.ts';

export interface AimPreview {
  path: Point[];
  end: Point;
  outcome: 'stop' | 'hit' | 'water';
  /** Where both sides head after the hit. */
  after: { from: Point; dx: number; dy: number }[];
  shots: { from: Point; to: Point; blast: number; light: number; hits: boolean; lob: boolean; wall: boolean }[];
  bolt: Point[] | null;
  gust: { x: number; y: number; angle: number; range: number; half: number } | null;
  /** Radius of the skill used on stopping. */
  aura: number;
}

/** Runs the real simulation ahead of time, but only reveals it up to the first collision. */
export function previewAim(world: World, id: number, angle: number, power: number): AimPreview {
  const w = world.clone();
  w.launch(id, angle, power);
  const me = w.bodies[id], def = UNITS[me.kind!];
  const out: AimPreview = {
    path: [{ x: me.x, y: me.y }], end: { x: me.x, y: me.y }, outcome: 'stop', after: [], shots: [], bolt: null, gust: null,
    aura: def.spin?.r ?? def.rally?.r ?? def.raise?.r ?? 0,
  };
  const live: { shot: Shot; from: Point }[] = [];
  let done = false;
  for (let i = 0; i < 1200; i++) {
    for (const e of w.events) {
      if (e.t === 'shoot') live.push({ shot: e.shot, from: { x: e.shot.x, y: e.shot.y } });
      if (e.t === 'bolt') out.bolt = e.points;
      if (e.t === 'gust') out.gust = e;
      if (e.t === 'swap') done = true;
      if (done) continue;
      if (e.t === 'splash' && e.id === id) { done = true; out.outcome = 'water'; out.end = { x: e.x, y: e.y }; }
      if (e.t === 'contact' && (e.a === id || e.b === id)) {
        done = true;
        out.outcome = 'hit';
        out.end = { x: me.x, y: me.y };
        for (const other of [e.a, e.b]) {
          const b = w.bodies[other], v = b ? Math.hypot(b.vx, b.vy) : 0;
          if (b && v > 30) out.after.push({ from: { x: b.x, y: b.y }, dx: b.vx / v, dy: b.vy / v });
        }
      }
    }
    w.events.length = 0;
    if (!done) {
      out.path.push({ x: me.x, y: me.y });
      if (i > 0 && me.vx === 0 && me.vy === 0) { done = true; out.end = { x: me.x, y: me.y }; }
    }
    if (done && w.shots.length === 0 && (w.action!.volleyLeft === 0 || i > 120)) break;
    w.step();
  }
  out.shots = live.map(({ shot, from }) => ({ from, to: { x: shot.x, y: shot.y }, blast: shot.def.blast, light: shot.def.heal?.r ?? 0, hits: shot.hit, lob: !!shot.def.lob, wall: shot.def.effect === 'wall' }));
  return out;
}
