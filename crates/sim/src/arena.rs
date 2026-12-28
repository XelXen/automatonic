//! The water itself: its outline, light, currents, nutrients and smells.
//!
//! Everything is stored on one square lattice that covers the drop. The renderer
//! uploads the same lattice as textures, so what you see is what creatures feel.

use crate::inks::Rules;
use crate::math::{Rng, TAU, clamp01, cos, lerp, noise2, normalize_or, sin, sin_cos, smoothstep};

pub const GRID: usize = 96;
const NODES: usize = GRID * GRID;

/// What can be smelled: plankton, leaves, meat, and teeth.
pub const SCENTS: usize = 4;
pub const SCENT_PLANKTON: usize = 0;
pub const SCENT_LEAVES: usize = 1;
pub const SCENT_MEAT: usize = 2;
pub const SCENT_DANGER: usize = 3;

/// How far the shadow of a plant reaches.
const SHADE_RADIUS: f32 = 3.4;
/// Share of a smell that is gone after a second. At this pace a smell can be followed
/// from further away than most eyes can see.
const SCENT_FADES: f32 = 0.10;

pub const MAX_VENTS: usize = 7;
const BLOOMS: usize = 5;

/// The outline of the drop. Kept apart from the rules so that walls can glide to a
/// new shape instead of jumping there.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Outline {
    pub radius: f32,
    pub pools: f32,
    pub island: f32,
    pub shore: f32,
}

impl Outline {
    pub fn of(rules: &Rules) -> Outline {
        Outline {
            radius: rules.radius,
            pools: rules.pools,
            island: rules.island,
            shore: rules.shore,
        }
    }

    /// Move a step towards `goal`; true while something still changes.
    fn approach(&mut self, goal: &Outline) -> bool {
        let before = *self;
        let step = |v: &mut f32, goal: f32, max: f32| {
            let d = goal - *v;
            *v = if d.abs() < 1e-3 { goal } else { *v + (d * 0.12).clamp(-max, max) };
        };
        step(&mut self.radius, goal.radius, 1.2);
        step(&mut self.pools, goal.pools, 0.03);
        step(&mut self.island, goal.island, 0.03);
        step(&mut self.shore, goal.shore, 0.05);
        *self != before
    }

    /// Signed distance to the water's edge; negative in the water.
    fn distance(&self, x: f32, y: f32, seed: u32) -> f32 {
        let r = self.radius;
        let from_centre = (x * x + y * y).sqrt();
        let mut d = from_centre - r;
        if self.pools > 0.0 {
            let ax = x.abs();
            let pool = ((ax - r * 0.47) * (ax - r * 0.47) + y * y).sqrt() - r * 0.50;
            let channel = (y.abs() - r * 0.10).max(ax - r * 0.5);
            let k = r * 0.10;
            let h = clamp01(0.5 + 0.5 * (channel - pool) / k);
            let pinched = lerp(channel, pool, h) - k * h * (1.0 - h);
            d = lerp(d, pinched, self.pools);
        }
        if self.shore > 0.0 {
            let k = 2.1 / r;
            let wobble = noise2(x * k + 11.3, y * k - 4.7, seed)
                + 0.45 * noise2(x * k * 2.3, y * k * 2.3, seed ^ 77);
            d += (wobble * 0.5 + 0.28) * self.shore * r * 0.20;
        }
        if self.island > 0.0 {
            let k = 3.0 / r;
            let edge = r * 0.62 * self.island * (1.0 + 0.18 * noise2(x * k, y * k, seed ^ 31));
            d = d.max(edge - from_centre);
        }
        d
    }
}

pub struct Arena {
    /// The lattice covers `[-extent, extent]²`.
    pub extent: f32,
    pub outline: Outline,
    /// Water surface in square units.
    pub area: f32,
    seed: u32,

    pub shore: Vec<f32>,
    /// Sunlight. This is what leaves live on.
    pub light: Vec<f32>,
    /// Lamplight. Eyes and skin cannot tell it from the sun, but leaves can: a lamp
    /// that fed leaves would be a perpetual motion machine.
    pub glow: Vec<f32>,
    /// Share of the surface covered by leaves, which makes neighbours compete.
    pub shade: Vec<f32>,
    pub shade_next: Vec<f32>,
    pub nutrient: Vec<f32>,
    pub scent: [Vec<f32>; SCENTS],
    pub flow: Vec<(f32, f32)>,
    /// Currents stirred up by hand; they fade by themselves.
    pub stir: Vec<(f32, f32)>,

