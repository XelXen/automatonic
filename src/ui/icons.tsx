/** Small drawings, all on the same 24 by 24 grid and with the same pen. */
import type { ComponentChildren } from 'preact';
import type { InkKey } from '../sim/schema';

/** Plain strings are paths. */
type Drawing = string | ComponentChildren;

const dot = (x: number, y: number, r = 1.2) => (
  <circle cx={x} cy={y} r={r} fill="currentColor" stroke="none" />
);
const ring = (x: number, y: number, r: number, props: Record<string, unknown> = {}) => (
  <circle cx={x} cy={y} r={r} {...props} />
);

const RAYS =
  'M12 2.6v2.3M12 19.1v2.3M2.6 12h2.3M19.1 12h2.3M5.4 5.4 7 7M17 17l1.6 1.6M18.6 5.4 17 7M7 17l-1.6 1.6';
const HEART =
  'M12 20.2C5.6 15.6 3.2 12 3.2 8.7A4.5 4.5 0 0 1 12 7.2a4.5 4.5 0 0 1 8.8 1.5c0 3.3-2.4 6.9-8.8 11.5z';
const DROP = 'M12 2.8c3.9 4.9 6.6 8 6.6 11.4a6.6 6.6 0 0 1-13.2 0C5.4 10.8 8.1 7.7 12 2.8z';

