import Phaser from 'phaser';
import { COLD, FX_KINDS, MAP_RES, PROP_FOOT, PROP_H, PROP_KINDS, drawFoam, drawFx, drawIsland, drawProp, drawSea, seaColor, type FxKind, type PropKind } from '../art/scenery.ts';
import { UNIT_FOOT, UNIT_H, UNIT_W, drawCrown, drawUnit } from '../art/units.ts';
import { t, type Phrase } from '../i18n.ts';
import { searchAim, type Aim } from '../sim/ai.ts';
import { Battle, type Armies } from '../sim/battle.ts';
import { Island, MAP_H, MAP_W, type MapDef } from '../sim/island.ts';
import { previewAim, type AimPreview } from '../sim/preview.ts';
import { UNITS, type UnitKind } from '../sim/units.ts';
import { DT, MIN_HIT_SPEED, MIN_POWER, VENT, WALL_HALF, type Body, type DamageSource, type Flame, type Mine, type Perks, type Shot, type SimEvent, type Team, type Tuning } from '../sim/world.ts';
import { sfx } from './audio.ts';

/** How far to pull for full strength, and how short a pull cancels, in screen pixels. */
const PULL_MAX = 150;
const PULL_DEAD = 16;
/** On your turn the unit stays at least this far from the screen edge (CSS pixels), or it could not be pulled all the way. */
const PULL_ROOM = PULL_MAX + 20;
const FONT = '"Yuanti SC","PingFang SC","Apple SD Gothic Neo","Hiragino Maru Gothic ProN","Microsoft YaHei","Malgun Gothic","Yu Gothic",sans-serif';
const TEAM_COLOR = [0x2f7de0, 0xd9402f];
const WORDS: Phrase[] = ['WHAM!', 'BAM!', 'CLANG!', 'CRASH!'];
const SOURCE_WORD: Partial<Record<DamageSource, Phrase>> = { shot: 'THWIP!', blast: 'BOOM!', vent: 'HOT!', fire: 'HOT!', bolt: 'ZAP!', wind: 'WHOOSH!', spin: 'SWISH!', thorns: 'OUCH!' };
/** Sound word, splash and ripple colors for falling off the land. */
const FALL = {
  water: { word: 'SPLASH!', color: '#3f9fe6', drop: 0xbfe6fb, ripple: 0xffffff, sound: 'splash' },
  lava: { word: 'SIZZLE!', color: '#ff8a35', drop: 0xffa53a, ripple: 0xffd070, sound: 'sizzle' },
  void: { word: 'AAAH!', color: '#b9a3f0', drop: 0x9a86d6, ripple: 0x8a76c8, sound: 'fall' },
} as const;
/** Milliseconds the picture freezes on a hit. Most of the impact comes from this. */
const HIT_STOP = 70;
/** The harder a bolt shoves, the bigger it is drawn. */
const arrowSize = (shot: Shot) => 0.7 + shot.def.push / 1000;

/** Drawing order. Units and props sort by y between 0 and 5000. */
const Depth = { Sea: -30, Foam: -21, Map: -20, Decal: -10, Aim: -5, Label: 5000, Fx: 6000, Arrow: 7000, Word: 8000 } as const;

export interface SceneHooks {
  onTurn(actor: Body, battle: Battle): void;
  onUnits(battle: Battle): void;
  onOver(winner: Team, battle: Battle): void;
  onAim(): void;
  onFire(): void;
  /** A unit on the field was tapped. */
  onInspect(b: Body): void;
}

export interface BattleSetup {
  map: MapDef;
  armies: Armies;
  /** The "Game feel" panel changes these live, so this is a reference to the same object. */
  tuning: Tuning;
  fine: number;
  seed: number;
  /** Which sides are played by people. Both of them with two players on one screen. */
  human: [boolean, boolean];
  /** What dungeon blessings give our side. */
  perks?: Perks;
}

interface View {
  root: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Image;
  bar: Phaser.GameObjects.Graphics | null;
  label: Phaser.GameObjects.Text | null;
  ice: Phaser.GameObjects.Image | null;
  guard: Phaser.GameObjects.Graphics | null;
  baseScale: number;
  dust: number;
  spin: number;
  gone: boolean;
}

type Mode = 'wait' | 'aim' | 'think' | 'show' | 'run' | 'over';

export class BattleScene extends Phaser.Scene {
  battle!: Battle;
  mode: Mode = 'wait';
  actor: Body | null = null;
  /** Playback speed. */
  speed = 1;
  private island!: Island;
  private setup!: BattleSetup;
  private readonly hooks: SceneHooks;
  private readonly onReady: () => void;
  /** Objects that live as long as the game (particle emitters, arrows and so on). Everything else is destroyed between battles. */
  private fixtures = new Set<Phaser.GameObjects.GameObject>();
  private views = new Map<number, View>();
  private shotViews = new Map<Shot, Phaser.GameObjects.Image>();
  private flameViews = new Map<Flame['id'], Phaser.GameObjects.GameObject[]>();
  private mineViews = new Map<Mine['id'], Phaser.GameObjects.GameObject[]>();
  private sea: Phaser.GameObjects.TileSprite | null = null;
  private ventLabel!: Phaser.GameObjects.Text;
  private ventRing!: Phaser.GameObjects.Image;
  private marker!: Phaser.GameObjects.Image;
  private aimPath!: Phaser.GameObjects.Graphics;
  private aimArrow!: Phaser.GameObjects.Graphics;
  private emitters!: Record<'puff' | 'drop' | 'spark' | 'ember' | 'snow' | 'plus' | 'soul', Phaser.GameObjects.Particles.ParticleEmitter>;
  private clock = 0;
  freeze = 0;
  private slowmo = 0;
  private thinking: Generator<void, Aim> | null = null;
  /** Predicted landing point while aiming, which the camera has to keep in view. */
  private ahead: { x: number; y: number } | null = null;
  private drag: { mode: 'aim' | 'pan'; id: number; x: number; y: number; cx: number; cy: number } | null = null;
  aim: Aim | null = null;
  /** Where the current unit faces while aiming. */
  private lookAt: number | null = null;
  private hazard = false;
  private view = { x: MAP_W / 2, y: MAP_H / 2, zoom: 1, min: 0.3 };
  private userZoomed = false;
  private pinch = 0;

  constructor(hooks: SceneHooks, onReady: () => void) {
    super('battle');
    this.hooks = hooks;
    this.onReady = onReady;
  }

  private get dpr(): number { return this.scale.width / window.innerWidth; }

