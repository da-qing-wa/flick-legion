import type { Phrase } from '../i18n.ts';
import type { Point } from './world.ts';

export type { Point };
export type ObstacleKind = 'tree' | 'pine' | 'rock' | 'stump' | 'bumper' | 'snowpine' | 'deadtree' | 'pillar' | 'crystal' | 'torch';
export interface Obstacle { x: number; y: number; r: number; kind: ObstacleKind }
/** Special ground: ice is more slippery, mud is stickier. */
export interface Patch { x: number; y: number; r: number; kind: 'ice' | 'mud' }
export type ThemeId = 'meadow' | 'beach' | 'wharf' | 'plaza' | 'lakes' | 'snow' | 'swamp' | 'graveyard' | 'volcano' | 'castle' | 'cell' | 'icecave' | 'forge' | 'crypt';
/** What lies beyond the land. `void` is the bottomless pit of the dungeon. */
export type Liquid = 'water' | 'lava' | 'void';

export interface MapDef {
  id: ThemeId;
  name: Phrase;
  /** Which dungeon room this is; maps of the campaign have none. */
  room?: Phrase;
  /** The terrain rule this map introduces, explained on the first visit. */
  rule: Phrase;
  lands: Point[][];
  /** Ponds or lava pits inside the land. */
  holes: Point[][];
  bridges: { x: number; y: number; w: number; h: number }[];
  obstacles: Obstacle[];
  crates: Point[];
  graves: Point[];
  patches: Patch[];
  /** Volcanic vents that erupt in turn. */
  vents: Point[];
  liquid: Liquid;
  /** Friction multiplier for the whole map. */
  friction: number;
  homes: [Point, Point];
}

export const MAP_W = 1720;
export const MAP_H = 1140;
const CELL = 4;
const PATCH_FRICTION = { ice: 0.3, mud: 2.4 };

/** Joins control points into a smooth closed curve (Catmull-Rom). */
export function smooth(points: Point[], perSegment = 10): Point[] {
  const n = points.length;
  const out: Point[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i + n - 1) % n], p1 = points[i], p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
    for (let s = 0; s < perSegment; s++) {
      const t = s / perSegment, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  return out;
}

export const pts = (...xy: [number, number][]): Point[] => xy.map(([x, y]) => ({ x, y }));

/** Sets every cell covered by the polygon to `value`. Filling spans between row crossings is much faster than testing each cell. */
function fill(grid: Float32Array, cols: number, rows: number, poly: Point[], value: number): void {
  for (let r = 0; r < rows; r++) {
    const y = (r + 0.5) * CELL, cuts: number[] = [];
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if (a.y > y !== b.y > y) cuts.push(((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x);
    }
    cuts.sort((p, q) => p - q);
    for (let k = 0; k + 1 < cuts.length; k += 2) {
      const from = Math.max(0, Math.ceil(cuts[k] / CELL - 0.5)), to = Math.min(cols - 1, Math.ceil(cuts[k + 1] / CELL - 0.5) - 1);
      for (let c = from; c <= to; c++) grid[r * cols + c] = value;
    }
  }
}

export class Island {
  readonly def: MapDef;
  readonly obstacles: Obstacle[];
  readonly crates: Point[];
  readonly graves: Point[];
  readonly patches: Patch[];
  private readonly cols = Math.ceil(MAP_W / CELL);
  private readonly rows = Math.ceil(MAP_H / CELL);
  /** Distance from each cell to the nearest water; 0 means water. */
  private readonly shore: Float32Array;

  constructor(def: MapDef) {
    this.def = def;
    this.obstacles = def.obstacles.map((o) => ({ ...o }));
    this.crates = [...def.crates];
    this.graves = [...def.graves];
    this.patches = [...def.patches];
    this.shore = this.measureShore();
  }

  private measureShore(): Float32Array {
    const { cols, rows, def } = this;
    const shore = new Float32Array(cols * rows);
    for (const l of def.lands) fill(shore, cols, rows, l, 1e6);
    for (const h of def.holes) fill(shore, cols, rows, h, 0);
    for (const { x, y, w, h } of def.bridges) fill(shore, cols, rows, [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }], 1e6);
    // Two-pass approximate distance transform, precise enough for drawing and for the AI
    const relax = (r: number, c: number, dr: number, dc: number, cost: number) => {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) return;
      const v = shore[rr * cols + cc] + cost;
      if (v < shore[r * cols + c]) shore[r * cols + c] = v;
    };
    const D = CELL * Math.SQRT2;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      relax(r, c, 0, -1, CELL); relax(r, c, -1, 0, CELL); relax(r, c, -1, -1, D); relax(r, c, -1, 1, D);
    }
    for (let r = rows - 1; r >= 0; r--) for (let c = cols - 1; c >= 0; c--) {
      relax(r, c, 0, 1, CELL); relax(r, c, 1, 0, CELL); relax(r, c, 1, 1, D); relax(r, c, 1, -1, D);
    }
    return shore;
  }

  shoreDistance(x: number, y: number): number {
    const c = Math.floor(x / CELL), r = Math.floor(y / CELL);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return 0;
    return this.shore[r * this.cols + c];
  }

  isLand(x: number, y: number): boolean {
    return this.shoreDistance(x, y) > 0;
  }

  frictionAt(x: number, y: number): number {
    for (const p of this.patches) {
      const dx = p.x - x, dy = p.y - y;
      if (dx * dx + dy * dy < p.r * p.r) return PATCH_FRICTION[p.kind];
    }
    return this.def.friction;
  }

  /** Searches outward from (x, y) in rings for the nearest foothold: at least `margin` from the shore, clear of obstacles, and passing `ok`. */
  nearestLand(x: number, y: number, margin: number, ok: (x: number, y: number) => boolean = () => true): Point {
    for (let d = 0; d < 1500; d += 18) {
      const n = d === 0 ? 1 : Math.ceil((Math.PI * 2 * d) / 26);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
        if (this.shoreDistance(px, py) >= margin && this.obstacles.every((o) => Math.hypot(o.x - px, o.y - py) > o.r + 38) && ok(px, py)) return { x: px, y: py };
      }
    }
    return margin > 20 ? this.nearestLand(x, y, margin / 2, ok) : { x, y };
  }
}