const drawings = {
  // Time
  pause: <path d="M8.4 5v14M15.6 5v14" stroke-width="3.4" />,
  play: (
    <path
      d="M8 5.2c0-.8.8-1.2 1.5-.8l9.3 6.7c.6.4.6 1.4 0 1.8l-9.3 6.7c-.7.4-1.5 0-1.5-.8z"
      fill="currentColor"
    />
  ),
  faster: (
    <path
      d="M4 6.4c0-.7.7-1 1.3-.6L12 11v-4.6c0-.7.7-1 1.3-.6l7.2 5.5c.5.4.5 1 0 1.4l-7.2 5.5c-.6.4-1.3.1-1.3-.6V13l-6.7 5.2c-.6.4-1.3.1-1.3-.6z"
      fill="currentColor"
    />
  ),
  fastest: (
    <path
      d="M2.6 7.6c0-.7.6-1 1.1-.6L8.8 11V7.6c0-.7.6-1 1.1-.6L15 11V7.6c0-.7.6-1 1.1-.6l5.2 4.2c.4.4.4 1.2 0 1.6L16.1 17c-.5.4-1.1.1-1.1-.6V13l-5.1 4c-.5.4-1.1.1-1.1-.6V13l-5.1 4c-.5.4-1.1.1-1.1-.6z"
      fill="currentColor"
    />
  ),
  flatOut: (
    <>
      <path d="M13.5 10.5 21 3M10 9 15.5 3.5M15 14l5.5-5.5" />
      <path
        d="M12.8 11.2c2 2 2.3 4.7.6 6.9-2 2.5-5.6 2.9-8 1-2.5-2-2.8-5.5-.9-7.9 2.1-2.5 5.9-2.4 8.3 0z"
        fill="currentColor"
      />
    </>
  ),

  // Tools
  look: (
    <>
      <path d="M2.5 12C5 7.8 8.3 5.8 12 5.8s7 2 9.5 6.2c-2.5 4.2-5.8 6.2-9.5 6.2S5 16.2 2.5 12z" />
      <circle cx="12" cy="12" r="3.2" fill="currentColor" stroke="none" />
    </>
  ),
  feed: (
    <>
      <path d="M5 4.5c2.5-1.5 6.5-1.2 8.3 1L15 7.7c1 1.3.8 2.7-.5 3.6l-3 2c-1.3.8-2.7.6-3.6-.6L5.3 9.2C4 7.5 3.7 5.5 5 4.5z" />
      {dot(13.5, 16.5)}
      {dot(17.5, 13.5)}
      {dot(18.5, 18.5, 1.5)}
      {dot(12, 20.5, 1)}
    </>
  ),
  stir: 'M12 12.3c.3-1.5 2.6-1.2 2.6.8 0 2.7-4.9 3-5.4-.4C8.6 8.5 14.9 6.8 17.2 10.6c2.7 4.7-1.7 9.4-6.3 8.8C5.5 18.7 2.8 13.4 5 8.7 7 4.6 11.7 3 16 4.4',
  strike: (
    <path
      d="M13.8 2.8 5.6 13.2c-.3.4 0 .9.5.9h4.7l-1.3 7c-.1.5.4.7.7.3l8.3-10.9c.3-.4 0-.9-.5-.9h-4.7l1.3-6.5c.1-.5-.5-.7-.8-.3z"
      fill="currentColor"
      fill-opacity=".22"
    />
  ),
  release: (
    <>
      <path d="M12 2.8v7.7M8.8 7.7 12 10.9l3.2-3.2" />
      <path d="M3 14.5c1.5-1.3 3-1.3 4.5 0s3 1.3 4.5 0 3-1.3 4.5 0 3 1.3 4.5 0M5.5 19c1.1-1 2.2-1 3.3 0s2.2 1 3.2 0 2.2-1 3.3 0 2.2 1 3.2 0" />
    </>
  ),

  // Menu
  recipes: (
    <>
      <path d="M9.5 3.2h5M10.5 3.2v5L4.9 17.6c-.9 1.6.1 3.2 1.9 3.2h10.4c1.8 0 2.8-1.6 1.9-3.2L13.5 8.2v-5" />
      <path d="M7.3 14.5c1.5-1 3-1 4.7 0s3.2 1 4.7 0" />
      {dot(10, 17.8, 0.9)}
      {dot(14, 17.2, 0.9)}
    </>
  ),
  sketch: (
    <>
      <path d="m4 20 1.1-4.5L16 4.6c.9-.9 2.3-.9 3.2 0l.2.2c.9.9.9 2.3 0 3.2L8.5 18.9z" />
      <path d="m14.2 6.5 3.3 3.3" />
    </>
  ),
  story: (
    <>
      <path d="M3 8.5c4 0 5-4 9-4s5 2.5 9 2.5" />
      <path d="M3 12.5c4 0 5.5-2.5 9-1s5 3 9 2" />
      <path d="M3 16.5c4 0 5.5 1 9 2s5 1.5 9 1.5" />
    </>
  ),
  brush: (
    <>
      <path d="M20.5 3.5c-4 1.5-8.3 5.2-10.5 9l2.3 2.3c3.7-2.3 7-6.8 8.2-11.3z" />
      <path
        d="M9 13.5c-2.7-.3-4 1.5-4.3 3.5-.2 1.5-1 2.5-2.2 3 3.5 1.2 8.7.5 8.8-4.2"
        fill="currentColor"
        fill-opacity=".25"
      />
    </>
  ),
  pixels: (
    <path
      d="M9 4h6v3h3v3h2v5h-3v3h-3v2H9v-2H6v-3H4v-5h2V7h3zM9.2 10.5v2M14.8 10.5v2"
      stroke-linejoin="miter"
      stroke-linecap="butt"
    />
  ),
  sound: (
    <>
      <path d="M9 17.5V6l10-2v11" />
      <circle cx="6.5" cy="17.5" r="2.5" fill="currentColor" fill-opacity=".25" />
      <circle cx="16.5" cy="15" r="2.5" fill="currentColor" fill-opacity=".25" />
    </>
  ),
  silence: (
    <>
      <path d="M9 17.5V6l10-2v11" opacity=".45" />
      <circle cx="6.5" cy="17.5" r="2.5" opacity=".45" />
      <circle cx="16.5" cy="15" r="2.5" opacity=".45" />
      <path d="m4 4 16.5 16.5" />
    </>
  ),
  share: 'M21 3 2.8 10.2c-.5.2-.5.9 0 1.1l6.7 2.6 2.7 6.9c.2.5.9.5 1.1 0zM21 3 9.5 13.9',
  help: (
    <>
      <path
        d="M8 8.7C8 6.3 9.7 4.7 12 4.7s4.2 1.5 4.2 3.7c0 3-4.1 3.3-4.1 6.4"
        stroke-width="2.2"
      />
      {dot(12, 19, 1.5)}
    </>
  ),
  close: 'M6 6l12 12M18 6 6 18',
  tour: (
    <>
      <path d="M3 8.5c0-1.1.9-2 2-2h9c1.1 0 2 .9 2 2v8c0 1.1-.9 2-2 2H5c-1.1 0-2-.9-2-2z" />
      <path d="m16 11 5-3v9l-5-3" fill="currentColor" fill-opacity=".25" />
    </>
  ),
  overview:
    'M4 9V5.5C4 4.7 4.7 4 5.5 4H9M15 4h3.5c.8 0 1.5.7 1.5 1.5V9M20 15v3.5c0 .8-.7 1.5-1.5 1.5H15M9 20H5.5c-.8 0-1.5-.7-1.5-1.5V15',

  // Cards and the sketchbook
  dice: (
    <>
      <path d="M5.5 7.2 11 4.3c.6-.3 1.4-.3 2 0l5.5 2.9c.6.3 1 1 1 1.7v6.2c0 .7-.4 1.4-1 1.7L13 19.7c-.6.3-1.4.3-2 0l-5.5-2.9c-.6-.3-1-1-1-1.7V8.9c0-.7.4-1.4 1-1.7zM5 8l7 3.7L19 8M12 11.7V20" />
      {dot(12, 7.6, 1.1)}
      {dot(8, 13.6, 1.1)}
      {dot(15.7, 12.5, 1)}
      {dot(15.7, 15.5, 1)}
    </>
  ),
  undo: 'M4.5 9.5h9.3c3.5 0 5.7 2.1 5.7 5s-2.2 5-5.7 5H8M8.5 5.5l-4 4 4 4',
  scissors: (
    <>
      <circle cx="6.5" cy="6.5" r="2.7" />
      <circle cx="6.5" cy="17.5" r="2.7" />
      <path d="M8.8 8 20 17.5M8.8 16 20 6.5" />
    </>
  ),
  jar: (
    <>
      <path d="M8 3.5h8v3H8zM8.5 6.5C6 8 5 9.7 5 12v5.5C5 19.4 6.3 20.5 8 20.5h8c1.7 0 3-1.1 3-3V12c0-2.3-1-4-3.5-5.5" />
      <path d="M5.3 13.2c2.2-1.2 4.4-1.2 6.7 0s4.5 1.2 6.7 0" />
    </>
  ),
  camera: (
    <>
      <path d="M4.5 8h3l1.7-2.5h5.6L16.5 8h3c.8 0 1.5.7 1.5 1.5v8c0 .8-.7 1.5-1.5 1.5h-15c-.8 0-1.5-.7-1.5-1.5v-8C3 8.7 3.7 8 4.5 8z" />
      <circle cx="12" cy="13.2" r="3.2" />
    </>
  ),
  link: 'M10 14c1.3 1.3 3.3 1.3 4.6 0l3.6-3.6c1.3-1.3 1.3-3.4 0-4.7s-3.4-1.3-4.7 0L12 7.2M14 10c-1.3-1.3-3.3-1.3-4.6 0l-3.6 3.6c-1.3 1.3-1.3 3.4 0 4.7s3.4 1.3 4.7 0L12 16.8',
  reset: 'M5 12a7 7 0 1 0 2.3-5.2M5 4.5v3.7h3.8',
  check: 'm4.5 12.8 4.8 4.7L19.5 6.5',
  heart: <path d={HEART} fill="currentColor" fill-opacity=".25" />,
};

