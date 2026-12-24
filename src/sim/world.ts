import type { Phrase } from '../i18n.ts';
import type { Island } from './island.ts';
import { UNITS, isStriker, statsAt, type ShotDef, type UnitKind } from './units.ts';

export const DT = 1 / 120;
/** Contact below this relative speed is a mere touch and deals no damage. */
export const MIN_HIT_SPEED = 70;
/** Damage when an enemy that was sent flying hits something else, and when a unit that does not fight hand to hand rams someone. */
export const bumpDamage = (atk: number) => Math.round(4 + atk * 0.12);
export const MIN_POWER = 0.08;
export const WALL_TURNS = 10;
const WALL_FLAMES = 7;
const WALL_GAP = 46;
const FLAME_R = 25;
/** Half the length of a wall of fire. */
export const WALL_HALF = ((WALL_FLAMES - 1) / 2) * WALL_GAP + 20;
const MINE_R = 15;
const FREEZE_DELAY = 40;
/** A boss that falls in is not out: it loses this share of its HP and climbs back ashore. */
const BOSS_FALL = 0.3;
const RAGE_HASTE = 0.7;
/** A vent erupts once every this many actions. */
export const VENT_EVERY = 5;
/** `share` is the part of a unit's normal max HP that an eruption costs, and `bump` the part lost by being thrown into something. */
export const VENT = { r: 135, push: 520, share: 0.24, bump: 0.06 };
const REFERENCE_FRICTION = 760;

/** Values that can be tuned live in the "Game feel" panel. */
export interface Tuning { friction: number; bounce: number; power: number; knock: number; aiError: number }
export const DEFAULT_TUNING: Tuning = { friction: REFERENCE_FRICTION, bounce: 0.78, power: 1, knock: 1, aiError: 4 };

export type Team = 0 | 1;
export interface Point { x: number; y: number }
/** `boss` is the boss's name, `bulk` multiplies its HP, `hp` is the share of HP it enters with. */
export interface UnitSpec { kind: UnitKind; level: number; boss?: Phrase; bulk?: number; hp?: number }
export const BOSS_BULK = 2.5;

/** What dungeon blessings give our side (team 0). All zeros is an ordinary battle. Ratios are fractions: 0.1 means 10%. */
export interface Perks {
  atk: number; hp: number; haste: number;
  /** Less damage taken. */
  ward: number;
  /** More knockback on hits. */
  knock: number;
  /** Share of the damage dealt that comes back as HP. */
  leech: number;
  /** Share of the damage reflected at enemies that ram us. */
  thorns: number;
  /** Fallen enemies explode for this share of their max HP. */
  burst: number;
  /** Shorter next wait after defeating an enemy. */
  chase: number;
  /** Shorter wait at the start of the battle. */
  lead: number;
  /** How many of our own can be pulled back after falling off in this battle. */
  ropes: number;
}
export const NO_PERKS: Perks = { atk: 0, hp: 0, haste: 0, ward: 0, knock: 0, leech: 0, thorns: 0, burst: 0, chase: 0, lead: 0, ropes: 0 };
const BURST = { r: 95, push: 300 };

export interface Body {
  id: number;
  type: 'unit' | 'grave' | 'crate';
  x: number; y: number; vx: number; vy: number;
  r: number; mass: number;
  /** Still on the field. False after falling in or turning into a gravestone. */
  present: boolean;
  drowned: boolean;
  /** Was just pushed aside, so it still takes part in the next collision step. */
  nudged: boolean;
  team: Team | -1;
  kind: UnitKind | null;
  /** Position in the roster; -1 for summons and props. */
  slot: number;
  level: number;
  boss: Phrase | '';
  hp: number; maxHp: number; atk: number; def: number; cooldown: number;
  wait: number;
  /** Facing direction in radians; matters for shields and backstabs. */
  facing: number;
  frozen: boolean;
  /** Below half HP a boss flies into a rage and acts sooner. */
  enraged: boolean;
}

export interface Shot {
  id: number;
  def: ShotDef;
  x: number; y: number; dx: number; dy: number;
  /** Distance left to fly, and distance in total. */
  left: number; total: number;
  hit: boolean;
  /** Enemies it has gone through already. */
  past: number[];
}
export interface Flame { id: number; wall: number; x: number; y: number; r: number; team: Team; atk: number; turns: number }
export interface Mine { id: number; x: number; y: number; team: Team; atk: number; blast: number; push: number }

