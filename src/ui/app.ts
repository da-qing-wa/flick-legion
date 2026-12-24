import { drawCrown } from '../art/units.ts';
import { isOff, sfx, toggle } from '../game/audio.ts';
import { playMusic } from '../game/music.ts';
import { chooseLang, feel, firstTime, progress, resetProgress, saveProgress } from '../game/save.ts';
import type { BattleScene } from '../game/scene.ts';
import { losesSaves } from '../game/store.ts';
import type { Hud } from '../game/hud.ts';
import { LANGS, currentLang, t, type Phrase } from '../i18n.ts';
import { MAX_CAP, MAX_UNITS, MEDALS, PER_REGION, REGIONS, STAGES, bossOf, bounty, capPrice, medalFor, nextCap, unlockOf, upgradePrice, type Stage } from '../sim/campaign.ts';
import { MAPS } from '../sim/maps.ts';
import { OPEN_AFTER, dungeonOpen } from '../sim/dungeon.ts';
import { armyCost, cachedStage, costOf, frontier, isOpen, raiseCap, recruit, recruitable, regionOpen, settle, upgrade } from '../sim/progress.ts';
import { FAMILY_NAME, MAX_LEVEL, ROSTER, UNITS, statsAt, type UnitKind } from '../sim/units.ts';
import { BOSS_BULK, DEFAULT_TUNING, NO_PERKS, type Team, type UnitSpec } from '../sim/world.ts';
import type { Battle } from '../sim/battle.ts';
import { button, coin, face, faceUrl, h, icon, islandUrl, label, levelLabel, seaUrl } from './dom.ts';
import { DungeonPages } from './dungeon.ts';

/** Where the 10 islands sit on the world map, in percent. */
const SPOT: [number, number][] = [[12, 26], [31, 16], [50, 27], [69, 15], [88, 28], [83, 56], [62, 63], [41, 58], [20, 70], [50, 87]];
/** On a phone held upright the islands run down the page, alternating left and right. */
const SPOT_TALL = SPOT.map((_, i): [number, number] => [i % 2 ? 73 : 27, 7 + i * 9.4]);
/** Where the 10 flags stand on an island, in percent. */
const FLAG: [number, number][] = [[13, 60], [22, 34], [33, 62], [41, 30], [49, 66], [58, 34], [66, 64], [74, 32], [81, 62], [89, 42]];

/** Lessons for the first three stages, one per turn. */
const LESSONS: Record<number, Phrase[]> = {
  0: ['Press the soldier under the yellow arrow, drag back and let go to launch. A longer drag slides farther.', 'The white circle is where you\'ll hit or stop. The red arrow is where they\'ll fly. Drag back to cancel.', 'Power doesn\'t change damage, only how far you push. Push enemies into the water and they\'re out at once.', 'You\'re out too if you slide in, so check the white circle first.'],
  1: ['The faces at the top show the turn order for both sides, from left to right.', 'Archers shoot the same way they slide. The dashed line is the arrow\'s path.', 'You can\'t skip a turn. To play it safe, pull just a little for a tiny step.'],
  2: ['Pikemen have huge knockback. Aim them at enemies near the water.', 'Fallen soldiers become gravestones. You can push them, and they block arrows.', 'Tap any soldier to see their HP and special skill.'],
};

/** Medals count from 1; 0 means none. */
const medalName = (medal: number) => (medal ? t(MEDALS[medal - 1]) : '');

export class App {
  private readonly root = document.querySelector<HTMLElement>('#ui')!;
  private readonly scene: BattleScene;
  private readonly hud: Hud;
  private readonly dungeon: DungeonPages;
  /** Choices made on the practice ground, remembered until the page is closed. */
  private practice = { region: 1, armies: [['footman', 'pike', 'archer', 'heavy', 'mage'], ['footman', 'pike', 'archer', 'heavy', 'mage']] as [UnitKind[], UnitKind[]], level: 0, versus: false, side: 0 as Team };

  constructor(scene: BattleScene, hud: Hud) {
    this.scene = scene;
    this.hud = hud;
    this.dungeon = new DungeonPages(this, scene, hud);
  }

