/** Turns what the core knows about a creature into something a person can read. */
import {
  ACTIONS,
  type ActionName,
  DIETS,
  type DietName,
  GENE_FLOATS,
  GENOME_HEADER,
  MAX_GENES,
  PARTS,
  type PartName,
  SENSES,
  type SenseName,
  VITALS,
} from '../sim/schema';

export interface Creature {
  id: number;
  species: number;
  parent: number;
  generation: number;
  kids: number;
  kills: number;
  age: number;
  lifespan: number;
  energy: number;
  capacity: number;
  mass: number;
  poison: number;
  speed: number;
  diet: DietName;
  /** Energy from each kind of food, in the order of `DIETS`. */
  eaten: Float32Array;
  senses: Float32Array;
  acts: Float32Array;
  genome: Float32Array;
}

export const sense = (name: SenseName) => SENSES.indexOf(name);
export const action = (name: ActionName) => ACTIONS.indexOf(name);

/** Mirrors `World::inspect`. */
export function readCreature(row: Float32Array): Creature {
  const bits = new Uint32Array(row.buffer, row.byteOffset, 3);
  const diet = VITALS;
  const senses = diet + DIETS.length;
  const acts = senses + SENSES.length;
  const genome = acts + ACTIONS.length;
  return {
    id: bits[0]!,
    species: bits[1]!,
    parent: bits[2]!,
    generation: row[3]!,
    kids: row[4]!,
    kills: row[5]!,
    age: row[6]!,
    lifespan: row[7]!,
    energy: row[8]!,
    capacity: row[9]!,
    mass: row[10]!,
    poison: row[12]!,
    speed: row[14]!,
    diet: DIETS[row[15]!]!,
    eaten: row.subarray(diet, senses),
    senses: row.subarray(senses, acts),
    acts: row.subarray(acts, genome),
    genome: row.subarray(genome),
  };
}

/** Which parts a genome asks for. */
export function partsOf(genome: Float32Array): Set<PartName> {
  const parts = new Set<PartName>();
  for (let i = 0; i < Math.min(genome[0]!, MAX_GENES); i++) {
    parts.add(PARTS[genome[GENOME_HEADER + i * GENE_FLOATS]!]!.name);
  }
  return parts;
}

export const DIET_WORDS: Record<DietName, { does: string; are: string }> = {
  light: { does: 'Lives on light', are: 'plants' },
  plankton: { does: 'Sips plankton', are: 'sippers' },
  leaves: { does: 'Eats leaves', are: 'grazers' },
  flesh: { does: 'Hunts', are: 'hunters' },
  carrion: { does: 'Cleans up the dead', are: 'scavengers' },
  soil: { does: 'Feeds on the mud', are: 'fungi' },
  siphon: { does: 'Drinks from others', are: 'leeches' },
};

/** What it seems to be up to, in a few words. */
export function mood(c: Creature): string {
  const feel = (name: SenseName) => c.senses[sense(name)]!;
  const near = (a: SenseName, b: SenseName) => Math.hypot(feel(a), feel(b));
  const act = (name: ActionName) => c.acts[action(name)]!;
  const parts = partsOf(c.genome);
  const moves = parts.has('tail') || parts.has('fin');
  const fill = c.energy / Math.max(c.capacity, 0.1);

  if (feel('pain') > 0.35) return moves ? 'Hurt, and getting out of here' : 'Being eaten';
  if (c.poison > 0.4) return 'Feeling very sick';
  if (fill < 0.06) return 'Starving';
  if (moves && near('dangerAhead', 'dangerSide') > 0.3) return 'Keeping away from something scary';
  if (parts.has('jaw') && near('preyAhead', 'preySide') > 0.25) return 'On the hunt';
  if (moves && near('foodAhead', 'foodSide') > 0.3) return 'Heading for a snack';
  if (moves && near('smellMeatAhead', 'smellMeatSide') > 0.25) return 'Following its nose';
  if (feel('maturity') < 0.95) return 'Still growing up';
  if (fill > 0.6 && act('breed') > 0) return 'Well fed and ready for children';
  if (parts.has('leaf') && !moves) {
    return feel('light') > 0.35 ? 'Soaking up the light' : 'Waiting for the light';
  }
  if (fill < 0.2) return 'Looking for food';
  return moves ? 'Looking around' : 'Sitting still';
}

