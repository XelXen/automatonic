/**
 * How far each part's drawing reaches beyond its cell, in radii of the cell: to the
 * back, to the front, and sideways. The front points away from the body. The shader
 * sizes its quads with this and portraits are framed with it.
 */
import { PARTS } from '../sim/schema';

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

/** Farthest visible point of a part from the middle of its cell, glow not counted. */
export const PART_REACH: readonly number[] = PARTS.map(({ name }) =>
  name === 'lamp' ? 1.1 : Math.max(...EXTENTS[name]) * 0.94,
);

export const EXTENTS_GLSL = `const vec3 EXTENT[${PARTS.length}] = vec3[${PARTS.length}](
${PARTS.map(({ name }) => `  vec3(${EXTENTS[name].map((v) => v.toFixed(2)).join(', ')})`).join(',\n')}
);`;
