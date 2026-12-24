import type { Phrase } from '../i18n.ts';
import type { Battle } from './battle.ts';
import { MAX_UNITS, bounty, curve, muster } from './campaign.ts';
import type { MapDef } from './island.ts';
import type { Progress } from './progress.ts';
import { makeRng } from './rng.ts';
import { ARENA, TIERS, furnish, roomOrder } from './rooms.ts';
import { MAX_LEVEL, ROSTER, UNITS, statsAt, type UnitKind } from './units.ts';
import { DEFAULT_TUNING, NO_PERKS, type Perks, type Tuning, type UnitSpec } from './world.ts';

/**
 * Survival Dungeon: take one squad down floor by floor. HP carries over, and the fallen stay down until a campfire.
 * Pick a blessing after each floor; every 5th floor has a boss, followed by a campfire. The run ends when everyone is down: how deep can you go?
 */
export const BOSS_EVERY = 5;
/** Every 10th floor reached becomes a possible starting point. */
export const START_EVERY = 10;
/** Opens after clearing this stage. */
export const OPEN_AFTER = 3;
/** HP the living recover after a floor, and HP the fallen wake up with at a campfire. */
export const REST = 0.2;
export const WAKE = 0.5;

// ───────────── Blessings ─────────────

export type BoonId = 'atk' | 'hp' | 'ward' | 'haste' | 'knock' | 'leech' | 'thorns' | 'rope' | 'burst' | 'chase' | 'lead' | 'gold' | 'soup' | 'lamp' | 'ally';
interface BoonDef {
  name: Phrase;
  /** Description; {v} is replaced by the number boonValue works out below. */
  text: Phrase;
  /** How much each copy adds. */
  step: number;
  /** How many copies can be held. 0 means it is used on the spot and not kept. */
  max: number;
}
export const SOUP = 0.4;
export const LAMP = 0.6;
export const BOONS: Record<BoonId, BoonDef> = {
  atk: { name: 'Whetstone', text: 'Everyone\'s attack up {v}', step: 0.1, max: 6 },
  hp: { name: 'Padded Coat', text: 'Everyone\'s max HP up {v}', step: 0.12, max: 6 },
  ward: { name: 'Tin Armor', text: 'Everyone takes {v} less damage', step: 0.08, max: 5 },
  haste: { name: 'Fast Hourglass', text: 'Everyone waits {v} less between turns', step: 0.06, max: 5 },
  knock: { name: 'Big Glove', text: 'Your hits push enemies {v} farther', step: 0.2, max: 3 },
  leech: { name: 'Vampire Fang', text: 'Heal for {v} of the damage you deal', step: 0.12, max: 3 },
  thorns: { name: 'Hedgehog Mail', text: 'Enemies that ram you take {v} of the damage back', step: 0.3, max: 3 },
  rope: { name: 'Lifeline', text: 'Rescues per floor when your own fall off: {v}. Each costs 30% HP', step: 1, max: 3 },
  burst: { name: 'Powder Keg', text: 'Defeated enemies explode for {v} of their max HP', step: 0.25, max: 3 },
  chase: { name: 'Victory Drum', text: 'Whoever defeats an enemy waits half as long for the next turn', step: 0.5, max: 1 },
  lead: { name: 'Head-Start Horn', text: 'Everyone starts each floor with {v} less wait', step: 0.4, max: 2 },
  gold: { name: 'Pot of Plenty', text: 'Earn {v} more gold in the dungeon', step: 0.25, max: 3 },
  soup: { name: 'Hot Soup', text: 'Everyone heals {v} HP right now', step: SOUP, max: 0 },
  lamp: { name: 'Soul Lantern', text: 'Wake one fallen fighter with {v} HP', step: LAMP, max: 0 },
  ally: { name: 'New Recruit', text: 'A new friend joins until this run ends', step: 0, max: 0 },
};
/** The number in the description; `n` is how many copies are held. */
export const boonValue = (id: BoonId, n: number) => (id === 'rope' ? String(n) : `${Math.round(BOONS[id].step * n * 100)}%`);
export const BOON_IDS = Object.keys(BOONS) as BoonId[];

export function perksOf(boons: Run['boons']): Perks {
  const v = (id: BoonId) => BOONS[id].step * (boons[id] ?? 0);
  return {
    ...NO_PERKS, atk: v('atk'), hp: v('hp'), ward: v('ward'), haste: v('haste'), knock: v('knock'), leech: v('leech'),
    thorns: v('thorns'), burst: v('burst'), chase: v('chase'), lead: v('lead'), ropes: v('rope'),
  };
}

