import type { Phrase } from '../i18n.ts';
import type { MapDef } from './island.ts';
import { MAPS, variant } from './maps.ts';
import { makeRng, type Rng } from './rng.ts';
import { MAX_LEVEL, ROSTER, UNITS, statsAt, type UnitKind } from './units.ts';
import { DEFAULT_TUNING, type Tuning, type UnitSpec, type World } from './world.ts';

export const REGIONS = 10;
export const PER_REGION = 10;
export const STAGES = REGIONS * PER_REGION;
export const MAX_UNITS = 10;
export const START_CAP = 15;
/** Command limits a player can buy, one after another. The steps grow along with what new units cost. */
export const CAPS: number[] = [START_CAP];
for (let cap = START_CAP; cap < 550;) CAPS.push((cap += cap < 50 ? 5 : cap < 200 ? 10 : 25));
export const MAX_CAP = CAPS[CAPS.length - 1];
export const nextCap = (cap: number) => CAPS.find((c) => c > cap) ?? MAX_CAP;

export interface Stage {
  index: number;
  region: number;
  /** Number of the stage within its region, from 1. */
  no: number;
  map: MapDef;
  enemies: UnitSpec[];
  boss: Phrase | null;
  /** Prize for clearing the stage; kills are paid separately. */
  reward: number;
  tuning: Tuning;
  /** How carefully the AI thinks. */
  fine: number;
}

/** `bulk` multiplies the boss's HP. */
interface RegionDef { pool: UnitKind[]; boss: { kind: UnitKind; name: Phrase; line: Phrase; bulk: number } }
/** New kinds turn up in about the order the original introduced them. */
const REGION: RegionDef[] = [
  { pool: ['footman', 'pike', 'archer', 'heavy'], boss: { kind: 'heavy', name: 'Captain Bucket', line: 'Cross the meadow? Try budging me first!', bulk: 1.4 } },
  { pool: ['footman', 'pike', 'archer', 'heavy', 'mage', 'shield', 'longbow'], boss: { kind: 'shield', name: 'Uncle Doorstop', line: 'This island needs one doorman. That\'s me.', bulk: 1.4 } },
  { pool: ['pike', 'heavypike', 'shield', 'crossbow', 'longbow', 'engineer', 'mage'], boss: { kind: 'berserker', name: 'Bridge Madman', line: 'Only one fits on this bridge, and it\'s me!', bulk: 1.1 } },
  { pool: ['swordsman', 'crossbow', 'priest', 'wizard', 'heavypike', 'lightcav', 'illusion'], boss: { kind: 'flail', name: 'Whirling Smith', line: 'Hold on tight. I\'m about to spin.', bulk: 2.2 } },
  { pool: ['wind', 'crusader', 'crossbowcav', 'assassin', 'priest', 'lightcav', 'longbow'], boss: { kind: 'wind', name: 'Lakeside Gale Granny', line: 'Can you swim? We\'ll soon find out.', bulk: 4 } },
  { pool: ['repeater', 'mace', 'frost', 'bomber', 'crossbowcav', 'illusion', 'swordsman'], boss: { kind: 'frost', name: 'Frostcrown Queen', line: 'Slow down. Slower. Now hold still.', bulk: 3 } },
  { pool: ['arbalest', 'heavycav', 'flail', 'banner', 'firewall', 'wizard', 'crusader'], boss: { kind: 'firewall', name: 'Bogfire Fiend', line: 'You can\'t run in mud. Fire can.', bulk: 2.4 } },
  { pool: ['necro', 'tower', 'assassin', 'musket', 'monk', 'priest', 'mace'], boss: { kind: 'necro', name: 'Old Gravekeeper', line: 'Wake up, children. Time to work.', bulk: 2.4 } },
  { pool: ['berserker', 'heavycav', 'sniper', 'firewall', 'thunder', 'bomber', 'tower', 'arbalest'], boss: { kind: 'heavycav', name: 'Lava Knight', line: 'My horse doesn\'t eat grass. It eats fire.', bulk: 1.7 } },
  { pool: ['viking', 'swift', 'sniper', 'berserker', 'monk', 'frost', 'thunder', 'necro', 'tower', 'repeater', 'musket'], boss: { kind: 'thunder', name: 'The Flick King', line: 'You\'ve flicked all this way. My turn.', bulk: 3 } },
];
export const bossOf = (region: number) => REGION[region].boss;

