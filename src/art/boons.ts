import type { BoonId } from '../sim/dungeon.ts';
import { INK, Pen, ellipse, makeCanvas, path, rounded } from './pen.ts';

const FLAME = 'M50 10 C70 34 78 48 76 62 C74 78 62 86 50 86 C36 86 26 77 25 62 C24 50 32 44 34 32 C41 36 43 40 44 46 C51 36 53 24 50 10 Z';

/** Blessing icons on a 100×100 canvas. */
const ICONS: Record<BoonId, (p: Pen) => void> = {
  atk(p) {
    p.shape(rounded(12, 62, 76, 24, 6), '#8fa3b5', '#64788a');
    p.outline(path('M22 72 L46 72 M56 78 L76 78'), 3, '#c3d2de');
    p.at(52, 46, 0.7, () => { p.shape(path('M-7 -44 L0 -54 L7 -44 L7 8 L-7 8 Z'), '#eef3f6', '#b3c1cc', 4); p.shape(rounded(-16, 6, 32, 8, 3), '#f7c948', '#d59a24', 4); p.rod('M0 16 L0 24', '#a56d3b', 6, 3); });
  },
  hp(p) {
    p.shape(path('M30 20 L42 14 Q50 24 58 14 L70 20 L90 40 L78 54 L72 48 L72 86 L28 86 L28 48 L22 54 L10 40 Z'), '#e8674f', '#b94532');
    p.outline(path('M50 26 L50 84 M34 40 L44 40 M56 40 L66 40 M34 56 L44 56 M56 56 L66 56 M34 71 L44 71 M56 71 L66 71'), 3.5, '#8f2f22');
  },
  ward(p) {
    p.shape(path('M50 10 L84 22 C86 56 74 78 50 92 C26 78 14 56 16 22 Z'), '#c9d4dd', '#8fa0b0');
    p.shape(path('M50 24 L70 31 C71 54 64 67 50 77 C36 67 29 54 30 31 Z'), '#4a8fe0', '#2f66b0', 4);
  },
  haste(p) {
    p.shape(path('M28 18 L72 18 C72 40 56 44 56 50 C56 56 72 60 72 82 L28 82 C28 60 44 56 44 50 C44 44 28 40 28 18 Z'), '#e4f4fb', '#b4d6e6');
    p.shape(path('M35 30 L65 30 Q60 42 50 47 Q40 42 35 30 Z'), '#f7c948', undefined, 0).shape(path('M34 80 Q50 58 66 80 Z'), '#f7c948', undefined, 0);
    p.shape(rounded(20, 10, 60, 11, 4), '#a56d3b', '#744723', 4).shape(rounded(20, 79, 60, 11, 4), '#a56d3b', '#744723', 4);
  },
  knock(p) {
    p.shape(path('M26 60 C16 28 30 12 54 14 C82 14 90 34 82 52 C78 64 70 68 68 70 L32 70 Z'), '#e8503c', '#ae3224');
    p.shape(path('M24 56 C8 52 8 30 24 32 C34 34 40 44 36 54 Z'), '#e8503c', '#ae3224', 4);
    p.shape(rounded(28, 68, 44, 20, 5), '#fff4e0', '#dcc9a6', 4);
    p.outline(path('M50 24 Q64 22 70 32'), 4, '#ff9d8a');
  },
  leech(p) {
    p.shape(path('M22 14 L52 14 C54 44 46 68 32 84 C24 62 20 38 22 14 Z'), '#fffdf5', '#d8cdb8');
    p.at(68, 62, 0, () => p.shape(path('M0 -28 C16 -6 20 4 18 12 C16 24 -16 24 -18 12 C-20 4 -16 -6 0 -28 Z'), '#e2332b', '#a81f1f', 4));
  },
  thorns(p) {
    const spikes = Array.from({ length: 11 }, (_, i) => { const a = Math.PI * (1.02 + (i / 10) * 0.96), b = a + 0.14, c = a - 0.14; return `M${50 + Math.cos(c) * 26} ${70 + Math.sin(c) * 26} L${50 + Math.cos(a) * 54} ${70 + Math.sin(a) * 54} L${50 + Math.cos(b) * 26} ${70 + Math.sin(b) * 26} Z`; });
    for (const s of spikes) p.shape(path(s), '#8a6f5c', '#64503f', 3.5);
    p.shape(path('M16 78 C14 50 32 38 50 38 C70 38 84 52 88 72 C90 82 80 84 72 84 L26 84 C20 84 16 82 16 78 Z'), '#b08a68', '#856446');
    p.shape(path('M62 58 C78 56 88 66 92 76 C88 84 74 84 64 82 Z'), '#f2d3ac', '#d6ad80', 4);
    p.shape(ellipse(74, 68, 3, 4), INK, undefined, 0).shape(ellipse(91, 76, 4), INK, undefined, 0);
  },
  rope(p) {
    p.rod('M50 8 L50 30', '#d9b06a', 8, 4);
    p.rod('M50 38 C26 38 18 54 22 68 C28 90 72 90 78 68 C82 54 74 38 50 38', '#d9b06a', 11, 4);
    p.outline(path('M27 52 L35 58 M22 66 L32 66 M31 82 L36 73 M50 88 L50 78 M69 82 L64 73 M78 66 L68 66 M73 52 L65 58'), 3, '#9a7136');
    p.shape(rounded(39, 26, 22, 18, 5), '#c08f48', '#8f6528', 4);
  },
  burst(p) {
    p.shape(path('M22 30 Q50 20 78 30 L82 60 L78 88 Q50 98 22 88 L18 60 Z'), '#c0673a', '#8b4220');
    p.shape(ellipse(50, 30, 28, 9), '#e0a066', '#b87840', 4);
    p.outline(path('M20 46 Q50 57 80 46 M20 74 Q50 85 80 74'), 6, '#4a3a34');
    p.rod('M50 30 C50 18 60 20 62 12', '#e8d2a4', 3.5, 2.5);
    p.shape(path('M64 2 L68 9 L76 7 L71 14 L77 20 L69 19 L66 27 L62 19 L54 20 L60 13 L55 6 L62 8 Z'), '#ffd84a', '#ff9a2e', 3);
  },
  chase(p) {
    p.rod('M14 18 L40 36', '#d9a868', 5, 3).rod('M86 18 L60 36', '#d9a868', 5, 3);
    p.shape(path('M18 42 L82 42 L76 84 Q50 94 24 84 Z'), '#e8503c', '#ae3224');
    p.outline(path('M20 48 L36 86 L50 50 L64 86 L80 48'), 4, '#ffe08a');
    p.shape(ellipse(50, 42, 33, 11), '#fff4e0', '#e2cfa8');
  },
  lead(p) {
    p.shape(path('M10 46 L30 42 L78 16 Q90 46 78 78 L30 58 L10 56 Z'), '#f7c948', '#d59a24');
    p.shape(ellipse(80, 47, 9, 31), '#b5811c', '#8a5f10', 4);
    p.rod('M34 58 C34 78 52 78 52 66', '#d59a24', 5, 3);
  },
  gold(p) {
    p.shape(path('M16 48 L84 48 Q86 84 62 88 L38 88 Q14 84 16 48 Z'), '#8f7bd0', '#6451a4');
    for (const [x, y] of [[32, 40], [52, 34], [70, 41], [43, 24], [61, 22]]) p.shape(ellipse(x, y, 13, 11), '#ffd84a', '#d99a1f', 4);
    p.shape(rounded(10, 44, 80, 12, 6), '#b3a2ea', '#8472c2', 4);
  },
  soup(p) {
    p.outline(path('M36 30 C30 22 42 18 36 8 M52 30 C46 22 58 18 52 8 M68 30 C62 22 74 18 68 8'), 5, '#a7988a');
    p.shape(path('M10 46 L90 46 C88 74 72 88 50 88 C28 88 12 74 10 46 Z'), '#e6b673', '#b98443');
    p.shape(ellipse(50, 46, 40, 11), '#ff9d4a', '#e07a2a');
    for (const [x, y, c] of [[36, 45, '#7cbf4b'], [54, 48, '#fff4d8'], [68, 44, '#7cbf4b']] as const) p.shape(ellipse(x, y, 5, 3.5), c, undefined, 2);
  },
  lamp(p) {
    p.outline(path('M34 22 Q50 2 66 22'), 5);
    p.shape(path('M28 30 L72 30 L78 78 L22 78 Z'), '#e2fff2', '#a4ead2');
    p.at(27, 34, 0, () => p.shape(path(FLAME), '#63dcc4', '#2a9c96', 6), 0.46);
    p.shape(path('M24 30 L36 16 L64 16 L76 30 Z'), '#5d5563', '#3f3845').shape(rounded(16, 76, 68, 13, 4), '#5d5563', '#3f3845');
  },
  ally(p) {
    p.shape(path('M22 88 Q22 60 50 60 Q78 60 78 88 Z'), '#7cbf4b', '#569335');
    p.shape(ellipse(50, 42, 25, 24), '#ffd9b0', '#eab184');
    p.shape(path('M22 38 C20 8 80 8 78 38 Q50 26 22 38 Z'), '#a56d3b', '#744723');
    p.shape(ellipse(42, 46, 3.4, 5), INK, undefined, 0).shape(ellipse(59, 46, 3.4, 5), INK, undefined, 0).outline(path('M45 56 Q51 61 57 56'), 3);
    p.shape(path('M72 6 L86 6 L86 16 L96 16 L96 30 L86 30 L86 40 L72 40 L72 30 L62 30 L62 16 L72 16 Z'), '#ffe27a', '#f7b52e', 4);
  },
};

export function drawBoon(id: BoonId): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(160, 160);
  ctx.scale(1.6, 1.6);
  ICONS[id](new Pen(ctx));
  return canvas;
}
