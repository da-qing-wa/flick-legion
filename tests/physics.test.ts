import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseAim } from '../src/sim/ai.ts';
import { Battle, type Armies } from '../src/sim/battle.ts';
import { Island } from '../src/sim/island.ts';
import { MAPS } from '../src/sim/maps.ts';
import { previewAim } from '../src/sim/preview.ts';
import { UNITS, type UnitKind } from '../src/sim/units.ts';
import { DEFAULT_TUNING, bumpDamage, strikeDamage } from '../src/sim/world.ts';
import { run, world } from './helpers.ts';

const island = new Island(MAPS[1]);
const squad = (...kinds: UnitKind[]) => kinds.map((kind) => ({ kind, level: 0 }));
const five = squad('footman', 'pike', 'archer', 'heavy', 'mage');
const armies: Armies = [five, five];

test('a full launch slides exactly `reach`, in proportion to the pull', () => {
  for (const [p, want] of [[1, UNITS.footman.reach], [0.5, UNITS.footman.reach / 2]]) {
    const w = world();
    const u = w.addUnit('footman', 0, 300, 420);
    w.launch(u.id, 0, p);
    run(w);
    assert.ok(Math.abs(u.x - 300 - want) < 8, `slid ${u.x - 300}`);
  }
});

test('when heavy meets light, the light one flies farther', () => {
  const push = (foe: 'heavy' | 'footman') => {
    const w = world();
    const a = w.addUnit('swordsman', 0, 300, 430), b = w.addUnit(foe, 1, 420, 430);
    w.launch(a.id, 0, 0.6);
    run(w);
    return b.x - 420;
  };
  assert.ok(push('footman') > push('heavy') * 1.5);
});

test('plain collisions conserve momentum', () => {
  const w = world();
  const a = w.addUnit('heavy', 0, 300, 430), b = w.addUnit('footman', 0, 380, 430);
  w.launch(a.id, 0, 1);
  let before = 0;
  while (!w.events.some((e) => e.t === 'contact')) { before = a.vx * a.mass + b.vx * b.mass; w.step(); }
  const after = a.vx * a.mass + b.vx * b.mass;
  assert.ok(Math.abs(after - before) < 20, `${before} → ${after}`);
});

test('damage does not depend on strength and counts once per target and action', () => {
  for (const p of [0.4, 1]) {
    const w = world();
    const a = w.addUnit('footman', 0, 300, 430), b = w.addUnit('heavy', 1, 370, 430);
    w.launch(a.id, 0, p);
    run(w);
    assert.equal(b.maxHp - b.hp, strikeDamage(12, 9));
    assert.equal(a.hp, a.maxHp);
  }
});

test('billiards: friends lose no HP, enemies hit by a friend lose a little', () => {
  const w = world();
  const a = w.addUnit('heavy', 0, 300, 430), mate = w.addUnit('footman', 0, 370, 430), foe = w.addUnit('footman', 1, 440, 430);
  w.launch(a.id, 0, 0.5);
  run(w);
  assert.equal(mate.hp, mate.maxHp);
  assert.equal(foe.maxHp - foe.hp, bumpDamage(UNITS.heavy.atk));
});

test('sliding into the sea means out, with no gravestone', () => {
  const w = world();
  const a = w.addUnit('footman', 0, 260, 430);
  w.launch(a.id, Math.PI, 1);
  run(w);
  w.endAction();
  assert.ok(a.drowned && !a.present);
  assert.equal(w.bodies.filter((b) => b.type === 'grave').length, 0);
});

test('a unit without HP turns into a gravestone that can be pushed', () => {
  const w = world();
  const a = w.addUnit('pike', 0, 300, 430), b = w.addUnit('mage', 1, 360, 430);
  b.hp = 1;
  w.launch(a.id, 0, 0.3);
  run(w);
  w.endAction();
  const grave = w.bodies.find((x) => x.type === 'grave')!;
  assert.ok(grave && !b.present);
  const x0 = grave.x;
  w.launch(a.id, Math.atan2(grave.y - a.y, grave.x - a.x), 1);
  run(w);
  assert.ok(grave.x > x0 + 20);
});

test('obstacles stop arrows but not fireballs', () => {
  const at = (kind: 'archer' | 'mage') => {
    const w = world({}, { obstacles: [{ x: 420, y: 430, r: 24, kind: 'rock' }] });
    const a = w.addUnit(kind, 0, 300, 430), b = w.addUnit('footman', 1, 560, 430);
    w.launch(a.id, 0, 0.1);
    run(w);
    return b.maxHp - b.hp;
  };
  assert.equal(at('archer'), 0);
  assert.equal(at('mage'), strikeDamage(UNITS.mage.atk, 4));
});

test('the preview matches what really happens', () => {
  const b = new Battle(island, DEFAULT_TUNING, armies, 7);
  const me = b.nextActor();
  for (let k = 0; k < 24; k++) {
    const angle = (k / 24) * Math.PI * 2;
    const p = previewAim(b.world, me.id, angle, 0.8);
    const w = b.world.clone();
    w.launch(me.id, angle, 0.8);
    w.events.length = 0;
    let end: { x: number; y: number } | null = null;
    while (!end) {
      w.step();
      const u = w.bodies[me.id];
      if (w.events.some((e) => (e.t === 'contact' && (e.a === me.id || e.b === me.id)) || (e.t === 'splash' && e.id === me.id)) || (u.vx === 0 && u.vy === 0)) end = { x: u.x, y: u.y };
      w.events.length = 0;
    }
    assert.ok(Math.hypot(end.x - p.end.x, end.y - p.end.y) < 1e-6);
  }
});

test('the turn forecast matches the real order', () => {
  const b = new Battle(island, DEFAULT_TUNING, armies, 3);
  const plan = b.upcoming(8).map((u) => u.id);
  const real: number[] = [];
  for (let i = 0; i < 8; i++) { const u = b.nextActor(); real.push(u.id); b.finishAction(u); }
  assert.deepEqual(real, plan);
});

test('a whole battle is reproducible from its seed', () => {
  const play = () => {
    const b = new Battle(island, DEFAULT_TUNING, armies, 11);
    for (let i = 0; i < 6 && b.winner === null; i++) {
      const u = b.nextActor();
      const aim = chooseAim(b.world, u.id, b.rng);
      b.world.launch(u.id, aim.angle, aim.power);
      run(b.world);
      b.finishAction(u);
    }
    return b.world.bodies.map((x) => [x.x, x.y, x.hp]);
  };
  assert.deepEqual(play(), play());
});
