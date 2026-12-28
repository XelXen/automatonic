/**
 * Decides how many pixels to paint. Too many and the picture stutters; too few and it is
 * softer than it needs to be. So this starts with a number that most machines can handle
 * and then feels its way: down when frames come late, up again when they do not.
 */

/** Pixels that an ordinary laptop paints in time: a little less than 2560 × 1200. */
export const USUAL_PIXELS = 3_000_000;
const FEWEST_PIXELS = 900_000;
/** Seconds between frames, on average, at which movement starts to look jerky. */
const JERKY = 1 / 50;
/** How many frames to watch before deciding anything. */
const WATCH = 45;
/** So few are enough to see that more pixels were too many. */
const GLANCE = 12;
/** Frames right after a change, which are late because of the change. */
const SETTLE = 6;
/** Rounds of watching to wait after a change that did not help, the first time. */
const PATIENCE = 40;

export class Sharpness {
  private frames = -SETTLE;
  private time = 0;
  /** The last number of pixels that we were content with, and how that went. */
  private trial: { from: number; pace: number } | null = null;
  /** Rounds without trouble, rounds until we may try something, and how often that failed. */
  private calm = 0;
  private wait = 0;
  private failures = 0;

  constructor(public pixels = USUAL_PIXELS) {}

  /** Take note that a frame took `elapsed` seconds, when `most` pixels would be ideal. */
  observe(elapsed: number, most: number) {
    // Nobody was looking.
    if (elapsed > 0.25) return;
    if (++this.frames <= 0) return;
    this.time += elapsed;
    const pace = this.time / this.frames;
    const hopeless = this.trying === 'more' && this.frames >= GLANCE && pace > JERKY * 1.1;
    if (this.frames < WATCH && !hopeless) return;
    this.frames = 0;
    this.time = 0;
    this.judge(pace, most);
  }

  /** The last number that proved itself, for next time. */
  get settled() {
    return this.trial?.from ?? this.pixels;
  }

  private get trying() {
    if (!this.trial) return null;
    return this.pixels > this.trial.from ? 'more' : 'less';
  }

  private judge(pace: number, most: number) {
    const { trial, trying } = this;
    if (trial && trying === 'more' && pace > JERKY) return this.giveUp(trial.from);
    // Screens show frames at their own beat, so a small step may not make a difference
    // although a larger one does. Go all the way down before blaming something else.
    if (trial && trying === 'less' && pace > trial.pace * 0.93) {
      if (this.pixels <= FEWEST_PIXELS) return this.giveUp(trial.from);
      return this.paint(Math.max(FEWEST_PIXELS, this.pixels * 0.6));
    }
    this.trial = null;
    this.wait = Math.max(0, this.wait - 1);
    this.calm = pace > JERKY ? 0 : this.calm + 1;
    if (this.wait > 0) return;
    if (pace > JERKY && this.pixels > FEWEST_PIXELS) {
      this.trial = { from: this.pixels, pace };
      this.paint(Math.max(FEWEST_PIXELS, Math.min(this.pixels, most) * 0.6));
    } else if (this.calm > 3 && this.pixels < most) {
      this.trial = { from: this.pixels, pace };
      this.paint(Math.min(most, this.pixels * 1.25));
    }
  }

  private paint(pixels: number) {
    this.pixels = pixels;
    this.calm = 0;
    this.frames = -SETTLE;
  }

  /** Back to how it was, and be slower to try again. */
  private giveUp(pixels: number) {
    this.paint(pixels);
    this.trial = null;
    this.wait = PATIENCE * 2 ** Math.min(6, this.failures++);
  }

  /** Share of the full resolution to paint at, along each side. */
  quality(most: number) {
    return Math.min(1, Math.sqrt(this.pixels / most));
  }
}