    pub sun_at: (f32, f32),
    pub vents: Vec<(f32, f32)>,
    psi: Vec<f32>,
    scratch: Vec<f32>,
}

impl Arena {
    pub fn new(rules: &Rules, seed: u64) -> Arena {
        let mut arena = Arena {
            extent: 1.0,
            outline: Outline::of(rules),
            area: 1.0,
            seed: (seed ^ (seed >> 32)) as u32,
            shore: vec![0.0; NODES],
            light: vec![0.0; NODES],
            glow: vec![0.0; NODES],
            shade: vec![0.0; NODES],
            shade_next: vec![0.0; NODES],
            nutrient: vec![rules.richness * 0.5; NODES],
            scent: std::array::from_fn(|_| vec![0.0; NODES]),
            flow: vec![(0.0, 0.0); NODES],
            stir: vec![(0.0, 0.0); NODES],
            sun_at: (0.0, 0.0),
            vents: Vec::new(),
            psi: vec![0.0; NODES],
            scratch: vec![0.0; NODES],
        };
        arena.redraw_outline();
        arena
    }

    /// An arena that already has the given outline, for restoring a save.
    pub fn with_outline(rules: &Rules, seed: u64, outline: Outline) -> Arena {
        let mut arena = Arena::new(rules, seed);
        arena.outline = outline;
        arena.redraw_outline();
        arena
    }

    /// Every scalar field that carries state from one tick to the next.
    pub(crate) fn fields(&self) -> impl Iterator<Item = &Vec<f32>> {
        [&self.light, &self.glow, &self.shade, &self.shade_next, &self.nutrient]
            .into_iter()
            .chain(&self.scent)
    }

    pub(crate) fn fields_mut(&mut self) -> impl Iterator<Item = &mut Vec<f32>> {
        [&mut self.light, &mut self.glow, &mut self.shade, &mut self.shade_next, &mut self.nutrient]
            .into_iter()
            .chain(&mut self.scent)
    }

    /// Distance between lattice nodes.
    #[inline]
    pub fn spacing(&self) -> f32 {
        2.0 * self.extent / GRID as f32
    }

    #[inline]
    fn position(&self, i: usize) -> (f32, f32) {
        let h = self.spacing();
        (((i % GRID) as f32 + 0.5) * h - self.extent, ((i / GRID) as f32 + 0.5) * h - self.extent)
    }

    /// Nearest node.
    #[inline]
    pub fn node(&self, x: f32, y: f32) -> usize {
        let k = GRID as f32 / (2.0 * self.extent);
        let column = |v: f32| (((v + self.extent) * k) as usize).min(GRID - 1);
        column(x) + column(y) * GRID
    }

    /// Bilinear sample of any field.
    #[inline]
    pub fn sample(&self, field: &[f32], x: f32, y: f32) -> f32 {
        let (i, u, v) = self.locate(x, y);
        let (a, b) = (field[i], field[i + 1]);
        let (c, d) = (field[i + GRID], field[i + GRID + 1]);
        lerp(lerp(a, b, u), lerp(c, d, u), v)
    }

    #[inline]
    fn locate(&self, x: f32, y: f32) -> (usize, f32, f32) {
        let k = GRID as f32 / (2.0 * self.extent);
        let limit = GRID as f32 - 1.001;
        let fx = ((x + self.extent) * k - 0.5).clamp(0.0, limit);
        let fy = ((y + self.extent) * k - 0.5).clamp(0.0, limit);
        let (ix, iy) = (fx as usize, fy as usize);
        (ix + iy * GRID, fx - ix as f32, fy - iy as f32)
    }

    #[inline]
    pub fn flow_at(&self, x: f32, y: f32) -> (f32, f32) {
        let (i, u, v) = self.locate(x, y);
        let f = &self.flow;
        let mix = |a: (f32, f32), b: (f32, f32), t: f32| (lerp(a.0, b.0, t), lerp(a.1, b.1, t));
        mix(mix(f[i], f[i + 1], u), mix(f[i + GRID], f[i + GRID + 1], u), v)
    }

    /// Signed distance to the shore, negative in the water.
    #[inline]
    pub fn shore_at(&self, x: f32, y: f32) -> f32 {
        self.sample(&self.shore, x, y)
    }

