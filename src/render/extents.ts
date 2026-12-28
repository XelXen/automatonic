/**
 * How far each part's drawing reaches beyond its cell, in radii of the cell: to the
 * back, to the front, and sideways. The front points away from the body. The shader
 * sizes its quads with this and portraits are framed with it.
 */
import { MAX_CELLS, PART_BITS, PARTS } from '../sim/schema';

type PartName = (typeof PARTS)[number]['name'];
type Extent = readonly [back: number, front: number, side: number];

const EXTENTS: Record<PartName, Extent> = {
  heart: [1.3, 1.3, 1.3],
  leaf: [1.2, 1.9, 1.3],
  mouth: [1.2, 1.9, 1.5],
  jaw: [1.2, 2.1, 1.7],
  tail: [1.2, 3.3, 1.9],
  fin: [1.1, 2.5, 2.2],
  eye: [1.4, 1.4, 1.4],
  feeler: [1.1, 5.2, 2.6],
  pouch: [1.2, 1.2, 1.2],
  shell: [1.4, 1.4, 1.4],
  thorn: [0.9, 2.8, 2.1],
  venom: [1.3, 1.3, 1.3],
  lamp: [4.2, 4.2, 4.2],
  volt: [1.7, 1.7, 1.7],
  grip: [1.1, 2.1, 1.6],
  root: [1.0, 4.0, 3.0],
};

/**
 * How much of each cell belongs to the skin. Parts that are painted as limbs leave only
 * a stump to hang on, and leaves, thorns and roots nothing at all.
 */
const SKIN: Record<PartName, number> = {
  heart: 1,
  leaf: 0,
  mouth: 0.92,
  jaw: 0.62,
  tail: 0.58,
  fin: 0.4,
  eye: 0.72,
  feeler: 0.42,
  pouch: 1,
  shell: 0.96,
  thorn: 0,
  venom: 0.95,
  lamp: 0.8,
  volt: 0.98,
  grip: 0.62,
  root: 0,
};

/** Farthest visible point of a part from the middle of its cell, glow not counted. */
export const PART_REACH: readonly number[] = PARTS.map(({ name }) =>
  name === 'lamp' ? 1.1 : Math.max(...EXTENTS[name]) * 0.94,
);

const table = (type: string, name: string, row: (part: PartName) => string) =>
  `const ${type} ${name}[${PARTS.length}] = ${type}[${PARTS.length}](
${PARTS.map((part) => `  ${row(part.name)}`).join(',\n')}
);`;

const PART_MASK = (1 << PART_BITS) - 1;

/** The part of a cell, out of the number that also holds its parent. */
export const partOf = (kinship: number) => kinship & PART_MASK;

/** What both stages of the creature shader know about parts. */
export const PARTS_GLSL = [
  `const int MAX_CELLS = ${MAX_CELLS};`,
  ...PARTS.map(({ name }, i) => `const int ${name.toUpperCase()} = ${i};`),
  `int partOf(float kinship) { return int(kinship + 0.5) & ${PART_MASK}; }`,
  `int parentOf(float kinship) { return int(kinship + 0.5) >> ${PART_BITS}; }`,
  table('vec3', 'EXTENT', (part) => `vec3(${EXTENTS[part].map((v) => v.toFixed(2)).join(', ')})`),
  table('float', 'SKIN', (part) => SKIN[part].toFixed(2)),
].join('\n');
