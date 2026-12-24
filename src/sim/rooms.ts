import type { Phrase } from '../i18n.ts';
import { pts, smooth, type MapDef, type ObstacleKind, type Point, type ThemeId } from './island.ts';
import { base, both, patches, twin } from './maps.ts';
import { makeRng } from './rng.ts';

/** The dungeon changes theme every 10 floors and starts over after four. The same rooms get different hazards in each theme. */
export interface Tier { id: ThemeId; name: Phrase; rule: Phrase }
export const TIERS: Tier[] = [
  { id: 'cell', name: 'Stone Cells', rule: 'Beyond the edge is a bottomless pit. Fall and you\'re out. Pillars work as railings.' },
  { id: 'icecave', name: 'Ice Cave', rule: 'The floor is slick and pale ice even slicker. Go easy on the power.' },
  { id: 'forge', name: 'Furnace', rule: 'Vents erupt every few turns. Watch the countdown and stand clear.' },
  { id: 'crypt', name: 'Crypt', rule: 'Graves everywhere, and necromancers can wake them.' },
];
/** What the railing looks like in each theme. */
const RAIL: ObstacleKind[] = ['pillar', 'crystal', 'rock', 'pillar'];

interface Room {
  name: Phrase;
  lands: Point[][]; holes?: Point[][]; bridges?: MapDef['bridges'];
  obstacles: MapDef['obstacles'];
  /** Places where a hazard can go. */
  spots: Point[];
  homes: [Point, Point];
}
const flipX = (p: Point): Point => ({ x: 1720 - p.x, y: p.y });
const oval = (x: number, y: number, rx: number, ry: number) => smooth(Array.from({ length: 12 }, (_, i) => ({ x: x + Math.cos((i / 12) * Math.PI * 2) * rx, y: y + Math.sin((i / 12) * Math.PI * 2) * ry })));
const pit = (x: number, y: number, half: number) => pts([x - half, y - half], [x + half, y - half], [x + half, y + half], [x - half, y + half]);
/** A row of pillars, one on each side. */
const rail = (xs: number[], y: number) => xs.flatMap((x) => both('pillar', x, y, 30));
const homes = (x: number): [Point, Point] => [{ x, y: 570 }, { x: 1720 - x, y: 570 }];

export const ROOMS: Room[] = [
  {
    name: 'Long Hall',
    lands: [pts([300, 160], [1420, 160], [1540, 280], [1540, 860], [1420, 980], [300, 980], [180, 860], [180, 280])],
    obstacles: [...rail([340, 422, 504, 586], 196), ...rail([340, 422, 504, 586], 944), ...both('torch', 262, 268, 28), ...both('torch', 262, 872, 28), { kind: 'pillar', x: 860, y: 360, r: 32 }, { kind: 'pillar', x: 860, y: 780, r: 32 }],
    spots: [...twin(660, 420), ...twin(660, 720), ...twin(740, 570), { x: 860, y: 570 }],
    homes: homes(400),
  },
  {
    name: 'Crossroads',
    lands: [pts([640, 110], [1080, 110], [1080, 330], [1580, 330], [1580, 810], [1080, 810], [1080, 1030], [640, 1030], [640, 810], [140, 810], [140, 330], [640, 330])],
    obstacles: [...both('torch', 590, 376, 28), ...both('torch', 590, 764, 28), ...both('pillar', 690, 160, 30), ...both('pillar', 690, 980, 30), { kind: 'bumper', x: 860, y: 230, r: 34 }, { kind: 'bumper', x: 860, y: 910, r: 34 }],
    spots: [...twin(730, 440), ...twin(730, 700), { x: 860, y: 570 }, { x: 860, y: 380 }, { x: 860, y: 760 }],
    homes: homes(340),
  },
  {
    name: 'Broken Bridges',
    lands: (() => {
      const left = pts([130, 210], [550, 210], [590, 250], [590, 890], [550, 930], [130, 930], [90, 890], [90, 250]);
      return [left, pts([790, 290], [930, 290], [990, 350], [990, 790], [930, 850], [790, 850], [730, 790], [730, 350]), left.map(flipX).reverse()];
    })(),
    bridges: [390, 630].flatMap((y) => [{ x: 575, y, w: 175, h: 120 }, { x: 970, y, w: 175, h: 120 }]),
    obstacles: [...rail([170, 252, 334, 416], 246), ...rail([170, 252, 334, 416], 894), ...both('torch', 545, 570, 28), { kind: 'pillar', x: 860, y: 570, r: 34 }],
    spots: [...twin(480, 330), ...twin(480, 810), { x: 860, y: 400 }, { x: 860, y: 740 }],
    homes: homes(320),
  },
  {
    name: 'Round Arena',
    lands: [oval(860, 570, 690, 460)],
    holes: [oval(860, 570, 130, 105)],
    obstacles: [...both('torch', 430, 290, 28), ...both('torch', 430, 850, 28), ...both('pillar', 660, 190, 30), ...both('pillar', 660, 950, 30), { kind: 'pillar', x: 860, y: 160, r: 30 }, { kind: 'pillar', x: 860, y: 980, r: 30 }],
    spots: [...twin(650, 400), ...twin(650, 740), { x: 860, y: 330 }, { x: 860, y: 810 }],
    homes: homes(400),
  },
  {
    name: 'Cell Block',
    lands: [pts([120, 140], [1600, 140], [1600, 1000], [120, 1000])],
    obstacles: [178, 254, 330, 810, 886, 962].flatMap((y) => both('pillar', 630, y, 30)).concat([494, 570, 646].map((y) => ({ kind: 'pillar', x: 860, y, r: 30 })), both('torch', 172, 196, 28), both('torch', 172, 944, 28), [{ kind: 'bumper', x: 860, y: 260, r: 34 }, { kind: 'bumper', x: 860, y: 880, r: 34 }]),
    spots: [...twin(720, 420), ...twin(720, 720), ...twin(560, 430), ...twin(560, 710)],
    homes: homes(360),
  },
  {
    name: 'Pit Hall',
    lands: [pts([220, 120], [1500, 120], [1590, 210], [1590, 930], [1500, 1020], [220, 1020], [130, 930], [130, 210])],
    holes: [pit(610, 330, 62), pit(610, 810, 62), pit(1110, 330, 62), pit(1110, 810, 62), pit(860, 570, 74)],
    obstacles: [...both('torch', 230, 226, 28), ...both('torch', 230, 914, 28), ...both('pillar', 470, 160, 30), ...both('pillar', 470, 980, 30), { kind: 'pillar', x: 860, y: 260, r: 32 }, { kind: 'pillar', x: 860, y: 880, r: 32 }],
    spots: [...twin(610, 570), ...twin(760, 400), ...twin(760, 740)],
    homes: homes(350),
  },
];

