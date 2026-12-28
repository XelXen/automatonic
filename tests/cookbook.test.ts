import { existsSync } from 'node:fs';
import { expect, test } from 'vitest';
import { BEARABLE, COOKBOOK, pictureOf, surprise } from '../src/game/cookbook';
import { decode, encode } from '../src/game/recipe';

test('every dish has a name and a picture of its own', () => {
  expect(new Set(COOKBOOK.map((dish) => dish.name)).size).toBe(COOKBOOK.length);
  for (const { name } of COOKBOOK) expect(existsSync(`public/${pictureOf(name)}`), name).toBe(true);
});

test('every dish fits into a link', () => {
  for (const { seed, inks, empty } of COOKBOOK) {
    expect(decode(encode({ seed, inks, empty }))).toEqual({ seed, inks, ...(empty && { empty }) });
  }
});

test('surprises change a lot, but nothing beyond what life can take', () => {
  let state = 1;
  const random = () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
  for (let i = 0; i < 500; i++) {
    const recipe = surprise(random);
    expect(decode(encode(recipe))).toEqual(recipe);
    expect(Object.keys(recipe.inks).length).toBeGreaterThan(2);
    for (const [key, level] of Object.entries(recipe.inks)) {
      const [least, most] = BEARABLE[key as keyof typeof BEARABLE] ?? [0, 1];
      expect(level).toBeGreaterThanOrEqual(least);
      expect(level).toBeLessThanOrEqual(most);
    }
  }
});
