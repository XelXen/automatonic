/**
 * The game runs the WebAssembly build, the lab runs the native one. What the lab
 * finds out about a world is only true in the game if both compute the same bits.
 */
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { promisify } from 'node:util';
import { beforeAll, expect, test } from 'vitest';
import { inksOf, levelsOf } from '../src/game/recipe';
import { INKS, TICKS_PER_SECOND } from '../src/sim/schema';
import { loadCore } from './core';

const run = promisify(execFile);
const MINUTES = 2;

const WORLDS = [
  { seed: 7, inks: {} },
  { seed: 1234, inks: { night: 1, volt: 0.9, eddies: 0.8, pools: 0.5, romance: 1, chaos: 0.6 } },
];

// Compiling the lab can take a while the first time.
beforeAll(() => run('cargo', ['build', '--release', '-p', 'automatonic-lab']), 240_000);

test.concurrent.each(WORLDS)(
  'seed $seed is the same world in both builds',
  async (recipe) => {
    const inks = Object.entries(recipe.inks).map(([key, level]) => `${key}=${level}`);
    const args = ['lab', 'hash', `${recipe.seed}`, `${MINUTES}`, ...inks];
    const native = run('cargo', args).then(({ stdout }) => stdout.trim());

    const core = await loadCore();
    core.create(recipe.seed, levelsOf(recipe.inks));
    core.tick(MINUTES * 60 * TICKS_PER_SECOND);
    expect(core.hash().toString(16).padStart(16, '0')).toBe(await native);
  },
  60_000,
);

test('the core does not tell whose computer it was built on', () => {
  expect(readFileSync('src/sim/sim.wasm').includes(homedir())).toBe(false);
});

test('a saved world continues as if nothing had happened', async () => {
  const [a, b] = [await loadCore(), await loadCore()];
  a.create(3, levelsOf({ winter: 0.4 }));
  a.setLevel(
    INKS.findIndex((ink) => ink.key === 'sun'),
    0.7,
  );
  a.tick(900);
  expect(b.load(a.save())).toBe(true);
  expect(inksOf(b.levels())).toEqual({ winter: 0.4, sun: 0.7 });
  a.tick(300);
  b.tick(300);
  expect(b.hash()).toBe(a.hash());
});

test('a damaged save is refused', async () => {
  const core = await loadCore();
  core.create(3, levelsOf({}));
  core.tick(60);
  const before = core.hash();
  expect(core.load(new Uint8Array(100))).toBe(false);
  expect(core.load(core.save().slice(0, 5000))).toBe(false);
  expect(core.hash()).toBe(before);
});