    /// Distance to the shore and the direction that leads out of the water.
    #[inline]
    pub fn shore_normal(&self, x: f32, y: f32) -> (f32, f32, f32) {
        let h = self.spacing() * 0.75;
        let gx = self.shore_at(x + h, y) - self.shore_at(x - h, y);
        let gy = self.shore_at(x, y + h) - self.shore_at(x, y - h);
        let (nx, ny) = normalize_or(gx, gy, normalize_or(x, y, (1.0, 0.0)));
        (self.shore_at(x, y), nx, ny)
    }

    /// A random point at least `margin` away from the shore.
    pub fn random_point(&self, rng: &mut Rng, margin: f32) -> (f32, f32) {
        let mut best = (0.0, 0.0, f32::MAX);
        for _ in 0..24 {
            let (x, y) = (rng.signed() * self.extent, rng.signed() * self.extent);
            let d = self.shore_at(x, y);
            if d < -margin {
                return (x, y);
            }
            if d < best.2 {
                best = (x, y, d);
            }
        }
        (best.0, best.1)
    }

    fn redraw_outline(&mut self) {
        let old = self.extent;
        // Room for the shore to bulge, and a rim for the renderer to paint on.
        self.extent = self.outline.radius * 1.12 + 3.0;
        if (old - self.extent).abs() > 1e-4 && old > 1.0 {
            for k in 0..=SCENTS {
                self.stretch(k, old / self.extent);
            }
        }
        let mut wet = 0;
        for i in 0..NODES {
            let (x, y) = self.position(i);
            let d = self.outline.distance(x, y, self.seed);
            self.shore[i] = d;
            wet += (d < 0.0) as usize;
        }
        let h = self.spacing();
        self.area = (wet as f32 * h * h).max(1.0);
    }

    /// Resample a scent, or the nutrients that come after them, for a new scale.
    fn stretch(&mut self, which: usize, ratio: f32) {
        let mut out = std::mem::take(&mut self.scratch);
        let field = if which == SCENTS { &self.nutrient } else { &self.scent[which] };
        let c = GRID as f32 * 0.5;
        let limit = GRID as f32 - 1.001;
        for (i, o) in out.iter_mut().enumerate() {
            let x = ((i % GRID) as f32 + 0.5 - c) / ratio + c - 0.5;
            let y = ((i / GRID) as f32 + 0.5 - c) / ratio + c - 0.5;
            let (x, y) = (x.clamp(0.0, limit), y.clamp(0.0, limit));
            let (ix, iy) = (x as usize, y as usize);
            let (u, v) = (x - ix as f32, y - iy as f32);
            let j = ix + iy * GRID;
            *o = lerp(
                lerp(field[j], field[j + 1], u),
                lerp(field[j + GRID], field[j + GRID + 1], u),
                v,
            );
        }
        let field = if which == SCENTS { &mut self.nutrient } else { &mut self.scent[which] };
        std::mem::swap(field, &mut out);
        self.scratch = out;
    }

    /// Glide towards the outline the rules ask for.
    pub fn reshape(&mut self, rules: &Rules) {
        if self.outline.approach(&Outline::of(rules)) {
            self.redraw_outline();
        }
        if self.vents.len() != rules.vents {
            self.vents.clear();
            for i in 0..rules.vents.min(MAX_VENTS) {
                // The golden angle spreads any number of vents evenly.
                let (s, c) = sin_cos(i as f32 * 2.399_963 + self.seed as f32 * 0.001);
                let r = self.outline.radius * (0.30 + 0.09 * i as f32);
                let (mut x, mut y) = (c * r, s * r);
                for _ in 0..12 {
                    if self.shore_at(x, y) < -4.0 {
                        break;
                    }
                    let (_, nx, ny) = self.shore_normal(x, y);
                    (x, y) = (x - nx * 3.0, y - ny * 3.0);
                }
                self.vents.push((x, y));
            }
        }
    }

    /// How sunny a spot would be at noon, from 0 to 1. Ignores weather and lamps.
    #[inline]
    pub fn sunniness(&self, rules: &Rules, x: f32, y: f32) -> f32 {
        if rules.sun_radius >= 1.4 {
            return 1.0;
        }
        let (dx, dy) = (x - self.sun_at.0, y - self.sun_at.1);
        let r = rules.sun_radius * self.outline.radius;
        1.0 - smoothstep(0.45, 1.15, (dx * dx + dy * dy).sqrt() / r)
    }

