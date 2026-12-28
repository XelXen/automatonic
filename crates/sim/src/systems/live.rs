//! Life itself: metabolism, growth, breeding, death, and visits from fate.

use crate::arena::{SCENT_DANGER, SCENT_LEAVES};
use crate::brain::Action;
use crate::events::EventKind;
use crate::founders::{FOUNDERS, Founder};
use crate::genome::{Genome, MAX_CELLS};
use crate::math::{clamp01, lerp, normalize_or};
use crate::parts::{Part, SPECS, knack};
use crate::species::{DIETS, Diet, Species};
use crate::tuning::*;
use crate::world::{Form, SOIL_ENERGY, World};

impl World {
    /// One turn of being alive; `dt` covers the ticks since the last one.
    pub(crate) fn live(&mut self, slot: usize, dt: f32) {
        self.reform(slot);
        self.harvest(slot, dt);
        self.spend(slot, dt);
        self.grow(slot, dt);
        if Self::wants_to_shock(&self.creatures[slot]) {
            self.shock(slot);
        }
        self.breed(slot);

        let cr = &mut self.creatures[slot];
        cr.age += dt * lerp(1.0, self.rules.warmth, 0.5);
        cr.cooldown = (cr.cooldown - dt).max(0.0);
        cr.charge = (cr.charge - dt).max(0.0);
        cr.stun = (cr.stun - dt).max(0.0);
        cr.poison *= 1.0 / (1.0 + dt * 0.35);
        let elderly = cr.age / (cr.lifespan * self.rules.lifespan) - 1.0;
        if cr.energy <= 0.0 {
            self.die(slot, EventKind::Starved);
        } else if elderly > 0.0 && self.rng.chance((0.05 + elderly) * dt) {
            self.die(slot, EventKind::Aged);
        }
    }

    /// Work out from the cells what the body weighs, holds and can do.
    pub(crate) fn reform(&mut self, slot: usize) {
        let body = &self.bodies[slot];
        let base = slot * MAX_CELLS;
        let mut radius = [0.0f32; MAX_CELLS];
        for i in 0..body.len {
            radius[i] = body.radius[i] * self.cells.size[base + i];
            self.cells.r[base + i] = radius[i];
        }
        let at = body.pose(&radius);

        let mut f = Form::default();
        let (mut cx, mut cy) = (0.0, 0.0);
        for i in 0..body.len {
            let m = radius[i] * radius[i];
            f.mass += m;
            cx += at[i].0 * m;
            cy += at[i].1 * m;
        }
        let inv_mass = 1.0 / f.mass.max(1e-3);
        let (cx, cy) = (cx * inv_mass, cy * inv_mass);

        let (mut tail, mut fin, mut shell, mut skew, mut width) = (0.0, 0.0, 0.0, 0.0f32, 0.0f32);
        let (mut inertia, mut foliage) = (0.0, 0.0);
        for i in 0..body.len {
            let (r, k) = (radius[i], base + i);
            let (x, y) = (at[i].0 - cx, at[i].1 - cy);
            self.cells.rx[k] = x;
            self.cells.ry[k] = y;
            if r <= 0.0 {
                continue;
            }
            let m = r * r;
            inertia += m * (x * x + y * y + 0.5 * m);
            f.reach = f.reach.max((x * x + y * y).sqrt() + r);
            f.front = f.front.max(x + r);
            f.back = f.back.max(r - x);
            width = width.max(y.abs() + r);
            // Upkeep grows more slowly than area: big cells are cheaper to run.
            f.upkeep += SPECS[body.part[i] as usize].upkeep * m.sqrt() * m.sqrt().sqrt();
            f.capacity += m * STORE;
            let whole = m * self.cells.hp[k].max(0.25);
            match body.part[i] {
                Part::Heart => {}
                Part::Leaf => {
                    f.leaf += whole;
                    f.leaf_tune += whole * body.tune[i];
                    let sward = clamp01((self.cells.hp[k] - STUBBLE) / (1.0 - STUBBLE));
                    f.ripe += m * sward * sward;
                    foliage += m;
                }
                Part::Mouth => {
                    f.mouth += m;
                    f.taste += m * body.tune[i];
                }
                Part::Jaw => {
                    f.jaw += m;
                    f.crush += m * body.tune[i];
                }
                Part::Tail => {
                    tail += whole;
                    skew -= y * whole;
                }
                Part::Fin => fin += whole,
                Part::Eye => f.eyes += m,
                Part::Feeler => f.smell += r * (0.8 + 0.8 * body.tune[i]),
                Part::Pouch => f.capacity += m * POUCH_STORE,
                Part::Shell => shell += whole,
                Part::Thorn => f.thorns += whole,
                Part::Venom => f.venom += whole,
                Part::Lamp => f.lamp += whole,
                Part::Volt => f.volt += whole,
                Part::Grip => f.grip += whole,
                Part::Root => f.root += whole,
            }
        }
        if f.leaf > 0.0 {
            f.leaf_tune /= f.leaf;
            f.ripe /= foliage;
            f.wood = foliage * inv_mass;
        }
        f.smell = f.smell.min(1.0);
        if f.mouth > 0.0 {
            f.taste /= f.mouth;
        }
        if f.jaw > 0.0 {
            f.crush /= f.jaw;
        }
        let bite = f.mouth + f.jaw;
        if bite > 0.0 {
            f.herbivore = knack(f.mouth / bite);
            f.carnivore = knack(f.jaw / bite);
        }
        // Slender bodies slip through the water; fins keep them on course.
        let length = (f.front + f.back).max(0.2);
        f.slip = (0.55 + 0.75 * (2.0 * width / length)).clamp(0.7, 1.8);
        f.thrust = THRUST * (tail + 0.35 * fin) * inv_mass;
        f.effort = EFFORT * (tail + 0.2 * fin) * (1.0 - 0.45 * (fin / (tail + 1e-3)).min(1.0));
        let spin = inv_mass / (1.0 + inertia * inv_mass);
        f.torque = TORQUE + (FIN_TORQUE * fin + TAIL_TORQUE * tail) * spin;
        f.skew = THRUST * skew / inertia.max(0.05) * 0.5;
        f.armour = (1.9 * shell * inv_mass).min(0.82);
        // Shells, thorns and warning colours are advertisements as much as defences.
        f.appeal = (1.0 - 0.6 * f.armour) / (1.0 + 3.0 * f.thorns + 7.0 * f.venom);
        f.anchor = (3.0 * f.root * inv_mass).min(1.0);
        f.calm = f.thrust + f.mouth + f.jaw + f.thorns + f.grip == 0.0;
        self.creatures[slot].form = f;
    }

