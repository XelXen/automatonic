//! Plankton and carrion: where they come from, how they drift, who eats them.

use crate::arena::{SCENT_MEAT, SCENT_PLANKTON};
use crate::brain::Action;
use crate::events::EventKind;
use crate::genome::MAX_CELLS;
use crate::math::{clamp01, lerp};
use crate::parts::{Part, knack};
use crate::species::Diet;
use crate::tuning::*;
use crate::world::{SOIL_ENERGY, World};

/// Mouths reach a little past their skin.
const REACH: f32 = 0.30;

impl World {
    /// Bring in new plankton, move everything with the water, and let meat rot.
    pub(crate) fn drift_motes(&mut self) {
        self.sweep_motes();

        let turn = self.tick % TURNS;
        let rotten = self.rules.rot * DT * TURNS as f32;
        let h = self.arena.spacing();
        let per_node = 1.0 / (h * h * SOIL_ENERGY);
        for i in 0..self.motes.len() {
            let (mut x, mut y) = (self.motes.x[i], self.motes.y[i]);
            let (vx, vy) = self.arena.flow_at(x, y);
            x += vx * DT;
            y += vy * DT;
            if i as u64 % TURNS == turn {
                let d = self.arena.shore_at(x, y);
                if d > -0.3 {
                    let (d, nx, ny) = self.arena.shore_normal(x, y);
                    x -= nx * (d + 0.3);
                    y -= ny * (d + 0.3);
                }
                let node = self.arena.node(x, y);
                if self.motes.meat[i] {
                    self.arena.scent[SCENT_MEAT][node] += 0.05 * self.motes.energy[i].min(6.0);
                    let lost = self.motes.energy[i] * rotten;
                    self.motes.energy[i] -= lost;
                    self.arena.nutrient[node] += lost * per_node;
                    if self.motes.energy[i] < CRUMB {
                        self.arena.nutrient[node] += self.motes.energy[i] * per_node;
                        self.motes.energy[i] = 0.0;
                    }
                } else {
                    self.arena.scent[SCENT_PLANKTON][node] += 0.05;
                }
            }
            self.motes.x[i] = x;
            self.motes.y[i] = y;
        }
        let motes = &self.motes;
        self.mote_grid.rebuild(
            self.arena.extent,
            (0..motes.len()).map(|i| (i as u32, motes.x[i], motes.y[i])),
        );
        self.spawn_plankton();
    }

    fn spawn_plankton(&mut self) {
        // A crowded sea seeds itself more slowly, which keeps an empty world from
        // filling up with food forever.
        let full = (self.arena.area / 5.0).min(MAX_MOTES as f32 * 0.8);
        let crowding = clamp01(1.0 - self.motes.len() as f32 / full);
        let warmth = 0.6 + 0.4 * self.rules.warmth;
        self.plankton_due +=
            self.rules.plankton * self.arena.area * self.climate.growth * crowding * warmth * DT;
        while self.plankton_due >= 1.0 {
            self.plankton_due -= 1.0;
            let at = self.budding_plankton().unwrap_or_else(|| {
                self.arena.plankton_point(&self.rules, self.climate.time, &mut self.rng)
            });
            self.add_plankton(at);
        }
        for i in 0..self.arena.vents.len() {
            if self.rng.chance(1.6 * DT) {
                let (x, y) = self.arena.vents[i];
                let (dx, dy) = self.rng.unit();
                let r = self.rng.f32() * 5.0;
                self.add_plankton((x + dx * r, y + dy * r));
            }
        }
    }

    /// Most plankton is the child of plankton nearby. Grazed-out water therefore
    /// stays empty for a while, and whoever wants to eat has to go and look.
    fn budding_plankton(&mut self) -> Option<(f32, f32)> {
        if !self.rng.chance(PLANKTON_BUDS) {
            return None;
        }
        for _ in 0..6 {
            let m = self.rng.below(self.motes.len().max(1));
            if self.motes.meat.get(m) != Some(&false) {
                continue;
            }
            let (dx, dy) = self.rng.unit();
            let d = self.rng.range(1.0, 5.0);
            let (x, y) = (self.motes.x[m] + dx * d, self.motes.y[m] + dy * d);
            let (cx, cy) = (self.mote_grid.column(x), self.mote_grid.column(y));
            let room = 1.0 - self.mote_grid.at(cx, cy).len() as f32 / PLANKTON_CROWD;
            if self.arena.shore_at(x, y) < -0.4 && self.rng.chance(room) {
                return Some((x, y));
            }
        }
        None
    }

