/** The music has rules, and the rules make sure that it sounds good. */
import { expect, test } from 'vitest';
import {
  chordAt,
  compose,
  inScale,
  noteOf,
  type Singer,
  STEPS,
  scaleNote,
  songOf,
  tonicOf,
} from '../src/audio/score';
import { DIETS } from '../src/sim/schema';

const singer = (id: number, hue: number, count: number, diet = DIETS[0]!): Singer => {
  return { id, hue, count, diet };
};
const always = () => 0;
const never = () => 0.9999;

test('the scale climbs through its five notes', () => {
  expect([0, 1, 2, 3, 4, 5].map((n) => scaleNote(62, n))).toEqual([62, 64, 66, 69, 71, 74]);
  expect(scaleNote(63, 0)).toBe(64);
});

test('whoever sings, whatever the colour, stays in the scale', () => {
  for (const diet of DIETS) {
    for (let hue = 0; hue < 1; hue += 0.01) {
      const { pitch } = noteOf({ hue, diet }, 1);
      expect(inScale(pitch), `${diet} at ${hue}`).toBe(true);
      expect(pitch).toBeGreaterThan(40);
      expect(pitch).toBeLessThan(92);
    }
  }
});

test('chords only use notes that no melody can rub against', () => {
  for (const night of [0, 1]) {
    for (let bar = 0; bar < 64; bar++) {
      for (const voice of chordAt(bar, night).voices) expect(inScale(voice)).toBe(true);
    }
  }
});

test('the most common species has the first beat of every bar', () => {
  const singers = [singer(1, 0.1, 90), singer(2, 0.5, 40), singer(3, 0.9, 5)];
  expect(compose([], 1, always)).toEqual(Array(STEPS).fill(null));
  for (const random of [always, never]) {
    expect(compose(singers, 0.5, random)[0]).toEqual(noteOf(singers[0]!, 1));
  }
  expect(compose(singers, 0, always)).toEqual(Array(STEPS).fill(null));
  const full = compose(singers, 1, always);
  expect(full.filter(Boolean)).toHaveLength(3);
  // The second most common answers in the middle of the bar, and not as loud.
  expect(full[4]!.loud).toBeLessThan(full[0]!.loud);
});

test('a species has a song of its own, and keeps it', () => {
  const song = songOf(singer(7, 0.3, 10), 4);
  expect(songOf(singer(7, 0.3, 99), 4)).toEqual(song);
  expect(song.length).toBeGreaterThanOrEqual(4);
  expect(song.at(-1)!.pitch).toBe(song[0]!.pitch);
  const songs = new Set(
    Array.from({ length: 40 }, (_, id) =>
      songOf(singer(id, 0.3, 10), 4)
        .map((n) => n.pitch)
        .join(),
    ),
  );
  expect(songs.size).toBeGreaterThan(25);
  for (const { pitch } of song) expect(inScale(pitch)).toBe(true);
});

test('every key turns up', () => {
  const keys = new Set(Array.from({ length: 500 }, (_, seed) => tonicOf(seed)));
  expect([...keys].sort((a, b) => a - b)).toEqual([-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5]);
});