// ───────────── Floors ─────────────

export interface Floor {
  n: number;
  tier: number;
  map: MapDef;
  enemies: UnitSpec[];
  boss: { name: Phrase; line: Phrase; kind: UnitKind } | null;
  tuning: Tuning;
  fine: number;
}

const POOL: UnitKind[][] = [
  ['skeleton', 'footman', 'pike', 'archer', 'heavy', 'shield', 'crossbow', 'mage'],
  ['frost', 'longbow', 'lightcav', 'swordsman', 'wind', 'wizard', 'priest', 'illusion', 'heavypike', 'crusader'],
  ['bomber', 'firewall', 'engineer', 'berserker', 'flail', 'repeater', 'mace', 'heavycav', 'musket', 'crossbowcav'],
  ['necro', 'assassin', 'thunder', 'monk', 'tower', 'banner', 'arbalest', 'sniper', 'swift', 'viking', 'skeleton'],
];
const BOSSES: { kind: UnitKind; name: Phrase; line: Phrase }[] = [
  { kind: 'heavypike', name: 'Warden Ironkey', line: 'The key\'s on my belt. Come and get it.' },
  { kind: 'shield', name: 'Stone Gate Guard', line: 'Three hundred years, and no one has passed.' },
  { kind: 'wind', name: 'Ice Cave Banshee', line: 'Hear that wind? That was the last party.' },
  { kind: 'berserker', name: 'Shaggy Yeti', line: 'Been a while since I had something warm.' },
  { kind: 'bomber', name: 'Uncle Blast', line: 'Watch your step. I forgot where I put them.' },
  { kind: 'heavy', name: 'Furnace Giant', line: 'Are you the new firewood?' },
  { kind: 'necro', name: 'Granny Gravedigger', line: 'The holes are ready. One each.' },
  { kind: 'assassin', name: 'Shadow King', line: 'Look back. I\'m right behind you.' },
];

/** How the enemy budget and average level grow with depth, tuned by automatic battles in scripts/dungeon.ts. Past the last point they keep rising at the same slope. */
const BUDGET: [number, number][] = [[1, 4], [5, 10], [10, 24], [20, 66], [30, 140], [40, 235]];
const LEVEL: [number, number][] = [[1, 0], [5, 0], [10, 1], [20, 3.5], [30, 7], [40, 11]];
const ERROR: [number, number][] = [[1, 10], [10, 7.5], [20, 6], [40, 4], [60, 3]];
const endless = (n: number, points: [number, number][]) => {
  const [a, b] = points.slice(-2);
  return n <= b[0] ? curve(n, points) : b[1] + ((n - b[0]) * (b[1] - a[1])) / (b[0] - a[0]);
};
export const isBossFloor = (n: number) => n % BOSS_EVERY === 0;
export const tierOf = (n: number) => Math.floor((n - 1) / 10) % TIERS.length;

const mix = (seed: number, n: number, salt: number) => (Math.imul(seed ^ (n * 7919), 2654435761) ^ (salt * 104729)) >>> 0;

/** Floor n of a run. Every run has its own seed; reloading the same run gives the same floor. */
export function floorAt(seed: number, n: number): Floor {
  const rng = makeRng(mix(seed, n, 1)), tier = tierOf(n), boss = isBossFloor(n);
  const block = Math.floor((n - 1) / BOSS_EVERY), room = boss ? ARENA : roomOrder(mix(seed, block, 7))[(n - 1) % BOSS_EVERY];
  const map = furnish(tier, room, mix(seed, n, 2));
  const enemies: UnitSpec[] = [], mean = endless(n, LEVEL);
  let budget = endless(n, BUDGET);
  const levelOf = () => Math.max(0, Math.round(mean + (rng() - 0.5) * 2));
  const chief = boss ? BOSSES[(n / BOSS_EVERY - 1) % BOSSES.length] : null;
  if (chief) {
    // A cheap kind needs more padding to make a boss than an expensive one
    const bulk = Math.min(3, (1 + n * 0.05) * Math.min(1.3, Math.max(0.7, 30 / UNITS[chief.kind].cost)));
    enemies.push({ kind: chief.kind, level: Math.round(mean), boss: chief.name, bulk });
    budget -= statsAt(chief.kind, Math.round(mean)).cost * (0.9 + bulk * 0.5);
  }
  // Once all four themes have been seen, units from elsewhere mix in
  const wide = n > 10 * TIERS.length ? ROSTER : POOL[tier];
  const pool = [...wide].map((k) => ({ k, r: rng() })).sort((a, b) => a.r - b.r).slice(0, 3 + Math.floor(rng() * 2)).map(({ k }) => k);
  muster(enemies, pool, budget, levelOf, rng);
  // If the budget is small and only expensive units were drawn, at least two skeletons guard the door
  while (enemies.length < 2) enemies.push({ kind: 'skeleton', level: levelOf() });
  return { n, tier, map, enemies, boss: chief, tuning: { ...DEFAULT_TUNING, aiError: Math.max(2.5, endless(n, ERROR)) }, fine: n < 10 ? 0.6 : n < 25 ? 0.8 : 1 };
}

