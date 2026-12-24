import { MAP_H, MAP_W, type Island, type Liquid, type ObstacleKind, type Point, type ThemeId } from '../sim/island.ts';
import { makeRng, type Rng } from '../sim/rng.ts';
import { INK, Pen, ellipse, makeCanvas, path, rounded } from './pen.ts';

/** How much larger the map texture is than world coordinates, and the margin around it for cliffs and foam. */
export const MAP_RES = 1.4;
export const MAP_PAD = 70;

interface Theme {
  cliff: string; cliffLight: string;
  /** Shore color and two kinds of speckles. */
  base: string; baseDabs: [string, string];
  /** Three base colors, two overlays and two grass colors for vegetation or snow inland. Empty means stone paving. */
  ground: [string, string, string] | null; overlay: [string, string]; blades: [string, string] | null;
  flowers: string[];
  slab?: [string, string, string];
  rim: string;
}
const THEMES: Record<ThemeId, Theme> = {
  meadow: { cliff: '#8b5f3c', cliffLight: '#a97a4d', base: '#dfe0a0', baseDabs: ['#cbd487', '#eef0bd'], ground: ['#9fce5c', '#8fc04f', '#afd86e'], overlay: ['#7db244', '#bfe07c'], blades: ['#66993a', '#d5ec98'], flowers: ['#fff7e0', '#ffd34f', '#ff9fb0', '#b7a6ff'], rim: 'rgba(245,255,214,.9)' },
  beach: { cliff: '#8b5f3c', cliffLight: '#a97a4d', base: '#f2dca6', baseDabs: ['#e8c98a', '#fbeac0'], ground: ['#a9cf62', '#9ac455', '#b7d873'], overlay: ['#88b84a', '#c4e082'], blades: ['#6f9f3a', '#d5ec98'], flowers: ['#fff7e0', '#ffd34f', '#ff9fb0'], rim: 'rgba(255,246,214,.9)' },
  wharf: { cliff: '#7d5a3e', cliffLight: '#9b754f', base: '#e9cd96', baseDabs: ['#d9b678', '#f4dfb2'], ground: ['#c4c46a', '#b4b75c', '#d0cf7f'], overlay: ['#9da64c', '#dcd98f'], blades: ['#8b9340', '#ebe6a4'], flowers: ['#fff7e0', '#ffb347'], rim: 'rgba(255,244,210,.9)' },
  plaza: { cliff: '#7c7470', cliffLight: '#9a918b', base: '#d2c8b8', baseDabs: ['#c2b7a5', '#e2dacb'], ground: null, overlay: ['#8fae62', '#a8c47a'], blades: ['#7d9c52', '#b6d18a'], flowers: [], slab: ['#d9cfbf', '#cbc0ae', '#e3dbcd'], rim: 'rgba(255,250,236,.8)' },
  lakes: { cliff: '#6f5a40', cliffLight: '#8e7552', base: '#d6d596', baseDabs: ['#bfc67c', '#e7e6b4'], ground: ['#7fc27a', '#6fb46c', '#93cf88'], overlay: ['#57a05c', '#a9dc98'], blades: ['#4a8f4e', '#c3ebae'], flowers: ['#fff7e0', '#9fd8ff', '#c7a6ff', '#ffd34f'], rim: 'rgba(240,255,226,.9)' },
  snow: { cliff: '#6d7f97', cliffLight: '#8fa3ba', base: '#dbe7f1', baseDabs: ['#c6d7e6', '#eef5fb'], ground: ['#f3f8fc', '#e9f1f8', '#fbfdff'], overlay: ['#d3e1ee', '#ffffff'], blades: ['#b8cbdd', '#ffffff'], flowers: [], rim: 'rgba(255,255,255,.95)' },
  swamp: { cliff: '#4f4a38', cliffLight: '#6a6449', base: '#a3a06b', baseDabs: ['#8d8c58', '#b6b27c'], ground: ['#7f9a56', '#71894b', '#8ea863'], overlay: ['#5c7640', '#a2b873'], blades: ['#4b6335', '#b4c684'], flowers: ['#c9e86a', '#d8a4d6'], rim: 'rgba(222,232,180,.65)' },
  graveyard: { cliff: '#4d4658', cliffLight: '#685f75', base: '#a9a2ae', baseDabs: ['#96909c', '#bab3be'], ground: ['#8a9a88', '#7b8b7b', '#99a996'], overlay: ['#667566', '#a9b8a4'], blades: ['#566556', '#bccab4'], flowers: ['#e6dcff', '#c9b2ef'], rim: 'rgba(226,220,236,.7)' },
  volcano: { cliff: '#3b2a2c', cliffLight: '#563c3c', base: '#7b5f58', baseDabs: ['#6a504b', '#8d6f66'], ground: ['#8f7468', '#806659', '#a08477'], overlay: ['#6a524a', '#b39a8b'], blades: null, flowers: ['#ff9b4a', '#ffd06a'], rim: 'rgba(255,190,110,.75)' },
  castle: { cliff: '#352b45', cliffLight: '#4c3f61', base: '#7f7592', baseDabs: ['#6f6582', '#9187a4'], ground: null, overlay: ['#5d4f78', '#9a8cb8'], blades: null, flowers: [], slab: ['#8b819e', '#7b718e', '#988eac'], rim: 'rgba(255,170,110,.6)' },
  cell: { cliff: '#4a4152', cliffLight: '#675b6d', base: '#8d8388', baseDabs: ['#7c7279', '#9f9599'], ground: null, overlay: ['#54606a', '#a79ca0'], blades: ['#6f8a5e', '#93ad78'], flowers: [], slab: ['#9a8f90', '#897e82', '#a89d9b'], rim: 'rgba(255,226,180,.5)' },
  icecave: { cliff: '#33507a', cliffLight: '#4d72a3', base: '#8fb3cf', baseDabs: ['#7aa0c0', '#a8c8de'], ground: ['#b4d3e6', '#a5c7dd', '#c6e0ef'], overlay: ['#86acc9', '#dff1fa'], blades: ['#7fa5c4', '#e8f7ff'], flowers: [], rim: 'rgba(214,242,255,.8)' },
  forge: { cliff: '#33211f', cliffLight: '#50332d', base: '#6b514b', baseDabs: ['#5a423d', '#7c6058'], ground: null, overlay: ['#3f2c2a', '#8d6a5c'], blades: null, flowers: [], slab: ['#7a5e56', '#694f49', '#886a60'], rim: 'rgba(255,176,96,.7)' },
  crypt: { cliff: '#2c3a40', cliffLight: '#43555a', base: '#707f7c', baseDabs: ['#60706d', '#83928d'], ground: null, overlay: ['#3d5a50', '#8fa79c'], blades: ['#4f7a5c', '#8fc08e'], flowers: ['#a6f0b4', '#d6c6ff'], slab: ['#7f8d88', '#6e7d79', '#8d9b95'], rim: 'rgba(176,240,200,.5)' },
};

