/**
 * Gives the orchestra its ears: tells it who lives in the drop, what happens where, and
 * what the player is doing. Browsers let a page make sounds only after somebody has
 * touched it, so everything waits for the first click or key.
 */
import { effect } from '@preact/signals';
import type { Entry } from '../game/chronicle';
import type { Game, Observer } from '../game/game';
import type { Species } from '../game/species';
import {
  chronicle,
  clock,
  levels,
  living,
  paused,
  selected,
  shelf,
  sketch,
  sound,
  watched,
} from '../game/state';
import { EVENT_FLOATS, EVENTS, type EventName } from '../sim/schema';
import type { Noise } from './instruments';
import { Orchestra } from './orchestra';
import { STEPS } from './score';

const VOLUME = 0.85;
/** Milliseconds between two looks at the score. */
const BEAT = 60;
/** Seconds between two songs. */
const BREATH = 1.6;

const NOISE_OF: Partial<Record<EventName, readonly [Noise, number]>> = {
  graze: ['munch', 0.9],
  sip: ['bubble', 0.35],
  scavenge: ['munch', 0.7],
  bite: ['bite', 0.8],
  killed: ['gulp', 0.9],
  shock: ['zap', 0.8],
  struck: ['thunder', 1.4],
  splash: ['splash', 1.6],
  aged: ['sigh', 0.8],
  starved: ['sigh', 0.8],
};

export function accompany(game: Game) {
  let orchestra: Orchestra | null = null;
  let context: AudioContext | null = null;
  let touched = false;
  let silence = 0;
  let lastSong = 0;

  const wake = () => {
    touched = true;
    if (!sound.value || document.hidden) return;
    if (!context) {
      context = new AudioContext({ latencyHint: 'playback' });
      orchestra = new Orchestra(context);
      orchestra.singers = living.value.slice(0, STEPS);
      setInterval(conduct, BEAT);
    }
    clearTimeout(silence);
    void context.resume();
    orchestra!.volume(VOLUME, 3);
  };
  const hush = () => {
    if (!context || !orchestra) return;
    orchestra.volume(0, 0.5);
    clearTimeout(silence);
    silence = window.setTimeout(() => void context?.suspend(), 900);
  };

  const conduct = () => {
    if (!orchestra || context?.state !== 'running') return;
    orchestra.mood = {
      night: clock.value.night,
      cold: clock.value.cold,
      near: closeness(game),
      still: paused.value || sketch.value !== null,
      speed: game.sim.measured,
    };
    orchestra.begin(game.recipe.seed);
    orchestra.conduct();
  };

  const sing = (species: Species | undefined, loud: number, timbre?: 'glass') => {
    if (!orchestra || !context || !species || context.currentTime - lastSong < BREATH) return;
    lastSong = context.currentTime;
    orchestra.sing(species, loud, timbre);
  };

  const listen: Observer = ({ events, eventBits }) => {
    if (!orchestra || context?.state !== 'running') return;
    const { camera, book } = game;
    const half = camera.width / 2 / camera.scale;
    const presence = 0.16 + 0.84 * closeness(game);
    for (let i = 0; i < events.length; i += EVENT_FLOATS) {
      const name = EVENTS[events[i]!]!;
      const dx = (events[i + 1]! - camera.centre.x) / half;
      const dy = (events[i + 2]! - camera.centre.y) / half;
      const loud = presence * Math.exp(-1.6 * (dx * dx + dy * dy));
      const made = NOISE_OF[name];
      if (made) orchestra.noise(made[0], made[1] * loud, dx);
      else if (name === 'birth') {
        const species = book.all.get(eventBits[i + 4]!);
        if (species && loud > 0.1) orchestra.aside(species, 0.2 + 0.3 * loud, dx);
      }
    }
  };

  /** News of the chronicle come with a song or a chord. */
  const announce = ({ topic, species: id }: Entry) => {
    const species = game.book.all.get(id);
    if (topic === 'arrival') sing(species, 0.5, 'glass');
    else if (topic === 'split') sing(species, 0.4);
    else if (topic === 'end') orchestra?.arpeggio('glass', 0.3, false);
    else if (topic === 'record') orchestra?.arpeggio('glass', 0.3);
  };

  for (const name of ['pointerdown', 'keydown'] as const) {
    window.addEventListener(name, wake, { capture: true });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void context?.suspend();
    else if (sound.value && touched) wake();
  });
  game.onFrame(listen);

  effect(() => {
    if (!sound.value) hush();
    else if (touched) wake();
  });
  effect(() => {
    const singers = living.value.slice(0, STEPS);
    if (orchestra) orchestra.singers = singers;
  });

  let latest = 0;
  effect(() => {
    const entry = chronicle.value.at(-1);
    // Numbers start over in another drop, and old news make no sound.
    if (entry && entry.id === latest + 1) announce(entry);
    latest = entry?.id ?? 0;
  });

  let met = 0;
  effect(() => {
    const creature = watched.value;
    if (!creature || creature.id === met) return;
    met = creature.id;
    sing(game.book.all.get(creature.species), selected.value ? 0.9 : 0.35);
  });

  let before = levels.value;
  effect(() => {
    const now = levels.value;
    const changed = [...now.keys()].filter((i) => now[i] !== before[i]);
    before = now;
    // Liquid sounds higher the fuller the glass.
    if (changed.length === 1) orchestra?.noise('bubble', 3.2, 0, 260 + 700 * now[changed[0]!]!);
  });
  effect(() => {
    if (shelf.value) orchestra?.noise('cork', 0.9);
  });
  let genes = 0;
  effect(() => {
    const now = sketch.value?.genome[0] ?? 0;
    if (genes && now && now !== genes) orchestra?.noise('cork', 1, 0);
    genes = now;
  });
}

/** How close the listener is: 0 above the whole drop, 1 among the creatures. */
function closeness({ camera }: Game) {
  const zoom = camera.scale / camera.fitScale;
  return Math.min(1, Math.max(0, Math.log2(zoom) / 2.6));
}
