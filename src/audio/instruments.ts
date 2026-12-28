/**
 * How things sound. Every function plays one short sound at an exact time and cleans up
 * after itself. All of it is synthesised; there are no samples to load.
 */
import { hertz, type Note, type Timbre } from './score';

export interface Sound {
  time: number;
  /** 0 to 1. */
  loud: number;
  /** -1 is left, 1 is right. */
  pan: number;
}

/** A mixing desk: everything goes to the listener directly, and a little of it by way of the hall. */
export class Desk {
  /** Opens and closes everything. */
  readonly volume: GainNode;
  /** Shuts for a world that stands still, as if one were under water. */
  readonly lid: BiquadFilterNode;
  readonly dry: GainNode;
  readonly hall: GainNode;
  readonly noise: AudioBuffer;

  constructor(
    readonly context: BaseAudioContext,
    out: AudioNode,
  ) {
    const glue = new DynamicsCompressorNode(context, {
      threshold: -20,
      knee: 18,
      ratio: 3,
      attack: 0.008,
      release: 0.3,
    });
    this.volume = new GainNode(context, { gain: 0 });
    this.lid = new BiquadFilterNode(context, { type: 'lowpass', frequency: 16_000, Q: 0.3 });
    this.dry = new GainNode(context);
    this.hall = new GainNode(context, { gain: 0.9 });
    const echo = new ConvolverNode(context, { buffer: room(context, 3.4) });
    this.dry.connect(this.lid);
    this.hall.connect(echo).connect(this.lid);
    this.lid.connect(glue).connect(this.volume).connect(out);
    this.noise = noise(context, 3);
  }

  /** A place on the stage, with some of the sound going to the hall. */
  place(pan: number, hall: number): GainNode {
    const { context } = this;
    const input = new GainNode(context);
    const spot = new StereoPannerNode(context, { pan: Math.max(-1, Math.min(1, pan)) * 0.8 });
    input.connect(spot).connect(this.dry);
    spot.connect(new GainNode(context, { gain: hall })).connect(this.hall);
    return input;
  }
}

function noise(context: BaseAudioContext, seconds: number) {
  const buffer = new AudioBuffer({
    length: seconds * context.sampleRate,
    sampleRate: context.sampleRate,
    numberOfChannels: 2,
  });
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

/** The echo of a soft, round room: noise that dies away and loses its brightness first. */
function room(context: BaseAudioContext, seconds: number) {
  const buffer = noise(context, seconds);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let [soft, softer] = [0, 0];
    for (let i = 0; i < data.length; i++) {
      const t = i / data.length;
      const open = 0.5 * (1 - t) ** 3 + 0.02;
      soft += (data[i]! - soft) * open;
      softer += (soft - softer) * open;
      const arrive = Math.min(1, i / (0.018 * context.sampleRate));
      data[i] = softer * arrive * Math.exp(-5.2 * t) * (1 - t);
    }
  }
  return buffer;
}

/** A blow that rings out. After `ring` seconds nothing is left of it. */
function blow(param: AudioParam, time: number, peak: number, ring: number, attack = 0.003) {
  param.setValueAtTime(0, time);
  param.linearRampToValueAtTime(peak, time + attack);
  param.setTargetAtTime(0, time + attack, ring / 6);
}

interface Partial {
  /** Multiple of the pitch. */
  ratio: number;
  loud: number;
  ring: number;
  type?: OscillatorType;
}

function ring(desk: Desk, out: AudioNode, time: number, pitch: number, partials: Partial[]) {
  const { context } = desk;
  for (const { ratio, loud, ring, type = 'sine' } of partials) {
    const frequency = pitch * ratio;
    if (frequency > 14_000) continue;
    const osc = new OscillatorNode(context, { type, frequency });
    const gain = new GainNode(context, { gain: 0 });
    blow(gain.gain, time, loud, ring);
    osc.connect(gain).connect(out);
    osc.start(time);
    osc.stop(time + ring + 0.05);
  }
}

/** Low notes ring longer than high ones. */
const lasting = (pitch: number, seconds: number) => seconds * (440 / pitch) ** 0.35;

