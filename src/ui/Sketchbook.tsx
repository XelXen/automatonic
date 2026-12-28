/**
 * The sketchbook: put a creature together by hand. Parts are dragged onto the body and
 * snap to it, with a mirror image on the other side. What you see is a real creature;
 * the core grows it anew with every change.
 */
import './sketchbook.css';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { prospects } from '../game/creature';
import {
  branch,
  type Cell,
  freeSpot,
  type Genome,
  geneOf,
  movedIndex,
  readBody,
  spotNear,
  withField,
  withGene,
  withMoved,
  withoutGene,
  withPart,
} from '../game/genome';
import { PART_FACES } from '../game/parts';
import { bareHeart } from '../game/portraits';
import { randomSeed } from '../game/recipe';
import { kept, notify, type Sketch, sketch } from '../game/state';
import { css } from '../render/palette';
import { CELL_FLOATS, FOUNDERS, PARTS, type PartName } from '../sim/schema';
import { IconButton } from './Button';
import { useGame } from './context';
import { Icon } from './icons';
import { PartPicture } from './PartPicture';
import { Portrait } from './Portrait';
import { sideways } from './strip';

/** How far from the skin a part still snaps on, in world units. */
const REACH = 1.5;
/** Movement in pixels that turns a click into a drag. */
const SLACK = 6;
const MEMORY = 60;
/** What a fresh part is tuned to, where the middle would be neither fish nor fowl. */
const FRESH_TUNE: Partial<Record<PartName, number>> = { mouth: 0.15, jaw: 0.25, eye: 0.35 };
const TRAY = PARTS.slice(1).map((p) => p.name);

interface Drag {
  part: PartName;
  /** The gene on the move, or -1 for a part from the tray. */
  gene: number;
  before: Genome;
  x: number;
  y: number;
  moved: boolean;
}

export function Sketchbook() {
  return sketch.value ? <Desk {...sketch.value} /> : null;
}

function update(change: Partial<Sketch>) {
  if (sketch.value) sketch.value = { ...sketch.value, ...change };
}

/** Change the genome in a way that can be undone. */
function commit(genome: Genome, picked = sketch.value!.picked, before = sketch.value!.genome) {
  update({ genome, picked, past: [...sketch.value!.past.slice(-MEMORY), before] });
}

