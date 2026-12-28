/** Small pictures of creatures for the interface, painted once and kept. */
import type { Painter } from '../render/painter';
import type { Core } from '../sim/core';
import type { Simulation } from '../sim/simulation';
import { pack, Snapshot } from '../sim/snapshot';
import type { Genome } from './genome';

export const PORTRAIT_SIZE = 160;
const KEEP = 400;

export class Portraits {
  private species = new Map<number, Promise<ImageData | null>>();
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

  ofGenome(genome: Genome, size = PORTRAIT_SIZE): Promise<ImageData> {
    const job = this.queue.then(() => {
      const model = new Snapshot(pack(this.core.pose(genome, 0.2)));
      return this.painter.portrait(model, size);
    });
    this.queue = job.catch(() => {});
    return job;
  }

  /** Null when the species died out before anybody could paint it. */
  ofSpecies(id: number): Promise<ImageData | null> {
    let portrait = this.species.get(id);
    if (!portrait) {
      portrait = this.sim.specimen(id).then((genome) => genome && this.ofGenome(genome));
      this.species.set(id, portrait);
      if (this.species.size > KEEP) this.species.delete(this.species.keys().next().value!);
    }
    return portrait;
  }
}
