import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { BOOKS, LANGS, currentLang, setLang, t } from '../src/i18n.ts';

const slots = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
const root = new URL('../', import.meta.url);
/** Everything we write by hand, apart from the books themselves. */
const sources = ['src', 'scripts', 'tests'].flatMap((dir) => readdirSync(new URL(dir, root), { recursive: true, encoding: 'utf8' }).filter((f) => /\.(ts|css|swift)$/.test(f)).map((f) => `${dir}/${f}`)).filter((f) => !f.startsWith('src/lang/'));
const read = (f: string) => readFileSync(new URL(f, root), 'utf8');

test('English is the default', () => {
  assert.equal(currentLang(), 'en');
  assert.equal(LANGS[0].id, 'en');
});

// A phrase missing from a book, or a phrase in the game that no book knows, already fails to compile.
test('every phrase in the books is used, and translations keep its slots', () => {
  const code = sources.filter((f) => f.startsWith('src/')).map(read).join('\n');
  for (const [lang, book] of Object.entries(BOOKS)) for (const [en, s] of Object.entries(book)) {
    assert.ok(code.includes(`'${en.replaceAll("'", "\\'")}'`), `${lang}, unused: ${en}`);
    assert.equal(slots(s), slots(en), `${lang}: ${en}`);
    assert.ok(s, `${lang}, empty: ${en}`);
  }
});

test('Korean has no Chinese characters left in it', () => {
  for (const [en, s] of Object.entries(BOOKS.ko)) assert.doesNotMatch(s, /\p{Script=Han}/u, en);
});

test('the source is written in English; other languages live in src/lang', () => {
  for (const f of [...sources, 'CHANGELOG.md', 'docs/DESIGN.md', 'docs/DEVELOPMENT.md', '.github/workflows/release.yml', '.github/workflows/pages.yml']) if (f !== 'src/i18n.ts') assert.doesNotMatch(read(f), /[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}]/u, f);
});

test('t picks the current language, fills in the slots and hides notes', () => {
  assert.equal(t('Floor {n}', { n: 7 }), 'Floor 7');
  assert.equal(t('Red|medal'), 'Red');
  setLang('zh');
  assert.equal(t('Floor {n}', { n: 7 }), '\u7b2c 7 \u5c42');
  setLang('ko');
  assert.equal(t('Floor {n}', { n: 7 }), '7\uce35');
  setLang('en');
});
