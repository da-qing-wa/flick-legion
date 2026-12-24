import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Battle } from '../src/sim/battle.ts';
import { Island } from '../src/sim/island.ts';
import { NEW_KINDS, ROSTER, UNITS, statsAt, type ClassicKind, type UnitKind } from '../src/sim/units.ts';
import { DEFAULT_TUNING, WALL_TURNS, bumpDamage, strikeDamage } from '../src/sim/world.ts';
import { FLAT, duel, lost, run, world } from './helpers.ts';

test('37 kinds of units, with distinct names and descriptions', () => {
  assert.equal(new Set(ROSTER).size, 37);
  assert.equal(new Set(ROSTER.map((k) => UNITS[k].name)).size, 37);
  assert.equal(new Set(ROSTER.map((k) => UNITS[k].trait)).size, 37);
});

/** HP, attack, defense, wait and command cost at level 0, as players of the original wrote them down in 2012. */
const ORIGINAL: Record<ClassicKind, [number, number, number, number, number]> = {
  footman: [51, 12, 4, 50, 3], pike: [37, 18, 2, 46, 4], archer: [32, 10, 2, 29, 5], heavy: [88, 26, 9, 70, 6], mage: [30, 31, 1, 72, 7],
  shield: [98, 14, 12, 55, 8], longbow: [53, 17, 5, 37, 9], heavypike: [94, 41, 9, 65, 10], crossbow: [41, 17, 4, 28, 12], priest: [48, 56, 5, 36, 24],
  swordsman: [111, 27, 12, 48, 16], wizard: [42, 20, 5, 44, 18], crusader: [134, 26, 16, 47, 20], crossbowcav: [79, 28, 13, 39, 22], illusion: [41, 67, 4, 60, 14],
  mace: [165, 51, 19, 75, 26], repeater: [60, 23, 7, 23, 28], frost: [71, 95, 9, 80, 30], heavycav: [195, 48, 23, 90, 33], arbalest: [63, 36, 6, 36, 36],
  firewall: [101, 33, 14, 64, 39], tower: [247, 39, 36, 60, 42], monk: [101, 35, 17, 72, 45], berserker: [219, 44, 29, 57, 48], sniper: [79, 36, 4, 48, 51],
  swift: [116, 53, 22, 40, 55], viking: [170, 48, 17, 61, 59],
};

test('all 27 kinds of the original are here with their original numbers', () => {
  const kinds = Object.keys(ORIGINAL) as ClassicKind[];
  assert.equal(kinds.length, 27);
  assert.deepEqual(new Set(ROSTER), new Set<UnitKind>([...kinds, ...NEW_KINDS]));
  for (const k of kinds) {
    const { hp, atk, def, cooldown, cost } = UNITS[k];
    assert.deepEqual([hp, atk, def, cooldown, cost], ORIGINAL[k], k);
  }
  const old = ROSTER.filter((k) => !NEW_KINDS.includes(k));
  assert.deepEqual([old[0], old[26]], ['footman', 'viking'], 'the footman comes first, the Viking last');
});

test('levels only make units stronger, and more expensive', () => {
  for (const k of ROSTER) for (let l = 0; l < 15; l++) {
    const a = statsAt(k, l), b = statsAt(k, l + 1);
    assert.ok(b.hp > a.hp && b.atk >= a.atk && b.def >= a.def && b.cooldown <= a.cooldown && b.cost >= a.cost, `${k} ${l}`);
  }
});

test('a shieldman blocks from the front, not from behind', () => {
  const front = duel('footman', 420, 0.6, 'shield');
  run(front.w);
  const full = strikeDamage(12, UNITS.shield.def);
  assert.equal(lost(front.b), Math.round(full * (1 - UNITS.shield.guard!)));
  const w = world(), a = w.addUnit('footman', 0, 700, 430), b = w.addUnit('shield', 1, 580, 430);
  w.launch(a.id, Math.PI, 0.6);
  run(w);
  assert.equal(lost(b), full);
});

test('a wounded berserker hits harder', () => {
  const full = duel('berserker', 420, 0.6, 'tower'), weak = duel('berserker', 420, 0.6, 'tower');
  weak.a.hp = 6;
  run(full.w); run(weak.w);
  assert.ok(lost(weak.b) > lost(full.b) * 1.6);
});

