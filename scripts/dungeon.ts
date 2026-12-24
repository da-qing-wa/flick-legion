/**
 * Lets the AI stand in for the player in the Survival Dungeon, to see how deep squads get at different points of the campaign.
 * Usage: node scripts/dungeon.ts [runs per point]
 */
import { armyOf, battleSeed, finishFloor, floorAt, offersOf, perksOf, standing, startRun, takeBoon, type BoonId, type Run } from '../src/sim/dungeon.ts';
import { freshProgress } from '../src/sim/progress.ts';
import { makeRng } from '../src/sim/rng.ts';
import { expectedArmy } from './army.ts';
import { fight } from './fight.ts';
import { serve, spread } from './pool.ts';

const PLAYER_ERROR = 5;
/** The stage reached when entering. */
const STAGES_DONE = [3, 10, 25, 50, 75, 100];
const LIMIT = 90;

/** Soup when hurt, wake the fallen first, otherwise anything will do. */
function pick(run: Run, rng: () => number): BoonId {
  const offer = offersOf(run), up = standing(run), mean = up.reduce((s, f) => s + f.hp, 0) / up.length;
  if (offer.includes('lamp') && run.squad.length - up.length > 0) return 'lamp';
  if (offer.includes('soup') && mean < 0.6) return 'soup';
  if (offer.includes('ally')) return 'ally';
  const lasting = offer.filter((id) => id !== 'gold' && id !== 'soup');
  return lasting.length ? lasting[Math.floor(rng() * lasting.length)] : offer[0];
}

interface Result { done: number; start: number; depth: number; turns: number[]; stuck: number; gold: number; boons: Run['boons']; left: number[] }
function play([done, seed, start]: [number, number, number]): Result {
  const p = freshProgress(), { army } = expectedArmy(done, seed), rng = makeRng(seed * 71 + done);
  p.army = army.map((u) => u.kind);
  for (const u of army) p.levels[u.kind] = u.level;
  const run = startRun(p, seed * 7717 + done, start), turns: number[] = [], left: number[] = [];
  let stuck = 0;
  while (run.floor <= LIMIT) {
    const f = floorAt(run.seed, run.floor);
    const r = fight(f.map, f.tuning, [armyOf(run), f.enemies], battleSeed(run), [PLAYER_ERROR, f.tuning.aiError], [0.6, Math.min(0.8, f.fine)], 260, perksOf(run.boons));
    turns.push(r.turns);
    if (r.winner === null) { stuck++; break; }
    if (!finishFloor(p, run, r.battle).won) break;
    left.push(standing(run).length / run.squad.length);
    takeBoon(run, pick(run, rng));
  }
  return { done, start, depth: run.floor - 1, turns, stuck, gold: run.gold, boons: run.boons, left };
}

if (!serve(play)) {
  const [games = 6] = process.argv.slice(2).map(Number);
  const began = performance.now();
  // Also test the late squads starting from floor 21
  const plans: [number, number][] = [...STAGES_DONE.map((d): [number, number] => [d, 1]), ...STAGES_DONE.filter((d) => d >= 50).map((d): [number, number] => [d, 21])];
  const results = await spread<[number, number, number], Result>(import.meta.url, Array.from({ length: games }, (_, s) => plans.map(([d, start]): [number, number, number] => [d, s, start])).flat());
  for (const [d, start] of plans) {
    const r = results.filter((x) => x.done === d && x.start === start), depth = r.map((x) => x.depth).sort((a, b) => a - b);
    const { cap, army } = expectedArmy(d, 0), turns = r.flatMap((x) => x.turns);
    console.log(`Stage ${String(d).padStart(3)} cleared (command ${cap}, ${army.length} units), from floor ${start}, reached ${depth.join(' ')}  median ${depth[depth.length >> 1]}  turns per floor ${(turns.reduce((a, b) => a + b, 0) / turns.length).toFixed(0)}  longest ${Math.max(...turns)}  gold ${Math.round(r.reduce((a, x) => a + x.gold, 0) / r.length)}`);
  }
  console.log(`${results.reduce((a, x) => a + x.stuck, 0)} battles hit the 260-turn limit, took ${((performance.now() - began) / 1000).toFixed(0)} s`);
}
