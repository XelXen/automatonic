/** What the player gets to read and see about each body part. */
import type { PartName } from '../sim/schema';

export interface PartFace {
  label: string;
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
  heart: { label: 'Heart', about: 'Every body grows around one.', angle: 0, paired: false },
  leaf: {
    label: 'Leaf',
    about: 'Turns light into food.',
    tune: ['for shade', 'for full sun'],
    angle: 1.15,
    paired: true,
  },
  mouth: {
    label: 'Mouth',
    about: 'Sips plankton or nibbles leaves.',
    tune: ['sips plankton', 'nibbles leaves'],
    angle: FRONT,
    paired: false,
  },
  jaw: {
    label: 'Jaw',
    about: 'Bites other creatures.',
    tune: ['slices flesh', 'cracks shells'],
    angle: FRONT,
    paired: false,
  },
  tail: { label: 'Tail', about: 'Pushes forward.', angle: BACK, paired: false },
  fin: { label: 'Fin', about: 'Steers, and makes swimming easy.', angle: 1.7, paired: true },
  eye: {
    label: 'Eye',
    about: 'Sees food, danger and family.',
    tune: ['wide view', 'far view'],
    angle: 0.8,
    paired: true,
  },
  feeler: {
    label: 'Feeler',
    about: 'Smells things from far away.',
    tune: ['short', 'long'],
    angle: 0.6,
    paired: true,
  },
  pouch: { label: 'Pouch', about: 'Stores food for bad times.', angle: BACK, paired: false },
  shell: { label: 'Shell', about: 'Makes the body hard to bite.', angle: BACK, paired: false },
  thorn: { label: 'Thorn', about: 'Hurts whoever bumps into it.', angle: 1.2, paired: true },
  venom: { label: 'Venom', about: 'Whoever takes a bite gets sick.', angle: 1.9, paired: true },
  lamp: { label: 'Lamp', about: 'Glows, and lures plankton.', angle: FRONT, paired: false },
  volt: { label: 'Volt', about: 'Stuns everybody nearby.', angle: 2, paired: true },
  grip: { label: 'Grip', about: 'Holds on to others and drinks.', angle: 0.5, paired: true },
  root: {
    label: 'Root',
    about: 'Holds on to the floor and feeds on mud.',
    angle: 1.6,
    paired: true,
  },
};