// ───────────── A run ─────────────

/** `hp` is the share of HP left; 0 means down until a campfire or a Soul Lantern. */
export interface Fighter { kind: UnitKind; level: number; hp: number }
export interface Run {
  seed: number;
  /** The floor to fight next. */
  floor: number;
  start: number;
  squad: Fighter[];
  boons: Partial<Record<BoonId, number>>;
  /** A floor was just cleared and its blessing is not picked yet. */
  choosing: boolean;
  gold: number;
  kills: number;
}

export const dungeonOpen = (p: Progress) => p.medals[OPEN_AFTER - 1] > 0;
/** Possible starting points: floor 1, plus one more for every 10 floors cleared. */
export const startsOf = (p: Progress) => Array.from({ length: Math.floor(p.dungeon.best / START_EVERY) + 1 }, (_, i) => i * START_EVERY + 1);

export function startRun(p: Progress, seed: number, start = 1): Run {
  const run: Run = { seed, floor: start, start, squad: p.army.map((kind) => ({ kind, level: p.levels[kind]!, hp: 1 })), boons: {}, choosing: false, gold: 0, kills: 0 };
  // Starting deep grants one random blessing per two skipped floors: fewer than playing them, in exchange for the time saved
  const rng = makeRng(mix(seed, start, 3));
  for (let i = 2; i < start; i += 2) {
    const left = BOON_IDS.filter((id) => (run.boons[id] ?? 0) < BOONS[id].max);
    if (!left.length) break;
    const id = left[Math.floor(rng() * left.length)];
    run.boons[id] = (run.boons[id] ?? 0) + 1;
  }
  p.dungeon.run = run;
  return run;
}

/** Who takes the field. The order matches Body.slot; the fallen stay out. */
export const standing = (run: Run) => run.squad.filter((f) => f.hp > 0);
export const armyOf = (run: Run): UnitSpec[] => standing(run).map(({ kind, level, hp }) => ({ kind, level, hp }));
/** Random seed for the battle, so reloading does not change the formation. */
export const battleSeed = (run: Run) => mix(run.seed, run.floor, 4);

/** Who a New Recruit turns out to be: about as strong as the squad, preferably a kind it does not have yet. */
export function allyOf(run: Run): Fighter {
  const rng = makeRng(mix(run.seed, run.floor, 5));
  const fresh = ROSTER.filter((k) => run.squad.every((f) => f.kind !== k)), from = fresh.length ? fresh : ROSTER;
  // No overly expensive units on the first floors
  const reach = Math.max(8, ...run.squad.map((f) => UNITS[f.kind].cost)), fits = from.filter((k) => UNITS[k].cost <= reach);
  const list = fits.length ? fits : from;
  const mean = run.squad.reduce((s, f) => s + f.level, 0) / run.squad.length;
  return { kind: list[Math.floor(rng() * list.length)], level: Math.min(MAX_LEVEL, Math.round(mean)), hp: 1 };
}

