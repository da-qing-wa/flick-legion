import type { Island, Point } from './island.ts';
import { makeRng, type Rng } from './rng.ts';
import { UNITS } from './units.ts';
import { World, type Body, type Perks, type Team, type Tuning, type UnitSpec } from './world.ts';

export type Armies = [UnitSpec[], UnitSpec[]];

/** Formation order: smaller stands closer to the front. */
function depthOf(s: UnitSpec): number {
  const d = UNITS[s.kind];
  if (s.boss) return 1.5;
  if (d.family === 'magic' || d.family === 'ranged') return 2;
  return d.mass > 2 ? 0 : 1;
}

export class Battle {
  readonly world: World;
  readonly rng: Rng;
  turn = 0;
  winner: Team | null = null;

  constructor(island: Island, tuning: Tuning, armies: Armies, seed: number, perks?: Perks) {
    this.world = new World(island, tuning, perks);
    this.rng = makeRng(seed);
    this.deploy(0, armies[0]);
    this.deploy(1, armies[1]);
    const free = (x: number, y: number) => this.world.bodies.every((b) => Math.hypot(b.x - x, b.y - y) > b.r + 34);
    for (const c of island.crates) { const p = island.nearestLand(c.x, c.y, 30, free); this.world.addProp('crate', p.x, p.y); }
    for (const g of island.graves) { const p = island.nearestLand(g.x, g.y, 30, free); this.world.addProp('grave', p.x, p.y); }
  }

  /** Melee in front, ranged behind, spread around the home camp. */
  private deploy(team: Team, army: UnitSpec[]): void {
    const { island } = this.world, home = island.def.homes[team], foe = island.def.homes[1 - team];
    const len = Math.hypot(foe.x - home.x, foe.y - home.y);
    const fx = (foe.x - home.x) / len, fy = (foe.y - home.y) / len;
    const sorted = army.map((s, i) => ({ s, i })).sort((a, b) => depthOf(a.s) - depthOf(b.s) || a.i - b.i);
    const perRow = Math.max(2, Math.ceil(army.length / (army.length > 6 ? 3 : 2)));
    sorted.forEach(({ s, i: slot }, i) => {
      const row = Math.floor(i / perRow), inRow = Math.min(perRow, army.length - row * perRow), col = i % perRow;
      const ahead = 85 - row * 125 + (this.rng() - 0.5) * 44;
      const side = (col - (inRow - 1) / 2) * 138 + (this.rng() - 0.5) * 44;
      const want: Point = { x: home.x + fx * ahead - fy * side, y: home.y + fy * ahead + fx * side };
      const r = UNITS[s.kind].radius * (s.boss ? 1.55 : 1);
      const at = island.nearestLand(want.x, want.y, 58, (x, y) => this.world.bodies.every((b) => Math.hypot(b.x - x, b.y - y) > b.r + r + 14));
      const unit = this.world.addUnit(s.kind, team, at.x, at.y, s.level, s.boss, s.bulk);
      unit.slot = slot;
      if (s.hp !== undefined) unit.hp = Math.max(1, Math.round(unit.maxHp * s.hp));
      unit.wait = Math.round(unit.cooldown * (0.35 + this.rng() * 0.65) * (team === 0 ? 1 - this.world.perks.lead : 1));
    });
  }

  /** The shortest wait acts first; on a tie, whoever entered first. */
  private static earliest(units: Body[]): Body {
    return units.reduce((best, u) => (u.wait < best.wait ? u : best));
  }

  /** Advances time until the next unit can act, and returns it. */
  nextActor(): Body {
    const units = this.world.units();
    const actor = Battle.earliest(units);
    const elapsed = actor.wait;
    for (const u of units) u.wait -= elapsed;
    this.turn++;
    return actor;
  }

  /** Settles the end of an action. Returns the winner, or null while undecided. */
  finishAction(actor: Body): Team | null {
    const { action, perks } = this.world;
    const chase = actor.team === 0 && (action?.kills ?? 0) > 0 ? perks.chase : 0;
    const { quicken = 0, frenzy = 0 } = UNITS[actor.kind!];
    const saved = action?.kills ? Math.max(quicken, frenzy) : action?.landed ? quicken : 0;
    this.world.endAction();
    actor.wait = Math.round(actor.cooldown * (1 - chase) * (1 - saved));
    if (this.world.island.def.vents.length) this.world.ventIn--;
    return this.judge(actor.team as Team);
  }

  /** If both sides fall together, `favored` wins. */
  private judge(favored: Team): Team | null {
    const other = (1 - favored) as Team;
    if (this.world.units(other).length === 0) this.winner = favored;
    else if (this.world.units(favored).length === 0) this.winner = other;
    return this.winner;
  }

  /** Triggers the vent if it is due. True means: wait until everything has stopped, then call finishHazard. */
  startHazard(): boolean {
    if (this.winner !== null || !this.world.island.def.vents.length || this.world.ventIn > 0) return false;
    this.world.erupt();
    return true;
  }

  finishHazard(): Team | null {
    this.world.endAction();
    return this.judge(0);
  }

  /** Forecasts the turn order. The first entry is the unit that acts next. */
  upcoming(count: number): Body[] {
    const queue = this.world.units().map((u) => ({ ...u }));
    const out: Body[] = [];
    while (queue.length && out.length < count) {
      const next = Battle.earliest(queue);
      const elapsed = next.wait;
      for (const u of queue) u.wait -= elapsed;
      out.push(this.world.bodies[next.id]);
      next.wait = next.cooldown;
    }
    return out;
  }
}