/** The few inborn habits that show the most. */
export function instincts(genome: Float32Array): string[] {
  const reflexes = GENOME_HEADER + MAX_GENES * GENE_FLOATS;
  const weight = (from: SenseName, to: ActionName) =>
    genome[reflexes + sense(from) * ACTIONS.length + action(to)]!;
  const parts = partsOf(genome);
  const moves = parts.has('tail') || parts.has('fin');
  const sees = parts.has('eye');
  const smells = parts.has('feeler');
  const habits: [strength: number, words: string][] = [];
  const say = (applies: boolean, value: number, more: string, less: string) => {
    if (applies && Math.abs(value) > 0.35) habits.push([Math.abs(value), value > 0 ? more : less]);
  };
  say(
    moves && sees && !parts.has('jaw'),
    weight('foodSide', 'turn') * 0.7,
    'steers for food',
    'swims past food',
  );
  say(
    sees && parts.has('jaw'),
    weight('preySide', 'turn'),
    'chases what it can swallow',
    'ignores its prey',
  );
  say(moves && sees, -weight('dangerSide', 'turn'), 'flees from bigger mouths', 'is far too brave');
  say(moves, weight('lightSide', 'turn') * 2, 'is drawn to the light', 'prefers the dark');
  say(
    moves && sees,
    weight('kinSide', 'turn') * 1.6,
    'keeps close to its family',
    'likes to be alone',
  );
  say(
    moves && smells,
    weight('smellMeatSide', 'turn') * 0.8,
    'follows the smell of meat',
    'cannot stand the smell of meat',
  );
  say(moves, (weight('always', 'swim') - 0.35) * 1.8, 'never sits still', 'takes it easy');
  say(
    parts.has('lamp'),
    weight('always', 'glow') * 0.6,
    'leaves its lamp on',
    'keeps its lamp dark',
  );
  habits.sort((a, b) => b[0] - a[0]);
  return habits.slice(0, 3).map(([, words]) => words);
}

/** What a friend would say about a drawing: what it will live on, and what is missing. */
export function prospects(genome: Float32Array): { food: string; advice: string } {
  const parts = partsOf(genome);
  const mouths: number[] = [];
  for (let i = 0; i < genome[0]!; i++) {
    const at = GENOME_HEADER + i * GENE_FLOATS;
    if (PARTS[genome[at]!]!.name === 'mouth') mouths.push(genome[at + 5]!);
  }
  const food = [
    parts.has('leaf') && 'light',
    mouths.some((tune) => tune < 0.5) && 'plankton',
    mouths.some((tune) => tune >= 0.5) && 'leaves',
    parts.has('jaw') && 'other creatures',
    parts.has('grip') && 'what others have eaten',
    parts.has('root') && 'mud',
  ].filter((f) => f !== false);

  const moves = parts.has('tail');
  const hunts = parts.has('jaw') || parts.has('grip') || parts.has('mouth');
  const senses = parts.has('eye') || parts.has('feeler');
  const advice = (() => {
    if (food.length === 0) return 'It has no way to eat. How about a leaf, or a mouth?';
    if (hunts && !moves && !parts.has('leaf')) return 'A tail would take it to its dinner.';
    if (moves && !senses) return 'It can swim, but it cannot see where. Eyes would help.';
    if (parts.has('jaw') && parts.has('leaf')) return 'A plant that bites. Why not?';
    if (parts.has('lamp') && parts.has('mouth')) return 'Plankton likes lamps. Clever.';
    if (genome[0]! > 9) return 'Big bodies are hungry bodies.';
    return 'This could work.';
  })();
  return { food: food.length > 0 ? `Will live on ${join(food)}.` : '', advice };
}

function join(words: string[]) {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}