test('a crusader can hit a whole row at once', () => {
  const hits = (kind: 'crusader' | 'footman') => {
    const w = world(), a = w.addUnit(kind, 0, 300, 430);
    // Staggered, so that it can keep going after knocking the first one aside
    const foes = [[420, 440], [540, 418], [660, 444]].map(([x, y]) => w.addUnit('archer', 1, x, y));
    w.launch(a.id, 0, 1);
    run(w);
    return foes.filter((f) => lost(f) > bumpDamage(UNITS[kind].atk)).length;
  };
  assert.ok(hits('crusader') >= 2 && hits('crusader') > hits('footman'), `${hits('crusader')} vs ${hits('footman')}`);
});

test('a flailer knocks back everyone around when stopping', () => {
  const w = world(), a = w.addUnit('flail', 0, 300, 430);
  const around = [[520, 330], [520, 530]].map(([x, y]) => w.addUnit('footman', 1, x, y));
  w.launch(a.id, 0, 220 / UNITS.flail.reach);
  run(w);
  for (const f of around) assert.equal(lost(f), strikeDamage(UNITS.flail.atk * UNITS.flail.spin!.ratio, 4));
  assert.ok(around[0].y < 325 && around[1].y > 535);
});

test('an armored rider hits harder the farther it charges', () => {
  const near = duel('heavycav', 370, 1, 'tower'), far = duel('heavycav', 850, 1, 'tower');
  run(near.w); run(far.w);
  assert.ok(lost(far.b) > lost(near.b) * 1.8, `${lost(near.b)} ${lost(far.b)}`);
});

test('a repeater fires three bolts along the way, a crossbowman one', () => {
  for (const [kind, want] of [['repeater', 3], ['crossbow', 1]] as const) {
    const { w } = duel(kind, 1500, 0.5);
    let shots = 0;
    for (let n = 0; !w.settled && n < 6000; n++) { w.step(); shots += w.events.splice(0).filter((e) => e.t === 'shoot').length; }
    assert.equal(shots, want, kind);
  }
});

test('an arbalest hits three enemies in a row and no more', () => {
  const w = world(), a = w.addUnit('arbalest', 0, 300, 430);
  const row = [450, 600, 750, 900].map((x) => w.addUnit('heavy', 1, x, 430));
  w.launch(a.id, 0, 0.08);
  run(w);
  assert.deepEqual(row.map((f) => lost(f) >= strikeDamage(UNITS.arbalest.atk, 9)), [true, true, true, false]);
});

test('a magic arrow flies through rocks, friends and every enemy on the way', () => {
  const w = world({}, { obstacles: [{ x: 420, y: 430, r: 24, kind: 'rock' }] }), a = w.addUnit('wizard', 0, 300, 430), mate = w.addUnit('heavy', 0, 500, 430);
  const row = [600, 750, 900, 1050].map((x) => w.addUnit('heavy', 1, x, 430));
  w.launch(a.id, 0, 0.08);
  run(w);
  for (const f of row) assert.ok(lost(f) >= strikeDamage(UNITS.wizard.atk * 1.25, 9));
  assert.equal(lost(mate), 0);
});

test('a sniper hits harder from afar', () => {
  const near = duel('sniper', 400, 0.08, 'tower'), far = duel('sniper', 1300, 0.08, 'tower');
  run(near.w); run(far.w);
  assert.ok(lost(far.b) > lost(near.b) * 3, `${lost(near.b)} ${lost(far.b)}`);
});

test('a swift mage waits less after a hit', () => {
  const wait = (x: number) => {
    const b = new Battle(new Island(FLAT), DEFAULT_TUNING, [[{ kind: 'swift', level: 0 }], [{ kind: 'tower', level: 0 }]], 1);
    const [a] = b.world.units(0), [foe] = b.world.units(1);
    Object.assign(a, { x: 300, y: 430 });
    Object.assign(foe, { x, y: 430 });
    b.world.launch(a.id, 0, 0.08);
    run(b.world);
    b.finishAction(a);
    return a.wait;
  };
  assert.deepEqual([wait(600), wait(1500)], [Math.round(40 * 0.6), 40]);
});

