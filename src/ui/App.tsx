import './base.css';
import { computed, useSignalEffect } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import type { Game } from '../game/game';
import { shell } from '../game/shell';
import {
  begun,
  clock,
  dark,
  hidden,
  idle,
  layout,
  near,
  notice,
  panel,
  safeArea,
  selected,
  shelf,
  sketch,
  tour,
  trouble,
  welcome,
} from '../game/state';
import { paperAt } from '../render/palette';
import { About } from './About';
import { IconButton } from './Button';
import { Census } from './Census';
import { Credits } from './Credits';
import { GameContext } from './context';
import { Menu } from './Menu';
import { Recipes } from './Recipes';
import { Share } from './Share';
import { Shelf } from './Shelf';
import { Sketchbook } from './Sketchbook';
import { Specimen } from './Specimen';
import { Story } from './Story';
import { Welcome } from './Welcome';
import { Caption, Whispers } from './Whispers';
import { Wordmark } from './Wordmark';

/** Seconds without a touch after which the interface steps back. */
const PATIENCE = 7;
/** What the shelf takes away from the drop, and an open jar on top of it. */
const SHELF = { wide: 104, narrow: 170, low: 66 };
const TRAY = { wide: 296, narrow: 280, low: 176 };
/** The same for the card of a creature, which lies above the shelf or on the right. */
const CARD = {
  wide: { above: 0, right: 330 },
  narrow: { above: 218, right: 0 },
  low: { above: 0, right: 388 },
};

/** The sketchbook always lies in the sun. */
const paper = computed(() => paperAt(sketch.value ? 0 : clock.value.night));

export function App({ game }: { game: Game }) {
  useIdle();
  useSignalEffect(() => {
    void shell?.matchPaper(paper.value);
  });
  useSignalEffect(() => {
    const quiet = hidden.value || idle.value;
    const fit = layout.value;
    const card = selected.value ? CARD[fit] : { above: 0, right: 0 };
    // Whoever turns a knob wants to see what it does.
    const tray = shelf.value ? Math.min(TRAY[fit], innerHeight * 0.4) : 0;
    const safe = safeArea();
    game.setInsets({
      top: safe.top + (fit === 'narrow' && !quiet ? 116 : 10),
      bottom: safe.bottom + (quiet ? 10 : SHELF[fit] + Math.max(tray, card.above)),
      left: safe.left,
      right: safe.right + card.right,
    });
  });

  const mode = [
    dark.value && 'dark',
    near.value && 'near',
    idle.value && 'idle',
    hidden.value && 'hidden',
    !begun.value && 'waiting',
    sketch.value && 'sketching',
  ];
  return (
    <GameContext.Provider value={game}>
      <div class={`app ${mode.filter(Boolean).join(' ')}`}>
        <Wordmark />
        <Menu />
        <Census />
        <Whispers />
        <Caption />
        <Specimen />
        <Shelf />
        {begun.value && welcome.value && <Welcome />}
        <Sketchbook />
        {panel.value === 'recipes' && <Recipes />}
        {panel.value === 'story' && <Story />}
        {panel.value === 'share' && <Share />}
        {panel.value === 'about' && <About />}
        {panel.value === 'credits' && <Credits />}
        {hidden.value && (
          <IconButton
            icon="look"
            label="Bring everything back"
            hotkey="H"
            tip="left"
            class="show-again"
            onClick={() => {
              hidden.value = false;
            }}
          />
        )}
        {notice.value && (
          <p class="notice card" key={notice.value.id} role="status">
            {notice.value.text}
          </p>
        )}
        {trouble.value && (
          <p class="trouble card" role="alert">
            Something broke: {trouble.value}. <a href="./">Start over</a>
          </p>
        )}
      </div>
    </GameContext.Provider>
  );
}

/** Notice when nobody touches anything, so that the drop can have the whole screen. */
function useIdle() {
  useEffect(() => {
    let last = performance.now();
    const stir = () => {
      last = performance.now();
      if (idle.value) idle.value = false;
    };
    const events = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'focusin'] as const;
    for (const name of events) window.addEventListener(name, stir, { passive: true });
    const timer = setInterval(() => {
      const reading = panel.value || welcome.value || (selected.value && !tour.value);
      const busy = reading || shelf.value || sketch.value;
      idle.value = !busy && performance.now() - last > PATIENCE * 1000;
    }, 500);
    return () => {
      for (const name of events) window.removeEventListener(name, stir);
      clearInterval(timer);
    };
  }, []);
}