export type DamageSource = 'strike' | 'bump' | 'shot' | 'blast' | 'fire' | 'bolt' | 'wind' | 'spin' | 'fall' | 'thorns' | 'death' | 'vent';
/** Sources that a Viking shrugs off. */
const RANGED: DamageSource[] = ['shot', 'blast', 'fire', 'bolt', 'wind'];
export type SimEvent =
  | { t: 'launch'; id: number; power: number }
  | { t: 'shoot'; shot: Shot }
  /** When b is -1 a fixed obstacle was hit, and `o` is its index. */
  | { t: 'contact'; a: number; b: number; o: number; x: number; y: number; speed: number }
  | { t: 'damage'; id: number; amount: number; x: number; y: number; source: DamageSource; crit: boolean; guarded: boolean }
  | { t: 'blocked'; shot: Shot }
  | { t: 'explode'; x: number; y: number; r: number }
  | { t: 'splash'; id: number; x: number; y: number }
  | { t: 'climb'; id: number; x: number; y: number; rope: boolean }
  | { t: 'grave'; id: number; graveId: number; x: number; y: number }
  | { t: 'freeze'; id: number }
  | { t: 'swap'; a: number; b: number }
  | { t: 'wall'; flames: Flame[] }
  | { t: 'mine'; mine: Mine }
  | { t: 'mineGone'; id: number }
  | { t: 'spin'; id: number; x: number; y: number; r: number }
  | { t: 'heal'; id: number; amount: number }
  | { t: 'aura'; x: number; y: number; r: number; kind: 'heal' | 'rally' }
  | { t: 'enrage'; id: number }
  | { t: 'erupt'; x: number; y: number }
  | { t: 'raise'; id: number; graveId: number }
  | { t: 'bolt'; points: Point[] }
  | { t: 'gust'; x: number; y: number; angle: number; range: number; half: number };

/** Defense always helps but never blocks everything: when it equals the attack, about 60% gets through. */
export function strikeDamage(atk: number, def: number): number {
  return Math.max(1, Math.round((atk * atk) / (atk + 0.7 * def)));
}

/** State of one action, from the launch until everything has stopped. */
interface Action {
  /** The unit that was launched, or -1 for a volcanic eruption. */
  id: number;
  team: Team | -1;
  angle: number;
  power: number;
  /** Distance slid so far, for the armored rider's charge. */
  slid: number;
  time: number;
  volleyLeft: number;
  /** Whether the skill used on stopping has fired already. */
  rested: boolean;
  /** How many enemies this action has defeated. */
  kills: number;
  /** Whether the actor's own attack hit an enemy. */
  landed: boolean;
  /** Each pair settles damage only once per action. */
  struck: Set<string>;
}

export class World {
  bodies: Body[] = [];
  shots: Shot[] = [];
  flames: Flame[] = [];
  mines: Mine[] = [];
  events: SimEvent[] = [];
  action: Action | null = null;
  /** The next vent to erupt, and how many actions are left until then. */
  vent = 0;
  ventIn = VENT_EVERY;
  readonly island: Island;
  tuning: Tuning;
  readonly perks: Perks;
  /** Lifelines left. */
  ropes: number;
  private nextId = 1;

  constructor(island: Island, tuning: Tuning, perks = NO_PERKS) {
    this.island = island;
    this.tuning = tuning;
    this.perks = perks;
    this.ropes = perks.ropes;
  }

  clone(): World {
    const w = new World(this.island, this.tuning, this.perks);
    w.ropes = this.ropes;
    w.bodies = this.bodies.map((b) => ({ ...b }));
    w.flames = this.flames.slice();
    w.mines = this.mines.slice();
    w.nextId = this.nextId;
    w.vent = this.vent;
    w.ventIn = this.ventIn;
    return w;
  }

  get actorId(): number { return this.action?.id ?? -1; }

  add(body: Partial<Body> & Pick<Body, 'type' | 'x' | 'y' | 'r' | 'mass'>): Body {
    const b: Body = {
      vx: 0, vy: 0, present: true, drowned: false, nudged: false, team: -1, kind: null, slot: -1, level: 0, boss: '',
      hp: 0, maxHp: 0, atk: 0, def: 0, cooldown: 0, wait: 0, facing: 0, frozen: false, enraged: false, ...body, id: this.bodies.length,
    };
    this.bodies.push(b);
    return b;
  }

