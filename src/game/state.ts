/**
 * Everything the interface shows, as signals. The game writes here; panels read and
 * call the game's methods in return.
 */
import { computed, signal } from '@preact/signals';
import type { Style } from '../render/painter';
import { USUAL_PIXELS } from '../render/sharpness';
import type { Entry } from './chronicle';
import type { Creature } from './creature';
import type { DropCard } from './drops';
import type { Genome } from './genome';
import { USUAL } from './recipe';
import type { Species } from './species';

export type Tool = 'look' | 'feed' | 'stir' | 'strike' | 'release';
export type Panel = 'recipes' | 'story' | 'share' | 'about';

// The world
export const seed = signal(1);
export const levels = signal<Float32Array>(USUAL.slice());
export const recipeName = signal('');
/** The drop began without any founders. */
export const empty = signal(false);
export const clock = signal({ time: 0, day: 0, year: 0, cold: 0, night: 0 });
export const population = signal(0);
export const living = signal<Species[]>([]);
export const chronicle = signal<Entry[]>([]);
/** The last entry of the chronicle that is old news. */
export const heard = signal(0);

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
/** How many pixels this machine can paint in time, as far as we have found out. */
export const pixels = signal(USUAL_PIXELS);
export const sound = signal(true);
/** The window is so narrow that things have to stand below each other. */
export const narrow = signal(false);
const slim = matchMedia('(max-width: 820px)');
slim.addEventListener('change', () => {
  narrow.value = slim.matches;
});
narrow.value = slim.matches;

/** The drop is so close that it reaches under the interface. */
export const near = signal(false);
/** Nobody has touched anything for a while, so the interface steps back. */
export const idle = signal(false);
export const hidden = signal(false);
export const begun = signal(false);
/** Somebody is here for the first time and has not found out yet what to do. */
export const welcome = signal(true);
export const trouble = signal('');
/** A short notice, and a number that tells it from the previous one. */
export const notice = signal<{ text: string; id: number } | null>(null);

/** The sketchbook, when open. */
export const sketch = signal<Sketch | null>(null);
export interface Sketch {
  genome: Genome;
  name: string;
  /** Gene that is picked up or picked out, or -1. */
  picked: number;
  past: Genome[];
}

/** Drops that were left for another one. */
export const left = signal<DropCard[]>([]);

/** Creatures that the player wants to keep. */
export const kept = signal<Kept[]>([]);
export interface Kept {
  id: number;
  name: string;
  genome: Genome;
}

let notices = 0;
export function notify(text: string) {
  notice.value = { text, id: ++notices };
}

/** Whether it is dark enough for the interface to switch to light ink. */
export const dark = computed(() => !sketch.value && clock.value.night > 0.45);
