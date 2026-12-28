// Tries every recipe of the cookbook in the native lab, several worlds each:
//
//   npm run taste -- 3 14 only="Long Night,Teeth"
//
// means three worlds of fourteen simulated minutes. Shows who makes a living there, and
// which parts became more or less common than in the first recipe.
import { spawnSync } from 'node:child_process';
import { createServer } from 'vite';

const options = Object.fromEntries(
  process.argv.filter((word) => word.includes('=')).map((pair) => pair.split('=')),
);
const [worlds = '3', minutes = '14'] = process.argv.slice(2).filter((word) => !word.includes('='));
const only = options.only?.split(',');

const vite = await createServer({ server: { middlewareMode: true }, logLevel: 'error' });
const { COOKBOOK } = await vite.ssrLoadModule('/src/game/cookbook.ts');
await vite.close();

const lines = COOKBOOK.filter(
  (dish, i) => !dish.empty && (!only || i === 0 || only.includes(dish.name)),
)
  .map(({ seed, name, inks }) => {
    const levels = Object.entries(inks).map(([key, level]) => `${key}=${level}`);
    return `${seed} ${name}: ${levels.join(' ')}`;
  })
  .join('\n');
const { status } = spawnSync(
  'cargo',
  ['run', '--release', '-q', '-p', 'automatonic-lab', '--', 'taste', worlds, minutes],
  { input: lines, stdio: ['pipe', 'inherit', 'inherit'] },
);
process.exitCode = status ?? 1;