    /// Energy from light, soil and other bodies.
    fn harvest(&mut self, slot: usize, dt: f32) {
        let cr = &self.creatures[slot];
        let (form, x, y) = (cr.form, cr.x, cr.y);
        let node = self.arena.node(x, y);
        let h2 = self.arena.spacing() * self.arena.spacing();

        if form.leaf > 0.0 {
            let crowd = self.arena.cast_shade(x, y, form.leaf);
            self.arena.scent[SCENT_LEAVES][node] += 0.08 * form.leaf * form.ripe;
            let light = self.arena.sample(&self.arena.light, x, y);
            // Shade leaves do well with little light, sun leaves need plenty.
            let (peak, half) = (lerp(0.75, 1.45, form.leaf_tune), lerp(0.14, 0.75, form.leaf_tune));
            let response = peak * light / (light + half);
            let share = 1.0 / (1.0 + SHADING * crowd * crowd);
            let soil = self.arena.nutrient[node];
            let fertile = soil / (soil + 0.35);
            let gain = PHOTOSYNTHESIS * form.leaf * response * share * fertile * dt;
            // Growing leaves draws nutrients out of the water.
            let drawn = (gain * DRAW / (h2 * SOIL_ENERGY)).min(soil * 0.2);
            self.arena.nutrient[node] -= drawn;
            self.ledger.heat += (drawn * h2 * SOIL_ENERGY) as f64;
            self.ledger.sunlight += gain as f64;
            self.nourish(slot, Diet::Light, gain);
        }
        if form.root > 0.0 {
            let soil = self.arena.nutrient[node];
            // Whoever lives in the light has no gut for mud.
            let muddy = knack(form.root / (form.root + form.leaf));
            let want = UPTAKE * form.root * muddy * soil / (soil + 1.2) * dt;
            let taken = (want / MUD_YIELD).min(soil * h2 * SOIL_ENERGY * 0.2);
            self.arena.nutrient[node] -= taken / (h2 * SOIL_ENERGY);
            self.ledger.heat += (taken * (1.0 - MUD_YIELD)) as f64;
            self.nourish(slot, Diet::Soil, taken * MUD_YIELD);
        }
        if form.jaw > 0.0 {
            self.arena.scent[SCENT_DANGER][node] += 0.12 * form.jaw;
        }
        let hold = self.creatures[slot].hold;
        if hold.id != 0 && self.creatures[hold.target as usize].id == hold.id {
            let host = &mut self.creatures[hold.target as usize];
            let skin = host.form;
            let sip =
                (SIPHON * form.grip * (1.0 - skin.armour) * dt).min(host.energy.max(0.0) * 0.1);
            host.energy -= sip;
            host.pain = host.pain.max(0.4);
            // Sap is thin, and nothing for a body that also has leaves or jaws to feed.
            let thirst = knack(form.grip / (form.grip + form.leaf + form.jaw + form.mouth));
            let gain = sip * SAP_YIELD * thirst;
            self.ledger.heat += (sip - gain) as f64;
            self.nourish(slot, Diet::Siphon, gain);
            self.suffer_for_it(slot, slot * MAX_CELLS + hold.cell as usize, &skin, 0.25, dt);
        }
    }

