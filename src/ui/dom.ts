import { drawIsland, drawSea } from '../art/scenery.ts';
import { drawUnit } from '../art/units.ts';
import { t } from '../i18n.ts';
import { Island, type Liquid, type MapDef } from '../sim/island.ts';
import type { UnitKind } from '../sim/units.ts';
import type { Team } from '../sim/world.ts';
import { sfx } from '../game/audio.ts';

type Child = Node | string | null | false;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.append(...children.filter((c): c is Node | string => c !== null && c !== false));
  return el;
}

export function button(className: string, onClick: () => void, ...children: Child[]): HTMLButtonElement {
  const b = h('button', className, ...children);
  b.onclick = () => { if (!b.disabled) { sfx.click(); onClick(); } };
  return b;
}

/** The name on a small card: wraps at spaces, and shrinks if the longest word still does not fit (see .fit in style.css). */
export function label(text: string): HTMLElement {
  const width = (word: string) => [...word].reduce((sum, c) => sum + (c > '\u2e80' ? 1.02 : c === '\u00a0' ? 0.3 : c < 'A' ? 0.58 : 0.64), 0);
  const el = h('small', 'fit', text);
  el.style.setProperty('--n', Math.max(...text.split(' ').map(width)).toFixed(2));
  return el;
}

/** A level such as "Lv 11", kept on one line. */
export const levelLabel = (n: number) => label(t('Lv {n}', { n }).replaceAll(' ', '\u00a0'));

const faces = new Map<string, string>();
export function faceUrl(kind: UnitKind, team: Team = 0): string {
  const key = `${kind}-${team}`;
  let url = faces.get(key);
  if (!url) faces.set(key, (url = drawUnit(kind, team).toDataURL()));
  return url;
}

export function face(kind: UnitKind, team: Team = 0, className = 'face'): HTMLImageElement {
  const img = h('img', `${className} team${team}`);
  img.src = faceUrl(kind, team);
  img.alt = '';
  img.draggable = false;
  return img;
}

const thumbs = new Map<string, string>();
/** Island thumbnail. Drawn once, then kept. */
export function islandUrl(map: MapDef, key: string, res = 0.32): string {
  let url = thumbs.get(`${key}@${res}`);
  if (!url) thumbs.set(`${key}@${res}`, (url = drawIsland(new Island(map), res).toDataURL()));
  return url;
}

const seas = new Map<Liquid, string>();
export function seaUrl(liquid: Liquid = 'water'): string {
  let url = seas.get(liquid);
  if (!url) seas.set(liquid, (url = `url(${drawSea(liquid).toDataURL()})`));
  return url;
}

/** A dungeon room's name is a theme plus a room type, translated separately. */
export const mapName = (m: MapDef) => t(m.name) + (m.room ? ` · ${t(m.room)}` : '');

export const coin = (amount: number | string) => h('span', 'coin', String(amount));

const ICON: Record<string, string> = {
  lock: '<path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke-width="2.6"/><rect x="4.5" y="11" width="15" height="10" rx="2.5" fill="#f7c948" stroke-width="2.2"/>',
  back: '<path d="M14.5 4.5 7 12l7.5 7.5" fill="none" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>',
  menu: '<path d="M4 6.5h16M4 12h16M4 17.5h16" fill="none" stroke-width="3" stroke-linecap="round"/>',
};
export function icon(name: keyof typeof ICON): HTMLElement {
  const s = h('span', 'icon');
  s.innerHTML = `<svg viewBox="0 0 24 24" stroke="currentColor">${ICON[name]}</svg>`;
  return s;
}
