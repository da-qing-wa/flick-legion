import type { Phrase } from '../i18n.ts';
/** The 27 kinds of the original game, in its own order. */
export type ClassicKind =
  | 'footman' | 'pike' | 'archer' | 'heavy' | 'mage' | 'shield' | 'longbow' | 'heavypike' | 'crossbow'
  | 'illusion' | 'swordsman' | 'wizard' | 'crusader' | 'crossbowcav' | 'priest' | 'mace' | 'repeater' | 'frost'
  | 'heavycav' | 'arbalest' | 'firewall' | 'tower' | 'monk' | 'berserker' | 'sniper' | 'swift' | 'viking';
/** Kinds added by the remake. */
export type NewKind = 'engineer' | 'wind' | 'lightcav' | 'assassin' | 'banner' | 'flail' | 'bomber' | 'musket' | 'thunder' | 'necro';
export type UnitKind = ClassicKind | NewKind | 'skeleton';

export type Family = 'melee' | 'cavalry' | 'ranged' | 'magic' | 'special';
export const FAMILY_NAME: Record<Family, Phrase> = { melee: 'Melee', cavalry: 'Cavalry', ranged: 'Ranged', magic: 'Mage', special: 'Special' };

export type ShotType = 'arrow' | 'bullet' | 'fireball' | 'bomb' | 'flare' | 'ice' | 'orb' | 'dark' | 'missile' | 'light' | 'comet';
export interface ShotDef {
  type: ShotType;
  range: number;
  speed: number;
  /** Blast radius; 0 hits a single target. */
  blast: number;
  /** Speed at which a hit pushes the target away (for a target of mass 1). */
  push: number;
  /** Magic: passes through obstacles and friends. */
  through?: boolean;
  /** Lobbed: flies over everything; strength decides where it lands. */
  lob?: boolean;
  /** Keeps shooting while sliding. */
  volley?: { count: number; gap: number };
  /** Share of the attack each shot carries; 1 if absent. */
  ratio?: number;
  /** How many enemies a shot goes through before it stops. */
  pierce?: number;
  /** Damage grows from `min` to `max` times over a flight of `full`. */
  far?: { min: number; max: number; full: number };
  /** Bursts into a light of radius `r`: friends heal, enemies take half damage. */
  heal?: { r: number };
  effect?: 'freeze' | 'swap' | 'wall';
}

export interface UnitDef {
  name: Phrase;
  trait: Phrase;
  family: Family;
  hp: number; atk: number; def: number;
  /** How long to wait between turns; smaller acts more often. */
  cooldown: number;
  /** Command points it takes up. */
  cost: number;
  mass: number; radius: number;
  /** How far a full-strength launch slides. */
  reach: number;
  /** Knockback multiplier when ramming an enemy. */
  knock: number;
  shot?: ShotDef;
  /** Share of the damage blocked from the front. */
  guard?: number;
  /** The most attack can grow as HP runs out, as a multiple. */
  rage?: number;
  /** How much momentum it keeps after hitting a unit, which allows chain hits. */
  plow?: number;
  /** Spins around when it stops. */
  spin?: { r: number; ratio: number; push: number };
  /** The farther it slides, the harder it hits. */
  charge?: { min: number; max: number; full: number };
  /** The recoil of the shot pushes it backward. */
  recoil?: boolean;
  /** Enemies left with this share of their HP or less fall at once. */
  execute?: number;
  /** Share of the damage and push of anything ranged that it shrugs off. */
  ward?: number;
  /** Share of the next wait that a hit saves. */
  quicken?: number;
  /** Share of the next wait that defeating someone saves. */
  frenzy?: number;
  /** Raises nearby gravestones when it stops. The skeletons are as strong as if they were `level` levels above their master. */
  raise?: { count: number; r: number; level: number };
  /** Damage multiplier when hitting from behind. */
  backstab?: number;
  /** Leaves a mine where it started. */
  mine?: { ratio: number; blast: number; push: number };
  /** Shortens the wait of nearby friends when it stops. */
  rally?: { r: number; cut: number };
  thunder?: { range: number; jumps: number; jump: number };
  gust?: { range: number; half: number; push: number };
}

/**
 * HP, attack, defense, wait and cost of the classic kinds are the level 0 numbers of the original game (2012 Chinese version, see docs/DESIGN.md).
 * How they slide and what their skills do in detail is our own design. The kinds added by the remake are placed on the same curve by their cost.
 */
