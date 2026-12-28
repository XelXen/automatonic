/**
 * Drops between visits. One is on the table. The last few that were left for another
 * one stand on the windowsill, so that curiosity never costs anybody the world they
 * have been growing.
 */
import type { Memory } from './chronicle';
import type { Moment } from './river';
import type { Species } from './species';
import { keep, lose, recall } from './storage';

/** As much as it takes to tell drops apart. */
export interface DropCard {
  /** When it began, which is different for every drop. */
  id: number;
  name: string;
  day: number;
  creatures: number;
  picture: Blob | null;
}

/** Changes whenever the shape of a saved drop does. */
export const FORMAT = 1;

export interface SavedDrop extends DropCard {
  format: number;
  /** The recipe, as it stands in the address bar. */
  recipe: string;
  /** The world itself, as the core wrote it down. */
  data: Uint8Array;
  species: Species[];
  chronicle: Memory;
  moments: Moment[];
  interval: number;
}

const TABLE = 'drop';
const SILL = 'left';
const ROOM = 5;

const place = (id: number) => `${SILL}:${id}`;
const card = ({ id, name, day, creatures, picture }: SavedDrop): DropCard => {
  return { id, name, day, creatures, picture };
};

export const keepOnTable = (drop: SavedDrop) => keep(TABLE, drop);
export const fromTable = () => recall<SavedDrop>(TABLE);
export const fromSill = (id: number) => recall<SavedDrop>(place(id));
export const onSill = async () => (await recall<DropCard[]>(SILL)) ?? [];

// One hand at a time, or two drops could end up in the same place.
let hand: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const done = hand.then(work);
  hand = done.catch(() => {});
  return done;
}

/** Put a drop on the windowsill. The one that has stood there longest makes room. */
export function putOnSill(drop: SavedDrop): Promise<DropCard[]> {
  return inTurn(async () => {
    const cards = [card(drop), ...(await onSill()).filter(({ id }) => id !== drop.id)];
    for (const { id } of cards.splice(ROOM)) await lose(place(id));
    await keep(place(drop.id), drop);
    await keep(SILL, cards);
    return cards;
  });
}

export function takeFromSill(id: number): Promise<DropCard[]> {
  return inTurn(async () => {
    const cards = (await onSill()).filter((other) => other.id !== id);
    await lose(place(id));
    await keep(SILL, cards);
    return cards;
  });
}

const PICTURE = { width: 320, height: 200 };

/** A small picture of whatever is on a canvas. It has to have been painted just now. */
export async function snap(canvas: HTMLCanvasElement): Promise<Blob | null> {
  const { width, height } = PICTURE;
  const small = new OffscreenCanvas(width, height);
  const context = small.getContext('2d');
  if (!context) return null;
  const scale = Math.max(width / canvas.width, height / canvas.height);
  const [w, h] = [canvas.width * scale, canvas.height * scale];
  context.imageSmoothingQuality = 'high';
  context.drawImage(canvas, (width - w) / 2, (height - h) / 2, w, h);
  return small.convertToBlob({ type: 'image/webp', quality: 0.86 });
}
