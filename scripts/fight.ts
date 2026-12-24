import { chooseAim } from '../src/sim/ai.ts';
import { Battle, type Armies } from '../src/sim/battle.ts';
import { Island, type MapDef } from '../src/sim/island.ts';
import type { Perks, Tuning } from '../src/sim/world.ts';

export interface Outcome { winner: 0 | 1 | null; turns: number; drowned: number; battle: Battle }

/** Plays a whole battle with the AI on both sides. `errors` and `fine` are each side's tremor and how carefully it thinks. */
export function fight(map: MapDef, tuning: Tuning, armies: Armies, seed: number, errors: [number, number], fine: [number, number], maxTurns = 260, perks?: Perks): Outcome {
  const b = new Battle(new Island(map), tuning, armies, seed, perks);
  let drowned = 0;
  const settle = () => {
    let n = 0;
    while (!b.world.settled && n++ < 6000) b.world.step();
    if (n >= 6000) throw new Error(`${map.name} with seed ${seed} never comes to rest`);
    drowned += b.world.events.filter((e) => e.t === 'splash').length;
    b.world.events.length = 0;
  };
  while (b.winner === null && b.turn < maxTurns) {
    const u = b.nextActor(), side = u.team as 0 | 1;
    b.world.tuning = { ...tuning, aiError: errors[side] };
    const aim = chooseAim(b.world, u.id, b.rng, fine[side]);
    b.world.launch(u.id, aim.angle, aim.power);
    settle();
    b.finishAction(u);
    if (b.startHazard()) { settle(); b.finishHazard(); }
  }
  return { winner: b.winner, turns: b.turn, drowned, battle: b };
}