  addUnit(kind: UnitKind, team: Team, x: number, y: number, level = 0, boss: Phrase | '' = '', bulk = BOSS_BULK): Body {
    const d = UNITS[kind], s = statsAt(kind, level), p = team === 0 ? this.perks : NO_PERKS;
    const hp = Math.round(s.hp * (boss ? bulk : 1) * (1 + p.hp));
    return this.add({
      type: 'unit', kind, team, x, y, level, boss,
      r: d.radius * (boss ? 1.55 : 1), mass: d.mass * (boss ? 3 : 1),
      hp, maxHp: hp, atk: Math.round(s.atk * (1 + p.atk)), def: s.def, cooldown: Math.round(s.cooldown * (1 - p.haste)), facing: team === 0 ? 0 : Math.PI,
    });
  }

  addProp(type: 'crate' | 'grave', x: number, y: number): Body {
    return this.add(type === 'crate' ? { type, x, y, r: 22, mass: 0.9 } : { type, x, y, r: 18, mass: 1.5 });
  }

  /** Units that can still act. */
  units(team?: Team): Body[] {
    return this.bodies.filter((b) => b.type === 'unit' && b.present && b.hp > 0 && (team === undefined || b.team === team));
  }

  private foes(team: Team): Body[] {
    return this.units((1 - team) as Team);
  }

  // ───────────── Launch ─────────────

  launch(id: number, angle: number, power: number): void {
    const b = this.bodies[id], def = UNITS[b.kind!];
    const p = Math.min(1, Math.max(MIN_POWER, power));
    const act: Action = {
      id, team: b.team, angle, power: p, slid: 0, time: 0,
      volleyLeft: def.shot?.volley?.count ?? 0, rested: false, kills: 0, landed: false, struck: new Set(),
    };
    this.action = act;
    b.facing = angle;
    b.frozen = false;
    if (def.mine) {
      const mine: Mine = { id: this.nextId++, x: b.x, y: b.y, team: b.team as Team, atk: Math.round(b.atk * def.mine.ratio), blast: def.mine.blast, push: def.mine.push };
      this.mines.push(mine);
      this.events.push({ t: 'mine', mine });
    }
    // The slide is proportional to the pull, which makes strength easier to judge.
    const v = Math.sqrt(2 * REFERENCE_FRICTION * def.reach * p) * this.tuning.power * (def.recoil ? -1 : 1);
    b.vx = Math.cos(angle) * v;
    b.vy = Math.sin(angle) * v;
    this.events.push({ t: 'launch', id, power: p });
    if (def.shot && !def.shot.volley) this.shoot(b, def.shot, angle, p);
    if (def.thunder) this.castThunder(b, def.thunder, angle);
    if (def.gust) this.castGust(b, def.gust, angle);
  }

  /** A vent erupts, and nobody is spared. Then step as usual until everything stops. */
  erupt(): void {
    const v = this.island.def.vents[this.vent];
    this.action = { id: -1, team: -1, angle: 0, power: 0, slid: 0, time: 0, volleyLeft: 0, rested: true, kills: 0, landed: false, struck: new Set() };
    this.events.push({ t: 'erupt', x: v.x, y: v.y });
    this.explode(v.x, v.y, VENT.r, VENT.push, 0, -1, 'vent', null, 0, -1);
    this.vent = (this.vent + 1) % this.island.def.vents.length;
    this.ventIn = VENT_EVERY;
  }

  private shoot(b: Body, def: ShotDef, angle: number, power: number): void {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const total = def.lob ? Math.max(130, def.range * power) : def.range;
    const shot: Shot = { id: this.nextId++, def, x: b.x + dx * b.r, y: b.y + dy * b.r, dx, dy, left: total, total, hit: false, past: [] };
    this.shots.push(shot);
    this.events.push({ t: 'shoot', shot });
  }

  private castThunder(b: Body, t: { range: number; jumps: number; jump: number }, angle: number): void {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    let target: Body | undefined, best = t.range;
    for (const f of this.foes(b.team as Team)) {
      const rx = f.x - b.x, ry = f.y - b.y, along = rx * dx + ry * dy;
      if (along > 0 && along < best && Math.abs(rx * dy - ry * dx) < f.r + 10) { best = along; target = f; }
    }
    const points: Point[] = [{ x: b.x, y: b.y }];
    if (!target) points.push({ x: b.x + dx * t.range, y: b.y + dy * t.range });
    let atk = b.atk;
    const done = new Set<Body>();
    while (target && done.size <= t.jumps) {
      const from = points[points.length - 1], at: Body = target;
      done.add(at);
      points.push({ x: at.x, y: at.y });
      this.damage(at, strikeDamage(atk, at.def), 'bolt', 'bolt', from);
      atk *= 0.75;
      target = undefined;
      let near = t.jump;
      for (const f of this.foes(b.team as Team)) {
        const d = Math.hypot(f.x - at.x, f.y - at.y);
        if (!done.has(f) && d < near) { near = d; target = f; }
      }
    }
    this.events.push({ t: 'bolt', points });
  }

