/** Recipes to start from. Every one of them was tried out in the lab; see `docs/BALANCE.md`. */
import type { InkKey } from '../sim/schema';
import { INK_KEYS, type Recipe, randomSeed } from './recipe';

export interface Dish extends Recipe {
  name: string;
  line: string;
}

export const COOKBOOK: readonly Dish[] = [
  { name: 'First Drop', line: 'A bit of everything. Start here.', seed: 6, inks: {} },
  {
    name: 'The Meadow',
    line: 'Endless leaves, and somebody to nibble them.',
    seed: 1011,
    inks: {
      sun: 0.7,
      sunSize: 0.7,
      richness: 0.7,
      jaw: 0.1,
      night: 0.2,
      mouth: 0.75,
      grip: 0.1,
      root: 0.1,
    },
  },
  {
    name: 'Long Night',
    line: 'Whoever has a lamp has company.',
    seed: 23,
    inks: { night: 1, sun: 0.4, lamp: 0.95, eye: 0.7, plankton: 0.7, blooms: 0.7 },
  },
  {
    name: 'Teeth',
    line: 'Everybody is hungry for everybody.',
    seed: 2008,
    inks: { jaw: 1, eye: 0.8, tail: 0.75, flesh: 0.95, plankton: 0.8, shell: 0.15 },
  },
  {
    name: 'Armour Race',
    line: 'Stronger jaws, harder shells, longer thorns.',
    seed: 1031,
    inks: {
      jaw: 0.85,
      shell: 1,
      thorn: 0.9,
      venom: 0.6,
      mutation: 0.6,
      flesh: 0.8,
      plankton: 0.65,
    },
  },
  {
    name: 'Two Pools',
    line: 'The same beginning, twice. See who becomes whom.',
    seed: 1015,
    inks: { pools: 0.7, size: 0.45, mutation: 0.6, eddies: 0.15 },
  },
  {
    name: 'Whirlpool',
    line: 'Swim, or go round and round.',
    seed: 2019,
    inks: { swirl: 0.9, eddies: 0.5, fin: 0.8, grip: 0.7, root: 0.6 },
  },
  {
    name: 'Black Smokers',
    line: 'No sun at all. Life crowds around the hot springs.',
    seed: 42,
    inks: { sun: 0.06, night: 1, vents: 0.85, root: 0.9, lamp: 0.7, plankton: 0.7, warmth: 0.6 },
  },
  {
    name: 'Deep Winter',
    line: 'Fill your pouches while the light lasts.',
    seed: 27,
    inks: { winter: 0.85, pouch: 1, lifespan: 0.65, sun: 0.7 },
  },
  {
    name: 'Soup',
    line: 'Dinner floats by, wherever you are.',
    seed: 1005,
    inks: { plankton: 1, blooms: 0.1, leaf: 0.2, mouth: 0.9, thickness: 0.65, sun: 0.35 },
  },
  {
    name: 'Titans',
    line: 'Big, slow and very, very old.',
    seed: 1077,
    inks: {
      bulk: 0.95,
      complexity: 1,
      lifespan: 0.95,
      warmth: 0.25,
      size: 0.55,
      plankton: 0.95,
      grip: 0.1,
    },
  },
  {
    name: 'Thunderstorm',
    line: 'The water tingles. Keep your distance.',
    seed: 1013,
    inks: {
      volt: 1,
      eye: 0.7,
      chaos: 0.6,
      night: 0.7,
      tide: 0.5,
      eddies: 0.6,
      plankton: 0.7,
      flesh: 0.8,
    },
  },
  {
    name: 'Last Light',
    line: 'The sun goes out. Who will manage without it?',
    seed: 64,
    inks: { sun: 0.75, dusk: 0.55, root: 0.8, pouch: 0.7, plankton: 0.65, lamp: 0.6 },
  },
  {
    name: 'Odd Bodies',
    line: 'Nothing matches, and nobody minds.',
    seed: 99,
    inks: { symmetry: 0, mutation: 0.85, complexity: 0.9, strangers: 0.6 },
  },
  {
    name: 'Empty Water',
    line: 'Nobody lives here yet. Draw somebody!',
    seed: 1,
    inks: { strangers: 0, plankton: 0.65 },
    empty: true,
  },
];

/** Where the picture of a dish is. `npm run thumbs` paints it. */
export const pictureOf = (name: string) =>
  `recipes/${name.toLowerCase().replaceAll(' ', '-')}.webp`;

/** Somebody has to make a living somehow, and not everybody at once. */
export const BEARABLE: Partial<Record<InkKey, [least: number, most: number]>> = {
  size: [0.2, 0.65],
  island: [0, 0.7],
  sun: [0.45, 1],
  sunSize: [0.28, 0.62],
  winter: [0, 0.75],
  warmth: [0.15, 0.8],
  plankton: [0.45, 1],
  richness: [0.35, 1],
  leaf: [0.3, 1],
  mouth: [0.3, 1],
  complexity: [0.35, 1],
  lifespan: [0.15, 1],
  strangers: [0.25, 1],
  plague: [0, 0.8],
};

/** Something nobody has ever seen, with a fair chance that something survives in it. */
export function surprise(random = Math.random): Recipe {
  const inks: Recipe['inks'] = {};
  const changes = 6 + Math.floor(random() * 7);
  for (let i = 0; i < changes; i++) {
    const key = INK_KEYS[Math.floor(random() * INK_KEYS.length)]!;
    // Extremes are more fun than the middle.
    const level = random() < 0.5 ? random() ** 2 * 0.5 : 1 - random() ** 2 * 0.5;
    inks[key] = Math.round(level * 100) / 100;
  }
  for (const [key, [least, most]] of Object.entries(BEARABLE) as [InkKey, [number, number]][]) {
    const level = inks[key];
    if (level !== undefined) inks[key] = Math.min(most, Math.max(least, level));
  }
  return { seed: randomSeed(), inks };
}
