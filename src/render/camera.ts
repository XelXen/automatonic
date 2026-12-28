/** Where we look. Everything glides; nothing jumps unless told to. */

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const MAX_SCALE = 110;

export class Camera {
  /** World point in the middle of the free area of the screen. */
  x = 0;
  y = 0;
  /** CSS pixels per world unit. */
  scale = 8;
  goal = { x: 0, y: 0, scale: 8 };
  /** Seconds it takes to close most of the distance to the goal. */
  ease = 0.16;
  width = 1;
  height = 1;
  /** Space taken by panels, so that the middle of the picture stays visible. */
  insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  /** Radius of the world, for limits. */
  radius = 61;

  /** Scale at which the whole drop fits. */
  get fitScale() {
    const { top, right, bottom, left } = this.insets;
    const w = Math.max(120, this.width - left - right);
    const h = Math.max(120, this.height - top - bottom);
    return Math.min(w, h) / (this.radius * 2.16);
  }

  /** Offset of the free area's middle from the canvas middle, in CSS pixels, y up. */
  private get shift() {
    const { top, right, bottom, left } = this.insets;
    return { x: (left - right) / 2, y: (bottom - top) / 2 };
  }

  /** The world point in the middle of the canvas, which is what the painter needs. */
  get centre() {
    const s = this.shift;
    return { x: this.x - s.x / this.scale, y: this.y - s.y / this.scale };
  }

  toWorld(px: number, py: number) {
    const c = this.centre;
    return {
      x: c.x + (px - this.width / 2) / this.scale,
      y: c.y - (py - this.height / 2) / this.scale,
    };
  }

  toScreen(x: number, y: number) {
    const c = this.centre;
    return {
      x: this.width / 2 + (x - c.x) * this.scale,
      y: this.height / 2 - (y - c.y) * this.scale,
    };
  }

  aim(x: number, y: number, scale = this.goal.scale) {
    const least = this.fitScale * 0.55;
    this.goal.scale = Math.min(MAX_SCALE, Math.max(least, scale));
    // Zoomed out, the drop wants to be in the middle.
    const roam =
      this.radius * Math.min(1, Math.max(0, this.goal.scale / this.fitScale - 0.6) * 1.2);
    const d = Math.hypot(x, y);
    const k = d > roam ? roam / d : 1;
    this.goal.x = x * k;
    this.goal.y = y * k;
  }

  /** Zoom while keeping the world point under the cursor where it is. */
  zoomAt(px: number, py: number, factor: number) {
    const s = this.shift;
    const [ox, oy] = [px - this.width / 2 - s.x, -(py - this.height / 2) - s.y];
    const before = this.goal.scale;
    const world = { x: this.goal.x + ox / before, y: this.goal.y + oy / before };
    const after = Math.min(MAX_SCALE, Math.max(this.fitScale * 0.55, before * factor));
    this.aim(world.x - ox / after, world.y - oy / after, after);
  }

  pan(dx: number, dy: number) {
    this.aim(this.goal.x - dx / this.goal.scale, this.goal.y + dy / this.goal.scale);
  }

  fit() {
    this.aim(0, 0, this.fitScale);
  }

  jump() {
    Object.assign(this, this.goal);
  }

  update(dt: number) {
    const k = 1 - Math.exp(-dt / this.ease);
    this.x += (this.goal.x - this.x) * k;
    this.y += (this.goal.y - this.y) * k;
    this.scale *= (this.goal.scale / this.scale) ** k;
  }
}
