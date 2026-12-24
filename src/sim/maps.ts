import { MAP_W, pts, smooth, type MapDef, type Obstacle, type ObstacleKind, type Patch, type Point } from './island.ts';
import { makeRng } from './rng.ts';

const flip = (p: Point): Point => ({ x: MAP_W - p.x, y: p.y });
/** Only the left half is written down (top center to bottom center, counterclockwise). The right half is its mirror image, so both sides get exactly the same terrain. */
const mirrored = (left: Point[]): Point[] => [...left, ...left.slice(1, -1).reverse().map(flip)];
const blob = (...xy: [number, number][]) => smooth(mirrored(pts(...xy)));
export const pool = (x: number, y: number, rx: number, ry = rx, wobble = 0.1): Point[] => {
  const rng = makeRng(Math.round(x * 31 + y));
  return smooth(Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2, k = 1 + (rng() - 0.5) * 2 * wobble;
    return { x: x + Math.cos(a) * rx * k, y: y + Math.sin(a) * ry * k };
  }));
};
const pools = (x: number, y: number, rx: number, ry = rx): Point[][] => {
  const left = pool(x, y, rx, ry);
  return [left, left.map(flip).reverse()];
};
export const both = (kind: ObstacleKind, x: number, y: number, r: number): Obstacle[] => [{ kind, x, y, r }, { kind, x: MAP_W - x, y, r }];
export const twin = (x: number, y: number): Point[] => [{ x, y }, { x: MAP_W - x, y }];
export const patches = (kind: Patch['kind'], x: number, y: number, r: number): Patch[] => [{ kind, x, y, r }, { kind, x: MAP_W - x, y, r }];

export const base = { holes: [], bridges: [], crates: [], graves: [], patches: [], vents: [], friction: 1, liquid: 'water' as const };

