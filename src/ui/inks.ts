/**
 * How the inks are presented: which jar holds them, what they are called, and what
 * their levels feel like. The simulation decides what they do.
 */
import { PART_FACES } from '../game/parts';
import { type InkKey, PARTS, type PartName } from '../sim/schema';

export type JarName = 'sky' | 'water' | 'food' | 'bodies' | 'fate';

export interface JarFace {
  name: JarName;
  label: string;
  /** Colour of the ink inside, as a position on the pigment ring. */
  hue: number;
  about: string;
  inks: readonly InkKey[];
}

const PART_INKS = PARTS.slice(1).map((p) => p.name) as Exclude<PartName, 'heart'>[];

export const JARS: readonly JarFace[] = [
  {
    name: 'sky',
    label: 'Sky',
    hue: 0.235,
    about: 'Light, nights and winters.',
    inks: ['sun', 'sunSize', 'sunDrift', 'night', 'winter', 'canopy', 'dusk'],
  },
  {
    name: 'water',
    label: 'Water',
    hue: 0.585,
    about: 'The shape of the drop, and how it moves.',
    inks: ['size', 'pools', 'island', 'shore', 'swirl', 'tide', 'eddies', 'thickness', 'warmth'],
  },
  {
    name: 'food',
    label: 'Food',
    hue: 0.42,
    about: 'What there is to eat.',
    inks: ['richness', 'plankton', 'blooms', 'vents', 'carrion', 'flesh'],
  },
  {
    name: 'bodies',
    label: 'Bodies',
    hue: 0.03,
    about: 'How often each part turns up in newborns.',
    inks: PART_INKS,
  },
  {
    name: 'fate',
    label: 'Fate',
    hue: 0.76,
    about: 'Luck, love and the length of life.',
    inks: [
      'mutation',
      'complexity',
      'bulk',
      'symmetry',
      'lifespan',
      'instinct',
      'strangers',
      'plague',
      'romance',
      'chaos',
    ],
  },
];

export interface InkFace {
  label: string;
  /** From empty to full. The first and last are for the very ends only. */
  words: readonly [string, string, string, string, string];
}

const HOW_OFTEN: InkFace['words'] = ['never', 'rarely', 'sometimes', 'often', 'all the time'];

const PART_LABELS = Object.fromEntries(
  PART_INKS.map((part) => [part, { label: PART_FACES[part].label, words: HOW_OFTEN }]),
) as Record<(typeof PART_INKS)[number], InkFace>;

/** Every ink needs an entry; the compiler complains when one is missing. */
export const INK_FACES: Record<InkKey, InkFace> = {
  sun: { label: 'Sun', words: ['pitch dark', 'gloomy', 'mild', 'bright', 'blazing'] },
  sunSize: { label: 'Sunbeam', words: ['a pinprick', 'narrow', 'wide', 'very wide', 'everywhere'] },
  sunDrift: { label: 'Wander', words: ['stays put', 'ambles', 'strolls', 'hurries', 'races'] },
  night: { label: 'Night', words: ['never dark', 'dusky', 'dark', 'very dark', 'pitch black'] },
  winter: { label: 'Winter', words: ['none', 'mild', 'cold', 'harsh', 'merciless'] },
  canopy: { label: 'Dapples', words: ['even light', 'dappled', 'patchy', 'spotty', 'scattered'] },
  dusk: {
    label: 'Last light',
    words: ['lives on', 'fades slowly', 'fades', 'fades fast', 'nearly gone'],
  },

  size: { label: 'Size', words: ['a droplet', 'small', 'roomy', 'big', 'huge'] },
  pools: {
    label: 'Pools',
    words: ['one drop', 'waisted', 'pinched', 'two pools', 'barely joined'],
  },
  island: { label: 'Island', words: ['none', 'a sandbank', 'an island', 'a big island', 'a ring'] },
  shore: { label: 'Shore', words: ['perfectly round', 'gentle', 'ragged', 'wild', 'torn'] },
  swirl: { label: 'Whirl', words: ['still', 'slow', 'turning', 'spinning', 'a maelstrom'] },
  tide: { label: 'Tide', words: ['none', 'gentle', 'swaying', 'strong', 'stormy'] },
  eddies: { label: 'Eddies', words: ['none', 'a few', 'lively', 'restless', 'churning'] },
  thickness: { label: 'Syrup', words: ['thin', 'watery', 'thick', 'syrupy', 'like honey'] },
  warmth: { label: 'Warmth', words: ['icy', 'cool', 'pleasant', 'warm', 'hot'] },

  richness: { label: 'Nutrients', words: ['barren', 'poor', 'fair', 'rich', 'bursting'] },
  plankton: { label: 'Plankton', words: ['none', 'sparse', 'plenty', 'thick', 'soup'] },
  blooms: {
    label: 'Clouds',
    words: ['spread out', 'loose', 'in clouds', 'in swarms', 'in one place'],
  },
  vents: { label: 'Springs', words: ['none', 'a trickle', 'bubbling', 'strong', 'roaring'] },
  carrion: {
    label: 'Leftovers',
    words: ['vanish', 'spoil fast', 'keep a while', 'keep long', 'keep for ages'],
  },
  flesh: { label: 'Meat', words: ['worthless', 'thin', 'filling', 'rich', 'a feast'] },

  ...PART_LABELS,

  mutation: {
    label: 'Mutation',
    words: ['perfect copies', 'careful', 'sloppy', 'wild', 'anything goes'],
  },
  complexity: {
    label: 'Cells',
    words: ['two each', 'plain bodies', 'handsome', 'elaborate', 'sixteen each'],
  },
  bulk: { label: 'Body size', words: ['specks', 'small', 'normal', 'big', 'giants'] },
  symmetry: {
    label: 'Symmetry',
    words: ['lopsided', 'mostly lopsided', 'mixed', 'mostly even', 'mirrored'],
  },
  lifespan: { label: 'Lifespan', words: ['a blink', 'short', 'normal', 'long', 'ancient'] },
  instinct: { label: 'Instinct', words: ['born clueless', 'dim', 'fair', 'sharp', 'born wise'] },
  strangers: {
    label: 'Strangers',
    words: ['never', 'rarely', 'now and then', 'often', 'all the time'],
  },
  plague: { label: 'Plague', words: ['never', 'mild', 'now and then', 'fierce', 'merciless'] },
  romance: {
    label: 'Romance',
    words: ['one parent', 'flings', 'some couples', 'mostly couples', 'always two'],
  },
  chaos: {
    label: 'Chaos',
    words: ['peaceful', 'odd accidents', 'unlucky', 'disasters', 'doomsday'],
  },
};

export function wordFor(key: InkKey, level: number) {
  const { words } = INK_FACES[key];
  if (level <= 0) return words[0];
  if (level >= 1) return words[4];
  return words[1 + Math.min(2, Math.floor(level * 3))]!;
}
