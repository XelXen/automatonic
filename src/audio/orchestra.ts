/**
 * Plays the drop: a pad for the hour of the day, the census as a melody, and small
 * noises for whatever happens close by. Knows nothing about the page or the game.
 */
import { Desk, Murmur, NOISES, type Noise, Pad, play } from './instruments';
import {
  BARS_PER_CHORD,
  chordAt,
  compose,
  type Note,
  noteOf,
  type Singer,
  STEPS,
  songOf,
  tonicOf,
} from './score';

/** Seconds that notes are planned ahead, so that a busy page cannot stumble over them. */
const AHEAD = 0.22;
/** Seconds between two steps when time runs at its usual speed. */
const STEP = 0.34;
/** The most sounds of a kind in a second. */
const LIMITS: Record<Noise, number> = {
  munch: 7,
  bite: 3.5,
  gulp: 3,
  bubble: 6,
  zap: 5,
  thunder: 2,
  splash: 3,
  sigh: 2,
  cork: 8,
};

export interface Mood {
  night: number;
  cold: number;
  /** 0 when the whole drop is in view, 1 from close by. */
  near: number;
  still: boolean;
  /** Simulated seconds per second. */
  speed: number;
}

export class Orchestra {
  /** Whoever is common enough to have a part, in descending order. */
  singers: readonly Singer[] = [];
  mood: Mood = { night: 0, cold: 0, near: 0, still: false, speed: 1 };
  private key = 0;
  private seed = 0;
  private desk: Desk;
  private murmur: Murmur;
  private pad: Pad | null = null;
  private step = 0;
  private due = 0;
  private bar: (Note | null)[] = [];
  /** Notes for newborns and the like, waiting for the next step. */
  private asides: { note: Note; pan: number }[] = [];
  /** The step at which a pitch was last used for that. */
  private heard = new Map<number, number>();
  private spent = new Map<Noise, number>();
  private lastRefill = 0;

  constructor(
    readonly context: BaseAudioContext,
    out: AudioNode = context.destination,
  ) {
    this.desk = new Desk(context, out);
    this.murmur = new Murmur(this.desk);
  }

  /** Another drop: another key, and the music starts over. */
  begin(seed: number) {
    if (seed === this.seed) return;
    this.seed = seed;
    this.key = tonicOf(seed);
    this.step = 0;
    this.heard.clear();
    this.pad?.release(this.context.currentTime);
    this.pad = null;
  }

  volume(level: number, seconds: number) {
    this.desk.volume.gain.setTargetAtTime(level, this.context.currentTime, seconds / 3);
  }

  /** Write down what has to be played until shortly after `now`. */
  conduct(now = this.context.currentTime) {
    const { mood, desk } = this;
    // After a break there is no point in catching up.
    if (this.due < now) this.due = now + 0.04;
    while (this.due < now + AHEAD) {
      this.beat(this.due);
      this.due += this.pace;
      this.step++;
    }
    const brightness = this.brightness;
    this.pad?.shine(brightness, now);
    this.murmur.set(0.018 + 0.05 * mood.near, 260 + 420 * mood.near, now);
    desk.lid.frequency.setTargetAtTime(mood.still ? 750 : 16_000, now, 0.35);
    for (const [name, spent] of this.spent) {
      this.spent.set(name, Math.max(0, spent - (now - this.lastRefill) * LIMITS[name]));
    }
    this.lastRefill = now;
  }

  /** Time-lapse is livelier, but not by as much as it is faster. */
  private get pace() {
    const { speed } = this.mood;
    return STEP / Math.min(1.7, Math.max(0.6, speed) ** 0.14);
  }

  /** Music has to rest now and then, or nobody can stand it for an hour. */
  private get liveliness() {
    return 0.6 + 0.4 * Math.sin(this.step / 34) * Math.cos(this.step / 91);
  }

  private get brightness() {
    const { night, cold } = this.mood;
    return 1500 - 850 * night - 350 * cold;
  }

  private beat(time: number) {
    const { mood, desk, key } = this;
    const at = this.step % STEPS;
    const bar = Math.floor(this.step / STEPS);
    if (at === 0) {
      if (bar % BARS_PER_CHORD === 0 || !this.pad) {
        const { bass, voices } = chordAt(bar, mood.night);
        this.pad?.release(time);
        this.pad = new Pad(
          desk,
          voices.map((p) => p + key),
          bass + key,
          this.brightness,
          time,
        );
      }
      // A tune is only a tune when it comes back.
      if (bar % 4 === 0 || bar % 4 === 3) {
        this.bar = compose(this.singers, this.liveliness, Math.random);
      }
    }
    // Off-beats come a little late, and nobody plays like a machine.
    const human = (at % 2) * 0.03 + Math.random() * 0.012;
    const note = this.bar[at];
    if (note && !mood.still) {
      const loud = (0.75 - 0.35 * mood.near) * (0.85 + Math.random() * 0.15);
      const pan = Math.sin(note.pitch * 2.4) * 0.6;
      play(desk, note, key, { time: time + human, loud, pan });
    }
    this.asides.splice(0).forEach(({ note, pan }, i) => {
      play(desk, note, key, { time: time + human + i * (this.pace / 2), loud: 1, pan });
    });
  }

  /** Something that is played with the next step, like the note of a newborn. */
  aside(singer: Pick<Singer, 'hue' | 'diet'>, loud: number, pan: number) {
    const note = noteOf(singer, loud);
    const pitch = note.pitch + (note.pitch < 74 ? 12 : 0);
    // The same news over and over again is no news.
    if (this.asides.length > 1 || this.step - (this.heard.get(pitch) ?? -99) < STEPS * 2) return;
    this.heard.set(pitch, this.step);
    this.asides.push({ note: { pitch, loud, timbre: 'mallet' }, pan });
  }

  /** The song of a species. `loud` below a half is for passing remarks. */
  sing(singer: Singer, loud = 0.8, timbre?: Note['timbre']) {
    const start = this.context.currentTime + 0.05;
    songOf(singer, this.seed).forEach((note, i) => {
      const time = start + i * (this.pace / 2);
      const pan = Math.sin(i * 1.7) * 0.25;
      play(this.desk, { ...note, timbre: timbre ?? note.timbre }, this.key, { time, loud, pan });
    });
  }

  /** Notes of the current chord, one after the other. */
  arpeggio(timbre: Note['timbre'], loud: number, up = true) {
    const { voices } = chordAt(Math.floor(this.step / STEPS), this.mood.night);
    const pitches = up ? voices : voices.toReversed();
    const start = this.context.currentTime + 0.03;
    pitches.forEach((pitch, i) => {
      const time = start + i * 0.11;
      const pan = (i / pitches.length - 0.4) * 0.8;
      play(this.desk, { pitch: pitch + (up ? 12 : 0), loud, timbre }, this.key, {
        time,
        loud: 1,
        pan,
      });
    });
  }

  /** Make a noise, unless there have been too many like it. */
  noise(name: Noise, loud: number, pan = 0, pitch?: number) {
    const spent = this.spent.get(name) ?? 0;
    if (spent + 1 > LIMITS[name] || loud < 0.03) return;
    this.spent.set(name, spent + 1);
    const time = this.context.currentTime + 0.01 + Math.random() * 0.03;
    const make: (desk: Desk, sound: Parameters<typeof NOISES.bubble>[1], pitch?: number) => void =
      NOISES[name];
    make(this.desk, { time, loud: Math.min(1, loud), pan }, pitch);
  }
}