  private castGust(b: Body, g: { range: number; half: number; push: number }, angle: number): void {
    this.events.push({ t: 'gust', x: b.x, y: b.y, angle, range: g.range, half: g.half });
    for (const o of this.bodies) {
      if (!o.present || o === b) continue;
      const dx = o.x - b.x, dy = o.y - b.y, d = Math.hypot(dx, dy);
      let off = Math.atan2(dy, dx) - angle;
      off = Math.atan2(Math.sin(off), Math.cos(off));
      if (d > g.range + o.r || Math.abs(off) > g.half + Math.atan2(o.r, d)) continue;
      const v = (g.push * (1 - (0.6 * d) / (g.range + o.r)) * this.exposed(o)) / Math.sqrt(o.mass);
      o.vx += Math.cos(angle) * v;
      o.vy += Math.sin(angle) * v;
      if (o.type === 'unit' && o.team !== b.team) this.damage(o, strikeDamage(b.atk, o.def), 'wind', 'wind', b);
    }
  }

  // ───────────── Each step ─────────────

  get settled(): boolean {
    if (this.action && !this.action.rested) return false;
    return this.shots.length === 0 && this.bodies.every((b) => !b.present || (b.vx === 0 && b.vy === 0));
  }

  step(): void {
    const { bodies, tuning, island, action } = this;
    const awake: Body[] = [];
    for (const b of bodies) {
      if (!b.present) continue;
      if (b.vx === 0 && b.vy === 0) {
        if (b.nudged) { b.nudged = false; awake.push(b); }
        continue;
      }
      awake.push(b);
      b.nudged = false;
      b.x += b.vx * DT;
      b.y += b.vy * DT;
      const speed = Math.hypot(b.vx, b.vy);
      if (action && b.id === action.id) action.slid += speed * DT;
      const brake = tuning.friction * island.frictionAt(b.x, b.y) * (b.frozen ? 0.5 : 1) * DT;
      const k = speed <= brake ? 0 : (speed - brake) / speed;
      b.vx *= k;
      b.vy *= k;
    }
    for (const a of awake) {
      for (const b of bodies) {
        // When both are awake, handle the pair once
        if (b === a || !b.present || (b.id < a.id && awake.includes(b))) continue;
        this.collide(a, b);
      }
      for (let k = 0; k < island.obstacles.length; k++) this.collideObstacle(a, k);
    }
    if (action && action.id >= 0) {
      action.time += DT;
      const actor = bodies[action.id], volley = UNITS[actor.kind!].shot?.volley;
      if (volley && action.volleyLeft > 0 && action.time >= (volley.count - action.volleyLeft) * volley.gap) {
        action.volleyLeft--;
        if (actor.present) this.shoot(actor, UNITS[actor.kind!].shot!, action.angle, action.power);
      }
    }
    if (this.shots.length) this.stepShots();
    for (const b of awake) if (b.present) this.checkGround(b);
    if (action && !action.rested && this.shots.length === 0 && action.volleyLeft === 0) {
      const actor = bodies[action.id];
      if (!actor.present || (actor.vx === 0 && actor.vy === 0)) {
        action.rested = true;
        if (actor.present && actor.hp > 0) this.onRest(actor);
      }
    }
  }

