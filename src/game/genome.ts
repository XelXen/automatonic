/**
 * Editing genomes by hand, for the sketchbook. Works on the flat form that the core
 * reads: a header, twelve genes, a brain. Nothing here needs the simulation, except
 * that `Core.grow` tells where the cells of a body end up.
 */
import {
  GENE_FLOATS,
  GENOME_HEADER,
  GROWN_FLOATS,
  MAX_CELLS,
  MAX_GENES,
  PARTS,
  type PartName,
} from '../sim/schema';

export type Genome = Float32Array;

/** Positions in the header. Mirrors `Genome::write`. */
export const FIELD = { length: 0, lopsided: 1, hue: 2, accent: 3, pattern: 4, sway: 6 } as const;
const GENE = { part: 0, parent: 1, paired: 2, angle: 3, radius: 4, tune: 5 } as const;

export interface Gene {
  part: PartName;
  parent: number;
  paired: boolean;
  /** Direction relative to the parent's own, in radians. */
  angle: number;
  radius: number;
  tune: number;
}

export function geneOf(genome: Genome, i: number): Gene {
  const at = GENOME_HEADER + i * GENE_FLOATS;
  return {
    part: PARTS[genome[at + GENE.part]!]!.name,
    parent: genome[at + GENE.parent]!,
    paired: genome[at + GENE.paired]! > 0,
    angle: genome[at + GENE.angle]!,
    radius: genome[at + GENE.radius]!,
    tune: genome[at + GENE.tune]!,
  };
}

export function specOf(part: PartName) {
  return PARTS.find((p) => p.name === part)!;
}

export function withGene(genome: Genome, i: number, change: Partial<Gene>): Genome {
  const next = genome.slice();
  const gene = { ...geneOf(genome, i), ...change };
  const { min, max } = specOf(gene.part);
  next.set(
    [
      PARTS.findIndex((p) => p.name === gene.part),
      gene.parent,
      gene.paired ? 1 : 0,
      gene.angle,
      Math.min(max, Math.max(min, gene.radius)),
      Math.min(1, Math.max(0, gene.tune)),
    ],
    GENOME_HEADER + i * GENE_FLOATS,
  );
  return next;
}

export function withField(genome: Genome, field: keyof typeof FIELD, value: number): Genome {
  const next = genome.slice();
  next[FIELD[field]] = value;
  return next;
}

/** A cell of a grown body. */
export interface Cell {
  x: number;
  y: number;
  r: number;
  part: PartName;
  parent: number;
  gene: number;
  /** Its mirror image, or itself. */
  twin: number;
}

export function readBody(grown: Float32Array): Cell[] {
  const cells: Cell[] = [];
  for (let i = 0; i < grown.length; i += GROWN_FLOATS) {
    cells.push({
      x: grown[i]!,
      y: grown[i + 1]!,
      r: grown[i + 2]!,
      part: PARTS[grown[i + 3]!]!.name,
      parent: grown[i + 4]!,
      gene: grown[i + 5]!,
      twin: grown[i + 6]!,
    });
  }
  return cells;
}

export function cellCount(genome: Genome): number {
  const doubled: boolean[] = [];
  let count = 0;
  for (let i = 0; i < genome[0]!; i++) {
    const gene = geneOf(genome, i);
    doubled[i] = i > 0 && (gene.paired || doubled[gene.parent]!);
    count += doubled[i] ? 2 : 1;
  }
  return count;
}

/** The gene itself and everything that grows on it. */
export function branch(genome: Genome, root: number): Set<number> {
  const members = new Set([root]);
  for (let i = root + 1; i < genome[0]!; i++) {
    if (members.has(geneOf(genome, i).parent)) members.add(i);
  }
  return members;
}

/** Cut off a gene together with whatever grows on it. The heart stays. */
export function withoutGene(genome: Genome, i: number): Genome {
  if (i === 0) return genome;
  const gone = branch(genome, i);
  const next = genome.slice();
  const moved = new Map<number, number>();
  let length = 0;
  for (let k = 0; k < genome[0]!; k++) {
    if (gone.has(k)) continue;
    moved.set(k, length);
    const from = GENOME_HEADER + k * GENE_FLOATS;
    const to = GENOME_HEADER + length * GENE_FLOATS;
    next.set(genome.subarray(from, from + GENE_FLOATS), to);
    next[to + GENE.parent] = moved.get(genome[from + GENE.parent]!) ?? 0;
    length++;
  }
  next.fill(0, GENOME_HEADER + length * GENE_FLOATS, GENOME_HEADER + MAX_GENES * GENE_FLOATS);
  next[0] = length;
  return next;
}

