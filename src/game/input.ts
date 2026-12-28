/** Mouse, touch and keyboard on the picture itself, and links pasted into the address. */
import type { Game } from './game';
import { decode } from './recipe';
import { fillScreen, watchScreen } from './screen';
import { shell } from './shell';
import {
  hidden,
  hovered,
  idle,
  panel,
  paused,
  shelf,
  sketch,
  sound,
  style,
  tool,
  tour,
} from './state';

export const SPEEDS = [1, 4, 16, Number.POSITIVE_INFINITY] as const;
/** Movement in pixels that turns a click into a drag. */
const SLACK = 5;

export function listen(game: Game) {
  const { canvas, camera } = game;
  const fingers = new Map<number, { x: number; y: number }>();
  let start = { x: 0, y: 0 };
  let last = { x: 0, y: 0, at: 0 };
  let moved = false;
  let drift = { x: 0, y: 0 };

  const manual = () => {
    tour.value = false;
  };

  canvas.addEventListener('pointerdown', (event) => {
    if (sketch.value) return;
    // Fingers do not hover: the first touch after a while only brings the tools back, for
    // nobody remembers that they were holding the lightning.
    if (idle.value && event.pointerType === 'touch' && tool.value !== 'look') return;
    canvas.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    start = { x: event.clientX, y: event.clientY };
    last = { ...start, at: event.timeStamp };
    moved = fingers.size > 1;
    drift = { x: 0, y: 0 };
    shelf.value = null;
    if (fingers.size === 1) game.touch(event.clientX, event.clientY, 0, 0, true);
  });

  canvas.addEventListener('pointermove', (event) => {
    if (sketch.value) return;
    const finger = fingers.get(event.pointerId);
    if (!finger) {
      hovered.value = tool.value === 'look' ? game.creatureAt(event.clientX, event.clientY) : 0;
      return;
    }
    const [dx, dy] = [event.clientX - finger.x, event.clientY - finger.y];
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > SLACK) moved = true;
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()] as [typeof finger, typeof finger];
      const before = Math.hypot(a.x - b.x, a.y - b.y);
      [finger.x, finger.y] = [event.clientX, event.clientY];
      const after = Math.hypot(a.x - b.x, a.y - b.y);
      manual();
      camera.pan(dx / 2, dy / 2);
      if (before > 0) camera.zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, after / before);
      return;
    }
    [finger.x, finger.y] = [event.clientX, event.clientY];
    if (!moved) return;
    if (tool.value === 'look') {
      manual();
      game.follow(0);
      camera.pan(dx, dy);
      const dt = Math.max(1, event.timeStamp - last.at) / 1000;
      drift = { x: drift.x * 0.6 + (dx / dt) * 0.4, y: drift.y * 0.6 + (dy / dt) * 0.4 };
    } else {
      game.touch(event.clientX, event.clientY, dx, dy, false);
    }
    last = { x: event.clientX, y: event.clientY, at: event.timeStamp };
  });

  const release = (event: PointerEvent) => {
    if (!fingers.delete(event.pointerId)) return;
    if (!moved && tool.value === 'look') game.pick(event.clientX, event.clientY);
    // A flick keeps gliding for a moment.
    if (moved && tool.value === 'look' && event.timeStamp - last.at < 60) {
      camera.pan(drift.x * 0.12, drift.y * 0.12);
    }
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', (event) => fingers.delete(event.pointerId));
  canvas.addEventListener('pointerleave', () => {
    hovered.value = 0;
  });

  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      if (sketch.value) return;
      manual();
      const lines = event.deltaMode === 1 ? 16 : 1;
      // Pinching a touchpad arrives as small steps with the control key held.
      const strength = event.ctrlKey ? 0.012 : 0.0016;
      const factor = Math.exp(-event.deltaY * lines * strength);
      if (game.following) camera.aim(camera.goal.x, camera.goal.y, camera.goal.scale * factor);
      else camera.zoomAt(event.clientX, event.clientY, factor);
    },
    { passive: false },
  );
  // The menu of the browser is of no use on a drop, and has no place at all in the app.
  const place = shell ? window : canvas;
  place.addEventListener('contextmenu', (event) => {
    if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
  });
  watchScreen();

  window.addEventListener('hashchange', () => {
    const recipe = decode(location.hash);
    if (recipe) game.create(recipe);
  });

  window.addEventListener('keydown', (event) => {
    const typing =
      event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
    if (typing || event.ctrlKey || event.metaKey || event.altKey) return;
    const onSlider = event.target instanceof HTMLElement && event.target.role === 'slider';
    const key = event.key.toLowerCase();
    const step = 60;
    const keys: Record<string, () => void> = {
      ' ': () => {
        paused.value = !paused.value;
      },
      '1': () => game.setSpeed(SPEEDS[0]),
      '2': () => game.setSpeed(SPEEDS[1]),
      '3': () => game.setSpeed(SPEEDS[2]),
      '4': () => game.setSpeed(SPEEDS[3]),
      t: () => {
        tour.value = !tour.value;
      },
      p: () => {
        style.value = style.value === 'pixel' ? 'painted' : 'pixel';
      },
      m: () => {
        sound.value = !sound.value;
      },
      h: () => {
        hidden.value = !hidden.value;
      },
      f: () => void fillScreen(),
      n: () => game.newDrop(),
      '0': () => game.showAll(),
      '+': () => camera.aim(camera.goal.x, camera.goal.y, camera.goal.scale * 1.3),
      '=': () => camera.aim(camera.goal.x, camera.goal.y, camera.goal.scale * 1.3),
      '-': () => camera.aim(camera.goal.x, camera.goal.y, camera.goal.scale / 1.3),
      escape: () => {
        if (sketch.value) game.closeSketch();
        else if (hidden.value) hidden.value = false;
        else if (panel.value) panel.value = null;
        else if (shelf.value) shelf.value = null;
        else if (tool.value !== 'look') tool.value = 'look';
        else if (game.following) game.follow(0);
        // Browsers do this by themselves.
        else if (shell) void fillScreen(false);
      },
    };
    if (shell) keys.f11 = () => void fillScreen();
    const arrows: Record<string, [number, number]> = {
      arrowleft: [step, 0],
      arrowright: [-step, 0],
      arrowup: [0, step],
      arrowdown: [0, -step],
    };
    const arrow = arrows[key];
    if (arrow && !onSlider && !sketch.value) {
      manual();
      game.follow(0);
      camera.pan(...arrow);
      event.preventDefault();
    } else if (keys[key] && !(key === ' ' && event.target instanceof HTMLButtonElement)) {
      keys[key]();
      event.preventDefault();
    }
  });
}