  private checkGround(b: Body): void {
    if (!this.island.isLand(b.x, b.y)) {
      this.events.push({ t: 'splash', id: b.id, x: b.x, y: b.y });
      b.vx = b.vy = 0;
      const rope = b.type === 'unit' && b.team === 0 && b.slot >= 0 && b.hp > 0 && this.ropes > 0;
      if (rope) this.ropes--;
      if (b.boss || rope) {
        this.damage(b, Math.round(b.maxHp * BOSS_FALL), 'fall', `fall${this.nextId++}`, b);
        const back = this.island.nearestLand(b.x, b.y, 80, (x, y) => this.bodies.every((o) => o === b || !o.present || Math.hypot(o.x - x, o.y - y) > o.r + b.r));
        b.x = back.x;
        b.y = back.y;
        this.events.push({ t: 'climb', id: b.id, x: b.x, y: b.y, rope });
      } else {
        b.present = false;
        b.drowned = true;
        if (this.action && b.type === 'unit' && b.hp > 0 && b.team !== this.action.team) this.action.kills++;
      }
      return;
    }
    if (b.type !== 'unit') return;
    for (const f of this.flames) {
      if (Math.hypot(f.x - b.x, f.y - b.y) < f.r + b.r * 0.7) this.damage(b, strikeDamage(f.atk, b.def), 'fire', `wall${f.wall}`, f);
    }
    for (const m of this.mines) {
      if (m.team === b.team || Math.hypot(m.x - b.x, m.y - b.y) > MINE_R + b.r * 0.8) continue;
      this.mines = this.mines.filter((o) => o !== m);
      this.events.push({ t: 'mineGone', id: m.id });
      this.explode(m.x, m.y, m.blast, m.push, m.atk, m.team, `mine${m.id}`, null, 0, 0);
      break;
    }
  }

  // ───────────── Collisions ─────────────

  private collide(a: Body, b: Body): void {
    const dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r;
    const d2 = dx * dx + dy * dy;
    if (d2 >= min * min) return;
    const d = Math.sqrt(d2) || 1e-6;
    const nx = d2 === 0 ? 1 : dx / d, ny = d2 === 0 ? 0 : dy / d;
    const ia = 1 / a.mass, ib = 1 / b.mass, sum = ia + ib;
    const overlap = min - d;
    a.x -= nx * overlap * (ia / sum); a.y -= ny * overlap * (ia / sum);
    b.x += nx * overlap * (ib / sum); b.y += ny * overlap * (ib / sum);
    a.nudged = b.nudged = true;
    const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (closing <= 0) return;
    const impulse = ((1 + this.tuning.bounce) * closing) / sum;
    const ka = this.knockOn(a, b), kb = this.knockOn(b, a);
    a.vx -= nx * impulse * ia * ka; a.vy -= ny * impulse * ia * ka;
    b.vx += nx * impulse * ib * kb; b.vy += ny * impulse * ib * kb;
    const x = a.x + nx * a.r, y = a.y + ny * a.r;
    this.events.push({ t: 'contact', a: a.id, b: b.id, o: -1, x, y, speed: closing });
    if (closing < MIN_HIT_SPEED) return;
    this.hurt(a, b, String(b.id));
    this.hurt(b, a, String(a.id));
  }

  /** Enemies hit by the launched unit fly farther; a crusader hardly slows down when hitting someone. */
  private knockOn(target: Body, by: Body): number {
    if (target.type !== 'unit' || by.type !== 'unit') return 1;
    if (target.id === this.actorId) return 1 - (UNITS[target.kind!].plow ?? 0);
    if (by.id !== this.actorId || target.team === by.team) return 1;
    return UNITS[by.kind!].knock * this.tuning.knock * (by.team === 0 ? 1 + this.perks.knock : 1);
  }

  /** Share of a ranged push that gets through to the target. */
  private exposed(b: Body): number {
    return 1 - ((b.kind && UNITS[b.kind].ward) || 0);
  }

  /** Only enemies lose HP when you ram. Friends are never hurt that way, though they can be knocked into the sea. */
  private hurt(target: Body, by: Body | null, key: string): void {
    const { action } = this;
    if (!action || target.type !== 'unit' || target.team === action.team) return;
    const actor: Body | undefined = this.bodies[action.id];
    if (!actor || by !== actor || !isStriker(UNITS[actor.kind!])) {
      const amount = actor ? bumpDamage(actor.atk) : Math.round(statsAt(target.kind!, target.level).hp * VENT.bump);
      this.damage(target, amount, 'bump', key, by ?? target);
      return;
    }
    const d = UNITS[actor.kind!];
    let atk = actor.atk;
    if (d.rage) atk *= 1 + d.rage * (1 - actor.hp / actor.maxHp);
    if (d.charge) atk *= Math.min(d.charge.max, d.charge.min + ((d.charge.max - d.charge.min) * action.slid) / d.charge.full);
    // It only counts as a backstab if the hit comes from behind the target
    const behind = Math.cos(Math.atan2(target.y - actor.y, target.x - actor.x) - target.facing) > 0.35;
    const crit = !!d.backstab && behind;
    if (crit) atk *= d.backstab!;
    const dealt = this.damage(target, strikeDamage(atk, target.def), 'strike', key, actor, crit);
    if (dealt > 0) action.landed = true;
    if (dealt > 0 && d.execute && !target.boss && target.hp <= target.maxHp * d.execute) this.damage(target, target.hp, 'death', key, actor);
    if (dealt > 0 && target.team === 0 && this.perks.thorns) this.damage(actor, Math.max(1, Math.round(dealt * this.perks.thorns)), 'thorns', `thorns${target.id}`, target);
  }

