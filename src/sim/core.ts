/**
 * The simulation core, as compiled from `crates/sim-wasm`. One method per export.
 *
 * Views into WebAssembly memory are only valid until the next call, because the
 * memory may move when it grows. Everything here therefore returns copies, except
 * `sections()`, whose caller copies right away.
 */

import { GENOME_FLOATS, INKS } from './schema';
import wasmUrl from './sim.wasm?url';

interface Exports {
  memory: WebAssembly.Memory;
  input(floats: number): number;
  output(): number;
  bytes(): number;
  create(seed: number, empty: boolean): void;
  set_level(ink: number, level: number): void;
  levels(): number;
  tick(): void;
  publish(): number;
  species(): number;
  inspect(id: number): number;
  specimen(species: number): number;
  release(x: number, y: number, count: number): number;
  strike(x: number, y: number, radius: number): void;
  bloom(x: number, y: number, radius: number, count: number): void;
  stir(x: number, y: number, dx: number, dy: number, radius: number): void;
  save(): number;
  load(length: number): number;
  hash(): bigint;
  sketch(founder: number, seed: number): number;
  mutate(seed: number, rate: number): number;
  grow(): number;
  pose(beats: number): number;
}

/** The parts of a snapshot, in the order the core lists them. */
export const SECTIONS = [
  'header',
  'creatures',
  'cells',
  'draw',
  'motes',
  'events',
  'fields',
] as const;
export const SECTION_COUNT = SECTIONS.length;

/** A genome in its flat form, as the core reads and writes it. */
export type GenomeData = Float32Array;

/** Compiles while it downloads, unless the web server does not know what a .wasm file is. */
async function download() {
  const response = await fetch(wasmUrl);
  const known = response.headers.get('Content-Type')?.startsWith('application/wasm');
  return known
    ? WebAssembly.instantiateStreaming(response)
    : WebAssembly.instantiate(await response.arrayBuffer());
}

export class Core {
  private constructor(private readonly wasm: Exports) {}

  static async load(bytes?: BufferSource) {
    const { instance } = bytes ? await WebAssembly.instantiate(bytes) : await download();
    return new Core(instance.exports as unknown as Exports);
  }

  private send(data: ArrayLike<number>) {
    const at = this.wasm.input(data.length);
    new Float32Array(this.wasm.memory.buffer, at, data.length).set(data);
  }

  private receive(floats: number): Float32Array<ArrayBuffer> {
    return new Float32Array(this.wasm.memory.buffer, this.wasm.output(), floats).slice();
  }

  /** An empty drop has plankton, but nobody to eat it. */
  create(seed: number, levels: ArrayLike<number>, empty = false) {
    if (levels.length !== INKS.length) throw new Error('a recipe needs one level per ink');
    this.send(levels);
    this.wasm.create(seed, empty);
  }

  setLevel(ink: number, level: number) {
    this.wasm.set_level(ink, level);
  }

  levels() {
    return this.receive(this.wasm.levels());
  }

  tick(count = 1) {
    for (let i = 0; i < count; i++) this.wasm.tick();
  }

  /** Address and length in words of every section of a fresh snapshot. */
  publish() {
    return this.sections(this.wasm.publish());
  }

  /** The same for a single posing creature. */
  pose(genome: GenomeData, beats: number) {
    this.send(genome);
    return this.sections(this.wasm.pose(beats));
  }

  private sections(at: number) {
    const list = new Uint32Array(this.wasm.memory.buffer, at, SECTION_COUNT * 2).slice();
    return { list, memory: this.wasm.memory.buffer };
  }

  species() {
    return this.receive(this.wasm.species());
  }

  /** Vitals, diet, senses, actions and genome, or null when the creature is gone. */
  inspect(id: number) {
    const floats = this.wasm.inspect(id);
    return floats > 0 ? this.receive(floats) : null;
  }

  specimen(species: number): GenomeData | null {
    const floats = this.wasm.specimen(species);
    return floats > 0 ? this.receive(floats) : null;
  }

  release(genome: GenomeData, x: number, y: number, count: number) {
    this.send(genome);
    return this.wasm.release(x, y, count);
  }

  strike(x: number, y: number, radius: number) {
    this.wasm.strike(x, y, radius);
  }

  bloom(x: number, y: number, radius: number, count: number) {
    this.wasm.bloom(x, y, radius, count);
  }

  stir(x: number, y: number, dx: number, dy: number, radius: number) {
    this.wasm.stir(x, y, dx, dy, radius);
  }

  save(): Uint8Array<ArrayBuffer> {
    const size = this.wasm.save();
    return new Uint8Array(this.wasm.memory.buffer, this.wasm.bytes(), size).slice();
  }

  load(data: Uint8Array): boolean {
    const at = this.wasm.input(Math.ceil(data.length / 4));
    new Uint8Array(this.wasm.memory.buffer, at, data.length).set(data);
    return this.wasm.load(data.length) !== 0;
  }

  hash() {
    return BigInt.asUintN(64, this.wasm.hash());
  }

  sketch(founder: number, seed: number): GenomeData {
    return this.receive(this.wasm.sketch(founder, seed));
  }

  mutate(genome: GenomeData, seed: number, rate: number): GenomeData {
    this.send(genome);
    return this.receive(this.wasm.mutate(seed, rate));
  }

  /** One row of `GROWN_FLOATS` per cell of the adult body. */
  grow(genome: GenomeData) {
    if (genome.length !== GENOME_FLOATS) throw new Error('not a genome');
    this.send(genome);
    return this.receive(this.wasm.grow());
  }
}
