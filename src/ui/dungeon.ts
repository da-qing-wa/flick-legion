import { drawBoon } from '../art/boons.ts';
import { sfx } from '../game/audio.ts';
import type { Hud } from '../game/hud.ts';
import { playMusic } from '../game/music.ts';
import { feel, progress, saveProgress } from '../game/save.ts';
import type { BattleScene } from '../game/scene.ts';
import { t } from '../i18n.ts';
import type { Battle } from '../sim/battle.ts';
import { BOONS, BOON_IDS, allyOf, armyOf, battleSeed, boonValue, finishFloor, floorAt, offersOf, perksOf, standing, startRun, startsOf, takeBoon, tierOf, type BoonId, type Floor, type FloorPay, type Run } from '../sim/dungeon.ts';
import { armyCost } from '../sim/progress.ts';
import { ARENA, TIERS, furnish } from '../sim/rooms.ts';
import { UNITS } from '../sim/units.ts';
import { DEFAULT_TUNING, type Team } from '../sim/world.ts';
import type { App } from './app.ts';
import { button, coin, face, faceUrl, h, islandUrl, mapName, seaUrl } from './dom.ts';

const icons = new Map<BoonId, string>();
function boonIcon(id: BoonId): HTMLImageElement {
  let url = icons.get(id);
  if (!url) icons.set(id, (url = drawBoon(id).toDataURL()));
  return Object.assign(h('img', 'boon-icon'), { src: url, alt: '', draggable: false });
}
const boonText = (id: BoonId, n: number) => t(BOONS[id].text, { v: boonValue(id, n) });

/** Entrance, campfire and summary of the Survival Dungeon. */
export class DungeonPages {
  private readonly app: App;
  private readonly scene: BattleScene;
  private readonly hud: Hud;
  private start = 1;

  constructor(app: App, scene: BattleScene, hud: Hud) {
    this.app = app;
    this.scene = scene;
    this.hud = hud;
  }

  open(): void {
    if (progress.dungeon.run) this.camp(); else this.gate();
  }

  private page(name: string, tier: number, ...children: HTMLElement[]): HTMLElement {
    this.scene.leave();
    playMusic(TIERS[tier].id);
    const page = this.app.show(`dungeon ${name}`, ...children);
    page.style.backgroundImage = seaUrl('void');
    return page;
  }

  // ───────────── Entrance ─────────────

  private gate(): void {
    const redraw = () => { saveProgress(); this.gate(); };
    const starts = startsOf(progress);
    if (!starts.includes(this.start)) this.start = 1;
    // With many starting points, keep only floor 1 and the deepest few
    const shown = starts.length > 5 ? [1, ...starts.slice(-4)] : starts;
    const go = button('big primary', () => { startRun(progress, Math.floor(Math.random() * 2 ** 32), this.start); saveProgress(); this.fight(); }, t('Enter dungeon'));
    go.disabled = armyCost(progress) > progress.cap || !progress.army.length;
    const hall = furnish(tierOf(this.start), ARENA, 1);
    this.page('gate', tierOf(this.start), this.app.bar(t('Survival Dungeon'), () => this.app.title(), button('small', () => this.app.barracks(() => this.gate()), t('Barracks'))),
      h('div', 'cols',
        h('section', 'panel', h('h2', '', t('How deep can you go?'), h('span', 'cap', progress.dungeon.best ? t('Best: floor {n}', { n: progress.dungeon.best }) : t('Not tried yet'))),
          Object.assign(h('img', `thumb ${hall.liquid}`), { src: islandUrl(hall, `gate-${hall.id}`, 0.32), alt: '' }),
          h('ul', 'rules', h('li', '', t('Fight down floor by floor. HP carries over.')), h('li', '', t('Pick a blessing after each floor. Every 5th floor has a boss, and beating it earns a campfire rest.')), h('li', '', t('The run ends when everyone falls. You keep all the gold.'))),
          starts.length > 1 && h('h3', '', t('Start from floor')),
          starts.length > 1 && h('div', 'row starts', ...shown.map((n) => button(n === this.start ? 'on' : '', () => { this.start = n; this.gate(); }, String(n)))),
          this.start > 1 && h('p', 'rule', t('You\'ll start with {n} random blessings.', { n: Math.floor((this.start - 1) / 2) }))),
        this.app.squadPanel(redraw, h('div', 'row', go))));
    this.app.keepPoolScroll();
  }

  // ───────────── Between floors ─────────────

  private camp(pay?: FloorPay): void {
    const run = progress.dungeon.run!, floor = floorAt(run.seed, run.floor), up = standing(run).length;
    const quit = button('small', () => this.confirmQuit(() => {}), t('End run'));
    const next = button('big primary', () => this.fight(), t('To floor {n}', { n: run.floor }));
    next.disabled = run.choosing;
    const squad = h('div', 'squad', ...run.squad.map((f) => {
      const fill = h('i', 'fill');
      fill.style.width = `${f.hp * 100}%`;
      const el = button(`unit${f.hp > 0 ? '' : ' down'}`, () => this.app.unitInfo({ kind: f.kind, level: f.level, hp: f.hp }, 0, perksOf(run.boons)), face(f.kind), f.hp > 0 ? h('div', `meter${f.hp < 0.35 ? ' low' : ''}`, fill) : h('small', '', t('Down')));
      el.title = t(UNITS[f.kind].name);
      return el;
    }));
    const held = BOON_IDS.filter((id) => run.boons[id]);
    const bag = h('ul', 'bag', ...held.map((id) => h('li', '', boonIcon(id), h('span', '', h('b', '', `${t(BOONS[id].name)}${BOONS[id].max > 1 ? ` ×${run.boons[id]}` : ''}`), boonText(id, run.boons[id]!)))));
    this.page('camp', floor.tier, this.app.bar(t('Survival Dungeon'), () => this.app.title(), quit),
      h('div', 'cols',
        h('section', 'panel', ...(run.choosing ? this.offer(run, pay) : this.ahead(floor))),
        h('section', 'panel', h('h2', '', t('My team'), h('span', 'cap', t('Standing {a}/{b}', { a: up, b: run.squad.length }))), squad,
          h('h3', '', held.length ? t('Blessings') : t('No blessings yet')), bag,
          h('div', 'row foot-row', h('span', 'prize', t('This run'), ' ', coin(run.gold.toLocaleString())), next))));
  }