  /** Returns the HP actually lost. */
  private damage(target: Body, amount: number, source: DamageSource, key: string, from: Point, crit = false): number {
    const pair = `${target.id}:${source === 'death' ? 'death' : key}`;
    if (target.hp <= 0 || this.action?.struck.has(pair)) return 0;
    this.action?.struck.add(pair);
    const { guard = 0, ward = 0 } = UNITS[target.kind!];
    const front = Math.cos(Math.atan2(from.y - target.y, from.x - target.x) - target.facing) > 0.2;
    const shield = guard > 0 && front && (source === 'strike' || source === 'shot' || source === 'bump') ? guard : RANGED.includes(source) ? ward : 0;
    const guarded = shield > 0;
    if (guarded) amount = Math.max(1, Math.round(amount * (1 - shield)));
    if (target.team === 0 && this.perks.ward && source !== 'fall' && source !== 'death') amount = Math.max(1, Math.round(amount * (1 - this.perks.ward)));
    const dealt = Math.min(amount, target.hp);
    target.hp -= dealt;
    this.events.push({ t: 'damage', id: target.id, amount: dealt, x: target.x, y: target.y, source, crit, guarded });
    if (target.boss && !target.enraged && target.hp > 0 && target.hp <= target.maxHp / 2) {
      target.enraged = true;
      target.cooldown = Math.round(target.cooldown * RAGE_HASTE);
      this.events.push({ t: 'enrage', id: target.id });
    }
    if (target.team === 1) this.onFoeHurt(target, dealt);
    if (target.hp <= 0 && this.action && target.team !== this.action.team) this.action.kills++;
    return dealt;
  }

  /** After an enemy loses HP, settles our life steal and powder kegs. */
  private onFoeHurt(foe: Body, dealt: number): void {
    const { leech, burst } = this.perks, { action } = this;
    if (leech && action?.team === 0) {
      const me = this.bodies[action.id], got = Math.min(Math.round(dealt * leech), me.maxHp - me.hp);
      if (me.present && me.hp > 0 && got > 0) {
        me.hp += got;
        this.events.push({ t: 'heal', id: me.id, amount: got });
      }
    }
    if (burst && foe.hp <= 0) this.explode(foe.x, foe.y, BURST.r, BURST.push, foe.maxHp * burst, 0, `burst${foe.id}`, null, 0, 0);
  }

  private heal(b: Body, amount: number, key: string): void {
    const pair = `heal${b.id}:${key}`;
    if (b.hp <= 0 || b.hp >= b.maxHp || this.action!.struck.has(pair)) return;
    this.action!.struck.add(pair);
    const got = Math.min(Math.round(amount), b.maxHp - b.hp);
    b.hp += got;
    this.events.push({ t: 'heal', id: b.id, amount: got });
  }

  private collideObstacle(a: Body, index: number): void {
    const o = this.island.obstacles[index];
    const dx = o.x - a.x, dy = o.y - a.y, min = a.r + o.r;
    const d2 = dx * dx + dy * dy;
    if (d2 >= min * min) return;
    const d = Math.sqrt(d2) || 1e-6;
    const nx = d2 === 0 ? 1 : dx / d, ny = d2 === 0 ? 0 : dy / d;
    a.x -= nx * (min - d); a.y -= ny * (min - d);
    const closing = a.vx * nx + a.vy * ny;
    if (closing <= 0) return;
    // Bumpers throw you back faster than you came
    const k = o.kind === 'bumper' ? 1 + Math.max(1.25, 420 / closing) : 1 + this.tuning.bounce * 0.85;
    a.vx -= nx * closing * k; a.vy -= ny * closing * k;
    this.events.push({ t: 'contact', a: a.id, b: -1, o: index, x: a.x + nx * a.r, y: a.y + ny * a.r, speed: closing });
    if (closing >= MIN_HIT_SPEED) this.hurt(a, null, `o${index}`);
  }

