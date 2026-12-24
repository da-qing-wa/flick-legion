import type { UnitKind } from '../sim/units.ts';
import type { Team } from '../sim/world.ts';
import { INK, Pen, ellipse, makeCanvas, path, rounded } from './pen.ts';

/** Logical size of a character canvas; the feet are at (95, 160). */
export const UNIT_W = 190;
export const UNIT_H = 172;
export const UNIT_FOOT = 160;
const RES = 2;

interface Palette { cloth: string; clothShade: string; metal: string; metalShade: string; leather: string; leatherShade: string }
const PALETTES: Record<Team, Palette> = {
  0: { cloth: '#4a8fe0', clothShade: '#2f66b0', metal: '#dfe5ea', metalShade: '#aab6c2', leather: '#b07a45', leatherShade: '#83552c' },
  1: { cloth: '#e05a45', clothShade: '#a83a2e', metal: '#c7aea0', metalShade: '#947768', leather: '#8d5a3c', leatherShade: '#643c27' },
};
const SKIN = '#ffd9b0', SKIN_SHADE = '#eab184', WOOD = '#a56d3b', GOLD = '#f7c948', GOLD_SHADE = '#d59a24';

function torso(p: Pen, c: Palette, armored = false): void {
  p.shape(ellipse(66, 155, 13, 8), c.leather, c.leatherShade, 4);
  p.shape(ellipse(96, 155, 13, 8), c.leather, c.leatherShade, 4);
  const body = path('M56 116 Q80 106 104 116 L110 148 Q80 158 50 148 Z');
  p.shape(body, armored ? c.metal : c.cloth, armored ? c.metalShade : c.clothShade);
  if (armored) p.shape(path('M72 112 L90 112 L92 153 Q81 155 70 153 Z'), c.cloth, c.clothShade, 3);
  else p.rod('M54 138 Q80 147 107 138', c.leather, 4, 2);
}

function face(p: Pen, mood: 'calm' | 'fierce' = 'calm'): void {
  p.shape(ellipse(80, 82, 43, 40), SKIN, SKIN_SHADE);
  p.shape(ellipse(74, 90, 5, 8), INK, undefined, 0);
  p.shape(ellipse(101, 90, 5, 8), INK, undefined, 0);
  p.shape(ellipse(76, 87, 1.8, 2.6), '#fff', undefined, 0);
  p.shape(ellipse(103, 87, 1.8, 2.6), '#fff', undefined, 0);
  p.shape(ellipse(63, 102, 6, 3.5), '#f59a86', undefined, 0);
  p.shape(ellipse(111, 101, 5, 3.5), '#f59a86', undefined, 0);
  if (mood === 'fierce') p.outline(path('M65 78 L80 83'), 4).outline(path('M110 77 L96 83'), 4);
  else p.outline(path('M84 105 Q89 109 94 105'), 3);
}

const hand = (p: Pen, x: number, y: number) => p.shape(ellipse(x, y, 9), SKIN, SKIN_SHADE, 4);

const HORSE = { brown: ['#a8683a', '#7c4825', '#4a2a18'], white: ['#efe6d8', '#c4b6a2', '#8b7a68'], black: ['#5c5260', '#3d3542', '#231d28'] } as const;

/** A pony facing right, its back at y≈104. `barded` adds horse armor. */
function horse(p: Pen, c: Palette, coat: keyof typeof HORSE, barded = false): void {
  const [hide, shade, mane] = HORSE[coat];
  p.shape(path('M34 112 C12 104 6 126 14 146 C22 140 26 130 38 124 Z'), mane, undefined, 4);
  for (const x of [46, 62, 94, 108]) {
    p.shape(rounded(x - 7, 126, 14, 30, 5), hide, shade, 4);
    p.shape(rounded(x - 8, 149, 16, 9, 3), mane, undefined, 4);
  }
  p.shape(path('M34 116 C36 100 60 98 80 102 C100 98 118 104 118 122 C118 142 96 144 76 144 C50 144 32 138 34 116 Z'), hide, shade);
  // Neck and head
  p.shape(path('M96 116 C100 92 110 78 124 72 L144 84 L156 98 C158 108 146 112 138 106 L128 102 C126 116 120 128 108 130 Z'), hide, shade);
  p.shape(path('M122 76 L122 58 L134 72 Z'), hide, shade, 4);
  p.shape(path('M94 112 C94 90 104 74 124 68 C114 82 110 96 106 112 Z'), mane, undefined, 4);
  p.shape(ellipse(135, 88, 3.6, 4.6), INK, undefined, 0).shape(ellipse(151, 101, 2, 2.6), INK, undefined, 0);
  if (barded) {
    p.shape(path('M34 112 Q76 96 118 110 L122 138 L108 130 L96 142 L82 132 L68 142 L54 132 L40 142 L30 132 Z'), c.cloth, c.clothShade);
    p.rod('M36 122 Q78 108 118 120', GOLD, 4, 2);
    p.shape(path('M124 70 L146 84 L152 96 L138 94 L126 88 Z'), c.metal, c.metalShade, 4);
    p.shape(ellipse(136, 87, 3.2, 3.8), INK, undefined, 0);
  } else {
    p.shape(path('M52 104 Q74 96 94 104 L92 122 Q74 128 54 122 Z'), c.cloth, c.clothShade, 4);
    p.rod('M128 100 Q118 92 122 78', c.leather, 3, 2);
  }
}

/** Shrinks a rider and puts him on the horse. */
const rider = (p: Pen, draw: () => void) => p.at(22, -14, 0, draw, 0.72);

