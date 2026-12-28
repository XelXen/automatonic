import { useSignalEffect } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { panel, selected, shelf, sketch, welcome } from '../game/state';
import { IconButton } from './Button';

/** Seconds after which the note has surely been read. */
const LONG_ENOUGH = 45;

const leave = () => {
  welcome.value = false;
};

/** A note for whoever is here for the first time. It leaves as soon as it was understood. */
export function Welcome() {
  useSignalEffect(() => {
    if (shelf.value || selected.value || panel.value || sketch.value) leave();
  });
  useEffect(() => {
    const timer = setTimeout(leave, LONG_ENOUGH * 1000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <aside class="welcome card">
      <p>
        <b>This world runs by itself.</b>
        <span>Open a jar to change it, or click a creature to meet it.</span>
      </p>
      <IconButton icon="close" label="Got it" tip="left" onClick={leave} />
      <svg viewBox="0 0 40 44" class="arrow" aria-hidden="true">
        <path d="M31 2C35 17 27 30 10 37M20 40 9 37.500 13 26" />
      </svg>
    </aside>
  );
}