  /** Puts all menus away and shows the battlefield. */
  clear(): void {
    this.root.hidden = true;
    this.root.replaceChildren();
  }

  show(name: string, ...children: (Node | null)[]): HTMLElement {
    const page = h('main', `page ${name}`, ...children);
    page.style.backgroundImage = seaUrl();
    this.root.replaceChildren(page);
    this.root.hidden = false;
    this.hud.hide();
    return page;
  }

  private enterMenu(): void {
    this.scene.leave();
    playMusic('title');
  }

  bar(title: string, back: () => void, extra: Node | null = null): HTMLElement {
    const left = h('div', 'bar-side', button('icon-btn back', back, icon('back')));
    left.firstElementChild!.setAttribute('aria-label', t('Back'));
    return h('header', 'bar', left, h('h1', 'ribbon', title), h('div', 'bar-side right', coin(progress.gold.toLocaleString()), extra));
  }

  // ───────────── Title ─────────────

  title(): void {
    this.enterMenu();
    const started = progress.medals.some((m) => m > 0);
    const squad: UnitKind[] = ['shield', 'archer', 'footman', 'viking', 'wizard', 'priest', 'lightcav'];
    const troop = h('div', 'troop', ...squad.map((k, i) => { const f = face(k); f.style.animationDelay = `${-i * 0.23}s`; return f; }));
    const logo = h('h1', 'logo', ...[...t('Flick Legion')].map((c) => (c === ' ' ? h('i', '', ' ') : h('span', '', c))));
    logo.setAttribute('aria-label', t('Flick Legion'));
    const sound = (kind: 'sound' | 'music', name: string) => {
      const label = () => `${name} ${t(isOff(kind) ? 'off' : 'on')}`;
      const b = button('small', () => { toggle(kind); b.textContent = label(); }, label());
      return b;
    };
    const langs = h('div', 'langs', ...LANGS.map(({ id, name, html }) => {
      const b = button(`small${id === currentLang() ? ' on' : ''}`, () => { chooseLang(id); this.title(); }, name);
      b.lang = html;
      return b;
    }));
    const open = dungeonOpen(progress);
    const down = button('', () => this.dungeon.open(), !open && icon('lock'), t(progress.dungeon.run ? 'Back to dungeon' : 'Survival Dungeon'));
    down.disabled = !open;
    this.show('title', langs, h('div', 'name', logo, h('p', 'subtitle', t('A Finger Shot RPG Fan Tribute'))), troop,
      h('div', 'menu',
        button('big primary', () => (started ? this.map() : this.prep(0)), t(started ? 'Continue' : 'Start')),
        h('div', 'row', down, button('', () => this.practiceGround(), t('Practice'))),
        !open && h('p', 'locked-note', t('Clear stage {n} to open the Survival Dungeon', { n: OPEN_AFTER })),
        h('div', 'row', sound('sound', t('Sound')), sound('music', t('Music')), started && button('small', () => this.confirmReset(), t('Start over'))),
        !started && losesSaves() && h('p', 'locked-note', t('For full screen and a save that lasts: tap Share, then Add to Home Screen'))));
  }

  private confirmReset(): void {
    this.sheet(t('Erase your save?'), [h('p', '', t('Stage progress, gold, unit levels and dungeon record will all be erased. This can\'t be undone.'))], [
      [t('Keep it'), () => this.title()],
      [t('Erase'), () => { resetProgress(); this.title(); }],
    ]);
  }

  /** A box over the page. The Back button of a phone picks the action marked by `back`, normally the first. */
  sheet(title: string, body: Node[], actions: [string, () => void][], tone = '', back = 0): void {
    const wrap = h('div', `veil ${tone}`, h('div', 'sheet', h('h1', '', title), ...body, h('div', 'row', ...actions.map(([name, f], i) => button(`${i === 0 ? 'primary' : ''}${i === back ? ' back' : ''}`, () => { wrap.remove(); f(); }, name)))));
    this.root.hidden = false;
    this.root.append(wrap);
    wrap.querySelector('button')?.focus({ preventScroll: true });
  }