const LIQUID = {
  water: { sea: '#3f9fe6', light: 'rgba(255,255,255,.17)', dark: 'rgba(20,90,170,.16)', pool: '#46a9ea', foam: '235,250,255', edge: 'rgba(240,252,255,.9)', glint: 'rgba(255,255,255,.5)' },
  lava: { sea: '#e4551f', light: 'rgba(255,214,90,.42)', dark: 'rgba(120,20,10,.28)', pool: '#f2691f', foam: '255,196,80', edge: 'rgba(255,226,120,.95)', glint: 'rgba(255,236,150,.8)' },
  void: { sea: '#191427', light: 'rgba(140,118,205,.09)', dark: 'rgba(0,0,0,.3)', pool: '#0e0a18', foam: '118,98,178', edge: 'rgba(120,100,180,.35)', glint: 'rgba(0,0,0,0)' },
};
export const seaColor = (liquid: Liquid) => LIQUID[liquid].sea;

function polygon(points: Point[], dx = 0, dy = 0): Path2D {
  const p = new Path2D();
  points.forEach((q, i) => (i ? p.lineTo(q.x + dx, q.y + dy) : p.moveTo(q.x + dx, q.y + dy)));
  p.closePath();
  return p;
}

const merged = (polys: Point[][], dx = 0, dy = 0) => {
  const all = new Path2D();
  for (const l of polys) all.addPath(polygon(l, dx, dy));
  return all;
};

function mapCanvas(res: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const [canvas, ctx] = makeCanvas((MAP_W + MAP_PAD * 2) * res, (MAP_H + MAP_PAD * 2) * res);
  ctx.scale(res, res);
  ctx.translate(MAP_PAD, MAP_PAD);
  ctx.lineJoin = ctx.lineCap = 'round';
  return [canvas, ctx];
}

/** White foam along the shore, on its own layer so it can gently breathe in the game. */
export function drawFoam(island: Island): HTMLCanvasElement {
  const [canvas, ctx] = mapCanvas(MAP_RES / 2);
  const shore = merged(island.def.lands, 0, 12), rgb = LIQUID[island.def.liquid].foam;
  // The abyss has no waves, only a faint ring of mist
  for (const [w, a] of island.def.liquid === 'void' ? [[120, 0.1], [80, 0.14], [44, 0.16]] : [[78, 0.16], [50, 0.32], [26, 0.85]]) {
    ctx.strokeStyle = `rgba(${rgb},${a})`;
    ctx.lineWidth = w;
    ctx.stroke(shore);
  }
  return canvas;
}

/** Stone paving with chipped corners and staggered joints. */
function drawSlabs(ctx: CanvasRenderingContext2D, colors: [string, string, string], rng: Rng): void {
  const H = 78;
  ctx.lineWidth = 2.4;
  for (let row = 0, y = 60; y < MAP_H; row++, y += H) {
    for (let x = 40 - (row % 2) * 62; x < MAP_W;) {
      const w = 96 + rng() * 52;
      const tile = rounded(x + 2, y + 2, w - 4, H - 4, 8);
      ctx.fillStyle = colors[Math.floor(rng() * 3)];
      ctx.fill(tile);
      ctx.strokeStyle = 'rgba(60,45,40,.28)';
      ctx.stroke(tile);
      ctx.strokeStyle = 'rgba(255,255,255,.28)';
      ctx.beginPath();
      ctx.moveTo(x + 10, y + 7);
      ctx.lineTo(x + w - 14, y + 7);
      ctx.stroke();
      if (rng() < 0.2) {
        const cx = x + w * (0.3 + rng() * 0.4);
        ctx.strokeStyle = 'rgba(60,45,40,.4)';
        ctx.beginPath();
        ctx.moveTo(cx, y + 3);
        ctx.lineTo(cx + 9, y + 24);
        ctx.lineTo(cx - 5, y + 40);
        ctx.lineTo(cx + 6, y + 58);
        ctx.stroke();
      }
      x += w;
    }
  }
}

