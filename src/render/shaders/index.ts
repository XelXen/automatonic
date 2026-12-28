/** Shader sources. Every stage starts with `common.glsl`. */
import { PARTS_GLSL } from '../extents';
import bloomFragment from './bloom.frag?raw';
import common from './common.glsl?raw';
import creatureFragment from './creature.frag?raw';
import creatureVertex from './creature.vert?raw';
import effectFragment from './effect.frag?raw';
import effectVertex from './effect.vert?raw';
import finishFragment from './finish.frag?raw';
import moteFragment from './mote.frag?raw';
import moteVertex from './mote.vert?raw';
import paperFragment from './paper.frag?raw';
import screenVertex from './screen.vert?raw';
import shadowFragment from './shadow.frag?raw';
import shadowVertex from './shadow.vert?raw';
import stainDropFragment from './stain_drop.frag?raw';
import stainDropVertex from './stain_drop.vert?raw';
import stainMoveFragment from './stain_move.frag?raw';
import waterFragment from './water.frag?raw';

const SOURCES = {
  water: [screenVertex, waterFragment],
  paper: [screenVertex, paperFragment],
  shadow: [shadowVertex, shadowFragment],
  stainMove: [screenVertex, stainMoveFragment],
  stainDrop: [stainDropVertex, stainDropFragment],
  creature: [creatureVertex, creatureFragment],
  mote: [moteVertex, moteFragment],
  effect: [effectVertex, effectFragment],
  bloom: [screenVertex, bloomFragment],
  finish: [screenVertex, finishFragment],
} as const;

export type ProgramName = keyof typeof SOURCES;
export const PROGRAM_NAMES = Object.keys(SOURCES) as ProgramName[];

export function sourcesOf(name: ProgramName): [vertex: string, fragment: string] {
  const parts = name === 'creature' ? `${PARTS_GLSL}\n` : '';
  const [vertex, fragment] = SOURCES[name];
  return [`${common}\n${parts}#line 1\n${vertex}`, `${common}\n${parts}#line 1\n${fragment}`];
}