export const MAPS: MapDef[] = [
  {
    ...base, id: 'meadow', name: 'Green Meadow', rule: 'Knock enemies into the water and they\'re out, no matter how much HP is left.',
    lands: [blob([860, 120], [560, 90], [270, 130], [105, 310], [85, 570], [115, 850], [290, 1020], [580, 1055], [860, 1030])],
    obstacles: [...both('tree', 560, 230, 34), ...both('tree', 250, 900, 34), ...both('rock', 640, 850, 38), { kind: 'stump', x: 860, y: 570, r: 32 }],
    crates: twin(700, 420),
    homes: [{ x: 390, y: 570 }, { x: 1330, y: 570 }],
  },
  {
    ...base, id: 'beach', name: 'Heart Island', rule: 'There\'s a pond in the middle. Don\'t slide into it.',
    lands: [blob([860, 300], [690, 165], [470, 95], [230, 150], [95, 350], [130, 600], [320, 810], [580, 965], [860, 1065])],
    holes: [pool(860, 610, 92, 86)],
    obstacles: [...both('tree', 300, 260, 34), ...both('pine', 520, 800, 33), ...both('rock', 640, 320, 38), { kind: 'stump', x: 860, y: 880, r: 32 }],
    crates: [...twin(690, 610), { x: 860, y: 440 }],
    homes: [{ x: 400, y: 480 }, { x: 1320, y: 480 }],
  },
  {
    ...base, id: 'wharf', name: 'Bridge Crossing', rule: 'Only bridges join the two shores, and they\'re easy to be knocked off.',
    lands: (() => {
      const left = smooth(pts([690, 130], [400, 85], [150, 190], [85, 480], [95, 780], [240, 1010], [560, 1065], [735, 960], [700, 760], [745, 570], [705, 360]));
      return [left, left.map(flip).reverse()];
    })(),
    bridges: [{ x: 640, y: 215, w: 440, h: 120 }, { x: 660, y: 510, w: 400, h: 120 }, { x: 640, y: 815, w: 440, h: 120 }],
    obstacles: [...both('tree', 300, 240, 34), ...both('pine', 220, 880, 33), ...both('stump', 580, 410, 32), ...both('rock', 560, 720, 36)],
    crates: [{ x: 860, y: 275 }, { x: 860, y: 570 }, { x: 860, y: 875 }],
    homes: [{ x: 370, y: 570 }, { x: 1350, y: 570 }],
  },
  {
    ...base, id: 'plaza', name: 'Stone Plaza', rule: 'Red and white bumpers fling you off even faster.',
    lands: [pts([190, 100], [1530, 100], [1640, 210], [1640, 930], [1530, 1040], [190, 1040], [80, 930], [80, 210])],
    holes: [pool(860, 570, 98, 98, 0)],
    obstacles: [{ kind: 'bumper', x: 860, y: 270, r: 34 }, { kind: 'bumper', x: 860, y: 870, r: 34 }, ...both('bumper', 640, 570, 34), ...both('pillar', 520, 260, 34), ...both('pillar', 520, 880, 34)],
    crates: [...twin(690, 330), ...twin(690, 810)],
    homes: [{ x: 370, y: 570 }, { x: 1350, y: 570 }],
  },
  {
    ...base, id: 'lakes', name: 'Lakelands', rule: 'Ponds everywhere: more chances to dunk enemies, and more ways to fall in.',
    lands: [blob([860, 85], [540, 110], [260, 80], [90, 270], [115, 560], [80, 860], [280, 1050], [560, 1025], [860, 1060])],
    holes: [pool(860, 290, 105, 80), pool(860, 850, 105, 80), ...pools(615, 570, 78, 92), ...pools(330, 190, 62, 48), ...pools(330, 950, 62, 48)],
    obstacles: [{ kind: 'tree', x: 860, y: 570, r: 34 }, ...both('pine', 610, 260, 33), ...both('rock', 610, 880, 36)],
    crates: twin(735, 430),
    homes: [{ x: 350, y: 570 }, { x: 1370, y: 570 }],
  },
  {
    ...base, id: 'snow', name: 'Frost Fields', rule: 'Snow is slippery and pale blue ice even more so. Go easy on the power.', friction: 0.68,
    lands: [blob([860, 90], [620, 130], [350, 80], [120, 220], [75, 500], [140, 720], [90, 920], [340, 1060], [640, 1010], [860, 1055])],
    holes: [pool(860, 585, 74, 62)],
    patches: [...patches('ice', 560, 330, 120), ...patches('ice', 600, 830, 130), { kind: 'ice', x: 860, y: 260, r: 105 }],
    obstacles: [...both('snowpine', 300, 200, 33), ...both('snowpine', 420, 950, 33), ...both('crystal', 690, 560, 32), ...both('rock', 720, 960, 34), { kind: 'snowpine', x: 860, y: 780, r: 33 }],
    crates: twin(700, 190),
    homes: [{ x: 370, y: 570 }, { x: 1350, y: 570 }],
  },
  {
    ...base, id: 'swamp', name: 'Misty Swamp', rule: 'Dark mud stops sliders short. Avoid it, or use it as a brake.', friction: 1.15,
    lands: [blob([860, 120], [600, 85], [330, 130], [110, 260], [130, 520], [80, 780], [260, 1010], [540, 1050], [860, 1010])],
    holes: [...pools(640, 330, 68, 56), ...pools(660, 850, 72, 56)],
    patches: [{ kind: 'mud', x: 860, y: 570, r: 135 }, ...patches('mud', 540, 600, 90), ...patches('mud', 380, 260, 85)],
    obstacles: [...both('deadtree', 520, 220, 28), ...both('deadtree', 300, 880, 28), ...both('stump', 720, 580, 30), { kind: 'deadtree', x: 860, y: 300, r: 28 }, { kind: 'rock', x: 860, y: 860, r: 38 }],
    crates: twin(760, 440),
    homes: [{ x: 350, y: 570 }, { x: 1370, y: 570 }],
  },
  {
    ...base, id: 'graveyard', name: 'Silent Graveyard', rule: 'Gravestones can be pushed and block arrows. Necromancers can wake them.',
    lands: [blob([860, 95], [580, 120], [300, 85], [100, 240], [90, 570], [100, 900], [300, 1055], [580, 1020], [860, 1050])],
    holes: [...pools(700, 230, 60, 48), ...pools(700, 910, 60, 48)],
    obstacles: [{ kind: 'pillar', x: 860, y: 400, r: 34 }, { kind: 'pillar', x: 860, y: 740, r: 34 }, ...both('deadtree', 480, 210, 28), ...both('deadtree', 240, 950, 28)],
    graves: [{ x: 860, y: 570 }, ...twin(730, 480), ...twin(730, 660), ...twin(600, 390), ...twin(600, 760), ...twin(860 - 140, 570)],
    homes: [{ x: 350, y: 570 }, { x: 1370, y: 570 }],
  },
  {
    ...base, id: 'volcano', name: 'Red Volcano', rule: 'Smoking vents erupt every few turns and blast everyone. Watch the countdown.', liquid: 'lava',
    lands: [blob([860, 110], [620, 80], [340, 125], [100, 250], [130, 480], [75, 700], [170, 940], [420, 1060], [660, 1010], [860, 1045])],
    holes: [pool(860, 570, 100, 84), ...pools(400, 210, 56, 44), ...pools(470, 940, 60, 46)],
    vents: [{ x: 640, y: 420 }, { x: 1080, y: 720 }, { x: 860, y: 290 }, { x: 1080, y: 420 }, { x: 640, y: 720 }, { x: 860, y: 860 }],
    obstacles: [...both('rock', 660, 200, 38), ...both('crystal', 600, 570, 30), ...both('rock', 260, 830, 36), ...both('deadtree', 720, 940, 28)],
    crates: twin(740, 400),
    homes: [{ x: 340, y: 570 }, { x: 1380, y: 570 }],
  },
  {
    ...base, id: 'castle', name: 'King\'s Castle', rule: 'Bumpers, mud and vents all at once. The king waits before his throne.', liquid: 'lava',
    lands: [pts([300, 90], [700, 90], [700, 150], [1020, 150], [1020, 90], [1420, 90], [1420, 170], [1640, 170], [1640, 970], [1420, 970], [1420, 1050], [1020, 1050], [1020, 990], [700, 990], [700, 1050], [300, 1050], [300, 970], [80, 970], [80, 170], [300, 170])],
    holes: [pts([780, 440], [940, 440], [940, 700], [780, 700]), ...[pts([470, 230], [570, 230], [570, 330], [470, 330]), pts([1150, 230], [1250, 230], [1250, 330], [1150, 330]), pts([470, 810], [570, 810], [570, 910], [470, 910]), pts([1150, 810], [1250, 810], [1250, 910], [1150, 910])]],
    vents: [{ x: 660, y: 570 }, { x: 1060, y: 570 }, { x: 860, y: 300 }, { x: 860, y: 840 }],
    patches: [...patches('mud', 640, 930, 80), ...patches('mud', 640, 210, 80)],
    obstacles: [...both('bumper', 690, 380, 32), ...both('bumper', 690, 760, 32), ...both('pillar', 560, 470, 32), ...both('pillar', 560, 670, 32), { kind: 'crystal', x: 860, y: 210, r: 30 }, { kind: 'crystal', x: 860, y: 930, r: 30 }],
    crates: twin(760, 570).map((p) => ({ ...p, y: 370 })),
    homes: [{ x: 320, y: 570 }, { x: 1400, y: 570 }],
  },
];

