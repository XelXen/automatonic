/** The shelf at the bottom: time, the five jars of ink, and things to touch with. */
import './shelf.css';
import { useSignal } from '@preact/signals';
import { SPEEDS } from '../game/input';
import { INK_KEYS, inksOf, USUAL } from '../game/recipe';
import {
  cargo,
  clock,
  levels,
  measured,
  paused,
  shelf,
  speed,
  type Tool,
  tool,
} from '../game/state';
import { css } from '../render/palette';
import { INKS, type InkKey } from '../sim/schema';
import { IconButton } from './Button';
import { useGame } from './context';
import { Glyph, Icon, type IconName } from './icons';
import { INK_FACES, JARS, type JarFace, wordFor } from './inks';
import { Vial } from './Vial';

export function Shelf() {
  const open = JARS.find((jar) => jar.name === shelf.value);
  return (
    <div class="shelf">
      {open && <Tray key={open.name} jar={open} />}
      <div class="board card">
        <Time />
        <div class="jars">
          {JARS.map((jar) => (
            <Jar key={jar.name} jar={jar} />
          ))}
        </div>
        <Tools />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------ time

const SPEED_BUTTONS: { icon: IconName; label: string }[] = [
  { icon: 'play', label: 'Real time' },
  { icon: 'faster', label: 'Fast' },
  { icon: 'fastest', label: 'Very fast' },
  { icon: 'flatOut', label: 'As fast as it goes' },
];

function Time() {
  const game = useGame();
  return (
    <div class="time" role="group" aria-label="Time">
      <Dial />
      <IconButton
        icon="pause"
        label="Pause"
        hotkey="space"
        pressed={paused.value}
        onClick={() => {
          paused.value = !paused.value;
        }}
      />
      {SPEED_BUTTONS.map(({ icon, label }, i) => (
        <IconButton
          key={icon}
          icon={icon}
          label={
            i === 3 && speed.value === SPEEDS[3]
              ? `${Math.round(measured.value)} times faster`
              : label
          }
          hotkey={`${i + 1}`}
          pressed={!paused.value && speed.value === SPEEDS[i]}
          onClick={() => game.setSpeed(SPEEDS[i]!)}
        />
      ))}
    </div>
  );
}

/** A little window on the sky: the sun goes round once a day, and the moon with it. */
function Dial() {
  const { day, night } = clock.value;
  return (
    <svg
      viewBox="0 0 48 48"
      class="dial"
      style={{ '--night': `${night * 100}%` }}
      aria-hidden="true"
    >
      <defs>
        <clipPath id="dial">
          <circle cx="24" cy="24" r="20" />
        </clipPath>
      </defs>
      <g clip-path="url(#dial)">
        <rect width="48" height="48" class="sky" />
        <g style={{ opacity: night }} fill="#fff6dc">
          <circle cx="14" cy="17" r="0.9" />
          <circle cx="33" cy="13" r="0.8" />
          <circle cx="25" cy="9" r="0.6" />
          <circle cx="37" cy="23" r="0.7" />
        </g>
        <g style={{ transform: `rotate(${day * 360}deg)`, transformOrigin: '24px 27px' }}>
          <circle cx="24" cy="13" r="5.5" class="sun" />
          <g transform="translate(24 41)">
            <circle r="5" fill="#f3ecd8" />
            <circle cx="-1.5" cy="1.2" r="1.3" fill="#d8cfbd" />
            <circle cx="1.8" cy="-1.4" r="0.9" fill="#d8cfbd" />
          </g>
        </g>
        <path d="M0 32c4-2.5 8-2.5 12 0s8 2.5 12 0 8-2.5 12 0 8 2.5 12 0v16H0z" class="sea" />
      </g>
      <circle cx="24" cy="24" r="20" class="rim" />
    </svg>
  );
}

// ------------------------------------------------------------------------------ jars

function Jar({ jar }: { jar: JarFace }) {
  const open = shelf.value === jar.name;
  const changes = Object.keys(inksOf(levels.value)).filter((k) => jar.inks.includes(k as InkKey));
  return (
    <button
      type="button"
      class="jar"
      aria-expanded={open}
      onClick={(event) => {
        shelf.value = open ? null : jar.name;
        if (event.detail > 0) event.currentTarget.blur();
      }}
      style={{
        '--light': css(jar.hue, 'light'),
        '--base': css(jar.hue, 'base'),
        '--deep': css(jar.hue, 'deep'),
      }}
    >
      <Bottle emblem={jar.name} />
      <span>{jar.label}</span>
      {changes.length > 0 && <i class="changes" title={`${changes.length} changed`} />}
    </button>
  );
}

const EMBLEMS: Record<JarFace['name'], InkKey> = {
  sky: 'sun',
  water: 'tide',
  food: 'richness',
  bodies: 'complexity',
  fate: 'mutation',
};

function Bottle({ emblem }: { emblem: JarFace['name'] }) {
  const clip = `bottle-${emblem}`;
  const glass =
    'M20 15v5c0 2.5-1.5 4-4.5 5.5C11 28 9 31 9 35.5V56c0 4.5 2.5 7 7 7h32c4.5 0 7-2.5 7-7V35.5c0-4.5-2-7.5-6.5-10C45.5 24 44 22.5 44 20v-5z';
  return (
    <svg viewBox="0 0 64 68" class="bottle" aria-hidden="true">
      <defs>
        <clipPath id={clip}>
          <path d={glass} />
        </clipPath>
      </defs>
      <path d={glass} class="glass" />
      <g clip-path={`url(#${clip})`}>
        <path
          d="M-32 33c8-3.5 16-3.5 24 0s16 3.5 24 0 16-3.5 24 0 16 3.5 24 0 16-3.5 24 0v40H-32z"
          class="wave back"
        />
        <path
          d="M-32 35c8-3.5 16-3.5 24 0s16 3.5 24 0 16-3.5 24 0 16 3.5 24 0 16-3.5 24 0v40H-32z"
          class="wave front"
        />
        <rect y="52" width="64" height="16" class="dregs" />
      </g>
      <path d="M14.5 37v14" class="shine" />
      <path d={glass} class="outline" />
      <path d="M22 4.5h20c1.2 0 2 .8 2 2V15H20V6.5c0-1.2.8-2 2-2z" class="cork" />
      <path d="M17.5 15h29" class="outline" />
      <g transform="translate(19.5 34) scale(1.04)" class="emblem">
        <rect x="-1.5" y="-1.5" width="27" height="27" rx="7" />
        <Glyph ink={EMBLEMS[emblem]} size={24} />
      </g>
    </svg>
  );
}

function Tray({ jar }: { jar: JarFace }) {
  const game = useGame();
  const attended = useSignal<InkKey | null>(null);
  const ink = attended.value;
  const index = ink ? INK_KEYS.indexOf(ink) : -1;
  const changed = jar.inks.some((key) => {
    const i = INK_KEYS.indexOf(key);
    return Math.round(levels.value[i]! * 100) !== Math.round(USUAL[i]! * 100);
  });
  return (
    <section class="tray card" aria-label={jar.label}>
      <header>
        <h2>{jar.label}</h2>
        <p>
          {ink ? (
            <>
              <b>
                {INK_FACES[ink].label}: {wordFor(ink, levels.value[index]!)}.
              </b>{' '}
              {INKS[index]!.about}
            </>
          ) : (
            jar.about
          )}
        </p>
        <button
          type="button"
          class="text-button"
          disabled={!changed}
          onClick={() => {
            for (const key of jar.inks) {
              const i = INK_KEYS.indexOf(key);
              if (levels.value[i] !== USUAL[i]) game.setLevel(i, USUAL[i]!);
            }
          }}
        >
          <Icon name="reset" size={17} /> Put back
        </button>
      </header>
      <div class="vials" style={{ '--columns': columnsFor(jar.inks.length) }}>
        {jar.inks.map((key) => (
          <Vial
            key={key}
            ink={key}
            hue={jar.hue}
            onAttend={(k) => {
              attended.value = k;
            }}
          />
        ))}
      </div>
    </section>
  );
}

/** On small screens the vials stand in several even rows. */
function columnsFor(vials: number) {
  const rows = Math.ceil(vials / 7);
  return Math.ceil(vials / rows);
}

// ----------------------------------------------------------------------------- tools

const TOOLS: { name: Tool; icon: IconName; label: string; about: string }[] = [
  { name: 'look', icon: 'look', label: 'Look', about: 'Drag to move, click to meet somebody' },
  { name: 'feed', icon: 'feed', label: 'Feed', about: 'Sprinkle plankton' },
  { name: 'stir', icon: 'stir', label: 'Stir', about: 'Drag through the water' },
  { name: 'strike', icon: 'strike', label: 'Strike', about: 'Lightning. Mind your aim' },
];

function Tools() {
  const load = cargo.value;
  return (
    <div class="tools" role="group" aria-label="Touch the water">
      {TOOLS.map(({ name, icon, label, about }) => (
        <button
          key={name}
          type="button"
          class="tool"
          aria-pressed={tool.value === name}
          aria-label={label}
          aria-description={about}
          data-tip={about}
          onClick={(event) => {
            tool.value = name;
            if (event.detail > 0) event.currentTarget.blur();
          }}
        >
          <Icon name={icon} />
          <span>{label}</span>
        </button>
      ))}
      {load && (
        <button
          type="button"
          class="tool"
          aria-pressed={tool.value === 'release'}
          data-tip={`Drop a ${load.name} wherever you click`}
          onClick={() => {
            tool.value = 'release';
          }}
        >
          <Icon name="release" />
          <span>Drop</span>
        </button>
      )}
    </div>
  );
}
