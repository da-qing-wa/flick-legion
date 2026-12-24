import { MAX_CAP, MAX_UNITS, START_CAP, bounty, capPrice, nextCap, stageAt, unlockOf, upgradePrice } from '../src/sim/campaign.ts';
import { makeRng } from '../src/sim/rng.ts';
import { MAX_LEVEL, ROSTER, statsAt, type UnitKind } from '../src/sim/units.ts';
import type { UnitSpec } from '../src/sim/world.ts';

/** Works out what a player owns at this point from the income of clearing every stage once, then draws a random squad. */
export function expectedArmy(index: number, seed: number): { cap: number; army: UnitSpec[]; gold: number } {
  const rng = makeRng(seed * 31 + index * 977 + 5);
  let gold = 0, cap = START_CAP;
  const level = new Map<UnitKind, number>(ROSTER.slice(0, 3).map((k) => [k, 0]));
  for (let i = 0; i < index; i++) {
    const s = stageAt(i);
    gold += s.reward + s.enemies.reduce((sum, e) => sum + bounty(e), 0);
    for (;;) {
      const buys: { price: number; weight: number; act: () => void }[] = [];
      if (cap < MAX_CAP) buys.push({ price: capPrice(cap), weight: 4, act: () => { cap = nextCap(cap); } });
      for (const k of ROSTER) {
        const l = level.get(k), u = unlockOf(k);
        if (l === undefined) { if (u.stage <= i + 1 && level.size < 9 + i / 12) buys.push({ price: u.price, weight: 1.5, act: () => level.set(k, 0) }); }
        // Levels follow the campaign, so the footmen are not maxed out from the start
        else if (l < MAX_LEVEL && l < 2 + i * 0.16) buys.push({ price: upgradePrice(k, l), weight: 6 / level.size, act: () => level.set(k, l + 1) });
      }
      const can = buys.filter((b) => b.price <= gold);
      if (!can.length) break;
      let r = rng() * can.reduce((s, b) => s + b.weight, 0);
      const pick = can.find((b) => (r -= b.weight) <= 0) ?? can[0];
      gold -= pick.price;
      pick.act();
    }
  }
  const army: UnitSpec[] = [];
  let left = cap;
  while (army.length < MAX_UNITS) {
    const target = left / Math.min(MAX_UNITS - army.length, 7);
    const fits = [...level].map(([kind, l]) => ({ kind, level: l, cost: statsAt(kind, l).cost })).filter((u) => u.cost <= left)
      .sort((a, b) => Math.abs(a.cost - target) - Math.abs(b.cost - target)).slice(0, 4);
    if (!fits.length) break;
    const p = fits[Math.floor(rng() * fits.length)];
    army.push({ kind: p.kind, level: p.level });
    left -= p.cost;
  }
  return { cap, army, gold };
}
