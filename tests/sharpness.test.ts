/** How the painter finds out what a machine can do, tried on machines made of numbers. */
import { expect, test } from 'vitest';
import { Sharpness, USUAL_PIXELS } from '../src/render/sharpness';

/** Lets `seconds` pass on a machine that paints `speed` pixels a second at `hertz`. */
function play(sharpness: Sharpness, most: number, speed: number, hertz = 60, seconds = 60) {
  let jerky = 0;
  for (let time = 0; time < seconds; ) {
    const painted = Math.min(sharpness.pixels, most);
    // Screens only show a new frame at their own beat.
    const elapsed = Math.max(1, Math.ceil((painted / speed) * hertz)) / hertz;
    if (elapsed > 1 / 50) jerky += elapsed;
    sharpness.observe(elapsed, most);
    time += elapsed;
  }
  return jerky;
}
const LAPTOP = 2560 * 1600;

test('a fast machine ends up with every pixel', () => {
  const sharpness = new Sharpness();
  expect(sharpness.quality(LAPTOP)).toBeCloseTo(0.856, 2);
  expect(play(sharpness, LAPTOP, 1e9)).toBe(0);
  expect(sharpness.quality(LAPTOP)).toBe(1);
});

test('a slow machine soon gets a picture that it can paint in time', () => {
  const sharpness = new Sharpness();
  const speed = 1.6e6 * 60;
  expect(play(sharpness, LAPTOP, speed, 60, 5)).toBeLessThan(4);
  // After that it feels for the limit from below, less and less often.
  expect(play(sharpness, LAPTOP, speed, 60, 600)).toBeLessThan(5);
  expect(sharpness.pixels).toBeLessThan(1.6e6);
  expect(sharpness.pixels).toBeGreaterThan(1.2e6);
});

test('a slow screen is no reason for a softer picture', () => {
  const sharpness = new Sharpness();
  for (let seconds = 0; seconds < 60; seconds++) {
    play(sharpness, 1920 * 1080, 1e9, 30, 1);
    expect(sharpness.settled).toBe(USUAL_PIXELS);
  }
  expect(sharpness.pixels).toBe(USUAL_PIXELS);
});

test('nobody is judged by the time a window was hidden', () => {
  const sharpness = new Sharpness();
  for (let i = 0; i < 1000; i++) sharpness.observe(1, LAPTOP);
  expect(sharpness.pixels).toBe(USUAL_PIXELS);
});
