/**
 * One small repeating texture that everything hand-made about the picture is drawn
 * from. Red: soft clouds. Green: the height of the paper. Blue: brush streaks.
 * Alpha: the paper as light falls across its bumps.
 *
 * All of it is blurred white noise. Unlike the usual noise on a lattice, that has no
 * preferred direction, so nothing ever looks woven.
 */

export const NOISE_SIZE = 256;
const N = NOISE_SIZE;

function mulberry(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Average over `2 * r + 1` neighbours along one axis, wrapping around. */
function box(source: Float32Array, r: number, step: number, line: number) {
  const out = new Float32Array(source.length);
  for (let l = 0; l < N; l++) {
    const at = (i: number) => l * line + ((i + N) % N) * step;
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += source[at(i)]!;
    for (let i = 0; i < N; i++) {
      out[at(i)] = sum / (2 * r + 1);
      sum += source[at(i + r + 1)]! - source[at(i - r)]!;
    }
  }
  return out;
}

/** Three boxes in a row are as good as a Gaussian. */
function blur(source: Float32Array, rx: number, ry: number) {
  let out = source;
  for (let pass = 0; pass < 3; pass++) {
    if (rx > 0) out = box(out, rx, 1, N);
    if (ry > 0) out = box(out, ry, N, 1);
  }
  return out;
}

/** Shift and scale to mean 0 and spread 1. */
function normalise(field: Float32Array) {
  const mean = field.reduce((a, b) => a + b, 0) / field.length;
  const spread = Math.sqrt(field.reduce((a, b) => a + (b - mean) ** 2, 0) / field.length);
  return field.map((v) => (v - mean) / spread);
}

export function noiseTile() {
  const random = mulberry(20_177);
  const white = () => Float32Array.from({ length: N * N }, random);
  const layers = (list: readonly (readonly [weight: number, rx: number, ry: number])[]) => {
    const sum = new Float32Array(N * N);
    for (const [weight, rx, ry] of list) {
      const layer = normalise(blur(white(), rx, ry));
      for (let i = 0; i < sum.length; i++) sum[i] = sum[i]! + weight * layer[i]!;
    }
    return normalise(sum);
  };

  const clouds = layers([
    [1, 20, 20],
    [0.55, 9, 9],
    [0.32, 4, 4],
    [0.18, 2, 2],
    [0.08, 1, 1],
  ]); // prettier-ignore
  const paper = layers([
    [1, 2, 2],
    [0.65, 1, 1],
    [0.35, 5, 5],
  ]); // prettier-ignore
  const streaks = layers([
    [1, 14, 1],
    [0.6, 7, 0],
    [0.5, 20, 3],
  ]); // prettier-ignore
  const lit = new Float32Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const next = ((x + 1) % N) + ((y + N - 1) % N) * N;
      const before = ((x + N - 1) % N) + ((y + 1) % N) * N;
      lit[x + y * N] = paper[next]! - paper[before]!;
    }
  }

  const data = new Uint8Array(N * N * 4);
  [clouds, paper, streaks, normalise(lit)].forEach((channel, c) => {
    // Two and a half spreads fit between black and white.
    channel.forEach((v, i) => {
      data[i * 4 + c] = Math.max(0, Math.min(255, Math.round(127.5 + v * 51)));
    });
  });
  return data;
}