/** The 10 stages of a region share their terrain, but the vertical flip, crates and loose obstacles differ. */
export function variant(map: MapDef, seed: number): MapDef {
  const rng = makeRng(seed * 7919 + 13);
  const H = 1140, turn = <T extends { y: number }>(p: T): T => ({ ...p, y: H - p.y });
  const flipped: MapDef = seed % 2 === 0 ? map : {
    ...map,
    lands: map.lands.map((l) => l.map(turn).reverse()),
    holes: map.holes.map((l) => l.map(turn).reverse()),
    bridges: map.bridges.map((b) => ({ ...b, y: H - b.y - b.h })),
    obstacles: map.obstacles.map(turn), crates: map.crates.map(turn), graves: map.graves.map(turn), patches: map.patches.map(turn), vents: map.vents.map(turn),
    homes: [turn(map.homes[0]), turn(map.homes[1])],
  };
  // Nudge the obstacles for each stage, both halves together to stay fair
  const moved = new Map<string, Point>();
  const jitter = <T extends Point>(p: T, amount: number): T => {
    const left = p.x <= MAP_W / 2, key = `${left ? p.x : MAP_W - p.x},${p.y}`;
    if (!moved.has(key)) moved.set(key, { x: p.x === MAP_W / 2 ? 0 : (rng() - 0.5) * amount, y: (rng() - 0.5) * amount });
    const d = moved.get(key)!;
    return { ...p, x: p.x + (left ? d.x : -d.x), y: p.y + d.y };
  };
  return { ...flipped, obstacles: flipped.obstacles.map((o) => jitter(o, 90)), crates: flipped.crates.map((o) => jitter(o, 120)) };
}