  create(): void {
    for (const kind of PROP_KINDS) this.texture(`prop-${kind}`, () => drawProp(kind));
    for (const kind of FX_KINDS) this.texture(`fx-${kind}`, () => drawFx(kind));
    this.texture('crown', drawCrown);

    this.aimPath = this.add.graphics().setDepth(Depth.Aim);
    this.aimArrow = this.add.graphics().setDepth(Depth.Arrow);
    this.marker = this.add.image(0, 0, 'fx-marker').setDepth(Depth.Label + 900).setScale(0.62).setVisible(false);
    const emitter = (key: FxKind, config: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig, depth: number) =>
      this.add.particles(0, 0, `fx-${key}`, { emitting: false, ...config }).setDepth(depth);
    this.emitters = {
      puff: emitter('puff', { lifespan: { min: 320, max: 620 }, speed: { min: 8, max: 46 }, scale: { start: 0.42, end: 0.08 }, alpha: { start: 0.9, end: 0 } }, Depth.Decal + 1),
      drop: emitter('drop', { lifespan: { min: 420, max: 800 }, speed: { min: 90, max: 300 }, angle: { min: 215, max: 325 }, gravityY: 720, scale: { start: 0.34, end: 0.08 } }, Depth.Fx),
      spark: emitter('spark', { lifespan: { min: 180, max: 380 }, speed: { min: 120, max: 380 }, scale: { start: 0.42, end: 0 }, rotate: { min: 0, max: 360 } }, Depth.Fx),
      ember: emitter('ember', { lifespan: { min: 260, max: 620 }, speed: { min: 20, max: 210 }, scale: { start: 0.95, end: 0.1 }, alpha: { start: 1, end: 0 }, blendMode: 'ADD' }, Depth.Fx),
      snow: emitter('snow', { lifespan: { min: 400, max: 900 }, speed: { min: 20, max: 150 }, scale: { start: 0.45, end: 0.1 }, alpha: { start: 1, end: 0 }, rotate: { min: 0, max: 180 } }, Depth.Fx),
      plus: emitter('plus', { lifespan: { min: 500, max: 900 }, speedY: { min: -120, max: -50 }, speedX: { min: -50, max: 50 }, scale: { start: 0.42, end: 0.1 }, alpha: { start: 1, end: 0 } }, Depth.Fx),
      soul: emitter('soul', { lifespan: { min: 400, max: 900 }, speedY: { min: -140, max: -30 }, speedX: { min: -60, max: 60 }, scale: { start: 0.7, end: 0.1 }, alpha: { start: 1, end: 0 }, blendMode: 'ADD' }, Depth.Fx),
    };
    this.ventRing = this.add.image(0, 0, 'fx-ring').setDepth(Depth.Decal + 1).setTint(0xff6a2a).setVisible(false);
    this.ventLabel = this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '34px', fontStyle: 'bold', color: '#ffe27a', stroke: '#2b1b14', strokeThickness: 8, resolution: 2 }).setOrigin(0.5).setDepth(Depth.Label).setVisible(false);

    this.input.addPointer(1);
    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.input.on('pointerupoutside', this.onUp, this);
    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => this.zoomAt(p.x, p.y, Math.exp(-dy * 0.0012)));
    this.input.keyboard?.on('keydown-ESC', () => this.cancelAim());
    this.scale.on('resize', () => this.refit());
    this.fixtures = new Set(this.children.list);
    this.game.loop.sleep();
    this.onReady();
  }

  private texture(key: string, draw: () => HTMLCanvasElement): void {
    if (!this.textures.exists(key)) this.textures.addCanvas(key, draw());
  }

  private unitTexture(kind: UnitKind, team: Team): string {
    this.texture(`${kind}-${team}`, () => drawUnit(kind, team));
    return `${kind}-${team}`;
  }

  /** Clears everything from the last battle. Also called when returning to the menu. */
  clear(): void {
    for (const o of [...this.children.list]) if (!this.fixtures.has(o)) o.destroy();
    for (const e of Object.values(this.emitters)) e.killAll();
    this.cameras.main.resetFX();
    this.views.clear();
    this.shotViews.clear();
    this.flameViews.clear();
    this.mineViews.clear();
    this.sea = null;
    this.time.removeAllEvents();
    this.tweens.killAll();
    this.thinking = null;
    this.drag = null;
    this.actor = null;
    this.hazard = false;
    this.slowmo = this.freeze = this.clock = 0;
    this.mode = 'wait';
    this.cancelAim();
  }

  /** Starts a new battle. */
  start(setup: BattleSetup): void {
    this.game.loop.wake();
    this.clear();
    const sameMap = this.setup?.map === setup.map;
    this.setup = setup;
    if (!sameMap) {
      this.island = new Island(setup.map);
      for (const key of ['sea', 'foam', 'island']) if (this.textures.exists(key)) this.textures.remove(key);
      this.textures.addCanvas('sea', drawSea(setup.map.liquid));
      this.textures.addCanvas('foam', drawFoam(this.island));
      this.textures.addCanvas('island', drawIsland(this.island));
    }
    this.cameras.main.setBackgroundColor(seaColor(setup.map.liquid));
    this.sea = this.add.tileSprite(MAP_W / 2, MAP_H / 2, 6400, 5200, 'sea').setDepth(Depth.Sea);
    const foam = this.add.image(MAP_W / 2, MAP_H / 2, 'foam').setScale(2 / MAP_RES).setDepth(Depth.Foam);
    this.tweens.add({ targets: foam, alpha: { from: 1, to: 0.6 }, scale: { from: 2 / MAP_RES, to: 2.024 / MAP_RES }, duration: 1900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.add.image(MAP_W / 2, MAP_H / 2, 'island').setScale(1 / MAP_RES).setDepth(Depth.Map);
    for (const o of this.island.obstacles) this.addProp(o.kind, o.x, o.y, o.r);
    this.battle = new Battle(this.island, setup.tuning, setup.armies, setup.seed, setup.perks);
    for (const b of this.battle.world.bodies) this.addView(b, true);
    this.userZoomed = false;
    this.fit();
    this.hooks.onUnits(this.battle);
    this.time.delayedCall(1100, () => this.beginTurn());
  }

  /** Leaves the battle and stops rendering to save power. */
  leave(): void {
    this.clear();
    this.game.loop.sleep();
  }

  // ───────────── Looks ─────────────

  private propScale(kind: PropKind, r: number): number {
    const base: Record<PropKind, number> = { tree: 34, pine: 33, rock: 50, stump: 42, bumper: 48, snowpine: 33, deadtree: 26, pillar: 40, crystal: 40, torch: 34, crate: 46, grave: 34 };
    return r / base[kind];
  }

  private addProp(kind: PropKind, x: number, y: number, r: number): void {
    const s = this.propScale(kind, r);
    this.add.image(x, y, 'fx-shadow').setScale((r * 2.5) / 64).setDepth(Depth.Decal);
    const img = this.add.image(x, y + r * 0.5, `prop-${kind}`).setOrigin(0.5, PROP_FOOT / PROP_H).setScale(s / 2).setDepth(y + r * 0.3);
    if (kind === 'torch') this.addFlame(x, y + r * 0.5 - 82 * s, y + r * 0.3, 62 * s);
    if (kind === 'tree' || kind === 'pine' || kind === 'snowpine') this.tweens.add({ targets: img, angle: { from: -1.2, to: 1.2 }, duration: 1700 + ((x * 7) % 600), yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }

  /** The flickering flame of a torch and its pool of light. */
  private addFlame(x: number, y: number, depth: number, size: number): void {
    const cold = COLD.includes(this.setup.map.id), swing = 170 + ((x * 3 + y) % 7) * 18;
    const fire = this.add.image(x, y + 6, cold ? 'fx-coldflame' : 'fx-flame').setOrigin(0.5, 0.94).setScale(size / 200).setDepth(depth + 1);
    const halo = this.add.image(x, y - size * 0.35, 'fx-glow').setTint(cold ? 0x6fe8cf : 0xffa648).setBlendMode('ADD').setScale(size / 52).setAlpha(0.4).setDepth(depth + 2);
    this.tweens.add({ targets: fire, scaleY: (size / 200) * 1.18, scaleX: (size / 200) * 0.9, duration: swing, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.tweens.add({ targets: halo, alpha: 0.26, scale: (size / 52) * 1.12, duration: swing * 2.3, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }

  private addView(b: Body, animate: boolean): void {
    const root = this.add.container(b.x, b.y);
    root.add(this.add.image(0, b.r * 0.35, 'fx-shadow').setScale((b.r * 2.5) / 64));
    let sprite: Phaser.GameObjects.Image;
    let bar: View['bar'] = null, label: View['label'] = null, guard: View['guard'] = null, baseScale: number;
    if (b.type === 'unit') {
      const ring = this.add.graphics();
      ring.lineStyle(4, TEAM_COLOR[b.team], 0.95).strokeEllipse(0, b.r * 0.35, b.r * 2.2, b.r * 1.25);
      ring.fillStyle(TEAM_COLOR[b.team], 0.25).fillEllipse(0, b.r * 0.35, b.r * 2.2, b.r * 1.25);
      root.add(ring);
      if (UNITS[b.kind!].guard) {
        // The shield only blocks from the front, so draw an arc on the ground to show where that is
        guard = this.add.graphics().setPosition(0, b.r * 0.2);
        guard.lineStyle(9, 0x2b1b14, 0.9).beginPath().arc(0, 0, b.r * 1.3, -0.85, 0.85).strokePath().lineStyle(5, 0xffe08a, 1).beginPath().arc(0, 0, b.r * 1.3, -0.85, 0.85).strokePath();
        root.add(guard);
      }
      baseScale = (b.r * 4.5) / UNIT_W / 2;
      sprite = this.add.image(0, b.r * 0.62, this.unitTexture(b.kind!, b.team as Team)).setOrigin(0.5, UNIT_FOOT / UNIT_H);
      bar = this.add.graphics().setDepth(Depth.Label);
      label = this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '19px', fontStyle: 'bold', color: '#fff', stroke: '#2b1b14', strokeThickness: 5, resolution: 2 }).setOrigin(0, 0.5).setDepth(Depth.Label);
    } else {
      baseScale = this.propScale(b.type, b.r) / 2;
      sprite = this.add.image(0, b.r * 0.5, `prop-${b.type}`).setOrigin(0.5, PROP_FOOT / PROP_H);
    }
    sprite.setScale(baseScale);
    root.add(sprite);
    if (b.boss) {
      const crown = this.add.image(0, -b.r * 2.75, 'crown').setScale((b.r * 1.15) / 160);
      root.add(crown);
      this.tweens.add({ targets: crown, y: crown.y - 7, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    const v: View = { root, sprite, bar, label, ice: null, guard, baseScale, dust: 0, spin: 0, gone: false };
    this.views.set(b.id, v);
    if (animate) this.tweens.add({ targets: sprite, scale: { from: 0, to: baseScale }, duration: 420, delay: 40 + b.id * 28, ease: 'Back.out' });
    this.drawBar(b, v);
  }

  private drawBar(b: Body, v: View): void {
    if (!v.bar) return;
    const w = b.boss ? 120 : 52, h = b.boss ? 13 : 9;
    v.bar.clear();
    v.bar.fillStyle(0x2b1b14, 1).fillRoundedRect(-w / 2 - 3, -3, w + 6, h + 6, 4);
    v.bar.fillStyle(0x6b5a50, 1).fillRect(-w / 2, 0, w, h);
    const f = b.hp / b.maxHp;
    v.bar.fillStyle(TEAM_COLOR[b.team], 1).fillRect(-w / 2, 0, w * f, h);
    v.bar.fillStyle(0xffffff, 0.35).fillRect(-w / 2, 0, w * f, 3);
  }

  private syncViews(dt: number): void {
    const busy = this.mode === 'run';
    for (const [id, v] of this.views) {
      if (v.gone) continue;
      const b = this.battle.world.bodies[id];
      const speed = Math.hypot(b.vx, b.vy);
      v.root.setPosition(b.x, b.y).setDepth(b.y);
      if (b.type === 'unit') {
        const look = b === this.actor && this.lookAt !== null ? this.lookAt : b.facing;
        if (Math.abs(Math.cos(look)) > 0.05) v.sprite.setFlipX(Math.cos(look) < 0);
        v.guard?.setRotation(look);
        this.syncIce(b, v);
        // Lean back while sliding and straighten up after; units without HP tumble all the way
        const lean = b.hp <= 0 ? v.spin + speed * dt * 0.9 : Phaser.Math.Clamp(-b.vx * 0.028, -22, 22);
        v.spin = b.hp <= 0 ? lean : Phaser.Math.Linear(v.spin, lean, Math.min(1, dt * 14));
        v.sprite.setAngle(v.spin);
        const idle = speed < 5 && !busy ? Math.sin(this.time.now / 260 + id * 1.7) * 0.018 : 0;
        if (!this.tweens.isTweening(v.sprite)) v.sprite.setScale(v.baseScale * (1 - idle), v.baseScale * (1 + idle));
        v.bar!.setPosition(b.x, b.y + b.r * 0.62 + 12);
        v.label!.setPosition(b.x + (b.boss ? 68 : 33), b.y + b.r * 0.62 + 17);
        const text = b === this.actor || b.hp <= 0 ? '' : String(b.wait);
        if (v.label!.text !== text) v.label!.setText(text);
      } else {
        v.sprite.setAngle(Phaser.Math.Clamp(b.vx * 0.05, -16, 16));
      }
      if (speed > 90 && this.freeze <= 0) {
        v.dust += speed * dt;
        if (v.dust > 17) { v.dust = 0; this.emitters.puff.emitParticleAt(b.x, b.y + b.r * 0.5, 1); }
      }
    }
  }

  private syncIce(b: Body, v: View): void {
    if (b.frozen && !v.ice) {
      v.ice = this.add.image(0, -b.r * 0.75, 'fx-iceblock').setScale((b.r * 3.1) / 200);
      v.root.add(v.ice);
    } else if (!b.frozen && v.ice) {
      v.ice.destroy();
      v.ice = null;
      this.emitters.snow.emitParticleAt(b.x, b.y - 20, 10);
      sfx.ice();
    }
  }

  /** Fire walls and mines on the ground, following the simulation. */
  private syncGround(): void {
    const { world } = this.battle;
    for (const [id, list] of this.flameViews) {
      if (world.flames.some((f) => f.id === id)) continue;
      this.flameViews.delete(id);
      this.tweens.add({ targets: list, alpha: 0, scale: 0, duration: 260, onComplete: () => list.forEach((o) => o.destroy()) });
    }
    for (const f of world.flames) {
      if (this.flameViews.has(f.id)) continue;
      const ring = this.add.image(f.x, f.y + 6, 'fx-ring').setTint(TEAM_COLOR[f.team]).setScale((f.r * 2.3) / 200, (f.r * 1.5) / 200).setDepth(Depth.Decal + 1);
      const fire = this.add.image(f.x, f.y + 14, 'fx-flame').setOrigin(0.5, 0.94).setDepth(f.y + 4);
      const size = (f.r * 2.7) / 200;
      this.tweens.add({ targets: fire, scaleX: { from: 0, to: size }, scaleY: { from: 0, to: size }, duration: 240, ease: 'Back.out', onComplete: () => fire.active && this.tweens.add({ targets: fire, scaleY: size * 1.16, scaleX: size * 0.92, duration: 190 + (f.id % 5) * 24, yoyo: true, repeat: -1 }) });
      this.flameViews.set(f.id, [ring, fire]);
    }
    for (const [id, list] of this.mineViews) {
      if (world.mines.some((m) => m.id === id)) continue;
      this.mineViews.delete(id);
      list.forEach((o) => o.destroy());
    }
    for (const m of world.mines) {
      if (this.mineViews.has(m.id)) continue;
      const ring = this.add.image(m.x, m.y + 2, 'fx-ring').setTint(TEAM_COLOR[m.team]).setScale(0.27, 0.2).setDepth(Depth.Decal + 1);
      this.mineViews.set(m.id, [ring, this.add.image(m.x, m.y, 'fx-mine').setScale(0.72).setDepth(m.y - 12)]);
    }
    const vent = this.island.def.vents[world.vent];
    this.ventLabel.setVisible(!!vent);
    this.ventRing.setVisible(!!vent && world.ventIn <= 2);
    if (vent) {
      const n = String(Math.max(0, world.ventIn));
      if (this.ventLabel.text !== n) this.ventLabel.setText(n);
      this.ventLabel.setPosition(vent.x, vent.y - 40);
      this.ventRing.setPosition(vent.x, vent.y).setScale((VENT.r * 2) / 180).setAlpha(0.55 + Math.sin(this.time.now / 160) * 0.35);
      if (world.ventIn <= 2 && Math.random() < 0.3) this.emitters.ember.emitParticleAt(vent.x, vent.y, 1);
    }
  }

  // ───────────── Turns ─────────────

  private beginTurn(): void {
    const actor = this.battle.nextActor();
    this.actor = actor;
    this.hooks.onTurn(actor, this.battle);
    this.focus(actor.x, actor.y);
    if (this.setup.human[actor.team as Team]) {
      this.mode = 'aim';
      sfx.turn();
    } else {
      this.mode = 'think';
      this.thinking = searchAim(this.battle.world, actor.id, this.battle.rng, this.setup.fine);
    }
  }

  private fire(aim: Aim): void {
    this.battle.world.launch(this.actor!.id, aim.angle, aim.power);
    this.hooks.onFire();
    this.ahead = null;
    this.cancelAim();
    this.clock = 0;
    this.mode = 'run';
  }

  private endTurn(): void {
    const { world } = this.battle;
    this.mode = 'wait';
    const winner = this.hazard ? this.battle.finishHazard() : this.battle.finishAction(this.actor!);
    this.playEvents(world.events.splice(0));
    this.actor = null;
    this.hooks.onUnits(this.battle);
    if (winner !== null) {
      this.mode = 'over';
      this.time.delayedCall(900, () => this.hooks.onOver(winner, this.battle));
      return;
    }
    const wasHazard = this.hazard;
    this.hazard = false;
    this.time.delayedCall(wasHazard ? 420 : 260, () => {
      if (wasHazard || !this.battle.startHazard()) { this.beginTurn(); return; }
      this.hazard = true;
      this.clock = 0;
      this.mode = 'run';
      const v = world.events.find((e) => e.t === 'erupt');
      if (v && v.t === 'erupt') this.focus(v.x, v.y);
      this.playEvents(world.events.splice(0));
    });
  }

  update(_now: number, deltaMs: number): void {
    if (!this.sea) return;
    const dt = Math.min(deltaMs, 50) / 1000;
    this.sea.tilePositionX += dt * 9;
    this.sea.tilePositionY += dt * 4;
    this.time.timeScale = this.tweens.timeScale = this.speed;

    if (this.mode === 'think' && this.thinking) {
      // Think for a few milliseconds per frame to keep the picture smooth
      const until = performance.now() + 7;
      while (performance.now() < until) {
        const r = this.thinking.next();
        if (!r.done) continue;
        this.thinking = null;
        this.mode = 'show';
        this.showAim(this.actor!, r.value, false);
        this.time.delayedCall(620, () => { if (this.mode === 'show') this.fire(r.value); });
        break;
      }
    }

    if (this.mode === 'run') {
      if (this.freeze > 0) this.freeze -= deltaMs * this.speed;
      else {
        this.slowmo = Math.max(0, this.slowmo - deltaMs);
        this.clock += dt * this.speed * (this.slowmo > 0 ? 0.3 : 1);
        const { world } = this.battle;
        while (this.clock >= DT && this.freeze <= 0 && !world.settled) {
          this.clock -= DT;
          world.step();
          if (world.events.length) this.playEvents(world.events.splice(0));
        }
        if (world.settled) this.endTurn();
      }
      const fast = this.battle.world.bodies.filter((b) => b.present && b.vx * b.vx + b.vy * b.vy > 8000);
      if (fast.length) {
        const lead = fast.find((b) => b.id === this.battle.world.actorId) ?? fast[0];
        this.focus(lead.x, lead.y, dt * 5);
      }
    }
    this.syncViews(dt);
    this.syncShots();
    this.syncGround();

    const a = this.actor;
    this.marker.setVisible(!!a && this.mode !== 'run' && this.mode !== 'over');
    if (a) this.marker.setPosition(a.x, a.y - a.r * (a.boss ? 3.6 : 3.4) + Math.sin(this.time.now / 150) * 6);
    this.peek(dt);
    this.applyCamera(dt);
  }

  // ───────────── Events to effects ─────────────

  private playEvents(events: SimEvent[]): void {
    const { world } = this.battle;
    for (const e of events) {
      if (e.t === 'launch') sfx.launch(e.power);
      else if (e.t === 'shoot') this.onShoot(e.shot);
      else if (e.t === 'contact') this.onContact(e);
      else if (e.t === 'damage') this.onDamage(e);
      else if (e.t === 'blocked') {
        const { x, y, dx, dy, def } = e.shot;
        const stuck = this.add.image(x, y - 14, `fx-${def.type}`).setRotation(Math.atan2(dy, dx)).setScale(def.type === 'arrow' ? arrowSize(e.shot) : 0.4).setDepth(y + 30);
        this.tweens.add({ targets: stuck, alpha: 0, delay: 900, duration: 400, onComplete: () => stuck.destroy() });
        this.emitters.puff.emitParticleAt(x, y - 12, 5);
        sfx.wood(0.5);
      } else if (e.t === 'explode') {
        const mark = this.add.image(e.x, e.y, 'fx-scorch').setAlpha(0.8).setScale((e.r * 2.3) / 200).setDepth(Depth.Decal);
        if (!this.island.isLand(e.x, e.y)) mark.setVisible(false);
        this.emitters.ember.emitParticleAt(e.x, e.y - 10, 34);
        this.ripple(e.x, e.y, e.r * 2.2, 0xffc862);
        this.cameras.main.shake(260, 0.009);
        this.freeze = HIT_STOP;
        sfx.boom();
      } else if (e.t === 'splash') {
        const v = this.views.get(e.id)!, { liquid } = this.island.def, look = FALL[liquid], b = world.bodies[e.id];
        if (liquid === 'lava') this.emitters.ember.emitParticleAt(e.x, e.y + 8, 22);
        this.emitters.drop.setParticleTint(look.drop);
        if (liquid === 'void') this.emitters.puff.emitParticleAt(e.x, e.y + 6, 10);
        else {
          this.emitters.drop.emitParticleAt(e.x, e.y + 8, 26);
          this.ripple(e.x, e.y + 14, 130, look.ripple);
          this.time.delayedCall(170, () => this.ripple(e.x, e.y + 14, 90, look.ripple));
        }
        if (b.type === 'unit') this.word(e.x, e.y - 40, look.word, look.color);
        sfx[look.sound]();
        if (!b.boss) {
          v.gone = true;
          v.bar?.destroy();
          v.label?.destroy();
          // Whoever falls into the abyss spins and shrinks on the way down
          const deep = liquid === 'void';
          this.tweens.add({ targets: v.root, y: e.y + (deep ? 150 : 34), scale: deep ? 0.12 : 0.55, angle: deep ? 300 : 40, alpha: deep ? 0.2 : 0, duration: deep ? 900 : 520, ease: 'Quad.in', onComplete: () => v.root.setVisible(false) });
          if (b.type === 'unit') this.finisher();
        }
        this.hooks.onUnits(this.battle);
      } else if (e.t === 'climb') {
        const v = this.views.get(e.id)!;
        v.root.setPosition(e.x, e.y).setAlpha(0);
        this.tweens.add({ targets: v.root, alpha: 1, duration: 420 });
        this.ripple(e.x, e.y, 110, 0xffffff);
        if (e.rope) { this.word(e.x, e.y - 80, 'SAVED!', '#ffe08a'); sfx.swap(); }
      } else if (e.t === 'freeze') {
        const b = world.bodies[e.id];
        this.emitters.snow.emitParticleAt(b.x, b.y - 16, 18);
        sfx.ice();
      } else if (e.t === 'swap') {
        for (const id of [e.a, e.b]) {
          const b = world.bodies[id];
          this.flash(b.x, b.y - 14, 0xb98cff, 1);
          this.ripple(b.x, b.y, 120, 0xd3b1ff);
        }
        sfx.swap();
      } else if (e.t === 'wall') sfx.fire();
      else if (e.t === 'mine') sfx.click();
      else if (e.t === 'spin') {
        const s = this.add.image(e.x, e.y, 'fx-swirl').setScale((e.r * 2.1) / 200).setDepth(e.y + 60);
        this.tweens.add({ targets: s, angle: 620, alpha: { from: 1, to: 0 }, duration: 480, ease: 'Quad.out', onComplete: () => s.destroy() });
        sfx.wind();
      } else if (e.t === 'heal') {
        const b = world.bodies[e.id];
        this.drawBar(b, this.views.get(e.id)!);
        this.emitters.plus.emitParticleAt(b.x, b.y - 20, 7);
        this.floatText(b.x, b.y - 88, `+${e.amount}`, '#46b83c', 36);
        sfx.heal();
      } else if (e.t === 'aura') {
        const ring = this.add.image(e.x, e.y, 'fx-ring').setTint(e.kind === 'heal' ? 0x8bea74 : 0xffd84a).setDepth(Depth.Decal + 2);
        this.tweens.add({ targets: ring, scale: { from: 0.2, to: (e.r * 2) / 180 }, alpha: { from: 1, to: 0 }, duration: 620, ease: 'Quad.out', onComplete: () => ring.destroy() });
        if (e.kind === 'rally') { this.word(e.x, e.y - 80, 'CHARGE!', '#ffd84a'); sfx.horn(); }
      } else if (e.t === 'raise') {
        const v = this.views.get(e.graveId)!, b = world.bodies[e.id];
        v.gone = true;
        this.tweens.add({ targets: v.root, alpha: 0, scale: 0.3, duration: 260, onComplete: () => v.root.setVisible(false) });
        this.addView(b, true);
        this.emitters.soul.emitParticleAt(b.x, b.y, 22);
        sfx.raise();
        this.hooks.onUnits(this.battle);
      } else if (e.t === 'bolt') this.onBolt(e.points);
      else if (e.t === 'gust') this.onGust(e);
      else if (e.t === 'enrage') {
        const b = world.bodies[e.id];
        this.word(b.x, b.y - 120, 'RAGE!', '#ff4b33');
        this.flash(b.x, b.y - 20, 0xff4b33, 2.2);
        this.views.get(e.id)!.root.addAt(this.add.image(0, -b.r * 0.4, 'fx-glow').setTint(0xff3a22).setScale((b.r * 4) / 200).setAlpha(0.75), 0);
        sfx.horn();
      } else if (e.t === 'erupt') {
        this.emitters.ember.emitParticleAt(e.x, e.y, 60);
        this.flash(e.x, e.y, 0xffb03a, 2.4);
        this.word(e.x, e.y - 60, 'ERUPTION!', '#ff8a35');
        sfx.rumble();
      } else if (e.t === 'grave') {
        const v = this.views.get(e.id)!;
        v.gone = true;
        v.bar?.destroy();
        v.label?.destroy();
        this.tweens.add({ targets: v.root, alpha: 0, scale: 0.4, duration: 220, onComplete: () => v.root.setVisible(false) });
        this.addView(world.bodies[e.graveId], true);
        this.emitters.puff.emitParticleAt(e.x, e.y, 12);
        sfx.grave();
      }
    }
  }

  private onShoot(shot: Shot): void {
    const { type } = shot.def;
    const img = this.add.image(shot.x, shot.y - 16, `fx-${type}`).setRotation(type === 'bomb' || type === 'light' ? 0 : Math.atan2(shot.dy, shot.dx)).setDepth(Depth.Fx).setScale(type === 'arrow' ? arrowSize(shot) : 1.15);
    this.shotViews.set(shot, img);
    if (type === 'bullet') { this.flash(shot.x + shot.dx * 24, shot.y - 18, 0xffe27a, 0.8); this.emitters.puff.emitParticleAt(shot.x + shot.dx * 24, shot.y - 18, 8); sfx.gun(); }
    else if (type === 'arrow') sfx.arrow();
    else if (type === 'fireball' || type === 'flare') sfx.fire();
    else if (type === 'ice') sfx.ice();
    else sfx.magic();
  }

  private onBolt(points: { x: number; y: number }[]): void {
    const g = this.add.graphics().setDepth(Depth.Fx + 5);
    for (const [width, color, alpha] of [[16, 0xffd84a, 0.35], [8, 0xffe86a, 1], [3.5, 0xffffff, 1]]) {
      g.lineStyle(width, color, alpha).beginPath();
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i], n = Math.max(3, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 34));
        for (let k = 0; k <= n; k++) {
          // All three layers share the same bends, with sines instead of random numbers
          const jag = k === 0 || k === n ? 0 : Math.sin(k * 12.9 + i * 4.1) * 17, t = k / n, len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
          const x = a.x + (b.x - a.x) * t - ((b.y - a.y) / len) * jag, y = a.y + (b.y - a.y) * t + ((b.x - a.x) / len) * jag - 18;
          if (k === 0 && i === 1) g.moveTo(x, y); else g.lineTo(x, y);
        }
      }
      g.strokePath();
    }
    for (const p of points.slice(1)) { this.emitters.spark.emitParticleAt(p.x, p.y - 18, 10); this.flash(p.x, p.y - 18, 0xffe86a, 0.9); }
    this.tweens.add({ targets: g, alpha: 0, delay: 160, duration: 260, onComplete: () => g.destroy() });
    this.cameras.main.shake(180, 0.006);
    sfx.zap();
  }

  private onGust(e: Extract<SimEvent, { t: 'gust' }>): void {
    for (let i = 0; i < 9; i++) {
      const a = e.angle + (i / 8 - 0.5) * e.half * 1.8, far = e.range * (0.75 + (i % 3) * 0.12);
      const s = this.add.image(e.x, e.y, 'fx-swirl').setScale(0.12).setAlpha(0.95).setDepth(Depth.Fx);
      this.tweens.add({ targets: s, x: e.x + Math.cos(a) * far, y: e.y + Math.sin(a) * far, scale: 0.42, angle: 500, alpha: 0, delay: (i % 3) * 60, duration: 520, ease: 'Quad.out', onComplete: () => s.destroy() });
    }
    sfx.wind();
  }

  private flash(x: number, y: number, tint: number, scale: number): void {
    const f = this.add.image(x, y, 'fx-glow').setTint(tint).setBlendMode('ADD').setDepth(Depth.Fx).setScale(scale * 0.4);
    this.tweens.add({ targets: f, scale: scale, alpha: 0, duration: 260, ease: 'Quad.out', onComplete: () => f.destroy() });
  }

  private onContact(e: Extract<SimEvent, { t: 'contact' }>): void {
    if (e.speed < 25) return;
    const force = e.speed / 700;
    if (e.b === -1 && this.island.obstacles[e.o].kind === 'bumper') { sfx.spring(); this.flash(e.x, e.y - 10, 0xffffff, 0.8); }
    else if (e.b === -1) sfx.wood(force);
    else sfx.bump(force);
    this.emitters.puff.emitParticleAt(e.x, e.y, 2 + Math.round(force * 5));
    if (e.speed < MIN_HIT_SPEED * 1.5) return;
    this.emitters.spark.emitParticleAt(e.x, e.y - 14, 3 + Math.round(force * 6));
    for (const id of [e.a, e.b]) {
      const v = this.views.get(id);
      if (!v || v.gone) continue;
      this.tweens.killTweensOf(v.sprite);
      this.tweens.add({ targets: v.sprite, scaleX: { from: v.baseScale * 1.25, to: v.baseScale }, scaleY: { from: v.baseScale * 0.72, to: v.baseScale }, duration: 260, ease: 'Back.out' });
    }
  }

  private onDamage(e: Extract<SimEvent, { t: 'damage' }>): void {
    const b = this.battle.world.bodies[e.id], v = this.views.get(e.id)!;
    this.drawBar(b, v);
    v.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    this.time.delayedCall(90, () => v.sprite.active && v.sprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY));
    const light = e.source === 'bump' || e.source === 'fall';
    if (light) sfx.hit(0.1);
    else {
      const text = e.source === 'death' ? 'K.O.!' : e.guarded ? 'BLOCK!' : e.crit ? 'BACKSTAB!' : SOURCE_WORD[e.source] ?? WORDS[Math.floor(Math.random() * WORDS.length)];
      this.word(b.x, b.y - 66, text, e.guarded ? '#ffe08a' : e.crit ? '#ff9b4a' : '#fff');
      this.freeze = Math.max(this.freeze, Math.min(150, HIT_STOP + e.amount * 1.2));
      this.cameras.main.shake(130, 0.003 + Math.min(e.amount, 50) * 0.00016);
      if (e.guarded) sfx.clank(); else if (e.source === 'shot') sfx.arrowHit(); else if (e.source === 'strike' || e.source === 'death') sfx.hit(e.amount / 40);
    }
    this.floatText(b.x, b.y - 92, String(e.amount), '#ff4b33', light ? 28 : e.crit ? 54 : 42);
    if (b.hp <= 0) this.finisher();
    this.hooks.onUnits(this.battle);
  }

  private floatText(x: number, y: number, text: string, color: string, size: number): void {
    const n = this.add.text(x, y, text, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold', color, stroke: '#fff', strokeThickness: 7, resolution: 2 }).setOrigin(0.5).setDepth(Depth.Word + 1);
    n.setShadow(0, 3, '#2b1b14', 0, true, false);
    this.tweens.add({ targets: n, y: y - 46, scale: { from: 1.5, to: 1 }, duration: 420, ease: 'Back.out' });
    this.tweens.add({ targets: n, alpha: 0, delay: 620, duration: 260, onComplete: () => n.destroy() });
  }

  /** The blow that decides the battle plays in slow motion. */
  private finisher(): void {
    const { world } = this.battle;
    if (world.units(0).length === 0 || world.units(1).length === 0) this.slowmo = 750;
  }

  private word(x: number, y: number, text: Phrase, color: string): void {
    const burst = this.add.image(0, 0, 'fx-burst').setScale(0.62);
    const label = this.add.text(0, 0, t(text), { fontFamily: FONT, fontSize: '34px', fontStyle: 'bold', color, stroke: '#2b1b14', strokeThickness: 8, resolution: 2 }).setOrigin(0.5);
    if (label.width > 150) label.setScale(150 / label.width);
    const c = this.add.container(x, y, [burst, label]).setDepth(Depth.Word).setAngle(Phaser.Math.Between(-12, 12));
    this.tweens.add({ targets: c, scale: { from: 0.3, to: 1 }, duration: 170, ease: 'Back.out' });
    this.tweens.add({ targets: c, alpha: 0, delay: 430, duration: 200, onComplete: () => c.destroy() });
  }

  private ripple(x: number, y: number, size: number, tint: number): void {
    const r = this.add.image(x, y, 'fx-ripple').setTint(tint).setDepth(Depth.Decal + 2);
    this.tweens.add({ targets: r, scale: { from: 0.1, to: size / 176 }, alpha: { from: 1, to: 0 }, duration: 480, ease: 'Quad.out', onComplete: () => r.destroy() });
  }

  private syncShots(): void {
    const live = this.battle.world.shots;
    for (const [shot, img] of this.shotViews) {
      if (!live.includes(shot)) { img.destroy(); this.shotViews.delete(shot); continue; }
      // The arc only changes the height on screen
      const t = 1 - shot.left / shot.total, lift = shot.def.lob ? Math.sin(Math.PI * t) * shot.total * 0.42 : 0;
      img.setPosition(shot.x, shot.y - 16 - lift);
      const { type } = shot.def;
      if (type === 'bomb') img.setAngle(t * 540);
      if (type === 'fireball' || type === 'flare') this.emitters.ember.emitParticleAt(img.x, img.y, 2);
      else if (type === 'ice') this.emitters.snow.emitParticleAt(img.x, img.y, 1);
      else if (type === 'dark') this.emitters.soul.emitParticleAt(img.x, img.y, 1);
      else if (type === 'orb' || type === 'missile' || type === 'comet') this.emitters.spark.emitParticleAt(img.x, img.y, 1);
      else if (type === 'light') this.emitters.plus.emitParticleAt(img.x, img.y, 1);
    }
  }

  // ───────────── Aiming ─────────────

  private world2(p: { x: number; y: number }): Phaser.Math.Vector2 {
    const c = this.cameras.main;
    return new Phaser.Math.Vector2(this.view.x + (p.x - c.width / 2) / c.zoom, this.view.y + (p.y - c.height / 2) / c.zoom);
  }

  private onDown(p: Phaser.Input.Pointer): void {
    if (!this.sea) return;
    if (this.input.pointer1.isDown && this.input.pointer2.isDown) {
      this.cancelAim();
      this.drag = null;
      this.pinch = this.fingerGap();
      return;
    }
    const w = this.world2(p);
    if (this.mode === 'aim' && this.actor) {
      const grab = Math.max(this.actor.r * 2.1, (44 * this.dpr) / this.cameras.main.zoom);
      // The figure is drawn above the center of its circle, so the grab point sits higher too
      if (Math.hypot(w.x - this.actor.x, w.y - (this.actor.y - this.actor.r * 0.6)) < grab) {
        this.drag = { mode: 'aim', id: p.id, x: p.x, y: p.y, cx: 0, cy: 0 };
        this.hooks.onAim();
        return;
      }
    }
    this.drag = { mode: 'pan', id: p.id, x: p.x, y: p.y, cx: this.view.x, cy: this.view.y };
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (this.pinch > 0) {
      if (!this.input.pointer1.isDown || !this.input.pointer2.isDown) { this.pinch = 0; return; }
      const gap = this.fingerGap(), { pointer1: a, pointer2: b } = this.input;
      this.zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, gap / this.pinch);
      this.pinch = gap;
      return;
    }
    const d = this.drag;
    if (!d || d.id !== p.id) return;
    if (d.mode === 'pan') {
      const z = this.cameras.main.zoom;
      this.view.x = d.cx - (p.x - d.x) / z;
      this.view.y = d.cy - (p.y - d.y) / z;
      this.clampView();
      return;
    }
    if (this.mode !== 'aim' || !this.actor) return;
    const dx = (p.x - d.x) / this.dpr, dy = (p.y - d.y) / this.dpr, pull = Math.hypot(dx, dy);
    if (pull < PULL_DEAD) {
      this.aim = this.lookAt = null;
      this.ahead = { x: this.actor.x, y: this.actor.y };
      this.aimPath.clear();
      this.aimArrow.clear();
      return;
    }
    const power = Phaser.Math.Clamp((pull - PULL_DEAD) / (PULL_MAX - PULL_DEAD), 0, 1);
    this.aim = { angle: Math.atan2(-dy, -dx), power: Math.max(MIN_POWER, power) };
    this.showAim(this.actor, this.aim, true);
  }

  private onUp(p: Phaser.Input.Pointer): void {
    this.pinch = 0;
    const d = this.drag;
    if (!d || d.id !== p.id) return;
    this.drag = null;
    if (d.mode !== 'aim') {
      if (Math.hypot(p.x - d.x, p.y - d.y) < 8 * this.dpr && this.battle) {
        const w = this.world2(p);
        const near = this.battle.world.units().map((b) => ({ b, d: Math.hypot(b.x - w.x, b.y - b.r * 0.6 - w.y) - b.r })).sort((a, b) => a.d - b.d)[0];
        if (near && near.d < 24) this.hooks.onInspect(near.b);
      }
      return;
    }
    const aim = this.aim;
    if (aim && this.mode === 'aim') this.fire(aim); else this.cancelAim();
  }

  private cancelAim(): void {
    if (this.ahead && this.actor) this.focus(this.actor.x, this.actor.y);
    this.aim = this.lookAt = this.ahead = null;
    if (this.drag?.mode === 'aim') this.drag = null;
    this.aimPath?.clear();
    this.aimArrow?.clear();
  }

  private showAim(who: Body, aim: Aim, detailed: boolean): void {
    this.lookAt = aim.angle;
    const heat = Phaser.Display.Color.Interpolate.ColorWithColor(Phaser.Display.Color.ValueToColor(0xffc62e), Phaser.Display.Color.ValueToColor(0xe5281b), 100, aim.power * 100);
    this.drawArrow(who, aim, Phaser.Display.Color.GetColor(heat.r, heat.g, heat.b));
    this.aimPath.clear();
    if (!detailed) return;
    const preview = previewAim(this.battle.world, who.id, aim.angle, aim.power);
    // Arrows fly beyond the landing point, so look at the farthest hit
    const reach = (p: { x: number; y: number }) => Math.hypot(p.x - who.x, p.y - who.y);
    this.ahead = [preview.end, ...preview.shots.filter((s) => s.hits).map((s) => s.to)].reduce((a, b) => (reach(b) > reach(a) ? b : a));
    this.drawPreview(who, preview);
  }

  private drawArrow(who: Body, aim: Aim, color: number): void {
    const g = this.aimArrow.clear();
    const c = Math.cos(aim.angle), s = Math.sin(aim.angle);
    const near = who.r + 8, far = near + 30 + aim.power * 58, head = 26, w0 = 5, w1 = 9;
    const at = (along: number, side: number) => new Phaser.Math.Vector2(who.x + c * along - s * side, who.y - 8 + s * along + c * side);
    const shape = [at(near, -w0), at(far - head, -w1), at(far - head, -w1 - 14), at(far, 0), at(far - head, w1 + 14), at(far - head, w1), at(near, w0)];
    g.fillStyle(color, 1).fillPoints(shape, true);
    g.lineStyle(5, 0x2b1b14, 1).strokePoints(shape, true, true);
  }

  private drawPreview(who: Body, p: AimPreview): void {
    const g = this.aimPath;
    const dashed = (from: { x: number; y: number }, to: { x: number; y: number }, color: number, lift = 0) => {
      const len = Math.hypot(to.x - from.x, to.y - from.y);
      const at = (d: number) => { const t = Math.min(1, d / len); return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - Math.sin(Math.PI * t) * lift }; };
      for (let d = 0; d < len; d += 22) {
        const a = at(d), b = at(d + 12);
        g.lineStyle(9, 0x2b1b14, 0.55).lineBetween(a.x, a.y, b.x, b.y).lineStyle(4, color, 1).lineBetween(a.x, a.y, b.x, b.y);
      }
    };
    for (const s of p.shots) {
      dashed(s.from, s.to, s.hits ? 0xff5a36 : 0xfff3c4, s.lob ? Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y) * 0.42 : 0);
      if (s.blast) g.fillStyle(0xff7a2e, 0.2).fillCircle(s.to.x, s.to.y, s.blast).lineStyle(4, 0xff7a2e, 0.9).strokeCircle(s.to.x, s.to.y, s.blast);
      if (s.light) g.fillStyle(0x8bea74, 0.22).fillCircle(s.to.x, s.to.y, s.light).lineStyle(4, 0x5fc44a, 0.9).strokeCircle(s.to.x, s.to.y, s.light);
      if (s.wall) {
        const len = Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y) || 1, nx = -(s.to.y - s.from.y) / len, ny = (s.to.x - s.from.x) / len;
        g.lineStyle(26, 0xff7a2e, 0.45).lineBetween(s.to.x - nx * WALL_HALF, s.to.y - ny * WALL_HALF, s.to.x + nx * WALL_HALF, s.to.y + ny * WALL_HALF);
      }
    }
    if (p.bolt) for (let i = 1; i < p.bolt.length; i++) dashed(p.bolt[i - 1], p.bolt[i], p.bolt.length > 2 || i > 1 ? 0xffd84a : 0xfff3c4);
    if (p.gust) {
      const { x, y, angle, range, half } = p.gust;
      g.fillStyle(0xe8fff6, 0.3).slice(x, y, range, angle - half, angle + half).fillPath();
      g.lineStyle(4, 0xffffff, 0.85).slice(x, y, range, angle - half, angle + half).strokePath();
    }
    let walked = 0;
    for (let i = 1; i < p.path.length; i++) {
      walked += Math.hypot(p.path[i].x - p.path[i - 1].x, p.path[i].y - p.path[i - 1].y);
      if (walked < 24) continue;
      walked = 0;
      g.fillStyle(0x2b1b14, 0.75).fillCircle(p.path[i].x, p.path[i].y, 8).fillStyle(0xffffff, 1).fillCircle(p.path[i].x, p.path[i].y, 5.5);
    }
    const { x, y } = p.end;
    if (p.outcome === 'water') {
      g.lineStyle(13, 0x2b1b14, 1).lineBetween(x - 17, y - 17, x + 17, y + 17).lineBetween(x + 17, y - 17, x - 17, y + 17);
      g.lineStyle(7, 0xff4b33, 1).lineBetween(x - 17, y - 17, x + 17, y + 17).lineBetween(x + 17, y - 17, x - 17, y + 17);
      return;
    }
    if (p.aura && p.outcome === 'stop') g.fillStyle(0xfff3c4, 0.14).fillCircle(x, y, p.aura).lineStyle(3.5, 0xfff3c4, 0.85).strokeCircle(x, y, p.aura);
    g.lineStyle(8, 0x2b1b14, 0.7).strokeCircle(x, y, who.r).lineStyle(4, 0xffffff, 1).strokeCircle(x, y, who.r).fillStyle(0xffffff, 0.25).fillCircle(x, y, who.r);
    for (const a of p.after) {
      const n = a.from, L = 64;
      g.lineStyle(5, 0xff5a36, 1).lineBetween(n.x, n.y, n.x + a.dx * L, n.y + a.dy * L);
      g.fillStyle(0xff5a36, 1).fillTriangle(n.x + a.dx * (L + 16), n.y + a.dy * (L + 16), n.x + a.dx * L - a.dy * 9, n.y + a.dy * L + a.dx * 9, n.x + a.dx * L + a.dy * 9, n.y + a.dy * L - a.dx * 9);
    }
  }

  // ───────────── Camera ─────────────

  private fingerGap(): number {
    const { pointer1: a, pointer2: b } = this.input;
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  /** Shows the whole map by default. On phones that would make the units too small, so zoom in and follow the current one. */
  private fit(): void {
    const w = window.innerWidth, h = window.innerHeight;
    const whole = Math.min(w / (MAP_W + 60), h / (MAP_H + 190));
    this.view.min = whole * 0.9;
    this.view.zoom = this.userZoomed ? Math.max(this.view.zoom, this.view.min) : Math.max(whole, 0.52);
    this.clampView();
  }

  /** Rotation or resize: drops a half-finished aim and centers the camera on the current unit again. */
  private refit(): void {
    this.cancelAim();
    this.drag = null;
    this.tweens.killTweensOf(this.view);
    if (this.actor) { this.view.x = this.actor.x; this.view.y = this.actor.y; }
    this.fit();
  }

  private zoomAt(px: number, py: number, factor: number): void {
    this.tweens.killTweensOf(this.view);
    const before = this.world2({ x: px, y: py });
    this.view.zoom = Phaser.Math.Clamp(this.view.zoom * factor, this.view.min, 1.6);
    this.userZoomed = true;
    this.cameras.main.setZoom(this.view.zoom * this.dpr);
    const after = this.world2({ x: px, y: py });
    this.view.x += before.x - after.x;
    this.view.y += before.y - after.y;
    this.clampView();
  }

  private clampView(): void {
    const { view } = this;
    const mine = this.actor && this.setup.human[this.actor.team as Team] ? this.actor : null;
    const halfW = window.innerWidth / view.zoom / 2, halfH = window.innerHeight / view.zoom / 2;
    const bar = 70 / view.zoom;
    const clampAxis = (v: number, half: number, lo: number, hi: number, at?: number) => {
      let from = lo + half, to = hi - half;
      if (from > to) from = to = (lo + hi) / 2;
      if (at !== undefined) {
        const slack = Math.max(0, half - PULL_ROOM / view.zoom);
        from = Math.min(from, at + slack);
        to = Math.max(to, at - slack);
      }
      return Phaser.Math.Clamp(v, from, to);
    };
    view.x = clampAxis(view.x, halfW, -30, MAP_W + 30, mine?.x);
    view.y = clampAxis(view.y, halfH, -10 - bar, MAP_H + 50 + (window.innerHeight < 500 ? bar : 0), mine?.y);
  }

  /** Moves the camera toward a target. Stays put when the whole map is visible. */
  private focus(x: number, y: number, amount = 1): void {
    if (this.drag?.mode === 'pan') return;
    if (amount >= 1) {
      this.tweens.killTweensOf(this.view);
      // Work out where it can stop before moving. Clamping on the way makes the picture jump when the turn changes
      const { view } = this, from = { x: view.x, y: view.y };
      Object.assign(view, { x, y });
      this.clampView();
      const to = { x: view.x, y: view.y };
      Object.assign(view, from);
      this.tweens.add({ targets: view, ...to, duration: 320, ease: 'Sine.inOut' });
    } else {
      this.view.x += (x - this.view.x) * amount;
      this.view.y += (y - this.view.y) * amount;
      this.clampView();
    }
  }

  /** While aiming at something off screen, pans toward it, always keeping your own unit in the picture. */
  private peek(dt: number): void {
    const { actor, ahead, view } = this;
    if (this.mode !== 'aim' || this.drag?.mode !== 'aim' || !actor || !ahead) return;
    const near = (size: number, margin: number) => Math.max(0, (size / 2 - margin) / view.zoom);
    const nx = near(window.innerWidth, 70), ny = near(window.innerHeight, window.innerHeight < 500 ? 90 : 190), k = Math.min(1, dt * 7);
    const axis = (v: number, me: number, to: number, n: number) => Phaser.Math.Clamp(Phaser.Math.Clamp(v, to - n, to + n), me - n, me + n);
    view.x += (axis(view.x, actor.x, ahead.x, nx) - view.x) * k;
    view.y += (axis(view.y, actor.y, ahead.y, ny) - view.y) * k;
    this.clampView();
  }

  private applyCamera(dt: number): void {
    const c = this.cameras.main, target = this.view.zoom * this.dpr;
    c.setZoom(Phaser.Math.Linear(c.zoom, target, Math.min(1, dt * 18)));
    c.centerOn(this.view.x, this.view.y);
  }
}
