/** Draws a working brain: what a creature senses on the left, what it does on the right. */
import { type Creature, partsOf } from '../game/creature';
import { css } from '../render/palette';
import {
  ACTIONS,
  type ActionName,
  GENE_FLOATS,
  GENOME_HEADER,
  HIDDEN,
  MAX_GENES,
  type PartName,
  SENSES,
  type SenseName,
} from '../sim/schema';

/** Senses that belong together share a dot. Some need a part to work at all. */
const FEELINGS: { label: string; senses: readonly SenseName[]; needs?: PartName }[] = [
  { label: 'hunger', senses: ['energy'] },
  { label: 'light', senses: ['light', 'lightAhead', 'lightSide'] },
  { label: 'touch', senses: ['touch', 'crowd'] },
  { label: 'pain', senses: ['pain'] },
  { label: 'shore', senses: ['wallAhead', 'wallSide'] },
  { label: 'food', senses: ['foodAhead', 'foodSide'], needs: 'eye' },
  { label: 'prey', senses: ['preyAhead', 'preySide'], needs: 'eye' },
  { label: 'danger', senses: ['dangerAhead', 'dangerSide'], needs: 'eye' },
  { label: 'family', senses: ['kinAhead', 'kinSide'], needs: 'eye' },
  {
    label: 'smells',
    senses: [
      'smellFoodAhead',
      'smellFoodSide',
      'smellMeatAhead',
      'smellMeatSide',
      'smellDangerAhead',
      'smellDangerSide',
    ],
    needs: 'feeler',
  },
  { label: 'whim', senses: ['whim', 'clockSin', 'clockCos'] },
];

const DEEDS: { label: string; act: ActionName; needs?: readonly PartName[] }[] = [
  { label: 'swim', act: 'swim', needs: ['tail', 'fin'] },
  { label: 'turn', act: 'turn', needs: ['tail', 'fin'] },
  { label: 'bite', act: 'bite', needs: ['jaw', 'mouth'] },
  { label: 'breed', act: 'breed' },
  { label: 'glow', act: 'glow', needs: ['lamp'] },
  { label: 'shock', act: 'shock', needs: ['volt'] },
  { label: 'hold', act: 'hold', needs: ['grip'] },
];

const REFLEXES = GENOME_HEADER + MAX_GENES * GENE_FLOATS;
const INTO = REFLEXES + SENSES.length * ACTIONS.length;
const OUT = INTO + SENSES.length * HIDDEN;
const INK = '#2a2340';

export function drawBrain(canvas: HTMLCanvasElement, creature: Creature) {
  const parts = partsOf(creature.genome);
  const feelings = FEELINGS.filter((f) => !f.needs || parts.has(f.needs));
  const deeds = DEEDS.filter((d) => !d.needs || d.needs.some((p) => parts.has(p)));
  const ratio = Math.min(2, devicePixelRatio || 1);
  const width = canvas.clientWidth;
  const height = 14 + Math.max(feelings.length, deeds.length) * 15;
  if (canvas.width !== width * ratio || canvas.height !== height * ratio) {
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    canvas.style.height = `${height}px`;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const [left, right] = [62, width - 48];
  const at = (i: number, n: number) => ((i + 0.5) / n) * height;
  const genome = creature.genome;
  const sensed = feelings.map(({ label, senses }) => {
    const value = Math.max(...senses.map((s) => Math.abs(creature.senses[SENSES.indexOf(s)]!)));
    return label === 'hunger' ? 1 - value : value;
  });

  // Threads: the direct reflexes plus what goes through the inner cells.
  ctx.lineCap = 'round';
  feelings.forEach(({ senses }, i) => {
    deeds.forEach(({ act }, k) => {
      const a = ACTIONS.indexOf(act);
      let flow = 0;
      let strength = 0;
      for (const name of senses) {
        const s = SENSES.indexOf(name);
        let weight = genome[REFLEXES + s * ACTIONS.length + a]!;
        for (let h = 0; h < HIDDEN; h++) {
          weight += genome[INTO + s * HIDDEN + h]! * genome[OUT + h * ACTIONS.length + a]! * 0.5;
        }
        flow += weight * creature.senses[s]!;
        strength = Math.max(strength, Math.abs(weight));
      }
      if (strength < 0.3) return;
      const live = Math.min(1, Math.abs(flow));
      ctx.strokeStyle =
        live > 0.06
          ? css(flow > 0 ? 0.04 : 0.62, 'base', 0.2 + live * 0.8)
          : 'rgb(42 35 64 / 0.09)';
      ctx.lineWidth = 0.8 + live * 2.6;
      const [y0, y1] = [at(i, feelings.length), at(k, deeds.length)];
      ctx.beginPath();
      ctx.moveTo(left, y0);
      ctx.bezierCurveTo(
        left + (right - left) * 0.45,
        y0,
        right - (right - left) * 0.45,
        y1,
        right,
        y1,
      );
      ctx.stroke();
    });
  });

  const node = (x: number, y: number, value: number, hue: number) => {
    ctx.beginPath();
    ctx.arc(x, y, 4.6, 0, Math.PI * 2);
    ctx.fillStyle = '#fffaf0';
    ctx.fill();
    ctx.fillStyle = css(hue, 'base', Math.min(1, Math.max(0, value)));
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = INK;
    ctx.stroke();
  };
  ctx.font = '500 11px "Bricolage Grotesque Variable", sans-serif';
  ctx.textBaseline = 'middle';
  feelings.forEach(({ label }, i) => {
    const y = at(i, feelings.length);
    node(left, y, sensed[i]!, 0.23);
    ctx.fillStyle = INK;
    ctx.textAlign = 'right';
    ctx.fillText(label, left - 9, y + 0.5);
  });
  deeds.forEach(({ label, act }, k) => {
    const y = at(k, deeds.length);
    const value = creature.acts[ACTIONS.indexOf(act)]!;
    node(right, y, act === 'turn' ? Math.abs(value) : value, 0.04);
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.fillText(label, right + 9, y + 0.5);
  });
}
