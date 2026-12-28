import { expect, test } from 'vitest';
import { article, type Looks, mix, nameSpecies, plural } from '../src/game/names';
import { PARTS } from '../src/sim/schema';

const looks = (change: Partial<Looks> = {}, parts: Record<string, number> = {}): Looks => ({
  hue: 0.1,
  pattern: 0,
  diet: 'light',
  extents: PARTS.map((p) => parts[p.name] ?? 0),
  ...change,
});

test('nobody shares a name', () => {
  const taken = new Set<string>();
  for (let i = 0; i < 400; i++) {
    const { name } = nameSpecies(mix(i), looks({}, { leaf: 1.5 }), null, taken);
    expect(taken.has(name)).toBe(false);
    taken.add(name);
  }
});

test('the same species always gets the same name', () => {
  const name = () => nameSpecies(mix(5, 17), looks({}, { thorn: 1 }), null, new Set()).name;
  expect(name()).toBe(name());
});

test('children keep the family name until they change their trade', () => {
  const parent = { looks: looks({}, { leaf: 2 }), noun: 'Clover' };
  const child = looks({}, { leaf: 2, thorn: 0.6 });
  expect(nameSpecies(9, child, parent, new Set()).noun).toBe('Clover');
  expect(nameSpecies(9, { ...child, diet: 'flesh' }, parent, new Set()).noun).not.toBe('Clover');
});

test('what is new gets into the name', () => {
  const parent = { looks: looks({}, { leaf: 2 }), noun: 'Clover' };
  const child = looks({}, { leaf: 2, volt: 0.5 });
  const { name } = nameSpecies(9, child, parent, new Set());
  expect(name).toMatch(/^(Sparking|Crackling|Thundering|Static) Clover$/);
});

test('plurals and articles', () => {
  expect(['Daisy', 'Whelk', 'Nibbler', 'Conch'].map(plural)).toEqual([
    'Daisies',
    'Whelks',
    'Nibblers',
    'Conches',
  ]);
  expect(article('Urchin')).toBe('an Urchin');
  expect(article('Morel')).toBe('a Morel');
});