  private ahead(floor: Floor): HTMLElement[] {
    return [
      h('h2', '', t('Floor {n}', { n: floor.n }), h('span', 'cap', mapName(floor.map))),
      Object.assign(h('img', `thumb ${floor.map.liquid}`), { src: islandUrl(floor.map, `d${progress.dungeon.run!.seed}-${floor.n}`, 0.32), alt: '' }),
      h('p', 'rule', floor.boss ? t('Boss {name}: "{line}"', { name: t(floor.boss.name), line: t(floor.boss.line) }) : t(floor.map.rule)),
      h('h3', '', t('Enemy team')), this.app.lineup(floor.enemies, 1),
    ];
  }

  private offer(run: Run, pay?: FloorPay): HTMLElement[] {
    const cards = offersOf(run).map((id) => {
      const n = (run.boons[id] ?? 0) + 1, ally = id === 'ally' ? allyOf(run) : null;
      return button('boon', () => { takeBoon(run, id); saveProgress(); sfx.upgrade(); this.camp(); }, ally ? face(ally.kind, 0, 'boon-icon') : boonIcon(id),
        h('span', '', h('b', '', ally ? t('{name} joins', { name: t(UNITS[ally.kind].name) }) : t(BOONS[id].name)), h('small', '', ally ? t('Lv {n}. {trait}', { n: ally.level, trait: t(UNITS[ally.kind].trait) }) : boonText(id, BOONS[id].max ? n : 1))));
    });
    return [
      h('h2', '', t('Floor {n} cleared!', { n: run.floor - 1 }), pay ? coin(`+${pay.total}`) : null),
      ...(pay?.record ? [h('p', 'news', t('New record! Bonus for your deepest floor yet: {n} gold.', { n: pay.record }))] : []),
      ...(pay?.fire ? [h('p', 'news', t('The boss is down. After a night by the fire everyone is healed, and the fallen are awake again.'))] : []),
      h('h3', '', t('Pick a blessing')), h('div', 'boons', ...cards),
    ];
  }

  /** Ask before leaving halfway, in case it was a slip of the finger. */
  private confirmQuit(stay: () => void): void {
    this.app.sheet(t('End this run?'), [h('p', '', t('You keep your gold and record. If you just need a break, simply close the game and pick up from the start of this floor later.'))], [
      [t('Keep going'), stay],
      [t('End run'), () => { const run = progress.dungeon.run!; progress.dungeon.run = null; saveProgress(); this.scene.leave(); this.farewell(run); }],
    ]);
  }

  // ───────────── Battle ─────────────

  private fight(): void {
    const run = progress.dungeon.run!, floor = floorAt(run.seed, run.floor), { boss } = floor;
    this.app.clear();
    const tuning = { ...feel, aiError: floor.tuning.aiError + feel.aiError - DEFAULT_TUNING.aiError };
    this.hud.begin({
      names: [t('You'), t('Enemy')], lessons: [], versus: false, live: tuning,
      banner: boss ? t(boss.name) : t('Floor {n}', { n: floor.n }), sub: boss ? t(boss.line) : floor.n % 10 === 1 ? t(floor.map.rule) : mapName(floor.map), portrait: boss ? faceUrl(boss.kind, 1) : undefined,
      quitName: t('End run'), quit: () => this.confirmQuit(() => this.app.clear()), over: (winner, battle) => this.over(run, winner, battle),
    });
    playMusic(boss ? 'boss' : TIERS[floor.tier].id);
    this.scene.start({ map: floor.map, armies: [armyOf(run), floor.enemies], tuning, fine: floor.fine, seed: battleSeed(run), human: [true, false], perks: perksOf(run.boons) });
  }

  private over(run: Run, winner: Team, battle: Battle): void {
    const pay = finishFloor(progress, run, battle);
    saveProgress();
    sfx[winner === 0 ? 'win' : 'lose']();
    if (pay.won) this.camp(pay);
    else { playMusic(null); this.farewell(run); }
  }

  private farewell(run: Run): void {
    const { best } = progress.dungeon;
    const row = (name: string, value: HTMLElement | string) => h('li', '', h('span', '', name), value);
    this.app.sheet(t('Run over'), [
      h('p', 'depth', t('Reached floor {n}', { n: run.floor })),
      h('ul', 'payout', row(t('Deepest floor cleared'), h('b', '', String(best))), row(t('Enemies defeated'), h('b', '', String(run.kills))), row(t('Gold earned'), coin(`+${run.gold.toLocaleString()}`))),
      h('p', '', t('Upgrade at the barracks to go deeper next time.')),
    ], [[t('Go again'), () => this.gate()], [t('Barracks|go there'), () => this.app.barracks(() => this.gate())], [t('Title screen'), () => this.app.title()]], 'lose', 2);
  }
}
