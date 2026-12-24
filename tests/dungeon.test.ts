import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Battle } from '../src/sim/battle.ts';
import { MAX_UNITS } from '../src/sim/campaign.ts';
import { BOONS, BOON_IDS, OPEN_AFTER, REST, WAKE, armyOf, battleSeed, depthPrize, dungeonOpen, finishFloor, floorAt, isBossFloor, offersOf, perksOf, repairRun, startRun, startsOf, takeBoon, tierOf, type BoonId, type Run } from '../src/sim/dungeon.ts';
import { Island } from '../src/sim/island.ts';
import { freshProgress, repair } from '../src/sim/progress.ts';
import { ROOMS, TIERS, furnish } from '../src/sim/rooms.ts';
import { ROSTER, statsAt } from '../src/sim/units.ts';
import { DEFAULT_TUNING, NO_PERKS, World, type Perks } from '../src/sim/world.ts';
import { FLAT, lost, run as settle } from './helpers.ts';

const squad = ROSTER.slice(0, MAX_UNITS).map((kind) => ({ kind, level: 0 }));
const cost = (n: number, seed = 5) => floorAt(seed, n).enemies.reduce((s, e) => s + statsAt(e.kind, e.level).cost * (e.boss ? 2 : 1), 0);
const blessed = (perks: Partial<Perks>) => new World(new Island(FLAT), DEFAULT_TUNING, { ...NO_PERKS, ...perks });
/** Declares the result of a floor without playing it. `hurt` lists the HP left for each unit on the field; 0 means down. */
function conclude(p: ReturnType<typeof freshProgress>, run: Run, won: boolean, hurt: number[] = []) {
  const f = floorAt(run.seed, run.floor), b = new Battle(new Island(f.map), f.tuning, [armyOf(run), f.enemies], battleSeed(run), perksOf(run.boons));
  for (const u of b.world.units()) u.hp = u.team === 1 ? (won ? 0 : u.hp) : won ? Math.round(u.maxHp * (hurt[u.slot] ?? 1)) : 0;
  b.winner = won ? 0 : 1;
  return finishFloor(p, run, b);
}

test('every floor can be set up: nobody off the land, on an obstacle or on top of another', () => {
  for (let n = 1; n <= 80; n++) {
    const f = floorAt(n * 31, n), island = new Island(f.map);
    assert.ok(f.enemies.length >= 2 && f.enemies.length <= MAX_UNITS, `floor ${n}: ${f.enemies.length} enemies`);
    for (const o of island.obstacles) assert.ok(island.shoreDistance(o.x, o.y) > 8, `floor ${n} ${f.map.name} ${o.kind} ${o.x},${o.y}`);
    for (const v of f.map.vents) assert.ok(island.shoreDistance(v.x, v.y) > 20, `floor ${n} ${f.map.name} vent`);
    const { world: w } = new Battle(island, f.tuning, [squad, f.enemies], n);
    for (const b of w.bodies) {
      assert.ok(island.shoreDistance(b.x, b.y) >= 25, `floor ${n} ${f.map.name} ${b.kind ?? b.type} from the edge: ${island.shoreDistance(b.x, b.y)}`);
      for (const o of island.obstacles) assert.ok(Math.hypot(o.x - b.x, o.y - b.y) > o.r + b.r - 6, `floor ${n} ${f.map.name} ${b.kind ?? b.type} on top of ${o.kind}`);
      for (const c of w.bodies) if (c.id > b.id) assert.ok(Math.hypot(c.x - b.x, c.y - b.y) > c.r + b.r - 4, `floor ${n} ${f.map.name} ${b.kind ?? b.type} overlaps ${c.kind ?? c.type}`);
    }
  }
});

