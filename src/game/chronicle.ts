/**
 * Writes the history of a drop as it happens. Most species come and go unnoticed;
 * only those that amount to something get into the book.
 */
import { DAY_SECONDS } from '../sim/schema';
import { article, plural } from './names';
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
const NOTABLE = 6;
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

export class Chronicle {
  entries: Entry[] = [];
  private told = new Set<number>();
  private worried = new Set<number>();
  private leader = 0;
  private leaderSince = 0;
  private milestone = 0;
  private next = 1;

  clear() {
    this.entries = [];
    this.told.clear();
    this.worried.clear();
    this.leader = 0;
    this.leaderSince = 0;
    this.milestone = 0;
  }

  /** After loading: do not announce those that are in the book already. */
  catchUp(book: SpeciesBook) {
    for (const { species } of this.entries) {
      if (species && !book.all.get(species)?.extinct) this.told.add(species);
    }
    this.next = (this.entries.at(-1)?.id ?? 0) + 1;
  }

  write(time: number, topic: Topic, text: string, species = 0) {
    this.entries.push({ id: this.next++, time, topic, text, species });
    if (this.entries.length > MAX_ENTRIES) this.entries.shift();
  }

  arrival(time: number, species: Species, count: number) {
    this.told.add(species.id);
    const name = count === 1 ? species.name : plural(species.name);
    const text =
      count === 1 ? `${capital(article(name))} drifted in.` : `A family of ${name} drifted in.`;
    this.write(time, 'arrival', text, species.id);
  }

  /** Compare the book with what has been told so far. */
  observe(time: number, book: SpeciesBook) {
    for (const s of book.living) {
      if (s.count >= NOTABLE && !this.told.has(s.id)) {
        this.told.add(s.id);
        const parent = book.all.get(s.parent);
        const from = parent ? ` have split from the ${plural(parent.name)}.` : ' have appeared.';
        this.write(time, 'split', `The ${plural(s.name)}${from}`, s.id);
      }
      if (this.told.has(s.id) && s.peak >= 20 && s.count <= 2 && !this.worried.has(s.id)) {
        this.worried.add(s.id);
        const left = s.count === 1 ? `Only one ${s.name} is` : `Only two ${plural(s.name)} are`;
        this.write(time, 'peril', `${left} left.`, s.id);
      }
      // Recovered species may get into trouble again.
      if (s.count > 12) this.worried.delete(s.id);
    }
    for (const id of this.told) {
      const s = book.all.get(id);
      if (s && !s.extinct) continue;
      this.told.delete(id);
      this.worried.delete(id);
      if (!s || s.peak < NOTABLE) continue;
      const lasted = span(s.seen - s.born);
      this.write(time, 'end', `The last ${s.name} is gone. They lasted ${lasted}.`, id);
    }

    const first = book.living[0];
    const old = book.all.get(this.leader);
    if (first && first.id !== this.leader) {
      const clear = !old || old.extinct || first.count > old.count * 1.25;
      if (clear && time - this.leaderSince > 60 && first.count >= 15) {
        if (this.leader) {
          this.write(time, 'record', `${plural(first.name)} are everywhere now.`, first.id);
        }
        this.leader = first.id;
        this.leaderSince = time;
      }
    }
    const total = book.living.reduce((sum, s) => sum + s.count, 0);
    const reached = MILESTONES.filter((m) => total >= m).pop() ?? 0;
    if (reached > this.milestone) {
      this.milestone = reached;
      if (reached >= 250) this.write(time, 'record', `The drop is home to ${reached} creatures.`);
    }
  }
}

function capital(text: string) {
  return text[0]!.toUpperCase() + text.slice(1);
}
