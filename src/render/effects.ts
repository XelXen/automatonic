/**
 * Short-lived flourishes for things that happen, and the pigment they leave in the
 * water. The simulation reports events; this decides what each one looks like.
 */
import { EVENT_FLOATS, EVENTS } from '../sim/schema';
import type { Snapshot } from '../sim/snapshot';

/** Must match the cases in `effect.frag`. */
const LOOK = { ripple: 0, burst: 1, sparkle: 2, shock: 3, crumbs: 4, spirit: 5, chalk: 6 } as const;
type Look = keyof typeof LOOK;

interface Effect {
  x: number;
  y: number;
  size: number;
  look: Look;
  hue: number;
  seed: number;
  strength: number;
  born: number;
  life: number;
}

/** Pigment to drop into the water: path, hue, radius, amount, raggedness. */
export type Blot = [x: number, y: number, hue: number, radius: number, amount: number];

const MAX_EFFECTS = 400;
const MAX_CIRCLES = 128;
export const EFFECT_FLOATS = 8;

export class Effects {
  readonly data = new Float32Array((MAX_EFFECTS + MAX_CIRCLES) * EFFECT_FLOATS);
  count = 0;
  /** Fresh stains, collected by the painter. */
  blots: Blot[] = [];
  private live: Effect[] = [];
  private seed = 0.17;

  private add(
    look: Look,
    x: number,
    y: number,
    size: number,
    hue: number,
    life: number,
    strength = 1,
  ) {
    if (this.live.length >= MAX_EFFECTS) this.live.shift();
    this.seed = (this.seed + 0.618034) % 1;
    this.live.push({ x, y, size, look, hue, seed: this.seed, strength, born: this.now, life });
  }

  private now = 0;

  /**
   * React to everything that happened since the last snapshot. `pace` is how many
   * simulated seconds that was: the faster time runs, the less each event may shout.
   */
  react(snapshot: Snapshot, pace: number, hueOf: (species: number) => number) {
    const { events, eventBits } = snapshot;
    // Small talk is skipped at speed, so that the picture stays readable.
    const quiet = pace > 0.2;
    for (let i = 0; i < events.length; i += EVENT_FLOATS) {
      const name = EVENTS[events[i]!]!;
      const [x, y, v] = [events[i + 1]!, events[i + 2]!, events[i + 5]!];
      const [a, b] = [eventBits[i + 3]!, eventBits[i + 4]!];
      switch (name) {
        case 'birth':
          if (!quiet) this.add('ripple', x, y, 2.6, hueOf(b), 1.1, 0.8);
          break;
        case 'killed':
          this.blots.push([x, y, hueOf(a), 1.6 + Math.sqrt(v) * 0.9, 0.55]);
          if (!quiet) this.add('burst', x, y, 1.8 + Math.sqrt(v) * 0.9, hueOf(a), 0.9);
          break;
        case 'starved':
        case 'aged':
          this.blots.push([x, y, hueOf(a), 1.2 + Math.sqrt(v) * 0.7, 0.28]);
          if (!quiet) this.add('spirit', x, y, 2.2 + Math.sqrt(v) * 0.4, hueOf(a), 1.8, 0.9);
          break;
        case 'struck':
          this.add('burst', x, y, 2 + Math.sqrt(v), hueOf(a), 1);
          break;
        case 'graze':
          if (!quiet) this.add('crumbs', x, y, 1.1, 0.42, 0.5, 0.9);
          break;
        case 'bite':
          this.blots.push([x, y, 0.985, 0.8, 0.1]);
          if (!quiet) this.add('crumbs', x, y, 1.3, 0.985, 0.55);
          break;
        case 'shock':
          this.add('shock', x, y, v, 0.6, 0.42);
          break;
        case 'split':
          if (!quiet) this.add('sparkle', x, y, 3.6, hueOf(a), 1.7);
          break;
        case 'arrival':
          this.add('ripple', x, y, 9, hueOf(a), 2.4, quiet ? 0.5 : 1);
          break;
        case 'splash':
          this.add('ripple', x, y, v * 1.6, 0.58, 2);
          break;
        case 'bloom':
          this.add('sparkle', x, y, v, 0.3, 1.6, quiet ? 0.5 : 1);
          this.add('ripple', x, y, v * 1.1, 0.3, 1.8, 0.7);
          break;
      }
    }
  }

  /** Lay out what is alive now for the GPU, with chalk circles on top. */
  update(now: number, circles: readonly Circle[]) {
    this.now = now;
    this.live = this.live.filter((e) => now - e.born < e.life);
    let at = 0;
    const put = (...row: number[]) => {
      this.data.set(row, at);
      at += EFFECT_FLOATS;
    };
    for (const e of this.live) {
      const age = (now - e.born) / e.life;
      put(e.x, e.y, e.size, age, LOOK[e.look], e.hue, e.seed, e.strength);
    }
    for (const c of circles.slice(0, MAX_CIRCLES))
      put(c.x, c.y, c.radius, 0, LOOK.chalk, 0, 0.5, c.strength);
    this.count = at / EFFECT_FLOATS;
  }

  clear() {
    this.live = [];
    this.blots = [];
  }
}

export interface Circle {
  x: number;
  y: number;
  radius: number;
  strength: number;
}
