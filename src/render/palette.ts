/**
 * Pigments. A creature's `hue` is not an angle on a colour wheel but a position on
 * this hand-picked ring of paints, so that whatever evolution comes up with, it
 * always looks good next to its neighbours.
 *
 * Mixing happens in OKLab, where halfway between two colours looks halfway.
 */

/** Positions and body colours around the ring. Founders aim for these positions. */
const RING: readonly (readonly [position: number, hex: string])[] = [
  [0.0, '#e4573d'], // vermilion
  [0.08, '#f07f62'], // coral
  [0.17, '#f7a865'], // apricot
  [0.25, '#f3c350'], // marigold
  [0.33, '#c0c75c'], // olive lime
  [0.42, '#79b56a'], // leaf green
  [0.5, '#3fa68c'], // viridian
  [0.58, '#46a5cc'], // cerulean
  [0.67, '#5277cd'], // ultramarine
  [0.75, '#8066c8'], // violet
  [0.83, '#c25fb4'], // magenta
  [0.92, '#e8658f'], // rose
];

export type Rgb = readonly [number, number, number];
type Lab = readonly [number, number, number];

export function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** The paper by day, in the evening and at night, as in paper.frag. */
export const PAPER = [
  [0.962, 0.928, 0.862],
  [0.69, 0.56, 0.64],
  [0.098, 0.106, 0.212],
] as const satisfies readonly Rgb[];

/** The picture gets darker towards its edges. This is how much of its light is left there. */
const EDGE = 0.935;

/** The colour of the paper when it is this dark, for whatever begins where the picture ends. */
export function paperAt(night: number): string {
  const [day, evening, dark] = PAPER;
  const fade = (from: number, to: number) => {
    const t = Math.min(1, Math.max(0, (night - from) / (to - from)));
    return t * t * (3 - 2 * t);
  };
  const [dusk, dawn] = [fade(0, 0.5), fade(0.42, 1)];
  const channels = day.map((c, i) => {
    const sheet = c + (evening[i]! - c) * dusk;
    const colour = sheet + (dark[i]! - sheet) * dawn;
    return Math.round(colour * EDGE * 255)
      .toString(16)
      .padStart(2, '0');
  });
  return `#${channels.join('')}`;
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => {
  const v = Math.min(1, Math.max(0, c));
  return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
};

function rgbToLab(rgb: Rgb): Lab {
  const [r, g, b] = rgb.map(toLinear) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function labToRgb([L, a, b]: Lab): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    toGamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    toGamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    toGamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

const mix = (a: Lab, b: Lab, t: number): Lab => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

const LAB = RING.map(([position, hex]) => [position, rgbToLab(hexToRgb(hex))] as const);

function body(hue: number): Lab {
  const h = hue - Math.floor(hue);
  const next = LAB.findIndex(([position]) => position > h);
  const b = next < 0 ? LAB[0]! : LAB[next]!;
  const a = next < 0 ? LAB[LAB.length - 1]! : LAB[next - 1]!;
  const span = (next < 0 ? 1 : b[0]) - a[0];
  return mix(a[1], b[1], (h - a[0]) / span);
}

export type Tone = 'light' | 'base' | 'deep' | 'ink';
export const TONES: readonly Tone[] = ['light', 'base', 'deep', 'ink'];

/** Painters shift the hue, not just the brightness: warm light, cool shadow. */
const TOWARDS: Record<Tone, (c: Lab) => Lab> = {
  light: (c) => mix([Math.min(0.95, c[0] + 0.15), c[1] * 0.82, c[2] * 0.9], [0.96, 0, 0.075], 0.24),
  base: (c) => c,
  deep: (c) => mix([c[0] * 0.7, c[1] * 1.02, c[2] * 0.98], [0.42, 0.045, -0.13], 0.27),
  ink: (c) => mix([0.27, c[1] * 0.45, c[2] * 0.35], [0.24, 0.03, -0.07], 0.45),
};

export function pigment(hue: number, tone: Tone = 'base'): Rgb {
  return labToRgb(TOWARDS[tone](body(hue)));
}

/** For style sheets and canvases. */
export function css(hue: number, tone: Tone = 'base', alpha = 1) {
  const [r, g, b] = pigment(hue, tone).map((c) => Math.round(c * 255));
  return alpha < 1 ? `rgb(${r} ${g} ${b} / ${alpha})` : `rgb(${r} ${g} ${b})`;
}

export const PIGMENT_STEPS = 256;

/** The whole ring as an image: one column per hue, one row per tone. */
export function pigmentTable() {
  const data = new Uint8Array(PIGMENT_STEPS * TONES.length * 4);
  TONES.forEach((tone, row) => {
    for (let i = 0; i < PIGMENT_STEPS; i++) {
      const rgb = pigment(i / PIGMENT_STEPS, tone);
      data.set([...rgb.map((c) => Math.round(c * 255)), 255], (row * PIGMENT_STEPS + i) * 4);
    }
  });
  return data;
}
