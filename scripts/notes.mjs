// The text that a release is published with: what is new, from CHANGELOG.md, and how to
// install it. Complains when the version is not the one in package.json, or has no story.
//
//   node scripts/notes.mjs v1.0.0
import { readFileSync } from 'node:fs';

const tag = process.argv[2] ?? '';
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
if (tag !== `v${version}`) throw new Error(`package.json says ${version}, not ${tag || 'nothing'}`);

const stories = readFileSync('CHANGELOG.md', 'utf8').split(/^## /m);
const story = stories.find((text) => text.split(/\s/, 1)[0] === version);
if (!story) throw new Error(`CHANGELOG.md does not say what is new in ${version}`);
const news = story.slice(story.indexOf('\n')).trim();

// Whoever reads about an old version wants that one, and not the latest.
const install = readFileSync('docs/INSTALL.md', 'utf8')
  .replaceAll('/releases/latest/download/', `/releases/download/${tag}/`)
  .replace(/^# .*\n/, '')
  .replaceAll(/^## /gm, '### ')
  .trim();

/** In a release, GitHub takes every line break seriously. In our files most are for editors. */
const flowing = (text) =>
  text
    .split(/(^```.*?^```)/ms)
    .map((part, i) => (i % 2 ? part : part.replaceAll(/(\S)\n *(?![\s#]|- |\d+\. )/g, '$1 ')))
    .join('');
console.log(flowing(`${news}\n\n## Getting it\n\n${install}`));