/** Boss floors use the round arena, the others a random room. */
export const ARENA = 3;

/** Which rooms the floors between two bosses use, without repeats within the stretch. */
export function roomOrder(seed: number): number[] {
  const rng = makeRng(seed);
  return ROOMS.map((_, i) => ({ i, k: rng() })).filter(({ i }) => i !== ARENA).sort((a, b) => a.k - b.k).map(({ i }) => i);
}

/** Fits a room with the hazards of a theme. The same seed always builds the same room. */
export function furnish(tier: number, room: number, seed: number): MapDef {
  const rng = makeRng(seed), r = ROOMS[room], t = TIERS[tier];
  const spots = r.spots.map((p) => ({ p, k: rng() })).sort((a, b) => a.k - b.k).map(({ p }) => p);
  const nudge = (p: Point): Point => ({ x: p.x + (rng() - 0.5) * 30, y: p.y + (rng() - 0.5) * 30 });
  const map: MapDef = {
    ...base, id: t.id, name: t.name, room: r.name, rule: t.rule, liquid: 'void',
    lands: r.lands, holes: r.holes ?? [], bridges: r.bridges ?? [], homes: r.homes,
    obstacles: r.obstacles.map((o) => (o.kind === 'pillar' ? { ...o, kind: RAIL[tier] } : o)),
  };
  if (t.id === 'cell') map.crates = spots.slice(0, 2 + Math.floor(rng() * 2)).map(nudge);
  if (t.id === 'icecave') {
    map.friction = 0.74;
    // Ice is laid out symmetrically, equally awkward for both sides
    map.patches = twinned(spots).slice(0, 2).flatMap((p) => (p.x === 860 ? [{ kind: 'ice' as const, x: 860, y: p.y, r: 95 }] : patches('ice', p.x, p.y, 100)));
  }
  if (t.id === 'forge') {
    map.liquid = 'lava';
    map.vents = spots.slice(0, 4).map((p) => ({ ...p }));
  }
  if (t.id === 'crypt') map.graves = [...spots.slice(0, 5).map(nudge), ...twin(500, 470), ...twin(500, 670)];
  return map;
}
/** Of each left-right pair of places, keeps only the left one. */
const twinned = (spots: Point[]) => spots.filter((p) => p.x <= 860);
