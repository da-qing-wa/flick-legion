import { LANGS, currentLang, setLang, t, type Lang } from '../i18n.ts';
import { freshProgress, repair, type Progress } from '../sim/progress.ts';
import { DEFAULT_TUNING, type Tuning } from '../sim/world.ts';
import { store } from './store.ts';

const read = (key: string): unknown => {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; }
};

export const progress: Progress = repair(read('save'));
export const saveProgress = () => store('save', JSON.stringify(progress));
export function resetProgress(): void {
  Object.assign(progress, freshProgress());
  saveProgress();
}

/** Values tuned in the "Game feel" panel, used on every stage. */
export const feel: Tuning = { ...DEFAULT_TUNING, ...(read('tuning') as Partial<Tuning> | null) };
export const saveFeel = () => store('tuning', JSON.stringify(feel));

const seen = new Set<string>(Array.isArray(read('seen')) ? (read('seen') as string[]) : []);
/** True the first time, false ever after. */
export function firstTime(key: string): boolean {
  if (seen.has(key)) return false;
  seen.add(key);
  store('seen', JSON.stringify([...seen]));
  return true;
}

/** What to refresh when the language changes; registered by main.ts. */
export const onLang: (() => void)[] = [];
function applyLang(): void {
  document.documentElement.lang = LANGS.find((l) => l.id === currentLang())!.html;
  document.title = t('Flick Legion (A Finger Shot RPG Fan Tribute)');
}
/** English by default; a choice is remembered. */
export function chooseLang(id: Lang): void {
  setLang(id);
  store('lang', JSON.stringify(id));
  applyLang();
  onLang.forEach((f) => f());
}
// A link can ask for a language, as in ?lang=ja; the player's own choice wins
const saved = LANGS.find((l) => l.id === (read('lang') ?? new URLSearchParams(location.search).get('lang')));
if (saved) setLang(saved.id);
applyLang();
