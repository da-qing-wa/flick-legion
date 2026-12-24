import { gaussian, type Rng } from './rng.ts';
import { UNITS, isStriker } from './units.ts';
import { MIN_POWER, VENT, type Body, type World } from './world.ts';

export interface Aim { angle: number; power: number }

const MAX_STEPS = 720;
const EDGE = 75;
const nearEdge = (w: World, b: Body) => Math.max(0, EDGE - w.island.shoreDistance(b.x, b.y));

/** Plays one shot out in its head and scores the result. */
export function scoreAim(world: World, id: number, aim: Aim): number {
  const w = world.clone();
  w.launch(id, aim.angle, aim.power);
  for (let i = 0; i < MAX_STEPS && !w.settled; i++) {
    w.step();
    w.events.length = 0;
  }
  const team = world.bodies[id].team;
  let score = 0;
  for (const before of world.bodies) {
    if (before.type !== 'unit' || !before.present || before.hp <= 0) continue;
    const now = w.bodies[before.id];
    if (before.team === team) {
      if (now.drowned) score -= before.hp + 70;
      else {
        score += now.hp - before.hp;
        if (now.hp <= 0) score -= 60;
        if (before.id !== id) score += (before.wait - now.wait) * 0.5;
      }
      continue;
    }
    if (now.drowned) score += before.hp + 50;
    else {
      score += before.hp - now.hp;
      if (now.hp <= 0) score += 40;
      else score += 0.12 * (nearEdge(w, now) - nearEdge(world, before)) + 0.35 * (now.wait - before.wait);
    }
  }
  // Summoned skeletons
  for (let i = world.bodies.length; i < w.bodies.length; i++) if (w.bodies[i].type === 'unit') score += 28;
  // Do not linger beside a vent that is about to erupt
  const vent = w.ventIn <= 3 ? w.island.def.vents[w.vent] : undefined;
  if (vent) for (const b of w.units()) if (Math.hypot(b.x - vent.x, b.y - vent.y) < VENT.r + b.r) score += b.team === team ? -9 : 9;
  const me = w.bodies[id];
  if (me.present) {
    score -= 0.3 * nearEdge(w, me);
    // With nobody in reach, move toward the enemy so the two sides do not shuffle in place
    let nearest = Infinity;
    for (const e of w.bodies) if (e.type === 'unit' && e.present && e.hp > 0 && e.team !== team) nearest = Math.min(nearest, Math.hypot(e.x - me.x, e.y - me.y));
    if (nearest < Infinity) score -= nearest * (isStriker(UNITS[me.kind!]) ? 0.02 : 0.012);
  }
  return score;
}

/** Picks the best shot, then adds a tremor of aiError degrees. Yields after every candidate so the picture never stutters. */
export function* searchAim(world: World, id: number, rng: Rng, fine = 1): Generator<void, Aim> {
  const me = world.bodies[id], def = UNITS[me.kind!];
  const angles: number[] = [];
  const around = Math.round(28 * fine);
  for (let i = 0; i < around; i++) angles.push((i / around) * Math.PI * 2);
  const targets = world.bodies.filter((b) => b.type === 'unit' && b.present && b.hp > 0 && b.id !== id && (b.team !== me.team || def.shot?.heal))
    .map((b) => ({ b, d: Math.hypot(b.x - me.x, b.y - me.y) })).sort((p, q) => p.d - q.d).slice(0, 6);
  const offsets = fine >= 1 ? [-0.14, -0.06, 0, 0.06, 0.14] : [-0.08, 0, 0.08];
  for (const { b } of targets) {
    const to = Math.atan2(b.y - me.y, b.x - me.x);
    for (const off of offsets) angles.push(to + off);
  }
  let powers = isStriker(def) ? [0.25, 0.5, 0.75, 1] : [MIN_POWER, 0.45, 0.9];
  if (def.shot?.lob) powers = [0.25, 0.4, 0.55, 0.7, 0.85, 1];
  if (def.shot?.volley) powers = [0.2, 0.5, 0.9];
  if (fine < 1 && isStriker(def)) powers = [0.4, 0.7, 1];
  let best: Aim = { angle: 0, power: MIN_POWER };
  let bestScore = -Infinity;
  for (const angle of angles) for (const power of powers) {
    const score = scoreAim(world, id, { angle, power });
    if (score > bestScore) { bestScore = score; best = { angle, power }; }
    yield;
  }
  const shake = world.tuning.aiError;
  return {
    angle: best.angle + (gaussian(rng) * shake * Math.PI) / 180,
    power: Math.min(1, Math.max(MIN_POWER, best.power * (1 + gaussian(rng) * shake * 0.012))),
  };
}

export function chooseAim(world: World, id: number, rng: Rng, fine = 1): Aim {
  const search = searchAim(world, id, rng, fine);
  for (;;) {
    const r = search.next();
    if (r.done) return r.value;
  }
}
