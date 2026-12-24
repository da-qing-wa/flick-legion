/** Runs on `npm version`: gives the iPhone project the same version and raises its build number by one. */
import { readFileSync, writeFileSync } from 'node:fs';

const FILE = 'ios/App/App.xcodeproj/project.pbxproj';
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const project = readFileSync(FILE, 'utf8');
const build = Number(project.match(/CURRENT_PROJECT_VERSION = (\d+);/)![1]) + 1;
writeFileSync(FILE, project
  .replace(/CURRENT_PROJECT_VERSION = \d+;/g, `CURRENT_PROJECT_VERSION = ${build};`)
  .replace(/MARKETING_VERSION = [\d.]+;/g, `MARKETING_VERSION = ${version};`));
console.log(`iPhone project: version ${version}, build ${build}`);
