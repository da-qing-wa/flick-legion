/** Everything worth remembering. All of it lives in localStorage, as strings. */
const KEYS = ['save', 'tuning', 'seen', 'lang', 'speed', 'muted', 'musicOff'] as const;
type Key = (typeof KEYS)[number];

let backup: ((key: Key, value: string) => void) | null = null;

export function store(key: Key, value: string): void {
  localStorage.setItem(key, value);
  backup?.(key, value);
}

/**
 * In the phone apps a second copy is kept by the system: iOS may clear web data when storage runs low, and this brings it back.
 * Has to finish before the save is read. If reading the backup fails, stop writing to it, so a good copy is never overwritten.
 */
export async function restore(): Promise<void> {
  if (!('Capacitor' in window)) return;
  const { Preferences } = await import('@capacitor/preferences');
  const saved = await Promise.all(KEYS.map((key) => Preferences.get({ key })));
  KEYS.forEach((key, i) => {
    const kept = saved[i].value, local = localStorage.getItem(key);
    if (local === null && kept !== null) localStorage.setItem(key, kept);
    else if (local !== null && local !== kept) void Preferences.set({ key, value: local });
  });
  backup = (key, value) => void Preferences.set({ key, value });
}

/** True in the browser of an iPhone or iPad: it may delete a site's data after a week without a visit, unless the site was added to the home screen. */
export const losesSaves = (): boolean => !('Capacitor' in window) && navigator.maxTouchPoints > 1 && (navigator as { standalone?: boolean }).standalone === false;
