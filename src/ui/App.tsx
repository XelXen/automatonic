import './base.css';
import { useSignalEffect } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import type { Game } from '../game/game';
import {
  begun,
  dark,
  hidden,
  idle,
  narrow,
  near,
  notice,
  panel,
  selected,
  shelf,
  sketch,
  tour,
  trouble,
  welcome,
} from '../game/state';
import { About } from './About';
import { IconButton } from './Button';
import { Census } from './Census';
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

export function App({ game }: { game: Game }) {
  useIdle();
  useSignalEffect(() => {
    const quiet = hidden.value || idle.value;
    const slim = narrow.value;
    game.setInsets({
      top: slim && !quiet ? 116 : 10,
      bottom: quiet ? 10 : slim ? 170 : 104,
      left: 0,
      right: selected.value && !slim ? 330 : 0,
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
    for (const name of events) addEventListener(name, stir, { passive: true });
    const timer = setInterval(() => {
      const reading = panel.value || welcome.value || (selected.value && !tour.value);
      const busy = reading || shelf.value || sketch.value;
      idle.value = !busy && performance.now() - last > PATIENCE * 1000;
    }, 500);
    return () => {
      for (const name of events) removeEventListener(name, stir);
      clearInterval(timer);
    };
  }, []);
}
