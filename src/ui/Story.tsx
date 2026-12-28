import { useEffect, useRef, useState } from 'preact/hooks';
import { dayOf, type Topic } from '../game/chronicle';
import { DIET_WORDS } from '../game/creature';
import { chronicle, living, panel } from '../game/state';
import { css } from '../render/palette';
import { useGame } from './context';
import { type Painted, paintRiver } from './river';
import { Sheet } from './Sheet';

/** The history of the drop: a river of families, and the chronicle below it. */
export function Story() {
  const game = useGame();
  const canvas = useRef<HTMLCanvasElement>(null);
  const painted = useRef<Painted | null>(null);
  const [focus, setFocus] = useState<ReturnType<Painted['at']>>(null);
  const [spot, setSpot] = useState({ x: 0, y: 0 });
  // The table of the living changes a few times a second, and with it the river.
  const now = living.value;
  useEffect(() => {
    painted.current = paintRiver(canvas.current!, game.river, game.book, focus?.species.id ?? 0);
  }, [now, focus, game]);

  const entries = chronicle.value.toReversed();
  return (
    <Sheet title="The story so far" class="story">
      <div class="river">
        <canvas
          ref={canvas}
          onPointerMove={(event) => {
            const { offsetX: x, offsetY: y } = event;
            setSpot({ x, y });
            const found = painted.current?.at(x, y) ?? null;
            if (found?.species !== focus?.species || found?.count !== focus?.count) setFocus(found);
          }}
          onPointerLeave={() => setFocus(null)}
          onClick={() => {
            if (!focus || focus.species.extinct) return;
            panel.value = null;
            game.meetSpecies(focus.species.id);
          }}
        />
        {game.river.moments.length < 2 && (
          <p class="hint">Nothing to tell yet. Give them a moment.</p>
        )}
        {focus && (
          <p
            class="flag"
            style={{ left: `${spot.x}px`, top: `${spot.y}px`, '--dot': css(focus.species.hue) }}
          >
            <b>{focus.species.name}</b>
            {focus.count} on day {dayOf(focus.time)}. {DIET_WORDS[focus.species.diet].does}.
            {focus.species.extinct && ' Gone now.'}
          </p>
        )}
      </div>
      <ol class="entries">
        {entries.map(({ id, time, topic, text, species }) => (
          <li key={id} style={{ '--dot': species ? css(game.book.hueOf(species)) : 'transparent' }}>
            <time>Day {dayOf(time)}</time>
            <i class={MARKS[topic]} />
            <span>{text}</span>
          </li>
        ))}
        {entries.length === 0 && <li class="hint">The book is still empty.</li>}
      </ol>
    </Sheet>
  );
}

const MARKS: Record<Topic, string> = {
  arrival: 'open',
  split: 'full',
  end: 'crossed',
  record: 'full',
  peril: 'open',
  hand: 'open',
};
