/**
 * Paints the drop. Owns every WebGL resource and knows nothing about the game.
 *
 * A picture is made in this order: stains drift, shadows fall, water, plankton,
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
import { createTexture, type Format, type GL, Program, Stream, Table, Target } from './gl';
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

const STAIN_SIZE = 640;
const STAIN_FLOATS = 8;
/** CSS pixels per art pixel in the pixel look, before rounding to whole ones. */
const PIXEL_SIZE = 2.6;
const BLOOM_LEVELS = 4;

export class Painter {
  style: Style = 'painted';
  /** Share of the full resolution to render at; lowered on slow machines. */
  quality = 1;
  night = 0;

  private readonly gl: GL;
  private programs = {} as Record<ProgramName, Program>;
  private noise: WebGLTexture;
  private pigments: WebGLTexture;
  private fieldA: WebGLTexture;
  private fieldB: WebGLTexture;
  private splitA = new Float32Array(GRID * GRID * 4);
  private splitB = new Float32Array(GRID * GRID * 4);
  private creatures: Table;
  private cells: Table;
  private draws: Stream;
  private motes: Stream;
  private effects: Stream;
  private drops: Stream;
  private arrays = {} as Record<
    'none' | 'draw' | 'mote' | 'effect' | 'drop',
    WebGLVertexArrayObject
  >;
  private stains: [Target, Target];
  private shadows: Target;
  private scene: Target;
  private bloom: Target[];
  private counts = { draw: 0, motes: 0, rows: 0 };
  private world = { extent: 71, sunGain: 1, sunAt: [0, 0] as [number, number], cold: 0, dark: 0 };
  private ratio = 1;
  /** Screen pixels per pixel of the scene. */
  private zoom = 1;
  private hdr: Format;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) throw new Error('This browser cannot draw with WebGL 2.');
    this.gl = gl;
    const float =
      gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float');
    const plain: Format = { internal: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE };
    this.hdr = float ? { internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT } : plain;

    for (const name of PROGRAM_NAMES)
      this.programs[name] = new Program(gl, name, ...sourcesOf(name));
    // Compiling runs in parallel until somebody asks for the result.
    for (const name of PROGRAM_NAMES) this.programs[name].verify();

    const repeat = { shrink: gl.LINEAR_MIPMAP_LINEAR, wrap: gl.REPEAT };
    this.noise = createTexture(gl, plain, NOISE_SIZE, NOISE_SIZE, repeat, noiseTile());
    gl.generateMipmap(gl.TEXTURE_2D);
    this.pigments = createTexture(
      gl,
      plain,
      PIGMENT_STEPS,
      TONES.length,
      { wrap: gl.REPEAT },
      pigmentTable(),
    );
    // Half floats can be filtered everywhere, and are filled from plain floats.
    const field: Format = { internal: gl.RGBA16F, format: gl.RGBA, type: gl.FLOAT };
    this.fieldA = createTexture(gl, field, GRID, GRID);
    this.fieldB = createTexture(gl, field, GRID, GRID);

    // Widths are part of the lookup in the shaders.
    this.creatures = new Table(gl, 512);
    this.cells = new Table(gl, 1024);
    this.draws = new Stream(gl);
    this.motes = new Stream(gl);
    this.effects = new Stream(gl);
    this.drops = new Stream(gl);
    this.arrays.none = gl.createVertexArray();
    this.arrays.draw = this.layout(this.draws, (at) => {
      gl.vertexAttribIPointer(at, 1, gl.UNSIGNED_INT, 0, 0);
      return 1;
    });
    const pairOfVectors = (stride: number) => (at: number) => {
      gl.vertexAttribPointer(at, 4, gl.FLOAT, false, stride * 4, 0);
      gl.vertexAttribPointer(at + 1, 4, gl.FLOAT, false, stride * 4, 16);
      return 2;
    };
    this.arrays.mote = this.layout(this.motes, pairOfVectors(MOTE_FLOATS));
    this.arrays.effect = this.layout(this.effects, pairOfVectors(EFFECT_FLOATS));
    this.arrays.drop = this.layout(this.drops, pairOfVectors(STAIN_FLOATS));

    this.stains = [new Target(gl, this.hdr), new Target(gl, this.hdr)];
    this.shadows = new Target(gl, plain);
    this.scene = new Target(gl, this.hdr);
    this.bloom = Array.from({ length: BLOOM_LEVELS }, () => new Target(gl, this.hdr));
    for (const target of this.stains) target.resize(STAIN_SIZE, STAIN_SIZE);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
  }

  /** A vertex array whose attributes advance once per instance. */
  private layout(stream: Stream, describe: (at: number) => number) {
    const { gl } = this;
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, stream.buffer);
    const used = describe(0);
    for (let i = 0; i < used; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);
    return array;
  }

  resize(width: number, height: number, ratio: number) {
    this.ratio = ratio;
    const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
  }

  /** Forget the previous world. */
  clear() {
    const { gl } = this;
    gl.clearColor(0, 0, 0, 0);
    for (const target of this.stains) {
      target.bind();
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
  }

  /** Take over a new snapshot, `pace` simulated seconds after the previous one. */
  upload(snapshot: Snapshot, pace: number, effects: Effects) {
    const { gl } = this;
    const { header, fields } = snapshot;
    this.creatures.upload(snapshot.creatures);
    this.cells.upload(snapshot.cells);
    this.draws.upload(snapshot.draw);
    if (snapshot.moteCount > 0) this.motes.upload(snapshot.motes);
    this.counts = { draw: snapshot.draw.length, motes: snapshot.moteCount, rows: snapshot.count };

    for (let i = 0, a = 0; i < fields.length; i += FIELD_FLOATS, a += 4) {
      for (let k = 0; k < 4; k++) {
        this.splitA[a + k] = fields[i + k]!;
        this.splitB[a + k] = fields[i + 4 + k]!;
      }
    }
    for (const [texture, data] of [
      [this.fieldA, this.splitA],
      [this.fieldB, this.splitB],
    ] as const) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GRID, GRID, gl.RGBA, gl.FLOAT, data);
    }

    // The lattice holds light as leaves see it, noon to midnight. Paint needs the
    // pattern of light and the hour separately, because night has its own colours.
    const dark = header[HEADER.darkness]!;
    const sun = header[HEADER.sun]!;
    this.world = {
      extent: header[HEADER.extent]!,
      sunGain: Math.sqrt(Math.max(sun, 0)) / Math.max(sun * (1 - dark), 1e-3),
      sunAt: [header[HEADER.sunX]!, header[HEADER.sunY]!],
      cold: header[HEADER.cold]!,
      dark: Math.min(1, dark * 2.3),
    };
    this.stain(snapshot, pace, effects);
  }

  private common(px: number, moment?: Moment) {
    return {
      uTime: moment?.time ?? 0,
      uGlide: moment?.glide ?? 1,
      uExtent: this.world.extent,
      uPx: px,
      uNight: this.night,
      uSunGain: this.world.sunGain,
      uPixel: this.style === 'pixel' ? 1 : 0,
    };
  }

  private get shared() {
    return {
      uFieldA: this.fieldA,
      uFieldB: this.fieldB,
      uPigments: this.pigments,
      uNoise: this.noise,
    };
  }

  /** Let old stains drift, then add what has been left behind since. */
  private stain(snapshot: Snapshot, pace: number, effects: Effects) {
    const { gl } = this;
    const { creatures } = snapshot;
    const [from, to] = this.stains;
    const px = STAIN_SIZE / (2 * this.world.extent);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.arrays.none);
    to.bind();
    this.programs.stainMove
      .use()
      .set({ ...this.common(px), uStep: Math.min(pace, 1.5) })
      .textures({ ...this.shared, uStains: from.texture });
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const data = new Float32Array((snapshot.count + effects.blots.length) * STAIN_FLOATS);
    let at = 0;
    for (let i = 0; i < creatures.length; i += CREATURE_FLOATS) {
      const [x0, y0] = [creatures[i + CREATURE.x0]!, creatures[i + CREATURE.y0]!];
      const [x, y] = [creatures[i + CREATURE.x]!, creatures[i + CREATURE.y]!];
      const radius = creatures[i + CREATURE.reach]! * 1.25 + 0.7;
      // A long path spreads the same amount of paint more thinly.
      const thin = radius / (radius + Math.hypot(x - x0, y - y0));
      const amount = 0.085 * Math.min(pace, 1.5) * thin;
      data.set([x0, y0, x, y, creatures[i + CREATURE.hue]!, radius, amount, 0.5], at);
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
      this.programs.stainDrop.use().set(this.common(px)).textures(this.shared);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, at / STAIN_FLOATS);
    }
    this.stains = [to, from];
  }

  draw(view: View, moment: Moment, effects: Effects) {
    const { gl, counts } = this;
    // Nights fall smoothly even when a day takes two seconds.
    this.night += (this.world.dark - this.night) * (1 - Math.exp(-moment.dt / 0.7));

    const pixel = this.style === 'pixel';
    // Art pixels cover whole screen pixels, or they would come out in different sizes.
    this.zoom = pixel ? Math.max(2, Math.round(PIXEL_SIZE * this.ratio)) : 1 / this.quality;
    const { width, height } = this.canvas;
    this.scene.resize(Math.ceil(width / this.zoom), Math.ceil(height / this.zoom));
    const px = (view.scale * this.ratio) / this.zoom;
    // Art pixels stay put on the paper instead of shimmering as the camera glides.
    const snap = (v: number) => (pixel ? Math.round(v * px) / px : v);
    const camera = {
      uCentre: [snap(view.x), snap(view.y)] as const,
      uHalf: [this.scene.width / (2 * px), this.scene.height / (2 * px)] as const,
    };
    const common = { ...this.common(px, moment), ...camera };
    const tables = { uCreatures: this.creatures.texture, uCells: this.cells.texture };

    // Shadows
    this.shadows.resize(this.scene.width / 3, this.scene.height / 3);
    this.shadows.bind();
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MAX);
    gl.bindVertexArray(this.arrays.none);
    this.programs.shadow
      .use()
      .set(common)
      .textures({ ...this.shared, uCells: tables.uCells });
    if (counts.rows > 0) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, counts.rows * MAX_CELLS);
    gl.blendEquation(gl.FUNC_ADD);

    // Water
    this.scene.bind();
    gl.disable(gl.BLEND);
    this.programs.water
      .use()
      .set({ ...common, uSunAt: this.world.sunAt, uCold: this.world.cold, uIntro: moment.intro })
      .textures({
        ...this.shared,
        uStains: this.stains[0].texture,
        uShadows: this.shadows.texture,
      });
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Plankton, creatures, effects
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (counts.motes > 0) {
      gl.bindVertexArray(this.arrays.mote);
      this.programs.mote.use().set(common).textures(this.shared);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, counts.motes);
    }
    if (counts.draw > 0) {
      gl.bindVertexArray(this.arrays.draw);
      this.programs.creature
        .use()
        .set(common)
        .textures({ ...this.shared, ...tables });
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, counts.draw);
    }
    if (effects.count > 0) {
      this.effects.upload(effects.data.subarray(0, effects.count * EFFECT_FLOATS));
      gl.bindVertexArray(this.arrays.effect);
      this.programs.effect.use().set(common).textures(this.shared);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, effects.count);
    }

    this.glow();
    this.finish();
  }

  private glow() {
    const { gl, bloom } = this;
    const { bloom: program } = this.programs;
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.arrays.none);
    let source = this.scene;
    let [w, h] = [this.scene.width / 2, this.scene.height / 2];
    bloom.forEach((target, i) => {
      [w, h] = [w / 2, h / 2];
      target.resize(w, h);
      target.bind();
      const threshold = i === 0 ? 1.0 - 0.28 * this.night : 0;
      program.use().set({ uThreshold: threshold }).textures({ uImage: source.texture });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      source = target;
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = bloom.length - 2; i >= 0; i--) {
      bloom[i]!.bind();
      program
        .use()
        .set({ uThreshold: -1 })
        .textures({ uImage: bloom[i + 1]!.texture });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disable(gl.BLEND);
  }

  private finish() {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.programs.finish
      .use()
      .set({ ...this.common(1), uZoom: this.zoom })
      .textures({ uScene: this.scene.texture, uBloom: this.bloom[0]!.texture, uNoise: this.noise });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

// The shaders do arithmetic with these. If the core ever changes them, say so here
// instead of drawing nonsense.
if (CREATURE_FLOATS !== 32 || CELL_FLOATS !== 8 || MAX_CELLS !== 16 || DRAW_STRIDE !== 32) {
  throw new Error('creature.vert and shadow.vert must be adapted to the new snapshot layout');
}
