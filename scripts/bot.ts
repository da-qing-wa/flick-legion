/**
 * Plays the game in a browser by itself, dragging with real mouse events, so it takes exactly the same path as a person.
 * It advances the frames on its own, so it also runs in a background tab, and faster than real time.
 * Development server only. In the console: (await import('/scripts/bot.ts')).play()
 */
import type { BattleScene } from '../src/game/scene.ts';
import { chooseAim, type Aim } from '../src/sim/ai.ts';

const scene = (window as unknown as { scene: BattleScene }).scene;
const channel = new MessageChannel();
const breathe = () => new Promise<void>((r) => { channel.port1.onmessage = () => r(); channel.port2.postMessage(0); });
let clock = performance.now();
/** Milliseconds each frame took, to estimate performance. */
export const cost: number[] = [];
export const log: { kind: string; power: number; angle: number }[] = [];

// Tweens normally follow the real clock; make them follow the frames we advance
(scene.tweens as unknown as { getDelta(): number }).getDelta = () => 1000 / 60;

export async function frames(n: number): Promise<void> {
  scene.game.loop.sleep();
  for (let i = 0; i < n; i++) {
    const t = performance.now();
    scene.game.step((clock += 1000 / 60), 1000 / 60);
    cost.push(performance.now() - t);
    if (i % 6 === 5) await breathe();
  }
}

/** Advances the picture until the condition holds, for at most `max` frames. */
export async function until(f: () => unknown, max = 3600): Promise<boolean> {
  for (let i = 0; i < max; i++) { if (f()) return true; await frames(1); if (i % 6 === 5) await breathe(); }
  return !!f();
}

export function toScreen(x: number, y: number): [number, number] {
  const c = scene.cameras.main, d = scene.scale.width / innerWidth;
  return [((x - c.midPoint.x) * c.zoom + c.width / 2) / d, ((y - c.midPoint.y) * c.zoom + c.height / 2) / d];
}

export function mouse(type: 'mousedown' | 'mousemove' | 'mouseup', x: number, y: number): void {
  document.querySelector('canvas')!.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, button: 0, buttons: type === 'mouseup' ? 0 : 1 }));
}

/** Tremor of the stand-in player in degrees, separate from how well the stage's AI aims. */
export const player = { error: 3 };
function choose(id: number): Aim {
  const { world, rng } = scene.battle, tuning = world.tuning;
  world.tuning = { ...tuning, aiError: player.error };
  const aim = chooseAim(world, id, rng);
  world.tuning = tuning;
  return aim;
}

/** Waits for the player's turn, presses and drags into place, and returns the function that lets go. */
export async function drag(want?: Aim): Promise<() => void> {
  await until(() => scene.mode === 'aim' || scene.mode === 'over');
  if (scene.mode === 'over') return () => {};
  await frames(26);
  const a = scene.actor!, aim = want ?? choose(a.id);
  const [x, y] = toScreen(a.x, a.y - a.r * 0.6), pull = 16 + aim.power * 134;
  const qx = x - Math.cos(aim.angle) * pull, qy = y - Math.sin(aim.angle) * pull;
  mouse('mousedown', x, y);
  for (let i = 1; i <= 4; i++) { mouse('mousemove', x + ((qx - x) * i) / 4, y + ((qy - y) * i) / 4); await frames(1); }
  const got = scene.aim, turn = got ? got.angle - aim.angle : NaN;
  log.push({ kind: a.kind!, power: got ? got.power - aim.power : NaN, angle: Math.atan2(Math.sin(turn), Math.cos(turn)) });
  return () => mouse('mouseup', qx, qy);
}

/** Plays up to `turns` shots for the player, or until the battle is decided. */
export async function play(turns = 200): Promise<void> {
  for (let i = 0; i < turns && scene.mode !== 'over'; i++) { (await drag())(); await frames(4); }
}

/** Captures the current picture around world position (x, y), for comparison sheets. */
export function snap(x: number, y: number, label: string, size = 300): HTMLElement {
  const src = document.querySelector('canvas')!, d = scene.scale.width / innerWidth, [sx, sy] = toScreen(x, y);
  const c = document.createElement('canvas'), box = document.createElement('div');
  c.width = c.height = size;
  c.getContext('2d')!.drawImage(src, sx * d - size, sy * d - size, size * 2, size * 2, 0, 0, size, size);
  box.append(c, label);
  box.style.cssText = 'font:700 15px sans-serif;text-align:center;background:#fff';
  c.style.cssText = 'width:100%;display:block';
  return box;
}
