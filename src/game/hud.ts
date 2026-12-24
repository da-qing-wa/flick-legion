import { t, type Phrase } from '../i18n.ts';
import type { Battle } from '../sim/battle.ts';
import { UNITS } from '../sim/units.ts';
import { DEFAULT_TUNING, type Body, type Team, type Tuning } from '../sim/world.ts';
import { button, face, faceUrl, h } from '../ui/dom.ts';
import { isOff, sfx, toggle } from './audio.ts';
import { feel, saveFeel } from './save.ts';
import type { BattleScene } from './scene.ts';
import { store } from './store.ts';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

const KNOBS: { key: keyof Tuning; name: Phrase; hint: Phrase; min: number; max: number; step: number }[] = [
  { key: 'power', name: 'Launch power', hint: 'Overall speed and distance', min: 0.6, max: 1.6, step: 0.02 },
  { key: 'friction', name: 'Ground friction', hint: 'Higher stops sooner', min: 300, max: 1600, step: 20 },
  { key: 'bounce', name: 'Bounce', hint: 'Higher bounces farther', min: 0.1, max: 1, step: 0.02 },
  { key: 'knock', name: 'Knockback', hint: 'How far hits push enemies', min: 0.5, max: 2.2, step: 0.05 },
  { key: 'aiError', name: 'AI shake', hint: 'Higher makes the AI miss more', min: 0, max: 14, step: 0.5 },
];
const SPEEDS = [1, 1.6, 2.5];

export interface HudSetup {
  names: [string, string];
  /** One is shown each time the player's turn comes. */
  lessons: string[];
  banner: string;
  sub: string;
  portrait?: string;
  versus: boolean;
  /** The values this battle runs on; dragging a slider takes effect at once. */
  live?: Tuning;
  /** Without it the battle cannot be restarted, as in the dungeon. */
  retry?(): void;
  quitName?: string;
  quit(): void;
  over(winner: Team, battle: Battle): void;
}

export class Hud {
  private setup!: HudSetup;
  private scene!: BattleScene;
  private myTurns = 0;

  constructor() {
    const act = (f: () => void) => () => { sfx.click(); f(); };
    $('#menu').onclick = act(() => this.openMenu());
    $('#speed').onclick = act(() => {
      const next = SPEEDS[(SPEEDS.indexOf(this.scene.speed) + 1) % SPEEDS.length];
      this.scene.speed = next;
      store('speed', String(next));
      this.paintSpeed();
    });
    $('#knob-close').onclick = act(() => { $('#knobs').hidden = true; });
    this.relabel();
  }

  /** Rewrites the fixed texts after a language change. */
  relabel(): void {
    $('#menu').textContent = t('Menu');
    $('#order').setAttribute('aria-label', t('Turn order'));
    $('#knobs h2').textContent = t('Game feel');
    $('#knob-reset').textContent = t('Reset');
    $('#knob-close').textContent = t('Done');
    $('#knob-list').replaceChildren();
    this.buildKnobs();
    if (this.scene) this.paintSpeed();
  }

  attach(scene: BattleScene): void {
    this.scene = scene;
    const saved = Number(localStorage.getItem('speed'));
    if (SPEEDS.includes(saved)) scene.speed = saved;
    this.paintSpeed();
  }

  private paintSpeed(): void {
    $('#speed').textContent = t('{n}x speed', { n: this.scene.speed });
  }

  private buildKnobs(): void {
    const redraw: (() => void)[] = [];
    for (const k of KNOBS) {
      const row = h('label');
      row.innerHTML = `<span><b>${t(k.name)}</b><small>${t(k.hint)}</small></span><input type="range" min="${k.min}" max="${k.max}" step="${k.step}"><output></output>`;
      const input = row.querySelector('input')!, output = row.querySelector('output')!;
      const show = () => { input.value = output.textContent = String(feel[k.key]); };
      input.oninput = () => {
        const before = feel[k.key];
        feel[k.key] = Number(input.value);
        const live = this.setup?.live;
        if (live) live[k.key] = k.key === 'aiError' ? live.aiError + feel.aiError - before : feel[k.key];
        output.textContent = input.value;
        saveFeel();
      };
      redraw.push(show);
      show();
      $('#knob-list').append(row);
    }
    $('#knob-reset').onclick = () => {
      const live = this.setup?.live;
      if (live) Object.assign(live, DEFAULT_TUNING, { aiError: live.aiError + DEFAULT_TUNING.aiError - feel.aiError });
      Object.assign(feel, DEFAULT_TUNING);
      saveFeel();
      redraw.forEach((f) => f());
    };
  }