function drawPatch(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, kind: 'ice' | 'mud', rng: Rng): void {
  const edge: Point[] = Array.from({ length: 26 }, (_, i) => {
    const a = (i / 26) * Math.PI * 2, k = r * (0.97 + rng() * 0.06);
    return { x: x + Math.cos(a) * k, y: y + Math.sin(a) * k };
  });
  const shape = polygon(edge);
  ctx.save();
  if (kind === 'ice') {
    ctx.fillStyle = '#a9dcf4';
    ctx.fill(shape);
    ctx.clip(shape);
    ctx.fillStyle = 'rgba(214,243,255,.8)';
    ctx.fill(polygon(edge, r * 0.12, -r * 0.14));
    ctx.strokeStyle = 'rgba(255,255,255,.95)';
    ctx.lineWidth = 6;
    for (let i = 0; i < 4; i++) {
      const ox = x - r * 0.5 + i * r * 0.3, oy = y - r * 0.4 + rng() * r * 0.7, l = r * (0.18 + rng() * 0.2);
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + l, oy - l); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(70,140,185,.5)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x - r * 0.2, y + r * 0.5); ctx.lineTo(x + r * 0.1, y + r * 0.2); ctx.lineTo(x + r * 0.4, y + r * 0.35); ctx.moveTo(x + r * 0.1, y + r * 0.2); ctx.lineTo(x + r * 0.05, y - r * 0.1); ctx.stroke();
  } else {
    ctx.fillStyle = '#5d4a34';
    ctx.fill(shape);
    ctx.clip(shape);
    ctx.fillStyle = '#6f5940';
    ctx.fill(polygon(edge, r * 0.05, -r * 0.1));
    for (let i = 0; i < 9; i++) {
      const a = rng() * 6.3, d = rng() * r * 0.8, b = 5 + rng() * 9;
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d, b, b * 0.7, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#826a4c'; ctx.fill();
      ctx.strokeStyle = 'rgba(40,28,16,.6)'; ctx.lineWidth = 2.2; ctx.stroke();
    }
  }
  ctx.restore();
  ctx.strokeStyle = kind === 'ice' ? 'rgba(70,130,170,.75)' : 'rgba(43,27,20,.75)';
  ctx.lineWidth = 3.5;
  ctx.stroke(shape);
}

function drawBridge(ctx: CanvasRenderingContext2D, b: { x: number; y: number; w: number; h: number }, rng: Rng): void {
  ctx.fillStyle = '#6d4526';
  ctx.fillRect(b.x, b.y + b.h - 6, b.w, 22);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  ctx.strokeRect(b.x, b.y + b.h - 6, b.w, 22);
  for (let x = b.x; x < b.x + b.w - 1; x += 26) {
    const w = Math.min(26, b.x + b.w - x), dy = (rng() - 0.5) * 7;
    ctx.fillStyle = ['#c18a4f', '#b47d44', '#cd9a5e'][Math.floor(rng() * 3)];
    ctx.fillRect(x, b.y + dy, w, b.h);
    ctx.lineWidth = 2.6;
    ctx.strokeRect(x, b.y + dy, w, b.h);
    ctx.fillStyle = 'rgba(60,35,18,.75)';
    ctx.fillRect(x + w / 2 - 2, b.y + 12 + dy, 4, 4);
    ctx.fillRect(x + w / 2 - 2, b.y + b.h - 16 + dy, 4, 4);
  }
}

function drawVent(ctx: CanvasRenderingContext2D, v: Point): void {
  const p = new Pen(ctx);
  p.shape(ellipse(v.x, v.y + 5, 47, 33), '#5a3f3c', '#432e2d', 4);
  p.shape(ellipse(v.x, v.y, 31, 20), '#2c1514', undefined, 4);
  p.shape(ellipse(v.x, v.y + 4, 22, 12), '#ff7a24', undefined, 0).shape(ellipse(v.x, v.y + 5, 12, 6), '#ffd45c', undefined, 0);
}

