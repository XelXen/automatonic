/**
 * Puts the pieces together: the simulation that runs, the painter that shows it and
 * the camera in between. Knows nothing about buttons and panels; the interface reads
 * and writes through `state.ts`.
 */
import { Camera } from '../render/camera';
import { type Circle, Effects } from '../render/effects';
import { Painter } from '../render/painter';
import type { Frame } from '../sim/protocol';
import { CREATURE_FLOATS, SPECIES_FLOATS } from '../sim/schema';
import { Simulation } from '../sim/simulation';
import { CREATURE, type Snapshot } from '../sim/snapshot';

const TICK = 1 / 30;

export class Game {
  readonly camera = new Camera();
  readonly effects = new Effects();
  readonly painter: Painter;
  sim!: Simulation;
  snapshot: Snapshot | null = null;
  time = 0;
  intro = 1;
  /** Id of the creature the camera stays with, or 0. */
  following = 0;
  frames = 0;
  private hues = new Map<number, number>();
  private last = 0;
  private observers = new Set<(snapshot: Snapshot, frame: Frame) => void>();

  constructor(readonly canvas: HTMLCanvasElement) {
    this.painter = new Painter(canvas);
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  async start() {
    this.sim = await Simulation.start({
      frame: (snapshot, frame) => this.receive(snapshot, frame),
    });
    this.last = performance.now();
    requestAnimationFrame((now) => this.loop(now));
  }

  onFrame(observer: (snapshot: Snapshot, frame: Frame) => void) {
    this.observers.add(observer);
    return () => this.observers.delete(observer);
  }

  resize() {
    const { innerWidth, innerHeight, devicePixelRatio } = window;
    const fitted = Math.abs(this.camera.goal.scale / this.camera.fitScale - 1) < 0.01;
    this.painter.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 2));
    this.camera.width = innerWidth;
    this.camera.height = innerHeight;
    if (fitted) this.camera.fit();
  }

  create(seed: number, levels: Float32Array) {
    this.effects.clear();
    this.painter.clear();
    this.following = 0;
    this.sim.create(seed, levels);
  }

  private receive(snapshot: Snapshot, frame: Frame) {
    if (frame.species) this.learnSpecies(frame.species);
    const pace = frame.ticks * TICK;
    this.effects.react(snapshot, pace, (id) => this.hues.get(id) ?? 0.6);
    this.painter.upload(snapshot, pace, this.effects);
    this.camera.radius = snapshot.header[12]!;
    this.snapshot = snapshot;
    for (const observer of this.observers) observer(snapshot, frame);
  }

  private learnSpecies(table: Float32Array) {
    const bits = new Uint32Array(table.buffer, table.byteOffset, table.length);
    for (let i = 0; i < table.length; i += SPECIES_FLOATS) this.hues.set(bits[i]!, table[i + 8]!);
  }

  /** Row of a creature in the current snapshot, or -1. */
  rowOf(id: number) {
    const s = this.snapshot;
    if (!s || !id) return -1;
    for (let row = 0; row < s.count; row++) {
      if (s.creatureBits[row * CREATURE_FLOATS + CREATURE.id] === id) return row;
    }
    return -1;
  }

  /** Where a creature is drawn right now. */
  whereIs(row: number) {
    const s = this.snapshot!;
    const at = row * CREATURE_FLOATS;
    const t = Math.min(1, this.sim.progress);
    const mix = (a: number, b: number) => s.creatures[at + a]! * (1 - t) + s.creatures[at + b]! * t;
    return {
      x: mix(CREATURE.x0, CREATURE.x),
      y: mix(CREATURE.y0, CREATURE.y),
      reach: s.creatures[at + CREATURE.reach]!,
    };
  }

  private loop(now: number) {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.sim.advance(dt);
    this.picture(dt);
    requestAnimationFrame((next) => this.loop(next));
  }

  picture(dt: number) {
    this.time += dt;
    this.frames++;
    const circles: Circle[] = [];
    const row = this.rowOf(this.following);
    if (row >= 0) {
      const { x, y, reach } = this.whereIs(row);
      this.camera.aim(x, y);
      circles.push({ x, y, radius: reach * 1.35 + 0.9, strength: 0.8 });
    }
    this.camera.update(dt);
    this.effects.update(this.time, circles);
    const view = { ...this.camera.centre, scale: this.camera.scale };
    const glide = Math.min(1, this.sim.progress);
    this.painter.draw(view, { time: this.time, dt, glide, intro: this.intro }, this.effects);
  }
}