  // ───────────── World map ─────────────

  map(): void {
    this.enterMenu();
    const here = Math.floor(frontier(progress) / PER_REGION);
    const road = (spots: [number, number][], name: string) => `<path class="${name}" d="${spots.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ')}"/>`;
    const board = h('div', 'board');
    board.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none">${road(SPOT, 'wide')}${road(SPOT_TALL, 'tall')}</svg>`;
    MAPS.forEach((m, r) => {
      const open = regionOpen(progress, r), medals = progress.medals.slice(r * PER_REGION, (r + 1) * PER_REGION);
      const done = medals.filter((v) => v > 0).length;
      const isle = button(`isle${open ? '' : ' locked'}${r === here ? ' here' : ''}`, () => this.region(r), Object.assign(h('img', ''), { src: islandUrl(m, m.id, 0.2), alt: '', draggable: false }),
        h('span', 'tag', open ? t(m.name) : t('???'), open ? h('small', '', `${done}/${PER_REGION}`) : icon('lock')));
      isle.disabled = !open;
      isle.style.cssText = `--x:${SPOT[r][0]}%;--y:${SPOT[r][1]}%;--tx:${SPOT_TALL[r][0]}%;--ty:${SPOT_TALL[r][1]}%`;
      board.append(isle);
    });
    const golds = progress.medals.filter((m) => m === 4).length;
    this.show('world', this.bar(t('World Map'), () => this.title(), button('small', () => this.barracks(() => this.map()), t('Barracks'))), board,
      h('p', 'foot', t('Stages cleared {a}/{b}, gold medals {c}', { a: progress.medals.filter((m) => m > 0).length, b: STAGES, c: golds })));
  }

  private region(r: number): void {
    this.enterMenu();
    const m = MAPS[r];
    const board = h('div', 'region-map', Object.assign(h('img', 'land'), { src: islandUrl(m, m.id, 0.6), alt: '', draggable: false }));
    for (let i = 0; i < PER_REGION; i++) {
      const index = r * PER_REGION + i, open = isOpen(progress, index), medal = progress.medals[index], boss = i === PER_REGION - 1;
      const flag = button(`flag medal${medal}${boss ? ' boss' : ''}${open && !medal ? ' next' : ''}`, () => this.prep(index), boss ? face(bossOf(r).kind, 1) : h('b', '', String(i + 1)), !open && icon('lock'));
      flag.disabled = !open;
      flag.setAttribute('aria-label', medal ? t('Stage {n}, {m} medal', { n: index + 1, m: medalName(medal) }) : t('Stage {n}', { n: index + 1 }));
      flag.style.left = `${FLAG[i][0]}%`;
      flag.style.top = `${FLAG[i][1]}%`;
      board.append(flag);
    }
    const page = this.show(`region ${m.liquid}`, this.bar(t(m.name), () => this.map(), button('small', () => this.barracks(() => this.region(r)), t('Barracks'))), board, h('p', 'foot rule', t(m.rule)));
    if (m.liquid === 'lava') page.style.backgroundImage = 'none';
  }

  // ───────────── Preparation ─────────────

  lineup(units: UnitSpec[], team: Team): HTMLElement {
    return h('div', 'lineup', ...units.map((u) => {
      const d = UNITS[u.kind];
      const el = button(`unit team${team}${u.boss ? ' boss' : ''}`, () => this.unitInfo(u, team), face(u.kind, team), h('small', '', u.boss ? t('Boss') : t('Lv {n}', { n: u.level })));
      el.title = `${t(d.name)}: ${t(d.trait)}`;
      return el;
    }));
  }

