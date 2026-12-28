/** The whole screen for the drop, which then stays awake although nobody touches it. */
import { shell } from './shell';
import { notify } from './state';

let filled = false;
let awake: WakeLockSentinel | null = null;

/** Fill the screen, or stop doing so. Without a wish it is the other way round. */
export async function fillScreen(on?: boolean) {
  if (shell) await shell.fillScreen(on);
  else if (on ?? !document.fullscreenElement) {
    await document.documentElement
      .requestFullscreen()
      .catch(() => notify('Full screen is not allowed here'));
  } else if (document.fullscreenElement) await document.exitFullscreen();
}

/** Watching is all there is to do here, so the screen must not take that for absence. */
async function stayAwake() {
  if (!filled || document.hidden || (awake && !awake.released)) return;
  try {
    awake = await navigator.wakeLock.request('screen');
  } catch {
    // Not every browser knows how, and an empty battery is a good reason to refuse.
  }
}

/** Notices when the screen is filled, whoever did it. */
export function watchScreen() {
  const settle = () => {
    // Sizes are rounded when a screen is scaled.
    const whole = innerWidth >= screen.width - 2 && innerHeight >= screen.height - 2;
    filled = shell ? whole : Boolean(document.fullscreenElement);
    if (filled) void stayAwake();
    else void awake?.release();
  };
  window.addEventListener('resize', settle);
  document.addEventListener('fullscreenchange', settle);
  // Browsers let go of the lock as soon as the page is behind another one.
  document.addEventListener('visibilitychange', settle);
  settle();
}
