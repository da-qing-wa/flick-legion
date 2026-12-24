/**
 * Lets the AI stand in for the player on every stage to estimate the difficulty.
 * Usage: node scripts/campaign.ts [battles per stage] [first stage] [last stage] [step]
 */
import { STAGES, stageAt } from '../src/sim/campaign.ts';
import { statsAt } from '../src/sim/units.ts';
import { expectedArmy } from './army.ts';
import { fight } from './fight.ts';
import { serve, spread } from './pool.ts';

/** How well the player aims: helped by the preview line, but not trying every angle. */
const PLAYER_ERROR = 5;

interface Result { index: number; won: boolean; turns: number; drowned: number }

function play([index, seed]: [number, number]): Result {
  const stage = stageAt(index), { army } = expectedArmy(index, seed);
  const r = fight(stage.map, stage.tuning, [army, stage.enemies], seed * 1000 + index, [PLAYER_ERROR, stage.tuning.aiError], [0.6, stage.fine]);
  return { index, won: r.winner === 0, turns: r.turns, drowned: r.drowned };
}

if (!serve(play)) {
  const [games = 4, from = 1, to = STAGES, step = 1] = process.argv.slice(2).map(Number);
  const list = Array.from({ length: STAGES }, (_, i) => i).filter((i) => i >= from - 1 && i < to && (i - from + 1) % step === 0);
  const began = performance.now();
  const results = await spread<[number, number], Result>(import.meta.url, Array.from({ length: games }, (_, s) => list.map((i): [number, number] => [i, s])).flat());
  for (const i of list) {
    const r = results.filter((x) => x.index === i), s = stageAt(i);
    const avg = (f: (x: Result) => number) => r.reduce((a, x) => a + f(x), 0) / r.length;
    const cost = s.enemies.reduce((a, e) => a + statsAt(e.kind, e.level).cost, 0);
    console.log(`${String(i + 1).padStart(3)} wins ${(avg((x) => (x.won ? 1 : 0)) * 100).toFixed(0).padStart(3)}%  turns ${avg((x) => x.turns).toFixed(0).padStart(3)}  cost ${expectedArmy(i, 0).cap} vs ${cost}  drowned ${avg((x) => x.drowned).toFixed(1)}  ${s.enemies.map((e) => (e.boss ? '★' : '') + e.kind + e.level).join(' ')}`);
  }
  const open = results.filter((r) => r.turns >= 260 && !r.won).length;
  console.log(`Overall win rate ${((results.filter((r) => r.won).length / results.length) * 100).toFixed(0)}%, ${open} battles hit the 260-turn limit, took ${((performance.now() - began) / 1000).toFixed(0)} s`);
}