test('a monk finishes off the wounded, but not bosses', () => {
  const hit = (hp: number, boss: '' | 'Captain Bucket' = '') => {
    const w = world(), a = w.addUnit('monk', 0, 300, 430), b = w.addUnit('tower', 1, 440, 430, 0, boss, 1);
    b.hp = Math.round(b.maxHp * hp);
    w.launch(a.id, 0, 0.6);
    run(w);
    return b.hp;
  };
  assert.ok(hit(1) > 0);
  assert.equal(hit(0.7), 0);
  assert.ok(hit(0.7, 'Captain Bucket') > 0);
});

test('a Viking shrugs off anything ranged, but not a blow', () => {
  const hurt = (kind: UnitKind, foe: UnitKind) => { const { w, b } = duel(kind, 520, 0.4, foe); run(w); return { lost: lost(b), moved: b.x - 520 }; };
  const { def } = UNITS.viking;
  for (const kind of ['longbow', 'mage', 'thunder', 'wind'] as const) assert.equal(hurt(kind, 'viking').lost, Math.max(1, Math.round(strikeDamage(UNITS[kind].atk, def) * 0.25)), kind);
  assert.equal(hurt('swordsman', 'viking').lost, strikeDamage(UNITS.swordsman.atk, def));
  assert.ok(hurt('longbow', 'viking').moved < hurt('longbow', 'heavy').moved * 0.5);
});

test('a longbow reaches across most of the map', () => {
  const { w, b } = duel('longbow', 1400, 0.1);
  run(w);
  assert.equal(lost(b), strikeDamage(UNITS.longbow.atk, 4));
});

test('recoil pushes a musketeer backward', () => {
  const { w, a, b } = duel('musket', 700, 1, 'heavy');
  run(w);
  assert.ok(a.x < 260);
  assert.equal(lost(b), strikeDamage(UNITS.musket.atk, 9));
});

test('a bomber lobs over the front row, and strength decides where it lands', () => {
  const w = world(), a = w.addUnit('bomber', 0, 300, 430), front = w.addUnit('heavy', 1, 430, 430), back = w.addUnit('mage', 1, 300 + 24 + 480, 430);
  w.launch(a.id, 0, 480 / 640);
  run(w);
  assert.ok(lost(back) > 0);
  assert.ok(lost(front) <= bumpDamage(UNITS.bomber.atk));
});

test('a fire wall burns whoever passes later, friends too', () => {
  const { w, b } = duel('firewall', 700, 0.08), burn = strikeDamage(UNITS.firewall.atk * UNITS.firewall.shot!.ratio!, 4);
  run(w); w.endAction();
  assert.equal(lost(b), burn);
  assert.equal(w.flames.length, 7);
  const passer = w.addUnit('footman', 1, 850, 430), mine = w.addUnit('footman', 0, 700, 800);
  b.x = 1300;
  w.launch(passer.id, Math.PI, 0.6);
  run(w); w.endAction();
  assert.equal(lost(passer), burn);
  w.launch(mine.id, -Math.PI / 2, 0.9);
  run(w);
  assert.equal(lost(mine), burn);
  for (let i = 0; i < WALL_TURNS; i++) w.endAction();
  assert.equal(w.flames.length, 0, 'the fire goes out');
});

test('frost delays a turn and thaws when the unit acts', () => {
  const { w, b } = duel('frost', 700, 0.08);
  b.wait = 5;
  run(w); w.endAction();
  assert.ok(b.frozen && b.wait > 40);
  w.launch(b.id, 0, 0.5);
  assert.ok(!b.frozen);
});

test('lightning jumps between nearby enemies and weakens each time', () => {
  const w = world(), a = w.addUnit('thunder', 0, 300, 430);
  const foes = [[600, 430], [760, 560], [900, 430], [1500, 900]].map(([x, y]) => w.addUnit('footman', 1, x, y));
  w.launch(a.id, 0, 0.1);
  run(w);
  assert.ok(lost(foes[0]) > lost(foes[1]) && lost(foes[1]) > lost(foes[2]) && lost(foes[2]) > 0);
  assert.equal(lost(foes[3]), 0);
});

test('wind blows people off the shore, but not those behind the mage', () => {
  const w = world(), a = w.addUnit('wind', 0, 1350, 430), b = w.addUnit('footman', 1, 1480, 430), behind = w.addUnit('footman', 1, 1200, 430);
  w.launch(a.id, 0, 0.1);
  run(w);
  assert.ok(b.drowned);
  assert.equal(behind.x, 1200);
});