export type IconName = keyof typeof drawings;

function Pen({ children, size = 24 }: { children: Drawing; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      stroke-width="1.9"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      {typeof children === 'string' ? <path d={children} /> : children}
    </svg>
  );
}

export function Icon({ name, size }: { name: IconName; size?: number }) {
  return <Pen size={size}>{drawings[name]}</Pen>;
}

/** Glyphs for the inks. Body parts have none, because they get their portrait. */
const glyphs: Partial<Record<InkKey, Drawing>> = {
  sun: (
    <>
      <circle cx="12" cy="12" r="4.3" class="wash" />
      <path d={RAYS} />
    </>
  ),
  sunSize: (
    <>
      <circle cx="12" cy="12" r="2.8" fill="currentColor" />
      {ring(12, 12, 6, { opacity: 0.7 })}
      {ring(12, 12, 9.3, { 'stroke-dasharray': '2.4 3.4' })}
    </>
  ),
  sunDrift: (
    <>
      <circle cx="8.5" cy="9" r="4" class="wash" />
      <path d="M6 18.5c4.5 2 9.5.5 13-5.5M19.5 17l-.4-4.2-4 1.2" />
    </>
  ),
  night: (
    <>
      <path d="M19.7 14.6A8.3 8.3 0 1 1 9.9 4.3a6.7 6.7 0 0 0 9.8 10.3z" class="wash" />
      {dot(17, 6, 1)}
    </>
  ),
  winter:
    'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.7 4.8 12 7l2.3-2.2M9.7 19.2 12 17l2.3 2.2M4.7 10.8l3-1-.7-3.1M19.3 13.2l-3 1 .7 3.1M4.7 13.2l3 1-.7 3.1M19.3 10.8l-3-1 .7-3.1',
  canopy: (
    <>
      <circle cx="7.3" cy="8" r="3.4" class="wash" />
      <circle cx="16.3" cy="6.8" r="2.3" class="wash" />
      <circle cx="14.3" cy="16" r="4.3" class="wash" />
      {dot(5.3, 16.5, 1.3)}
    </>
  ),
  dusk: (
    <>
      <path d="M6.5 16.5a5.5 5.5 0 0 1 11 0" class="wash" />
      <path d="M2.5 16.5h19M6 20h12M12 2.8v5M9.8 5.8 12 8l2.2-2.2" />
    </>
  ),
  size: (
    <>
      <path d={DROP} class="wash" />
      <path d="M8.8 14.5a3.3 3.3 0 0 0 2.5 3" />
    </>
  ),
  pools:
    'M10.3 9.3A4.7 4.7 0 1 0 10.3 14.7c1-.9 2.4-.9 3.4 0a4.7 4.7 0 1 0 0-5.4c-1 .9-2.4.9-3.4 0z',
  island: (
    <>
      <path d="M4 15.5c2.3 0 3.5-3 8-3s5.7 3 8 3" />
      <path d="M12 12.5c.3-2.5 0-4.5-.5-6.5M11.5 6C9.7 4 7.5 4 6 5.8M11.5 6c1.5-2.3 4-2.5 5.7-.7M11.5 6c-.8 1.3-1 2.3-1 3.5" />
      <path d="M3 19.5c1.5-1 3-1 4.5 0s3 1 4.5 0 3-1 4.5 0 3 1 4.5 0" />
    </>
  ),
  shore:
    'M9 3.5c2.5-1 3.5 1.3 5.5 1.3s3.7-.8 4.8 1-.8 3-.5 5 2.5 2.7 1.7 5-3 1.7-4.5 3-2.5 2.7-4.7 2-2.3-2.5-4.3-3-3.8-.2-4.2-2.5 1.7-3 1.5-5-1-3.3.3-4.5S7.3 4.2 9 3.5z',
  swirl:
    'M12 12.3c.3-1.5 2.6-1.2 2.6.8 0 2.7-4.9 3-5.4-.4C8.6 8.5 14.9 6.8 17.2 10.6c2.7 4.7-1.7 9.4-6.3 8.8C5.5 18.7 2.8 13.4 5 8.7 7 4.6 11.7 3 16 4.4',
  tide: 'M3 15.5c1.5-1.7 3-1.7 4.5 0s3 1.7 4.5 0 3-1.7 4.5 0 3 1.7 4.5 0M3 19.8c1.5-1.7 3-1.7 4.5 0s3 1.7 4.5 0 3-1.7 4.5 0 3 1.7 4.5 0M4 7.5h16M7 4.5l-3 3 3 3M17 4.5l3 3-3 3',
  eddies:
    'M7.3 8.8c0-1.3 2-1.1 2 .5 0 2.1-3.9 2.2-4.2-.3-.3-3.3 4.6-4.3 6.4-1.3M16.2 15.9c0-1.4 2.2-1.2 2.2.5 0 2.3-4.2 2.4-4.5-.3-.4-3.6 5-4.7 6.9-1.4 1.3 2.5.3 4.7-1.5 5.7M12.8 9.3c1.3 1.2 3.3 1 4.5 0',
  thickness: (
    <path
      d="M4 5h16v3.5c0 1.5-2.3 1.7-2.3 3.3s-2.2 1.7-2.2 0-1.7-1.3-1.7.7V18a1.8 1.8 0 0 1-3.6 0v-4.5c0-2.3-2-2.3-2.5-.7S5 14.5 5 12.5 4 10 4 8.5z"
      class="wash"
    />
  ),
  warmth: (
    <>
      <path d="M9.6 13.8V5.3a2.4 2.4 0 0 1 4.8 0v8.5a4.2 4.2 0 1 1-4.8 0z" />
      <path d="M12 9.5v7.5" stroke-width="2.8" />
      <path d="M17.5 6h2.3M17.5 9.5h2.3" />
    </>
  ),
  richness: (
    <>
      <path d="M12 20.5v-9" />
      <path d="M12 12.5c0-4 2.7-6.3 7.3-6.3 0 4.2-2.7 6.6-7.3 6.3z" class="wash" />
      <path d="M12 15c0-3-2.3-5-6.3-5 0 3.5 2.3 5.3 6.3 5z" class="wash" />
      <path d="M7 20.5h10" />
    </>
  ),
  plankton: (
    <>
      {ring(8, 8, 2.7)}
      {ring(16.3, 14.5, 3.3)}
      {dot(17, 6.5, 1.5)}
      {dot(7, 16.5, 1.7)}
      {dot(12.3, 11, 1)}
      {dot(11.5, 19.5, 1.1)}
      {dot(20.3, 9.8, 0.9)}
    </>
  ),
  blooms: (
    <>
      <path
        d="M7.3 18a4.3 4.3 0 0 1-.3-8.6 5.6 5.6 0 0 1 10.7 1.2A3.7 3.7 0 0 1 17 18z"
        class="wash"
      />
      {dot(9.5, 13.8, 1.1)}
      {dot(13, 11.5, 1.1)}
      {dot(14.5, 15, 1.1)}
    </>
  ),
  vents:
    'M4.5 20.5 7.3 14h9.4l2.8 6.5zM9 10.5c-1.3-1.5 1.3-2.5 0-4M12 9c-1.5-1.8 1.5-3 0-5M15 10.5c-1.3-1.5 1.3-2.5 0-4',
  carrion: (
    <>
      <path d="M3 12h13.5M16.5 12c0-2 1-3 2.3-3 1.5 0 2.4 1.3 2.4 3s-.9 3-2.4 3c-1.3 0-2.3-1-2.3-3zM6.5 8.8v6.4M9.8 8v8M13 8.8v6.4M3 12l-1-2.5M3 12l-1 2.5" />
      {dot(19, 11.5, 0.8)}
    </>
  ),
  flesh: (
    <>
      <path
        d="M19.5 5.3c2 2.2 1.7 5.7-.5 8-2 2-4.5 2-6.3 2.5-1.2.3-1.8 1-2.7.8-1-.2-2.2-1.3-2.5-2.4-.2-1 .4-1.6.7-2.8.4-1.8.4-4.2 2.4-6.2 2.4-2.3 6.7-2.2 8.9.1z"
        class="wash"
      />
      <path d="M8.5 15.5 6 18M6 18c-.6-.9-2-1-2.6 0s0 1.8 1 1.9c0 1.1 1 1.8 1.9 1.2S7 19 6 18z" />
    </>
  ),
  mutation:
    'M7.5 2.8C7.5 8 16.5 8 16.5 12s-9 4-9 9.2M16.5 2.8C16.5 8 7.5 8 7.5 12s9 4 9 9.2M8.7 5.5h6.6M8.7 18.5h6.6M9.5 12h5',
  complexity: (
    <>
      <circle cx="5.5" cy="17.5" r="2.3" class="wash" />
      {ring(13, 15, 3.7)}
      {ring(17.5, 9.5, 3)}
      {ring(12, 7.5, 3)}
    </>
  ),
  symmetry: (
    <>
      <path d="M12 5v14.5M12 7.5c-.5-1.7-1.3-2.9-2.3-3.7M12 7.5c.5-1.7 1.3-2.9 2.3-3.7" />
      <path
        d="M12 10.5C9.5 6 3.5 5.5 3.5 9.3c0 2.7 3.3 3.4 4.5 3.4-2.5.5-3 5.3.2 5.5 2 .1 3.3-2 3.8-4.2M12 10.5c2.5-4.5 8.5-5 8.5-1.2 0 2.7-3.3 3.4-4.5 3.4 2.5.5 3 5.3-.2 5.5-2 .1-3.3-2-3.8-4.2"
        class="wash"
      />
    </>
  ),
  lifespan: (
    <>
      <path d="M6.5 3h11M6.5 21h11M8 3c0 5 2.8 6.3 4 9 1.2-2.7 4-4 4-9M8 21c0-5 2.8-6.3 4-9 1.2 2.7 4 4 4 9" />
      <path d="M9.7 19.5c.5-1.5 1.3-2.3 2.3-3 1 .7 1.8 1.5 2.3 3z" fill="currentColor" />
    </>
  ),
  instinct: (
    <>
      <path d="M9 17.5h6M10 20.8h4M8.7 14.7a6 6 0 1 1 6.6 0c-.6.5-.8 1.3-.8 2.8h-5c0-1.5-.2-2.3-.8-2.8z" />
      <path d="M10 10.5 12 12l2-1.5M12 12v5" />
    </>
  ),
  strangers: (
    <>
      <path
        d="M4.5 10.5a7.5 7.5 0 0 1 15 0c-1.5-1.3-3.5-1.3-5 0-1.5-1.3-3.5-1.3-5 0-1.5-1.3-3.5-1.3-5 0z"
        class="wash"
      />
      <path d="M4.5 10.5 12 18l7.5-7.5M9.5 10.5 12 18l2.5-7.5" />
      {dot(12, 19.5, 1.8)}
    </>
  ),
  plague: (
    <>
      <circle cx="12" cy="12" r="5" class="wash" />
      <path d="M12 7V3.7M12 20.3V17M7 12H3.7M20.3 12H17M8.5 8.5 6.2 6.2M17.8 17.8l-2.3-2.3M15.5 8.5l2.3-2.3M6.2 17.8l2.3-2.3" />
      {[
        [12, 3.3],
        [12, 20.7],
        [3.3, 12],
        [20.7, 12],
        [6, 6],
        [18, 18],
        [18, 6],
        [6, 18],
      ].map(([x, y]) => dot(x!, y!, 1.2))}
      {dot(10.5, 11, 1)}
      {dot(13.7, 13.2, 1.1)}
    </>
  ),
  romance: <path d={HEART} class="wash" />,
  chaos: (
    <>
      <circle cx="15.3" cy="15.3" r="5" class="wash" />
      <path d="M10 10.5 3.5 4M8.5 14 3 8.5M14 8.5 8.5 3" />
      {dot(14, 14.5, 1)}
      {dot(17, 16.3, 1.2)}
    </>
  ),
};

export function Glyph({ ink, size }: { ink: InkKey; size?: number }) {
  return <Pen size={size}>{glyphs[ink]}</Pen>;
}

export const hasGlyph = (ink: InkKey) => ink in glyphs;
