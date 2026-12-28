/** Messages between the page and the simulation worker. */
import type { GenomeData } from './core';
import type { Packed } from './snapshot';

export type Request =
  | { type: 'create'; seed: number; levels: Float32Array; empty: boolean }
  | { type: 'load'; data: Uint8Array; reply: number }
  | { type: 'level'; ink: number; level: number }
  /** Run `ticks` ticks, but stop early after `budget` milliseconds, then report. */
  | { type: 'step'; world: number; ticks: number; budget: number; spare?: ArrayBuffer }
  /** Run silently, for skipping ahead. */
  | { type: 'skip'; ticks: number }
  | { type: 'watch'; id: number }
  | { type: 'strike'; x: number; y: number; radius: number }
  | { type: 'bloom'; x: number; y: number; radius: number; count: number }
  | { type: 'stir'; x: number; y: number; dx: number; dy: number; radius: number }
  | { type: 'release'; genome: GenomeData; x: number; y: number; count: number; reply: number }
  | { type: 'specimen'; species: number; reply: number }
  | { type: 'save'; reply: number };

export interface Frame {
  type: 'frame';
  /** Echoes the request, so that frames of a world we have left can be told apart. */
  world: number;
  packed: Packed;
  ticks: number;
  /** Milliseconds the worker spent on this frame. */
  spent: number;
  /** The species table; only sent now and then. */
  species?: Float32Array;
  /** The creature being watched; null once it is gone. */
  watched?: Float32Array | null;
}

export type Response =
  | { type: 'ready' }
  | { type: 'crashed'; message: string }
  | { type: 'reply'; reply: number; value: unknown }
  | Frame;
