import { expect, test } from 'vitest';
import { decode, encode, findRecipe, inksOf, levelsOf, USUAL } from '../src/game/recipe';

test('the usual drop is just a seed', () => {
  expect(encode({ seed: 42, inks: inksOf(USUAL) })).toBe('seed=42');
});

test('a recipe survives being written down', () => {
  const recipe = { seed: 1234, inks: { sun: 0.8, jaw: 0, night: 1 } };
  expect(decode(encode(recipe))).toEqual(recipe);
  expect(decode(`#${encode(recipe)}`)).toEqual(recipe);
  expect(inksOf(levelsOf(recipe.inks))).toEqual(recipe.inks);
});

test('an empty drop stays empty in a link', () => {
  expect(encode({ seed: 5, inks: {}, empty: true })).toBe('seed=5&empty=1');
  expect(decode('seed=5&empty=1')).toEqual({ seed: 5, inks: {}, empty: true });
});

test('nonsense in a link is ignored', () => {
  expect(decode('')).toBeNull();
  expect(decode('#about')).toBeNull();
  expect(decode('seed=-3')).toBeNull();
  expect(decode('seed=x&sun=80')).toBeNull();
  expect(decode('seed=7&sun=900&jaw=&tail=fast&nothing=5&night=-4')).toEqual({
    seed: 7,
    inks: { sun: 1, night: 0 },
  });
});

test('finds the recipe in whatever was pasted', () => {
  const recipe = { seed: 5, inks: { night: 1 }, empty: true };
  expect(findRecipe(encode(recipe))).toEqual(recipe);
  expect(findRecipe(`https://example.com/drop/#${encode(recipe)}`)).toEqual(recipe);
  expect(findRecipe(`Look at (${encode(recipe)}), so many teeth!`)).toEqual(recipe);
  expect(findRecipe('Nothing in here, not even a poppyseed=5')).toBeNull();
});