const PLAYERS: Record<Timbre, (desk: Desk, pitch: number, sound: Sound) => void> = {
  /** Like a thumb piano: round, with a small tick of metal. */
  mallet(desk, pitch, { time, loud, pan }) {
    const out = desk.place(pan, 0.42);
    out.gain.value = 0.16 * loud;
    ring(desk, out, time, pitch, [
      { ratio: 1, loud: 1, ring: lasting(pitch, 1.5) },
      { ratio: 2.003, loud: 0.12, ring: lasting(pitch, 0.7) },
      { ratio: 5.41, loud: 0.13 * loud, ring: 0.14 },
      { ratio: 9.2, loud: 0.05 * loud, ring: 0.05 },
    ]);
  },
  /** A soft string. */
  pluck(desk, pitch, { time, loud, pan }) {
    const { context } = desk;
    const out = desk.place(pan, 0.38);
    out.gain.value = 0.13 * loud;
    const tone = new BiquadFilterNode(context, { type: 'lowpass', Q: 1.2 });
    tone.frequency.setValueAtTime(Math.min(9000, pitch * (4 + 5 * loud)), time);
    tone.frequency.setTargetAtTime(pitch * 1.4, time, 0.11);
    tone.connect(out);
    const seconds = lasting(pitch, 1.2);
    ring(desk, tone, time, pitch, [
      { ratio: 1, loud: 0.8, ring: seconds, type: 'triangle' },
      { ratio: 1.003, loud: 0.28, ring: seconds * 0.8, type: 'sawtooth' },
    ]);
  },
  bass(desk, pitch, { time, loud, pan }) {
    const { context } = desk;
    const out = desk.place(pan * 0.4, 0.16);
    out.gain.value = 0.24 * loud;
    const tone = new BiquadFilterNode(context, { type: 'lowpass', Q: 0.8 });
    tone.frequency.setValueAtTime(pitch * 6, time);
    tone.frequency.setTargetAtTime(pitch * 1.8, time, 0.07);
    tone.connect(out);
    ring(desk, tone, time, pitch, [
      { ratio: 1, loud: 0.9, ring: 1.1 },
      { ratio: 2, loud: 0.3, ring: 0.6, type: 'triangle' },
    ]);
  },
  /** A wet finger on the rim of a glass, or almost. */
  glass(desk, pitch, { time, loud, pan }) {
    const out = desk.place(pan, 0.75);
    out.gain.value = 0.075 * loud;
    ring(desk, out, time, pitch, [
      { ratio: 1, loud: 1, ring: 3.2 },
      { ratio: 1.002, loud: 0.5, ring: 3 },
      { ratio: 2.32, loud: 0.3, ring: 1.9 },
      { ratio: 4.25, loud: 0.16, ring: 1 },
      { ratio: 6.63, loud: 0.07, ring: 0.5 },
    ]);
  },
};

export function play(desk: Desk, note: Note, key: number, sound: Sound) {
  PLAYERS[note.timbre](desk, hertz(note.pitch + key), {
    ...sound,
    loud: sound.loud * note.loud,
  });
}

/** A short piece of noise through a filter: teeth, sand, sparks. */
function scratch(
  desk: Desk,
  { time, loud, pan }: Sound,
  {
    frequency,
    Q,
    ring,
    to = frequency,
    hall = 0.1,
  }: Record<'frequency' | 'Q' | 'ring', number> & {
    to?: number;
    hall?: number;
  },
) {
  const { context } = desk;
  const out = desk.place(pan, hall);
  const source = new AudioBufferSourceNode(context, { buffer: desk.noise });
  const filter = new BiquadFilterNode(context, { type: 'bandpass', Q });
  filter.frequency.setValueAtTime(frequency, time);
  if (to !== frequency) filter.frequency.exponentialRampToValueAtTime(to, time + ring);
  const gain = new GainNode(context, { gain: 0 });
  blow(gain.gain, time, loud, ring, 0.002);
  source.connect(filter).connect(gain).connect(out);
  source.start(time, Math.random() * 2.5, ring + 0.05);
}

/** A tone that slides from one pitch to another. */
function slide(
  desk: Desk,
  { time, loud, pan }: Sound,
  {
    from,
    to,
    ring,
    attack = 0.004,
    hall = 0.2,
  }: Record<'from' | 'to' | 'ring', number> & {
    attack?: number;
    hall?: number;
  },
) {
  const { context } = desk;
  const osc = new OscillatorNode(context, { type: 'sine' });
  osc.frequency.setValueAtTime(from, time);
  osc.frequency.exponentialRampToValueAtTime(to, time + ring * 0.6);
  const gain = new GainNode(context, { gain: 0 });
  blow(gain.gain, time, loud, ring, attack);
  osc.connect(gain).connect(desk.place(pan, hall));
  osc.start(time);
  osc.stop(time + ring + 0.05);
}

