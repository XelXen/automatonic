/**
 * Paints the drop. Owns every WebGL resource and knows nothing about the game.
 *
 * A picture is made in this order: stains drift, shadows fall, water, paper, plankton,
 * creatures, effects, glow, finish. Snapshots are uploaded once and then drawn as
 * often as the screen refreshes; the vertex shaders glide between the two moments
 * that every snapshot contains.
 */
import {
  CELL_FLOATS,
  CREATURE_FLOATS,
  DRAW_STRIDE,
  FIELD_FLOATS,
  GRID,
  MAX_CELLS,
  MOTE_FLOATS,
} from '../sim/schema';
import { CREATURE, HEADER, type Snapshot } from '../sim/snapshot';
import { EFFECT_FLOATS, type Effects } from './effects';
import { PART_REACH, partOf } from './extents';
import { Figures, instanced } from './figures';
import { createTexture, type Format, type GL, Program, Stream, Target, type Uniforms } from './gl';
import { NOISE_SIZE, noiseTile } from './noise';
import { PIGMENT_STEPS, pigmentTable, TONES } from './palette';
import { PROGRAM_NAMES, type ProgramName, sourcesOf } from './shaders';

export type Style = 'painted' | 'pixel';

export interface View {
  x: number;
  y: number;
  /** CSS pixels per world unit. */
  scale: number;
}

export interface Moment {
  /** Seconds of real time, for everything that idles. */
  time: number;
  /** Real seconds since the last picture. */
  dt: number;
  /** How far the picture is between the two moments of the snapshot. */
  glide: number;
  /** How far the drop has soaked into the paper, 0 to 1. */
  intro: number;
}

/** Where creatures are: the light and the currents around them. */
interface Place {
  fieldA: WebGLTexture;
  fieldB: WebGLTexture;
  /** Half the width of the fields in world units. */
  extent: number;
  sunGain: number;
  cold: number;
  /** How dark the hour is, 0 to 1. */
  dark: number;
}

const STAIN_SIZE = 640;
const STAIN_FLOATS = 8;
/** CSS pixels per art pixel in the pixel look, before rounding to whole ones. */
const PIXEL_SIZE = 2.6;
const BLOOM_LEVELS = 4;
/** Size of the wash compared to the scene. Nothing about it is sharp. */
const WASH_SIZE = 0.5;
/** The sketchbook is a sheet of paper this many world units across. */
const SHEET = 1000;

export class Painter {
  style: Style = 'painted';
  /** What to paint: the drop, or a model posing in the sketchbook. */
  subject: 'drop' | 'model' = 'drop';
  /** Share of the full resolution to paint at; see `sharpness.ts`. */
  quality = 1;

  private readonly gl: GL;
  private readonly programs = {} as Record<ProgramName, Program>;
  private readonly arrays: Record<'none' | 'mote' | 'effect' | 'drop', WebGLVertexArrayObject>;
  private readonly noise: WebGLTexture;
  private readonly pigments: WebGLTexture;
  private readonly blank: WebGLTexture;

  private readonly world: Place;
  private readonly inhabitants: Figures;
  /** Even light and still water, for portraits and the sketchbook. */
  private readonly studio: Place;
  private readonly model: Figures;
  private readonly sitter: Figures;

  private readonly motes: Stream;
  private readonly effects: Stream;
  private readonly drops: Stream;
  private moteCount = 0;

  private stains: [Target, Target];
  private readonly shadows: Target;
  private readonly wash: Target;
  private readonly scene: Target;
  private readonly bloom: Target[];
  private readonly easel: Target;

  private readonly splitA = new Float32Array(GRID * GRID * 4);
  private readonly splitB = new Float32Array(GRID * GRID * 4);
  /** How dark the picture is right now, 0 to 1. */
  night = 0;
  private ratio = 1;
  /** Screen pixels per pixel of the scene. */
  private zoom = 1;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('This browser cannot draw with WebGL 2.');
    this.gl = gl;
    const float =
      gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float');
    const plain: Format = { internal: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE };
    const half: Format = { internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT };
    const deep = float ? half : plain;

    for (const name of PROGRAM_NAMES) {
      this.programs[name] = new Program(gl, name, ...sourcesOf(name));
    }
    // Compiling runs in parallel until somebody asks for the result.
    for (const name of PROGRAM_NAMES) this.programs[name].verify();

    const repeat = { shrink: gl.LINEAR_MIPMAP_LINEAR, wrap: gl.REPEAT };
    this.noise = createTexture(gl, plain, NOISE_SIZE, NOISE_SIZE, repeat, noiseTile());
    gl.generateMipmap(gl.TEXTURE_2D);
    const ring = { wrap: gl.REPEAT };
    this.pigments = createTexture(gl, plain, PIGMENT_STEPS, TONES.length, ring, pigmentTable());
    this.blank = createTexture(gl, plain, 1, 1, {}, new Uint8Array(4));