/** With `res` below 1 it becomes a thumbnail for the world map, painted with fewer strokes. */
export function drawIsland(island: Island, res = MAP_RES): HTMLCanvasElement {
  const [canvas, ctx] = mapCanvas(res);
  const { def } = island, theme = THEMES[def.id], liquid = LIQUID[def.liquid], rng = makeRng(20111022);
  const detail = res < 0.8 ? 0.35 : 1;
  const land = merged(def.lands);

  for (const b of def.bridges) drawBridge(ctx, b, rng);
  if (def.liquid === 'void') {
    // The platform reaches down, getting darker until it melts into the black
    for (let d = 68; d > 24; d -= 4) {
      const deep = merged(def.lands, 0, d);
      ctx.fillStyle = theme.cliff;
      ctx.fill(deep);
      ctx.globalAlpha = Math.min(1, (d - 16) / 50);
      ctx.fillStyle = liquid.sea;
      ctx.fill(deep);
      ctx.globalAlpha = 1;
    }
  }
  // Cliff: the whole shape shifted down, showing a rim of its side
  const under = merged(def.lands, 0, 24);
  ctx.fillStyle = theme.cliff;
  ctx.fill(under);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.stroke(under);
  ctx.fillStyle = theme.cliffLight;
  ctx.fill(merged(def.lands, 0, 11));
  ctx.fillStyle = theme.base;
  ctx.fill(land);

  ctx.save();
  ctx.clip(land);
  const dab = (x: number, y: number, r: number, color: string, alpha: number, squash = 0.7) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * squash, rng() * 3, 0, Math.PI * 2);
    ctx.fill();
  };
  const spread = (n: number, minShore: number, draw: (x: number, y: number, shore: number) => void) => {
    for (let i = 0; i < n * detail; i++) {
      const x = rng() * MAP_W, y = rng() * MAP_H, d = island.shoreDistance(x, y);
      if (d > minShore) draw(x, y, d);
    }
  };
  const size = detail < 1 ? 1.6 : 1;
  spread(900, 4, (x, y) => dab(x, y, (12 + rng() * 34) * size, theme.baseDabs[rng() < 0.5 ? 0 : 1], 0.25));
  if (theme.slab) {
    ctx.globalAlpha = 1;
    drawSlabs(ctx, theme.slab, rng);
    spread(700, 4, (x, y, d) => dab(x, y, 10 + rng() * 26, theme.overlay[0], d < 70 ? 0.13 : 0.05));
  }
  const { ground } = theme;
  if (ground) {
    // Vegetation grows denser from the shore inward
    spread(5200, 62, (x, y, d) => dab(x, y, (12 + rng() * 26) * size, ground[Math.floor(rng() * 3)], Math.min(0.55, (d - 55) / 110)));
    spread(1100, 105, (x, y) => dab(x, y, (14 + rng() * 36) * size, theme.overlay[rng() < 0.6 ? 0 : 1], 0.2));
  }
  const { blades } = theme;
  if (blades) {
    ctx.lineWidth = 2.2;
    spread(ground ? 1500 : 160, ground ? 95 : 10, (x, y) => {
      ctx.globalAlpha = 0.45;
      ctx.strokeStyle = blades[rng() < 0.5 ? 0 : 1];
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 2, y - 5, x + (rng() - 0.5) * 9, y - 8 - rng() * 5);
      ctx.stroke();
    });
  }
  if (def.liquid === 'lava') {
    // Glowing cracks
    spread(70, 40, (x, y) => {
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ff8a35';
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0, px = x, py = y; k < 3; k++) { px += (rng() - 0.3) * 26; py += (rng() - 0.5) * 24; ctx.lineTo(px, py); }
      ctx.stroke();
    });
  }
  if (theme.flowers.length) {
    spread(130, 110, (x, y) => {
      const color = theme.flowers[Math.floor(rng() * theme.flowers.length)];
      for (let k = 0; k < 4; k++) dab(x + (rng() - 0.5) * 24, y + (rng() - 0.5) * 16, 2.6, color, 0.95, 1);
    });
  }
  spread(170, 8, (x, y, d) => { if (d < 60) dab(x, y, 2 + rng() * 3, theme.cliffLight, 0.6); });
  ctx.globalAlpha = 1;
  for (const q of def.patches) drawPatch(ctx, q.x, q.y, q.r, q.kind, rng);
  ctx.restore();

  ctx.strokeStyle = theme.rim;
  ctx.lineWidth = 7;
  ctx.stroke(land);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  ctx.stroke(land);
  // Planks overlap the shoreline so the joint looks natural
  for (const b of def.bridges) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(b.x - 4, b.y - 8, b.w + 8, b.h + 14);
    ctx.clip();
    drawBridge(ctx, b, makeRng(9));
    ctx.restore();
  }

  // Pond or lava pit: the cliff shows along the top edge, with the surface shifted down
  for (const hole of def.holes) {
    const rim = polygon(hole);
    ctx.strokeStyle = theme.rim;
    ctx.lineWidth = 16;
    ctx.stroke(rim);
    ctx.save();
    ctx.clip(rim);
    ctx.fillStyle = theme.cliff;
    ctx.fillRect(0, 0, MAP_W, MAP_H);
    const water = polygon(hole, 0, 20);
    ctx.fillStyle = liquid.pool;
    ctx.fill(water);
    ctx.strokeStyle = liquid.edge;
    ctx.lineWidth = 8;
    ctx.stroke(water);
    ctx.strokeStyle = liquid.glint;
    ctx.lineWidth = 4;
    const cx = hole.reduce((a, q) => a + q.x, 0) / hole.length, cy = hole.reduce((a, q) => a + q.y, 0) / hole.length;
    for (const [dx, dy] of [[-16, 30], [18, 48], [4, 12]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx - 14, cy + dy);
      ctx.quadraticCurveTo(cx + dx - 5, cy + dy - 6, cx + dx + 2, cy + dy);
      ctx.quadraticCurveTo(cx + dx + 8, cy + dy + 5, cx + dx + 16, cy + dy);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.stroke(rim);
  }
  for (const v of def.vents) drawVent(ctx, v);
  const lamps = island.obstacles.filter((o) => o.kind === 'torch');
  if (lamps.length) shadeRoom(ctx, land, lamps, COLD.includes(def.id) ? '150,235,215' : '255,186,96');
  return canvas;
}