  // ───────────── Projectiles ─────────────

  private stepShots(): void {
    this.shots = this.shots.filter((s) => {
      const move = Math.min(s.def.speed * DT, s.left);
      s.x += s.dx * move;
      s.y += s.dy * move;
      s.left -= move;
      return this.fly(s);
    });
  }

  /** Returns whether it keeps flying. */
  private fly(s: Shot): boolean {
    const { def } = s, actor = this.bodies[this.actorId], team = actor.team as Team;
    if (!def.lob) {
      const pad = def.through ? 9 : 3;
      let target: Body | undefined;
      for (const b of this.bodies) {
        if (!b.present || b === actor || Math.hypot(b.x - s.x, b.y - s.y) >= b.r + pad) continue;
        if (s.past.includes(b.id)) continue;
        // A healing light also stops at friends
        const wanted = b.type === 'unit' && (b.team !== team || !!def.heal);
        if (wanted && b.hp > 0) { target = b; break; }
        if (!def.through) { this.events.push({ t: 'blocked', shot: s }); return false; }
      }
      if (target) {
        this.shotHits(s, target, actor);
        if (s.past.length >= (def.pierce ?? 0)) return false;
        s.past.push(target.id);
      }
      if (!def.through && this.island.obstacles.some((o) => Math.hypot(o.x - s.x, o.y - s.y) < o.r)) {
        this.events.push({ t: 'blocked', shot: s });
        return false;
      }
    }
    if (s.left > 0) return true;
    if (def.blast) this.explode(s.x, s.y, def.blast, def.push, actor.atk, team, 'blast', s, s.dx, s.dy);
    if (def.effect === 'wall') this.raiseWall(s, actor);
    if (def.heal) this.shine(s, null, actor);
    return false;
  }

  private shotHits(s: Shot, b: Body, actor: Body): void {
    const { def } = s;
    s.hit = true;
    if (def.blast) { this.explode(s.x, s.y, def.blast, def.push, actor.atk, actor.team as Team, 'blast', s, s.dx, s.dy); return; }
    if (def.effect === 'wall') { s.x = b.x; s.y = b.y; this.raiseWall(s, actor); return; }
    if (def.heal) { s.x = b.x; s.y = b.y; this.shine(s, b, actor); return; }
    let atk = actor.atk * (def.ratio ?? 1);
    if (def.far) atk *= def.far.min + (def.far.max - def.far.min) * Math.min(1, (s.total - s.left) / def.far.full);
    this.damage(b, strikeDamage(atk, b.def), 'shot', `shot${s.id}`, { x: s.x - s.dx * 60, y: s.y - s.dy * 60 });
    if (this.action) this.action.landed = true;
    const push = (def.push * this.exposed(b)) / b.mass;
    b.vx += s.dx * push;
    b.vy += s.dy * push;
    if (def.effect === 'freeze') {
      b.frozen = true;
      b.wait += b.boss ? 12 : FREEZE_DELAY;
      this.events.push({ t: 'freeze', id: b.id });
    }
    if (def.effect === 'swap' && !b.boss && actor.present) {
      [actor.x, b.x] = [b.x, actor.x];
      [actor.y, b.y] = [b.y, actor.y];
      actor.vx = actor.vy = 0;
      b.vx = -s.dx * 520;
      b.vy = -s.dy * 520;
      actor.nudged = b.nudged = true;
      this.events.push({ t: 'swap', a: actor.id, b: b.id });
    }
  }

  /** A healing light bursts: full strength for the friend it hit, 40% for everyone close by. Enemies in it burn. */
  private shine(s: Shot, hit: Body | null, actor: Body): void {
    const { r } = s.def.heal!, team = actor.team as Team;
    this.events.push({ t: 'aura', x: s.x, y: s.y, r, kind: 'heal' });
    for (const o of this.units()) {
      if (o !== hit && Math.hypot(o.x - s.x, o.y - s.y) >= r + o.r) continue;
      s.hit = true;
      if (o.team === team) this.heal(o, actor.atk * (o === hit ? 1 : 0.4), 'light');
      else this.damage(o, strikeDamage(actor.atk * 0.5, o.def), 'fire', 'light', s);
    }
  }