test('both sides can reach each other in every room and theme', () => {
  for (let tier = 0; tier < TIERS.length; tier++) for (let room = 0; room < ROOMS.length; room++) for (let seed = 0; seed < 5; seed++) {
    const map = furnish(tier, room, seed * 977), island = new Island(map), step = 20, seen = new Set<string>(), queue = [map.homes[0]];
    let ok = false;
    while (queue.length && !ok) {
      const p = queue.pop()!, key = `${Math.round(p.x / step)},${Math.round(p.y / step)}`;
      if (seen.has(key) || island.shoreDistance(p.x, p.y) < 28 || island.obstacles.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < o.r + 26)) continue;
      seen.add(key);
      ok = Math.hypot(p.x - map.homes[1].x, p.y - map.homes[1].y) < 60;
      for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) queue.push({ x: p.x + dx, y: p.y + dy });
    }
    assert.ok(ok, `${map.name}, ${map.room}`);
  }
});

test('reloading a run gives the same floor, other runs differ, and neighboring floors use different rooms', () => {
  for (const n of [1, 5, 13, 44]) assert.deepEqual(floorAt(9, n), floorAt(9, n));
  assert.notDeepEqual(floorAt(9, 3).enemies, floorAt(10, 3).enemies);
  const rooms = new Set<string>();
  for (let n = 1; n < 40; n++) {
    rooms.add(floorAt(9, n).map.room!);
    if (!isBossFloor(n) && !isBossFloor(n + 1)) assert.notEqual(floorAt(9, n).map.room, floorAt(9, n + 1).map.room, `floor ${n}`);
  }
  assert.equal(rooms.size, ROOMS.length);
});

test('deeper is harder without a cap; a boss every 5 floors, a new theme every 10', () => {
  for (const [a, b] of [[1, 6], [6, 16], [16, 36], [36, 66], [66, 150], [150, 400]]) assert.ok(cost(b) > cost(a) * 1.2, `floor ${a} costs ${cost(a)}, floor ${b} costs ${cost(b)}`);
  for (let n = 1; n <= 60; n++) assert.equal(!!floorAt(3, n).boss, n % 5 === 0);
  assert.deepEqual([1, 10, 11, 21, 31, 41].map(tierOf), [0, 0, 1, 2, 3, 0]);
  assert.ok(floorAt(3, 500).enemies.every((e) => statsAt(e.kind, e.level).cooldown > 0));
});

test('opens after stage 3, and starting points follow the record', () => {
  const p = freshProgress();
  assert.ok(!dungeonOpen(p));
  p.medals[OPEN_AFTER - 1] = 1;
  assert.ok(dungeonOpen(p));
  assert.deepEqual(startsOf(p), [1]);
  p.dungeon.best = 9;
  assert.deepEqual(startsOf(p), [1]);
  p.dungeon.best = 23;
  assert.deepEqual(startsOf(p), [1, 11, 21]);
});

test('starting deep grants blessings for the skipped floors', () => {
  const p = freshProgress();
  const run = startRun(p, 77, 21), total = Object.values(run.boons).reduce((a, b) => a + b, 0);
  assert.equal(total, 10);
  for (const id of BOON_IDS) assert.ok((run.boons[id] ?? 0) <= BOONS[id].max, id);
  assert.equal(run.floor, 21);
});

test('HP carries over, the living recover a little, the fallen stay down', () => {
  const p = freshProgress(), run = startRun(p, 5);
  const pay = conclude(p, run, true, [0.5, 0, 0.95, 1]);
  assert.ok(pay.won && !pay.fire);
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.02, `${a} is not ${b}`);
  near(run.squad[0].hp, 0.5 + REST);
  assert.equal(run.squad[1].hp, 0);
  assert.deepEqual([run.squad[2].hp, run.squad[3].hp], [1, 1]);
  assert.deepEqual([run.floor, run.choosing], [2, true]);
  assert.equal(armyOf(run).length, 3);
  // With one member down, the numbering still has to match
  takeBoon(run, 'gold');
  conclude(p, run, true, [1, 0.3, 1]);
  near(run.squad[0].hp, 1);
  assert.equal(run.squad[1].hp, 0);
  near(run.squad[2].hp, 0.3 + REST);
});

