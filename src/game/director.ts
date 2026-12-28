/**
 * The camera operator of a game that plays itself. Looks for something worth seeing,
 * stays with it for a while, and moves on. Any touch by the player ends the tour.
 */
import type { Camera } from '../render/camera';
import { CREATURE_FLOATS } from '../sim/schema';
import { CREATURE, type Snapshot } from '../sim/snapshot';

export interface Shot {
  /** A creature to follow, or 0 for a view of a place. */
  id: number;
  species: number;
  x: number;
  y: number;
  scale: number;
  /** Seconds. */
  length: number;
}

/** Flags in `CREATURE.mood`. Mirrors `mood` in `publish.rs`. */
export const MOOD = { bites: 1, plant: 2, swims: 4 } as const;

export class Director {
  private left = 0;
  private wide = true;
  private recent: number[] = [];
  /** Somewhere something just happened. */
  private tip: { x: number; y: number; until: number } | null = null;

  constructor(private readonly camera: Camera) {}

  /** Start with a view of everything. */
  reset() {
    this.left = 9;
    this.wide = true;
    this.tip = null;
    this.recent = [];
  }

  /** Point out a place that deserves a look. */
  suggest(x: number, y: number, now: number) {
    this.tip = { x, y, until: now + 4 };
  }

  /** Whoever we were following is gone: stay a moment, then move on. */
  lost() {
    this.left = Math.min(this.left, 1.6);
  }

  /** Returns a new shot when it is time for one. `rush` is how fast time runs. */
  update(dt: number, now: number, snapshot: Snapshot, rush: number): Shot | null {
    this.left -= dt;
    if (this.left > 0) return null;
    // Nobody can follow a creature that lives for three seconds.
    const shot = rush > 6 || !this.wide ? this.everything(rush) : this.closeUp(snapshot, now);
    this.wide = !this.wide && rush <= 6 ? Math.random() < 0.3 : shot.id === 0;
    this.left = shot.length;
    return shot;
  }

  private everything(rush: number): Shot {
    const { fitScale, radius } = this.camera;
    const near = rush > 6 ? 1 + Math.random() * 0.5 : 1.02;
    const angle = Math.random() * Math.PI * 2;
    const off = (near - 1) * radius * 0.5;
    return {
      id: 0,
      species: 0,
      x: Math.cos(angle) * off,
      y: Math.sin(angle) * off,
      scale: fitScale * near,
      length: 7 + Math.random() * 4,
    };
  }

  private closeUp(snapshot: Snapshot, now: number): Shot {
    const { creatures, creatureBits, count } = snapshot;
    const tip = this.tip && this.tip.until > now ? this.tip : null;
    this.tip = null;
    let best = -1;
    let high = 0;
    for (let row = 0; row < count; row++) {
      const at = row * CREATURE_FLOATS;
      const mood = creatures[at + CREATURE.mood]!;
      const reach = creatures[at + CREATURE.reach]!;
      const species = creatureBits[at + CREATURE.species]!;
      let score = Math.random() * 0.8 + Math.min(reach, 4) * 0.12;
      if (mood & MOOD.swims) score += 0.45;
      if (mood & MOOD.bites && mood & MOOD.swims) score += 0.4;
      if (creatures[at + CREATURE.fullness]! < 0.1) score -= 0.5;
      if (this.recent.includes(species)) score -= 0.7;
      if (tip) {
        const [dx, dy] = [creatures[at + CREATURE.x]! - tip.x, creatures[at + CREATURE.y]! - tip.y];
        score += 1.6 * Math.exp(-Math.hypot(dx, dy) / 6);
      }
      if (score > high) [high, best] = [score, row];
    }
    if (best < 0) return this.everything(1);
    const at = best * CREATURE_FLOATS;
    const species = creatureBits[at + CREATURE.species]!;
    this.recent = [species, ...this.recent].slice(0, 5);
    const plant = (creatures[at + CREATURE.mood]! & MOOD.plant) !== 0;
    return {
      id: creatureBits[at + CREATURE.id]!,
      species,
      x: creatures[at + CREATURE.x]!,
      y: creatures[at + CREATURE.y]!,
      scale: closeScale(this.camera, creatures[at + CREATURE.reach]!) * (0.6 + Math.random() * 0.4),
      length: plant ? 6 : 9 + Math.random() * 5,
    };
  }
}

/** Zoom at which a creature fills a comfortable part of the picture. */
export function closeScale(camera: Camera, reach: number) {
  const least = camera.fitScale * 3;
  const most = camera.fitScale * 9;
  const room = Math.min(camera.width, camera.height);
  return Math.min(most, Math.max(least, (room * 0.13) / Math.max(reach, 0.8)));
}