/** Themes lit by cold-colored fire. */
export const COLD: ThemeId[] = ['icecave', 'crypt'];

/** The dungeon is dim, with a pool of light around each torch. Painted on its own canvas first, so the pools do not cut into each other. */
function shadeRoom(ctx: CanvasRenderingContext2D, land: Path2D, lamps: Point[], glow: string): void {
  const [dark, d] = mapCanvas(0.25);
  d.fillStyle = 'rgba(18,10,34,.42)';
  d.fill(land);
  d.globalCompositeOperation = 'destination-out';
  const pool = (c: CanvasRenderingContext2D, p: Point, r: number, inner: string, outer: string) => {
    const g = c.createRadialGradient(p.x, p.y, 20, p.x, p.y, r);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    c.fillStyle = g;
    c.fillRect(p.x - r, p.y - r, r * 2, r * 2);
  };
  // Keep the center of the arena bright enough to see everyone
  pool(d, { x: MAP_W / 2, y: MAP_H / 2 }, 620, 'rgba(0,0,0,.75)', 'rgba(0,0,0,0)');
  for (const p of lamps) pool(d, p, 330, 'rgba(0,0,0,.95)', 'rgba(0,0,0,0)');
  ctx.drawImage(dark, -MAP_PAD, -MAP_PAD, MAP_W + MAP_PAD * 2, MAP_H + MAP_PAD * 2);
  ctx.save();
  ctx.clip(land);
  for (const p of lamps) pool(ctx, p, 250, `rgba(${glow},.34)`, `rgba(${glow},0)`);
  ctx.restore();
}

