import { CAPS, MAX_CAP, MAX_UNITS, PER_REGION, START_CAP, STAGES, capPrice, nextCap, stageAt, unlockOf, upgradePrice, type Medal, type Stage } from './campaign.ts';
import { renamed, repairRun, type Run } from './dungeon.ts';
import { MAX_LEVEL, ROSTER, statsAt, type UnitKind } from './units.ts';

export interface Progress {
  v: 2;
  gold: number;
  /** The command limit: how much the squad may cost in total. */
  cap: number;
  /** A kind listed here has been recruited. */
  levels: Partial<Record<UnitKind, number>>;
  army: UnitKind[];
  /** Best medal earned on each stage; 0 means not cleared yet. */
  medals: number[];
  /** Survival Dungeon: the deepest floor cleared, and the unfinished run if there is one. */
  dungeon: { best: number; run: Run | null };
}

export const freshProgress = (): Progress => ({
  v: 2, gold: 0, cap: START_CAP, levels: { footman: 0, pike: 0, archer: 0 }, army: ['pike', 'footman', 'footman', 'archer'], medals: Array(STAGES).fill(0), dungeon: { best: 0, run: null },
});

/** A save may come from an older version or be damaged, so check every field and fall back to the starting value. */
export function repair(raw: unknown): Progress {
  const p = freshProgress();
  if (typeof raw !== 'object' || raw === null) return p;
  const r = raw as Partial<Omit<Progress, 'v'>> & { v?: number };
  const whole = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : or);
  p.gold = whole(r.gold, 0, 1e9, p.gold);
  // Version 1 raised the command limit in steps of 4, so carry over the number of steps
  const cap = r.v === 1 && typeof r.cap === 'number' ? CAPS[whole((r.cap - START_CAP) / 4, 0, CAPS.length - 1, 0)] : r.cap;
  p.cap = whole(cap, START_CAP, MAX_CAP, p.cap);
  if (typeof r.levels === 'object' && r.levels) for (const [old, l] of Object.entries(r.levels)) if (ROSTER.includes(renamed(old))) p.levels[renamed(old)] = whole(l, 0, MAX_LEVEL, 0);
  if (Array.isArray(r.medals)) p.medals = p.medals.map((_, i) => whole(r.medals![i], 0, 4, 0));
  if (typeof r.dungeon === 'object' && r.dungeon) p.dungeon = { best: whole(r.dungeon.best, 0, 9999, 0), run: repairRun(r.dungeon.run) };
  if (Array.isArray(r.army)) {
    // Costs have changed since version 1, so leave out whoever no longer fits under the limit
    let left = p.cap;
    const army = r.army.map(renamed).filter((k) => p.levels[k] !== undefined && costOf(p, k) <= left && (left -= costOf(p, k), true)).slice(0, MAX_UNITS);
    if (army.length) p.army = army;
  }
  return p;
}

export const costOf = (p: Progress, kind: UnitKind) => statsAt(kind, p.levels[kind] ?? 0).cost;
export const armyCost = (p: Progress) => p.army.reduce((s, k) => s + costOf(p, k), 0);

export const isOpen = (p: Progress, index: number) => index === 0 || (index < STAGES && p.medals[index - 1] > 0);
export const regionOpen = (p: Progress, region: number) => isOpen(p, region * PER_REGION);
/** The first stage not cleared yet. Stays on the last one once everything is done. */
export const frontier = (p: Progress) => { const i = p.medals.indexOf(0); return i < 0 ? STAGES - 1 : i; };

export const recruitable = (p: Progress, kind: UnitKind) => p.levels[kind] === undefined && (unlockOf(kind).stage === 0 || p.medals[unlockOf(kind).stage - 1] > 0);

function pay(p: Progress, price: number): boolean {
  if (p.gold < price) return false;
  p.gold -= price;
  return true;
}
export function recruit(p: Progress, kind: UnitKind): boolean {
  if (!recruitable(p, kind) || !pay(p, unlockOf(kind).price)) return false;
  p.levels[kind] = 0;
  return true;
}
export function upgrade(p: Progress, kind: UnitKind): boolean {
  const l = p.levels[kind];
  if (l === undefined || l >= MAX_LEVEL || !pay(p, upgradePrice(kind, l))) return false;
  p.levels[kind] = l + 1;
  return true;
}
export function raiseCap(p: Progress): boolean {
  if (p.cap >= MAX_CAP || !pay(p, capPrice(p.cap))) return false;
  p.cap = nextCap(p.cap);
  return true;
}

export interface Payout { kills: number; clear: number; medal: number; total: number; newlyRecruitable: UnitKind[]; newRegion: number | null }

/** Settles a battle. A loss still pays for kills; clearing a stage again pays 40% of the prize. */
export function settle(p: Progress, stage: Stage, medal: Medal, killGold: number): Payout {
  const before = p.medals[stage.index];
  const canBefore = new Set(ROSTER.filter((k) => recruitable(p, k)));
  const clear = medal === 0 ? 0 : before === 0 ? stage.reward : Math.round(stage.reward * 0.4);
  const bonus = [0, 0, 0, 0.1, 0.25];
  const medalGold = medal > before ? Math.round(stage.reward * (bonus[medal] - bonus[before])) : 0;
  if (medal > before) p.medals[stage.index] = medal;
  const total = killGold + clear + medalGold;
  p.gold += total;
  const next = stage.region + 1;
  return {
    kills: killGold, clear, medal: medalGold, total,
    newlyRecruitable: ROSTER.filter((k) => recruitable(p, k) && !canBefore.has(k)),
    newRegion: stage.boss && before === 0 && medal > 0 && next * PER_REGION < STAGES ? next : null,
  };
}

const stages = new Map<number, Stage>();
/** Replaying a stage reuses the same object, so its map does not have to be painted again. */
export function cachedStage(index: number): Stage {
  let s = stages.get(index);
  if (!s) stages.set(index, (s = stageAt(index)));
  return s;
}
