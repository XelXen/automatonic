/**
 * The page's handle on the simulation worker, and the clock that plays its frames.
 *
 * Every frame holds two moments, and the picture glides from the first to the
 * second. While one frame plays, the next is already being computed.
 */
import type { GenomeData } from './core';
import type { Frame, Request, Response } from './protocol';
import { TICKS_PER_SECOND } from './schema';
import { Snapshot } from './snapshot';

/** Longest the worker may spend on one frame before it has to report. */
const BUDGET_MS = 30;
/** Stands for "as fast as this machine can". */
export const FLAT_OUT = Number.POSITIVE_INFINITY;

export interface Listener {
  /** A new frame starts playing. */
  frame(snapshot: Snapshot, frame: Frame): void;
  crashed?(message: string): void;
}

export class Simulation {
  /** How far the current frame has played, 0 to 1. */
  progress = 1;
  /** Simulated seconds per real second, as measured. */
  measured = 0;
  private speed = 1;
  /** Counts the worlds we have been in. Zero while there is none yet. */
  private world = 0;
  private worker: Worker;
  private waiting: Frame | null = null;
  private asked = false;
  private playing: Snapshot | null = null;
  private duration = 1 / TICKS_PER_SECOND;
  private spare: ArrayBuffer | undefined;
  private replies = new Map<number, (value: unknown) => void>();
  private nextReply = 1;
  private recent: { at: number; ticks: number }[] = [];

  private constructor(private listener: Listener) {
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  }

  static start(listener: Listener): Promise<Simulation> {
    const sim = new Simulation(listener);
    return new Promise((resolve, reject) => {
      sim.worker.onerror = (event) => reject(new Error(event.message));
      sim.worker.onmessage = ({ data }: MessageEvent<Response>) => {
        if (data.type === 'ready') resolve(sim);
        else if (data.type === 'crashed') {
          reject(new Error(data.message));
          listener.crashed?.(data.message);
        } else sim.receive(data);
      };
    });
  }

  private receive(message: Response) {
    if (message.type === 'frame') {
      this.asked = false;
      if (message.world === this.world) this.waiting = message;
      else this.spare = message.packed.buffer;
    } else if (message.type === 'reply') {
      this.replies.get(message.reply)?.(message.value);
      this.replies.delete(message.reply);
    }
  }

  send(request: Request, transfer: Transferable[] = []) {
    this.worker.postMessage(request, transfer);
  }

  private ask<T>(build: (reply: number) => Request): Promise<T> {
    const reply = this.nextReply++;
    return new Promise((resolve) => {
      this.replies.set(reply, resolve as (value: unknown) => void);
      this.send(build(reply));
    });
  }

  /** Zero pauses. Values below one are slow motion. */
  setSpeed(speed: number) {
    this.speed = speed;
  }

  create(seed: number, levels: Float32Array, empty = false) {
    this.restart();
    this.send({ type: 'create', seed, levels, empty });
  }

  /** Continue a saved world. `ok` is false when the save cannot be read. */
  load(data: Uint8Array) {
    this.restart();
    return this.ask<{ ok: boolean; levels: Float32Array }>((reply) => ({
      type: 'load',
      data,
      reply,
    }));
  }

  /** Leave the previous world, together with any frame of it that is on its way. */
  private restart() {
    this.world++;
    this.waiting = null;
    this.progress = 1;
    this.recent = [];
  }

  save() {
    return this.ask<Uint8Array<ArrayBuffer>>((reply) => ({ type: 'save', reply }));
  }

  specimen(species: number) {
    return this.ask<GenomeData | null>((reply) => ({ type: 'specimen', species, reply }));
  }

  release(genome: GenomeData, x: number, y: number, count: number) {
    return this.ask<number>((reply) => ({ type: 'release', genome, x, y, count, reply }));
  }

  /** Ask for a single tick even while paused, so that a change shows at once. */
  nudge() {
    if (this.speed === 0) this.request(1);
  }

  private request(ticks: number) {
    if (this.asked || this.waiting) return;
    this.asked = true;
    const spare = this.spare;
    this.spare = undefined;
    const { world } = this;
    this.send({ type: 'step', world, ticks, budget: BUDGET_MS, spare }, spare ? [spare] : []);
  }

  /** Let `dt` seconds of real time pass. */
  advance(dt: number) {
    if (this.world === 0) return;
    const speed = this.speed;
    if (speed === 0) {
      if (this.waiting) this.play(this.waiting);
      return;
    }
    const ticks = speed === FLAT_OUT ? 100_000 : Math.max(1, Math.round(speed));
    if (!this.playing) this.request(1);
    else this.request(ticks);

    if (this.playing) this.progress += dt / this.duration;
    if (this.progress >= 1) {
      const late = Math.min(this.progress - 1, 0.9);
      if (this.waiting) this.play(this.waiting, late);
      else this.progress = 1;
    }
  }

  /** Start a frame, already `late` of the way through. */
  private play(frame: Frame, late = 1) {
    this.waiting = null;
    if (this.playing) this.spare = this.playing.packed.buffer;
    this.playing = new Snapshot(frame.packed);
    this.progress = late;
    // Slow motion stretches a single tick; everything faster packs more ticks into
    // the time of one.
    const pace = this.speed > 0 && this.speed < 1 ? this.speed : 1;
    this.duration = 1 / (TICKS_PER_SECOND * pace);
    this.measure(frame.ticks);
    this.listener.frame(this.playing, frame);
  }

  private measure(ticks: number) {
    const now = performance.now();
    this.recent.push({ at: now, ticks });
    while (this.recent.length > 1 && now - this.recent[0]!.at > 1500) this.recent.shift();
    const span = now - this.recent[0]!.at;
    if (span > 300) {
      const total = this.recent.slice(1).reduce((sum, r) => sum + r.ticks, 0);
      this.measured = (total / TICKS_PER_SECOND / span) * 1000;
    }
  }
}
