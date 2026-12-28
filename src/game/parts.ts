/** What the player gets to read and see about each body part. */
import { PARTS, type PartName } from '../sim/schema';
import type { Looks } from './names';

export interface PartFace {
  label: string;
  /** As it appears in a sentence: "They grew ...". */
  some: string;
  /** What it does, in one short sentence. */
  about: string;
  /** The two ends of its fine tuning, if that makes a difference. */
  tune?: readonly [low: string, high: string];
  /** Where it goes on a lone heart, for its picture. */
  angle: number;
  paired: boolean;
}

const FRONT = 0;
const BACK = Math.PI;

export const PART_FACES: Record<PartName, PartFace> = {
  heart: {
    label: 'Heart',
    some: 'a heart',
    about: 'Every body grows around one.',
    angle: 0,
    paired: false,
  },
  leaf: {
    label: 'Leaf',
    some: 'leaves',
    about: 'Turns light into food.',
    tune: ['for shade', 'for full sun'],
    angle: 1.15,
    paired: true,
  },
  mouth: {
    label: 'Mouth',
    some: 'a mouth',
    about: 'Sips plankton or nibbles leaves.',
    tune: ['sips plankton', 'nibbles leaves'],
    angle: FRONT,
    paired: false,
  },
  jaw: {
    label: 'Jaw',
    some: 'teeth',
    about: 'Bites other creatures.',
    tune: ['slices flesh', 'cracks shells'],
    angle: FRONT,
    paired: false,
  },
  tail: { label: 'Tail', some: 'a tail', about: 'Pushes forward.', angle: BACK, paired: false },
  fin: {
    label: 'Fin',
    some: 'fins',
    about: 'Steers, and makes swimming easy.',
    angle: 1.7,
    paired: true,
  },
  eye: {
    label: 'Eye',
    some: 'eyes',
    about: 'Sees food, danger and family.',
    tune: ['wide view', 'far view'],
    angle: 0.8,
    paired: true,
  },
  feeler: {
    label: 'Feeler',
    some: 'feelers',
    about: 'Smells things from far away.',
    tune: ['short', 'long'],
    angle: 0.6,
    paired: true,
  },
  pouch: {
    label: 'Pouch',
    some: 'a pouch',
    about: 'Stores food for bad times.',
    angle: BACK,
    paired: false,
  },
  shell: {
    label: 'Shell',
    some: 'a shell',
    about: 'Makes the body hard to bite.',
    angle: BACK,
    paired: false,
  },
  thorn: {
    label: 'Thorn',
    some: 'thorns',
    about: 'Hurts whoever bumps into it.',
    angle: 1.2,
    paired: true,
  },
  venom: {
    label: 'Venom',
    some: 'venom',
    about: 'Whoever takes a bite gets sick.',
    angle: 1.9,
    paired: true,
  },
  lamp: {
    label: 'Lamp',
    some: 'a lamp',
    about: 'Glows, and lures plankton.',
    angle: FRONT,
    paired: false,
  },
  volt: { label: 'Volt', some: 'volts', about: 'Stuns everybody nearby.', angle: 2, paired: true },
  grip: {
    label: 'Grip',
    some: 'a grip',
    about: 'Holds on to others and drinks.',
    angle: 0.5,
    paired: true,
  },
  root: {
    label: 'Root',
    some: 'roots',
    about: 'Holds on to the floor and feeds on mud.',
    angle: 1.6,
    paired: true,
  },
};

/** "a lamp", "a lamp and eyes", "a lamp, eyes and fins" */
function list(words: string[]) {
  return words.length < 2 ? words.join() : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}

/** What sets a species apart from the one it split from, in one sentence or none. */
export function whatChanged(from: Looks, to: Looks): string {
  const has = ({ extents }: Looks, i: number) => extents[i]! > 0;
  const faces = (changed: (i: number) => boolean) =>
    PARTS.map((p) => PART_FACES[p.name]).filter((_, i) => i > 0 && changed(i));
  const gained = faces((i) => has(to, i) && !has(from, i)).map((face) => face.some);
  const lost = faces((i) => has(from, i) && !has(to, i)).map((face) =>
    face.some.replace(/^a /, ''),
  );
  if (gained.length && lost.length) return `They traded their ${list(lost)} for ${list(gained)}.`;
  if (gained.length) return `They grew ${list(gained)}.`;
  if (lost.length) return `They lost their ${list(lost)}.`;
  const size = ({ extents }: Looks) => Array.from(extents).reduce((sum, e) => sum + e * e, 0);
  const growth = size(to) / Math.max(size(from), 1e-3);
  if (growth > 1.2) return 'They grew bigger.';
  if (growth < 0.83) return 'They grew smaller.';
  return '';
}
