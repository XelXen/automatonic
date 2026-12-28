/** Creatures as the GPU sees them: two lookup tables and an order to paint in. */
import type { Snapshot } from '../sim/snapshot';
import { type GL, Stream, Table } from './gl';

/** A vertex array whose attributes advance once per instance. */
export function instanced(gl: GL, stream: Stream, describe: (at: number) => number) {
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

export class Figures {
  private readonly creatures: Table;
  private readonly cells: Table;
  private readonly order: Stream;
  readonly array: WebGLVertexArrayObject;
  /** How many creatures there are. */
  rows = 0;
  /** How many bodies and organs there are to paint. */
  count = 0;

  constructor(gl: GL) {
    // The shaders know these widths.
    this.creatures = new Table(gl, 512);
    this.cells = new Table(gl, 1024);
    this.order = new Stream(gl);
    this.array = instanced(gl, this.order, (at) => {
      gl.vertexAttribIPointer(at, 1, gl.UNSIGNED_INT, 0, 0);
      return 1;
    });
  }

  upload(snapshot: Snapshot) {
    this.creatures.upload(snapshot.creatures);
    this.cells.upload(snapshot.cells);
    if (snapshot.draw.length > 0) this.order.upload(snapshot.draw);
    this.rows = snapshot.count;
    this.count = snapshot.draw.length;
  }

  get textures() {
    return { uCreatures: this.creatures.texture, uCells: this.cells.texture };
  }
}
