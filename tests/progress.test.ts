import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAPS, START_CAP, STAGES, capPrice, medalFor, stageAt, upgradePrice } from '../src/sim/campaign.ts';
import { armyCost, freshProgress, isOpen, raiseCap, recruit, recruitable, repair, settle, upgrade } from '../src/sim/progress.ts';
import { ROSTER } from '../src/sim/units.ts';
import { world } from './helpers.ts';

test('the starting squad uses exactly the command limit', () => {
  const p = freshProgress();
  assert.equal(armyCost(p), START_CAP);
});

test('a stage opens only after the one before it is cleared', () => {
  const p = freshProgress();
  assert.ok(isOpen(p, 0) && !isOpen(p, 1));
  settle(p, stageAt(0), 1, 0);
  assert.ok(isOpen(p, 1) && !isOpen(p, 2) && !isOpen(p, STAGES));
});

test('a loss pays only for kills, a repeat pays 40%, a better medal pays the difference', () => {
  const p = freshProgress(), s = stageAt(4);
  assert.equal(settle(p, s, 0, 90).total, 90);
  assert.equal(p.medals[4], 0);
  const first = settle(p, s, 3, 100);
  assert.deepEqual([first.kills, first.clear, first.medal], [100, s.reward, Math.round(s.reward * 0.1)]);
  const again = settle(p, s, 4, 0);
  assert.deepEqual([again.clear, again.medal], [Math.round(s.reward * 0.4), Math.round(s.reward * (0.25 - 0.1))]);
  assert.equal(settle(p, s, 1, 0).medal, 0);
  assert.equal(p.medals[4], 4, 'a worse result never replaces a better one');
  assert.equal(p.gold, 90 + first.total + again.total + Math.round(s.reward * 0.4));
});

test('without enough gold nothing is bought and nothing is charged', () => {
  const p = freshProgress();
  p.gold = 99;
  assert.ok(!upgrade(p, 'footman') && !raiseCap(p) && !recruit(p, 'heavy'));
  assert.equal(p.gold, 99);
  p.gold = 100 + upgradePrice('footman', 1) + capPrice(START_CAP);
  assert.ok(upgrade(p, 'footman') && upgrade(p, 'footman') && raiseCap(p));
  assert.equal(p.gold, 0);
  assert.equal(p.levels.footman, 2);
});

test('clearing stages unlocks recruits in order', () => {
  const p = freshProgress();
  assert.ok(!recruitable(p, 'heavy'));
  settle(p, stageAt(0), 4, 0);
  assert.deepEqual(settle(p, stageAt(1), 4, 0).newlyRecruitable, ['heavy']);
  p.gold = 1e6;
  assert.ok(recruit(p, 'heavy') && !recruit(p, 'heavy'));
  for (let i = 2; i < STAGES; i++) settle(p, stageAt(i), 2, 0);
  for (const k of ROSTER) assert.ok(p.levels[k] !== undefined || recruitable(p, k), k);
});

test('beating a boss opens the next region, and the last stage has none', () => {
  const p = freshProgress();
  assert.equal(settle(p, stageAt(9), 1, 0).newRegion, 1);
  assert.equal(settle(p, stageAt(9), 1, 0).newRegion, null);
  assert.equal(settle(p, stageAt(99), 1, 0).newRegion, null);
});

test('medals count survivors, not summoned skeletons', () => {
  const w = world();
  for (let i = 0; i < 4; i++) w.addUnit('footman', 0, 200 + i * 80, 300);
  assert.equal(medalFor(w, 4), 4);
  w.addUnit('skeleton', 0, 900, 300);
  w.bodies[0].hp = 0;
  assert.equal(medalFor(w, 4), 3);
  w.bodies[1].hp = w.bodies[2].hp = 0;
  assert.equal(medalFor(w, 4), 2);
  assert.equal(medalFor(w, 8), 1);
});

test('a damaged save gets repaired', () => {
  assert.deepEqual(repair(null), freshProgress());
  assert.deepEqual(repair('garbage'), freshProgress());
  const p = repair({ gold: -5, cap: 9999, levels: { footman: 99, dragon: 3, mage: 2 }, army: ['mage', 'dragon', 'thunder'], medals: [4, 'x', 9] });
  assert.equal(p.gold, 0);
  assert.ok(p.cap < 9999);
  assert.deepEqual([p.levels.footman, p.levels.mage], [15, 2]);
  assert.deepEqual(p.army, ['mage']);
  assert.deepEqual(p.medals.slice(0, 3), [4, 0, 4]);
  assert.equal(p.medals.length, STAGES);
  const good = freshProgress();
  good.gold = 1234;
  assert.deepEqual(repair(JSON.parse(JSON.stringify(good))), good);
});

test('a save from version 1 keeps its units, levels and command steps', () => {
  const old = {
    v: 1, gold: 500, cap: 15 + 4 * 6, levels: { sword: 4, pike: 1, archer: 2, horsearcher: 3, berserker: 5 },
    army: ['sword', 'berserker', 'horsearcher', 'sword', 'archer'], medals: [4, 3], dungeon: { best: 12, run: { seed: 5, floor: 3, start: 1, squad: [{ kind: 'sword', level: 4, hp: 0.5 }, { kind: 'horsearcher', level: 3, hp: 1 }] } },
  };
  const p = repair(old);
  assert.equal(p.v, 2);
  assert.equal(p.cap, CAPS[6]);
  assert.deepEqual(p.levels, { footman: 4, pike: 1, archer: 2, crossbowcav: 3, berserker: 5 });
  assert.deepEqual(p.army, ['footman', 'crossbowcav', 'footman', 'archer'], 'whoever costs too much now stays in the barracks');
  assert.ok(armyCost(p) <= p.cap);
  assert.deepEqual(p.dungeon.run!.squad.map((f) => f.kind), ['footman', 'crossbowcav']);
  assert.deepEqual(repair(JSON.parse(JSON.stringify(p))), p, 'loading it again changes nothing');
});
