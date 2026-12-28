//! Senses, and the decision that follows from them.

use crate::arena::{SCENT_DANGER, SCENT_LEAVES, SCENT_MEAT, SCENT_PLANKTON};
use crate::brain::{Action, SENSES, Sense};
use crate::genome::MAX_CELLS;
use crate::math::{clamp01, lerp, normalize_or};
use crate::parts::Part;
use crate::world::{Creature, World};

/// The best thing of one kind seen so far: direction and closeness.
#[derive(Clone, Copy, Default)]
struct Sight {
    dx: f32,
    dy: f32,
    near: f32,
}

impl Sight {
    #[inline]
    fn offer(&mut self, dx: f32, dy: f32, near: f32) {
        if near > self.near {
            *self = Sight { dx, dy, near };
        }
    }
}

#[derive(Default)]
struct View {
    food: Sight,
    prey: Sight,
    danger: Sight,
    kin: Sight,
}

/// How far an eye sees and the cosine of half its angle. A bigger eye watches a
/// bigger area; `tune` only decides what shape that area has.
#[inline]
pub fn eye_shape(radius: f32, tune: f32) -> (f32, f32) {
    let half = lerp(2.3, 0.30, tune);
    let range = (330.0 * radius / half).sqrt().min(30.0);
    (range, crate::math::cos(half))
}

impl World {
    pub(crate) fn sense_and_think(&mut self, slot: usize) {
        let mut senses = [0.0f32; SENSES];
        let mut set = |sense: Sense, v: f32| senses[sense as usize] = v;
        let cr = &self.creatures[slot];
        let (x, y, c, s) = (cr.x, cr.y, cr.c, cr.s);
        let form = cr.form;

        set(Sense::Always, 1.0);
        set(Sense::Energy, clamp01(cr.energy / form.capacity.max(0.1)));
        set(Sense::Maturity, self.cells.size[slot * MAX_CELLS]);
        set(Sense::Touch, cr.touch);
        set(Sense::Pain, cr.pain);
        set(Sense::Crowd, clamp01(cr.crowd * 0.06));
        set(Sense::Whim, cr.whim);
        let clock = self.climate.time * 0.9 + slot as f32;
        let (clock_sin, clock_cos) = crate::math::sin_cos(clock);
        set(Sense::ClockSin, clock_sin);
        set(Sense::ClockCos, clock_cos);

        // Skin feels light, and which way it gets brighter.
        let light = |dx: f32, dy: f32| self.arena.brightness(x + dx, y + dy);
        let probe = form.reach + 1.2;
        let here = light(0.0, 0.0);
        let ahead = light(c * probe, s * probe) - light(-c * probe, -s * probe);
        let side = light(-s * probe, c * probe) - light(s * probe, -c * probe);
        set(Sense::Light, clamp01(here));
        set(Sense::LightAhead, (ahead * 2.5).clamp(-1.0, 1.0));
        set(Sense::LightSide, (side * 2.5).clamp(-1.0, 1.0));

        let feel = form.reach + 3.5;
        let shore = self.arena.shore_at(x, y);
        if shore > -feel {
            let near = clamp01(1.0 + shore / feel);
            let (_, nx, ny) = self.arena.shore_normal(x, y);
            set(Sense::WallAhead, near * (nx * c + ny * s));
            // A wall dead ahead has no side; give it one so that nobody gets stuck.
            let side = ny * c - nx * s;
            let side = if side.abs() < 0.15 && nx * c + ny * s > 0.0 { 0.3 } else { side };
            set(Sense::WallSide, near * side);
        }

        let mut gaze = (0.0, 0.0);
        if form.eyes > 0.0 {
            let view = self.look(slot);
            let mut see = |sight: &Sight, ahead: Sense, side: Sense| {
                if sight.near > 0.0 {
                    let (nx, ny) = normalize_or(sight.dx, sight.dy, (c, s));
                    set(ahead, sight.near * (nx * c + ny * s));
                    set(side, sight.near * (ny * c - nx * s));
                    gaze = (nx * sight.near, ny * sight.near);
                }
            };
            // Later lines win the creature's gaze: danger is hardest to look away from.
            see(&view.kin, Sense::KinAhead, Sense::KinSide);
            see(&view.food, Sense::FoodAhead, Sense::FoodSide);
            see(&view.prey, Sense::PreyAhead, Sense::PreySide);
            see(&view.danger, Sense::DangerAhead, Sense::DangerSide);
        }

        if form.smell > 0.0 {
            let reach = form.reach + 2.0;
            let gain = form.smell;
            // Mouths follow the scent of whatever they are better at eating.
            let dinner = if form.taste > 0.5 { SCENT_LEAVES } else { SCENT_PLANKTON };
            for (scent, matters, ahead, side) in [
                (dinner, form.mouth > 0.0, Sense::SmellFoodAhead, Sense::SmellFoodSide),
                (SCENT_MEAT, form.jaw > 0.0, Sense::SmellMeatAhead, Sense::SmellMeatSide),
                (SCENT_DANGER, true, Sense::SmellDangerAhead, Sense::SmellDangerSide),
            ] {
                if !matters {
                    continue;
                }
                let field = &self.arena.scent[scent];
                let at =
                    |dx: f32, dy: f32| self.arena.sample(field, x + dx * reach, y + dy * reach);
                let (f, b) = (at(c, s), at(-c, -s));
                let (l, r) = (at(-s, c), at(s, -c));
                let total = f + b + l + r + 0.02;
                set(ahead, ((f - b) / total * 5.0 * gain).clamp(-1.0, 1.0));
                set(side, ((l - r) / total * 5.0 * gain).clamp(-1.0, 1.0));
            }
        }

        let cr = &mut self.creatures[slot];
        cr.senses = senses;
        cr.gaze = gaze;
        cr.acts = self.genomes[slot].brain.think(&senses, &mut cr.memory);
        let whim = &mut cr.whim;
        *whim = (*whim * 0.93 + self.rng.signed() * 0.28).clamp(-1.0, 1.0);
        cr.touch *= 0.55;
        cr.pain *= 0.72;
        cr.chew *= 0.6;
        cr.crowd = 0.0;
    }