export const UNITS: Record<UnitKind, UnitDef> = {
  footman: { name: 'Footman', family: 'melee', trait: 'Cheap and dependable, always the first to enlist', hp: 51, atk: 12, def: 4, cooldown: 50, cost: 3, mass: 1, radius: 25, reach: 600, knock: 1.2 },
  pike: { name: 'Pikeman', family: 'melee', trait: 'Huge knockback, great for shoving foes into the sea', hp: 37, atk: 18, def: 2, cooldown: 46, cost: 4, mass: 0.95, radius: 24, reach: 620, knock: 1.6 },
  archer: { name: 'Archer', family: 'ranged', trait: 'Shoots an arrow the way it slides, and acts often', hp: 32, atk: 10, def: 2, cooldown: 29, cost: 5, mass: 0.8, radius: 23, reach: 260, knock: 1, shot: { type: 'arrow', range: 760, speed: 1350, blast: 0, push: 220 } },
  heavy: { name: 'Heavy Footman', family: 'melee', trait: 'Heavy and tough. Short slide, hard hit', hp: 88, atk: 26, def: 9, cooldown: 70, cost: 6, mass: 2.6, radius: 30, reach: 330, knock: 1 },
  mage: { name: 'Magician', family: 'magic', trait: 'Fireballs pass through obstacles and explode on hit', hp: 30, atk: 31, def: 1, cooldown: 72, cost: 7, mass: 0.75, radius: 23, reach: 210, knock: 1, shot: { type: 'fireball', range: 420, speed: 560, blast: 78, push: 360, through: true } },
  shield: { name: 'Shieldman', family: 'melee', trait: 'Takes 35% less damage from the front', hp: 98, atk: 14, def: 12, cooldown: 55, cost: 8, mass: 2.4, radius: 29, reach: 400, knock: 1.2, guard: 0.35 },
  longbow: { name: 'Longbowman', family: 'ranged', trait: 'Heavy arrows that cross most of the map', hp: 53, atk: 17, def: 5, cooldown: 37, cost: 9, mass: 0.85, radius: 23, reach: 180, knock: 1, shot: { type: 'arrow', range: 1200, speed: 1750, blast: 0, push: 360 } },
  heavypike: { name: 'Heavy Pikeman', family: 'melee', trait: 'A pikeman in full armor: slow, but the shove is brutal', hp: 94, atk: 41, def: 9, cooldown: 65, cost: 10, mass: 1.9, radius: 28, reach: 380, knock: 1.3 },
  crossbow: { name: 'Crossbowman', family: 'ranged', trait: 'Shorter range than a bow, but the bolt hits harder and shoves', hp: 41, atk: 17, def: 4, cooldown: 28, cost: 12, mass: 0.9, radius: 23, reach: 260, knock: 1, shot: { type: 'arrow', range: 600, speed: 1600, blast: 0, push: 420, ratio: 1.2 } },
  illusion: { name: 'Illusionist', family: 'magic', trait: 'Swaps places with the enemy it hits, then shoves them away', hp: 41, atk: 67, def: 4, cooldown: 60, cost: 14, mass: 0.8, radius: 23, reach: 160, knock: 1, shot: { type: 'orb', range: 560, speed: 980, blast: 0, push: 0, through: true, effect: 'swap' } },
  swordsman: { name: 'Swordsman', family: 'melee', trait: 'Strong, sturdy and quick, with no weak spot', hp: 111, atk: 27, def: 12, cooldown: 48, cost: 16, mass: 1.35, radius: 26, reach: 640, knock: 1.2 },
  wizard: { name: 'Wizard', family: 'magic', trait: 'Magic arrows fly straight through everything: trees, rocks and a whole row of enemies', hp: 42, atk: 20, def: 5, cooldown: 44, cost: 18, mass: 0.8, radius: 23, reach: 240, knock: 1, shot: { type: 'missile', range: 900, speed: 900, blast: 0, push: 260, ratio: 1.25, through: true, pierce: 9 } },
  crusader: { name: 'Crusader', family: 'melee', trait: 'Doesn\'t slow on impact, so it can hit a whole row', hp: 134, atk: 26, def: 16, cooldown: 47, cost: 20, mass: 1.5, radius: 26, reach: 640, knock: 1.05, plow: 0.85 },
  crossbowcav: { name: 'Crossbow Rider', family: 'cavalry', trait: 'Gallops far and fires a bolt on the way', hp: 79, atk: 28, def: 13, cooldown: 39, cost: 22, mass: 1.4, radius: 27, reach: 740, knock: 1, shot: { type: 'arrow', range: 640, speed: 1600, blast: 0, push: 400, ratio: 1.35 } },
  priest: { name: 'Healer', family: 'magic', trait: 'Its light heals the first friend it meets and everyone close by, and burns enemies', hp: 48, atk: 56, def: 5, cooldown: 36, cost: 24, mass: 0.85, radius: 24, reach: 260, knock: 1, shot: { type: 'light', range: 520, speed: 760, blast: 0, push: 0, through: true, heal: { r: 105 } } },
  mace: { name: 'Maceman', family: 'melee', trait: 'Slow, but one swing flattens almost anyone', hp: 165, atk: 51, def: 19, cooldown: 75, cost: 26, mass: 2.5, radius: 29, reach: 380, knock: 1.35 },
  repeater: { name: 'Repeater', family: 'ranged', trait: 'Fires three quick bolts and reloads faster than anyone', hp: 60, atk: 23, def: 7, cooldown: 23, cost: 28, mass: 0.9, radius: 23, reach: 260, knock: 1, shot: { type: 'arrow', range: 560, speed: 1450, blast: 0, push: 80, ratio: 0.8, volley: { count: 3, gap: 0.1 } } },
  frost: { name: 'Frost Mage', family: 'magic', trait: 'Freezes enemies: they act much later and slide farther', hp: 71, atk: 95, def: 9, cooldown: 80, cost: 30, mass: 0.85, radius: 23, reach: 220, knock: 1, shot: { type: 'ice', range: 700, speed: 900, blast: 0, push: 110, through: true, effect: 'freeze' } },
  heavycav: { name: 'Armored Rider', family: 'cavalry', trait: 'The longer the charge, the harder the hit', hp: 195, atk: 48, def: 23, cooldown: 90, cost: 33, mass: 2.7, radius: 31, reach: 780, knock: 1.15, charge: { min: 0.8, max: 1.9, full: 460 } },
  arbalest: { name: 'Arbalest', family: 'ranged', trait: 'Bolts punch through two enemies and hit a third', hp: 63, atk: 36, def: 6, cooldown: 36, cost: 36, mass: 0.95, radius: 23, reach: 240, knock: 1, shot: { type: 'arrow', range: 860, speed: 2000, blast: 0, push: 480, pierce: 2 } },
  firewall: { name: 'Fire Priest', family: 'magic', trait: 'Raises a wall of fire that burns everyone who crosses it, friends too', hp: 101, atk: 33, def: 14, cooldown: 64, cost: 39, mass: 0.95, radius: 24, reach: 220, knock: 1, shot: { type: 'flare', range: 560, speed: 1100, blast: 0, push: 0, ratio: 1.15, through: true, effect: 'wall' } },
  tower: { name: 'Tower Guard', family: 'melee', trait: 'The most HP and armor of all, and nearly impossible to move', hp: 247, atk: 39, def: 36, cooldown: 60, cost: 42, mass: 4, radius: 32, reach: 330, knock: 1 },
  monk: { name: 'Monk', family: 'melee', trait: 'Death blow: enemies left with two thirds of their HP or less fall at once, and he acts again sooner', hp: 101, atk: 35, def: 17, cooldown: 72, cost: 45, mass: 1.2, radius: 24, reach: 760, knock: 1.3, execute: 2 / 3, frenzy: 0.5 },
  berserker: { name: 'Berserker', family: 'melee', trait: 'Hits harder as HP drops, up to double', hp: 219, atk: 44, def: 29, cooldown: 57, cost: 48, mass: 1.8, radius: 27, reach: 720, knock: 1.3, rage: 1 },
  sniper: { name: 'Sniper', family: 'ranged', trait: 'Reaches across the whole map, and hits harder the farther away the target is', hp: 79, atk: 36, def: 4, cooldown: 48, cost: 51, mass: 0.9, radius: 23, reach: 190, knock: 1, shot: { type: 'arrow', range: 1900, speed: 2700, blast: 0, push: 450, far: { min: 1.3, max: 3.5, full: 900 } } },
  swift: { name: 'Swift Mage', family: 'magic', trait: 'Casts faster than any mage, and a hit makes the next wait 40% shorter', hp: 116, atk: 53, def: 22, cooldown: 40, cost: 55, mass: 1, radius: 23, reach: 300, knock: 1, quicken: 0.4, shot: { type: 'comet', range: 620, speed: 1700, blast: 0, push: 180, through: true } },
  viking: { name: 'Viking', family: 'melee', trait: 'Arrows, bombs and magic do 75% less to him', hp: 170, atk: 48, def: 17, cooldown: 61, cost: 59, mass: 2.3, radius: 28, reach: 680, knock: 1.4, ward: 0.75 },

  engineer: { name: 'Sapper', family: 'special', trait: 'Plants a mine where it starts', hp: 116, atk: 21, def: 9, cooldown: 52, cost: 11, mass: 1.15, radius: 25, reach: 500, knock: 1.1, mine: { ratio: 2.5, blast: 95, push: 460 } },
  wind: { name: 'Wind Mage', family: 'magic', trait: 'The gale barely hurts, but can blow a crowd into the sea', hp: 46, atk: 18, def: 5, cooldown: 56, cost: 15, mass: 0.8, radius: 23, reach: 220, knock: 1, gust: { range: 380, half: 0.5, push: 1200 } },
  lightcav: { name: 'Light Rider', family: 'cavalry', trait: 'Slides the farthest and acts often', hp: 114, atk: 31, def: 10, cooldown: 38, cost: 19, mass: 1.4, radius: 28, reach: 860, knock: 1.1 },
  assassin: { name: 'Assassin', family: 'special', trait: 'Double damage when hitting from behind', hp: 115, atk: 46, def: 8, cooldown: 38, cost: 23, mass: 1, radius: 22, reach: 700, knock: 1, backstab: 2 },
  banner: { name: 'Bannerman', family: 'special', trait: 'Inspires nearby allies on stopping, so they act sooner', hp: 128, atk: 28, def: 15, cooldown: 50, cost: 25, mass: 1.5, radius: 25, reach: 520, knock: 1.1, rally: { r: 230, cut: 16 } },
  flail: { name: 'Flailer', family: 'melee', trait: 'Swings a full circle on stopping, knocking back everyone near', hp: 146, atk: 34, def: 18, cooldown: 62, cost: 29, mass: 1.9, radius: 27, reach: 480, knock: 1.1, spin: { r: 112, ratio: 0.55, push: 330 } },
  bomber: { name: 'Bomber', family: 'ranged', trait: 'Lobs bombs over anything. Pull farther to throw farther', hp: 76, atk: 38, def: 8, cooldown: 60, cost: 31, mass: 0.95, radius: 24, reach: 130, knock: 1, shot: { type: 'bomb', range: 640, speed: 620, blast: 100, push: 430, through: true, lob: true } },
  musket: { name: 'Musketeer', family: 'ranged', trait: 'Massive damage, but the recoil shoves it backward', hp: 74, atk: 88, def: 7, cooldown: 62, cost: 37, mass: 0.9, radius: 23, reach: 230, knock: 1, recoil: true, shot: { type: 'bullet', range: 860, speed: 2600, blast: 0, push: 480 } },
  thunder: { name: 'Storm Mage', family: 'magic', trait: 'Lightning leaps between nearby enemies', hp: 82, atk: 64, def: 10, cooldown: 64, cost: 40, mass: 0.85, radius: 23, reach: 220, knock: 1, thunder: { range: 520, jumps: 3, jump: 250 } },
  necro: { name: 'Necromancer', family: 'special', trait: 'Turns nearby graves into skeletons when it stops', hp: 112, atk: 48, def: 14, cooldown: 62, cost: 53, mass: 0.95, radius: 24, reach: 340, knock: 1, raise: { count: 2, r: 300, level: 16 }, shot: { type: 'dark', range: 520, speed: 760, blast: 0, push: 120, through: true } },

  skeleton: { name: 'Skeleton', family: 'special', trait: 'A small fry that crawled out of a grave', hp: 26, atk: 11, def: 1, cooldown: 44, cost: 2, mass: 0.7, radius: 22, reach: 520, knock: 1 },
};