    /// Repaint the light. `sky` scales the sun for time of day, season and dusk.
    pub fn update_light(&mut self, rules: &Rules, sky: f32, time: f32) {
        let orbit = self.outline.radius * 0.45 * clamp01(rules.sun_drift * 40.0);
        let (s, c) = sin_cos(time * rules.sun_drift);
        self.sun_at = (c * orbit, s * orbit);
        let peak = rules.sun * sky;
        let k = 7.0 / self.outline.radius;
        for i in 0..NODES {
            let (x, y) = self.position(i);
            let mut l = peak * (0.035 + 0.965 * self.sunniness(rules, x, y));
            if rules.canopy > 0.0 {
                let n = noise2(x * k + time * 0.02, y * k, self.seed ^ 5);
                l *= lerp(1.0, smoothstep(-0.25, 0.45, n) * 1.5, rules.canopy);
            }
            self.light[i] = l;
        }
        self.glow.fill(0.0);
    }

    /// Add a round pool of lamplight, brightest in the middle.
    pub fn shine(&mut self, x: f32, y: f32, radius: f32, strength: f32) {
        splat(self.extent, x, y, radius, |i, w| self.glow[i] += strength * w);
    }

    /// Everything that looks like light from here.
    #[inline]
    pub fn brightness(&self, x: f32, y: f32) -> f32 {
        self.sample(&self.light, x, y) + self.sample(&self.glow, x, y)
    }

    /// Cast the shadow of a plant with the given leaf area (radius squared), and
    /// return how much its neighbours already shade it. The shadow is as wide as a
    /// plant, whatever the size of the lattice.
    pub fn cast_shade(&mut self, x: f32, y: f32, leaf: f32) -> f32 {
        let radius = SHADE_RADIUS.max(1.6 * self.spacing());
        // The brush below covers a third of its disc.
        let cover = 3.0 * leaf / (radius * radius);
        splat(self.extent, x, y, radius, |i, w| self.shade_next[i] += cover * w);
        (self.sample(&self.shade, x, y) - 0.85 * cover).max(0.0)
    }

    /// Push the water at a point.
    pub fn stir_at(&mut self, x: f32, y: f32, dx: f32, dy: f32, radius: f32) {
        splat(self.extent, x, y, radius, |i, w| {
            let s = &mut self.stir[i];
            *s = ((s.0 + dx * w).clamp(-14.0, 14.0), (s.1 + dy * w).clamp(-14.0, 14.0));
        });
    }

    /// Recompute the currents. Steady currents come from a stream function that
    /// vanishes on the shore, so water never flows through a wall or piles up.
    pub fn update_flow(&mut self, rules: &Rules, time: f32) {
        let r = self.outline.radius;
        let k = 3.2 / r;
        let still = rules.swirl + rules.tide + rules.eddies <= 0.0;
        let rock = sin(time * TAU / 14.0) * rules.tide;
        for i in 0..NODES {
            let depth = -self.shore[i];
            if still || depth <= 0.0 {
                self.psi[i] = 0.0;
                continue;
            }
            let (x, y) = self.position(i);
            let mut psi = 0.0;
            if rules.swirl > 0.0 {
                psi += rules.swirl * (r * r - x * x - y * y) / (1.3 * r);
            }
            if rock != 0.0 {
                psi += rock * y;
            }
            if rules.eddies > 0.0 {
                let t = time * 0.035;
                let n = noise2(x * k + t, y * k - t * 0.6, self.seed ^ 91)
                    + 0.5 * noise2(x * k * 2.1 - t, y * k * 2.1 + t, self.seed ^ 17);
                psi += n * rules.eddies / k * 0.5;
            }
            self.psi[i] = psi * smoothstep(0.0, r * 0.22, depth);
        }
        let inv = 0.5 / self.spacing();
        for y in 0..GRID {
            for x in 0..GRID {
                let i = x + y * GRID;
                let (l, rt) = (x.max(1) - 1 + y * GRID, (x + 1).min(GRID - 1) + y * GRID);
                let (d, u) = (x + (y.max(1) - 1) * GRID, x + (y + 1).min(GRID - 1) * GRID);
                let vx = (self.psi[u] - self.psi[d]) * inv;
                let vy = (self.psi[l] - self.psi[rt]) * inv;
                let s = &mut self.stir[i];
                *s = (s.0 * 0.90, s.1 * 0.90);
                self.flow[i] = (vx + s.0, vy + s.1);
            }
        }
    }