test('a campfire follows a boss: the living are fully healed, the fallen wake up at half HP', () => {
  const p = freshProgress(), run = startRun(p, 5);
  run.floor = 5;
  run.squad[1].hp = 0;
  assert.ok(conclude(p, run, true, [0.2]).fire);
  assert.deepEqual(run.squad.map((f) => f.hp), [1, WAKE, 1, 1]);
});

test('the run ends when everyone is down, but gold and record stay', () => {
  const p = freshProgress(), run = startRun(p, 5);
  const first = conclude(p, run, true);
  assert.equal(first.record, depthPrize(1));
  assert.ok(first.kills > 0);
  takeBoon(run, 'atk');
  const end = conclude(p, run, false);
  assert.ok(!end.won && end.record === 0);
  assert.equal(p.dungeon.run, null);
  assert.equal(p.dungeon.best, 1);
  assert.equal(p.gold, first.total + end.total);
  // Clearing the same floors again pays no record prize
  assert.equal(conclude(p, startRun(p, 6), true).record, 0);
});

test('three different blessings, none that are maxed out, and no soup when nobody is hurt', () => {
  const p = freshProgress(), run = startRun(p, 5);
  run.choosing = true;
  for (let n = 1; n < 200; n++) {
    run.floor = n;
    const o = offersOf(run);
    assert.ok(o.length >= 1 && o.length <= 3 && new Set(o).size === o.length);
    assert.ok(!o.includes('soup') && !o.includes('lamp'));
    assert.deepEqual(o, offersOf(run));
  }
  run.squad[0].hp = 0.3;
  run.squad[1].hp = 0;
  for (let n = 1; n < 50; n++) { run.floor = n; assert.ok(offersOf(run).some((id) => id === 'soup' || id === 'lamp')); }
  for (const id of BOON_IDS) if (BOONS[id].max) run.boons[id] = BOONS[id].max;
  for (const f of run.squad) f.hp = 1;
  while (run.squad.length < MAX_UNITS) run.squad.push({ kind: 'footman', level: 0, hp: 1 });
  assert.deepEqual(offersOf(run), ['soup'], 'there must be a choice even with everything maxed out');
});

test('blessings used on the spot: Hot Soup, Soul Lantern, New Recruit', () => {
  const p = freshProgress(), run = startRun(p, 5);
  const take = (id: BoonId) => { run.choosing = true; takeBoon(run, id); assert.ok(!run.choosing); };
  run.squad[0].hp = 0.3;
  run.squad[1].hp = 0;
  take('soup');
  assert.ok(Math.abs(run.squad[0].hp - 0.7) < 1e-9 && run.squad[1].hp === 0, 'soup does not wake the fallen');
  take('lamp');
  assert.ok(run.squad[1].hp > 0.5);
  take('ally');
  assert.equal(run.squad.length, 5);
  assert.ok(!run.squad.slice(0, 4).some((f) => f.kind === run.squad[4].kind));
  assert.deepEqual(run.boons, {});
  // Nothing can be taken when no blessing is on offer
  takeBoon(run, 'atk');
  assert.deepEqual(run.boons, {});
});

test('attack, HP and wait blessings only help our side', () => {
  const w = blessed({ atk: 0.5, hp: 0.5, haste: 0.2 });
  const a = w.addUnit('footman', 0, 300, 430), b = w.addUnit('footman', 1, 900, 430), base = statsAt('footman', 0);
  assert.deepEqual([a.atk, a.maxHp, a.cooldown], [Math.round(base.atk * 1.5), Math.round(base.hp * 1.5), Math.round(base.cooldown * 0.8)]);
  assert.deepEqual([b.atk, b.maxHp, b.cooldown], [base.atk, base.hp, base.cooldown]);
});

