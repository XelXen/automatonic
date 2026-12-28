/** Everything known about the species of a drop, living and gone. */
import { DIETS, type DietName, PARTS, SPECIES_FLOATS, TICKS_PER_SECOND } from '../sim/schema';
import { type Looks, mix, nameSpecies } from './names';

export interface Species extends Looks {
  id: number;
  parent: number;
  name: string;
  /** The family name. */
  noun: string;
  accent: number;
  diet: DietName;
  count: number;
  peak: number;
  generation: number;
  kills: number;
  /** Second of the drop's life in which it was first seen, and last. */
  born: number;
  seen: number;
  extinct: boolean;
}

export class SpeciesBook {
  readonly all = new Map<number, Species>();
  /** The living, most common first. */
  living: Species[] = [];
  /** Names that the player came up with. */
  private given = new Map<number, string>();
  private seed = 0;

  clear(seed: number) {
    this.seed = seed;
    this.all.clear();
    this.given.clear();
    this.living = [];
  }

  /** Name a species, even if we have not met it yet. */
  christen(id: number, name: string) {
    this.given.set(id, name);
    const species = this.all.get(id);
    if (species) Object.assign(species, { name, noun: familyName(name) });
  }

  /** Take in a fresh table from the core. Returns the species that are new to us. */
  learn(table: Float32Array, now: number): Species[] {
    const bits = new Uint32Array(table.buffer, table.byteOffset, table.length);
    const taken = new Set(this.living.map((s) => s.name));
    const fresh: Species[] = [];
    const living: Species[] = [];
    for (let i = 0; i < table.length; i += SPECIES_FLOATS) {
      const id = bits[i]!;
      let species = this.all.get(id);
      if (!species) {
        species = this.introduce(id, bits[i + 1]!, table, i, taken, bits[i + 5]!);
        fresh.push(species);
      }
      species.count = table[i + 2]!;
      species.peak = table[i + 3]!;
      species.generation = table[i + 4]!;
      species.kills = table[i + 6]!;
      species.diet = DIETS[table[i + 7]!]!;
      species.hue = table[i + 8]!;
      species.accent = table[i + 9]!;
      species.pattern = table[i + 10]!;
      species.seen = now;
      living.push(species);
    }
    const alive = new Set(living);
    for (const species of this.living) {
      if (alive.has(species)) continue;
      species.extinct = true;
      species.count = 0;
    }
    this.living = living;
    this.forget();
    return fresh;
  }

  private introduce(
    id: number,
    parent: number,
    table: Float32Array,
    at: number,
    taken: Set<string>,
    bornTick: number,
  ): Species {
    const looks: Looks = {
      hue: table[at + 8]!,
      pattern: table[at + 10]!,
      diet: DIETS[table[at + 7]!]!,
      extents: table.slice(at + SPECIES_FLOATS - PARTS.length, at + SPECIES_FLOATS),
    };
    const from = this.all.get(parent);
    const relative = from ? { looks: from, noun: from.noun } : null;
    const given = this.given.get(id);
    const { name, noun } = given
      ? { name: given, noun: familyName(given) }
      : nameSpecies(mix(this.seed, id), looks, relative, taken);
    taken.add(name);
    const species: Species = {
      ...looks,
      id,
      parent,
      name,
      noun,
      accent: table[at + 9]!,
      count: 0,
      peak: 0,
      generation: 0,
      kills: 0,
      born: bornTick / TICKS_PER_SECOND,
      seen: 0,
      extinct: false,
    };
    this.all.set(id, species);
    return species;
  }

  /** Lineages that never came to anything would pile up by the thousands. */
  private forget() {
    if (this.all.size < 3000) return;
    const parents = new Set(this.living.map((s) => s.parent));
    for (const [id, s] of this.all) {
      if (s.extinct && s.peak < 8 && !parents.has(id)) this.all.delete(id);
    }
  }

  hueOf(id: number) {
    return this.all.get(id)?.hue ?? 0.6;
  }
}

/** What children inherit of a name: the last word of it. */
function familyName(name: string) {
  return name.trim().split(/\s+/).at(-1)!;
}