/** The three blessings offered after a floor. */
export function offersOf(run: Run): BoonId[] {
  const rng = makeRng(mix(run.seed, run.floor, 6));
  const hurt = standing(run).some((f) => f.hp < 0.95), down = run.squad.some((f) => f.hp <= 0);
  const usable = BOON_IDS.filter((id) => {
    if (id === 'soup') return hurt;
    if (id === 'lamp') return down;
    if (id === 'ally') return run.squad.length < MAX_UNITS;
    return (run.boons[id] ?? 0) < BOONS[id].max;
  });
  const out = usable.map((id) => ({ id, r: rng() })).sort((a, b) => a.r - b.r).slice(0, 3).map(({ id }) => id);
  // When someone is hurt, at least one of the three choices helps right away
  const rescue = (['soup', 'lamp'] as const).filter((id) => usable.includes(id));
  if (rescue.length && !out.some((id) => id === 'soup' || id === 'lamp')) out[2] = rescue[Math.floor(rng() * rescue.length)];
  return out.length ? out : ['soup'];
}

export function takeBoon(run: Run, id: BoonId): void {
  if (!run.choosing) return;
  run.choosing = false;
  if (id === 'soup') for (const f of standing(run)) f.hp = Math.min(1, f.hp + SOUP);
  else if (id === 'lamp') {
    const best = run.squad.filter((f) => f.hp <= 0).sort((a, b) => statsAt(b.kind, b.level).cost - statsAt(a.kind, a.level).cost)[0];
    if (best) best.hp = LAMP;
  } else if (id === 'ally') run.squad.push(allyOf(run));
  else run.boons[id] = Math.min(BOONS[id].max, (run.boons[id] ?? 0) + 1);
}

/** Prize for reaching a floor for the first time. */
export const depthPrize = (n: number) => 100 + 30 * n;

export interface FloorPay { kills: number; count: number; record: number; total: number; fire: boolean; won: boolean }

/** Settles a floor. A win leads down and waits for a blessing; a loss ends the run. */
export function finishFloor(p: Progress, run: Run, battle: Battle): FloorPay {
  const { world } = battle, won = battle.winner === 0, floor = run.floor, bonus = 1 + BOONS.gold.step * (run.boons.gold ?? 0);
  const dead = world.bodies.filter((b) => b.type === 'unit' && b.team === 1 && b.slot >= 0 && (!b.present || b.hp <= 0));
  const kills = Math.round(dead.reduce((s, b) => s + bounty({ kind: b.kind!, level: b.level, boss: b.boss || undefined }), 0) * bonus);
  const record = won && floor > p.dungeon.best ? Math.round(depthPrize(floor) * bonus) : 0;
  const team = standing(run);
  for (const f of team) f.hp = 0;
  for (const b of world.units(0)) if (b.slot >= 0) team[b.slot].hp = b.hp / b.maxHp;
  const total = kills + record, fire = won && isBossFloor(floor);
  run.gold += total;
  run.kills += dead.length;
  p.gold += total;
  if (won) {
    for (const f of standing(run)) f.hp = fire ? 1 : Math.min(1, f.hp + REST);
    if (fire) for (const f of run.squad) if (f.hp <= 0) f.hp = WAKE;
    p.dungeon.best = Math.max(p.dungeon.best, floor);
    run.floor++;
    run.choosing = true;
  } else p.dungeon.run = null;
  return { kills, count: dead.length, record, total, fire, won };
}

/** Two kinds had other ids before version 1.0. */
export const renamed = (kind: string) => (({ sword: 'footman', horsearcher: 'crossbowcav' } as Record<string, UnitKind>)[kind] ?? kind) as UnitKind;

/** The run in a save may be damaged. If it cannot be repaired, treat it as absent. */
export function repairRun(raw: unknown): Run | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Partial<Run>;
  const num = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
  if (!Array.isArray(r.squad)) return null;
  const squad = r.squad.map((f) => f && { ...f, kind: renamed(f.kind) }).filter((f) => f && ROSTER.includes(f.kind)).slice(0, MAX_UNITS).map((f) => ({ kind: f.kind, level: Math.round(num(f.level, 0, MAX_LEVEL)), hp: num(f.hp, 0, 1) }));
  if (!squad.some((f) => f.hp > 0)) return null;
  const boons: Run['boons'] = {};
  for (const id of BOON_IDS) { const n = Math.round(num(r.boons?.[id], 0, BOONS[id].max)); if (n) boons[id] = n; }
  const floor = Math.round(num(r.floor, 1, 9999));
  return { seed: Math.round(num(r.seed, 0, 2 ** 32 - 1)), floor, start: Math.round(num(r.start, 1, floor)), squad, boons, choosing: r.choosing === true, gold: Math.round(num(r.gold, 0, 1e9)), kills: Math.round(num(r.kills, 0, 1e9)) };
}