/** Where a part would snap to. */
export interface Spot {
  parent: number;
  angle: number;
  paired: boolean;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Find the spot on the body closest to a point. `except` lists genes that are being
 * moved and therefore cannot hold anything themselves.
 */
export function spotNear(body: readonly Cell[], x: number, y: number, except = new Set<number>()) {
  let best: { cell: number; distance: number } | null = null;
  body.forEach((cell, i) => {
    if (except.has(cell.gene)) return;
    const distance = Math.hypot(x - cell.x, y - cell.y) - cell.r;
    if (!best || distance < best.distance) best = { cell: i, distance };
  });
  if (!best) return null;
  const { cell: i, distance } = best as { cell: number; distance: number };
  let cell = body[i]!;
  let [px, py] = [x, y];
  // Genes describe the left side; the right side is its mirror image.
  if (cell.twin !== i && cell.y < 0) {
    cell = body[cell.twin]!;
    py = -py;
  }
  const parent = body[cell.parent]!;
  const outward = cell === body[0] ? 0 : Math.atan2(cell.y - parent.y, cell.x - parent.x);
  const single = cell.twin === body.indexOf(cell);
  if (single) py = Math.abs(py);
  const angle = wrap(Math.atan2(py - cell.y, px - cell.x) - outward);
  // Close to the line down the middle, one is enough.
  const central = single && Math.abs(Math.sin(angle)) < 0.34;
  const spot: Spot = {
    parent: cell.gene,
    angle: central ? (Math.cos(angle) < 0 && cell === body[0] ? Math.PI : 0) : angle,
    paired: !central,
  };
  return { spot, distance };
}

/** Add a part, or return null when the body is full. */
export function withPart(genome: Genome, part: PartName, spot: Spot, tune = 0.5): Genome | null {
  const length = genome[0]!;
  if (length >= MAX_GENES) return null;
  const next = genome.slice();
  next[0] = length + 1;
  const gene = { part, ...spot, radius: specOf(part).typical, tune };
  const grown = withGene(next, length, gene);
  return cellCount(grown) > MAX_CELLS ? null : grown;
}

/** Move a gene, and what grows on it, to another spot. */
export function withMoved(genome: Genome, i: number, spot: Spot): Genome | null {
  if (i === 0) return genome;
  if (spot.parent > i) {
    // Parents have to come first, so rebuild the branch at the end of the list.
    const members = [...branch(genome, i)];
    const genes = members.map((k) => geneOf(genome, k));
    const holder = spot.parent - members.filter((k) => k < spot.parent).length;
    let next: Genome | null = withoutGene(genome, i);
    const at = new Map<number, number>();
    for (const [n, k] of members.entries()) {
      const gene = genes[n]!;
      const parent = k === i ? holder : at.get(gene.parent)!;
      const place = k === i ? { ...spot, parent } : { ...gene, parent };
      at.set(k, next[0]!);
      next = withPart(next, gene.part, place, gene.tune);
      if (!next) return null;
      next = withGene(next, next[0]! - 1, { radius: gene.radius });
    }
    return next;
  }
  const next = withGene(genome, i, spot);
  return cellCount(next) > MAX_CELLS ? null : next;
}

/** Where a gene ends up in the list when `withMoved` puts it on another parent. */
export function movedIndex(genome: Genome, i: number, spot: Spot): number {
  return spot.parent > i ? genome[0]! - branch(genome, i).size : i;
}

/**
 * A good place for a part that was not put anywhere in particular: roughly in the
 * preferred direction as seen from the heart, where there is still room.
 */
export function freeSpot(body: readonly Cell[], part: PartName, preferred: number): Spot {
  const heart = body[0]!;
  const r = specOf(part).typical;
  let best = { cost: Number.POSITIVE_INFINITY, x: heart.x + 9, y: heart.y };
  for (const cell of body) {
    // The right side is a mirror image of the left.
    if (cell.y < -0.01) continue;
    for (let k = 0; k <= 12; k++) {
      const a = (k / 12) * Math.PI;
      const [x, y] = [cell.x + Math.cos(a) * (cell.r + r), cell.y + Math.sin(a) * (cell.r + r)];
      let crowd = 0;
      for (const other of body) {
        if (other === cell) continue;
        crowd += Math.max(0, other.r + r - Math.hypot(other.x - x, other.y - y));
      }
      const bearing = Math.abs(wrap(Math.atan2(y - heart.y, x - heart.x) - preferred));
      const cost = crowd * 2.5 + bearing * 0.6 + (cell === heart ? 0 : 0.4);
      if (cost < best.cost) best = { cost, x, y };
    }
  }
  return spotNear(body, best.x, best.y)!.spot;
}
