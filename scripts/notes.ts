/** Prints the release notes of one version from CHANGELOG.md. Usage: node scripts/notes.ts 1.0.0 */
import { readFileSync } from 'node:fs';

const version = process.argv[2];
const section = readFileSync('CHANGELOG.md', 'utf8').split(/^## /m).find((s) => s.split(/\s/, 1)[0] === version);
const notes = section?.slice(section.indexOf('\n')).trim();
if (!notes) {
  console.error(`CHANGELOG.md has no notes for ${version}`);
  process.exit(1);
}
console.log(notes);