function Desk({ genome, name, picked, past }: Sketch) {
  const game = useGame();
  const drag = useRef<Drag | null>(null);
  const [ghost, setGhost] = useState<{ part: PartName; x: number; y: number } | null>(null);
  const body = useMemo(() => readBody(game.core.grow(genome)), [game, genome]);
  const { food, advice } = prospects(genome);

  const toBody = (px: number, py: number) => {
    const { scale, x, y } = game.easel;
    return { x: (px - x) / scale, y: (y - py) / scale };
  };
  const cellAt = (px: number, py: number) => {
    const p = toBody(px, py);
    const near = body.map((c, i) => ({ i, d: Math.hypot(c.x - p.x, c.y - p.y) / (c.r + 0.12) }));
    near.sort((a, b) => a.d - b.d);
    return near[0] && near[0].d < 1.25 ? body[near[0].i]! : null;
  };

  const grab = (event: PointerEvent, part: PartName, gene: number) => {
    drag.current = { part, gene, before: genome, x: event.clientX, y: event.clientY, moved: false };
  };

  /** Try a place for the part in hand. */
  const hover = (event: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    d.moved ||= Math.hypot(event.clientX - d.x, event.clientY - d.y) > SLACK;
    if (!d.moved) return;
    const { before, gene, part } = d;
    const p = toBody(event.clientX, event.clientY);
    const moving = gene >= 0 ? branch(before, gene) : undefined;
    const near = spotNear(readBody(game.core.grow(before)), p.x, p.y, moving);
    if (near && near.distance < REACH) {
      const next =
        gene >= 0
          ? withMoved(before, gene, near.spot)
          : withPart(before, part, near.spot, FRESH_TUNE[part]);
      if (next) {
        setGhost(null);
        return update({
          genome: next,
          picked: gene >= 0 ? movedIndex(before, gene, near.spot) : next[0]! - 1,
        });
      }
    }
    setGhost({ part, x: event.clientX, y: event.clientY });
    update({ genome: gene >= 0 ? withoutGene(before, gene) : before, picked: -1 });
  };

  const drop = () => {
    const d = drag.current;
    drag.current = null;
    setGhost(null);
    if (!d) return;
    if (d.moved) {
      if (sketch.value!.genome !== d.before)
        commit(sketch.value!.genome, sketch.value!.picked, d.before);
      else if (d.gene < 0 && d.before[0]! >= 12) notify('That is as big as a body gets');
      return;
    }
    if (d.gene >= 0) return update({ picked: d.gene });
    add(d.part);
  };

  const add = (part: PartName) => {
    const spot = freeSpot(body, part, PART_FACES[part].angle);
    const next = withPart(genome, part, spot, FRESH_TUNE[part]);
    if (next) commit(next, next[0]! - 1);
    else notify('That is as big as a body gets');
  };

  const letGo = () => {
    // Leaves want light; everybody else will find their way.
    const header = game.snapshot?.header;
    const [x, y] = header ? [header[8]!, header[9]!] : [0, 0];
    game.closeSketch();
    void game.release(genome, name.trim() || 'Newcomer', x + 6, y - 4);
  };

  return (
    <section
      class="sketchbook"
      aria-label="Sketchbook"
      onPointerMove={hover}
      onPointerUp={drop}
      onPointerCancel={drop}
    >
      <div
        class="easel"
        onPointerDown={(event) => {
          const cell = cellAt(event.clientX, event.clientY);
          if (!cell) return update({ picked: -1 });
          update({ picked: cell.gene });
          if (cell.gene > 0) grab(event, cell.part, cell.gene);
        }}
        onWheel={(event) => {
          if (picked < 0) return;
          const { radius } = geneOf(genome, picked);
          update({
            genome: withGene(genome, picked, { radius: radius * Math.exp(-event.deltaY * 0.001) }),
          });
        }}
      />
      <Rings body={body} picked={picked} />

      <header class="title">
        <IconButton
          icon="close"
          label="Back to the drop"
          hotkey="esc"
          tip="below"
          class="card"
          onClick={() => game.closeSketch()}
        />
        <input
          value={name}
          maxLength={28}
          spellcheck={false}
          aria-label="Name"
          onInput={(event) => update({ name: event.currentTarget.value })}
        />
      </header>

      <div class="parts card" role="group" aria-label="Parts">
        {TRAY.map((part) => (
          <button
            key={part}
            type="button"
            data-tip={PART_FACES[part].about}
            data-side="right"
            onPointerDown={(event) => {
              event.currentTarget.releasePointerCapture(event.pointerId);
              grab(event, part, -1);
            }}
            onClick={(event) => {
              // Presses of the enter key; pointers have their own way.
              if (event.detail === 0) add(part);
            }}
          >
            <PartPicture part={part} size={54} />
            <span>{PART_FACES[part].label}</span>
          </button>
        ))}
      </div>

      <div class="details">
        {picked >= 0 && picked < genome[0]! && <Picked genome={genome} picked={picked} />}
        <Paint genome={genome} />
      </div>

      <footer>
        <p class="advice">
          {food} <b>{advice}</b>
        </p>
        <div class="bench card">
          <Models genome={genome} />
          <div class="actions">
            <IconButton
              icon="undo"
              label="Undo"
              onClick={() => {
                const before = past.at(-1);
                if (before) update({ genome: before, past: past.slice(0, -1), picked: -1 });
              }}
            />
            <IconButton
              icon="dice"
              label="Let chance have a go"
              onClick={() => commit(game.core.mutate(genome, randomSeed(), 1.6), -1)}
            />
            <IconButton
              icon="jar"
              label="Keep it in a jar"
              onClick={() => game.keepInJar(genome, name)}
            />
            <button type="button" class="text-button main" onClick={letGo}>
              <Icon name="release" size={20} /> Let it go
            </button>
          </div>
        </div>
      </footer>
      {ghost && (
        <div class="ghost" style={{ left: `${ghost.x}px`, top: `${ghost.y}px` }}>
          <PartPicture part={ghost.part} size={96} />
        </div>
      )}
    </section>
  );
}

/** Chalk circles around the part that is picked. They follow the living model. */
function Rings({ body, picked }: { body: Cell[]; picked: number }) {
  const game = useGame();
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    let frame = 0;
    const follow = () => {
      frame = requestAnimationFrame(follow);
      const cells = game.model?.cells;
      if (!cells) return;
      const { scale, x, y } = game.easel;
      for (const ring of ref.current!.children) {
        const at = Number(ring.getAttribute('data-cell')) * CELL_FLOATS;
        ring.setAttribute('cx', String(x + cells[at + 2]! * scale));
        ring.setAttribute('cy', String(y - cells[at + 3]! * scale));
        ring.setAttribute('r', String(cells[at + 4]! * scale + 7));
      }
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [game]);
  return (
    <svg ref={ref} class="rings" aria-hidden="true">
      {body.map((cell, i) => cell.gene === picked && <circle key={i} data-cell={i} />)}
    </svg>
  );
}

interface SliderProps {
  label: string;
  ends?: readonly [string, string];
  value: number;
  min: number;
  max: number;
  track?: string;
  onChange: (value: number) => void;
}

function Slider({ label, ends, value, min, max, track, onChange }: SliderProps) {
  const start = useRef<Genome | null>(null);
  return (
    <label class="slider">
      <span>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={(max - min) / 100}
        value={value}
        style={track ? { '--track': track } : undefined}
        // One drag is one step to undo.
        onPointerDown={() => {
          start.current = sketch.value!.genome;
        }}
        onInput={(event) => onChange(Number(event.currentTarget.value))}
        onChange={() => {
          if (start.current) commit(sketch.value!.genome, sketch.value!.picked, start.current);
          start.current = null;
        }}
      />
      {ends && (
        <small>
          <span>{ends[0]}</span>
          <span>{ends[1]}</span>
        </small>
      )}
    </label>
  );
}

