/**
 * The family river: how many of each species there were, over the whole life of a
 * drop. When the record gets long, neighbouring moments are merged, so that it always
 * covers everything and never grows.
 */
import type { Species, SpeciesBook } from './species';

export interface Moment {
  time: number;
  counts: Map<number, number>;
}

const MAX_MOMENTS = 260;

export class River {
  moments: Moment[] = [];
  /** Seconds between moments. */
  interval = 2;

  clear() {
    this.moments = [];
    this.interval = 2;
  }

  record(time: number, book: SpeciesBook) {
    const last = this.moments[this.moments.length - 1];
    if (last && time - last.time < this.interval) return;
    this.moments.push({ time, counts: new Map(book.living.map((s) => [s.id, s.count])) });
    if (this.moments.length > MAX_MOMENTS) this.halve();
  }

  private halve() {
    const merged: Moment[] = [];
    for (let i = 0; i < this.moments.length; i += 2) {
      const [a, b] = [this.moments[i]!, this.moments[i + 1]];
      if (!b) {
        merged.push(a);
        break;
      }
      const counts = new Map<number, number>();
      for (const id of new Set([...a.counts.keys(), ...b.counts.keys()])) {
        const mean = ((a.counts.get(id) ?? 0) + (b.counts.get(id) ?? 0)) / 2;
        // Forget whoever came and went in between.
        if (mean >= 0.75) counts.set(id, mean);
      }
      merged.push({ time: b.time, counts });
    }
    this.moments = merged;
    this.interval *= 2;
  }
}

export interface Band {
  species: Species;
  /** Lower and upper edge at every moment, as shares of the widest moment. */
  low: Float32Array;
  high: Float32Array;
}

/** Everybody after their parent, so that families flow side by side. */
function inFamilyOrder(ids: Set<number>, book: SpeciesBook): number[] {
  const children = new Map<number, number[]>();
  /** The nearest ancestor that is in the picture. */
  const anchor = (id: number) => {
    let parent = book.all.get(id)?.parent ?? 0;
    for (let steps = 0; parent && !ids.has(parent) && steps < 500; steps++) {
      parent = book.all.get(parent)?.parent ?? 0;
    }
    return ids.has(parent) ? parent : 0;
  };
  for (const id of [...ids].sort((a, b) => a - b)) {
    const parent = anchor(id);
    children.set(parent, [...(children.get(parent) ?? []), id]);
  }
  const order: number[] = [];
  const visit = (id: number) => {
    order.push(id);
    for (const child of children.get(id) ?? []) visit(child);
  };
  for (const id of children.get(0) ?? []) visit(id);
  return order;
}

/** Stack the most important species into bands around a common middle. */
export function bands(moments: readonly Moment[], book: SpeciesBook, limit = 60): Band[] {
  const totals = new Map<number, number>();
  for (const { counts } of moments) {
    for (const [id, n] of counts) totals.set(id, (totals.get(id) ?? 0) + n);
  }
  const top = [...totals].sort((a, b) => b[1] - a[1]).slice(0, limit);
  const shown = new Set(top.map(([id]) => id).filter((id) => book.all.has(id)));
  const order = inFamilyOrder(shown, book);

  const widths = moments.map(({ counts }) =>
    order.reduce((sum, id) => sum + (counts.get(id) ?? 0), 0),
  );
  const widest = Math.max(1, ...widths);
  const level = Float32Array.from(widths, (w) => 0.5 - w / widest / 2);
  return order.map((id) => {
    const low = Float32Array.from(level);
    moments.forEach(({ counts }, i) => {
      level[i] = level[i]! + (counts.get(id) ?? 0) / widest;
    });
    return { species: book.all.get(id)!, low, high: Float32Array.from(level) };
  });
}
