import { ja } from './lang/ja.ts';
import { ko } from './lang/ko.ts';
import { zh } from './lang/zh.ts';

export type Lang = 'en' | 'zh' | 'ko' | 'ja';
export const LANGS: { id: Lang; name: string; html: string }[] = [
  { id: 'en', name: 'English', html: 'en' }, { id: 'zh', name: '中文', html: 'zh-CN' }, { id: 'ko', name: '한국어', html: 'ko' }, { id: 'ja', name: '日本語', html: 'ja' },
];
/**
 * A phrase the player can see. The English text is the key, so English needs no book, and a phrase missing from a book does not compile.
 * When one English text needs two translations, a note after "|" tells them apart; the note is never shown.
 */
export type Phrase = keyof typeof zh;
export type Book = Record<Phrase, string>;
export const BOOKS: Record<Exclude<Lang, 'en'>, Book> = { zh, ko, ja };

let lang: Lang = 'en';
export const currentLang = () => lang;
export const setLang = (l: Lang) => { lang = l; };

/** The phrase in the current language, with each {name} replaced by its value in vars. */
export function t(text: Phrase, vars?: Record<string, string | number>): string {
  const s = lang === 'en' ? text.split('|')[0] : BOOKS[lang][text];
  return vars ? s.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all)) : s;
}