function spikes(p: Pen, x: number, y: number, r: number, n: number, color: string, shade: string): void {
  const star = new Path2D();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2, k = i % 2 ? r * 0.72 : r * 1.3;
    star[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  star.closePath();
  p.shape(star, color, shade, 4);
  p.shape(ellipse(x - r * 0.25, y - r * 0.25, r * 0.24), '#fff', undefined, 0);
}

const gem = (p: Pen, x: number, y: number, r: number, color: string, shade: string) =>
  p.shape(path(`M${x} ${y - r * 1.35} L${x + r} ${y - r * 0.2} L${x + r * 0.55} ${y + r} L${x - r * 0.55} ${y + r} L${x - r} ${y - r * 0.2} Z`), color, shade, 4, [4, -3]);

const goggles = (p: Pen, y: number) => {
  p.rod(`M38 ${y} Q80 ${y - 10} 122 ${y}`, '#6b4a30', 6, 3);
  for (const x of [68, 100]) { p.shape(ellipse(x, y - 3, 13, 12), GOLD, GOLD_SHADE, 4); p.shape(ellipse(x, y - 3, 7.5, 7), '#9fe0f5', '#5fb6da', 3); }
};

const RECIPES: Record<UnitKind, (p: Pen, c: Palette) => void> = {
  footman(p, c) {
    // A round wooden shield on the back arm
    torso(p, c);
    face(p);
    // Round kettle hat with a wide brim and a plume
    p.shape(path('M78 34 C58 6 34 14 28 40 C44 30 60 34 74 44 Z'), c.cloth, c.clothShade);
    p.shape(path('M42 72 C40 26 120 26 118 72 Z'), c.metal, c.metalShade);
    p.shape(path('M24 74 Q80 52 136 74 Q80 92 24 74 Z'), c.metal, c.metalShade);
    p.shape(ellipse(80, 40, 7, 5), GOLD, GOLD_SHADE, 4);
    p.at(126, 122, 0.55, () => {
      p.shape(path('M-7 -8 L-7 -54 L0 -68 L7 -54 L7 -8 Z'), c.metal, c.metalShade, 5, [5, 0]);
      p.shape(rounded(-17, -10, 34, 9, 4), GOLD, GOLD_SHADE, 4);
    });
    hand(p, 122, 126);
    p.shape(ellipse(52, 128, 25, 26), WOOD, '#7c4a26');
    p.outline(path('M52 103 L52 153 M34 110 L34 146 M70 110 L70 146'), 2.5, '#7c4a26').outline(ellipse(52, 128, 25, 26), 5);
    p.shape(ellipse(52, 128, 9), c.metal, c.metalShade, 4);
  },
  swordsman(p, c) {
    torso(p, c, true);
    // Closed helmet with a raised comb, a pointed visor and a long plume
    p.shape(path('M64 26 C44 -8 14 4 6 44 C22 30 40 36 58 50 Z'), c.cloth, c.clothShade);
    p.shape(path('M36 78 C34 30 60 14 82 14 C110 14 128 34 126 74 L120 104 Q82 128 42 106 Z'), c.metal, c.metalShade);
    p.shape(path('M50 66 C78 54 112 56 130 68 L140 86 L118 104 Q82 112 54 98 Z'), c.metal, c.metalShade);
    p.shape(path('M62 72 Q94 62 126 74 L125 81 Q94 72 62 81 Z'), INK, undefined, 0);
    p.shape(ellipse(84, 76, 4, 3), '#ffe9a8', undefined, 0).shape(ellipse(110, 77, 4, 3), '#ffe9a8', undefined, 0);
    p.outline(path('M92 92 L90 104 M102 91 L102 103 M112 89 L114 99'), 3);
    p.rod('M46 58 C54 32 74 22 96 22', GOLD, 6, 3);
    p.at(128, 118, 0.42, () => {
      p.shape(path('M-8 -8 L-8 -74 L0 -92 L8 -74 L8 -8 Z'), c.metal, c.metalShade, 5, [5, 0]);
      p.outline(path('M0 -74 L0 -20'), 2.5, c.metalShade);
      p.shape(rounded(-21, -10, 42, 10, 4), GOLD, GOLD_SHADE, 4);
      p.shape(rounded(-5, 0, 10, 20, 4), c.cloth, undefined, 4);
      p.shape(ellipse(0, 23, 6), GOLD, GOLD_SHADE, 3.5);
    });
    p.shape(ellipse(124, 126, 11), c.metal, c.metalShade, 4);
  },
  heavypike(p, c) {
    p.at(120, 118, 0.4, () => {
      p.rod('M0 46 L0 -92', '#7c4a26', 8);
      // Winged spearhead
      p.shape(path('M-26 -96 L-4 -92 L-4 -78 L-20 -78 Z'), c.metal, c.metalShade, 4).shape(path('M26 -96 L4 -92 L4 -78 L20 -78 Z'), c.metal, c.metalShade, 4);
      p.shape(path('M0 -138 L16 -104 L6 -80 L-6 -80 L-16 -104 Z'), c.metal, c.metalShade);
      p.rod('M-6 -70 L6 -70', GOLD, 6, 3);
    });
    p.shape(ellipse(46, 124, 19, 16), c.metal, c.metalShade);
    torso(p, c, true);
    face(p, 'fierce');
    // Tall pointed helmet with a mail collar and a broad nose guard
    p.shape(path('M34 74 L32 108 Q44 122 58 118 L56 74 Z'), c.metalShade, undefined, 4).shape(path('M126 74 L128 106 Q118 118 106 118 L106 74 Z'), c.metalShade, undefined, 4);
    p.outline(path('M38 86 L52 86 M38 96 L52 96 M40 106 L54 106 M110 86 L122 86 M110 96 L122 96 M110 106 L122 106'), 2.5);
    p.shape(path('M34 78 C32 40 62 22 80 -10 C98 22 128 40 126 78 L108 72 L54 72 Z'), c.metal, c.metalShade);
    p.shape(path('M81 62 L97 62 L95 97 L84 97 Z'), c.metal, c.metalShade, 4);
    p.rod('M36 70 Q80 56 124 70', GOLD, 8, 3);
    p.shape(ellipse(80, -12, 7), c.cloth, c.clothShade, 4);
    p.shape(ellipse(112, 134, 12), c.metal, c.metalShade, 4);
  },
  crusader(p, c) {
    torso(p, c, true);
    p.shape(path('M58 112 Q80 104 102 112 L106 152 Q80 160 54 152 Z'), '#fffaf0', '#dccfb4', 4);
    // Flat great helm with a golden cross
    p.shape(path('M40 32 Q80 18 120 32 L126 70 L118 110 Q80 126 42 110 L34 70 Z'), c.metal, c.metalShade);
    p.shape(path('M90 28 L102 28 L102 64 L125 66 L125 78 L102 78 L101 116 L91 117 L91 78 L52 80 L52 68 L91 65 Z'), GOLD, GOLD_SHADE, 4);
    p.shape(path('M56 71 L86 69 L86 76 L56 77 Z'), INK, undefined, 0).shape(path('M106 69 L122 70 L122 75 L106 75 Z'), INK, undefined, 0);
    for (const [x, y] of [[62, 94], [72, 96], [62, 103], [72, 105]]) p.shape(ellipse(x, y, 2.6), INK, undefined, 0);
    p.at(130, 118, 0.5, () => {
      p.shape(path('M-7 -8 L-7 -66 L0 -80 L7 -66 L7 -8 Z'), c.metal, c.metalShade, 5, [5, 0]);
      p.shape(rounded(-19, -10, 38, 9, 4), GOLD, GOLD_SHADE, 4);
    });
    p.shape(ellipse(126, 124, 11), c.metal, c.metalShade, 4);
    // Kite shield with a cross
    p.shape(path('M24 96 Q48 86 74 96 C76 124 68 146 49 162 C30 146 22 124 24 96 Z'), '#fffaf0', '#dccfb4');
    p.shape(path('M44 96 L54 96 L54 114 L68 114 L67 124 L54 124 L54 148 L49 153 L44 148 L44 124 L30 124 L29 114 L44 114 Z'), c.cloth, c.clothShade, 0);
  },
  mace(p, c) {
    p.shape(ellipse(46, 124, 20, 17), c.metal, c.metalShade);
    torso(p, c, true);
    face(p, 'fierce');
    p.shape(path('M56 100 Q82 118 112 100 L108 124 Q82 136 60 124 Z'), '#6b4025', '#4a2a18', 4);
    // Open helmet with a brow plate and studs
    p.shape(path('M32 98 C24 22 136 22 128 98 L112 104 L110 74 Q80 60 52 74 L50 106 Z'), c.metal, c.metalShade);
    p.shape(path('M44 74 Q80 52 118 74 L116 84 Q80 66 46 84 Z'), c.cloth, c.clothShade, 4);
    for (const [x, y] of [[54, 48], [80, 38], [106, 48]]) p.shape(ellipse(x, y, 4.5), GOLD, GOLD_SHADE, 3);
    // Flanged mace, as big as his head
    p.at(126, 120, 0.3, () => {
      p.rod('M0 36 L0 -44', '#7c4a26', 9);
      for (const a of [-1.15, -0.4, 0.4, 1.15]) p.at(0, -68, a, () => p.shape(path('M-8 0 L-10 -30 L0 -42 L10 -30 L8 0 Z'), c.metal, c.metalShade, 4));
      p.shape(path('M-26 -72 L26 -72 L18 -40 L-18 -40 Z'), c.metal, c.metalShade);
      p.shape(ellipse(0, -66, 15), GOLD, GOLD_SHADE, 4);
      p.rod('M-9 -38 L9 -38', GOLD, 6, 3);
    });
    p.shape(ellipse(121, 128, 12), c.metal, c.metalShade, 4);
  },
  tower(p, c) {
    // A helmet like a castle tower, and a gate for a shield
    p.shape(ellipse(40, 124, 22, 19), c.metal, c.metalShade).shape(ellipse(122, 122, 18, 16), c.metal, c.metalShade);
    torso(p, c, true);
    p.shape(path('M34 38 L126 38 L122 108 Q80 126 38 108 Z'), '#c9c2b8', '#968d88');
    p.shape(path('M24 6 L44 6 L44 20 L58 20 L58 6 L78 6 L78 20 L92 20 L92 6 L114 6 L114 20 L122 20 L122 6 L136 6 L134 46 L26 46 Z'), '#d8d2c8', '#a49b95');
    p.outline(path('M40 60 L58 60 M100 56 L118 56 M44 100 L60 100'), 3, '#968d88');
    p.shape(path('M52 68 Q88 58 122 68 L121 82 Q88 74 52 84 Z'), INK, undefined, 0);
    p.shape(ellipse(80, 74, 4.5, 3.5), '#ffe9a8', undefined, 0).shape(ellipse(106, 72, 4.5, 3.5), '#ffe9a8', undefined, 0);
    p.shape(path('M72 6 L72 -26 L100 -18 L76 -8'), c.cloth, c.clothShade, 4);
    p.shape(path('M62 102 Q62 86 100 86 Q138 86 138 102 L138 160 L62 160 Z'), '#8a5a3a', '#5f3a22');
    p.outline(path('M81 88 L81 160 M100 86 L100 160 M119 88 L119 160'), 3.5, '#5f3a22');
    for (const y of [106, 140]) p.shape(rounded(60, y, 80, 10, 3), c.metal, c.metalShade, 4);
    for (const x of [70, 100, 130]) for (const y of [111, 145]) p.shape(ellipse(x, y, 3), GOLD, undefined, 2);
    p.shape(ellipse(100, 126, 8), 'rgba(0,0,0,0)', undefined, 7).outline(ellipse(100, 126, 8), 3.5, GOLD);
  },
  viking(p, c) {
    // Fur collar, long blond beard in two braids, horned helmet
    p.shape(path('M42 122 L30 112 L42 104 L40 92 L120 92 L118 104 L132 112 L118 122 L120 134 L100 128 L80 138 L60 128 L42 134 Z'), '#a98a6a', '#7a6049', 4);
    torso(p, c);
    p.shape(path('M40 118 L52 106 L108 106 L120 118 L108 126 L96 118 L80 128 L64 118 L52 126 Z'), '#c4a684', '#94785c', 4);
    p.shape(path('M38 62 C10 62 -4 36 6 8 C14 34 28 38 46 40 Z'), '#fff4d8', '#d8c39a').shape(path('M122 62 C150 62 164 36 154 8 C146 34 132 38 114 40 Z'), '#fff4d8', '#d8c39a');
    face(p, 'fierce');
    p.shape(path('M40 90 Q54 104 68 102 Q82 96 96 102 Q110 104 121 90 Q124 118 104 126 L106 150 L96 160 L88 148 L88 128 L74 128 L74 148 L64 160 L56 150 L58 126 Q38 116 40 90 Z'), '#f4c34a', '#c98f22', 4);
    p.rod('M57 138 L74 138 M88 138 L105 138', c.cloth, 5, 2.5);
    p.outline(path('M76 111 Q86 105 98 111'), 3.5);
    p.shape(path('M36 76 C34 24 126 24 124 76 Q80 60 36 76 Z'), c.metal, c.metalShade);
    p.shape(path('M72 28 L88 28 L90 66 L70 66 Z'), GOLD, GOLD_SHADE, 4);
    p.shape(path('M34 78 Q80 54 126 78 L124 66 Q80 46 36 66 Z'), GOLD, GOLD_SHADE, 4);
    p.at(132, 112, 0.4, () => {
      p.rod('M0 38 L0 -50', WOOD, 7);
      p.shape(path('M-6 -52 C16 -66 40 -58 42 -34 C38 -10 22 -8 6 -20 L-6 -22 Z'), c.metal, c.metalShade);
    });
    hand(p, 126, 122);
    // Round shield with a painted cross of planks
    p.shape(ellipse(44, 130, 30, 30), c.cloth, c.clothShade);
    p.shape(path('M44 130 L44 100 A30 30 0 0 1 74 130 Z'), '#fff4d8', '#dcc79c', 0).shape(path('M44 130 L44 160 A30 30 0 0 1 14 130 Z'), '#fff4d8', '#dcc79c', 0);
    p.outline(ellipse(44, 130, 30, 30), 9).outline(ellipse(44, 130, 28, 28), 4, c.metal);
    p.shape(ellipse(44, 130, 10), c.metal, c.metalShade, 4);
  },

  crossbowcav(p, c) {
    horse(p, c, 'white');
    rider(p, () => {
      torso(p, c);
      face(p);
      // Deep riding hood with a scarf blowing back
      p.shape(path('M40 108 C14 96 0 112 -18 100 C-14 124 14 132 46 122 Z'), '#fff4d8', '#e0c896', 4);
      p.shape(path('M32 106 C16 26 60 0 96 8 C132 16 134 60 126 98 C122 76 112 66 98 64 Q74 58 58 70 C48 80 46 94 50 114 Z'), c.cloth, c.clothShade);
      p.rod('M44 116 Q80 130 112 116', '#fff4d8', 9, 3);
      p.at(112, 122, -0.1, () => {
        p.rod('M-34 6 L40 -2', WOOD, 10);
        p.rod('M30 -40 C52 -24 52 18 32 32', '#c0392b', 7);
        p.outline(path('M31 -40 L4 -2 L33 32'), 3, '#f4ead2');
        p.rod('M6 -2 L56 -6', '#f7d774', 3.5, 2.5);
        p.shape(path('M52 -14 L68 -7 L53 2 Z'), c.metal, c.metalShade, 3.5);
      });
      hand(p, 96, 126); hand(p, 124, 124);
    });
  },

  crossbow(p, c) {
    torso(p, c);
    face(p, 'fierce');
    p.shape(path('M46 60 C48 24 112 24 114 60 Z'), c.metal, c.metalShade);
    p.shape(path('M18 70 C36 50 124 50 142 70 C124 76 104 66 80 66 C56 66 36 76 18 70 Z'), c.metal, c.metalShade);
    p.rod('M80 30 L80 56', c.metalShade, 3, 2);
    p.outline(path('M42 74 Q46 108 74 118'), 4, '#6b4a30');
    p.at(98, 130, -0.12, () => {
      p.rod('M-34 6 L38 -2', WOOD, 9);
      p.rod('M28 -34 C48 -20 48 14 30 28', c.metal, 6);
      p.outline(path('M29 -34 L4 -2 L31 28'), 2.5, '#f4ead2');
      p.rod('M6 -2 L50 -5', '#f7d774', 3.5, 2.5);
      p.shape(path('M46 -13 L62 -6 L47 3 Z'), c.metal, c.metalShade, 3.5);
    });
    hand(p, 84, 136); hand(p, 112, 134);
  },
  repeater(p, c) {
    // A quiver full of spare bolts
    p.at(38, 112, -0.4, () => { p.shape(rounded(-13, -24, 26, 48, 6), c.leather, c.leatherShade, 4); for (const x of [-8, -1, 6]) p.shape(path(`M${x - 3} -24 L${x} -44 L${x + 4} -24 Z`), '#fff4d8', undefined, 3); });
    torso(p, c);
    p.rod('M58 114 L104 146', c.leather, 8, 2.5);
    face(p);
    // Leather cap with ear flaps
    p.shape(path('M38 74 C34 22 126 22 122 74 Q80 56 38 74 Z'), c.leather, c.leatherShade);
    p.shape(path('M38 70 L32 108 Q42 114 50 106 L52 68 Z'), c.leather, c.leatherShade, 4).shape(path('M122 70 L128 104 Q120 112 113 104 L110 68 Z'), c.leather, c.leatherShade, 4);
    p.rod('M40 68 Q80 50 120 68', '#fff4d8', 8, 3);
    p.shape(path('M96 40 C108 14 124 10 132 16 C128 32 118 44 104 52 Z'), c.cloth, c.clothShade, 4);
    // Crossbow with a box magazine and a lever
    p.at(100, 128, -0.1, () => {
      p.rod('M-36 10 L44 0', WOOD, 10);
      p.rod('M32 -36 C52 -22 52 18 34 32', c.metal, 7);
      p.outline(path('M33 -36 L0 0 L35 32'), 2.5, '#f4ead2');
      p.shape(path('M-10 -36 L24 -40 L27 -4 L-7 0 Z'), c.cloth, c.clothShade, 4);
      for (const y of [-29, -20, -11]) p.rod(`M-4 ${y} L19 ${y - 3}`, '#f7d774', 3, 2);
      p.rod('M-16 -2 L-24 -30', c.metal, 5, 3);
      for (const y of [-6, 3]) p.rod(`M30 ${y} L58 ${y - 3}`, '#f7d774', 3, 2);
    });
    hand(p, 78, 110); hand(p, 114, 134);
  },
  arbalest(p, c) {
    torso(p, c, true);
    face(p, 'fierce');
    // Flat cap pulled over one ear, with a long feather
    p.shape(path('M56 40 C38 8 8 6 -4 28 C18 24 36 36 50 56 Z'), '#fff4d8', '#e0c896');
    p.shape(path('M28 70 C20 34 66 12 104 22 C136 30 140 52 128 68 Q82 50 36 78 Q30 78 28 70 Z'), c.cloth, c.clothShade);
    p.rod('M38 72 Q80 54 124 66', c.leather, 8, 3);
    p.shape(ellipse(56, 58, 7), GOLD, GOLD_SHADE, 3.5);
    // A steel crossbow nearly as big as he is, with a crank
    p.at(96, 126, -0.08, () => {
      p.rod('M-48 10 L52 0', '#7c4a26', 13);
      p.rod('M36 -52 C66 -34 68 18 40 34', c.metal, 11);
      p.outline(path('M37 -52 L-8 0 L41 34'), 3.5, '#f4ead2');
      p.rod('M-4 0 L72 -7', '#8d5a3c', 6, 3);
      p.shape(path('M66 -20 L92 -9 L68 5 Z'), c.metal, c.metalShade, 4);
      p.shape(ellipse(-26, 6, 12), c.metal, c.metalShade, 4).rod('M-26 6 L-38 -10', GOLD, 5, 3);
    });
    hand(p, 62, 122); hand(p, 116, 136);
  },
  sniper(p, c) {
    // Leafy cloak
    p.shape(path('M46 108 L26 118 L32 130 L18 142 L34 146 L34 160 L66 152 Z'), '#7d9a54', '#55703a', 4);
    torso(p, c);
    face(p);
    // Soft tan hat with leaves, and a spyglass over one eye
    p.shape(path('M36 66 C38 22 116 18 122 60 Z'), '#cda66a', '#9d7a43');
    p.shape(path('M14 76 C34 50 126 44 146 68 Q148 76 138 76 Q80 60 24 84 Q14 84 14 76 Z'), '#cda66a', '#9d7a43');
    p.rod('M40 62 Q80 46 120 56', c.cloth, 9, 3);
    for (const [x, y, a] of [[50, 44, -0.8], [64, 34, -0.2], [54, 30, -1.2]]) p.at(x, y, a, () => p.shape(path('M0 6 C-10 -6 -6 -20 0 -26 C6 -20 10 -6 0 6 Z'), '#8fb35c', '#5f8240', 3.5));
    p.rod('M44 74 L92 86', '#6b4a30', 4, 2);
    p.shape(path('M92 78 L116 74 L118 100 L94 98 Z'), GOLD, GOLD_SHADE, 4).shape(ellipse(118, 87, 7, 13), '#9fe0f5', '#5fb6da', 4);
    // A very long crossbow with a sight on top
    p.at(98, 132, -0.14, () => {
      p.shape(path('M-52 2 L-24 -4 L-20 10 L-48 22 Z'), '#7c4a26', undefined, 4);
      p.rod('M-28 4 L78 -4', WOOD, 8);
      p.rod('M62 -30 C80 -18 80 12 64 22', c.metal, 6);
      p.outline(path('M63 -30 L30 -2 L65 22'), 2.5, '#f4ead2');
      p.rod('M-8 -14 L30 -17', '#6d747d', 7, 3.5).rod('M0 -8 L0 0 M22 -10 L22 -2', '#6d747d', 3, 2);
      p.rod('M30 -3 L92 -8', '#f7d774', 3, 2);
      p.shape(path('M88 -15 L104 -9 L89 -1 Z'), c.metal, c.metalShade, 3);
    });
    hand(p, 80, 138); hand(p, 118, 130);
  },

  wizard(p, c) {
    torso(p, c);
    p.shape(path('M40 118 Q80 104 120 118 L124 134 Q80 118 36 134 Z'), GOLD, GOLD_SHADE, 4);
    // Deep hood and a long white beard
    p.shape(path('M28 108 C10 34 62 2 96 -14 C100 6 146 40 132 106 Q80 134 28 108 Z'), c.cloth, c.clothShade);
    p.shape(path('M44 98 C38 52 66 44 84 44 C106 44 124 56 118 98 Q82 118 44 98 Z'), SKIN, SKIN_SHADE, 4);
    for (const x of [72, 99]) { p.shape(ellipse(x, 82, 5, 8), INK, undefined, 0); p.shape(ellipse(x + 2, 79, 1.8, 2.6), '#fff', undefined, 0); }
    p.outline(path('M60 68 Q70 60 80 67 M92 67 Q102 60 111 68'), 6, '#f1f0fa');
    p.shape(path('M46 94 Q62 108 76 98 Q86 92 96 98 Q108 106 118 94 Q120 122 98 134 L84 158 L70 134 Q44 122 46 94 Z'), '#f1f0fa', '#bdbbd6', 4);
    p.shape(path('M80 8 L85 20 L98 22 L88 31 L91 44 L80 37 L69 44 L72 31 L62 22 L75 20 Z'), GOLD, GOLD_SHADE, 3.5);
    // Three glowing arrows hover above his palm
    for (const [y, x] of [[84, 128], [102, 138], [120, 130]]) p.at(x, y, -0.2, () => { p.rod('M-24 0 L10 0', '#8fe4ff', 5, 3); p.shape(path('M8 -10 L26 0 L8 10 L13 0 Z'), '#c9f4ff', '#58bfe8', 3.5); });
    hand(p, 120, 138);
  },
  swift(p, c) {
    p.at(130, 114, 0.2, () => {
      p.rod('M0 46 L0 -40', '#f1f0fa', 6);
      // A comet with a tail
      p.shape(path('M-46 -46 C-30 -62 -14 -70 6 -72 L2 -46 C-14 -50 -30 -48 -46 -46 Z'), '#7ff0ff', '#35bfe0', 4);
      p.shape(path('M8 -82 L14 -66 L30 -62 L16 -52 L18 -36 L6 -46 L-8 -40 L-4 -54 L-14 -66 L2 -67 Z'), '#fff7c2', GOLD, 4);
    });
    // Cape streaming back
    p.shape(path('M56 112 C30 104 14 118 -8 104 C-6 132 22 150 56 146 Z'), c.cloth, c.clothShade, 4);
    p.shape(ellipse(66, 155, 13, 8), c.leather, c.leatherShade, 4).shape(ellipse(96, 155, 13, 8), c.leather, c.leatherShade, 4);
    p.shape(path('M56 116 Q80 106 104 116 L112 148 Q80 158 48 148 Z'), '#fffaf0', '#dccfb4');
    p.rod('M54 136 Q80 146 108 136', c.cloth, 6, 3);
    face(p);
    // White winged helmet
    p.shape(path('M42 52 C22 50 4 34 0 8 C16 18 30 18 44 26 C34 14 34 6 36 -4 C50 14 62 22 64 40 Z'), '#fffaf0', '#c9d6e6');
    p.shape(path('M36 86 C28 22 132 22 124 86 L112 82 Q104 66 80 64 Q56 66 48 88 Z'), '#fffaf0', '#dccfb4');
    p.shape(path('M76 28 L88 28 L90 62 L82 74 L74 62 Z'), c.cloth, c.clothShade, 4);
    p.shape(path('M40 78 Q80 50 122 76 L120 66 Q80 42 42 66 Z'), GOLD, GOLD_SHADE, 4);
    hand(p, 122, 128);
  },

  pike(p, c) {
    p.at(118, 120, 0.42, () => {
      p.rod('M0 46 L0 -92', WOOD, 6);
      p.shape(path('M3 -86 L38 -76 L6 -58 Z'), c.cloth, c.clothShade, 4);
      p.shape(path('M0 -128 L12 -100 L0 -86 L-12 -100 Z'), c.metal, c.metalShade);
    });
    torso(p, c);
    face(p, 'fierce');
    // Pointed helmet with nose and cheek guards
    p.shape(path('M36 80 C34 40 66 26 80 4 C94 26 126 40 124 80 L108 72 L52 72 Z'), c.metal, c.metalShade);
    p.shape(path('M36 78 L52 72 L56 104 Q42 104 37 92 Z'), c.metal, c.metalShade);
    p.shape(path('M83 68 L95 68 L92 94 L86 94 Z'), c.metal, undefined, 4);
    p.rod('M38 70 Q80 58 122 70', c.cloth, 7, 3);
    hand(p, 110, 134);
  },
  archer(p, c) {
    torso(p, c);
    face(p);
    // Hood with fox ears
    p.shape(path('M42 48 L34 10 L66 30 Z'), c.cloth, c.clothShade);
    p.shape(path('M98 28 L126 10 L122 50 Z'), c.cloth, c.clothShade);
    p.shape(path('M45 38 L42 22 L56 32 Z'), '#ffe6c9', undefined, 0);
    p.shape(path('M106 30 L119 21 L117 40 Z'), '#ffe6c9', undefined, 0);
    p.shape(path('M34 104 C22 30 136 20 126 102 C122 84 116 72 104 68 Q80 60 58 70 C48 78 44 90 46 110 Z'), c.cloth, c.clothShade);
    p.at(122, 122, 0.1, () => {
      p.outline(path('M-6 -46 L-6 46'), 2.5, '#f4ead2');
      p.rod('M-6 -46 C26 -34 26 34 -6 46', WOOD, 6);
      p.rod('M-34 0 L22 0', '#e8d2a4', 3, 2.5);
      p.shape(path('M20 -8 L36 0 L20 8 Z'), c.metal, c.metalShade, 4);
    });
    hand(p, 104, 124);
  },
  heavy(p, c) {
    p.shape(ellipse(48, 126, 18, 15), c.metal, c.metalShade);
    torso(p, c, true);
    // Great helm: one eye slit and a crest
    p.shape(path('M70 26 C78 -2 116 2 128 34 C112 26 98 28 92 34 Z'), c.cloth, c.clothShade);
    p.shape(path('M34 46 Q80 14 126 46 L122 104 Q80 126 38 104 Z'), c.metal, c.metalShade);
    p.shape(path('M52 70 Q88 60 124 70 L123 84 Q88 76 52 86 Z'), INK, undefined, 0);
    p.shape(ellipse(80, 76, 4.5, 3.5), '#ffe9a8', undefined, 0);
    p.shape(ellipse(106, 74, 4.5, 3.5), '#ffe9a8', undefined, 0);
    p.outline(path('M88 88 L88 112'), 4);
    for (const [x, y] of [[72, 98], [76, 107], [101, 98], [98, 107]]) p.shape(ellipse(x, y, 2.5), INK, undefined, 0);
    p.at(124, 122, 0.34, () => {
      p.rod('M0 34 L0 -50', WOOD, 7);
      p.shape(rounded(-25, -76, 50, 32, 7), c.metal, c.metalShade);
      p.shape(rounded(-7, -78, 14, 36, 3), GOLD, GOLD_SHADE, 4);
    });
    p.shape(ellipse(118, 128, 12), c.metal, c.metalShade, 4);
  },
  mage(p, c) {
    p.at(126, 120, 0.12, () => {
      p.rod('M0 40 L0 -50', WOOD, 6);
      p.shape(path('M0 -96 C20 -74 20 -48 0 -46 C-20 -48 -18 -70 -8 -76 C-6 -68 -2 -68 0 -96 Z'), '#ff9d2e', '#f0621d');
      p.shape(path('M1 -72 C9 -62 8 -52 0 -51 C-8 -53 -6 -62 1 -72 Z'), '#ffe27a', undefined, 0);
    });
    torso(p, c);
    face(p);
    // Round glasses and a big floppy pointed hat
    p.outline(ellipse(74, 91, 13), 3.5).outline(ellipse(102, 91, 12), 3.5);
    p.shape(path('M40 66 C48 34 60 14 34 -2 C70 -2 104 20 120 66 Z'), c.cloth, c.clothShade);
    p.shape(path('M16 70 Q80 38 144 68 Q82 88 16 70 Z'), c.cloth, c.clothShade);
    p.rod('M42 60 Q80 46 118 58', GOLD, 7, 3);
    hand(p, 122, 132);
  },
  shield(p, c) {
    torso(p, c, true);
    face(p, 'fierce');
    // Flat-topped iron helmet, with a shield covering most of the body
    p.shape(path('M38 76 L42 34 Q80 20 118 34 L122 76 Q80 62 38 76 Z'), c.metal, c.metalShade);
    p.rod('M38 72 Q80 58 122 72', c.cloth, 8, 3);
    p.shape(path('M84 64 L95 64 L93 92 L87 92 Z'), c.metal, undefined, 4);
    for (const [x, y] of [[56, 46], [80, 40], [104, 46]]) p.shape(ellipse(x, y, 3), GOLD, undefined, 2.5);
    p.shape(path('M78 92 Q106 82 136 92 L138 134 Q128 156 107 162 Q84 156 76 134 Z'), GOLD, GOLD_SHADE);
    p.shape(path('M86 98 Q106 91 128 98 L129 132 Q121 148 107 153 Q92 148 85 132 Z'), c.cloth, c.clothShade, 4);
    p.shape(path('M102 98 L112 98 L112 114 L124 114 L124 124 L112 124 L112 144 L102 144 L102 124 L90 124 L90 114 L102 114 Z'), '#fff4d8', undefined, 0);
  },
  berserker(p, c) {
    // A second axe showing behind the back
    p.at(38, 112, -0.7, () => { p.rod('M0 30 L0 -26', WOOD, 6); p.shape(path('M-4 -34 C-28 -42 -32 -14 -24 -2 L-4 -12 Z'), c.metal, c.metalShade, 4); });
    p.shape(ellipse(66, 155, 13, 8), c.leather, c.leatherShade, 4).shape(ellipse(96, 155, 13, 8), c.leather, c.leatherShade, 4);
    p.shape(path('M56 116 Q80 106 104 116 L108 140 Q80 150 52 140 Z'), SKIN, SKIN_SHADE);
    p.shape(path('M52 136 Q80 146 108 136 L112 152 Q80 160 48 152 Z'), c.cloth, c.clothShade, 4);
    // Shaggy red hair and beard
    p.shape(path('M30 104 L16 88 L30 78 L14 58 L34 54 L28 30 L50 38 L58 14 L76 30 L96 10 L102 34 L126 24 L122 48 L142 54 L128 72 L140 90 L126 102 Z'), '#e8762c', '#b04f17');
    face(p, 'fierce');
    p.shape(path('M40 94 Q52 104 66 104 Q82 98 98 104 Q112 102 120 92 Q122 126 96 132 L88 124 L80 134 L70 124 Q42 124 40 94 Z'), '#e8762c', '#b04f17', 4);
    p.outline(path('M76 111 Q86 106 98 111'), 3.5);
    p.shape(path('M36 66 Q80 46 124 66 L122 78 Q80 60 38 78 Z'), c.cloth, c.clothShade, 4);
    p.outline(path('M112 86 L118 104'), 4, c.cloth);
    p.at(126, 116, 0.45, () => {
      p.rod('M0 36 L0 -50', WOOD, 7);
      p.shape(path('M4 -56 C34 -70 42 -30 30 -10 L4 -24 Z'), c.metal, c.metalShade);
      p.shape(path('M-4 -56 C-34 -70 -42 -30 -30 -10 L-4 -24 Z'), c.metal, c.metalShade);
    });
    hand(p, 120, 126);
  },
  monk(p, c) {
    p.shape(ellipse(66, 155, 13, 8), c.leather, c.leatherShade, 4).shape(ellipse(96, 155, 13, 8), c.leather, c.leatherShade, 4);
    p.shape(path('M54 116 Q80 106 106 116 L114 150 Q80 160 46 150 Z'), '#f3b23c', '#cc8420');
    p.shape(path('M96 110 L112 122 L74 156 L52 152 Z'), c.cloth, c.clothShade, 4);
    face(p, 'fierce');
    p.shape(path('M38 70 Q80 54 122 70 L121 81 Q80 65 39 81 Z'), c.cloth, c.clothShade, 4);
    p.shape(path('M40 72 L16 62 L20 76 L8 84 L38 82 Z'), c.cloth, c.clothShade, 4);
    for (const [x, y] of [[68, 52], [82, 48], [96, 52]]) p.shape(ellipse(x, y, 3), '#c98a58', undefined, 0);
    p.outline(path('M58 52 Q64 46 72 45'), 4, '#fff3df');
    for (let i = 0; i < 7; i++) p.shape(ellipse(56 + i * 8, 120 + Math.sin((i / 6) * Math.PI) * 11, 5), '#8a4b2a', undefined, 3);
    for (const [x, y, r] of [[36, 132, 14], [128, 124, 16]]) {
      p.shape(ellipse(x, y, r), SKIN, SKIN_SHADE);
      p.shape(path(`M${x - r} ${y + 2} Q${x} ${y + 8} ${x + r} ${y + 2} L${x + r - 3} ${y + 10} Q${x} ${y + 16} ${x - r + 3} ${y + 10} Z`), '#fff4d8', '#dcc79c', 3.5);
    }
  },
  flail(p, c) {
    torso(p, c, true);
    face(p, 'fierce');
    // Helmet with bat-ear horns
    p.shape(path('M34 60 L22 22 L52 42 Z'), GOLD, GOLD_SHADE).shape(path('M126 60 L138 22 L108 42 Z'), GOLD, GOLD_SHADE);
    p.shape(path('M35 100 C28 26 132 26 125 100 L108 106 L106 76 L94 74 L94 100 L84 102 L84 74 L58 76 L54 106 Z'), c.metal, c.metalShade);
    p.rod('M80 32 L80 56', c.cloth, 8, 3);
    p.at(118, 124, 0.1, () => {
      p.rod('M-6 30 L10 -22', WOOD, 8);
      for (const [x, y] of [[13, -32], [19, -41], [22, -52]]) p.shape(ellipse(x, y, 5, 6), c.metal, c.metalShade, 3);
      spikes(p, 24, -74, 17, 9, '#9aa3ad', '#6a737d');
    });
    p.shape(ellipse(114, 130, 11), c.metal, c.metalShade, 4);
  },

  lightcav(p, c) {
    horse(p, c, 'brown');
    rider(p, () => {
      torso(p, c);
      face(p);
      // Feathered hat worn at an angle
      p.shape(path('M96 34 C116 -10 150 0 146 26 C130 16 116 26 108 42 Z'), '#fff4d8', '#e0c896');
      p.shape(path('M38 66 C36 30 74 16 118 36 L122 62 Q80 46 38 66 Z'), c.cloth, c.clothShade);
      p.shape(path('M26 70 Q78 42 138 62 Q84 72 28 78 Z'), c.leather, c.leatherShade);
      p.at(124, 118, 0.75, () => { p.shape(path('M-5 -8 C-12 -40 -2 -70 16 -84 C10 -60 10 -36 6 -8 Z'), c.metal, c.metalShade, 5, [4, 0]); p.shape(rounded(-12, -10, 24, 8, 4), GOLD, GOLD_SHADE, 4); });
      hand(p, 120, 124);
    });
  },
  heavycav(p, c) {
    horse(p, c, 'black', true);
    rider(p, () => {
      torso(p, c, true);
      p.shape(path('M64 30 C50 -6 88 -24 122 0 C104 0 100 12 98 30 Z'), c.cloth, c.clothShade);
      p.shape(path('M36 64 C40 18 120 18 126 64 L132 92 L112 116 Q80 124 44 108 Z'), c.metal, c.metalShade);
      p.shape(path('M62 74 L132 82 L130 92 L64 88 Z'), INK, undefined, 0);
      p.outline(path('M100 96 L104 112 M88 96 L90 114 M112 97 L115 108'), 3.5);
    });
    p.at(104, 98, 1.18, () => {
      p.rod('M0 44 L0 -58', c.cloth, 8);
      p.outline(path('M-3 28 L3 20 M-3 8 L3 0 M-3 -12 L3 -20 M-3 -32 L3 -40'), 4, '#fff4d8');
      p.shape(path('M-14 -2 Q0 -14 14 -2 L10 8 L-10 8 Z'), c.metal, c.metalShade, 4);
      p.shape(path('M0 -84 L8 -56 L-8 -56 Z'), c.metal, c.metalShade, 4);
    });
  },

  longbow(p, c) {
    p.at(40, 118, -0.35, () => { p.shape(rounded(-9, -34, 18, 46, 6), c.leather, c.leatherShade, 4); for (const x of [-5, 1, 6]) p.shape(path(`M${x - 3} -34 L${x} -50 L${x + 3} -34 Z`), '#fff4d8', undefined, 3); });
    torso(p, c);
    face(p);
    // Long pointed hunter's hat
    p.shape(path('M34 72 C36 40 60 30 84 34 C110 30 138 40 156 66 C134 62 122 66 118 70 Q78 52 34 72 Z'), c.cloth, c.clothShade);
    p.shape(path('M28 78 C36 58 84 48 124 70 Q84 66 52 82 Z'), c.cloth, c.clothShade, 4);
    p.shape(path('M58 48 C36 30 26 8 34 -8 C48 6 62 22 68 44 Z'), '#ff8f6b', '#d45f3e');
    p.at(126, 96, 0.06, () => {
      p.outline(path('M-8 -78 L-8 74'), 2.5, '#f4ead2');
      p.rod('M-8 -78 C30 -50 30 46 -8 74', '#7c4a26', 7);
      p.rod('M8 -4 L8 12', c.cloth, 9, 3);
      p.rod('M-46 4 L22 4', '#e8d2a4', 3.5, 2.5);
      p.shape(path('M20 -5 L38 4 L20 13 Z'), c.metal, c.metalShade, 4);
    });
    hand(p, 104, 118);
  },
  musket(p, c) {
    torso(p, c);
    p.rod('M60 114 L102 148', '#fff4d8', 5, 2.5).rod('M100 114 L58 148', '#fff4d8', 5, 2.5);
    face(p);
    p.outline(path('M72 104 Q84 96 90 104 Q98 96 108 102'), 5, '#6b4025');
    // Tricorn
    p.shape(path('M22 62 C24 34 44 40 58 26 C72 14 96 14 108 28 C120 42 138 38 140 60 C120 54 104 70 82 70 C58 70 40 56 22 62 Z'), c.cloth, c.clothShade);
    p.outline(path('M28 58 C48 52 62 64 82 64 C102 64 118 50 134 55'), 5, GOLD);
    p.shape(ellipse(104, 40, 8), '#fff4d8', '#e0c896', 4).shape(ellipse(104, 40, 3), c.cloth, undefined, 0);
    p.at(92, 130, -0.2, () => {
      p.shape(path('M-50 2 L-22 -6 L-20 8 L-46 20 Z'), WOOD, '#7c4a26', 4);
      p.rod('M-24 2 L62 -4', WOOD, 8).rod('M-14 -5 L70 -10', '#6d747d', 5, 3);
      p.shape(path('M-12 -10 L-2 -20 L4 -8 Z'), GOLD, GOLD_SHADE, 3);
    });
    hand(p, 82, 136); hand(p, 114, 128);
  },
  bomber(p, c) {
    torso(p, c);
    p.rod('M56 118 L104 146', c.leather, 7, 2.5);
    for (const [x, y] of [[66, 126], [80, 134], [94, 142]]) p.shape(ellipse(x, y, 6), '#4b4550', '#2f2a35', 3);
    face(p);
    p.shape(path('M34 88 C28 26 132 26 126 86 L116 74 Q80 56 44 74 L42 104 Q34 100 34 88 Z'), c.leather, c.leatherShade);
    goggles(p, 56);
    p.shape(path('M44 112 Q80 126 114 110 L112 122 Q80 136 48 124 Z'), c.cloth, c.clothShade, 4);
    p.at(130, 88, 0.15, () => {
      p.shape(ellipse(0, 0, 23), '#4b4550', '#2f2a35');
      p.shape(ellipse(-8, -8, 6, 4, -0.6), '#8d8796', undefined, 0);
      p.shape(rounded(-7, -31, 14, 11, 3), '#7a7482', undefined, 4);
      p.rod('M0 -30 C2 -44 14 -42 14 -52', '#e8d2a4', 3, 2.5);
      p.shape(path('M14 -70 L18 -58 L30 -56 L20 -48 L22 -36 L13 -43 L3 -38 L7 -49 L-1 -57 L11 -59 Z'), '#ffd84a', '#ff9a2e', 3.5);
    });
    hand(p, 120, 110);
  },

  firewall(p, c) {
    torso(p, c);
    p.shape(path('M42 116 Q80 104 118 116 L122 134 Q80 120 38 134 Z'), c.cloth, c.clothShade, 4);
    // Only firelight shows inside the hood
    p.shape(path('M28 104 C16 46 48 34 56 6 C66 18 70 20 76 -8 C92 8 90 18 102 6 C110 34 146 46 132 104 Q80 132 28 104 Z'), '#ff8a2b', '#e4501b');
    p.shape(path('M36 104 C28 54 58 34 80 30 C104 34 134 54 124 104 Q80 126 36 104 Z'), c.cloth, c.clothShade);
    p.shape(path('M52 98 C46 64 68 56 82 56 C100 56 120 66 112 98 Q82 112 52 98 Z'), '#3a1a1c', undefined, 4);
    for (const x of [72, 98]) { p.shape(ellipse(x, 84, 6, 8), '#ffd84a', undefined, 0); p.shape(ellipse(x + 1, 86, 2.5, 4), '#ff6a1f', undefined, 0); }
    p.at(118, 126, 0, () => {
      p.shape(path('M0 -56 C22 -34 22 -8 0 -4 C-22 -8 -20 -30 -9 -38 C-7 -30 -3 -30 0 -56 Z'), '#ff9d2e', '#f0621d', 4);
      p.shape(path('M1 -34 C10 -22 9 -10 0 -9 C-9 -12 -6 -22 1 -34 Z'), '#ffe27a', undefined, 0);
      hand(p, 0, 4);
    });
  },
  frost(p, c) {
    p.at(128, 118, 0.12, () => { p.rod('M0 42 L0 -48', '#7fa7c9', 6); gem(p, 0, -64, 17, '#bdf0ff', '#6cc3ea'); gem(p, -15, -50, 8, '#e2faff', '#8fd6f2'); gem(p, 15, -50, 8, '#e2faff', '#8fd6f2'); });
    torso(p, c);
    face(p);
    // Ice crystal crown and a fur-lined hood
    p.shape(path('M36 104 C20 30 140 30 124 104 L108 108 C118 58 42 58 52 108 Z'), c.cloth, c.clothShade);
    p.outline(path('M50 106 C40 58 120 58 110 106'), 14).outline(path('M50 106 C40 58 120 58 110 106'), 8, '#fbfdff');
    for (const [x, y, r] of [[52, 36, 11], [80, 20, 15], [108, 36, 11]]) gem(p, x, y, r, '#c9f4ff', '#74cbef');
    p.rod('M40 48 Q80 28 120 48', '#dff6ff', 5, 3);
    hand(p, 122, 130);
  },
  thunder(p, c) {
    p.at(130, 114, 0.12, () => { p.rod('M0 46 L0 -44', '#5c5f8a', 7); p.shape(path('M6 -98 L-18 -62 L-3 -62 L-10 -36 L18 -74 L3 -74 Z'), '#ffe14a', '#f5a81c'); });
    torso(p, c);
    face(p, 'fierce');
    // Wild white hair and a long beard
    p.shape(path('M34 88 L12 84 L26 70 L6 54 L30 52 L20 28 L44 38 L46 14 L64 32 L80 6 L94 30 L114 12 L114 36 L138 26 L130 50 L152 54 L132 70 L146 84 L124 88 C120 68 104 62 80 62 C56 62 40 68 34 88 Z'), '#f1f0fa', '#bdbbd6');
    p.shape(path('M44 98 Q56 106 70 102 Q82 96 94 102 Q108 106 118 98 Q118 124 96 130 L82 154 L70 130 Q46 124 44 98 Z'), '#f1f0fa', '#bdbbd6', 4);
    p.shape(path('M38 66 Q80 46 122 66 L120 78 Q80 58 40 78 Z'), c.cloth, c.clothShade, 4);
    p.shape(path('M84 50 L72 68 L80 68 L76 80 L92 62 L83 62 Z'), '#ffe14a', undefined, 3);
    hand(p, 122, 128);
  },
  wind(p, c) {
    torso(p, c);
    p.shape(path('M54 116 C28 112 14 124 4 116 C10 138 34 140 56 130 Z'), '#d8f7ea', '#9adcc4', 4);
    face(p);
    // Swirl hat with a little curl at the tip
    p.shape(path('M40 64 C44 40 60 32 58 14 C56 -2 34 -4 30 8 C28 18 40 20 42 12 C48 26 26 32 20 14 C14 -12 60 -26 78 0 C92 20 112 36 120 64 Z'), c.cloth, c.clothShade);
    p.shape(path('M18 70 Q80 42 142 68 Q82 86 18 70 Z'), c.cloth, c.clothShade);
    p.rod('M42 60 Q80 48 118 58', '#d8f7ea', 6, 3);
    // Feather fan
    p.at(126, 124, 0.35, () => {
      for (const a of [-0.7, -0.35, 0, 0.35, 0.7]) p.at(0, 0, a, () => p.shape(path('M0 -8 C-13 -30 -9 -56 0 -66 C9 -56 13 -30 0 -8 Z'), '#e6fbf2', '#a4e2cb', 4));
      p.shape(ellipse(0, -6, 9), GOLD, GOLD_SHADE, 4);
      p.rod('M0 -2 L0 16', WOOD, 5, 3);
    });
    hand(p, 122, 132);
  },
  illusion(p, c) {
    torso(p, c);
    p.shape(path('M40 118 L52 108 L64 120 L80 110 L96 120 L108 108 L120 118 L106 132 L92 124 L80 136 L68 124 L54 132 Z'), '#ffd84a', '#d59a24', 4);
    face(p);
    // Half mask
    p.shape(path('M80 44 C116 40 128 66 122 94 C116 116 96 122 82 120 L82 44 Z'), '#fff8ea', '#dccdb2', 4);
    p.outline(path('M92 90 Q101 80 112 90'), 4.5).outline(path('M90 104 Q102 114 112 102'), 4);
    // Two-horned jester's cap with bells
    p.shape(path('M80 60 C78 22 40 0 12 26 C6 34 8 46 14 50 C22 34 34 40 36 72 Q58 58 80 60 Z'), c.cloth, c.clothShade);
    p.shape(path('M80 60 C82 22 120 0 148 26 C154 34 152 46 146 50 C138 34 126 40 124 72 Q102 58 80 60 Z'), '#9b6bd6', '#6f45a8');
    for (const x of [13, 147]) p.shape(ellipse(x, 54, 8), GOLD, GOLD_SHADE, 4);
    p.at(130, 118, 0, () => { p.shape(ellipse(0, 0, 17), '#d3b1ff', '#9b6bd6', 4); p.shape(ellipse(-5, -6, 5, 3.5, -0.5), '#fff', undefined, 0); });
    hand(p, 122, 136);
  },

  priest(p, c) {
    p.at(130, 112, 0.08, () => { p.rod('M0 48 L0 -44', GOLD, 6); p.outline(ellipse(0, -62, 16), 14).outline(ellipse(0, -62, 16), 6, GOLD); p.shape(ellipse(0, -62, 6), '#ff8fa3', '#d85b75', 3); });
    p.shape(ellipse(66, 155, 13, 8), c.leather, c.leatherShade, 4).shape(ellipse(96, 155, 13, 8), c.leather, c.leatherShade, 4);
    p.shape(path('M56 116 Q80 106 104 116 L114 150 Q80 160 46 150 Z'), '#fffaf0', '#dccfb4');
    p.shape(path('M64 112 L74 112 L72 154 L58 153 Z'), c.cloth, c.clothShade, 3.5).shape(path('M96 112 L86 112 L88 154 L102 153 Z'), c.cloth, c.clothShade, 3.5);
    face(p);
    p.shape(path('M42 66 C38 34 54 8 80 -6 C106 8 122 34 118 66 Q80 52 42 66 Z'), '#fffaf0', '#dccfb4');
    p.rod('M41 62 Q80 48 119 62', c.cloth, 9, 3);
    p.shape(path('M80 14 L85 26 L97 30 L85 35 L80 47 L75 35 L63 30 L75 26 Z'), GOLD, GOLD_SHADE, 3.5);
    hand(p, 122, 130);
  },
  necro(p, c) {
    p.at(130, 114, 0.12, () => {
      p.rod('M0 46 L0 -36', '#4a4152', 6);
      p.shape(path('M-15 -52 C-17 -76 17 -76 15 -52 L9 -46 L9 -36 L-9 -36 L-9 -46 Z'), '#f2ecd9', '#c4b999', 4);
      p.shape(ellipse(-5.5, -54, 4, 5), '#5bd66b', undefined, 2).shape(ellipse(6.5, -54, 4, 5), '#5bd66b', undefined, 2);
    });
    torso(p, c);
    p.shape(path('M40 116 Q80 100 120 116 L128 152 L112 144 L98 156 L82 146 L66 156 L50 144 L32 152 Z'), '#4e4359', '#352c40');
    p.shape(path('M28 104 C14 40 56 16 80 -2 C104 16 146 40 132 104 Q80 134 28 104 Z'), '#5d5069', '#40354c');
    p.outline(path('M40 96 C32 50 62 34 80 22 C98 34 128 50 120 96'), 4, c.cloth);
    p.shape(path('M50 86 C46 54 66 50 82 50 C100 50 120 56 114 86 L106 98 L104 112 L62 112 L58 98 Z'), '#f2ecd9', '#c9bea0', 4);
    for (const x of [71, 97]) { p.shape(ellipse(x, 82, 9.5, 11), INK, undefined, 0); p.shape(ellipse(x, 83, 4, 5), '#6bf07c', undefined, 0); }
    p.shape(path('M84 92 L89 101 L79 101 Z'), INK, undefined, 0).outline(path('M72 104 L72 112 M82 105 L82 112 M92 104 L92 112'), 3);
    hand(p, 122, 130);
  },
  assassin(p, c) {
    p.shape(path('M44 112 C20 104 14 122 -4 114 C4 134 26 140 52 128 Z'), c.cloth, c.clothShade, 4);
    p.at(34, 128, -2.2, () => { p.shape(path('M-6 -8 L-5 -34 L0 -46 L5 -34 L6 -8 Z'), c.metal, c.metalShade, 4); p.shape(rounded(-11, -9, 22, 7, 3), GOLD, undefined, 3.5); });
    p.shape(ellipse(66, 155, 13, 8), '#3c3644', '#28232f', 4).shape(ellipse(96, 155, 13, 8), '#3c3644', '#28232f', 4);
    p.shape(path('M56 116 Q80 106 104 116 L108 148 Q80 158 52 148 Z'), '#4d4657', '#352f3e');
    p.rod('M54 138 Q80 147 106 138', c.cloth, 6, 2.5);
    face(p, 'fierce');
    // Only the eyes show above the mask
    p.shape(path('M34 82 C28 24 132 24 126 82 L122 76 Q80 60 38 78 Z'), '#4d4657', '#352f3e');
    p.shape(path('M36 92 Q82 108 124 92 C124 116 104 126 80 126 C56 126 38 114 36 92 Z'), '#4d4657', '#352f3e');
    p.rod('M38 66 Q80 46 122 66', c.cloth, 8, 3);
    p.shape(path('M90 46 L104 48 L102 62 L88 60 Z'), c.metal, c.metalShade, 3.5);
    p.at(126, 126, 0.95, () => { p.shape(path('M-6 -8 L-6 -40 L0 -54 L6 -40 L6 -8 Z'), c.metal, c.metalShade, 4); p.shape(rounded(-12, -9, 24, 7, 3), GOLD, undefined, 3.5); });
    hand(p, 122, 130);
  },
  engineer(p, c) {
    // Mines on the back
    p.at(36, 116, -0.3, () => spikes(p, 0, 0, 16, 8, '#5a5560', '#3b3642'));
    torso(p, c);
    p.rod('M60 112 L60 146 M100 112 L100 146', c.leather, 7, 2.5);
    face(p);
    // Yellow hard hat
    p.shape(path('M38 68 C36 22 124 22 122 68 Z'), '#ffc93c', '#dd9718');
    p.shape(path('M30 72 Q80 52 138 68 Q142 76 132 78 Q80 66 32 82 Q24 78 30 72 Z'), '#ffc93c', '#dd9718');
    p.rod('M80 30 L80 54', '#fff0b8', 9, 3);
    p.shape(ellipse(80, 60, 8), c.cloth, c.clothShade, 4);
    p.at(126, 114, 0.3, () => {
      p.rod('M0 38 L0 -34', WOOD, 7);
      p.shape(path('M-15 -36 L15 -36 L16 -58 Q0 -80 -16 -58 Z'), c.metal, c.metalShade);
      p.outline(path('M0 -40 L0 -60'), 3);
    });
    hand(p, 120, 128);
  },
  banner(p, c) {
    p.at(40, 116, -0.12, () => {
      p.rod('M0 42 L0 -112', WOOD, 6);
      p.shape(path('M-3 -108 C-30 -118 -34 -94 -62 -104 L-52 -78 L-62 -54 C-36 -44 -30 -66 -3 -56 Z'), c.cloth, c.clothShade);
      p.shape(path('M-28 -98 L-24 -86 L-12 -85 L-21 -77 L-18 -65 L-28 -72 L-38 -66 L-35 -78 L-44 -86 L-32 -87 Z'), GOLD, undefined, 3);
      p.shape(ellipse(0, -114, 7), GOLD, GOLD_SHADE, 4);
    }, 0.92);
    torso(p, c);
    face(p);
    // Round helmet with wings
    p.shape(path('M40 72 C38 26 122 26 120 72 Q80 56 40 72 Z'), GOLD, GOLD_SHADE);
    p.shape(path('M112 58 C118 34 134 22 152 20 C150 30 146 34 142 38 C146 38 146 42 138 50 C140 52 136 58 120 66 Z'), '#fffaf0', '#dccfb4', 4);
    p.rod('M40 68 Q80 54 120 68', c.cloth, 7, 3);
    p.at(122, 122, 0.9, () => { p.rod('M0 12 L0 -18', GOLD, 6, 3); p.shape(path('M-6 -16 L6 -16 L16 -44 L-16 -44 Z'), GOLD, GOLD_SHADE, 4); });
    hand(p, 118, 128);
  },
  skeleton(p, c) {
    for (const x of [68, 94]) p.rod(`M${x} 138 L${x} 154`, '#f2ecd9', 6, 3.5);
    p.shape(path('M58 116 Q80 108 102 116 L100 142 Q80 148 60 142 Z'), '#f2ecd9', '#c9bea0', 4);
    p.outline(path('M62 124 L98 124 M63 132 L97 132'), 3.5);
    p.shape(path('M56 134 Q80 142 104 134 L108 150 L96 146 L88 154 L78 146 L68 154 L60 146 L50 150 Z'), c.cloth, c.clothShade, 4);
    p.shape(path('M40 84 C36 40 124 40 120 84 L112 100 L108 116 L58 116 L52 100 Z'), '#f8f2df', '#cfc4a5');
    for (const x of [68, 98]) { p.shape(ellipse(x, 84, 11, 12), INK, undefined, 0); p.shape(ellipse(x + 1, 85, 3.5), '#6bf07c', undefined, 0); }
    p.shape(path('M83 94 L89 104 L77 104 Z'), INK, undefined, 0).outline(path('M70 107 L70 116 M82 108 L82 116 M94 107 L94 116'), 3);
    p.shape(path('M38 68 C36 26 124 26 122 68 L104 60 L98 70 L84 58 Q58 56 38 68 Z'), c.metal, c.metalShade);
    p.at(122, 128, 0.6, () => { p.shape(path('M-6 -8 L-7 -46 L0 -58 L4 -48 L1 -40 L7 -34 L6 -8 Z'), '#b9a98a', '#8d7d60', 4); p.shape(rounded(-13, -9, 26, 7, 3), c.leather, undefined, 3.5); });
    p.shape(ellipse(118, 132, 7), '#f2ecd9', '#c9bea0', 4);
  },
};

export function drawUnit(kind: UnitKind, team: Team): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(UNIT_W * RES, UNIT_H * RES);
  ctx.scale(RES, RES);
  // Leave some room for tall hats, spears and banners
  ctx.translate(UNIT_W / 2 - 80 * 0.82, UNIT_H * 0.17);
  ctx.scale(0.82, 0.82);
  RECIPES[kind](new Pen(ctx), PALETTES[team]);
  return canvas;
}

/** The crown above a boss, on an 80×64 canvas. */
export function drawCrown(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(160, 128);
  ctx.scale(2, 2);
  const p = new Pen(ctx);
  p.shape(path('M10 54 L6 18 L24 32 L40 8 L56 32 L74 18 L70 54 Q40 62 10 54 Z'), GOLD, GOLD_SHADE);
  p.shape(ellipse(40, 44, 6), '#ff5a5a', '#c23333', 3).shape(ellipse(22, 43, 4), '#6cd0ff', undefined, 3).shape(ellipse(58, 43, 4), '#6cd0ff', undefined, 3);
  for (const [x, y] of [[6, 16], [40, 7], [74, 16]]) p.shape(ellipse(x, y, 5), '#fff0b8', undefined, 3);
  return canvas;
}