  /** `perks` are the dungeon blessings; elsewhere there are none. */
  unitInfo(u: UnitSpec, team: Team, perks = NO_PERKS): void {
    const d = UNITS[u.kind], s = statsAt(u.kind, u.level);
    const full = Math.round(s.hp * (u.boss ? u.bulk ?? BOSS_BULK : 1) * (1 + perks.hp)), hp = u.hp === undefined ? String(full) : `${Math.round(full * u.hp)}/${full}`;
    this.sheet(t(u.boss || d.name), [face(u.kind, team, 'portrait'), h('p', '', t(d.trait)), h('p', 'stats', t('HP {hp}  ATK {atk}  DEF {def}  Wait {cd}', { hp, atk: Math.round(s.atk * (1 + perks.atk)), def: s.def, cd: Math.round(s.cooldown * (1 - perks.haste)) }))], [[t('OK'), () => {}]]);
  }

  /** The panel for picking a squad, shared by stages and the dungeon entrance. `foot` is its bottom row. */
  squadPanel(redraw: () => void, foot: HTMLElement): HTMLElement {
    const owned = ROSTER.filter((k) => progress.levels[k] !== undefined);
    const cost = armyCost(progress), over = cost > progress.cap, full = progress.army.length >= MAX_UNITS;
    const slots = h('div', 'slots', ...Array.from({ length: MAX_UNITS }, (_, i) => {
      const kind = progress.army[i];
      if (!kind) return h('div', 'unit empty');
      const el = button('unit team0', () => { progress.army.splice(i, 1); redraw(); }, face(kind), levelLabel(progress.levels[kind]!));
      el.title = t('Tap to remove {name}', { name: t(UNITS[kind].name) });
      return el;
    }));
    const pool = h('div', 'pool', ...owned.map((kind) => {
      const c = costOf(progress, kind), b = button('unit pick', () => { progress.army.push(kind); redraw(); }, face(kind), label(t(UNITS[kind].name)), h('i', 'cost', String(c)));
      b.disabled = full || cost + c > progress.cap;
      b.title = t(UNITS[kind].trait);
      return b;
    }));
    const fill = h('i', 'fill');
    fill.style.width = `${Math.min(100, (cost / progress.cap) * 100)}%`;
    return h('section', 'panel team', h('h2', '', t('My team'), h('span', `cap${over ? ' over' : ''}`, t('Command {a}/{b}', { a: cost, b: progress.cap }))),
      h('div', 'meter', fill), slots, h('h3', '', t(full ? 'Team is full (10)' : 'Tap a face to add it to the team')), pool, foot);
  }

  /** Tapping a face redraws the page, so put the list back where it was scrolled to. */
  keepPoolScroll(): void {
    const pool = this.root.querySelector<HTMLElement>('.pool')!;
    pool.scrollTop = this.poolScroll;
    pool.onscroll = () => { this.poolScroll = pool.scrollTop; };
  }
  private poolScroll = 0;

  prep(index: number): void {
    this.enterMenu();
    const stage = cachedStage(index), m = stage.map;
    const go = button('big primary', () => this.fight(stage), t('Fight'));
    go.disabled = armyCost(progress) > progress.cap || !progress.army.length;
    this.show('prep', this.bar(t('Stage {n}', { n: index + 1 }), () => this.region(stage.region), button('small', () => this.barracks(() => this.prep(index)), t('Barracks'))),
      h('div', 'cols',
        h('section', 'panel', h('h2', '', `${t(m.name)} ${stage.region + 1}-${stage.no}`),
          Object.assign(h('img', `thumb ${m.liquid}`), { src: islandUrl(m, `s${index}`, 0.32), alt: '' }),
          h('p', 'rule', stage.boss ? t('Boss {name}: "{line}"', { name: t(stage.boss), line: t(bossOf(stage.region).line) }) : t(m.rule)),
          h('h3', '', t('Enemy team')), this.lineup(stage.enemies, 1)),
        this.squadPanel(() => { saveProgress(); this.prep(index); }, h('div', 'row', h('span', 'prize', t('Stage prize'), ' ', coin(progress.medals[index] ? Math.round(stage.reward * 0.4) : stage.reward)), go))));
    this.keepPoolScroll();
  }

  // ───────────── Barracks ─────────────

