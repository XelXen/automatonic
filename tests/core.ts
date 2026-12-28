/** A core for tests, compiled from the same file that the game loads. */
import { readFile } from 'node:fs/promises';
import { Core } from '../src/sim/core';

export async function loadCore() {
  const file = new URL('../src/sim/sim.wasm', import.meta.url);
  return Core.load(new Uint8Array(await readFile(file)));
}
