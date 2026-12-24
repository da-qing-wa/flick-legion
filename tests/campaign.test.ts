import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Battle } from '../src/sim/battle.ts';
import { CAPS, MAX_CAP, MAX_UNITS, STAGES, bossOf, nextCap, stageAt, unlockOf, upgradePrice } from '../src/sim/campaign.ts';
import { Island } from '../src/sim/island.ts';
import { MAPS } from '../src/sim/maps.ts';
import { ROSTER, UNITS, statsAt } from '../src/sim/units.ts';
import { VENT_EVERY } from '../src/sim/world.ts';
import { run, world } from './helpers.ts';

const squad = ROSTER.slice(0, MAX_UNITS).map((kind) => ({ kind, level: 0 }));

test('all 100 stages can be set up: nobody in the water, on an obstacle or on top of another', () => {
  for (let i = 0; i < STAGES; i++) {
    const s = stageAt(i), island = new Island(s.map);
    assert.ok(s.enemies.length >= 2 && s.enemies.length <= MAX_UNITS, `stage ${i + 1}: ${s.enemies.length} enemies`);
    for (const seed of [1, 2, 3]) {
      const { world: w } = new Battle(island, s.tuning, [squad, s.enemies], seed);
      for (const b of w.bodies) {
        assert.ok(island.shoreDistance(b.x, b.y) >= 25, `stage ${i + 1} ${b.kind ?? b.type} from the shore: ${island.shoreDistance(b.x, b.y)}`);
        for (const o of island.obstacles) assert.ok(Math.hypot(o.x - b.x, o.y - b.y) > o.r + b.r - 6, `stage ${i + 1} ${b.kind ?? b.type} on top of ${o.kind}`);
        for (const c of w.bodies) if (c.id > b.id) assert.ok(Math.hypot(c.x - b.x, c.y - b.y) > c.r + b.r - 4, `stage ${i + 1} ${b.kind ?? b.type} overlaps ${c.kind ?? c.type}`);
      }
    }
  }
});

test('obstacles and vents are all on land', () => {
  for (let i = 0; i < STAGES; i++) {
    const s = stageAt(i), island = new Island(s.map);
    for (const o of island.obstacles) assert.ok(island.shoreDistance(o.x, o.y) > 8, `stage ${i + 1} ${o.kind} ${Math.round(o.x)},${Math.round(o.y)}`);
    for (const v of s.map.vents) assert.ok(island.isLand(v.x, v.y), `stage ${i + 1} vent`);
  }
});

test('on every map one camp can reach the other', () => {
  for (const def of MAPS) {
    const island = new Island(def), step = 20, seen = new Set<string>();
    const queue = [def.homes[0]];
    let ok = false;
    while (queue.length && !ok) {
      const p = queue.pop()!, key = `${Math.round(p.x / step)},${Math.round(p.y / step)}`;
      if (seen.has(key) || island.shoreDistance(p.x, p.y) < 30 || island.obstacles.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < o.r + 26)) continue;
      seen.add(key);
      ok = Math.hypot(p.x - def.homes[1].x, p.y - def.homes[1].y) < 60;
      for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) queue.push({ x: p.x + dx, y: p.y + dy });
    }
    assert.ok(ok, def.name);
  }
});

test('every region ends with a boss, all of them different', () => {
  for (let i = 0; i < STAGES; i++) assert.equal(!!stageAt(i).boss, i % 10 === 9);
  assert.equal(new Set(MAPS.map((_, r) => bossOf(r).name)).size, 10);
});

test('a stage always has the same lineup', () => {
  for (const i of [5, 47, 99]) assert.deepEqual(stageAt(i), stageAt(i));
});

test('the enemy budget keeps growing without passing what a player can reach', () => {
  const cost = (i: number) => stageAt(i).enemies.reduce((s, e) => s + statsAt(e.kind, e.level).cost, 0);
  for (let i = 20; i < STAGES; i++) assert.ok(cost(i) > cost(i - 20) * 0.95 || stageAt(i).boss, `stage ${i + 1}`);
  for (let i = 0; i < STAGES; i++) assert.ok(cost(i) <= MAX_CAP + 5);
});

test('unlock order and prices', () => {
  assert.deepEqual(ROSTER.slice(0, 3).map((k) => unlockOf(k).price), [0, 0, 0]);
  for (let i = 4; i < ROSTER.length; i++) assert.ok(unlockOf(ROSTER[i]).stage >= unlockOf(ROSTER[i - 1]).stage);
  assert.ok(unlockOf(ROSTER[36]).stage < STAGES);
  assert.deepEqual([upgradePrice('footman', 0), upgradePrice('footman', 1), upgradePrice('pike', 0)], [100, 130, 300]);
});

test('the command limit grows in ever bigger steps up to its maximum', () => {
  const steps = CAPS.slice(1).map((c, i) => c - CAPS[i]);
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i] >= steps[i - 1]);
  assert.deepEqual([nextCap(15), nextCap(MAX_CAP)], [20, MAX_CAP]);
});

test('every kind turns up as an enemy somewhere in the campaign', () => {
  const met = new Set(Array.from({ length: STAGES }, (_, i) => stageAt(i).enemies.map((e) => e.kind)).flat());
  assert.deepEqual(ROSTER.filter((k) => !met.has(k)), []);
});

test('ice slips, mud drags, bumpers throw back faster', () => {
  const slide = (kind?: 'ice' | 'mud') => {
    const w = world({}, { patches: kind ? [{ kind, x: 700, y: 430, r: 500 }] : [] }), a = w.addUnit('footman', 0, 300, 430);
    w.launch(a.id, 0, 0.3);
    run(w);
    return a.x - 300;
  };
  assert.ok(slide('ice') > slide() * 2.5 && slide('mud') < slide() * 0.6);
  const w = world({}, { obstacles: [{ kind: 'bumper', x: 500, y: 430, r: 34 }] }), a = w.addUnit('footman', 0, 300, 430);
  w.launch(a.id, 0, 0.6);
  let before = 0;
  while (!w.events.some((e) => e.t === 'contact')) { before = a.vx; w.step(); }
  assert.ok(-a.vx > before);
});

test('vents erupt on time and hurt both sides', () => {
  const w = world({}, { vents: [{ x: 420, y: 570 }] });
  const b = new Battle(w.island, w.tuning, [[{ kind: 'heavy', level: 0 }], [{ kind: 'heavy', level: 0 }]], 1);
  const mine = b.world.units(0)[0];
  mine.x = 470; mine.y = 570;
  let erupted = 0;
  for (let i = 1; i <= VENT_EVERY * 2; i++) {
    b.finishAction(b.nextActor());
    if (b.startHazard()) { erupted++; assert.equal(i % VENT_EVERY, 0); run(b.world); b.finishHazard(); }
  }
  assert.equal(erupted, 2);
  assert.ok(mine.hp < mine.maxHp && mine.x > 500);
  assert.equal(UNITS.heavy.hp, b.world.units(1)[0].hp);
});
