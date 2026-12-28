/**
 * Everything the interface shows, as signals. The game writes here; panels read and
 * call the game's methods in return.
 */
import { computed, signal } from '@preact/signals';
import type { Style } from '../render/painter';
import type { Entry } from './chronicle';
import type { Creature } from './creature';
import type { Genome } from './genome';
import { USUAL } from './recipe';
import type { Species } from './species';

export type Tool = 'look' | 'feed' | 'stir' | 'strike' | 'release';
export type Panel = 'recipes' | 'river' | 'chronicle' | 'jars' | 'share' | 'about';

// The world
export const seed = signal(1);
export const levels = signal<Float32Array>(USUAL.slice());
export const recipeName = signal('');
export const clock = signal({ time: 0, day: 0, year: 0, cold: 0, night: 0 });
export const population = signal(0);
export const living = signal<Species[]>([]);
export const chronicle = signal<Entry[]>([]);

// Time
export const speed = signal(1);
export const paused = signal(false);
export const measured = signal(1);

// Looking and touching
export const tool = signal<Tool>('look');
/** Id of the creature whose card is open, or 0. */
export const selected = signal(0);
/** The latest about the creature that the camera follows. */
export const watched = signal<Creature | null>(null);
/** Whether that creature has died. */
export const gone = signal(false);
/** The creature under the pointer. */
export const hovered = signal(0);
/** A species whose members are ringed. */
export const highlighted = signal(0);
export const tour = signal(true);
export const caption = signal<{ text: string; species: number } | null>(null);
/** The genome that the release tool drops. */
export const cargo = signal<{ genome: Genome; name: string } | null>(null);

// Chrome
export const panel = signal<Panel | null>(null);
export const shelf = signal<string | null>(null);
export const style = signal<Style>('painted');
export const sound = signal(false);
/** Nobody has touched anything for a while, so the interface steps back. */
export const idle = signal(false);
export const hidden = signal(false);
export const begun = signal(false);
export const trouble = signal('');

/** The sketchbook, when open. */
export const sketch = signal<Sketch | null>(null);
export interface Sketch {
  genome: Genome;
  name: string;
  /** Gene that is picked up or picked out, or -1. */
  picked: number;
  past: Genome[];
}

export const jars = signal<Jar[]>([]);
export interface Jar {
  id: number;
  name: string;
  genome: Genome;
}

/** Whether it is dark enough for the interface to switch to light ink. */
export const dark = computed(() => !sketch.value && clock.value.night > 0.45);
