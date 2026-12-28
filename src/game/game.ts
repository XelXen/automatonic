/**
 * Puts the pieces together: the simulation that runs, the painter that shows it, the
 * camera in between, and the books that are kept about it. Panels and buttons never
 * touch any of those directly; they read `state.ts` and call methods here.
 */
import { batch } from '@preact/signals';
import { Camera, type Insets } from '../render/camera';
import { type Circle, Effects } from '../render/effects';
import { Painter } from '../render/painter';
import { Sharpness } from '../render/sharpness';
import { Core } from '../sim/core';
import type { Frame } from '../sim/protocol';
import {
  CREATURE_FLOATS,
  DAY_SECONDS,
  EVENT_FLOATS,
  EVENTS,
  TICKS_PER_SECOND,
} from '../sim/schema';
import { Simulation } from '../sim/simulation';
import { CREATURE, HEADER, pack, Snapshot } from '../sim/snapshot';
import { Chronicle, dayOf } from './chronicle';
import type { Dish } from './cookbook';
import { mood, readCreature } from './creature';
import { closeScale, Director } from './director';
import {
  FORMAT,
  fromSill,
  fromTable,
  keepOnTable,
  onSill,
  putOnSill,
  type SavedDrop,
  snap,
  takeFromSill,
} from './drops';
import type { Genome } from './genome';
import { Portraits } from './portraits';
import { decode, encode, inksOf, levelsOf, type Recipe, randomSeed } from './recipe';
import { River } from './river';
import { SpeciesBook } from './species';
import * as state from './state';
import { keep, recall } from './storage';

/** Seconds the drop needs to soak into the paper. */
const INTRO = 4.2;
const SAVE_EVERY = 20;
/** Seconds a drop has to live before anybody would miss it. */
const MISSED_AFTER = DAY_SECONDS / 2;
const KEPT = 'kept';
/** What the interface of the sketchbook takes away above, below, and from both sides. */
const EASEL = { wide: [70, 190, 560], narrow: [170, 340, 0], low: [46, 100, 500] } as const;

export type Observer = (snapshot: Snapshot, frame: Frame) => void;

export class Game {
  readonly camera = new Camera();
  readonly effects = new Effects();
  readonly book = new SpeciesBook();
  readonly history = new Chronicle();
  readonly river = new River();
  readonly painter: Painter;
  readonly director = new Director(this.camera);
  private readonly sharpness = new Sharpness();
  sim!: Simulation;
  /** A core of our own, for growing and drawing genomes outside the world. */
  core!: Core;
  portraits!: Portraits;
  snapshot: Snapshot | null = null;
  /** Seconds since the page opened. */
  time = 0;
  intro = 1;
  /** Creature the camera stays with, or 0. */
  following = 0;
  private last = 0;
  private lastTold = 0;
  private lastSaved = 0;
  private lastTouch = 0;
  private fresh = true;
  private address = 0;
  /** When the drop on the table began, as milliseconds. Tells saved drops apart. */
  private began = 0;
  private thumbnail: Promise<Blob | null> = Promise.resolve(null);
  /** A creature that the player has just released, and what they called it. */
  private newborn: { id: number; name: string } | null = null;
  private exposures: ((picture: Blob | null) => void)[] = [];
  /** The creature in the sketchbook, as it is drawn right now. */
  model: Snapshot | null = null;
  private observers = new Set<Observer>();