test('Tin Armor and Hedgehog Mail only work when enemies hit us', () => {
  const hit = (perks: Partial<Perks>, from: 0 | 1) => {
    const w = blessed(perks), a = w.addUnit('heavy', from, 300, 430), b = w.addUnit('heavy', from ? 0 : 1, 420, 430);
    w.launch(a.id, 0, 0.6);
    settle(w);
    return [lost(a), lost(b)];
  };
  const [, plain] = hit({}, 1);
  assert.equal(hit({ ward: 0.4 }, 1)[1], Math.round(plain * 0.6));
  assert.equal(hit({ thorns: 0.5 }, 1)[0], Math.round(plain * 0.5));
  assert.deepEqual(hit({ ward: 0.4, thorns: 0.5 }, 0), [0, plain]);
});

test('Vampire Fang never heals past the maximum, Powder Keg hurts enemies nearby', () => {
  const w = blessed({ leech: 0.5, burst: 0.5 });
  const a = w.addUnit('heavy', 0, 300, 430), b = w.addUnit('footman', 1, 420, 430), c = w.addUnit('heavy', 1, 505, 520);
  a.hp = 40;
  b.hp = 5;
  w.launch(a.id, 0, 0.5);
  while (b.hp > 0) w.step();
  assert.ok(lost(c) > 0, 'the explosion missed the enemy next to it');
  assert.ok(a.hp > 40 && a.hp <= a.maxHp);
  settle(w);
});

test('Lifeline pulls a friend back until it is used up, and never helps the enemy', () => {
  const w = blessed({ ropes: 1 });
  const push = (team: 0 | 1, slot: number) => {
    const u = w.addUnit('footman', team, 140, 570);
    u.slot = slot;
    w.launch(u.id, Math.PI, 1);
    settle(w);
    w.endAction();
    return u;
  };
  const saved = push(0, 0);
  assert.ok(saved.present && !saved.drowned && lost(saved) > 0);
  assert.equal(w.ropes, 0);
  assert.ok(push(0, 1).drowned);
  w.ropes = 1;
  assert.ok(push(1, 0).drowned);
});

test('Victory Drum speeds up whoever defeats an enemy, Head-Start Horn shortens the first wait', () => {
  const island = new Island(FLAT), armies = [[{ kind: 'footman' as const, level: 0 }], [{ kind: 'footman' as const, level: 0 }, { kind: 'footman' as const, level: 0 }]] as const;
  const make = (perks: Partial<Perks>) => new Battle(island, DEFAULT_TUNING, [[...armies[0]], [...armies[1]]], 3, { ...NO_PERKS, ...perks });
  const plain = make({}).world.units(0)[0].wait;
  assert.equal(make({ lead: 0.5 }).world.units(0)[0].wait, Math.round(plain * 0.5));
  const b = make({ chase: 0.5 }), me = b.world.units(0)[0], foe = b.world.units(1)[0];
  foe.hp = 1;
  Object.assign(foe, { x: me.x + 90, y: me.y });
  b.world.launch(me.id, 0, 0.5);
  settle(b.world);
  assert.ok(foe.hp <= 0);
  b.finishAction(me);
  assert.equal(me.wait, Math.round(me.cooldown * 0.5));
});

test('an unfinished run can be saved and loaded, and a damaged one never gets stuck', () => {
  const p = freshProgress(), run = startRun(p, 123456);
  conclude(p, run, true, [0.4]);
  assert.deepEqual(repair(JSON.parse(JSON.stringify(p))), p);
  assert.equal(repairRun('garbage'), null);
  assert.equal(repairRun({ squad: [] }), null);
  assert.equal(repairRun({ squad: [{ kind: 'footman', level: 1, hp: 0 }] }), null);
  const fixed = repairRun({ seed: 'x', floor: -3, squad: [{ kind: 'dragon' }, { kind: 'footman', level: 99, hp: 7 }], boons: { atk: 99, hack: 5 } })!;
  assert.deepEqual([fixed.floor, fixed.squad, fixed.boons], [1, [{ kind: 'footman', level: 15, hp: 1 }], { atk: 6 }]);
  // Older saves have no dungeon entry
  const { dungeon: _, ...old } = freshProgress();
  assert.deepEqual(repair(old).dungeon, { best: 0, run: null });
});