    // Half floats can be filtered everywhere, and are filled from plain floats.
    const field: Format = { ...half, type: gl.FLOAT };
    this.world = {
      fieldA: createTexture(gl, field, GRID, GRID),
      fieldB: createTexture(gl, field, GRID, GRID),
      extent: 71,
      sunGain: 1,
      cold: 0,
      dark: 0,
    };
    this.studio = {
      fieldA: createTexture(gl, field, 1, 1, {}, new Float32Array([-SHEET, 0.9, 0, 0])),
      fieldB: createTexture(gl, field, 1, 1, {}, new Float32Array(4)),
      extent: SHEET,
      sunGain: 1,
      cold: 0,
      dark: 0,
    };
    this.inhabitants = new Figures(gl);
    this.model = new Figures(gl);
    this.sitter = new Figures(gl);

    this.motes = new Stream(gl);
    this.effects = new Stream(gl);
    this.drops = new Stream(gl);
    const pairOfVectors = (stride: number) => (at: number) => {
      gl.vertexAttribPointer(at, 4, gl.FLOAT, false, stride * 4, 0);
      gl.vertexAttribPointer(at + 1, 4, gl.FLOAT, false, stride * 4, 16);
      return 2;
    };
    this.arrays = {
      none: gl.createVertexArray(),
      mote: instanced(gl, this.motes, pairOfVectors(MOTE_FLOATS)),
      effect: instanced(gl, this.effects, pairOfVectors(EFFECT_FLOATS)),
      drop: instanced(gl, this.drops, pairOfVectors(STAIN_FLOATS)),
    };

