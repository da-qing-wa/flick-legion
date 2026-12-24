/** Photographs every unit in action and joins the shots into one sheet, to check the effects. In the console: (await import('/scripts/gallery.ts')).gallery(['mage', 'wind']) */
import { MAPS } from '../src/sim/maps.ts';
import { DEFAULT_TUNING } from '../src/sim/world.ts';
import type { UnitKind } from '../src/sim/units.ts';
import type { BattleScene } from '../src/game/scene.ts';
import type { Hud } from '../src/game/hud.ts';
import * as bot from './bot.ts';

export async function gallery(kinds: UnitKind[], region = 0, wait: Partial<Record<UnitKind, number>> = {}): Promise<number> {
  const { scene, hud } = window as unknown as { scene: BattleScene; hud: Hud }, ui = document.querySelector<HTMLElement>('#ui')!;
  const sheet = document.createElement('div');
  sheet.style.cssText = 'position:absolute;inset:0;background:#fff;display:grid;grid-template-columns:repeat(6,1fr);gap:4px;align-content:start';
  bot.player.error = 0;
  hud.begin({ names: ['', ''], lessons: [], banner: '', sub: '', versus: false, retry() {}, quit() {}, over() {} });
  for (const kind of kinds) {
    ui.hidden = true;
    scene.start({ map: MAPS[region], armies: [[{ kind, level: 3 }, { kind: 'heavy', level: 0 }], ['footman', 'archer', 'shield', 'mage'].map((k) => ({ kind: k as UnitKind, level: 3 }))], tuning: { ...DEFAULT_TUNING }, fine: 0.6, seed: 5, human: [true, false] });
    const { world } = scene.battle, me = world.units(0).find((u) => u.kind === kind)!, mate = world.units(0).find((u) => u !== me)!;
    // Set up a situation where the effect shows
    Object.assign(me, { x: 520, y: 560, wait: 0 });
    Object.assign(mate, { x: 660, y: 700, hp: 30 });
    world.units(1).forEach((u, i) => Object.assign(u, { x: 740 + i * 72, y: 520 + (i % 2) * 110, wait: 40 + i }));
    if (kind === 'necro') { world.addProp('grave', 600, 470); world.addProp('grave', 640, 640); (scene as unknown as { addView(b: unknown, a: boolean): void }).addView(world.bodies.at(-2), false); (scene as unknown as { addView(b: unknown, a: boolean): void }).addView(world.bodies.at(-1), false); }
    const up = await bot.drag();
    sheet.append(bot.snap(740, 580, `${kind}: aiming`));
    up();
    await bot.until(() => scene.freeze > 0 || scene.mode !== 'run', 200);
    await bot.frames(wait[kind] ?? 5);
    sheet.append(bot.snap(740, 580, `${kind}: in action`));
  }
  bot.player.error = 3;
  ui.replaceChildren(sheet);
  ui.hidden = false;
  return sheet.children.length;
}
