/** The few WebGL2 conveniences the painter needs, and nothing more. */

export type GL = WebGL2RenderingContext;
/** Values by name: numbers are floats, arrays are vectors. */
export type Uniforms = Record<string, number | readonly number[]>;

export class Program {
  readonly id: WebGLProgram;
  private readonly places = new Map<string, WebGLUniformLocation | null>();

  constructor(
    private readonly gl: GL,
    readonly name: string,
    vertex: string,
    fragment: string,
  ) {
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    this.id = program;
  }

  /** Throws with the compiler's words if the program is broken. */
  verify() {
    const { gl, id } = this;
    if (gl.getProgramParameter(id, gl.LINK_STATUS) || gl.isContextLost()) return;
    const shaders = gl.getAttachedShaders(id) ?? [];
    const logs = shaders.map((shader) => {
      const log = gl.getShaderInfoLog(shader)?.trim();
      if (!log) return '';
      const line = Number(/ERROR: \d+:(\d+)/.exec(log)?.[1] ?? 0);
      // Line numbers start over after the shared part.
      const own = gl.getShaderSource(shader)?.split('#line 1\n').pop() ?? '';
      const source = own.split('\n');
      return `${log}\n> ${source[line - 1] ?? ''}`;
    });
    throw new Error(`shader '${this.name}': ${gl.getProgramInfoLog(id)}\n${logs.join('\n')}`);
  }

  use() {
    this.gl.useProgram(this.id);
    return this;
  }

  private at(name: string) {
    let place = this.places.get(name);
    if (place === undefined) {
      place = this.gl.getUniformLocation(this.id, name);
      this.places.set(name, place);
    }
    return place;
  }

  set(values: Uniforms) {
    const { gl } = this;
    for (const name in values) {
      const place = this.at(name);
      if (place === null) continue;
      const v = values[name]!;
      if (typeof v === 'number') gl.uniform1f(place, v);
      else if (v.length === 2) gl.uniform2f(place, v[0]!, v[1]!);
      else if (v.length === 3) gl.uniform3f(place, v[0]!, v[1]!, v[2]!);
      else gl.uniform4f(place, v[0]!, v[1]!, v[2]!, v[3]!);
    }
    return this;
  }

  /** Bind textures to consecutive units. */
  textures(values: Record<string, WebGLTexture | null>) {
    const { gl } = this;
    let unit = 0;
    for (const name in values) {
      const place = this.at(name);
      if (place === null) continue;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, values[name]!);
      gl.uniform1i(place, unit++);
    }
    return this;
  }
}

export interface Format {
  internal: number;
  format: number;
  type: number;
}

interface Sampling {
  filter?: number;
  /** Filter for when the texture is drawn smaller than it is, if that differs. */
  shrink?: number;
  wrap?: number;
}

export function createTexture(
  gl: GL,
  { internal, format, type }: Format,
  width: number,
  height: number,
  { filter = gl.LINEAR, shrink = filter, wrap = gl.CLAMP_TO_EDGE }: Sampling = {},
  data: ArrayBufferView | null = null,
): WebGLTexture {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, width, height, 0, format, type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, shrink);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return texture;
}

/** A texture that can be drawn into. Reallocated when its size changes. */
export class Target {
  texture: WebGLTexture | null = null;
  readonly framebuffer: WebGLFramebuffer;
  width = 0;
  height = 0;

  constructor(
    private readonly gl: GL,
    private readonly format: Format,
    private readonly filter: number = gl.LINEAR,
  ) {
    this.framebuffer = gl.createFramebuffer();
  }

  resize(width: number, height: number) {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    if (w === this.width && h === this.height) return this;
    const { gl } = this;
    gl.deleteTexture(this.texture);
    this.texture = createTexture(gl, this.format, w, h, { filter: this.filter });
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    const { COLOR_ATTACHMENT0, TEXTURE_2D } = gl;
    gl.framebufferTexture2D(gl.FRAMEBUFFER, COLOR_ATTACHMENT0, TEXTURE_2D, this.texture, 0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.width = w;
    this.height = h;
    return this;
  }

  bind() {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.framebuffer);
    this.gl.viewport(0, 0, this.width, this.height);
  }
}

/** A data texture whose rows are refilled with every snapshot. */
export class Table {
  texture: WebGLTexture;
  private rows = 0;

  constructor(
    private readonly gl: GL,
    private readonly width: number,
  ) {
    this.texture = this.allocate(1);
  }

  private allocate(rows: number) {
    const { gl } = this;
    this.rows = rows;
    const format = { internal: gl.RGBA32F, format: gl.RGBA, type: gl.FLOAT };
    return createTexture(gl, format, this.width, rows, { filter: gl.NEAREST });
  }

  upload(data: Float32Array) {
    const { gl, width } = this;
    const rows = Math.ceil(data.length / 4 / width);
    if (rows === 0) return;
    if (rows > this.rows) {
      gl.deleteTexture(this.texture);
      this.texture = this.allocate(Math.ceil(rows * 1.5));
    }
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    const full = Math.floor(data.length / 4 / width);
    if (full > 0) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, full, gl.RGBA, gl.FLOAT, data);
    }
    // The last row is rarely full, and reading past the end of the data is an error.
    const rest = data.length / 4 - full * width;
    if (rest > 0) {
      const tail = data.subarray(full * width * 4);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, full, rest, 1, gl.RGBA, gl.FLOAT, tail);
    }
  }
}

/** A vertex buffer that grows to fit whatever is put into it. */
export class Stream {
  readonly buffer: WebGLBuffer;
  private capacity = 0;

  constructor(private readonly gl: GL) {
    this.buffer = gl.createBuffer();
  }

  upload(data: ArrayBufferView) {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    if (data.byteLength > this.capacity) {
      this.capacity = Math.ceil(data.byteLength * 1.5);
      gl.bufferData(gl.ARRAY_BUFFER, this.capacity, gl.DYNAMIC_DRAW);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
  }
}
