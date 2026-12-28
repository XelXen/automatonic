import { useId, useRef } from 'preact/hooks';
import { INK_KEYS, USUAL } from '../game/recipe';
import { levels } from '../game/state';
import { css } from '../render/palette';
import { type InkKey, PARTS } from '../sim/schema';
import { useGame } from './context';
import { Glyph, hasGlyph } from './icons';
import { INK_FACES, wordFor } from './inks';
import { PartPicture } from './PartPicture';

/** Where the liquid may stand, in the units of the drawing. */
const FULL = 15;
const EMPTY = 101;
const HEIGHT = 112;

/** Movement in pixels after which a finger is pouring, not swiping past. */
const SLACK = 4;

const WAVE =
  'M-44 0c5.5-3 11-3 16.5 0s11 3 16.5 0 11-3 16.5 0 11 3 16.5 0 11-3 16.5 0 11 3 16.5 0V110H-44z';

interface Props {
  ink: InkKey;
  hue: number;
  /** Called when the player shows interest in this ink. */
  onAttend: (ink: InkKey) => void;
}

/** The level of one ink, as liquid in a test tube. Drag it up and down. */
export function Vial({ ink, hue, onAttend }: Props) {
  const game = useGame();
  const id = useId();
  const tube = useRef<SVGSVGElement>(null);
  /** Where a finger came down that has not made up its mind yet. */
  const undecided = useRef<number | null>(null);
  const index = INK_KEYS.indexOf(ink);
  const level = levels.value[index]!;
  const usual = USUAL[index]!;
  const word = wordFor(ink, level);
  const { label } = INK_FACES[ink];

  const set = (value: number) => {
    const next = Math.round(Math.min(1, Math.max(0, value)) * 100) / 100;
    if (next !== level) game.setLevel(index, next);
  };
  const pour = (event: PointerEvent) => {
    const { top, height } = tube.current!.getBoundingClientRect();
    const y = ((event.clientY - top) / height) * HEIGHT;
    const value = (EMPTY - y) / (EMPTY - FULL);
    set(Math.abs(value - usual) < 0.025 ? usual : value);
  };
  const steps: Record<string, number> = {
    ArrowUp: level + 0.05,
    ArrowRight: level + 0.05,
    ArrowDown: level - 0.05,
    ArrowLeft: level - 0.05,
    PageUp: level + 0.2,
    PageDown: level - 0.2,
    Home: 0,
    End: 1,
  };
  const mark = EMPTY - usual * (EMPTY - FULL);

  return (
    <div
      class="vial"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(level * 100)}
      aria-valuetext={word}
      data-empty={level === 0}
      data-changed={Math.round(level * 100) !== Math.round(usual * 100)}
      onPointerEnter={() => onAttend(ink)}
      onFocus={() => onAttend(ink)}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        if (event.pointerType === 'touch') undecided.current = event.clientY;
        else pour(event);
      }}
      onPointerMove={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const from = undecided.current;
        if (from !== null && Math.abs(event.clientY - from) < SLACK) return;
        undecided.current = null;
        pour(event);
      }}
      onPointerUp={(event) => {
        if (undecided.current !== null) pour(event);
        undecided.current = null;
      }}
      onPointerCancel={() => {
        undecided.current = null;
      }}
      onDblClick={() => set(usual)}
      onKeyDown={(event) => {
        const to = steps[event.key];
        if (to === undefined) return;
        event.preventDefault();
        event.stopPropagation();
        set(to);
      }}
      style={{
        '--y': `${EMPTY - level * (EMPTY - FULL)}px`,
        '--light': css(hue, 'light'),
        '--base': css(hue, 'base'),
        '--deep': css(hue, 'deep'),
      }}
    >
      <span class="picture">
        {hasGlyph(ink) ? (
          <Glyph ink={ink} size={26} />
        ) : (
          <PartPicture part={PARTS.find((p) => p.name === ink)!.name} size={44} />
        )}
      </span>
      <svg ref={tube} viewBox={`0 0 44 ${HEIGHT}`} class="tube" aria-hidden="true">
        <defs>
          <clipPath id={id}>
            <path d="M11 9v80a11 11 0 0 0 22 0V9z" />
          </clipPath>
        </defs>
        <path d="M11 9v80a11 11 0 0 0 22 0V9z" class="glass" />
        <g clip-path={`url(#${id})`}>
          <g class="liquid">
            <path d={WAVE} class="wave back" />
            <path d={WAVE} class="wave front" />
            <rect x="0" y="62" width="44" height="60" class="dregs" />
          </g>
        </g>
        <path d="M16 18v68" class="shine" />
        <path d="M11 9v80a11 11 0 0 0 22 0V9M8 8h28" class="outline" />
        <path d={`M35.5 ${mark}l5-3v6z`} class="mark" />
      </svg>
      <span class="name">{label}</span>
      <span class="word">{word}</span>
    </div>
  );
}