function Picked({ genome, picked }: { genome: Genome; picked: number }) {
  const gene = geneOf(genome, picked);
  const { min, max } = PARTS.find((p) => p.name === gene.part)!;
  const face = PART_FACES[gene.part];
  const change = (next: Parameters<typeof withGene>[2]) => withGene(genome, picked, next);
  return (
    <div class="picked card">
      <h3>{face.label}</h3>
      <p>{face.about}</p>
      <Slider
        label="Size"
        value={gene.radius}
        min={min}
        max={max}
        onChange={(radius) => update({ genome: change({ radius }) })}
      />
      {face.tune && (
        <Slider
          label="Good for"
          ends={face.tune}
          value={gene.tune}
          min={0}
          max={1}
          onChange={(tune) => update({ genome: change({ tune }) })}
        />
      )}
      {picked > 0 && (
        <div class="actions">
          <button
            type="button"
            class="text-button"
            aria-pressed={gene.paired}
            onClick={() => {
              const angle = gene.paired || Math.abs(Math.sin(gene.angle)) > 0.3 ? gene.angle : 0.9;
              const next = change({ paired: !gene.paired, angle });
              commit(next);
            }}
          >
            {gene.paired ? 'Make it one' : 'Make it a pair'}
          </button>
          <button
            type="button"
            class="text-button"
            onClick={() => commit(withoutGene(genome, picked), -1)}
          >
            <Icon name="scissors" size={18} /> Cut off
          </button>
        </div>
      )}
    </div>
  );
}

const STOPS = 24;
const strip = (from: number, to: number) =>
  `linear-gradient(to right, ${Array.from({ length: STOPS + 1 }, (_, i) => css(from + ((to - from) * i) / STOPS)).join(', ')})`;
const RING = strip(0, 1);
const PATTERNS = ['Plain', 'Spots', 'Stripes', 'Line'];

function Paint({ genome }: { genome: Genome }) {
  const [hue, accent, pattern] = [genome[2]!, genome[3]!, genome[4]!];
  const kind = Math.min(3, Math.floor(pattern * 4));
  return (
    <div class="paint card">
      <Slider
        label="Colour"
        value={hue}
        min={0}
        max={1}
        track={RING}
        onChange={(value) => update({ genome: withField(genome, 'hue', value) })}
      />
      <Slider
        label="Second colour"
        value={accent}
        min={0.05}
        max={0.5}
        track={strip(hue + 0.05, hue + 0.5)}
        onChange={(value) => update({ genome: withField(genome, 'accent', value) })}
      />
      <div class="patterns" role="group" aria-label="Pattern">
        {PATTERNS.map((label, i) => (
          <button
            key={label}
            type="button"
            class="text-button"
            aria-pressed={kind === i}
            onClick={() => commit(withField(genome, 'pattern', (i + 0.5) / 4))}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Somebody to start from: a lone heart, the founders, and whatever was kept in jars. */
function Models({ genome }: { genome: Genome }) {
  const game = useGame();
  const start = (next: Genome, name: string) => {
    commit(next, -1, genome);
    update({ name });
  };
  return (
    <div class="models" role="group" aria-label="Start from" onWheel={sideways}>
      <button
        type="button"
        data-tip="Start from nothing"
        onClick={() => start(bareHeart(game.core), 'Newcomer')}
      >
        <PartPicture part="heart" size={46} />
      </button>
      {kept.value.map(({ id, name, genome: jarred }) => (
        <span key={id} class="kept">
          <button type="button" data-tip={name} onClick={() => start(jarred.slice(), name)}>
            <Portrait
              of={id}
              paint={(pixels) => game.portraits.ofGenome(jarred, pixels)}
              size={46}
            />
          </button>
          <button
            type="button"
            class="remove"
            aria-label={`Empty the jar of ${name}`}
            onClick={() => game.setKept(kept.value.filter((k) => k.id !== id))}
          >
            <Icon name="close" size={10} />
          </button>
        </span>
      ))}
      {FOUNDERS.map((founder, i) => (
        <button
          key={founder}
          type="button"
          data-tip={FOUNDER_NAMES[founder]}
          onClick={() => start(game.core.sketch(i, randomSeed()), FOUNDER_NAMES[founder])}
        >
          <Portrait
            of={founder}
            paint={(pixels) => game.portraits.ofFounder(founder, pixels)}
            size={46}
          />
        </button>
      ))}
    </div>
  );
}

const FOUNDER_NAMES: Record<(typeof FOUNDERS)[number], string> = {
  flower: 'Flower',
  mushroom: 'Mushroom',
  sipper: 'Sipper',
  lantern: 'Lantern',
  grazer: 'Nibbler',
  snail: 'Snail',
  urchin: 'Urchin',
  leech: 'Leech',
  hunter: 'Snapper',
  eel: 'Eel',
  picker: 'Picker',
  drifter: 'Oddity',
};
