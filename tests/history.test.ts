/** The books that are kept about a drop: species, chronicle and family river. */
import { expect, test } from 'vitest';
import { Chronicle } from '../src/game/chronicle';
import { whatChanged } from '../src/game/parts';
import { bands, River } from '../src/game/river';
import { SpeciesBook } from '../src/game/species';
import { PARTS, type PartName, SPECIES_FLOATS } from '../src/sim/schema';

/** A species table as the core writes it: id, parent and head count. */
function table(...rows: [id: number, parent: number, count: number, peak?: number][]) {
  const data = new Float32Array(rows.length * SPECIES_FLOATS);
  const bits = new Uint32Array(data.buffer);
  rows.forEach(([id, parent, count, peak = count], i) => {
    const at = i * SPECIES_FLOATS;
    bits.set([id, parent], at);
    data.set([count, peak], at + 2);
    // Everybody has a leaf.
    data[at + SPECIES_FLOATS - 15] = 1;
  });
  return data;
}

test('species are met, counted and remembered', () => {
  const book = new SpeciesBook();
  book.clear(1);
  expect(book.learn(table([1, 0, 9], [2, 0, 4]), 0).map((s) => s.id)).toEqual([1, 2]);
  expect(book.learn(table([1, 0, 12]), 5)).toEqual([]);
  expect(book.living.map((s) => s.count)).toEqual([12]);
  expect(book.all.get(2)).toMatchObject({ extinct: true, count: 0, seen: 0 });
  expect(book.all.get(1)!.name).not.toBe(book.all.get(2)!.name);
});

test('the chronicle only mentions what amounts to something', () => {
  const book = new SpeciesBook();
  const chronicle = new Chronicle();
  const at = (time: number, ...rows: Parameters<typeof table>) => {
    const before = chronicle.entries.length;
    book.learn(table(...rows), time);
    chronicle.observe(time, book);
    return chronicle.entries.slice(before).map((e) => e.topic);
  };
  book.clear(1);
  // Founders are not introduced one by one.
  expect(at(0, [1, 0, 8])).toEqual(['record']);
  expect(at(10, [1, 0, 20], [2, 1, 1])).toEqual([]);
  expect(at(20, [1, 0, 20], [2, 1, 14])).toEqual(['split']);
  expect(chronicle.entries.at(-1)!.text).toContain(' have split from the ');
  expect(at(30, [2, 1, 30], [1, 0, 2, 25])).toEqual(['peril']);
  expect(at(40, [2, 1, 30])).toEqual(['end']);
  expect(chronicle.entries.at(-1)!.text).toMatch(/is gone\. They lasted less than a day\.$/);
  // Known only by a single member: not worth the ink.
  expect(at(50, [2, 1, 30], [3, 2, 1])).toEqual([]);
  expect(at(60, [2, 1, 30])).toEqual([]);
});

test('a split says what is new', () => {
  const looks = (parts: Partial<Record<PartName, number>>) => ({
    hue: 0,
    pattern: 0,
    diet: 'light' as const,
    extents: PARTS.map(({ name }) => parts[name] ?? 0),
  });
  const plain = looks({ heart: 0.5, eye: 0.5, leaf: 1 });
  const change = (to: Parameters<typeof looks>[0]) => whatChanged(plain, looks(to));
  expect(change({ heart: 0.5, eye: 0.5, leaf: 1, lamp: 0.4 })).toBe('They grew a lamp.');
  expect(change({ heart: 0.5, leaf: 1 })).toBe('They lost their eyes.');
  expect(change({ heart: 0.5, leaf: 1, shell: 0.5, root: 0.5 })).toBe(
    'They traded their eyes for a shell and roots.',
  );
  expect(change({ heart: 0.5, eye: 0.5, leaf: 1.4 })).toBe('They grew bigger.');
  expect(change({ heart: 0.5, eye: 0.5, leaf: 1.02 })).toBe('');
});

test('a loaded chronicle does not repeat itself', () => {
  const book = new SpeciesBook();
  book.clear(1);
  book.learn(table([1, 0, 9]), 0);
  const first = new Chronicle();
  first.observe(0, book);
  const second = new Chronicle();
  second.memory = structuredClone(first.memory);
  second.observe(1, book);
  expect(second.entries).toEqual(first.entries);
});

test('the river covers any length of time with a bounded number of moments', () => {
  const book = new SpeciesBook();
  book.clear(1);
  const river = new River();
  for (let time = 0; time < 7200; time += 0.5) {
    book.learn(table([1, 0, 50], [2, 1, time > 3600 ? 50 : 0.1]), time);
    river.record(time, book);
  }
  expect(river.moments.length).toBeLessThan(270);
  expect(river.moments[0]!.time).toBeLessThan(100);
  expect(river.moments.at(-1)!.time).toBeGreaterThan(7000);
  expect(river.moments.at(-1)!.counts.get(2)).toBe(50);
});

test('bands lie side by side without gaps', () => {
  const book = new SpeciesBook();
  book.clear(1);
  const river = new River();
  river.interval = 1;
  [
    table([1, 0, 10]),
    table([1, 0, 10], [2, 1, 10]),
    table([1, 0, 5], [2, 1, 5], [3, 0, 10]),
  ].forEach((rows, time) => {
    book.learn(rows, time);
    river.record(time * 10, book);
  });
  const stack = bands(river.moments, book);
  expect(stack.map((b) => b.species.id)).toEqual([1, 2, 3]);
  for (let t = 0; t < 3; t++) {
    expect(stack[1]!.low[t]).toBeCloseTo(stack[0]!.high[t]!, 5);
    expect(stack[2]!.low[t]).toBeCloseTo(stack[1]!.high[t]!, 5);
  }
  expect(stack[0]!.low[2]).toBeCloseTo(0, 5);
  expect(stack[2]!.high[2]).toBeCloseTo(1, 5);
});
