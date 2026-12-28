/** A picture of the world at one moment, laid out for the GPU. */
import { SECTION_COUNT, SECTIONS } from './core';
import { CREATURE_FLOATS, MOTE_FLOATS } from './schema';

type Section = (typeof SECTIONS)[number];

/** All sections in one buffer, so that a single transfer moves everything. */
export interface Packed {
  buffer: ArrayBuffer;
  /** Length in words of each section, in order. */
  lengths: number[];
}

/** Copy the sections out of WebAssembly memory, reusing `spare` if it is big enough. */
export function pack(
  { list, memory }: { list: Uint32Array; memory: ArrayBuffer },
  spare?: ArrayBuffer,
): Packed {
  const lengths = Array.from({ length: SECTION_COUNT }, (_, i) => list[i * 2 + 1]!);
  const words = lengths.reduce((a, b) => a + b, 0);
  const fits = spare && spare.byteLength >= words * 4;
  const buffer = fits ? spare : new ArrayBuffer(Math.ceil(words * 1.25) * 4);
  const out = new Uint32Array(buffer);
  let at = 0;
  for (let i = 0; i < SECTION_COUNT; i++) {
    out.set(new Uint32Array(memory, list[i * 2]!, lengths[i]!), at);
    at += lengths[i]!;
  }
  return { buffer, lengths };
}

/** Typed views into a packed snapshot. */
export class Snapshot {
  readonly header: Float32Array<ArrayBuffer>;
  readonly headerBits: Uint32Array<ArrayBuffer>;
  readonly creatures: Float32Array<ArrayBuffer>;
  readonly creatureBits: Uint32Array<ArrayBuffer>;
  readonly cells: Float32Array<ArrayBuffer>;
  readonly draw: Uint32Array<ArrayBuffer>;
  readonly motes: Float32Array<ArrayBuffer>;
  readonly events: Float32Array<ArrayBuffer>;
  readonly eventBits: Uint32Array<ArrayBuffer>;
  readonly fields: Float32Array<ArrayBuffer>;
  readonly count: number;
  readonly moteCount: number;

  constructor(readonly packed: Packed) {
    const { buffer, lengths } = packed;
    const at = {} as Record<Section, [number, number]>;
    let word = 0;
    SECTIONS.forEach((name, i) => {
      at[name] = [word * 4, lengths[i]!];
      word += lengths[i]!;
    });
    const floats = (s: Section) => new Float32Array(buffer, ...at[s]);
    const bits = (s: Section) => new Uint32Array(buffer, ...at[s]);
    this.header = floats('header');
    this.headerBits = bits('header');
    this.creatures = floats('creatures');
    this.creatureBits = bits('creatures');
    this.cells = floats('cells');
    this.draw = bits('draw');
    this.motes = floats('motes');
    this.events = floats('events');
    this.eventBits = bits('events');
    this.fields = floats('fields');
    this.count = this.creatures.length / CREATURE_FLOATS;
    this.moteCount = this.motes.length / MOTE_FLOATS;
  }
}

/** Positions in the header. Mirrors `publish_header` in `crates/sim/src/publish.rs`. */
export const HEADER = {
  tick: 0,
  time: 1,
  day: 2,
  year: 3,
  cold: 4,
  sky: 5,
  fade: 6,
  sun: 7,
  sunX: 8,
  sunY: 9,
  sunRadius: 10,
  extent: 11,
  radius: 12,
  area: 13,
  night: 14,
  warmth: 15,
  births: 16,
  starved: 17,
  killed: 18,
  aged: 19,
  struck: 20,
  arrivals: 21,
  darkness: 22,
} as const;

/** Positions in a creature's row. Mirrors `publish_creatures`. */
export const CREATURE = {
  x0: 0,
  y0: 1,
  x: 2,
  y: 3,
  hue: 8,
  accent: 9,
  pattern: 10,
  fullness: 12,
  reach: 24,
  id: 28,
  species: 29,
  mood: 30,
  age: 31,
} as const;