    /// Look through every eye and keep the nearest thing of each kind.
    fn look(&self, slot: usize) -> View {
        let mut view = View::default();
        let me = &self.creatures[slot];
        let body = &self.bodies[slot];
        // Eyes need light. In the dark, a lamp or a good nose is worth more.
        let light = self.arena.brightness(me.x, me.y);
        let sight = lerp(DARK_SIGHT, 1.0, clamp01(light * 5.0));
        let base = slot * MAX_CELLS;
        for i in 0..body.len {
            let k = base + i;
            if body.part[i] != Part::Eye || self.cells.r[k] < 0.05 {
                continue;
            }
            let (range, cone) = eye_shape(self.cells.r[k], body.tune[i]);
            let range = range * sight;
            // Eyes on the flanks still mostly look where the body is going.
            let (ox, oy) = body.dir[i];
            let (ex, ey) = normalize_or(ox * 0.45 + 0.8, oy * 0.45, (1.0, 0.0));
            let (ex, ey) = (ex * me.c - ey * me.s, ex * me.s + ey * me.c);
            let (x, y) = (self.cells.x[k], self.cells.y[k]);
            self.look_for_motes(me, (x, y), (ex, ey), range, cone, &mut view);
            self.look_for_creatures(slot, me, (x, y), (ex, ey), range, cone, &mut view);
        }
        view
    }

