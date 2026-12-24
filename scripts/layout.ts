/**
 * Checks every page for overflowing text. For the browser console on the development server only:
 * (await import('/scripts/layout.ts')).check()
 * Run it again after resizing the window. It changes the progress in memory but never saves it.
 */
import type { Progress } from '../src/sim/progress.ts';
import { LANGS, setLang, type Lang } from '../src/i18n.ts';
import { ROSTER } from '../src/sim/units.ts';

type Pages = Record<string, (...a: unknown[]) => void>;
const { app, progress } = window as unknown as { app: Omit<Pages, 'dungeon'> & { dungeon: Pages }; progress: Progress };

/** Builds the fullest possible save, so every page is packed. */
export function stuff(): void {
  progress.medals.fill(3, 0, 60);
  progress.gold = 1234567;
  progress.cap = 550;
  ROSTER.slice(0, 28).forEach((k, i) => { progress.levels[k] = i % 13; });
  progress.army = ['heavy', 'shield', 'pike', 'archer', 'berserker', 'priest', 'mage', 'crossbowcav', 'lightcav', 'crossbow'];
  progress.dungeon.best = 47;
  progress.dungeon.run = {
    seed: 7, floor: 36, start: 11, choosing: false, gold: 45678, kills: 210,
    squad: progress.army.map((kind, i) => ({ kind, level: progress.levels[kind] ?? 0, hp: i === 3 ? 0 : i === 5 ? 0.2 : 1 })),
    boons: { atk: 3, hp: 2, ward: 5, haste: 1, knock: 3, leech: 2, thorns: 1, rope: 2, burst: 3, chase: 1, lead: 2, gold: 3 },
  };
}

export const PAGES: Record<string, () => void> = {
  title: () => app.title(),
  map: () => app.map(),
  region: () => app.region(3),
  prep: () => app.prep(39),
  barracks: () => { app.barracks(() => {}); },
  practice: () => app.practiceGround(),
  camp: () => app.dungeon.open(),
  boons: () => { progress.dungeon.run!.choosing = true; app.dungeon.camp({ kills: 900, count: 9, record: 1180, total: 2080, fire: true, won: true }); },
  quit: () => { app.dungeon.confirmQuit(() => {}); },
  end: () => { app.dungeon.farewell(progress.dungeon.run); },
  gate: () => { progress.dungeon.run = null; app.dungeon.open(); },
};

/** Text wider or taller than its box, or buttons off the screen. */
function spills(): string[] {
  const out: string[] = [];
  for (const el of document.querySelectorAll<HTMLElement>('#ui button, #ui small, #ui h1, #ui h2, #ui h3, #ui p, #ui b, #ui .cap, #ui .coin, #ui .tag')) {
    if (!el.offsetParent) continue;
    const box = el.getBoundingClientRect(), name = `${el.tagName.toLowerCase()}.${el.className} "${el.textContent!.slice(0, 40)}"`;
    if (!el.matches('.logo, .isle') && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0 && getComputedStyle(el).display !== 'inline') out.push(`${name} width ${el.scrollWidth}>${el.clientWidth}`);
    const holder = el.closest<HTMLElement>('.unit, .mini, .boon');
    if (holder && holder !== el) {
      const h = holder.getBoundingClientRect();
      if (box.left < h.left - 1 || box.right > h.right + 1) out.push(`${name} outside its card ${Math.round(box.width)}>${Math.round(h.width)}`);
    }
    if (box.right > innerWidth + 1 || box.left < -1) out.push(`${name} off the screen`);
  }
  for (const p of document.querySelectorAll<HTMLElement>('#ui .panel')) {
    if (getComputedStyle(p).overflowY === 'visible' && p.scrollHeight > p.clientHeight + 1) out.push(`panel overflows ${p.scrollHeight}>${p.clientHeight}`);
  }
  for (const page of document.querySelectorAll<HTMLElement>('#ui .title')) {
    const kids = [...page.children].map((c) => c.getBoundingClientRect());
    const pad = getComputedStyle(page), top = parseFloat(pad.paddingTop), bottom = innerHeight - parseFloat(pad.paddingBottom);
    if (kids.some((k) => k.top < top - 1 || k.bottom > bottom + 1)) out.push(`title page too tall ${kids.map((k) => `${Math.round(k.top)}-${Math.round(k.bottom)}`)}`);
    const langs = page.querySelector('.langs')!.getBoundingClientRect();
    for (const el of page.querySelectorAll('.logo, .subtitle, .menu button, .menu .locked-note')) {
      const b = el.getBoundingClientRect();
      if (langs.bottom > b.top && langs.top < b.bottom && langs.left < b.right && langs.right > b.left) out.push(`language buttons cover ${el.textContent}`);
    }
  }
  return out;
}

/** Switches the language, sets up the save and opens a page: look('ja', 'camp'). */
export function look(lang: Lang, page?: string): void {
  setLang(lang);
  document.documentElement.lang = LANGS.find((l) => l.id === lang)!.html;
  stuff();
  if (page) PAGES[page]();
}

export function check(): Record<string, string[]> {
  const found: Record<string, string[]> = {};
  for (const { id } of LANGS) {
    look(id);
    // A new player's title page has one more line, the note that the dungeon is locked, and needs the most room
    progress.medals.fill(0);
    progress.dungeon.run = null;
    app.title();
    const fresh = spills();
    if (fresh.length) found[`${id} title page of a new save`] = fresh;
    look(id);
    for (const [name, open] of Object.entries(PAGES)) {
      open();
      const list = [...new Set(spills())];
      if (list.length) found[`${id} ${name}`] = list;
    }
  }
  return found;
}
