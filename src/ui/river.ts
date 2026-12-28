/** Paints the family river: one band of colour per species, as wide as it is common. */
import { dayOf } from '../game/chronicle';
import { type Band, bands, type River } from '../game/river';
import type { Species, SpeciesBook } from '../game/species';
import { css } from '../render/palette';
import { DAY_SECONDS } from '../sim/schema';

const INK = '#2a2340';
/** Room for the days below the river. */
const FOOT = 24;
/** Places along the river that are tried for a name. */
const SPOTS = 36;

export interface Painted {
  stack: Band[];
  /** Which species is at a point of the canvas, and how many there were. */
  at(x: number, y: number): { species: Species; count: number; time: number } | null;
}

export function paintRiver(
  canvas: HTMLCanvasElement,
  river: River,
  book: SpeciesBook,
  focus: number,
): Painted {
  const { moments } = river;
  const ratio = Math.min(2, devicePixelRatio || 1);
  const [width, full] = [canvas.clientWidth, canvas.clientHeight];
  const height = full - FOOT;
  if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio);
  if (canvas.height !== Math.round(full * ratio)) canvas.height = Math.round(full * ratio);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, full);
  if (moments.length < 2) return { stack: [], at: () => null };

  const stack = bands(moments, book);
  const start = moments[0]!.time;
  const span = Math.max(1, moments.at(-1)!.time - start);
  const x = (i: number) => ((moments[i]!.time - start) / span) * width;
  const y = (share: number) => 3 + share * (height - 6);

  const trace = (level: Float32Array, from: number, to: number) => {
    const step = from < to ? 1 : -1;
    for (let i = from; i !== to; i += step) {
      const [x0, y0] = [x(i), y(level[i]!)];
      const [x1, y1] = [x(i + step), y(level[i + step]!)];
      // Curves through the middles look like a brush, not like a chart.
      ctx.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
    }
    ctx.lineTo(x(to), y(level[to]!));
  };
  const last = moments.length - 1;
  /** The moment at or before a point of the canvas. */
  const before = (px: number) => {
    let [from, to] = [0, last - 1];
    while (from < to) {
      const middle = (from + to + 1) >> 1;
      if (x(middle) <= px) from = middle;
      else to = middle - 1;
    }
    return from;
  };
  const edge = (level: Float32Array, px: number) => {
    const i = before(px);
    const t = Math.min(1, Math.max(0, (px - x(i)) / Math.max(1e-6, x(i + 1) - x(i))));
    return y(level[i]! + (level[i + 1]! - level[i]!) * t);
  };
  for (const { species, low, high } of stack) {
    ctx.beginPath();
    ctx.moveTo(x(0), y(low[0]!));
    trace(low, 0, last);
    ctx.lineTo(x(last), y(high[last]!));
    trace(high, last, 0);
    ctx.closePath();
    const strength = focus && focus !== species.id ? 0.28 : 1;
    ctx.fillStyle = css(species.hue, 'base', 0.86 * strength);
    ctx.fill();
    // Paint gathers at the edges when it dries.
    ctx.save();
    ctx.clip();
    ctx.lineWidth = 5;
    ctx.strokeStyle = css(species.hue, 'deep', 0.22 * strength);
    ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = css(species.hue, 'deep', 0.6 * strength);
    ctx.stroke();
    ctx.restore();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const { species, low, high } of stack) {
    ctx.font = '100px Caprasimo, serif';
    const length = ctx.measureText(species.name).width / 100;
    // The largest name that fits into the band over its whole length.
    let best = { size: 0, cx: 0, cy: 0 };
    for (let i = 0; i <= SPOTS; i++) {
      for (let size = 19; size > Math.max(8.5, best.size); size -= 1.5) {
        const half = (length * size) / 2;
        const cx = half + 6 + ((width - 2 * half - 12) * i) / SPOTS;
        const along = [-1, -0.6, -0.2, 0.2, 0.6, 1].map((t) => cx + t * half);
        const top = Math.max(...along.map((px) => edge(low, px)));
        const bottom = Math.min(...along.map((px) => edge(high, px)));
        if (bottom - top < size * 1.15) continue;
        best = { size, cx, cy: (top + bottom) / 2 };
        break;
      }
    }
    if (!best.size) continue;
    ctx.font = `${best.size}px Caprasimo, serif`;
    ctx.fillStyle = css(species.hue, 'ink', focus && focus !== species.id ? 0.25 : 0.85);
    ctx.fillText(species.name, best.cx, best.cy + 1);
  }

  // The days along the shore.
  ctx.font = '500 12px "Bricolage Grotesque Variable", sans-serif';
  ctx.fillStyle = INK;
  ctx.globalAlpha = 0.6;
  const days = span / DAY_SECONDS;
  const every = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((n) => days / n <= 12) ?? 5000;
  for (
    let day = Math.ceil(start / DAY_SECONDS / every) * every;
    day * DAY_SECONDS < start + span;
    day += every
  ) {
    const at = ((day * DAY_SECONDS - start) / span) * width;
    if (at < 24 || at > width - 24) continue;
    ctx.fillText(`day ${dayOf(day * DAY_SECONDS)}`, at, full - 8);
  }
  ctx.globalAlpha = 1;

  return {
    stack,
    at(px, py) {
      const share = (py - 3) / (height - 6);
      const i = before(px);
      const band = stack.find((b) => b.low[i]! <= share && b.high[i]! > share);
      if (!band) return null;
      const count = Math.round(moments[i]!.counts.get(band.species.id) ?? 0);
      return { species: band.species, count, time: moments[i]!.time };
    },
  };
}
