/**
 * Decides what the drop plays. The most common species take turns in a bar of eight
 * steps. Their colour is the note, their place in the food chain the octave, and
 * their number how loud they are. So the music is the census, and changes with it.
 *
 * Melody and chords share one pentatonic scale, and only the bass ever leaves it, so
 * nothing that creatures do can sound wrong.
 */
import type { DietName } from '../sim/schema';

export const STEPS = 8;
/** Bars before the harmony moves on. */
export const BARS_PER_CHORD = 4;

export type Timbre = 'mallet' | 'pluck' | 'bass' | 'glass';

export interface Note {
  /** As a MIDI number, before transposing to the key of the drop. */
  pitch: number;
  /** 0 to 1. */
  loud: number;
  timbre: Timbre;
}

/** What the orchestra knows about a species. */
export interface Singer {
  id: number;
  hue: number;
  diet: DietName;
  count: number;
}

const PENTATONIC = [0, 2, 4, 7, 9];
/** Notes that the colours are spread over: a little more than an octave. */
const RANGE = 7;

/** The scale starts on a D, wherever the register begins. */
const REGISTERS = { low: 45, middle: 62, high: 74 } as const;
const ROOT = 62;

/** Hunters growl, plants hum, and whoever sips plankton twitters. */
const PARTS: Record<DietName, { register: keyof typeof REGISTERS; timbre: Timbre }> = {
  light: { register: 'middle', timbre: 'mallet' },
  plankton: { register: 'high', timbre: 'mallet' },
  leaves: { register: 'middle', timbre: 'pluck' },
  flesh: { register: 'low', timbre: 'bass' },
  siphon: { register: 'high', timbre: 'pluck' },
  carrion: { register: 'low', timbre: 'pluck' },
  soil: { register: 'middle', timbre: 'glass' },
};

/** The `n`th note of the scale at or above `from`. */
export function scaleNote(from: number, n: number): number {
  let pitch = from - 1;
  for (let left = n; left >= 0; ) {
    pitch++;
    if (inScale(pitch)) left--;
  }
  return pitch;
}

export function inScale(pitch: number) {
  return PENTATONIC.includes((((pitch - ROOT) % 12) + 12) % 12);
}

/** The note of a species. Relatives have similar colours, and so they sound alike. */
export function noteOf({ hue, diet }: Pick<Singer, 'hue' | 'diet'>, loud: number): Note {
  const { register, timbre } = PARTS[diet];
  const degree = Math.min(RANGE - 1, Math.floor(hue * RANGE));
  return { pitch: scaleNote(REGISTERS[register], degree), loud, timbre };
}

/** Semitones between the scale as written and the key of a drop. Every drop has its own. */
export function tonicOf(seed: number) {
  return ((Math.imul(seed ^ 0x5bd1e995, 0x9e3779b1) >>> 16) % 12) - 6;
}

/** Whose turn it is at every step: the most common first, the next on the third beat. */
const TURNS = [0, 5, 3, 6, 1, 7, 2, 4];

/**
 * One bar for the most common species, in descending order. `lively` is 1 when everybody
 * joins in, and 0 when nobody does.
 */
export function compose(
  singers: readonly Singer[],
  lively: number,
  random: () => number,
): (Note | null)[] {
  const most = singers[0]?.count ?? 1;
  return TURNS.map((rank) => {
    const singer = singers[rank];
    if (!singer) return null;
    const share = Math.sqrt(singer.count / most);
    // The leader keeps the beat; the others drop in and out.
    const eager = rank === 0 ? Math.min(1, lively * 2.5) : (0.25 + 0.7 * share) * lively;
    if (random() >= eager) return null;
    return noteOf(singer, 0.35 + 0.65 * share);
  });
}

export interface Chord {
  bass: number;
  voices: readonly number[];
}

const DAY: readonly Chord[] = [
  { bass: 38, voices: [57, 62, 66, 69] },
  { bass: 47, voices: [57, 62, 66, 69] },
  { bass: 43, voices: [59, 62, 66, 69] },
  { bass: 45, voices: [59, 62, 64, 69] },
];
const NIGHT: readonly Chord[] = [
  { bass: 47, voices: [54, 59, 62, 66] },
  { bass: 43, voices: [54, 59, 62, 66] },
  { bass: 40, voices: [57, 62, 66, 71] },
  { bass: 42, voices: [57, 62, 64, 69] },
];

/** The harmony of a bar. Nights are in the minor. */
export function chordAt(bar: number, night: number): Chord {
  const chords = night > 0.5 ? NIGHT : DAY;
  return chords[Math.floor(bar / BARS_PER_CHORD) % chords.length]!;
}

/** The song of a species: a few notes around its own, always the same for the same species. */
export function songOf(singer: Singer, seed: number): Note[] {
  let state = Math.imul(singer.id + 1, 0x9e3779b1) ^ Math.imul(seed + 7, 0x85ebca6b);
  const dice = (sides: number) => {
    state = Math.imul(state ^ (state >>> 15), 0x2c1b3c6d);
    state ^= state >>> 12;
    return (state >>> 8) % sides;
  };
  const { pitch, timbre } = noteOf(singer, 1);
  const length = 4 + dice(3);
  let degree = 2;
  return Array.from({ length }, (_, i) => {
    // It ends where it began, so that it sounds like a name and not like a question.
    if (i === length - 1) degree = 2;
    else if (i > 0) degree = Math.min(6, Math.max(0, degree + [-2, -1, 1, 2, 3][dice(5)]!));
    return { pitch: scaleNote(pitch - 4, degree), loud: i === 0 ? 0.9 : 0.7, timbre };
  });
}

export const hertz = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12);
