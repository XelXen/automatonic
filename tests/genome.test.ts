/** Editing bodies by hand, checked against the bodies the core really grows. */
import { beforeAll, expect, test } from 'vitest';
import {
  type Cell,
  cellCount,
  type Genome,
  geneOf,
  readBody,
  spotNear,
  withGene,
  withMoved,
  withoutGene,
  withPart,
} from '../src/game/genome';
import type { Core } from '../src/sim/core';
import { FOUNDERS, MAX_CELLS, PARTS } from '../src/sim/schema';
import { loadCore } from './core';

let core: Core;
beforeAll(async () => {
  core = await loadCore();
});

const grow = (genome: Genome) => readBody(core.grow(genome));
const founder = (name: (typeof FOUNDERS)[number]) => core.sketch(FOUNDERS.indexOf(name), 5);
const parts = (genome: Genome) => grow(genome).map((c) => c.part);

/** A heart and nothing else. */
function bare() {
  let genome = founder('sipper');
  while (genome[0]! > 1) genome = withoutGene(genome, genome[0]! - 1);
  return genome;
}

test('every founder has as many cells as its genes ask for', () => {
  for (const [i] of FOUNDERS.entries()) {
    const genome = core.sketch(i, 11);
    expect(grow(genome).length).toBe(cellCount(genome));
  }
});

test('a part grows where it was dropped, with a mirrored twin', () => {
  const genome = bare();
  for (const [x, y] of [
    [0.4, 1.4],
    [-0.9, -1.1],
    [1.2, 0.9],
  ] as const) {
    const { spot } = spotNear(grow(genome), x, y)!;
    expect(spot.paired).toBe(true);
    const cells = grow(withPart(genome, 'thorn', spot)!).filter((c) => c.part === 'thorn');
    expect(cells.length).toBe(2);
    const nearest = cells.reduce((a, b) => (distance(a, x, y) < distance(b, x, y) ? a : b));
    // Twins of the heart sit on its rim, in the direction that was pointed at.
    expect(Math.atan2(nearest.y, nearest.x)).toBeCloseTo(Math.atan2(y, x), 1);
    expect(cells[0]!.y).toBeCloseTo(-cells[1]!.y, 4);
  }
});

test('close to the middle line a single part is enough', () => {
  const front = spotNear(grow(bare()), 2, 0.1)!.spot;
  const back = spotNear(grow(bare()), -2, 0.1)!.spot;
  expect([front.paired, back.paired]).toEqual([false, false]);
  const [, mouth] = grow(withPart(bare(), 'mouth', front)!);
  const [, tail] = grow(withPart(bare(), 'tail', back)!);
  expect(mouth!.x).toBeGreaterThan(0.5);
  expect(tail!.x).toBeLessThan(-0.5);
});

test('parts can hold parts', () => {
  const tail = withPart(bare(), 'tail', { parent: 0, angle: Math.PI, paired: false })!;
  const end = grow(tail)[1]!;
  const { spot } = spotNear(grow(tail), end.x - 1, 0)!;
  expect(spot).toMatchObject({ parent: 1, paired: false });
  const longer = grow(withPart(tail, 'tail', spot)!);
  expect(longer[2]!.x).toBeLessThan(end.x - 0.4);
});

test('cutting a branch takes along whatever grows on it, and nothing else', () => {
  let genome = withPart(bare(), 'mouth', { parent: 0, angle: 0, paired: false })!;
  genome = withPart(genome, 'tail', { parent: 0, angle: Math.PI, paired: false })!;
  genome = withPart(genome, 'fin', { parent: 2, angle: 1, paired: true })!;
  genome = withPart(genome, 'eye', { parent: 1, angle: 1, paired: true })!;
  const cut = withoutGene(genome, 2);
  expect(parts(cut)).toEqual(['heart', 'mouth', 'eye', 'eye']);
  expect(geneOf(cut, 2).parent).toBe(1);
  expect(withoutGene(genome, 0)).toBe(genome);
});

test('a branch can move onto a part that was added after it', () => {
  let genome = withPart(bare(), 'fin', { parent: 0, angle: 1.4, paired: true })!;
  genome = withPart(genome, 'thorn', { parent: 1, angle: 0, paired: false })!;
  genome = withPart(genome, 'tail', { parent: 0, angle: Math.PI, paired: false })!;
  const moved = withMoved(genome, 1, { parent: 3, angle: 1, paired: true })!;
  const names = Array.from({ length: moved[0]! }, (_, i) => geneOf(moved, i));
  expect(names.map((g) => g.part)).toEqual(['heart', 'tail', 'fin', 'thorn']);
  expect(names.map((g) => g.parent)).toEqual([0, 0, 1, 2]);
  expect(cellCount(moved)).toBe(cellCount(genome));
});

test('bodies never outgrow the limit, whatever is thrown at them', () => {
  let genome = bare();
  let random = 1;
  const next = () => {
    random = Math.imul(random, 48271) % 0x7fffffff;
    return Math.abs(random) / 0x7fffffff;
  };
  for (let i = 0; i < 400; i++) {
    const body = grow(genome);
    const { spot } = spotNear(body, next() * 6 - 3, next() * 6 - 3)!;
    const which = 1 + Math.floor(next() * (genome[0]! - 1));
    const part = PARTS[1 + Math.floor(next() * (PARTS.length - 1))]!.name;
    const edited =
      next() < 0.5
        ? withPart(genome, part, spot)
        : next() < 0.5
          ? withoutGene(genome, which)
          : withGene(genome, which, { radius: next() * 3, tune: next() * 2 - 0.5 });
    genome = edited ?? withoutGene(genome, which);
    expect(genome[0]).toBeGreaterThanOrEqual(1);
    expect(cellCount(genome)).toBeLessThanOrEqual(MAX_CELLS);
    expect(grow(genome).length).toBe(cellCount(genome));
  }
});

function distance(cell: Cell, x: number, y: number) {
  return Math.hypot(cell.x - x, cell.y - y);
}