export function drawSea(liquid: Liquid): HTMLCanvasElement {
  const S = 320, look = LIQUID[liquid];
  const [canvas, ctx] = makeCanvas(S, S);
  ctx.fillStyle = look.sea;
  ctx.fillRect(0, 0, S, S);
  const rng = makeRng(5);
  if (liquid === 'void') {
    // A few banks of mist and scattered glimmers, repeated on the far side when they touch an edge
    for (let i = 0; i < 26; i++) {
      const x = rng() * S, y = rng() * S, mist = i < 9, r = mist ? 40 + rng() * 60 : 1.2 + rng() * 1.6;
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        g.addColorStop(0, mist ? look.light : 'rgba(190,172,255,.5)');
        g.addColorStop(1, 'rgba(140,118,205,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
    return canvas;
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const x = rng() * S, y = rng() * S, w = 18 + rng() * 30;
    ctx.strokeStyle = rng() < 0.6 ? look.light : look.dark;
    ctx.lineWidth = 4 + rng() * 3;
    // Strokes touching an edge are repeated on the far side, so the tile is seamless
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      ctx.beginPath();
      ctx.moveTo(x + ox - w, y + oy);
      ctx.quadraticCurveTo(x + ox - w / 2, y + oy - 9, x + ox, y + oy);
      ctx.quadraticCurveTo(x + ox + w / 2, y + oy + 9, x + ox + w, y + oy);
      ctx.stroke();
    }
  }
  return canvas;
}

export type PropKind = ObstacleKind | 'crate' | 'grave';
export const PROP_KINDS: PropKind[] = ['tree', 'pine', 'rock', 'stump', 'bumper', 'snowpine', 'deadtree', 'pillar', 'crystal', 'torch', 'crate', 'grave'];
/** Prop canvas, 140×170; it touches the ground at (70, 150). */
export const PROP_W = 140;
export const PROP_H = 170;
export const PROP_FOOT = 150;

const PROPS: Record<PropKind, (p: Pen) => void> = {
  tree(p) {
    p.shape(path('M60 104 L56 150 Q70 158 86 150 L80 104 Z'), '#9a6538', '#744723');
    p.shape(path('M70 12 C98 4 118 26 112 46 C134 58 128 96 102 100 C92 118 50 118 40 100 C10 98 6 60 28 46 C22 24 44 6 70 12 Z'), '#7cbf4b', '#569335');
    p.outline(path('M46 52 Q56 44 66 50'), 4, '#a8dd72').outline(path('M78 74 Q90 66 100 74'), 4, '#a8dd72').outline(path('M42 80 Q50 74 58 80'), 4, '#a8dd72');
    for (const [x, y] of [[88, 40], [54, 90], [104, 62]]) p.shape(ellipse(x, y, 6), '#f2664b', '#c23f2c', 3.5);
  },
  pine(p) {
    p.shape(path('M61 118 L59 150 Q70 157 81 150 L79 118 Z'), '#9a6538', '#744723');
    p.shape(path('M70 66 L116 122 Q70 136 24 122 Z'), '#3f9a5b', '#2b7145');
    p.shape(path('M70 36 L108 90 Q70 102 32 90 Z'), '#4aa968', '#2f7d4c');
    p.shape(path('M70 6 L98 56 Q70 66 42 56 Z'), '#5bbb79', '#3a8d58');
  },
  rock(p) {
    p.shape(path('M16 134 L26 92 L58 70 L98 78 L124 112 L122 142 Q70 162 22 148 Z'), '#c3bdb4', '#918a82');
    p.outline(path('M58 70 L66 100 L48 128'), 3.5).outline(path('M66 100 L98 106'), 3.5);
    p.outline(path('M34 98 L52 86'), 4, '#e9e4da');
  },
  stump(p) {
    p.shape(path('M32 108 L24 148 Q70 164 116 148 L108 108 Z'), '#a87345', '#7b4f2b');
    p.shape(ellipse(70, 106, 39, 17), '#edcd97', '#cfa468');
    p.outline(ellipse(70, 106, 22, 9), 3, '#a87345').outline(ellipse(70, 106, 8, 3), 3, '#a87345');
  },
  snowpine(p) {
    PROPS.pine(p);
    p.shape(path('M70 6 L98 56 Q88 50 82 58 Q74 48 66 58 Q56 50 42 56 Z'), '#ffffff', '#d5e4f0', 4);
    p.shape(path('M44 72 L34 88 Q46 82 54 92 Q64 84 72 94 Q84 84 92 92 Q100 84 106 88 L96 72 Q70 82 44 72 Z'), '#ffffff', '#d5e4f0', 4);
    p.shape(path('M38 104 L26 120 Q40 114 50 124 Q62 116 72 126 Q84 116 94 124 Q104 114 114 120 L102 104 Q70 114 38 104 Z'), '#ffffff', '#d5e4f0', 4);
  },
  deadtree(p) {
    p.shape(path('M58 150 C64 120 60 100 50 84 L24 64 L30 58 L56 74 L50 40 L58 38 L68 72 L84 26 L92 30 L80 78 L108 56 L114 62 L84 96 C78 116 80 134 86 150 Q70 158 58 150 Z'), '#7d6a63', '#574844');
    p.shape(ellipse(70, 112, 6, 8), INK, undefined, 0);
  },
  pillar(p) {
    p.shape(rounded(30, 128, 80, 24, 6), '#cfc8c6', '#9d9596');
    p.shape(path('M42 40 L98 40 L94 130 L46 130 Z'), '#e6e0dc', '#b3abaa');
    p.outline(path('M58 48 L60 124 M72 48 L72 124 M86 48 L84 124'), 3.5, '#a79e9e');
    p.shape(rounded(32, 22, 76, 20, 6), '#cfc8c6', '#9d9596');
    p.outline(path('M92 60 L84 72 L90 84'), 3);
  },
  crystal(p) {
    p.shape(path('M30 148 L22 104 L38 78 L54 104 L52 150 Z'), '#8fd7f2', '#5aa9d6');
    p.shape(path('M88 150 L88 100 L104 72 L120 102 L112 148 Z'), '#8fd7f2', '#5aa9d6');
    p.shape(path('M44 152 L44 62 L70 18 L98 62 L96 152 Q70 160 44 152 Z'), '#c3f0ff', '#7cc6ea');
    p.outline(path('M70 20 L70 72 L46 64 M70 72 L96 64 M70 72 L70 152'), 3, '#eafaff');
  },
  torch(p) {
    // The flame is drawn separately in the game; this is only the stone base and iron bowl
    p.shape(path('M44 150 L52 104 L88 104 L96 150 Q70 160 44 150 Z'), '#a89ea4', '#776d78');
    p.outline(path('M56 124 L84 124'), 3.5, '#6b616c');
    p.shape(rounded(40, 92, 60, 15, 5), '#c2b8bb', '#8d838d');
    p.shape(path('M34 70 L106 70 L94 94 L46 94 Z'), '#5d5563', '#3f3845');
    p.shape(ellipse(70, 70, 36, 10), '#2f2836', undefined, 4);
    p.outline(path('M48 80 L92 80'), 3, '#8a8092');
  },
  bumper(p) {
    p.shape(rounded(38, 128, 64, 24, 8), '#8f8a96', '#645f6c');
    p.rod('M48 126 L92 118 M48 114 L92 106', '#dfe5ea', 6, 3.5);
    p.shape(path('M22 96 C14 38 126 38 118 96 Q70 118 22 96 Z'), '#ff5b4a', '#c93a2e');
    for (const [x, y, rx, ry] of [[70, 62, 13, 9], [40, 82, 9, 9], [101, 82, 9, 9]]) p.shape(ellipse(x, y, rx, ry), '#fff4e0', undefined, 3.5);
  },
  crate(p) {
    p.shape(path('M24 84 L70 70 L116 84 L116 136 L70 154 L24 136 Z'), '#cf9753', '#a5713a');
    p.shape(path('M24 84 L70 70 L116 84 L70 100 Z'), '#e6b673', undefined);
    p.outline(path('M70 100 L70 154'), 5).outline(path('M34 100 L60 136 M106 100 L80 136'), 5, '#8a5a2b');
  },
  grave(p) {
    p.shape(ellipse(70, 146, 40, 10), '#8d7a5c', undefined, 4);
    p.shape(path('M42 146 L42 96 Q42 66 70 66 Q98 66 98 96 L98 146 Z'), '#c9ccd2', '#989da8');
    p.shape(rounded(65, 82, 10, 40, 2), '#767c88', undefined, 0).shape(rounded(54, 92, 32, 10, 2), '#767c88', undefined, 0);
  },
};

export function drawProp(kind: PropKind): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(PROP_W * 2, PROP_H * 2);
  ctx.scale(2, 2);
  PROPS[kind](new Pen(ctx));
  return canvas;
}

