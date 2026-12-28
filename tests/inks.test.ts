/** Every ink that the core knows has to be found on the shelf. */
import { expect, test } from 'vitest';
import { INK_KEYS } from '../src/game/recipe';
import { PARTS } from '../src/sim/schema';
import { hasGlyph } from '../src/ui/icons';
import { JARS } from '../src/ui/inks';

test('every ink stands in exactly one jar', () => {
  const inks = JARS.flatMap((jar) => jar.inks);
  expect([...inks].sort()).toEqual([...INK_KEYS].sort());
});

test('every ink has a picture on its vial', () => {
  // Body inks show the part itself.
  const parts = new Set<string>(PARTS.map((part) => part.name));
  for (const ink of INK_KEYS) expect(parts.has(ink) || hasGlyph(ink), ink).toBe(true);
});