/** The first stages are arranged by hand to follow the lessons. */
const OPENING: UnitKind[][] = [['footman', 'footman'], ['footman', 'archer'], ['pike', 'archer', 'footman']];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const curve = (n: number, points: [number, number][]) => {
  for (let i = 1; i < points.length; i++) if (n <= points[i][0]) return lerp(points[i - 1][1], points[i][1], (n - points[i - 1][0]) / (points[i][0] - points[i - 1][0]));
  return points[points.length - 1][1];
};
/** How the enemy budget and average level grow over the campaign, tuned by automatic battles in scripts/campaign.ts. */
const BUDGET: [number, number][] = [[0, 6], [3, 12], [10, 20], [20, 41], [30, 78], [40, 121], [50, 150], [60, 175], [70, 222], [80, 240], [90, 270], [98, 312], [99, 270]];
const LEVEL: [number, number][] = [[0, 0], [8, 0], [20, 1.5], [40, 4.5], [60, 6.8], [80, 8.4], [99, 10.6]];
const AI_ERROR = [11, 9, 8, 7, 6.5, 6, 5.5, 5, 4.5, 4];

/** Adds units from `pool` to `enemies` until the budget or the slots run out. */
export function muster(enemies: UnitSpec[], pool: UnitKind[], budget: number, levelOf: () => number, rng: Rng): void {
  while (enemies.length < MAX_UNITS) {
    const left = MAX_UNITS - enemies.length;
    const fits = pool.map((kind) => ({ kind, level: levelOf() })).filter((u) => statsAt(u.kind, u.level).cost <= budget + 1.5);
    if (!fits.length) break;
    // With few slots left, lean toward expensive units
    const target = budget / Math.min(left, 7);
    fits.sort((a, b) => Math.abs(statsAt(a.kind, a.level).cost - target) - Math.abs(statsAt(b.kind, b.level).cost - target));
    const pick = fits[Math.floor(rng() * Math.min(3, fits.length))];
    enemies.push(pick);
    budget -= statsAt(pick.kind, pick.level).cost;
  }
}

export function stageAt(index: number): Stage {
  const region = Math.floor(index / PER_REGION), no = (index % PER_REGION) + 1, def = REGION[region];
  const rng = makeRng(index * 104729 + 7);
  const isBoss = no === PER_REGION;
  const enemies: UnitSpec[] = [];
  let budget = curve(index, BUDGET);
  const mean = curve(index, LEVEL);
  const levelOf = () => Math.max(0, Math.min(MAX_LEVEL, Math.round(mean + (rng() - 0.5) * 2)));
  if (OPENING[index]) enemies.push(...OPENING[index].map((kind) => ({ kind, level: 0 })));
  else {
    if (isBoss) {
      enemies.push({ kind: def.boss.kind, level: Math.round(mean), boss: def.boss.name, bulk: def.boss.bulk });
      budget -= statsAt(def.boss.kind, Math.round(mean)).cost * (0.6 + 0.6 * def.boss.bulk);
    }
    // Draw only a few kinds per stage, so each lineup has a theme
    const pool = [...def.pool].sort(() => rng() - 0.5).slice(0, 3 + Math.floor(rng() * 2));
    muster(enemies, pool, budget, levelOf, rng);
  }
  return {
    index, region, no, map: variant(MAPS[region], index), enemies, boss: isBoss ? def.boss.name : null,
    reward: Math.round((600 + index * 62) * (isBoss ? 2 : 1)),
    tuning: { ...DEFAULT_TUNING, aiError: AI_ERROR[region] - (isBoss ? 0.5 : 0) },
    fine: region < 2 ? 0.6 : region < 5 ? 0.8 : 1,
  };
}

// ───────────── Economy ─────────────

/** The stage (index) to reach before a kind unlocks, and its price. */
export function unlockOf(kind: UnitKind): { stage: number; price: number } {
  const i = ROSTER.indexOf(kind);
  if (i < 3) return { stage: 0, price: 0 };
  return { stage: Math.round((i - 3) * 2.6) + 2, price: Math.round((500 + (i - 3) * 105) / 50) * 50 };
}

/** Price of the next level. A footman costs 100, 130, 160..., a pikeman starts at 300. */
export function upgradePrice(kind: UnitKind, level: number): number {
  const base = kind === 'footman' ? 100 : 225 + 18 * UNITS[kind].cost;
  return Math.round((base * (1 + 0.3 * level)) / 10) * 10;
}

export const capPrice = (cap: number) => 750 + CAPS.filter((c) => c < cap).length * 170;

export const bounty = (u: UnitSpec) => Math.round((30 + 3 * statsAt(u.kind, u.level).cost) * (u.boss ? 3 : 1));

export type Medal = 0 | 1 | 2 | 3 | 4;
export const MEDALS: Phrase[] = ['Red|medal', 'Bronze', 'Silver', 'Gold'];

/** Medal by survivors: nobody lost is gold, over half silver, over a quarter bronze, anything less red. */
export function medalFor(world: World, brought: number): Medal {
  const alive = world.units(0).filter((u) => u.kind !== 'skeleton').length / brought;
  return alive >= 1 ? 4 : alive >= 0.5 ? 3 : alive >= 0.25 ? 2 : 1;
}