test('an illusionist swaps places with the target', () => {
  const { w, a, b } = duel('illusion', 800, 0.08);
  run(w);
  assert.ok(Math.abs(a.x - 800) < 5);
  assert.ok(b.x < 400);
});

test('a healing light heals the friend it hits, those close by a little less, and burns enemies', () => {
  const w = world(), a = w.addUnit('priest', 0, 300, 430), mate = w.addUnit('tower', 0, 600, 430), near = w.addUnit('tower', 0, 660, 530), foe = w.addUnit('heavy', 1, 600, 330);
  const far = w.addUnit('tower', 0, 1200, 900), { atk } = UNITS.priest;
  mate.hp = near.hp = far.hp = 20;
  w.launch(a.id, 0, 0.08);
  run(w);
  assert.deepEqual([mate.hp, near.hp, far.hp], [20 + atk, 20 + Math.round(atk * 0.4), 20]);
  assert.equal(lost(foe), strikeDamage(atk * 0.5, 9));
});

test('a necromancer turns gravestones into skeletons', () => {
  const w = world(), a = w.addUnit('necro', 0, 300, 430);
  w.addProp('grave', 400, 560); w.addProp('grave', 450, 300); w.addProp('grave', 1400, 900);
  w.launch(a.id, 0, 0.2);
  run(w);
  assert.equal(w.units(0).filter((u) => u.kind === 'skeleton').length, 2);
  assert.equal(w.bodies.filter((b) => b.type === 'grave' && b.present).length, 1);
});

test('an assassin deals double damage from behind', () => {
  const front = duel('assassin', 420, 0.6, 'heavy'), w = world(), { atk } = UNITS.assassin, { def } = UNITS.heavy;
  run(front.w);
  const a = w.addUnit('assassin', 0, 700, 430), b = w.addUnit('heavy', 1, 580, 430);
  w.launch(a.id, Math.PI, 0.6);
  run(w);
  assert.equal(lost(front.b), strikeDamage(atk, def));
  assert.equal(lost(b), strikeDamage(atk * 2, def));
});

test('a sapper\'s mine hurts enemies, not friends', () => {
  const w = world(), a = w.addUnit('engineer', 0, 300, 430);
  w.launch(a.id, 0, 0.8);
  run(w); w.endAction();
  assert.equal(w.mines.length, 1);
  const mate = w.addUnit('footman', 0, 300, 600);
  w.launch(mate.id, -Math.PI / 2, 0.5);
  run(w); w.endAction();
  assert.equal(w.mines.length, 1);
  const foe = w.addUnit('footman', 1, 180, 430);
  w.launch(foe.id, 0, 0.4);
  run(w);
  assert.equal(w.mines.length, 0);
  assert.ok(lost(foe) > 0);
});

test('a bannerman makes nearby friends act sooner', () => {
  const w = world(), a = w.addUnit('banner', 0, 300, 430), near = w.addUnit('footman', 0, 500, 560), far = w.addUnit('footman', 0, 1400, 900);
  near.wait = far.wait = 40;
  w.launch(a.id, 0, 0.3);
  run(w);
  assert.equal(near.wait, 40 - UNITS.banner.rally!.cut);
  assert.equal(far.wait, 40);
});

test('a boss climbs back out of the water and rages below half HP', () => {
  const w = world(), a = w.addUnit('wind', 0, 1300, 430), boss = w.addUnit('footman', 1, 1590, 430, 0, 'Captain Bucket');
  boss.x = 1610;
  w.launch(a.id, 0, 0.1);
  boss.vx = 400;
  const cooldown = boss.cooldown;
  run(w);
  assert.ok(boss.present && !boss.drowned && boss.x < 1600);
  assert.ok(lost(boss) >= Math.round(boss.maxHp * 0.3));
  boss.hp = Math.round(boss.maxHp * 0.52);
  w.endAction();
  const b = w.addUnit('heavy', 0, boss.x - 130, boss.y);
  w.launch(b.id, 0, 0.6);
  run(w);
  assert.ok(boss.enraged && boss.cooldown < cooldown);
});