  private picked: UnitKind = 'footman';
  barracks(back: () => void): void {
    this.enterMenu();
    const kind = this.picked, d = UNITS[kind], level = progress.levels[kind], stats = statsAt(kind, level ?? 0);
    const act = (ok: boolean) => { sfx[ok ? 'upgrade' : 'deny'](); if (ok) saveProgress(); this.barracks(back); };
    const grid = h('div', 'grid', ...ROSTER.map((k) => {
      const l = progress.levels[k], can = recruitable(progress, k);
      return button(`unit${k === kind ? ' on' : ''}${l === undefined ? (can ? ' can' : ' shut') : ''}`, () => { this.picked = k; this.barracks(back); }, face(k), h('small', '', l !== undefined ? t('Lv {n}', { n: l }) : can ? t('Recruit|status') : t('Stage {n}|unlocks after', { n: unlockOf(k).stage })));
    }));
    let action: HTMLElement;
    if (level === undefined) {
      const { stage, price } = unlockOf(kind);
      const can = recruitable(progress, kind);
      const b = button('big primary', () => act(recruit(progress, kind)), can ? `${t('Recruit')} ` : t('Clear stage {n} to recruit', { n: stage }), can && coin(price));
      b.disabled = !can || progress.gold < price;
      action = b;
    } else if (level >= MAX_LEVEL) action = h('p', 'maxed', t('Max level'));
    else {
      const price = upgradePrice(kind, level);
      const b = button('big primary', () => act(upgrade(progress, kind)), `${t('Upgrade')} `, coin(price));
      b.disabled = progress.gold < price;
      action = b;
    }
    const next = level !== undefined && level < MAX_LEVEL ? statsAt(kind, level + 1) : null;
    const row = (name: string, key: 'hp' | 'atk' | 'def' | 'cooldown' | 'cost') => h('tr', '', h('th', '', name), h('td', '', String(stats[key])), h('td', next && next[key] !== stats[key] ? 'up' : '', next ? String(next[key]) : ''));
    const capB = button('', () => act(raiseCap(progress)), progress.cap >= MAX_CAP ? t('Command is maxed') : `${t('Command +{n}', { n: nextCap(progress.cap) - progress.cap })} `, progress.cap < MAX_CAP && coin(capPrice(progress.cap)));
    capB.disabled = progress.cap >= MAX_CAP || progress.gold < capPrice(progress.cap);
    const scroll = this.root.querySelector('.grid')?.scrollTop ?? 0;
    const page = this.show('barracks', this.bar(t('Barracks'), back),
      h('div', 'cols',
        h('section', 'panel', h('h2', '', t('Units'), h('span', 'cap', `${Object.keys(progress.levels).length}/${ROSTER.length}`)), grid),
        h('section', 'panel detail', h('div', 'who', face(kind, 0, `portrait${level === undefined ? ' shut' : ''}`), h('div', '', h('h2', '', t(d.name)), h('p', '', level !== undefined ? t('{family}, Lv {n}', { family: t(FAMILY_NAME[d.family]), n: level }) : t(FAMILY_NAME[d.family])), h('p', '', t(d.trait)))),
          h('table', '', h('tr', '', h('th'), h('th', '', t('Now')), h('th', '', next ? t('Next') : '')), row(t('HP'), 'hp'), row(t('Attack'), 'atk'), row(t('Defense'), 'def'), row(t('Wait'), 'cooldown'), row(t('Command'), 'cost')),
          h('div', 'row', action), h('div', 'row caprow', h('span', '', t('Command limit {n}', { n: progress.cap })), capB))));
    page.querySelector('.grid')!.scrollTop = scroll;
  }

  // ───────────── Practice ─────────────

