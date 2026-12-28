/**
 * Writes the history of a drop as it happens. Most species come and go unnoticed;
 * only those that amount to something get into the book.
 */
import { DAY_SECONDS } from '../sim/schema';
import { article, plural } from './names';
import { whatChanged } from './parts';
import type { Species, SpeciesBook } from './species';

export type Topic = 'arrival' | 'split' | 'end' | 'record' | 'peril' | 'hand';

export interface Entry {
  id: number;
  /** Second of the drop's life. */
  time: number;
  topic: Topic;
  text: string;
  /** Whom it is about, or 0. */
  species: number;
}

/** A species is worth mentioning once it has this many members. */
const NOTABLE = 12;
/** An end is worth mentioning when there were this many of them once, or they lasted. */
const MISSED = 25;
const LONG_LIVED = 6 * DAY_SECONDS;
const MILESTONES = [100, 250, 500, 1000, 2000, 3000];
const MAX_ENTRIES = 400;

export function dayOf(time: number) {
  return Math.floor(time / DAY_SECONDS) + 1;
}

function span(seconds: number) {
  const days = seconds / DAY_SECONDS;
  if (days < 0.75) return 'less than a day';
  const n = Math.round(days);
  return n === 1 ? 'a day' : `${n} days`;
}

/** Everything the chronicle knows, in one piece, to be put away and brought back. */
export interface Memory {
  entries: Entry[];
  next: number;
  /** Species that got into the book and are still alive. */
  told: Set<number>;
  worried: Set<number>;
  leader: number;
  leaderSince: number;
  milestone: number;
}

const blank = (): Memory => ({
  entries: [],
  next: 1,
  told: new Set(),
  worried: new Set(),
  leader: 0,
  leaderSince: 0,
  milestone: 0,
});

export class Chronicle {
  memory = blank();

  get entries(): readonly Entry[] {
    return this.memory.entries;
  }

  clear() {
    this.memory = blank();
  }

  write(time: number, topic: Topic, text: string, species = 0) {
    const { entries } = this.memory;
    entries.push({ id: this.memory.next++, time, topic, text, species });
    if (entries.length > MAX_ENTRIES) entries.shift();
  }

  arrival(time: number, species: Species, count: number) {
    this.memory.told.add(species.id);
    const name = count === 1 ? species.name : plural(species.name);
    const text =
      count === 1 ? `${capital(article(name))} drifted in.` : `A family of ${name} drifted in.`;
    this.write(time, 'arrival', text, species.id);
  }

  /** The first line. Whoever is there from the beginning needs no introduction. */
  private open(time: number, book: SpeciesBook) {
    const n = book.living.length;
    for (const { id } of book.living) this.memory.told.add(id);
    const text = n
      ? `A drop lands on the paper, and ${n === 1 ? 'a single species' : `${n} species`} with it.`
      : 'A drop of clear water. Nobody lives in it yet.';
    this.write(time, 'record', text);
  }

  /** Compare the book with what has been told so far. */
  observe(time: number, book: SpeciesBook) {
    const { memory } = this;
    const { told, worried } = memory;
    if (memory.next === 1) this.open(time, book);
    for (const s of book.living) {
      if (s.count >= NOTABLE && !told.has(s.id)) {
        told.add(s.id);
        const parent = book.all.get(s.parent);
        const from = parent
          ? ` have split from the ${plural(parent.name)}. ${whatChanged(parent, s)}`
          : ' have appeared.';
        this.write(time, 'split', `The ${plural(s.name)}${from}`.trim(), s.id);
      }
      if (told.has(s.id) && s.peak >= 20 && s.count <= 2 && !worried.has(s.id)) {
        worried.add(s.id);
        const left = s.count === 1 ? `Only one ${s.name} is` : `Only two ${plural(s.name)} are`;
        this.write(time, 'peril', `${left} left.`, s.id);
      }
      // Recovered species may get into trouble again.
      if (s.count > 12) worried.delete(s.id);
    }
    for (const id of told) {
      const s = book.all.get(id);
      if (s && !s.extinct) continue;
      told.delete(id);
      worried.delete(id);
      if (!s || (s.peak < MISSED && s.seen - s.born < LONG_LIVED)) continue;
      const lasted = `They lasted ${span(s.seen - s.born)}`;
      const once = s.peak >= 2 * MISSED ? `, and there were ${s.peak} of them once` : '';
      this.write(time, 'end', `The last ${s.name} is gone. ${lasted}${once}.`, id);
    }

    const first = book.living[0];
    const old = book.all.get(memory.leader);
    if (first && first.id !== memory.leader) {
      const clear = !old || old.extinct || first.count > old.count * 1.25;
      if (clear && time - memory.leaderSince > 60 && first.count >= 15) {
        if (memory.leader) {
          this.write(time, 'record', `${plural(first.name)} are everywhere now.`, first.id);
        }
        memory.leader = first.id;
        memory.leaderSince = time;
      }
    }
    const total = book.living.reduce((sum, s) => sum + s.count, 0);
    const reached = MILESTONES.filter((m) => total >= m).pop() ?? 0;
    if (reached > memory.milestone) {
      memory.milestone = reached;
      if (reached >= 250) this.write(time, 'record', `The drop is home to ${reached} creatures.`);
    }
  }
}

function capital(text: string) {
  return text[0]!.toUpperCase() + text.slice(1);
}