    /// The price of being alive.
    fn spend(&mut self, slot: usize, dt: f32) {
        let cr = &mut self.creatures[slot];
        let glow = clamp01(cr.acts[Action::Glow as usize]) * cr.form.lamp * 0.10;
        // Sickness finds whatever there is most of, which leaves room for the rest.
        let share = self.species.get(cr.species).count as f32 / self.alive.len().max(1) as f32;
        let sick = 1.0 + self.rules.plague * (share - COMMON).max(0.0);
        let upkeep = cr.form.upkeep * self.rules.warmth * sick;
        let cost = (upkeep + glow + cr.poison * POISON_BURN) * dt;
        let paid = cost.min(cr.energy.max(0.0));
        cr.energy -= paid;
        if paid < cost {
            cr.energy = 0.0;
        }
        self.ledger.heat += paid as f64;
    }

    /// Grow up, mend wounds, and grow back what was bitten off.
    fn grow(&mut self, slot: usize, dt: f32) {
        let body = &self.bodies[slot];
        let cr = &mut self.creatures[slot];
        let base = slot * MAX_CELLS;
        let reserve = cr.form.capacity * 0.15;
        let pace = dt * self.rules.warmth;
        for i in 0..body.len {
            let k = base + i;
            if cr.energy <= reserve {
                return;
            }
            let full = FLESH * body.radius[i] * body.radius[i];
            let (size, hp) = (self.cells.size[k], self.cells.hp[k]);
            if size < 1.0 {
                if size == 0.0 {
                    // A lost part only regrows from a sturdy stump, and not in pain.
                    let stump = self.cells.size[base + body.parent[i] as usize];
                    if stump < 0.7 || cr.pain > 0.1 || cr.energy < reserve * 3.0 {
                        continue;
                    }
                    self.cells.hp[k] = 1.0;
                }
                let grown = (size + GROWTH * pace).min(1.0);
                let cost = full * self.cells.hp[k] * (grown * grown - size * size);
                if cr.energy - cost > reserve * 0.5 {
                    self.cells.size[k] = grown;
                    self.cells.r[k] = body.radius[i] * grown;
                    cr.energy -= cost;
                } else if size == 0.0 {
                    self.cells.hp[k] = 0.0;
                }
            } else if hp < 1.0 {
                let mend = (HEALING * pace).min(1.0 - hp);
                self.cells.hp[k] += mend;
                cr.energy -= full * mend;
            }
        }
    }

    /// Stun every stranger nearby.
    fn shock(&mut self, slot: usize) {
        let cr = &mut self.creatures[slot];
        let (x, y, species, id) = (cr.x, cr.y, cr.species, cr.id);
        let reach = cr.form.reach + SHOCK_REACH * cr.form.volt.sqrt() * 1.6;
        cr.charge = 3.2;
        cr.energy -= SHOCK_COST;
        self.ledger.heat += SHOCK_COST as f64;
        let mut hit = [0u32; 32];
        let mut hits = 0;
        self.creature_grid.around(x, y, reach + 2.0, |other| {
            let o = &self.creatures[other as usize];
            let (dx, dy) = (o.x - x, o.y - y);
            let near =
                dx * dx + dy * dy < (reach + o.form.reach * 0.5) * (reach + o.form.reach * 0.5);
            if o.alive && o.species != species && near && hits < hit.len() {
                hit[hits] = other;
                hits += 1;
            }
        });
        for &other in &hit[..hits] {
            let o = &mut self.creatures[other as usize];
            // Two volt organs cancel out, or shocks would never end.
            if o.form.volt <= 0.0 {
                o.stun = SHOCK_STUN;
                o.pain = 1.0;
            }
        }
        self.events.push(EventKind::Shock, (x, y), id, hits as u32, reach);
    }