    /// Smells and nutrients spread and fade. `dt` is the time since the last call.
    pub fn update_fields(&mut self, rules: &Rules, dt: f32) {
        std::mem::swap(&mut self.shade, &mut self.shade_next);
        self.shade_next.fill(0.0);
        let h = self.spacing();
        let spread = (dt * 5.0 / (h * h)).min(0.2);
        let keep = 1.0 / (1.0 + dt * SCENT_FADES);
        for scent in &mut self.scent {
            diffuse(scent, &mut self.scratch, spread);
            scent.iter_mut().for_each(|v| *v *= keep);
        }
        diffuse(&mut self.nutrient, &mut self.scratch, (dt * 0.5 / (h * h)).min(0.2));
        let pull = dt * 0.02;
        for n in &mut self.nutrient {
            *n += (rules.richness - *n) * pull;
        }
    }

    /// Where the plankton clouds are gathered right now.
    pub fn bloom_centre(&self, i: usize, time: f32) -> (f32, f32) {
        let i = i % BLOOMS;
        let phase = i as f32 * 2.399_963 + self.seed as f32 * 0.37;
        let w = 0.011 + 0.004 * i as f32;
        let r = self.outline.radius * (0.48 + 0.30 * sin(phase * 1.7 + time * w * 1.3));
        (r * cos(phase + time * w), r * sin(phase + time * w))
    }

    /// Pick a spot for a new speck of plankton.
    pub fn plankton_point(&self, rules: &Rules, time: f32, rng: &mut Rng) -> (f32, f32) {
        for _ in 0..8 {
            let (x, y) = if rng.chance(rules.blooms * 0.9) {
                let (cx, cy) = self.bloom_centre(rng.below(BLOOMS), time);
                let spread = self.outline.radius * lerp(0.36, 0.13, rules.blooms);
                (cx + rng.normal() * spread, cy + rng.normal() * spread)
            } else {
                self.random_point(rng, 0.5)
            };
            // Plankton is shaded out where the sun is strong, which leaves the light
            // to the leaves and the dark to the swimmers.
            let dark = 1.0 - 0.85 * self.sunniness(rules, x, y);
            if self.shore_at(x, y) < -0.4 && rng.chance(dark) {
                return (x, y);
            }
        }
        self.random_point(rng, 0.5)
    }
}

/// Visit the nodes under a soft round brush with their weight.
#[inline]
fn splat(extent: f32, x: f32, y: f32, radius: f32, mut f: impl FnMut(usize, f32)) {
    let k = GRID as f32 / (2.0 * extent);
    let (cx, cy, r) = ((x + extent) * k - 0.5, (y + extent) * k - 0.5, radius * k);
    let lo = |c: f32| (c - r).ceil().max(0.0) as usize;
    let hi = |c: f32| ((c + r).floor().max(-1.0) + 1.0).min(GRID as f32) as usize;
    for iy in lo(cy)..hi(cy) {
        for ix in lo(cx)..hi(cx) {
            let (dx, dy) = (ix as f32 - cx, iy as f32 - cy);
            let w = 1.0 - (dx * dx + dy * dy) / (r * r);
            if w > 0.0 {
                f(ix + iy * GRID, w * w);
            }
        }
    }
}

/// One explicit diffusion step with closed edges.
fn diffuse(field: &mut [f32], scratch: &mut [f32], k: f32) {
    if k <= 0.0 {
        return;
    }
    scratch.copy_from_slice(field);
    let s = &scratch[..];
    for y in 0..GRID {
        let (up, down) = (y.max(1) - 1, (y + 1).min(GRID - 1));
        for x in 0..GRID {
            let i = x + y * GRID;
            let (l, r) = (x.max(1) - 1 + y * GRID, (x + 1).min(GRID - 1) + y * GRID);
            let around = s[l] + s[r] + s[x + up * GRID] + s[x + down * GRID];
            field[i] = s[i] + k * (around - 4.0 * s[i]);
        }
    }
}

/// Time of day and year, and what they do to the sun and the plankton.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Climate {
    /// Seconds since the world began.
    pub time: f32,
    /// 0 is noon, 0.5 is midnight.
    pub day: f32,
    /// 0 is midsummer, 0.5 is midwinter.
    pub year: f32,
    /// What is left of the sun after `Dusk`.
    pub fade: f32,
    /// Combined strength of the sun.
    pub sky: f32,
    /// Combined strength of the plankton.
    pub growth: f32,
    /// How deep the winter is, 0 to 1.
    pub cold: f32,
}

pub const DAY_SECONDS: f32 = 150.0;
pub const YEAR_SECONDS: f32 = 480.0;

impl Climate {
    pub fn new() -> Climate {
        Climate { fade: 1.0, sky: 1.0, growth: 1.0, ..Default::default() }
    }

