import assert from 'node:assert/strict';
import { Island, pts, type MapDef } from '../src/sim/island.ts';
import type { UnitKind } from '../src/sim/units.ts';
import { DEFAULT_TUNING, World, type Body, type Tuning } from '../src/sim/world.ts';

/** A large empty field, for testing collisions and skills on their own. */
export const FLAT: MapDef = {
  id: 'meadow', name: 'Green Meadow', rule: 'Knock enemies into the water and they\'re out, no matter how much HP is left.', lands: [pts([100, 100], [1620, 100], [1620, 1040], [100, 1040])], holes: [], bridges: [],
  obstacles: [], crates: [], graves: [], patches: [], vents: [], liquid: 'water', friction: 1, homes: [{ x: 400, y: 570 }, { x: 1320, y: 570 }],
};
const bare = new Island(FLAT);
export const world = (tuning: Partial<Tuning> = {}, def: Partial<MapDef> = {}) =>
  new World(Object.keys(def).length ? new Island({ ...FLAT, ...def }) : bare, { ...DEFAULT_TUNING, ...tuning });

export function run(w: World): void {
  let n = 0;
  while (!w.settled && n++ < 6000) w.step();
  assert.ok(n < 6000, 'never comes to rest');
}
export const lost = (b: Body) => b.maxHp - b.hp;

/** A `kind` at (300, 430) attacks the enemy at x, to its right. */
export function duel(kind: UnitKind, x: number, power = 0.6, foe: UnitKind = 'footman') {
  const w = world();
  const a = w.addUnit(kind, 0, 300, 430), b = w.addUnit(foe, 1, x, 430);
  w.launch(a.id, 0, power);
  return { w, a, b };
}
