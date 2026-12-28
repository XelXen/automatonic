/**
 * A recipe is everything it takes to replay a drop: a seed and the level of every
 * ink. Written down, it only lists the inks that differ from their usual level, as in
 * `seed=42&jaw=80&night=100`, so that it can be read, edited and shared by hand.
 */
import { INKS, type InkKey } from '../sim/schema';

export interface Recipe {
  seed: number;
  inks: Partial<Record<InkKey, number>>;
}

export const INK_KEYS = INKS.map((ink) => ink.key);
export const USUAL = Float32Array.from(INKS, (ink) => ink.level);
const MAX_SEED = 999_999;

const percent = (level: number) => Math.round(level * 100);

export function levelsOf(inks: Recipe['inks']): Float32Array {
  return Float32Array.from(INKS, ({ key, level }) => inks[key] ?? level);
}

/** The inks that were changed, rounded to whole percents. */
export function inksOf(levels: ArrayLike<number>): Recipe['inks'] {
  const inks: Recipe['inks'] = {};
  INKS.forEach(({ key, level }, i) => {
    if (percent(levels[i]!) !== percent(level)) inks[key] = percent(levels[i]!) / 100;
  });
  return inks;
}

export function encode({ seed, inks }: Recipe): string {
  const changed = Object.entries(inks).map(([key, level]) => `${key}=${percent(level)}`);
  return [`seed=${seed}`, ...changed].join('&');
}

/** Reads what `encode` writes, and shrugs off whatever it does not understand. */
export function decode(text: string): Recipe | null {
  const params = new URLSearchParams(text.replace(/^#/, ''));
  if (!params.has('seed')) return null;
  const seed = Number.parseInt(params.get('seed')!, 10);
  if (!Number.isFinite(seed) || seed < 0) return null;
  const inks: Recipe['inks'] = {};
  for (const key of INK_KEYS) {
    const value = params.get(key);
    if (value === null || value.trim() === '' || !Number.isFinite(Number(value))) continue;
    inks[key] = Math.min(100, Math.max(0, Math.round(Number(value)))) / 100;
  }
  return { seed: seed % (MAX_SEED + 1), inks };
}

export function randomSeed() {
  return 1 + Math.floor(Math.random() * MAX_SEED);
}