    this.stains = [new Target(gl, deep), new Target(gl, deep)];
    for (const target of this.stains) target.resize(STAIN_SIZE, STAIN_SIZE);
    this.shadows = new Target(gl, plain);
    this.wash = new Target(gl, deep);
    this.scene = new Target(gl, deep);
    this.bloom = Array.from({ length: BLOOM_LEVELS }, () => new Target(gl, deep));
    this.easel = new Target(gl, plain);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
  }

  resize(width: number, height: number, ratio: number) {
    this.ratio = ratio;
    const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
  }

  /** Forget the previous world. */
  clear() {
    for (const target of this.stains) this.wipe(target);
  }

  private wipe(target: Target) {
    target.bind();
    this.gl.clearColor(0, 0, 0, 0);
    this.gl.clear(this.gl.COLOR_BUFFER_BIT);
  }

  /** Cover the whole target with the current program. */
  private cover() {
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
  }

  /** Draw a quad for every instance with the current program. */
  private quads(count: number) {
    if (count > 0) this.gl.drawArraysInstanced(this.gl.TRIANGLE_STRIP, 0, 4, count);
  }

  /** Uniforms that every program knows. */
  private common(place: Place, px: number, moment: Partial<Moment> = {}): Uniforms {
    return {
      uTime: moment.time ?? 0,
      uGlide: moment.glide ?? 1,
      uExtent: place.extent,
      uPx: px,
      uNight: place === this.world ? this.night : 0,
      uSunGain: place.sunGain,
      uPixel: this.style === 'pixel' ? 1 : 0,
      uIntro: moment.intro ?? 1,
    };
  }

  /** Textures that every program knows. */
  private shared({ fieldA, fieldB }: Place) {
    return { uFieldA: fieldA, uFieldB: fieldB, uPigments: this.pigments, uNoise: this.noise };
  }

  // ------------------------------------------------------------ taking in snapshots

  /** Take over a new snapshot, `pace` simulated seconds after the previous one. */
  upload(snapshot: Snapshot, pace: number, effects: Effects) {
    const { gl, world } = this;
    const { header, fields } = snapshot;
    this.inhabitants.upload(snapshot);
    if (snapshot.moteCount > 0) this.motes.upload(snapshot.motes);
    this.moteCount = snapshot.moteCount;

    for (let i = 0, a = 0; i < fields.length; i += FIELD_FLOATS, a += 4) {
      for (let k = 0; k < 4; k++) {
        this.splitA[a + k] = fields[i + k]!;
        this.splitB[a + k] = fields[i + 4 + k]!;
      }
    }
    for (const [texture, data] of [
      [world.fieldA, this.splitA],
      [world.fieldB, this.splitB],
    ] as const) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GRID, GRID, gl.RGBA, gl.FLOAT, data);
    }

    // The lattice holds light as leaves see it, noon to midnight. Paint needs the
    // pattern of light and the hour separately, because night has its own colours.
    const dark = header[HEADER.darkness]!;
    const sun = Math.max(header[HEADER.sun]!, 0);
    world.extent = header[HEADER.extent]!;
    world.sunGain = Math.sqrt(sun) / Math.max(sun * (1 - dark), 1e-3);
    world.cold = header[HEADER.cold]!;
    world.dark = Math.min(1, dark * 2.3);
    this.stain(snapshot, Math.min(pace, 1.5), effects);
  }

  /** Let old stains drift, then add what has been left behind since. */
  private stain(snapshot: Snapshot, pace: number, effects: Effects) {
    const { gl, world } = this;
    const { creatures } = snapshot;
    const [from, to] = this.stains;
    const common = this.common(world, STAIN_SIZE / (2 * world.extent));
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.arrays.none);
    to.bind();
    this.programs.stainMove.use();
    this.programs.stainMove.set({ ...common, uStep: pace });
    this.programs.stainMove.textures({ ...this.shared(world), uStains: from.texture });
    this.cover();

    const data = new Float32Array((snapshot.count + effects.blots.length) * STAIN_FLOATS);
    let at = 0;
    for (let i = 0; i < creatures.length; i += CREATURE_FLOATS) {
      const [x0, y0] = [creatures[i + CREATURE.x0]!, creatures[i + CREATURE.y0]!];
      const [x, y] = [creatures[i + CREATURE.x]!, creatures[i + CREATURE.y]!];
      const radius = creatures[i + CREATURE.reach]! * 1.25 + 0.7;
      // A long path spreads the same amount of paint more thinly.
      const thin = radius / (radius + Math.hypot(x - x0, y - y0));
      data.set([x0, y0, x, y, creatures[i + CREATURE.hue]!, radius, 0.085 * pace * thin, 0.5], at);
      at += STAIN_FLOATS;
    }
    for (const [x, y, hue, radius, amount] of effects.blots) {
      data.set([x, y, x, y, hue, radius, amount, 1.5], at);
      at += STAIN_FLOATS;
    }
    effects.blots = [];
    if (at > 0) {
      this.drops.upload(data);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindVertexArray(this.arrays.drop);
      this.programs.stainDrop.use().set(common).textures(this.shared(world));
      this.quads(at / STAIN_FLOATS);
    }
    this.stains = [to, from];
  }

  /** Put a model into the sketchbook. */
  pose(model: Snapshot) {
    this.model.upload(model);
  }

  // ------------------------------------------------------------- painting a picture

  draw(view: View, moment: Moment, effects: Effects) {
    const { gl, canvas } = this;
    const sketching = this.subject === 'model';
    const [place, figures] = sketching ? [this.studio, this.model] : [this.world, this.inhabitants];
    // Nights fall smoothly even when a day takes two seconds.
    this.night += (place.dark - this.night) * (1 - Math.exp(-moment.dt / 0.7));

    // Art pixels cover whole screen pixels, or they would come out in different sizes.
    const pixel = this.style === 'pixel';
    this.zoom = pixel ? Math.max(2, Math.round(PIXEL_SIZE * this.ratio)) : 1 / this.quality;
    this.scene.resize(Math.ceil(canvas.width / this.zoom), Math.ceil(canvas.height / this.zoom));
    const px = (view.scale * this.ratio) / this.zoom;
    // They also stay put on the paper instead of shimmering as the camera glides.
    const snap = (v: number) => (pixel ? Math.round(v * px) / px : v);
    const common: Uniforms = {
      ...this.common(place, px, moment),
      uNight: this.night,
      uCentre: [snap(view.x), snap(view.y)],
      uHalf: [this.scene.width / (2 * px), this.scene.height / (2 * px)],
    };
    const shared = this.shared(place);

    this.shadows.resize(this.scene.width / 3, this.scene.height / 3);
    this.wipe(this.shadows);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MAX);
    gl.bindVertexArray(this.arrays.none);
    this.programs.shadow.use().set(common);
    this.programs.shadow.textures({ ...shared, uCells: figures.textures.uCells });
    this.quads(figures.rows * MAX_CELLS);
    gl.blendEquation(gl.FUNC_ADD);

    const stains = sketching ? this.blank : this.stains[0].texture;
    const small = pixel ? 1 : WASH_SIZE;
    this.wash.resize(this.scene.width * small, this.scene.height * small);
    this.wash.bind();
    gl.disable(gl.BLEND);
    this.programs.water.use().set({ ...common, uPx: px * small, uCold: place.cold });
    this.programs.water.textures({ ...shared, uStains: stains, uShadows: this.shadows.texture });
    this.cover();
    this.scene.bind();
    this.programs.paper.use().set(common);
    this.programs.paper.textures({ ...shared, uWash: this.wash.texture, uStains: stains });
    this.cover();

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (!sketching) {
      gl.bindVertexArray(this.arrays.mote);
      this.programs.mote.use().set(common).textures(shared);
      this.quads(this.moteCount);
    }
    this.paintFigures(figures, place, common);
    if (!sketching && effects.count > 0) {
      this.effects.upload(effects.data.subarray(0, effects.count * EFFECT_FLOATS));
      gl.bindVertexArray(this.arrays.effect);
      this.programs.effect.use().set(common).textures(shared);
      this.quads(effects.count);
    }

    this.glow();
    this.finish(common);
  }

  private paintFigures(figures: Figures, place: Place, uniforms: Uniforms) {
    const { gl } = this;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(figures.array);
    this.programs.creature.use().set(uniforms);
    this.programs.creature.textures({ ...this.shared(place), ...figures.textures });
    this.quads(figures.count);
  }

  /** Shrink the bright parts of the scene step by step, then grow them back softly. */
  private glow() {
    const { gl, bloom } = this;
    const program = this.programs.bloom.use();
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.arrays.none);
    let source = this.scene;
    let [w, h] = [this.scene.width / 2, this.scene.height / 2];
    bloom.forEach((target, i) => {
      [w, h] = [w / 2, h / 2];
      target.resize(w, h);
      target.bind();
      program.set({ uThreshold: i === 0 ? 1.0 - 0.28 * this.night : 0 });
      program.textures({ uImage: source.texture });
      this.cover();
      source = target;
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    program.set({ uThreshold: -1 });
    for (let i = bloom.length - 2; i >= 0; i--) {
      bloom[i]!.bind();
      program.textures({ uImage: bloom[i + 1]!.texture });
      this.cover();
    }
    gl.disable(gl.BLEND);
  }

  private finish(common: Uniforms) {
    const { gl, canvas } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    this.programs.finish.use().set({ ...common, uZoom: this.zoom });
    this.programs.finish.textures({
      uScene: this.scene.texture,
      uBloom: this.bloom[0]!.texture,
      uNoise: this.noise,
    });
    this.cover();
  }

  // -------------------------------------------------------------------- portraits

  /** Paint a posing creature on a transparent background, `size` pixels square. */
  async portrait(model: Snapshot, size: number): Promise<ImageData> {
    const { gl } = this;
    this.sitter.upload(model);
    const { x, y, half } = frame(model);
    this.easel.resize(size, size);
    this.wipe(this.easel);
    this.paintFigures(this.sitter, this.studio, {
      ...this.common(this.studio, size / (2 * half), { time: 1.3 }),
      uCentre: [x, y],
      uHalf: [half, half],
      uPixel: 0,
    });

    // Reading back right away would make the page wait for the GPU.
    const parcel = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, parcel);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, size * size * 4, gl.STREAM_READ);
    gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!;
    gl.flush();
    while (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) {
      await new Promise((resolve) => setTimeout(resolve, 4));
    }
    gl.deleteSync(fence);
    const raw = new Uint8Array(size * size * 4);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, parcel);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, raw);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.deleteBuffer(parcel);
    return upright(raw, size);
  }
}

