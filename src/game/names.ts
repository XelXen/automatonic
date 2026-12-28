/**
 * Gives species names that say something about them. The noun tells what they live
 * on and stays in the family; the adjective tells what sets them apart.
 */
import { type DietName, PARTS, type PartName } from '../sim/schema';

export interface Looks {
  hue: number;
  pattern: number;
  diet: DietName;
  /** Size of each part, in the order of `PARTS`. */
  extents: ArrayLike<number>;
}

const HUES = [
  'Vermilion',
  'Coral',
  'Apricot',
  'Marigold',
  'Olive',
  'Fern',
  'Jade',
  'Cerulean',
  'Cobalt',
  'Violet',
  'Magenta',
  'Rosy',
];

const PART_WORDS: Partial<Record<PartName, readonly string[]>> = {
  jaw: ['Toothy', 'Snapping', 'Grinning', 'Fierce'],
  tail: ['Swift', 'Darting', 'Restless', 'Nimble'],
  fin: ['Frilled', 'Ruffled', 'Sailing', 'Feathery'],
  eye: ['Goggling', 'Watchful', 'Staring', 'Wide-eyed'],
  feeler: ['Whiskered', 'Curious', 'Fumbling', 'Ticklish'],
  pouch: ['Honeyed', 'Portly', 'Plump', 'Thrifty'],
  shell: ['Armoured', 'Plated', 'Stony', 'Helmeted'],
  thorn: ['Thorny', 'Prickly', 'Bristling', 'Barbed'],
  venom: ['Bitter', 'Dreaded', 'Poisonous', 'Sour'],
  lamp: ['Gleaming', 'Moonlit', 'Glowing', 'Beaming'],
  volt: ['Sparking', 'Crackling', 'Thundering', 'Static'],
  grip: ['Clinging', 'Grasping', 'Hooked', 'Stubborn'],
  root: ['Rooted', 'Tangled', 'Muddy', 'Shaggy'],
};

const PATTERN_WORDS = [
  [],
  ['Spotted', 'Dappled', 'Freckled', 'Speckled'],
  ['Striped', 'Banded', 'Tabby', 'Ringed'],
  ['Masked', 'Saddled', 'Painted', 'Two-toned'],
] as const;

const PLAIN = [
  'Common',
  'Gentle',
  'Quiet',
  'Humble',
  'Merry',
  'Sleepy',
  'Lesser',
  'Sly',
  'Royal',
  'Odd',
];

const NOUNS: Record<DietName, readonly string[]> = {
  light: [
    'Aster',
    'Bellflower',
    'Rosette',
    'Lily',
    'Sundrop',
    'Clover',
    'Daisy',
    'Pinwheel',
    'Primrose',
    'Starleaf',
  ],
  plankton: ['Sipper', 'Minnow', 'Whiffler', 'Gulper', 'Tadling', 'Bubbler', 'Sprat'],
  leaves: ['Nibbler', 'Cropper', 'Muncher', 'Browser', 'Pecker', 'Leafcutter'],
  flesh: ['Snapper', 'Gnasher', 'Nipper', 'Chomper', 'Stalker', 'Fangling'],
  carrion: ['Picker', 'Gleaner', 'Sexton', 'Tidier'],
  soil: ['Morel', 'Mudcap', 'Truffle', 'Rootling'],
  siphon: ['Clinger', 'Tagalong', 'Limpet', 'Suckerling'],
};

/** Bodies so distinctive that they override the diet. */
const SHAPES: readonly (readonly [PartName, number, readonly DietName[], readonly string[]])[] = [
  ['volt', 0.35, ['flesh', 'carrion'], ['Eel', 'Stormling', 'Sparkfish']],
  ['shell', 0.6, ['leaves', 'plankton', 'carrion'], ['Periwinkle', 'Whelk', 'Snailet', 'Conch']],
  ['thorn', 0.6, ['leaves', 'plankton', 'carrion'], ['Urchin', 'Burr', 'Teasel', 'Pincushion']],
  ['lamp', 0.35, ['plankton'], ['Lanternet', 'Glowworm', 'Beacon']],
];

/** A small, well-mixed hash, so that the same drop always has the same names. */
export function mix(...values: number[]) {
  let h = 0x811c9dc5;
  for (const v of values) {
    h = Math.imul(h ^ (v | 0), 0x01000193);
    h ^= h >>> 15;
    h = Math.imul(h, 0x2c1b3c6d);
  }
  h ^= h >>> 12;
  return h >>> 0;
}

const pick = <T>(list: readonly T[], h: number) => list[h % list.length]!;

function noun(looks: Looks, h: number) {
  for (const [part, least, diets, words] of SHAPES) {
    const extent = looks.extents[PARTS.findIndex((p) => p.name === part)]!;
    if (extent >= least && diets.includes(looks.diet)) return pick(words, h);
  }
  return pick(NOUNS[looks.diet], h);
}

/** Every adjective that fits, the most telling first. */
function adjectives(looks: Looks, parent: Looks | null, h: number) {
  const telling: { word: string; weight: number }[] = [];
  PARTS.forEach(({ name, typical }, i) => {
    const words = PART_WORDS[name];
    const extent = looks.extents[i]!;
    if (!words || extent <= 0) return;
    // What is new since the parent matters more than what there is a lot of.
    const news = parent ? (extent - parent.extents[i]!) / typical : 0;
    const habit = name === 'tail' || name === 'eye' ? 0.45 : 0;
    telling.push({
      word: pick(words, h >>> 3),
      weight: extent / typical / 3 + news * 2 - habit,
    });
  });
  const pattern = PATTERN_WORDS[Math.min(3, Math.floor(looks.pattern * 4))]!;
  if (pattern.length > 0) telling.push({ word: pick<string>(pattern, h >>> 5), weight: 0.55 });
  telling.push({ word: pick(HUES, Math.round(looks.hue * 12)), weight: 0.75 + (h % 7) / 10 });
  telling.sort((a, b) => b.weight - a.weight);
  const rest = PLAIN.map((_, i) => pick(PLAIN, (h >>> 7) + i));
  return [...telling.map((t) => t.word), ...rest];
}

export interface Relative {
  looks: Looks;
  noun: string;
}

/** `taken` holds the names of everybody alive; no two of them share one. */
export function nameSpecies(h: number, looks: Looks, parent: Relative | null, taken: Set<string>) {
  // Children keep the family name until they take up another trade.
  const family = parent && parent.looks.diet === looks.diet ? parent.noun : noun(looks, h);
  for (const adjective of adjectives(looks, parent?.looks ?? null, h)) {
    const name = `${adjective} ${family}`;
    if (!taken.has(name)) return { name, noun: family };
  }
  let n = 2;
  while (taken.has(`${family} ${n}`)) n++;
  return { name: `${family} ${n}`, noun: family };
}

/** "Clover" becomes "Clovers". */
export function plural(name: string) {
  if (/(s|x|ch|sh)$/.test(name)) return `${name}es`;
  if (/[^aeiou]y$/.test(name)) return `${name.slice(0, -1)}ies`;
  return `${name}s`;
}

export function article(name: string) {
  return /^[aeiou]/i.test(name) ? `an ${name}` : `a ${name}`;
}