    fn look_for_motes(
        &self,
        me: &Creature,
        (x, y): (f32, f32),
        (ex, ey): (f32, f32),
        range: f32,
        cone: f32,
        view: &mut View,
    ) {
        let (sips, bites) = (me.form.mouth > 0.0, me.form.jaw > 0.0);
        if !sips && !bites {
            return;
        }
        let grid = &self.mote_grid;
        let n = grid.size() as i32;
        if n == 0 {
            return;
        }
        let (cx, cy) = (grid.column(x) as i32, grid.column(y) as i32);
        let rings = (range / grid.cell_size()).ceil() as i32;
        // Search outwards ring by ring; nothing further out can beat a find.
        let (mut best_food, mut best_meat) = (range, range);
        for ring in 0..=rings {
            let closest = (ring - 1) as f32 * grid.cell_size();
            if (!sips || best_food < closest) && (!bites || best_meat < closest) {
                break;
            }
            for gy in (cy - ring).max(0)..=(cy + ring).min(n - 1) {
                let edge = (gy - cy).abs() == ring;
                let step = if edge || ring == 0 { 1 } else { 2 * ring };
                let mut gx = cx - ring;
                while gx <= cx + ring {
                    if gx >= 0 && gx < n {
                        for &m in grid.at(gx as usize, gy as usize) {
                            let m = m as usize;
                            let meat = self.motes.meat[m];
                            let wanted = if meat { bites } else { sips };
                            if !wanted || self.motes.energy[m] <= 0.0 {
                                continue;
                            }
                            let (dx, dy) = (self.motes.x[m] - x, self.motes.y[m] - y);
                            let d = (dx * dx + dy * dy).sqrt();
                            let best = if meat { &mut best_meat } else { &mut best_food };
                            if d < *best && dx * ex + dy * ey > cone * d {
                                *best = d;
                                let near = 1.0 - d / range;
                                if meat {
                                    let taste = lerp(0.6, 1.0, me.form.crush);
                                    view.prey.offer(dx, dy, near * taste);
                                } else {
                                    view.food.offer(dx, dy, near * (1.0 - me.form.taste));
                                }
                            }
                        }
                    }
                    gx += step;
                }
            }
        }
    }

    #[allow(clippy::too_many_arguments)]
    fn look_for_creatures(
        &self,
        slot: usize,
        me: &Creature,
        (x, y): (f32, f32),
        (ex, ey): (f32, f32),
        range: f32,
        cone: f32,
        view: &mut View,
    ) {
        self.creature_grid.around(x, y, range + 2.0, |other| {
            let other = other as usize;
            if other == slot {
                return;
            }
            let o = &self.creatures[other];
            let (dx, dy) = (o.x - x, o.y - y);
            let d = (dx * dx + dy * dy).sqrt();
            let gap = (d - o.form.reach * 0.7).max(0.0);
            if gap > range || dx * ex + dy * ey < cone * d - 0.3 {
                return;
            }
            let near = 1.0 - gap / range;
            if o.species == me.species {
                view.kin.offer(dx, dy, near);
                return;
            }
            let (mine, theirs) = (&me.form, &o.form);
            if theirs.jaw > 0.0 && theirs.mass > mine.mass * 0.6 {
                view.danger.offer(dx, dy, near);
            }
            // Bigger than a mouthful is fine; much bigger than me is not.
            if mine.jaw > 0.0 && theirs.mass < mine.mass * 2.2 && theirs.wood < 0.65 {
                let taste = lerp(1.0, 0.3, mine.crush);
                view.prey.offer(dx, dy, near * theirs.appeal * taste);
            }
            // A leech looks for somebody big enough to carry it.
            if mine.grip > 0.0 && me.hold.id == 0 && theirs.mass > mine.mass * 0.7 {
                view.prey.offer(dx, dy, near * theirs.appeal);
            }
            if mine.mouth > 0.0 && theirs.ripe > 0.1 {
                view.food.offer(dx, dy, near * mine.taste * (0.3 + 0.7 * theirs.ripe));
            }
        });
    }

    /// Whether a creature is discharging its volt organ this instant.
    pub(crate) fn wants_to_shock(cr: &Creature) -> bool {
        cr.form.volt > 0.0
            && cr.charge <= 0.0
            && cr.stun <= 0.0
            && cr.energy > SHOCK_RESERVE
            && cr.acts[Action::Shock as usize] > 0.25
    }
}

/// What is left of an eye's range in complete darkness.
const DARK_SIGHT: f32 = 0.35;

const SHOCK_RESERVE: f32 = crate::tuning::SHOCK_COST * 2.0;
