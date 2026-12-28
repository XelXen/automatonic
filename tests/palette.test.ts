/** Colours that stand in two places, because one of them is a shader. */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { PAPER, paperAt } from '../src/render/palette';

it('the title bar and the drop lie on the same paper', () => {
  const shader = readFileSync('src/render/shaders/paper.frag', 'utf8');
  const sheet = shader.slice(shader.indexOf('vec3 paper('), shader.indexOf('return sheet'));
  const colours = [...sheet.matchAll(/vec3\(([\d.]+), ([\d.]+), ([\d.]+)\)/g)];
  expect(colours.map((found) => found.slice(1).map(Number))).toEqual(PAPER);
});

it('nights are indigo, days are cream', () => {
  expect(paperAt(0)).toBe('#e5ddce');
  expect(paperAt(1)).toBe('#171933');
  expect(paperAt(7)).toBe(paperAt(1));
});