export const FX_KINDS = ['puff', 'drop', 'spark', 'ember', 'snow', 'plus', 'soul', 'arrow', 'bullet', 'bomb', 'flare', 'ice', 'orb', 'dark', 'fireball', 'missile', 'light', 'comet', 'burst', 'scorch', 'marker', 'ripple', 'shadow', 'flame', 'mine', 'iceblock', 'swirl', 'glow', 'ring', 'coldflame'] as const;
export type FxKind = (typeof FX_KINDS)[number];
const BIG_FX: FxKind[] = ['burst', 'scorch', 'ripple', 'iceblock', 'swirl', 'glow', 'ring', 'flame', 'coldflame'];

export function drawFx(kind: FxKind): HTMLCanvasElement {
  const S = BIG_FX.includes(kind) ? 200 : 64;
  const [canvas, ctx] = makeCanvas(S, S);
  const p = new Pen(ctx), m = S / 2;
  const glow = (stops: [number, string][]) => {
    const g = ctx.createRadialGradient(m, m, 0, m, m, m);
    for (const [at, color] of stops) g.addColorStop(at, color);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
  };
  const ball = (halo: string, core: string, shade: string) => { glow([[0, halo], [1, 'rgba(0,0,0,0)']]); p.shape(ellipse(m, m, 14), core, shade, 4); p.shape(ellipse(m - 4, m - 5, 4, 3), '#fff', undefined, 0); };
  const DRAW: Record<FxKind, () => void> = {
    puff: () => { p.shape(ellipse(m, m, 24, 21), '#fff6df', '#e6d2a6', 0); },
    drop: () => { p.shape(ellipse(m, m, 20), '#ffffff', '#c9e9fb', 0); },
    spark: () => { p.shape(path('M32 2 L38 26 L62 32 L38 38 L32 62 L26 38 L2 32 L26 26 Z'), '#fff3b0', undefined, 0); },
    ember: () => glow([[0, 'rgba(255,240,170,1)'], [0.35, 'rgba(255,160,50,.95)'], [0.7, 'rgba(230,70,20,.5)'], [1, 'rgba(200,30,0,0)']]),
    snow: () => { p.outline(path('M32 6 L32 58 M9 19 L55 45 M55 19 L9 45'), 9, '#ffffff').outline(path('M32 6 L32 58 M9 19 L55 45 M55 19 L9 45'), 4, '#8fdcff'); },
    plus: () => { p.shape(path('M24 6 L40 6 L40 24 L58 24 L58 40 L40 40 L40 58 L24 58 L24 40 L6 40 L6 24 L24 24 Z'), '#7ee06a', '#4bb043', 5); },
    soul: () => glow([[0, 'rgba(220,255,210,1)'], [0.35, 'rgba(110,235,120,.8)'], [1, 'rgba(40,160,70,0)']]),
    fireball: () => { glow([[0, 'rgba(255,170,60,.8)'], [1, 'rgba(255,90,0,0)']]); p.shape(ellipse(m, m, 15), '#ffd45c', '#f77f22', 4); },
    flare: () => { p.shape(path('M4 32 C20 10 48 14 60 32 C48 50 20 54 4 32 Z'), '#ffb03a', '#f0521d', 4); p.shape(ellipse(42, 32, 9, 7), '#fff0a0', undefined, 0); },
    ice: () => { p.shape(path('M4 32 L30 16 L62 32 L30 48 Z'), '#d9f6ff', '#7ccdf0', 4); p.outline(path('M12 32 L52 32'), 3, '#fff'); },
    orb: () => ball('rgba(190,130,255,.8)', '#d3b1ff', '#8f5bd0'),
    missile: () => { glow([[0, 'rgba(120,220,255,.75)'], [1, 'rgba(60,160,255,0)']]); p.rod('M4 32 L42 32', '#8fe4ff', 6, 3); p.shape(path('M38 18 L62 32 L38 46 L46 32 Z'), '#d9f8ff', '#58bfe8', 4); p.shape(path('M2 20 L18 32 L2 44 L8 32 Z'), '#d9f8ff', '#58bfe8', 3); },
    light: () => { glow([[0, 'rgba(255,255,210,.95)'], [0.5, 'rgba(170,240,120,.7)'], [1, 'rgba(110,220,90,0)']]); p.shape(path('M27 16 L37 16 L37 27 L48 27 L48 37 L37 37 L37 48 L27 48 L27 37 L16 37 L16 27 L27 27 Z'), '#fffef0', '#c9efae', 4); },
    comet: () => { glow([[0, 'rgba(255,250,200,.85)'], [1, 'rgba(80,220,255,0)']]); p.shape(path('M0 32 C14 24 26 20 40 20 L40 44 C26 44 14 40 0 32 Z'), '#7ff0ff', '#35bfe0', 3.5); p.shape(path('M44 14 L49 26 L62 32 L49 38 L44 50 L39 38 L28 32 L39 26 Z'), '#fff7c2', '#f7c948', 3.5); },
    dark: () => ball('rgba(90,230,110,.75)', '#7de88a', '#2f8a48'),
    bullet: () => { ctx.fillStyle = 'rgba(255,244,200,.75)'; ctx.fillRect(0, 28, 42, 8); p.shape(ellipse(48, 32, 9), '#6d747d', '#3f454c', 4); },
    bomb: () => { p.shape(ellipse(32, 36, 19), '#4b4550', '#2f2a35', 4); p.shape(ellipse(25, 29, 5, 3.5, -0.6), '#8d8796', undefined, 0); p.rod('M32 16 C34 8 42 10 44 6', '#e8d2a4', 3, 2); p.shape(ellipse(46, 6, 6), '#ffd84a', '#ff9a2e', 2.5); },
    arrow: () => { p.rod('M8 32 L48 32', '#e8d2a4', 5, 3); p.shape(path('M46 22 L62 32 L46 42 Z'), '#e9eef2', undefined, 4); p.shape(path('M4 22 L18 32 L4 42 L8 32 Z'), '#ffffff', undefined, 3); },
    shadow: () => { p.shape(ellipse(m, m, 28, 15), 'rgba(40,30,10,.3)', undefined, 0); },
    marker: () => { p.shape(path('M8 14 Q32 6 56 14 L32 54 Z'), '#ffcf3f', '#f08a1f', 5); },
    mine: () => { for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; p.rod(`M${m + Math.cos(a) * 14} ${m + Math.sin(a) * 11} L${m + Math.cos(a) * 24} ${m + Math.sin(a) * 19}`, '#8d8796', 4, 2.5); } p.shape(ellipse(m, m, 18, 15), '#5a5560', '#3b3642', 4); p.shape(ellipse(m, m - 2, 6, 5), '#ff4b33', undefined, 3); },
    flame: () => { p.shape(path('M100 14 C142 62 160 96 154 130 C150 168 124 186 100 186 C70 186 48 166 46 132 C44 108 62 92 66 66 C80 76 84 84 86 96 C100 76 106 48 100 14 Z'), '#ff9d2e', '#ec4d1a', 7, [12, -10]); p.shape(path('M102 96 C124 118 128 136 124 152 C120 170 108 176 98 176 C82 176 74 162 76 148 C78 134 90 128 102 96 Z'), '#ffe27a', undefined, 0); },
    coldflame: () => { p.shape(path('M100 14 C142 62 160 96 154 130 C150 168 124 186 100 186 C70 186 48 166 46 132 C44 108 62 92 66 66 C80 76 84 84 86 96 C100 76 106 48 100 14 Z'), '#63dcc4', '#2a9c96', 7, [12, -10]); p.shape(path('M102 96 C124 118 128 136 124 152 C120 170 108 176 98 176 C82 176 74 162 76 148 C78 134 90 128 102 96 Z'), '#e2fff2', undefined, 0); },
    ripple: () => { p.outline(ellipse(m, m, 88, 50), 12, 'rgba(255,255,255,.95)'); },
    ring: () => { p.outline(ellipse(m, m, 90), 9, 'rgba(255,255,255,.95)'); ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fill(ellipse(m, m, 90)); },
    glow: () => glow([[0, 'rgba(255,255,255,.95)'], [0.4, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']]),
    swirl: () => { for (let i = 0; i < 3; i++) p.at(m, m, (i / 3) * Math.PI * 2, () => p.outline(path('M10 0 C30 -40 70 -40 88 -6'), 15, 'rgba(255,255,255,.85)')); },
    iceblock: () => { p.shape(path('M40 176 L22 120 L44 70 L74 26 L112 38 L150 52 L172 108 L160 172 Q100 192 40 176 Z'), 'rgba(196,240,255,.62)', 'rgba(110,196,236,.62)', 6, [12, -10]); p.outline(path('M62 74 L52 118 M80 56 L74 84 M140 80 L150 120'), 7, 'rgba(255,255,255,.9)'); },
    scorch: () => { ctx.scale(1, 0.72); ctx.translate(0, 38); glow([[0, 'rgba(50,25,10,.6)'], [0.55, 'rgba(70,40,15,.38)'], [1, 'rgba(90,60,30,0)']]); },
    burst: () => {
      const star = new Path2D();
      for (let i = 0; i < 24; i++) {
        const r = i % 2 ? 56 : 84 + ((i * 7) % 5) * 3, a = (i / 24) * Math.PI * 2;
        star[i ? 'lineTo' : 'moveTo'](m + Math.cos(a) * r, m + Math.sin(a) * r * 0.8);
      }
      star.closePath();
      p.shape(star, '#fff2a8', '#ffc62e', 7);
    },
  };
  DRAW[kind]();
  return canvas;
}