    fn breed(&mut self, slot: usize) {
        let cr = &self.creatures[slot];
        let genome = &self.genomes[slot];
        let ready = cr.cooldown <= 0.0
            && self.cells.size[slot * MAX_CELLS] >= 0.98
            && cr.energy > cr.form.capacity * genome.thrift
            && cr.acts[Action::Breed as usize] > -0.3
            && cr.poison < 1.0;
        if !ready {
            return;
        }
        let kids = (genome.brood + 0.5) as usize;
        let budget = cr.energy * genome.invest / kids as f32;
        self.creatures[slot].cooldown = 2.5;
        let mate = self.find_mate(slot);
        for _ in 0..kids {
            self.bear_child(slot, mate, budget);
        }
    }

    fn find_mate(&mut self, slot: usize) -> Option<usize> {
        if self.rules.romance <= 0.0 || !self.rng.chance(self.rules.romance) {
            return None;
        }
        let me = &self.creatures[slot];
        let mut best = (None, 9.0f32);
        self.creature_grid.around(me.x, me.y, 9.0, |other| {
            let o = &self.creatures[other as usize];
            let (dx, dy) = (o.x - me.x, o.y - me.y);
            let d = (dx * dx + dy * dy).sqrt();
            if o.alive && other as usize != slot && o.species == me.species && d < best.1 {
                best = (Some(other as usize), d);
            }
        });
        best.0
    }

    fn bear_child(&mut self, slot: usize, mate: Option<usize>, budget: f32) {
        if self.is_full() {
            return;
        }
        let parent = self.creatures[slot];
        let mut genome = self.genomes[slot];
        if let Some(mate) = mate {
            genome = genome.crossed(&self.genomes[mate], &mut self.rng);
        }
        let genome = genome.mutated(&mut self.rng, &self.rules.mutation);
        let body = self.embody(&genome);
        let full: f32 = FLESH * body.radius[..body.len].iter().map(|r| r * r).sum::<f32>();
        // Most of the budget becomes body, the rest is a packed lunch.
        let size = (budget * 0.62 / full).sqrt().min(0.85);
        if size < 0.27 {
            return;
        }
        let flesh = full * size * size;
        let lunch = budget - flesh;

        // Swimmers leave children in their wake; plants throw their seeds.
        let rooted = parent.form.thrust < 1.0;
        let reach = body.radius[..body.len].iter().fold(0.0f32, |a, r| a.max(*r)) * size * 2.0;
        let mut spot = None;
        for _ in 0..4 {
            let (dx, dy) = if rooted {
                self.rng.unit()
            } else {
                let j = self.rng.signed() * 0.5;
                normalize_or(-parent.c - parent.s * j, -parent.s + parent.c * j, (1.0, 0.0))
            };
            let d = parent.form.reach + reach * 0.6;
            let (x, y) = (parent.x + dx * d, parent.y + dy * d);
            if self.arena.shore_at(x, y) < -0.4 {
                spot = Some((x, y, dx, dy));
                break;
            }
        }
        let Some((x, y, dx, dy)) = spot else { return };

        let species = match self.species.classify(&genome, &body, parent.species) {
            Some(species) => species,
            None => {
                let origin = self.species.get(parent.species).id;
                let new = self.species.found(&genome, &body, origin, self.tick);
                let id = self.species.get(new).id;
                self.events.push(EventKind::Split, (x, y), id, origin, 0.0);
                new
            }
        };
        let Some(child) = self.place(&genome, body, species, size, lunch, (x, y), (dx, dy)) else {
            return;
        };
        let toss = if rooted { self.rng.range(4.0, 13.0) } else { 2.0 };
        let base = child * MAX_CELLS;
        for k in base..base + body.len {
            self.cells.vx[k] = dx * toss;
            self.cells.vy[k] = dy * toss;
        }
        let generation = parent.generation + 1;
        let cr = &mut self.creatures[child];
        cr.parent = parent.id;
        cr.generation = generation;
        self.species.slots[species as usize].generation =
            self.species.get(species).generation.max(generation);
        let id = cr.id;
        let cr = &mut self.creatures[slot];
        cr.energy -= budget;
        cr.kids += 1;
        self.totals.births += 1;
        let species = self.species.get(species).id;
        self.events.push(EventKind::Birth, (x, y), id, species, 0.0);
    }