  private practiceGround(): void {
    this.enterMenu();
    const p = this.practice, redraw = () => this.practiceGround();
    const side = (team: Team) => h('div', `slots pick${team}${p.side === team ? ' on' : ''}`, ...Array.from({ length: MAX_UNITS }, (_, i) => {
      const kind = p.armies[team][i];
      if (!kind) { const e = button('unit empty', () => { p.side = team; redraw(); }); e.setAttribute('aria-label', t('Empty slot')); return e; }
      return button(`unit team${team}`, () => { p.side = team; p.armies[team].splice(i, 1); redraw(); }, face(kind, team));
    }));
    const maps = h('div', 'maps', ...MAPS.map((m, r) => button(`mini${r === p.region ? ' on' : ''} ${m.liquid}`, () => { p.region = r; redraw(); }, Object.assign(h('img', ''), { src: islandUrl(m, m.id, 0.2), alt: '' }), label(t(m.name)))));
    const pool = h('div', 'pool', ...ROSTER.map((kind) => {
      const b = button('unit pick', () => { p.armies[p.side].push(kind); redraw(); }, face(kind, p.side), label(t(UNITS[kind].name)));
      b.title = t(UNITS[kind].trait);
      b.disabled = p.armies[p.side].length >= MAX_UNITS;
      return b;
    }));
    const level = h('input');
    Object.assign(level, { type: 'range', min: '0', max: String(MAX_LEVEL), value: String(p.level) });
    const levelText = h('b', '', t('Lv {n}', { n: p.level }));
    level.oninput = () => { p.level = Number(level.value); levelText.textContent = t('Lv {n}', { n: p.level }); };
    const go = button('big primary', () => this.spar(), t('Fight|practice'));
    go.disabled = p.armies.some((a) => !a.length);
    const scroll = this.root.querySelector('.pool')?.scrollTop ?? 0;
    const page = this.show('practice', this.bar(t('Practice'), () => this.title()),
      h('div', 'cols',
        h('section', 'panel', h('h2', '', t('Map')), maps, h('label', 'slider', `${t('Level for both sides')} `, levelText, level),
          h('div', 'row', button(p.versus ? '' : 'on', () => { p.versus = false; redraw(); }, t('Vs AI')), button(p.versus ? 'on' : '', () => { p.versus = true; redraw(); }, t('2 players')))),
        h('section', 'panel', h('h2', '', t(p.side === 0 ? 'Picking for Blue' : 'Picking for Red')), side(0), side(1), pool, h('div', 'row', go))));
    page.querySelector('.pool')!.scrollTop = scroll;
  }

  private spar(): void {
    const p = this.practice, map = MAPS[p.region];
    this.clear();
    const armies = p.armies.map((a) => a.map((kind) => ({ kind, level: p.level }))) as [UnitSpec[], UnitSpec[]];
    this.hud.begin({ names: [t('Blue'), t('Red')], lessons: [], banner: t(map.name), sub: t(map.rule), versus: p.versus, retry: () => this.spar(), quit: () => this.practiceGround(), over: (winner, battle) => this.sparOver(winner, battle) });
    playMusic(map.id);
    this.scene.start({ map, armies, tuning: feel, fine: 1, seed: this.seed(), human: [true, p.versus] });
  }

  private sparOver(winner: Team, battle: Battle): void {
    sfx.win();
    playMusic(null);
    this.sheet(t(winner === 0 ? 'Blue wins!' : 'Red wins!'), [h('p', '', t('Turns: {a}. Still standing: {b}.', { a: battle.turn, b: battle.world.units(winner).length }))], [[t('Rematch'), () => this.spar()], [t('Change teams'), () => this.practiceGround()]], winner === 0 ? 'win' : 'lose', 1);
  }

  // ───────────── Battle and results ─────────────

  private seed(): number {
    return Number(new URLSearchParams(location.search).get('seed') ?? Math.floor(Math.random() * 1e9));
  }

