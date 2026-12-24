import Phaser from 'phaser';
import { unlockAudio } from './game/audio.ts';
import { Hud } from './game/hud.ts';
import { onLang, progress } from './game/save.ts';
import { BattleScene } from './game/scene.ts';
import { App } from './ui/app.ts';

const dpr = () => Math.min(window.devicePixelRatio || 1, 2);

const hud = new Hud();
const scene: BattleScene = new BattleScene({
  onTurn: (actor, battle) => hud.turn(actor, battle),
  onUnits: (battle) => hud.units(battle),
  onOver: (winner, battle) => hud.over(winner, battle),
  onAim: () => hud.hideHint(),
  onFire: () => hud.fired(),
  onInspect: (b) => hud.inspect(b),
}, () => {
  // The canvas is black until its first frame, so reveal it once it is ready; otherwise the app flashes black on start
  document.getElementById('stage')!.style.visibility = '';
  document.getElementById('boot')!.remove();
  app.title();
});
hud.attach(scene);
const app = new App(scene, hud);
onLang.push(() => hud.relabel());

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'stage',
  backgroundColor: '#3f9fe6',
  // Render at physical pixels and scale back down, which keeps high-density screens sharp
  scale: { mode: Phaser.Scale.NONE, width: innerWidth * dpr(), height: innerHeight * dpr(), zoom: 1 / dpr() },
  input: { activePointers: 2 },
  audio: { noAudio: true },
  scene,
});
window.addEventListener('resize', () => {
  game.scale.setZoom(1 / dpr());
  game.scale.resize(innerWidth * dpr(), innerHeight * dpr());
});
window.addEventListener('pointerdown', unlockAudio, { capture: true });
window.addEventListener('keydown', unlockAudio, { capture: true });

// The Back button on Android, which the app passes on (see MainActivity), and Esc on a keyboard. False on the title page, where Back leaves the app
const goBack = (): boolean => {
  const back = [...document.querySelectorAll<HTMLElement>('.veil .back, #knobs:not([hidden]) #knob-close, #hud:not([hidden]) #menu, #ui:not([hidden]) .bar .back')];
  const box = back.findLast((b) => b.closest('.veil'));
  (box ?? back.find((b) => b.id === 'knob-close') ?? back[0])?.click();
  return back.length > 0;
};
Object.assign(window, { goBack });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') goBack(); });

if (import.meta.env.DEV) Object.assign(window, { scene, app, hud, progress });