    /// Take a bitten-off part, and everything that hung on it, out of the body.
    pub(crate) fn sever(&mut self, slot: usize, cell: usize) {
        let mut lost = [false; MAX_CELLS];
        lost[cell] = true;
        for i in cell + 1..self.bodies[slot].len {
            lost[i] = lost[self.bodies[slot].parent[i] as usize];
        }
        self.shed(slot, &lost, 0.0);
        for (i, _) in lost.iter().enumerate().filter(|(_, l)| **l) {
            let k = slot * MAX_CELLS + i;
            self.cells.size[k] = 0.0;
            self.cells.hp[k] = 0.0;
            self.cells.r[k] = 0.0;
        }
    }

    /// Turn some cells into chunks of carrion or, for leaves, into soil. `store` is
    /// energy per unit of body that spills out along with them.
    fn shed(&mut self, slot: usize, lost: &[bool; MAX_CELLS], store: f32) {
        let hue = self.genomes[slot].hue;
        let mut chunk = 0.0;
        let mut last = None;
        for i in 0..self.bodies[slot].len {
            let k = slot * MAX_CELLS + i;
            let area = self.cells.r[k] * self.cells.r[k];
            if !lost[i] || area <= 0.0 {
                continue;
            }
            let energy = area * (FLESH * self.cells.hp[k] + store);
            let at = (self.cells.x[k], self.cells.y[k]);
            if !self.cells.part[k].is_flesh() {
                self.fertilise(at, energy);
                continue;
            }
            chunk += energy;
            last = Some(at);
            // Crumbs would not be worth anybody's while.
            if chunk >= CHUNK {
                self.drop_meat(at, chunk, hue);
                chunk = 0.0;
            }
        }
        if let Some(at) = last {
            self.drop_meat(at, chunk, hue);
        }
    }

    fn drop_meat(&mut self, at: (f32, f32), energy: f32, hue: f32) {
        if energy < CRUMB || !self.motes.push(at.0, at.1, energy, true, hue) {
            self.fertilise(at, energy);
        }
    }

    /// Give energy back to the water as nutrients.
    fn fertilise(&mut self, (x, y): (f32, f32), energy: f32) {
        let h = self.arena.spacing();
        let node = self.arena.node(x, y);
        self.arena.nutrient[node] += energy / (h * h * SOIL_ENERGY);
    }

    /// Remove a creature, returning everything it was made of to the water.
    pub(crate) fn die(&mut self, slot: usize, cause: EventKind) {
        let cr = self.creatures[slot];
        if !cr.alive {
            return;
        }
        self.shed(slot, &[true; MAX_CELLS], cr.energy.max(0.0) / cr.form.mass.max(1e-3));
        self.creatures[slot].alive = false;
        self.free.push(slot as u32);
        match cause {
            EventKind::Starved => self.totals.starved += 1,
            EventKind::Killed => self.totals.killed += 1,
            EventKind::Aged => self.totals.aged += 1,
            _ => self.totals.struck += 1,
        }
        let species = self.species.get(cr.species).id;
        let last = self.species.leave(cr.species);
        self.events.push(cause, (cr.x, cr.y), species, last as u32, cr.form.mass);
        if last {
            self.events.push(EventKind::Extinct, (cr.x, cr.y), species, 0, 0.0);
        }
    }

    /// Clear away bodies that were killed this tick.
    pub(crate) fn clear_doomed(&mut self) {
        for i in 0..self.alive.len() {
            let slot = self.alive[i] as usize;
            if self.creatures[slot].doomed {
                self.die(slot, EventKind::Killed);
            }
        }
        for species in &mut self.species.slots {
            // Diets fade over a couple of minutes, so a role can change.
            if self.tick.is_multiple_of(30) {
                species.diet.iter_mut().for_each(|d| *d *= 0.992);
            }
        }
    }

