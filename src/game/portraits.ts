/** Small pictures of creatures for the interface, painted once and kept. */
import type { Painter } from '../render/painter';
import type { Core } from '../sim/core';
import { FOUNDERS, type FounderName, type PartName } from '../sim/schema';
import type { Simulation } from '../sim/simulation';
import { pack, Snapshot } from '../sim/snapshot';
import { type Genome, withField, withoutGene, withPart } from './genome';
import { PART_FACES } from './parts';

/** How many pictures of species to keep. */
const KEEP = 400;

export class Portraits {
  private species = new Map<string, Promise<ImageData | null>>();
  /** Parts and founders, which never change. */
  private samples = new Map<string, Promise<ImageData>>();
  /** Portraits are painted one at a time, so that they never hold up the game. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly painter: Painter,
    private readonly core: Core,
    private readonly sim: Simulation,
  ) {}

  clear() {
    this.species.clear();
  }

  /** `size` is in pixels, along each side. */
  ofGenome(genome: Genome, size: number): Promise<ImageData> {
    const job = this.queue.then(() => {
      const model = new Snapshot(pack(this.core.pose(genome, 0.2)));
      return this.painter.portrait(model, size);
    });
    this.queue = job.catch(() => {});
    return job;
  }

  private keep(key: string, genome: () => Genome, size: number) {
    let portrait = this.samples.get(`${key} ${size}`);
    if (!portrait) {
      portrait = this.ofGenome(genome(), size);
      this.samples.set(`${key} ${size}`, portrait);
    }
    return portrait;
  }

  /** A part, growing on a plain heart. */
  ofPart(part: PartName, size: number): Promise<ImageData> {
    return this.keep(part, () => this.sample(part), size);
  }

  /** The smallest creature that shows what a part looks like. */
  private sample(part: PartName): Genome {
    const heart = bareHeart(this.core);
    if (part === 'heart') return heart;
    const { angle, paired } = PART_FACES[part];
    return withPart(heart, part, { parent: 0, angle, paired })!;
  }

  ofFounder(name: FounderName, size: number): Promise<ImageData> {
    return this.keep(name, () => this.core.sketch(FOUNDERS.indexOf(name), 7), size);
  }

  /** Null when the species died out before anybody could paint it. */
  ofSpecies(id: number, size: number): Promise<ImageData | null> {
    const key = `${id} ${size}`;
    let portrait = this.species.get(key);
    if (!portrait) {
      portrait = this.sim.specimen(id).then((genome) => genome && this.ofGenome(genome, size));
      this.species.set(key, portrait);
      if (this.species.size > KEEP) this.species.delete(this.species.keys().next().value!);
    }
    return portrait;
  }
}

/** A heart that knows how to live, waiting for the rest of its body. */
export function bareHeart(core: Core): Genome {
  let genome = core.sketch(FOUNDERS.indexOf('sipper'), 3);
  while (genome[0]! > 1) genome = withoutGene(genome, genome[0]! - 1);
  genome = withField(genome, 'hue', 0.06);
  genome = withField(genome, 'accent', 0.38);
  return withField(genome, 'pattern', 0.1);
}