/** Things that happen, as opposed to things that are played. */
export const NOISES = {
  /** A leaf between two small jaws. */
  munch(desk: Desk, sound: Sound) {
    const frequency = 1900 + Math.random() * 1500;
    scratch(desk, { ...sound, loud: sound.loud * 0.1 }, { frequency, Q: 2.4, ring: 0.045 });
  },
  bite(desk: Desk, sound: Sound) {
    scratch(desk, { ...sound, loud: sound.loud * 0.17 }, { frequency: 900, Q: 1.2, ring: 0.06 });
    slide(desk, { ...sound, loud: sound.loud * 0.13 }, { from: 150, to: 70, ring: 0.09 });
  },
  gulp(desk: Desk, sound: Sound) {
    slide(desk, { ...sound, loud: sound.loud * 0.22 }, { from: 170, to: 52, ring: 0.3 });
    scratch(desk, { ...sound, loud: sound.loud * 0.12 }, { frequency: 500, Q: 0.9, ring: 0.1 });
  },
  bubble(desk: Desk, sound: Sound, pitch = 500 + Math.random() * 700) {
    slide(
      desk,
      { ...sound, loud: sound.loud * 0.05 },
      { from: pitch, to: pitch * 2.1, ring: 0.09 },
    );
  },
  zap(desk: Desk, sound: Sound) {
    const tail = { frequency: 5200, to: 900, Q: 3.5, ring: 0.17, hall: 0.3 };
    scratch(desk, { ...sound, loud: sound.loud * 0.24 }, tail);
    slide(desk, { ...sound, loud: sound.loud * 0.05 }, { from: 2600, to: 320, ring: 0.1 });
  },
  thunder(desk: Desk, sound: Sound) {
    NOISES.zap(desk, sound);
    const rumble = { frequency: 190, to: 55, Q: 0.6, ring: 1.9, hall: 0.7 };
    scratch(desk, { ...sound, loud: sound.loud * 0.8 }, rumble);
  },
  splash(desk: Desk, sound: Sound) {
    const spray = { frequency: 700, to: 2600, Q: 0.8, ring: 0.42, hall: 0.4 };
    scratch(desk, { ...sound, loud: sound.loud * 0.16 }, spray);
    slide(desk, { ...sound, loud: sound.loud * 0.16 }, { from: 420, to: 130, ring: 0.2 });
  },
  sigh(desk: Desk, sound: Sound) {
    const breath = { from: 520, to: 300, ring: 0.9, attack: 0.09, hall: 0.6 };
    slide(desk, { ...sound, loud: sound.loud * 0.026 }, breath);
  },
  cork(desk: Desk, sound: Sound) {
    slide(desk, { ...sound, loud: sound.loud * 0.16 }, { from: 260, to: 620, ring: 0.055 });
    scratch(desk, { ...sound, loud: sound.loud * 0.09 }, { frequency: 1500, Q: 1, ring: 0.03 });
  },
} as const satisfies Record<string, (desk: Desk, sound: Sound, pitch?: number) => void>;

export type Noise = keyof typeof NOISES;

/** A chord that swells and fades for as long as it is held. */
export class Pad {
  private gain: GainNode;
  private tone: BiquadFilterNode;
  private sources: OscillatorNode[] = [];

  constructor(
    private desk: Desk,
    pitches: readonly number[],
    bass: number,
    brightness: number,
    time: number,
  ) {
    const { context } = desk;
    this.gain = new GainNode(context, { gain: 0 });
    this.gain.gain.setTargetAtTime(1, time, 1.3);
    this.tone = new BiquadFilterNode(context, { type: 'lowpass', Q: 0.4 });
    this.tone.frequency.value = brightness;
    this.tone.connect(this.gain).connect(desk.dry);
    this.gain.connect(new GainNode(context, { gain: 0.65 })).connect(desk.hall);
    pitches.forEach((pitch, i) => {
      const side = (i / Math.max(1, pitches.length - 1)) * 1.4 - 0.7;
      const spot = new StereoPannerNode(context, { pan: i % 2 ? side : -side });
      spot.connect(this.tone);
      // Two strings that are never quite in tune make the sound breathe.
      for (const detune of [-5, 4]) {
        this.hum(hertz(pitch), 'triangle', 0.021, detune, spot, time);
      }
    });
    // Small speakers only have the octave above to go by.
    this.hum(hertz(bass), 'sine', 0.055, 0, this.tone, time);
    this.hum(hertz(bass + 12), 'triangle', 0.02, 3, this.tone, time);
  }

  private hum(
    frequency: number,
    type: OscillatorType,
    loud: number,
    detune: number,
    out: AudioNode,
    time: number,
  ) {
    const { context } = this.desk;
    const osc = new OscillatorNode(context, { type, frequency, detune });
    osc.connect(new GainNode(context, { gain: loud })).connect(out);
    osc.start(time);
    this.sources.push(osc);
  }

  shine(brightness: number, time: number) {
    this.tone.frequency.setTargetAtTime(brightness, time, 1.5);
  }

  release(time: number) {
    this.gain.gain.cancelScheduledValues(time);
    this.gain.gain.setTargetAtTime(0, time, 1.2);
    for (const source of this.sources) source.stop(time + 8);
  }
}

/** The water itself: a murmur that never stops. */
export class Murmur {
  private gain: GainNode;
  private tone: BiquadFilterNode;

  constructor(desk: Desk) {
    const { context } = desk;
    const source = new AudioBufferSourceNode(context, { buffer: desk.noise, loop: true });
    this.tone = new BiquadFilterNode(context, { type: 'lowpass', frequency: 320, Q: 0.5 });
    this.gain = new GainNode(context, { gain: 0 });
    // Slow swells, two of them, so that they never line up.
    for (const [frequency, depth] of [
      [0.071, 90],
      [0.113, 60],
    ] as const) {
      const wave = new OscillatorNode(context, { frequency });
      wave.connect(new GainNode(context, { gain: depth })).connect(this.tone.frequency);
      wave.start();
    }
    source.connect(this.tone).connect(this.gain).connect(desk.dry);
    source.start();
  }

  set(loud: number, brightness: number, time: number) {
    this.gain.gain.setTargetAtTime(loud, time, 0.8);
    this.tone.frequency.setTargetAtTime(brightness, time, 0.8);
  }
}