  private explode(x: number, y: number, r: number, push: number, atk: number, team: Team | -1, key: string, shot: Shot | null, fx: number, fy: number): void {
    this.events.push({ t: 'explode', x, y, r });
    for (const b of this.bodies) {
      if (!b.present || b.id === this.actorId && b.team === team) continue;
      const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy);
      if (d >= r + b.r) continue;
      const near = 1 - d / (r + b.r);
      if (b.type === 'unit' && b.team !== team) {
        if (shot) shot.hit = true;
        const full = team === -1 ? statsAt(b.kind!, b.level).hp * VENT.share : strikeDamage(atk, b.def);
        this.damage(b, Math.max(1, Math.round(full * (near > 0.45 ? 1 : 0.6))), team === -1 ? 'vent' : 'blast', key, { x, y });
      }
      // A hit dead on the center has no direction, so push along the flight path
      const ux = d > 1 ? dx / d : fx, uy = d > 1 ? dy / d : fy;
      const v = (push * (0.35 + 0.65 * near) * (team === -1 ? 1 : this.exposed(b))) / b.mass;
      b.vx += ux * v;
      b.vy += uy * v;
    }
  }

  private raiseWall(s: Shot, actor: Body): void {
    const wall = this.nextId++, team = actor.team as Team;
    const flames: Flame[] = [];
    for (let i = 0; i < WALL_FLAMES; i++) {
      const off = (i - (WALL_FLAMES - 1) / 2) * WALL_GAP;
      const x = s.x - s.dy * off, y = s.y + s.dx * off;
      if (this.island.isLand(x, y)) flames.push({ id: this.nextId++, wall, x, y, r: FLAME_R, team, atk: actor.atk * (s.def.ratio ?? 1), turns: WALL_TURNS });
    }
    this.flames = [...this.flames, ...flames];
    this.events.push({ t: 'wall', flames });
    for (const b of this.units()) {
      for (const f of flames) {
        if (Math.hypot(f.x - b.x, f.y - b.y) >= f.r + b.r * 0.8) continue;
        if (b.team !== team) s.hit = true;
        this.damage(b, strikeDamage(f.atk, b.def), 'fire', `wall${wall}`, f);
      }
    }
  }

  // ───────────── Skills used on stopping ─────────────

  private onRest(b: Body): void {
    const d = UNITS[b.kind!], team = b.team as Team;
    if (d.spin) {
      this.events.push({ t: 'spin', id: b.id, x: b.x, y: b.y, r: d.spin.r });
      for (const o of this.bodies) {
        if (!o.present || o === b || o.team === team) continue;
        const dx = o.x - b.x, dy = o.y - b.y, dist = Math.hypot(dx, dy) || 1;
        if (dist > d.spin.r + o.r) continue;
        if (o.type === 'unit') this.damage(o, strikeDamage(b.atk * d.spin.ratio, o.def), 'spin', 'spin', b);
        o.vx += ((dx / dist) * d.spin.push) / o.mass;
        o.vy += ((dy / dist) * d.spin.push) / o.mass;
      }
    }
    if (d.rally) {
      this.events.push({ t: 'aura', x: b.x, y: b.y, r: d.rally.r, kind: 'rally' });
      for (const o of this.units(team)) if (o !== b && Math.hypot(o.x - b.x, o.y - b.y) < d.rally.r + o.r) o.wait = Math.max(0, o.wait - d.rally.cut);
    }
    if (d.raise) {
      const near = this.bodies
        .filter((g) => g.type === 'grave' && g.present)
        .map((g) => ({ g, d: Math.hypot(g.x - b.x, g.y - b.y) }))
        .filter((e) => e.d < d.raise!.r)
        .sort((p, q) => p.d - q.d)
        .slice(0, d.raise.count);
      for (const { g } of near) {
        g.present = false;
        const s = this.addUnit('skeleton', team, g.x, g.y, b.level + d.raise.level);
        s.level = b.level;
        s.wait = Math.round(s.cooldown * 0.6);
        s.nudged = true;
        this.events.push({ t: 'raise', id: s.id, graveId: g.id });
      }
    }
  }

  /** Once an action has come to rest, units without HP turn into gravestones and stay as obstacles. */
  endAction(): void {
    for (const b of [...this.bodies]) {
      if (b.type !== 'unit' || !b.present || b.hp > 0) continue;
      b.present = false;
      const grave = this.addProp('grave', b.x, b.y);
      this.events.push({ t: 'grave', id: b.id, graveId: grave.id, x: b.x, y: b.y });
    }
    this.flames = this.flames.map((f) => ({ ...f, turns: f.turns - 1 })).filter((f) => f.turns > 0);
    this.action = null;
  }
}