    /// Strangers and disasters.
    pub(crate) fn fate(&mut self) {
        if self.tick == FIRST_HUNT && self.rules.mutation.parts[Part::Jaw as usize] > 0.0 {
            // Hunters come once there is something to hunt.
            self.arrive_in_force(Founder::Hunter, 8000.0);
            self.arrive_in_force(Founder::Eel, 12_000.0);
        }
        if self.rng.chance(self.rules.strangers * DT) {
            let founder = self.pick_stranger();
            self.arrive(founder, None);
        }
        if self.rng.chance(self.rules.chaos * DT) {
            let at = self.arena.random_point(&mut self.rng, 3.0);
            if self.rng.chance(0.55) {
                let r = self.rng.range(5.0, 13.0);
                self.strike(at, r);
            } else {
                self.bloom(at, 9.0, 60);
            }
        }
    }

    /// Strangers tend to be whatever the drop is short of.
    fn pick_stranger(&mut self) -> Founder {
        let mut have = [0.0f32; DIETS];
        for s in self.species.living() {
            have[main_diet(s) as usize] += s.count as f32;
        }
        let unit = self.arena.area / 1000.0;
        let flesh =
            have.iter().sum::<f32>() - have[Diet::Light as usize] - have[Diet::Soil as usize];
        let mut weights = [0.0; FOUNDERS.len()];
        for (sort, weight) in FOUNDERS.iter().zip(&mut weights) {
            // How many of this diet make the drop feel lived in, and whether there
            // is anything for them to eat.
            let (enough, fed) = match sort.diet {
                Diet::Light => (10.0, true),
                Diet::Plankton => (6.0, true),
                Diet::Leaves => (3.0, have[Diet::Light as usize] > 6.0 * unit),
                Diet::Flesh => (1.5, flesh > 5.0 * unit),
                Diet::Carrion => (1.0, flesh > 5.0 * unit),
                Diet::Soil => (1.0, true),
                Diet::Siphon => (1.0, have[Diet::Light as usize] > 6.0 * unit),
            };
            let short = clamp01(1.0 - have[sort.diet as usize] / (enough * unit));
            *weight = if fed { 0.12 + short } else { 0.02 } * self.rules.favour(sort.badge);
        }
        FOUNDERS[self.rng.weighted(&weights).unwrap_or(0)].founder
    }

    /// Something heavy falls into the water.
    pub fn strike(&mut self, (x, y): (f32, f32), radius: f32) {
        self.index_creatures();
        for i in 0..self.alive.len() {
            let slot = self.alive[i] as usize;
            let (dx, dy) = (self.creatures[slot].x - x, self.creatures[slot].y - y);
            let d = (dx * dx + dy * dy).sqrt();
            if d < radius * 0.6 {
                self.die(slot, EventKind::Struck);
            } else if d < radius * 2.2 {
                let shove = 16.0 * (1.0 - d / (radius * 2.2)) / d.max(0.5);
                let base = slot * MAX_CELLS;
                for k in base..base + self.bodies[slot].len {
                    self.cells.vx[k] += dx * shove;
                    self.cells.vy[k] += dy * shove;
                }
                self.creatures[slot].pain = 1.0;
            }
        }
        self.index_creatures();
        self.events.push(EventKind::Splash, (x, y), 0, 0, radius);
    }

    /// A burst of plankton.
    pub fn bloom(&mut self, (x, y): (f32, f32), radius: f32, count: usize) {
        for _ in 0..count {
            let (dx, dy) = self.rng.unit();
            let r = radius * self.rng.f32().sqrt();
            self.add_plankton((x + dx * r, y + dy * r));
        }
        self.events.push(EventKind::Bloom, (x, y), 0, 0, radius);
    }

    /// Clone a creature's genome, for the specimen jar.
    pub fn genome_of(&self, id: u32) -> Option<&Genome> {
        self.slot_of(id).map(|slot| &self.genomes[slot])
    }

    pub fn slot_of(&self, id: u32) -> Option<usize> {
        self.creatures.iter().position(|c| c.alive && c.id == id)
    }
}

/// Tick at which the first hunters arrive in a new world.
const FIRST_HUNT: u64 = 45 * 30;

/// What a species mostly lives on.
pub fn main_diet(species: &Species) -> Diet {
    use Diet::*;
    let all = [Light, Plankton, Leaves, Flesh, Carrion, Soil, Siphon];
    let mut best = Light;
    let mut most = -1.0;
    for d in all {
        if species.diet[d as usize] > most {
            most = species.diet[d as usize];
            best = d;
        }
    }
    best
}
