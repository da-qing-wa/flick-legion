/**
 * Value for money of each unit: a team of nothing but K against a random mix of the same cost, half the battles on each side.
 * Usage: node scripts/balance.ts [battles per kind] [level] [only these kinds, comma separated]
 */
import { MAX_UNITS } from '../src/sim/campaign.ts';
import { MAPS } from '../src/sim/maps.ts';
import { makeRng } from '../src/sim/rng.ts';
import { ROSTER, UNITS, statsAt, type UnitKind } from '../src/sim/units.ts';
import { DEFAULT_TUNING, type UnitSpec } from '../src/sim/world.ts';
import { fight } from './fight.ts';
import { serve, spread } from './pool.ts';

interface Job { kind: UnitKind; seed: number; level: number }
interface Row { kind: UnitKind; won: number; turns: number }
/** A team of nothing but archers, mages or supporters makes no sense, so test them mixed half and half with regulars. */
const SUPPORT: UnitKind[] = ROSTER.filter((k) => ['ranged', 'magic', 'special'].includes(UNITS[k].family));
const REGULAR: UnitKind[] = ['footman', 'pike', 'heavy', 'heavypike', 'swordsman', 'crusader', 'mace', 'heavycav', 'berserker', 'viking'];

function play({ kind, seed, level }: Job): Row {
  const rng = makeRng(seed * 131 + 9), cost = (k: UnitKind) => statsAt(k, level).cost;
  // The higher the level, the higher the command limit at that point of the campaign
  const total = 40 + 38 * level, half = SUPPORT.includes(kind);
  const n = Math.min(MAX_UNITS, Math.max(2, Math.round((total * (half ? 0.5 : 1)) / cost(kind))));
  const mine: UnitSpec[] = Array.from({ length: n }, () => ({ kind, level }));
  if (half) for (let spent = n * cost(kind); mine.length < MAX_UNITS;) {
    const target = (total - spent) / Math.min(MAX_UNITS - mine.length, 6);
    const fits = REGULAR.filter((k) => spent + cost(k) <= total + 2).sort((a, b) => Math.abs(cost(a) - target) - Math.abs(cost(b) - target)).slice(0, 3);
    if (!fits.length) break;
    const k = fits[Math.floor(rng() * fits.length)];
    mine.push({ kind: k, level });
    spent += cost(k);
  }
  // Build the opponent up to the same cost
  let left = mine.reduce((s, u) => s + cost(u.kind), 0);
  const foes: UnitSpec[] = [];
  while (foes.length < MAX_UNITS) {
    const target = left / Math.min(MAX_UNITS - foes.length, 6);
    const fits = ROSTER.filter((k) => cost(k) <= left + 0.5).sort((a, b) => Math.abs(cost(a) - target) - Math.abs(cost(b) - target)).slice(0, 9);
    if (!fits.length) break;
    const k = fits[Math.floor(rng() * fits.length)];
    foes.push({ kind: k, level });
    left -= cost(k);
  }
  const side = seed % 2 as 0 | 1, map = MAPS[Math.floor(seed / 2) % 8];
  const r = fight(map, DEFAULT_TUNING, side === 0 ? [mine, foes] : [foes, mine], seed, [4.5, 4.5], [0.6, 0.6]);
  return { kind, won: r.winner === side ? 1 : r.winner === null ? 0.5 : 0, turns: r.turns };
}

if (!serve(play)) {
  const games = Number(process.argv[2] ?? 16), level = Number(process.argv[3] ?? 5);
  const kinds = (process.argv[4]?.split(',') as UnitKind[] | undefined) ?? ROSTER;
  const began = performance.now();
  const rows = await spread<Job, Row>(import.meta.url, Array.from({ length: games }, (_, seed) => kinds.map((kind) => ({ kind, seed, level }))).flat());
  const table = kinds.map((k) => { const r = rows.filter((x) => x.kind === k); return { k, rate: r.reduce((s, x) => s + x.won, 0) / r.length, turns: r.reduce((s, x) => s + x.turns, 0) / r.length }; });
  for (const t of table.sort((a, b) => b.rate - a.rate)) console.log(`${(t.rate * 100).toFixed(0).padStart(3)}%  cost ${String(UNITS[t.k].cost).padStart(2)}  turns ${t.turns.toFixed(0).padStart(3)}  ${UNITS[t.k].name} ${t.k}`);
  console.log(`${rows.length} battles, ${((performance.now() - began) / 1000).toFixed(0)} s`);
}
