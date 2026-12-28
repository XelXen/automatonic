import './paper.css';
import { useEffect, useRef } from 'preact/hooks';
import { dayOf } from '../game/chronicle';
import { INK_KEYS } from '../game/recipe';
import { clock, levels } from '../game/state';

/** The name of the game. It watches the pointer, and blinks. */
export function Wordmark() {
  const root = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const look = (event: PointerEvent) => {
      for (const eye of root.current!.querySelectorAll<SVGElement>('.eye')) {
        const box = eye.getBoundingClientRect();
        const [dx, dy] = [
          event.clientX - box.x - box.width / 2,
          event.clientY - box.y - box.height / 2,
        ];
        const d = Math.hypot(dx, dy) || 1;
        // Eyes turn a lot for small movements nearby and little for those far away.
        const reach = (1 - Math.exp(-d / 160)) / d;
        eye.style.setProperty('--dx', String(dx * reach));
        eye.style.setProperty('--dy', String(dy * reach));
      }
    };
    window.addEventListener('pointermove', look);
    return () => window.removeEventListener('pointermove', look);
  }, []);
  return (
    <header class="wordmark">
      <h1 ref={root} aria-label="Automatonic">
        <span aria-hidden="true">
          Aut
          <Eye />
          mat
          <Eye />
          nic
        </span>
      </h1>
      <Calendar />
    </header>
  );
}

function Eye() {
  return (
    <svg viewBox="0 0 30 30" class="eye" aria-hidden="true">
      <circle cx="15" cy="15" r="12.6" class="white" />
      <g class="pupil">
        <circle cx="15" cy="15" r="7" />
        <circle cx="17.6" cy="12.2" r="2.3" class="glint" />
      </g>
      <path d="M2.4 15a12.6 12.6 0 0 1 25.2 0" class="lid" />
      <circle cx="15" cy="15" r="12.6" class="rim" />
    </svg>
  );
}

const HOURS: readonly [until: number, name: string][] = [
  [0.06, 'noon'],
  [0.21, 'afternoon'],
  [0.31, 'dusk'],
  [0.46, 'night'],
  [0.54, 'midnight'],
  [0.69, 'night'],
  [0.79, 'dawn'],
  [0.94, 'morning'],
  [1, 'noon'],
];
const SEASONS: readonly [until: number, name: string][] = [
  [0.125, 'summer'],
  [0.375, 'autumn'],
  [0.625, 'winter'],
  [0.875, 'spring'],
  [1, 'summer'],
];
const nameAt = (table: typeof HOURS, phase: number) => table.find(([until]) => phase <= until)![1];

function Calendar() {
  const { time, day, year } = clock.value;
  const level = (key: 'night' | 'winter') => levels.value[INK_KEYS.indexOf(key)]!;
  const parts = [`Day ${dayOf(time)}`];
  // There is no point in naming what does not change anything.
  if (level('winter') > 0) parts.push(nameAt(SEASONS, year));
  if (level('night') > 0) parts.push(nameAt(HOURS, day));
  return <p class="calendar">{parts.join('  ·  ')}</p>;
}