/** The smallest square around the first creature of a snapshot, organs included. */
export function frame({ cells }: Snapshot) {
  const [low, high] = [
    [0, 0],
    [0, 0],
  ];
  for (let i = 0; i < MAX_CELLS * CELL_FLOATS; i += CELL_FLOATS) {
    const reach = cells[i + 4]! * PART_REACH[partOf(cells[i + 5]!)]!;
    if (reach === 0) continue;
    for (const axis of [0, 1]) {
      low[axis] = Math.min(low[axis]!, cells[i + 2 + axis]! - reach);
      high[axis] = Math.max(high[axis]!, cells[i + 2 + axis]! + reach);
    }
  }
  const half = Math.max(high[0]! - low[0]!, high[1]! - low[1]!) / 2 + 0.1;
  return { x: (low[0]! + high[0]!) / 2, y: (low[1]! + high[1]!) / 2, half };
}

/** Turn what the GPU returns into an ordinary picture: top row first, plain alpha. */
function upright(raw: Uint8Array, size: number) {
  const image = new ImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const from = ((size - 1 - y) * size + x) * 4;
      const to = (y * size + x) * 4;
      const alpha = raw[from + 3]!;
      for (let k = 0; k < 3; k++) image.data[to + k] = alpha ? (raw[from + k]! * 255) / alpha : 0;
      image.data[to + 3] = alpha;
    }
  }
  return image;
}

// The shaders do arithmetic with these. If the core ever changes them, say so here
// instead of drawing nonsense.
if (CREATURE_FLOATS !== 32 || CELL_FLOATS !== 8 || MAX_CELLS !== 16 || DRAW_STRIDE !== 32) {
  throw new Error('creature.vert and shadow.vert must be adapted to the new snapshot layout');
}