    pub(crate) fn add_plankton(&mut self, (x, y): (f32, f32)) {
        // Only for the painter, so it must not use up any of the world's randomness.
        let looks = (x * 12.9898 + y * 78.233).abs().fract();
        if self.arena.shore_at(x, y) < 0.0 && self.motes.push(x, y, PLANKTON, false, looks) {
            self.ledger.plankton += PLANKTON as f64;
        }
    }

    fn sweep_motes(&mut self) {
        let mut i = 0;
        while i < self.motes.len() {
            if self.motes.energy[i] <= 0.0 {
                self.motes.swap_remove(i);
            } else {
                i += 1;
            }
        }
    }

    /// Mouths and jaws take whatever floats within reach.
    pub(crate) fn eat(&mut self) {
        for i in 0..self.alive.len() {
            let slot = self.alive[i] as usize;
            let cr = &self.creatures[slot];
            let form = cr.form;
            if form.lamp > 0.0 && cr.acts[Action::Glow as usize] > 0.0 {
                self.lure(slot);
            }
            let cr = &self.creatures[slot];
            let eats = form.mouth > 0.0 || form.jaw > 0.0;
            if !eats || cr.doomed || cr.stun > 0.0 || cr.energy > form.capacity * 0.98 {
                continue;
            }
            let base = slot * MAX_CELLS;
            for k in base..base + self.bodies[slot].len {
                let part = self.cells.part[k];
                if matches!(part, Part::Mouth | Part::Jaw) && self.cells.r[k] > 0.0 {
                    self.swallow(slot, k, part == Part::Jaw);
                }
            }
        }
    }

    fn swallow(&mut self, slot: usize, k: usize, jaw: bool) {
        let (x, y) = (self.cells.x[k], self.cells.y[k]);
        let reach = self.cells.r[k] + REACH;
        let mut found = None;
        let mut nearest = reach * reach;
        let motes = &self.motes;
        self.mote_grid.around(x, y, reach, |m| {
            let m = m as usize;
            // Jaws tear meat and mouths filter plankton; neither can do both.
            if motes.meat[m] != jaw || motes.energy[m] <= 0.0 {
                return;
            }
            let (dx, dy) = (motes.x[m] - x, motes.y[m] - y);
            let d2 = dx * dx + dy * dy;
            if d2 < nearest {
                nearest = d2;
                found = Some(m);
            }
        });
        let Some(m) = found else { return };
        let at = (self.motes.x[m], self.motes.y[m]);
        let id = self.creatures[slot].id;
        self.creatures[slot].chew = 1.0;
        if jaw {
            // Meat takes a few bites.
            let bite =
                self.motes.energy[m].min(BITE * self.cells.r[k] * self.cells.r[k] * FLESH * DT);
            self.motes.energy[m] -= bite;
            // Most of what is left on a carcass is inside the bones.
            let marrow = lerp(MARROW.0, MARROW.1, self.cells.tune[k]);
            let gain =
                bite * (self.rules.flesh * marrow).min(0.95) * self.creatures[slot].form.carnivore;
            self.ledger.heat += (bite - gain) as f64;
            self.nourish(slot, Diet::Carrion, gain);
            if (self.tick + k as u64).is_multiple_of(12) {
                self.events.push(EventKind::Scavenge, at, id, 0, gain);
            }
        } else {
            let food = self.motes.energy[m];
            let sieve = 0.15 + 0.85 * knack(1.0 - self.cells.tune[k]);
            let gain = food * sieve * self.creatures[slot].form.herbivore;
            self.ledger.heat += (food - gain) as f64;
            self.motes.energy[m] = 0.0;
            self.nourish(slot, Diet::Plankton, gain);
            self.events.push(EventKind::Sip, at, id, 0, gain);
        }
    }

    /// A shining lamp draws plankton closer, as far as the sun does not outshine it.
    fn lure(&mut self, slot: usize) {
        let cr = &self.creatures[slot];
        let (x, y) = (cr.x, cr.y);
        let reach = 7.0;
        let glow = clamp01(cr.acts[Action::Glow as usize]) * cr.form.lamp.sqrt();
        let sun = self.arena.sample(&self.arena.light, x, y);
        let pull = LURE * glow / (1.0 + 4.0 * sun) * DT;
        let motes = &mut self.motes;
        self.mote_grid.around(x, y, reach, |m| {
            let m = m as usize;
            let (dx, dy) = (x - motes.x[m], y - motes.y[m]);
            let d = (dx * dx + dy * dy).sqrt();
            if !motes.meat[m] && d < reach && d > 0.8 {
                motes.x[m] += dx / d * pull;
                motes.y[m] += dy / d * pull;
            }
        });
    }
}