  constructor(readonly canvas: HTMLCanvasElement) {
    this.painter = new Painter(canvas);
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.save();
    });
  }

  async start() {
    [this.sim, this.core] = await Promise.all([
      Simulation.start({
        frame: (snapshot, frame) => this.receive(snapshot, frame),
        crashed: (message) => {
          state.trouble.value = message;
        },
      }),
      Core.load(),
    ]);
    this.portraits = new Portraits(this.painter, this.core, this.sim);
    void recall<state.Kept[]>(KEPT).then((kept) => {
      state.kept.value = kept ?? [];
    });
    this.sharpness.pixels = state.pixels.value;
    this.last = performance.now();
    requestAnimationFrame((now) => this.loop(now));
  }

  /** Call `observer` with every new snapshot, until the returned function is called. */
  onFrame(observer: Observer) {
    this.observers.add(observer);
    return () => {
      this.observers.delete(observer);
    };
  }

  resize() {
    this.painter.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 2));
    this.reframe(() => {
      this.camera.width = innerWidth;
      this.camera.height = innerHeight;
    });
  }

  /** Tell how much of each edge is covered by panels. */
  setInsets(insets: Insets) {
    this.reframe(() => {
      this.camera.insets = insets;
    });
  }

  /** Whoever saw the whole drop before `change` still does afterwards. */
  private reframe(change: () => void) {
    const { camera } = this;
    const zoom = camera.goal.scale / camera.fitScale;
    change();
    if (Math.abs(zoom - 1) < 0.05) camera.fit();
  }

  // ------------------------------------------------------------------------- worlds

  /** Go on with the last drop, unless somebody opened a link to another one. */
  async begin(first: Dish) {
    const wanted = decode(location.hash);
    const last = await fromTable();
    void onSill().then((cards) => {
      state.left.value = cards;
    });
    if (last) {
      const ours = history.state?.ours || !wanted || encode(wanted) === last.recipe;
      if (ours && (await this.load(last))) return;
      if (last.day > 1) state.left.value = await putOnSill(last);
    }
    if (wanted) this.create(wanted);
    else this.create(first, first.name);
  }

  /** Begin a new drop. */
  create({ seed, inks, empty = false }: Recipe, name = '') {
    void this.leave();
    const levels = levelsOf(inks);
    this.forget(seed, name);
    this.began = Date.now();
    batch(() => {
      state.levels.value = levels;
      state.empty.value = empty;
      state.chronicle.value = [];
      state.heard.value = 0;
      state.paused.value = false;
    });
    this.intro = 0;
    this.sim.create(seed, levels, empty);
    this.publishAddress();
  }

  /** The same recipe with other luck. */
  newDrop() {
    this.create({ ...this.recipe, seed: randomSeed() }, state.recipeName.value);
  }

  /** The recipe of the current drop, with the inks as they are now. */
  get recipe(): Recipe {
    const inks = inksOf(state.levels.value);
    return { seed: state.seed.value, inks, ...(state.empty.value && { empty: true }) };
  }

  private forget(seed: number, name: string) {
    this.effects.clear();
    this.painter.clear();
    this.book.clear(seed);
    this.history.clear();
    this.river.clear();
    this.portraits.clear();
    this.director.reset();
    this.camera.fit();
    this.fresh = true;
    this.lastTold = 0;
    batch(() => {
      state.seed.value = seed;
      state.recipeName.value = name;
      state.living.value = [];
      state.clock.value = { ...state.clock.value, time: 0 };
      state.highlighted.value = 0;
      this.follow(0);
    });
  }

  setLevel(ink: number, level: number) {
    const levels = state.levels.value.slice();
    levels[ink] = level;
    state.levels.value = levels;
    this.sim.send({ type: 'level', ink, level });
    this.sim.nudge();
    this.publishAddress();
  }

  /**
   * The address bar always holds the recipe, so copying it is sharing it. Browsers
   * complain when it changes too often.
   */
  private publishAddress() {
    clearTimeout(this.address);
    this.address = window.setTimeout(() => {
      history.replaceState({ ours: true }, '', `#${encode(this.recipe)}`);
    }, 250);
  }

  /** Everything about the drop on the table that has to be written down. */
  private async pack(): Promise<SavedDrop> {
    // The books are taken along at once, because somebody may be clearing the table.
    const books = {
      format: FORMAT,
      id: this.began,
      name: state.recipeName.value,
      recipe: encode(this.recipe),
      day: dayOf(state.clock.value.time),
      creatures: state.population.value,
      species: [...this.book.all.values()],
      chronicle: this.history.memory,
      moments: this.river.moments,
      interval: this.river.interval,
    };
    const [data, picture] = await Promise.all([this.sim.save(), this.thumbnail]);
    return { ...books, data, picture };
  }

  async save() {
    if (!this.snapshot) return;
    this.lastSaved = this.time;
    await keepOnTable(await this.pack());
  }

  /** Put the drop aside, if it has been around for long enough to be missed. */
  private async leave() {
    const { time } = state.clock.value;
    if (!this.snapshot || time < MISSED_AFTER || !state.population.value) return;
    this.picture(0);
    this.thumbnail = snap(this.canvas);
    state.left.value = await putOnSill(await this.pack());
  }

  /** Go on with a drop that was left. */
  async comeBack(id: number) {
    const saved = await fromSill(id);
    if (!saved) return state.notify('That drop has dried up');
    void this.leave();
    if (await this.load(saved)) state.left.value = await takeFromSill(id);
  }

  /** Returns false if there is nothing left to go on with. */
  private async load(saved: SavedDrop): Promise<boolean> {
    const recipe = decode(saved.recipe);
    if (!recipe) return false;
    this.forget(recipe.seed, saved.name);
    const levels = saved.format === FORMAT ? await this.sim.load(saved.data) : null;
    if (!levels) {
      // Written down by an older version of the game. What we can do is to sow the same
      // seeds once more.
      this.create(recipe, saved.name);
      state.notify('This drop is from an older version of the game, so it begins again');
      return true;
    }
    this.began = saved.id;
    for (const species of saved.species) this.book.all.set(species.id, species);
    this.history.memory = saved.chronicle;
    this.river.moments = saved.moments;
    this.river.interval = saved.interval;
    this.fresh = false;
    batch(() => {
      state.levels.value = levels;
      state.empty.value = recipe.empty ?? false;
      state.chronicle.value = saved.chronicle.entries.slice();
      state.heard.value = saved.chronicle.next - 1;
    });
    this.publishAddress();
    return true;
  }

  // -------------------------------------------------------------- what comes back

  private receive(snapshot: Snapshot, frame: Frame) {
    const pace = frame.ticks / TICKS_PER_SECOND;
    const time = snapshot.header[HEADER.time]!;
    if (frame.species) this.study(frame.species, time);
    this.effects.react(snapshot, pace, (id) => this.book.hueOf(id));
    this.report(snapshot, time);
    this.painter.upload(snapshot, pace, this.effects);
    this.camera.radius = snapshot.header[HEADER.radius]!;
    if (!this.snapshot || this.fresh) this.camera.fit();
    if (!this.snapshot) this.camera.jump();
    this.fresh = false;
    this.snapshot = snapshot;
    if (frame.watched !== undefined) {
      const creature = frame.watched && readCreature(frame.watched);
      if (!creature) state.gone.value = true;
      else if (creature.id === this.following) state.watched.value = creature;
      if (creature && creature.id === this.newborn?.id) {
        this.book.christen(creature.species, this.newborn.name);
        this.newborn = null;
      }
    }
    if (this.time - this.lastTold > 0.2) this.tell(snapshot);
    for (const observer of this.observers) observer(snapshot, frame);
  }

  /** Bring the books up to date with a new species table. */
  private study(table: Float32Array, time: number) {
    this.book.learn(table, time);
    this.river.record(time, this.book);
    this.history.observe(time, this.book);
    state.living.value = this.book.living.slice();
  }

  /** Pick out the events that make history. */
  private report(snapshot: Snapshot, time: number) {
    const { events, eventBits } = snapshot;
    for (let i = 0; i < events.length; i += EVENT_FLOATS) {
      const name = EVENTS[events[i]!];
      if (name === 'arrival') {
        const species = this.book.all.get(eventBits[i + 3]!);
        // The very first arrivals are not news.
        if (species && time > 5) this.history.arrival(time, species, eventBits[i + 4]!);
      }
      if (name === 'arrival' || name === 'killed' || name === 'split') {
        this.director.suggest(events[i + 1]!, events[i + 2]!, this.time);
      }
    }
  }

  /** Pass on what the interface shows, a few times a second. */
  private tell({ header, count }: Snapshot) {
    this.lastTold = this.time;
    batch(() => {
      state.near.value = this.camera.goal.scale > this.camera.fitScale * 1.25;
      state.clock.value = {
        time: header[HEADER.time]!,
        day: header[HEADER.day]!,
        year: header[HEADER.year]!,
        cold: header[HEADER.cold]!,
        night: this.painter.night,
      };
      state.population.value = count;
      state.measured.value = this.sim.measured;
      const { entries } = this.history;
      const newest = state.chronicle.value.at(-1);
      if (entries.at(-1) !== newest) state.chronicle.value = entries.slice();
    });
  }

  // ---------------------------------------------------------- looking and touching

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
    const { creatures } = this.snapshot!;
    const at = row * CREATURE_FLOATS;
    const t = Math.min(1, this.sim.progress);
    const mix = (a: number, b: number) => creatures[at + a]! * (1 - t) + creatures[at + b]! * t;
    return {
      x: mix(CREATURE.x0, CREATURE.x),
      y: mix(CREATURE.y0, CREATURE.y),
      reach: creatures[at + CREATURE.reach]!,
    };
  }

  /** Id of the creature at a point on the screen, or 0. Swimmers come first. */
  creatureAt(px: number, py: number) {
    const s = this.snapshot;
    if (!s) return 0;
    const p = this.camera.toWorld(px, py);
    const margin = 9 / this.camera.scale;
    let best = 0;
    let nearest = Number.POSITIVE_INFINITY;
    for (let row = 0; row < s.count; row++) {
      const { x, y, reach } = this.whereIs(row);
      const d = Math.hypot(x - p.x, y - p.y);
      if (d > reach + margin) continue;
      const swims = s.creatures[row * CREATURE_FLOATS + CREATURE.mood]! & 4;
      const score = d / (reach + margin) - (swims ? 1 : 0);
      if (score < nearest) {
        nearest = score;
        best = s.creatureBits[row * CREATURE_FLOATS + CREATURE.id]!;
      }
    }
    return best;
  }

  /** Stay with a creature, or with nobody. */
  follow(id: number) {
    if (id === this.following && id !== 0) return;
    this.following = id;
    this.sim?.send({ type: 'watch', id });
    batch(() => {
      state.selected.value = 0;
      state.watched.value = null;
      state.gone.value = false;
    });
  }

  /** Get to know the creature at a point on the screen. */
  pick(px: number, py: number) {
    this.meet(this.creatureAt(px, py));
  }

  /** Go to a creature and open its card. */
  meet(id: number) {
    state.tour.value = false;
    this.follow(id);
    state.selected.value = id;
    const row = this.rowOf(id);
    if (row < 0) return;
    const { x, y, reach } = this.whereIs(row);
    this.camera.aim(x, y, Math.max(this.camera.goal.scale, closeScale(this.camera, reach) * 0.8));
    this.sim.nudge();
  }

  /** Go to whichever member of a species is closest to where we are. */
  meetSpecies(species: number) {
    const s = this.snapshot;
    if (!s) return;
    let best = 0;
    let nearest = Number.POSITIVE_INFINITY;
    for (let row = 0; row < s.count; row++) {
      const at = row * CREATURE_FLOATS;
      if (s.creatureBits[at + CREATURE.species] !== species) continue;
      const { x, y, reach } = this.whereIs(row);
      // Prefer somebody fully grown.
      const d = Math.hypot(x - this.camera.x, y - this.camera.y) - reach * 12;
      if (d < nearest) [nearest, best] = [d, s.creatureBits[at + CREATURE.id]!];
    }
    if (best) this.meet(best);
  }

  showAll() {
    this.follow(0);
    this.camera.fit();
  }

  /** Use the tool in hand. `first` is true when it touches down. */
  touch(px: number, py: number, dx: number, dy: number, first: boolean) {
    const { x, y } = this.camera.toWorld(px, py);
    const { scale } = this.camera;
    const due = first || this.time - this.lastTouch > 0.09;
    switch (state.tool.value) {
      case 'feed':
        if (!due) return;
        this.sim.send({ type: 'bloom', x, y, radius: 3.5, count: 7 });
        break;
      case 'stir':
        if (first) return;
        this.sim.send({ type: 'stir', x, y, dx: dx / scale, dy: -dy / scale, radius: 9 });
        break;
      case 'strike':
        if (!first) return;
        this.sim.send({ type: 'strike', x, y, radius: 7 });
        break;
      case 'release': {
        const cargo = state.cargo.value;
        if (first && cargo) void this.release(cargo.genome, cargo.name, x, y);
        break;
      }
      default:
        return;
    }
    this.lastTouch = this.time;
    this.sim.nudge();
  }

  /** Put a small family into the water and go to see them. */
  async release(genome: Genome, name: string, x: number, y: number) {
    const id = await this.sim.release(genome, x, y, 4);
    if (!id) return state.notify('The drop is full');
    this.newborn = { id, name };
    this.meet(id);
    this.camera.aim(x, y, Math.max(this.camera.goal.scale, this.camera.fitScale * 4));
  }

  keepInJar(genome: Genome, name: string) {
    const id = 1 + Math.max(0, ...state.kept.value.map((k) => k.id));
    this.setKept([{ id, name, genome }, ...state.kept.value]);
    state.notify(`${name} is in a jar now. You find it in the sketchbook`);
  }

  setKept(kept: state.Kept[]) {
    state.kept.value = kept;
    void keep(KEPT, kept);
  }

  /** A picture of the next frame, without any of the interface. */
  photo(): Promise<Blob | null> {
    return new Promise((resolve) => this.exposures.push(resolve));
  }

  setSpeed(speed: number) {
    batch(() => {
      state.speed.value = speed;
      state.paused.value = false;
    });
  }

  // ----------------------------------------------------------------- the sketchbook

  openSketch(genome: Genome, name: string) {
    this.follow(0);
    batch(() => {
      state.panel.value = null;
      state.shelf.value = null;
      state.tour.value = false;
      state.sketch.value = { genome, name, picked: -1, past: [] };
    });
  }

  closeSketch() {
    state.sketch.value = null;
  }

  /** Where the model stands in the sketchbook: the middle of the free space. */
  get easel() {
    const [top, bottom, sides] = EASEL[state.layout.value];
    const safe = state.safeArea();
    const width = innerWidth - safe.left - safe.right;
    const height = innerHeight - safe.top - safe.bottom - top - bottom;
    return {
      scale: Math.min(width - sides, height) / 8.6,
      x: safe.left + width / 2,
      y: safe.top + top + height / 2,
    };
  }

  private drawSketch(dt: number, genome: Genome) {
    const { scale, x, y } = this.easel;
    this.painter.subject = 'model';
    this.model = new Snapshot(pack(this.core.pose(genome, this.time * 0.8)));
    this.painter.pose(this.model);
    const view = {
      x: (innerWidth / 2 - x) / scale,
      y: (y - innerHeight / 2) / scale,
      scale,
    };
    this.painter.draw(view, { time: this.time, dt, glide: 1, intro: 0.0062 }, this.effects);
    this.painter.subject = 'drop';
  }

  // ----------------------------------------------------------------------- the loop

  private loop(now: number) {
    const elapsed = (now - this.last) / 1000;
    this.last = now;
    this.adapt(elapsed);
    const dt = Math.min(0.1, elapsed);
    this.sim.setSpeed(state.paused.value || state.sketch.value ? 0 : state.speed.value);
    this.sim.advance(dt);
    this.picture(dt);
    // The canvas only holds a picture until the browser has shown it.
    for (const resolve of this.exposures.splice(0)) this.canvas.toBlob(resolve, 'image/png');
    if (this.time - this.lastSaved > SAVE_EVERY && !state.sketch.value) {
      this.thumbnail = snap(this.canvas);
      void this.save();
    }
    requestAnimationFrame((next) => this.loop(next));
  }

  /** Slow machines get a softer picture instead of a stuttering one. */
  private adapt(elapsed: number) {
    // Art pixels are so big that there are never too many of them.
    if (state.style.value === 'pixel') return;
    const most = this.canvas.width * this.canvas.height;
    this.sharpness.observe(elapsed, most);
    state.pixels.value = this.sharpness.settled;
    this.painter.quality = this.sharpness.quality(most);
  }

  private picture(dt: number) {
    this.time += dt;
    this.painter.style = state.style.value;
    if (state.sketch.value) {
      this.drawSketch(dt, state.sketch.value.genome);
      return;
    }
    if (this.snapshot) this.intro = Math.min(1, this.intro + dt / INTRO);
    if (this.intro > 0.6) state.begun.value = true;
    if (state.tour.value && this.snapshot && this.intro >= 1) this.guide(dt, this.snapshot);

    const row = this.rowOf(this.following);
    if (row >= 0) {
      const { x, y } = this.whereIs(row);
      this.camera.aim(x, y);
    } else if (this.following && state.gone.value) {
      this.director.lost();
    }
    this.camera.ease = state.tour.value ? 0.75 : 0.16;
    this.camera.update(dt);
    this.effects.update(this.time, this.circles(row));
    const view = { ...this.camera.centre, scale: this.camera.scale };
    // Slow at first, like water that has to find its way.
    const intro = 1 - (1 - this.intro) ** 2.2;
    const glide = Math.min(1, this.sim.progress);
    this.painter.draw(view, { time: this.time, dt, glide, intro }, this.effects);
  }

  /** Let the director choose what to look at. */
  private guide(dt: number, snapshot: Snapshot) {
    const rush = state.paused.value ? 1 : this.sim.measured;
    const shot = this.director.update(dt, this.time, snapshot, rush);
    if (shot) {
      this.follow(shot.id);
      this.camera.aim(shot.x, shot.y, shot.scale);
      state.caption.value = null;
    }
    const creature = state.watched.value;
    const species = creature && this.book.all.get(creature.species);
    if (!creature || !species) return;
    const text = mood(creature);
    if (state.caption.value?.text !== text) {
      state.caption.value = { text, species: species.id };
    }
  }

  private circles(row: number): Circle[] {
    const circles: Circle[] = [];
    const around = (r: number, strength: number) => {
      if (r < 0) return;
      const { x, y, reach } = this.whereIs(r);
      circles.push({ x, y, radius: reach * 1.35 + 0.9, strength });
    };
    if (state.selected.value) around(row, 0.85);
    const hovered = state.hovered.value;
    if (hovered && hovered !== this.following) around(this.rowOf(hovered), 0.5);
    const kind = state.highlighted.value;
    const s = this.snapshot;
    if (kind && s) {
      for (let r = 0; r < s.count && circles.length < 120; r++) {
        if (s.creatureBits[r * CREATURE_FLOATS + CREATURE.species] === kind) around(r, 0.8);
      }
    }
    return circles;
  }
}