    pub fn advance(&mut self, rules: &Rules, dt: f32) {
        self.time += dt;
        self.day = (self.day + dt / DAY_SECONDS).fract();
        self.year = (self.year + dt / YEAR_SECONDS).fract();
        self.fade = if rules.dusk > 0.0 {
            (self.fade - rules.dusk * dt).max(0.0)
        } else {
            (self.fade + dt / 60.0).min(1.0)
        };
        self.cold = rules.winter * smoothstep(0.25, 0.85, 0.5 - 0.5 * cos(self.year * TAU));
        let season = 1.0 - 0.93 * self.cold;
        self.sky = (1.0 - self.darkness(rules)) * season * self.fade;
        self.growth = season * lerp(1.0, self.fade, 0.9);
    }

    /// The share of the sun that the time of day takes away.
    pub fn darkness(&self, rules: &Rules) -> f32 {
        let sun_height = 0.5 + 0.5 * cos(self.day * TAU);
        rules.night * (1.0 - smoothstep(0.12, 0.72, sun_height))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::inks::{DEFAULT_LEVELS, Ink};
    use crate::math::PI;

    fn degrees(x: f32) -> f32 {
        x * PI / 180.0
    }

    fn rules(changes: &[(Ink, f32)]) -> Rules {
        let mut levels = DEFAULT_LEVELS;
        for &(ink, level) in changes {
            levels[ink as usize] = level;
        }
        Rules::new(&levels)
    }

    #[test]
    fn a_plain_drop_is_a_circle() {
        let rules = rules(&[(Ink::Shore, 0.0)]);
        let arena = Arena::new(&rules, 1);
        for a in 0..36 {
            let (s, c) = sin_cos(degrees(a as f32 * 10.0));
            let r = rules.radius;
            assert!(arena.shore_at(c * r, s * r).abs() < 0.1);
            let (_, nx, ny) = arena.shore_normal(c * r, s * r);
            assert!(nx * c + ny * s > 0.99);
        }
        let circle = PI * rules.radius * rules.radius;
        assert!((arena.area / circle - 1.0).abs() < 0.02);
    }

    #[test]
    fn currents_neither_pile_up_nor_cross_the_shore() {
        let rules = rules(&[(Ink::Swirl, 0.7), (Ink::Eddies, 0.8), (Ink::Shore, 0.0)]);
        let mut arena = Arena::new(&rules, 3);
        arena.update_flow(&rules, 40.0);
        let h = arena.spacing();
        let mut fastest: f32 = 0.0;
        for y in 2..GRID - 2 {
            for x in 2..GRID - 2 {
                let i = x + y * GRID;
                let divergence = (arena.flow[i + 1].0 - arena.flow[i - 1].0
                    + arena.flow[i + GRID].1
                    - arena.flow[i - GRID].1)
                    / (2.0 * h);
                assert!(divergence.abs() < 1e-3, "{divergence}");
                fastest = fastest.max(arena.flow[i].0.abs());
            }
        }
        assert!(fastest > 1.0, "the water should move");
        for a in 0..36 {
            let (s, c) = sin_cos(degrees(a as f32 * 10.0));
            let (vx, vy) = arena.flow_at(c * rules.radius, s * rules.radius);
            assert!((vx * c + vy * s).abs() < 0.25, "water leaks through the shore");
        }
    }

    #[test]
    fn every_outline_leaves_room_to_live() {
        for (pools, island, shore) in [(1.0, 0.0, 0.0), (0.0, 1.0, 1.0), (1.0, 1.0, 1.0)] {
            let rules = rules(&[(Ink::Pools, pools), (Ink::Island, island), (Ink::Shore, shore)]);
            let arena = Arena::new(&rules, 9);
            assert!(arena.area > 0.15 * PI * rules.radius * rules.radius);
            let (x, y) = arena.random_point(&mut Rng::new(1), 1.0);
            assert!(arena.shore_at(x, y) < 0.0);
        }
    }

    #[test]
    fn winter_and_night_dim_the_sun() {
        let rules = rules(&[(Ink::Winter, 1.0), (Ink::Night, 1.0)]);
        let mut climate = Climate::new();
        let (mut darkest, mut brightest): (f32, f32) = (1.0, 0.0);
        for _ in 0..(YEAR_SECONDS as usize) {
            climate.advance(&rules, 1.0);
            darkest = darkest.min(climate.sky);
            brightest = brightest.max(climate.sky);
        }
        assert!(darkest < 0.02 && brightest > 0.95, "{darkest} {brightest}");
    }
}