  private fight(stage: Stage): void {
    this.clear();
    const army: UnitSpec[] = progress.army.map((kind) => ({ kind, level: progress.levels[kind]! }));
    // The feel is the player's own; how well the AI aims depends on the stage
    const tuning = { ...feel, aiError: stage.tuning.aiError + feel.aiError - DEFAULT_TUNING.aiError };
    const boss = stage.boss ? bossOf(stage.region) : null;
    const lessons = progress.medals[stage.index] ? [] : (LESSONS[stage.index] ?? []).map((s) => t(s));
    // The island does not fit a phone held upright, so the first time explain how to see all of it
    if (innerWidth < 620 && innerHeight > innerWidth && firstTime('rotate')) lessons.splice(1, 0, t('Turn your phone sideways to see the whole island. Drag empty ground to look around, pinch to zoom.'));
    this.hud.begin({
      names: [t('You'), t('Enemy')], lessons, versus: false, live: tuning,
      banner: boss ? t(boss.name) : t('Stage {n}', { n: stage.index + 1 }), sub: t(boss ? boss.line : stage.no === 1 ? stage.map.rule : stage.map.name), portrait: boss ? faceUrl(boss.kind, 1) : undefined,
      retry: () => this.fight(stage), quit: () => this.region(stage.region), over: (winner, battle) => this.over(stage, winner, battle, army.length),
    });
    playMusic(boss ? 'boss' : stage.map.id);
    this.scene.start({ map: stage.map, armies: [army, stage.enemies], tuning, fine: stage.fine, seed: this.seed(), human: [true, false] });
  }

  private over(stage: Stage, winner: Team, battle: Battle, brought: number): void {
    const won = winner === 0, medal = won ? medalFor(battle.world, brought) : 0;
    const dead = battle.world.bodies.filter((b) => b.type === 'unit' && b.team === 1 && b.kind !== 'skeleton' && (!b.present || b.hp <= 0));
    const killGold = dead.reduce((s, b) => s + bounty({ kind: b.kind!, level: b.level, boss: b.boss || undefined }), 0);
    const sealed = !dungeonOpen(progress), pay = settle(progress, stage, medal, killGold);
    saveProgress();
    playMusic(null);
    sfx[won ? 'win' : 'lose']();
    const line = (name: string, v: number) => (v ? h('li', '', h('span', '', name), coin(`+${v}`)) : null);
    const list = h('ul', 'payout', line(t('Enemies defeated: {n}', { n: dead.length }), pay.kills), line(t('Stage prize'), pay.clear), line(t('{m} medal bonus', { m: medalName(medal) }), pay.medal), h('li', 'sum', h('span', '', t('Total')), coin(`+${pay.total}`)));
    const news: Node[] = pay.newlyRecruitable.map((k) => h('p', 'news', face(k), h('span', '', t('You can now recruit {name}. {trait}.', { name: t(UNITS[k].name), trait: t(UNITS[k].trait) }))));
    if (pay.newRegion !== null) news.push(h('p', 'news', h('span', '', t('New region open: {name}!', { name: t(MAPS[pay.newRegion].name) }))));
    if (sealed && dungeonOpen(progress)) news.push(h('p', 'news', h('span', '', t('The Survival Dungeon is open! Enter from the title screen and see how deep you can go.'))));
    const last = stage.index === STAGES - 1;
    const medalEl = h('div', `medal m${medal}`, medalName(medal));
    const cheer = won && last ? t('You flicked the king off his throne. All 100 stages cleared!') : won ? medal === 4 ? t('Not one lost. Beautiful!') : t('Still standing: {n}. Keep everyone alive for a gold medal.', { n: battle.world.units(0).length }) : t('Upgrade at the barracks or try another team. You still keep the gold for enemies you beat.');
    const actions: [string, () => void][] = won
      ? [last ? [t('Back to map'), () => this.map()] : [t('Next stage'), () => this.prep(stage.index + 1)], [t('Barracks|go there'), () => this.barracks(() => this.region(stage.region))], [t('Try again'), () => this.fight(stage)]]
      : [[t('Try again'), () => this.fight(stage)], [t('Change team'), () => this.prep(stage.index)], [t('Barracks|go there'), () => this.barracks(() => this.prep(stage.index))]];
    this.sheet(t(won ? 'Victory!' : 'Defeat'), [...(won ? [medalEl] : []), h('p', '', cheer), list, ...news], actions, won ? 'win' : 'lose', won && last ? 0 : 1);
    if (won && stage.boss) {
      const crown = drawCrown();
      crown.className = 'crown';
      this.root.querySelector('.sheet')!.prepend(crown);
    }
  }

  /** For checks during development. */
  static readonly regions = REGIONS;
}