  begin(setup: HudSetup): void {
    this.setup = setup;
    this.myTurns = 0;
    $('#hud').hidden = false;
    $('#knobs').hidden = true;
    $('#hint').hidden = true;
    $('#card').hidden = true;
    $('#order').replaceChildren();
    $('#name0').textContent = setup.names[0];
    $('#name1').textContent = setup.names[1];
    $('.banner')?.remove();
    const banner = h('div', `banner${setup.portrait ? ' boss' : ''}`, setup.portrait ? Object.assign(h('img', ''), { src: setup.portrait, alt: '' }) : null, h('div', '', h('strong', '', setup.banner), h('span', '', setup.sub)));
    banner.onanimationend = () => banner.remove();
    $('#hud').append(banner);
  }

  hide(): void {
    $('#hud').hidden = true;
  }

  private openMenu(): void {
    const close = () => veil.remove();
    const sound = (kind: 'sound' | 'music', name: string) => {
      const b: HTMLButtonElement = button('', () => { toggle(kind); b.textContent = label(); });
      const label = () => `${name} ${t(isOff(kind) ? 'off' : 'on')}`;
      b.textContent = label();
      return b;
    };
    const { retry, quitName } = this.setup;
    const veil = h('div', 'veil', h('div', 'sheet', h('h1', '', t('Paused')),
      h('div', 'stack', button('primary back', close, t('Resume')), retry ? button('', () => { close(); retry(); }, t('Restart battle')) : null, h('div', 'row', sound('sound', t('Sound')), sound('music', t('Music'))),
        button('', () => { close(); $('#knobs').hidden = false; }, t('Tune the feel')), button('', () => { close(); this.setup.quit(); }, quitName ?? t('Leave battle')))));
    $('#hud').append(veil);
  }

  units(battle: Battle): void {
    $('#mine').textContent = String(battle.world.units(0).length);
    $('#theirs').textContent = String(battle.world.units(1).length);
  }

  turn(actor: Body, battle: Battle): void {
    $('#order').replaceChildren(...battle.upcoming(8).map((b, i) => {
      const slot = h('div', `slot team${b.team}${i === 0 ? ' now' : ''}${b.boss ? ' boss' : ''}`, face(b.kind!, b.team as Team));
      slot.title = t(UNITS[b.kind!].name);
      return slot;
    }));
    this.inspect(actor);
    const human = actor.team === 0 || this.setup.versus;
    const lesson = human && actor.team === 0 ? this.setup.lessons[this.myTurns++] : undefined;
    $('#hint').hidden = !lesson;
    if (lesson) $('#hint').textContent = lesson;
  }

  /** The unit card at the bottom left. */
  inspect(b: Body): void {
    const d = UNITS[b.kind!];
    $('#card').hidden = false;
    $('#card').className = `team${b.team}`;
    $('#card-face').setAttribute('src', faceUrl(b.kind!, b.team as Team));
    $('#card-name').textContent = `${this.setup.names[b.team as Team]} · ${t(b.boss || d.name)}\u3000${t('Lv {n}', { n: b.level })}`;
    $('#card-stats').textContent = t('HP {hp}  ATK {atk}  DEF {def}  Wait {cd}', { hp: `${b.hp}/${b.maxHp}`, atk: b.atk, def: b.def, cd: b.cooldown });
    $('#card-trait').textContent = t(d.trait);
  }

  over(winner: Team, battle: Battle): void {
    $('#hint').hidden = true;
    this.setup.over(winner, battle);
  }

  hideHint(): void {
    // Keep the lesson until the player lets go, or there is no time to read it
    if (!this.setup.lessons.length) $('#hint').hidden = true;
  }

  fired(): void {
    $('#hint').hidden = true;
  }
}