/** The 37 kinds a player can collect, in unlock order: the cheaper, the sooner. */
export const ROSTER: UnitKind[] = (Object.keys(UNITS) as UnitKind[]).filter((k) => k !== 'skeleton').sort((a, b) => UNITS[a].cost - UNITS[b].cost);
/** The remake's own additions; all the others come from the original. */
export const NEW_KINDS: UnitKind[] = ['engineer', 'wind', 'lightcav', 'assassin', 'banner', 'flail', 'bomber', 'musket', 'thunder', 'necro'];

export const MAX_LEVEL = 15;

export interface Stats { hp: number; atk: number; def: number; cooldown: number; cost: number }

/** The original's growth per level: HP +5%, attack and defense +10%, wait down by about half a point, cost up by half a point. */
export function statsAt(kind: UnitKind, level: number): Stats {
  const d = UNITS[kind];
  return {
    hp: Math.round(d.hp * (1 + 0.05 * level)),
    atk: Math.round(d.atk * (1 + 0.1 * level)),
    def: Math.round(d.def * (1 + 0.1 * level)),
    // Enemies deep in the dungeon go past the level cap; the wait is halved at most
    cooldown: Math.round(d.cooldown * Math.max(0.5, 1 - 0.006 * level)),
    cost: d.cost + Math.floor(level / 2),
  };
}

/** Kinds that deal damage by ramming. Ranged units and mages only nudge. */
export const isStriker = (d: UnitDef) => !d.shot && !d.thunder && !d.gust;
