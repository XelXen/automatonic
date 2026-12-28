//! Motion: swimming, touching, and keeping bodies in shape.
//!
//! Bodies are soft. Each cell moves on its own and is then pulled back towards the
//! pose the body wants to hold (shape matching). That is unconditionally stable,
//! costs next to nothing, and makes creatures bend and wobble for free.

use crate::brain::Action;
use crate::events::EventKind;
use crate::genome::MAX_CELLS;
use crate::math::{TAU, clamp01, lerp, sin};
use crate::parts::{Part, knack};
use crate::species::Diet;
use crate::tuning::*;
use crate::world::{Form, Hold, World};

/// What a wound released, and whether it was the last one.
#[derive(Default)]
struct Wound {
    energy: f32,
    fatal: bool,
}

/// How far a pose correction goes per tick.
const STIFFNESS: f32 = 0.55;
/// How far overlapping bodies are pushed apart per tick.
const PUSH: f32 = 0.45;
const MAX_SPEED: f32 = 26.0;
/// Bodies this close count as touching.
const SKIN: f32 = 0.06;
/// Slack around a body's outline for bending and for this tick's motion.
const SLACK: f32 = 0.35;

impl World {
    /// Turn decisions into motion.
    pub(crate) fn swim(&mut self) {
        let dt = DT;
        let World { creatures, cells, genomes, bodies, arena, rules, alive, ledger, .. } = self;
        for &slot in alive.iter() {
            let slot = slot as usize;
            let cr = &mut creatures[slot];
            let form = cr.form;
            let awake = cr.stun <= 0.0;
            let vigour = 1.0 - (cr.poison * 0.5).min(0.6);
            let want = |a: Action| if awake { cr.acts[a as usize] * vigour } else { 0.0 };
            let (swim, turn) = (want(Action::Swim).max(0.0), want(Action::Turn));
            cr.swim += (swim - cr.swim) * 0.16;
            cr.turn += (turn - cr.turn) * 0.22;
            cr.phase += dt * genomes[slot].gait * (0.3 + 1.7 * cr.swim);

            let cost = form.effort * cr.swim * cr.swim * dt;
            let paid = cost.min(cr.energy.max(0.0));
            cr.energy -= paid;
            ledger.heat += paid as f64;

            let free = 1.0 - form.anchor;
            let (wx, wy) = arena.flow_at(cr.x, cr.y);
            let (wx, wy) = (wx * free, wy * free);
            let push = form.thrust * cr.swim * dt;
            let spin = (form.torque * cr.turn + form.skew * cr.swim) * dt;
            let drag = rules.drag * form.slip * dt * (1.0 + 6.0 * form.anchor);
            let (ahead, aside) = (1.0 / (1.0 + drag), 1.0 / (1.0 + drag * KEEL));
            let (c, s) = (cr.c, cr.s);
            let base = slot * MAX_CELLS;
            for k in base..base + bodies[slot].len {
                let (x, y) = (cells.x[k], cells.y[k]);
                let (vx, vy) = (cells.vx[k] - wx, cells.vy[k] - wy);
                let along = (vx * c + vy * s + push) * ahead;
                let across = (vy * c - vx * s) * aside;
                let vx = along * c - across * s + wx - (y - cr.y) * spin;
                let vy = along * s + across * c + wy + (x - cr.x) * spin;
                cells.px[k] = x;
                cells.py[k] = y;
                cells.x[k] = x + vx * dt;
                cells.y[k] = y + vy * dt;
            }
        }
    }

    /// Find every pair of touching cells and let them push, bite and sting.
    pub(crate) fn touch(&mut self) {
        // Lent out while contacts change the creatures the grid was made from.
        let grid = std::mem::take(&mut self.creature_grid);
        let mut near = std::mem::take(&mut self.near);
        for i in 0..self.alive.len() {
            let a = self.alive[i] as usize;
            let me = &self.creatures[a];
            let (x, y, reach, calm) = (me.x, me.y, me.form.reach, me.form.calm);
            let turn = self.tick + a as u64;
            // The larger body looks for the smaller ones, so that every pair is found
            // exactly once and nobody has to look further than twice its own size.
            near.clear();
            grid.around(x, y, 2.0 * reach + SLACK, |b| {
                let o = &self.creatures[b as usize];
                // Two plants leaning on each other can wait for their turn.
                if calm && o.form.calm && !(turn + b as u64).is_multiple_of(TURNS) {
                    return;
                }
                let smaller = o.form.reach < reach || (o.form.reach == reach && (b as usize) < a);
                let (dx, dy, gap) = (o.x - x, o.y - y, reach + o.form.reach + SLACK);
                if smaller && dx * dx + dy * dy < gap * gap {
                    near.push(b);
                }
            });
            for &b in &near {
                self.touch_pair(a, b as usize);
            }
        }
        self.creature_grid = grid;
        self.near = near;
    }

    fn touch_pair(&mut self, a: usize, b: usize) {
        let (from_a, from_b) = (a * MAX_CELLS, b * MAX_CELLS);
        let o = &self.creatures[b];
        let (ox, oy, outline) = (o.x, o.y, o.form.reach + SLACK);
        for i in from_a..from_a + self.bodies[a].len {
            let (x, y, r) = (self.cells.x[i], self.cells.y[i], self.cells.r[i]);
            let gap = r + outline;
            if r <= 0.0 || (x - ox) * (x - ox) + (y - oy) * (y - oy) > gap * gap {
                continue;
            }
            // All sixteen distances at once; the compiler turns this into SIMD.
            let span = from_b..from_b + MAX_CELLS;
            let xs: &[f32; MAX_CELLS] = self.cells.x[span.clone()].try_into().unwrap();
            let ys: &[f32; MAX_CELLS] = self.cells.y[span.clone()].try_into().unwrap();
            let rs: &[f32; MAX_CELLS] = self.cells.r[span].try_into().unwrap();
            let mut depth = [0.0f32; MAX_CELLS];
            for j in 0..MAX_CELLS {
                let (dx, dy, gap) = (xs[j] - x, ys[j] - y, r + rs[j] + SKIN);
                depth[j] = gap * gap - dx * dx - dy * dy;
            }
            for j in 0..self.bodies[b].len {
                let k = from_b + j;
                if depth[j] > 0.0 && self.cells.r[k] > 0.0 && self.cells.r[i] > 0.0 {
                    let (dx, dy) =
                        (self.cells.x[k] - self.cells.x[i], self.cells.y[k] - self.cells.y[i]);
                    let gap = self.cells.r[i] + self.cells.r[k] + SKIN;
                    self.contact(i, k, dx, dy, dx * dx + dy * dy, gap);
                }
            }
        }
    }

    /// Two cells of different bodies touch; `(dx, dy)` leads from `a` to `b`.
    #[inline]
    fn contact(&mut self, a: usize, b: usize, dx: f32, dy: f32, d2: f32, gap: f32) {
        let (sa, sb) = (a / MAX_CELLS, b / MAX_CELLS);
        let d = d2.sqrt().max(1e-3);
        let overlap = gap - SKIN * 1.7 - d;
        if overlap > 0.0 {
            // Heavy and rooted bodies stand their ground.
            let weight = |slot: usize| {
                let form = &self.creatures[slot].form;
                form.mass * (1.0 + 5.0 * form.anchor)
            };
            let (wa, wb) = (weight(sa), weight(sb));
            let push = overlap * PUSH / (d * (wa + wb));
            let (pa, pb) = (push * wb, push * wa);
            self.cells.x[a] -= dx * pa;
            self.cells.y[a] -= dy * pa;
            self.cells.x[b] += dx * pb;
            self.cells.y[b] += dy * pb;
        }
        self.creatures[sa].touch = 1.0;
        self.creatures[sb].touch = 1.0;
        self.creatures[sa].crowd += 1.0;
        self.creatures[sb].crowd += 1.0;

        let armed = |p: Part| matches!(p, Part::Jaw | Part::Mouth | Part::Thorn | Part::Grip);
        if armed(self.cells.part[a]) {
            self.attack(a, b);
        }
        if armed(self.cells.part[b]) {
            self.attack(b, a);
        }
    }

    /// Cell `a` does whatever its part does to a stranger's cell `b`.
    fn attack(&mut self, a: usize, b: usize) {
        let (sa, sb) = (a / MAX_CELLS, b / MAX_CELLS);
        if self.cells.r[a] <= 0.0 || self.cells.r[b] <= 0.0 {
            return;
        }
        let (me, other) = (&self.creatures[sa], &self.creatures[sb]);
        if me.stun > 0.0 || me.doomed || other.doomed {
            return;
        }
        let kin = me.species == other.species;
        let area = self.cells.r[a] * self.cells.r[a];
        let victim_part = self.cells.part[b];
        let bite = me.acts[Action::Bite as usize];
        let hungry = me.energy < me.form.capacity * 0.97;
        let (mine, theirs) = (me.form, other.form);
        match self.cells.part[a] {
            Part::Jaw => {
                // Eating your own kind takes real determination.
                if !hungry || bite < if kin { 0.75 } else { -0.2 } {
                    return;
                }
                let leafy = victim_part == Part::Leaf;
                let crush = self.cells.tune[a];
                let power = BITE * area * (0.6 + 0.4 * bite) * lerp(1.0, 0.45, crush);
                // Teeth are the wrong tool for plants: the leafier, the harder.
                let soft = (1.0 - theirs.wood) * (1.0 - theirs.wood);
                let through = 1.0 - theirs.armour * (1.0 - 0.8 * crush);
                let wound = self.wound(sb, b, power * soft * through * DT);
                let yields = if leafy { 0.5 } else { 1.0 } * mine.carnivore;
                let gain = wound.energy * self.rules.flesh * yields;
                self.ledger.heat += (wound.energy - gain) as f64;
                self.nourish(sa, if leafy { Diet::Leaves } else { Diet::Flesh }, gain);
                if wound.fatal {
                    self.creatures[sa].kills += 1;
                    self.species.slots[self.creatures[sa].species as usize].kills += 1;
                }
                self.suffer_for_it(sa, a, &theirs, 1.0, DT);
                if (self.tick + a as u64).is_multiple_of(9) {
                    let at = (self.cells.x[b], self.cells.y[b]);
                    let (ia, ib) = (self.creatures[sa].id, self.creatures[sb].id);
                    self.events.push(EventKind::Bite, at, ia, ib, gain);
                }
            }
            Part::Mouth => {
                if kin || victim_part != Part::Leaf || !hungry {
                    return;
                }
                // The shorter a leaf was cropped, the harder it is to get at. Hungry
                // grazers therefore move on while the meadow can still recover.
                let sward = clamp01((self.cells.hp[b] - STUBBLE) / (1.0 - STUBBLE));
                let beak = knack(self.cells.tune[a]) * sward * sward;
                let wound = self.wound(sb, b, GRAZE * area * beak * (1.0 - theirs.armour) * DT);
                let gain = wound.energy * GRAZE_YIELD * mine.herbivore;
                self.ledger.heat += (wound.energy - gain) as f64;
                self.nourish(sa, Diet::Leaves, gain);
                self.suffer_for_it(sa, a, &theirs, 0.6, DT);
                if (self.tick + a as u64).is_multiple_of(14) {
                    let at = (self.cells.x[b], self.cells.y[b]);
                    let id = self.creatures[sa].id;
                    self.events.push(EventKind::Graze, at, id, 0, gain);
                }
            }
            Part::Thorn => {
                if !kin {
                    // A thorn pricks whoever runs into it, not whoever stands there.
                    let (dx, dy) =
                        (self.cells.vx[a] - self.cells.vx[b], self.cells.vy[a] - self.cells.vy[b]);
                    let hit = clamp01((dx * dx + dy * dy).sqrt() / 3.0 - 0.15);
                    self.sting(sb, b, THORN_DAMAGE * area * hit * (1.0 - theirs.armour) * DT);
                }
            }
            Part::Grip => {
                let willing = me.hold.id == 0 && me.acts[Action::Hold as usize] > 0.0;
                if !kin && willing && mine.mass < theirs.mass * 1.5 {
                    let hold = Hold {
                        cell: (a % MAX_CELLS) as u8,
                        target: sb as u32,
                        id: other.id,
                        target_cell: (b % MAX_CELLS) as u8,
                    };
                    self.creatures[sa].hold = hold;
                }
            }
            _ => {}
        }
    }

    /// What it costs to spend `dt` with your mouth on a body with thorns or venom.
    pub(crate) fn suffer_for_it(
        &mut self,
        slot: usize,
        k: usize,
        victim: &Form,
        share: f32,
        dt: f32,
    ) {
        let me = &mut self.creatures[slot];
        me.chew = 1.0;
        me.poison = (me.poison + victim.venom * VENOM_DOSE * share * dt).min(4.0);
        if victim.thorns > 0.0 {
            let through = share * (1.0 - me.form.armour);
            self.sting(slot, k, victim.thorns * THORN_DAMAGE * through * dt);
        }
    }

    /// Destroy up to `area` of a cell. The caller decides what becomes of the energy
    /// that spills out.
    fn wound(&mut self, slot: usize, k: usize, area: f32) -> Wound {
        let cr = &mut self.creatures[slot];
        let whole = self.cells.r[k] * self.cells.r[k];
        if whole <= 0.0 || area <= 0.0 || cr.doomed {
            return Wound::default();
        }
        let toughness = self.cells.part[k].spec().toughness;
        let mut loss = (area / (whole * toughness)).min(self.cells.hp[k]);
        if self.cells.hp[k] - loss < 1e-3 {
            loss = self.cells.hp[k];
        }
        // The victim also bleeds some of what it carries.
        let store = cr.energy.max(0.0);
        let blood = (store * loss * whole / cr.form.mass.max(0.1)).min(store);
        cr.energy -= blood;
        cr.pain = 1.0;
        self.cells.hp[k] -= loss;
        let dead = self.cells.hp[k] <= 0.0;
        let heart = k.is_multiple_of(MAX_CELLS);
        if dead && heart {
            cr.doomed = true;
        } else if dead {
            self.sever(slot, k % MAX_CELLS);
        }
        Wound { energy: FLESH * whole * loss + blood, fatal: dead && heart }
    }

    /// A wound nobody feeds on.
    pub(crate) fn sting(&mut self, slot: usize, k: usize, area: f32) {
        self.ledger.heat += self.wound(slot, k, area).energy as f64;
    }

    /// Bend every body back into shape and keep it in the water.
    pub(crate) fn hold_shape(&mut self) {
        self.pull_grips();
        let World { creatures, cells, genomes, bodies, arena, alive, .. } = self;
        let inv_dt = 1.0 / DT;
        for &slot in alive.iter() {
            let slot = slot as usize;
            let cr = &mut creatures[slot];
            let form = cr.form;
            let base = slot * MAX_CELLS;
            let span = base..base + bodies[slot].len;

            let (mut mx, mut my, mut mass) = (0.0, 0.0, 1e-6);
            for k in span.clone() {
                let m = cells.r[k] * cells.r[k];
                mx += cells.x[k] * m;
                my += cells.y[k] * m;
                mass += m;
            }
            let (mx, my) = (mx / mass, my / mass);
            // Rotation that best maps the rest pose on to where the cells are now.
            let (mut dot, mut cross) = (0.0, 0.0);
            for k in span.clone() {
                let m = cells.r[k] * cells.r[k];
                let (dx, dy) = (cells.x[k] - mx, cells.y[k] - my);
                dot += m * (cells.rx[k] * dx + cells.ry[k] * dy);
                cross += m * (cells.rx[k] * dy - cells.ry[k] * dx);
            }
            let l = (dot * dot + cross * cross).sqrt();
            if l > 1e-5 {
                (cr.c, cr.s) = (dot / l, cross / l);
            }
            let (c, s) = (cr.c, cr.s);

            // Swimming bends the pose: a wave runs down the body and grows towards
            // the tail, and turning curls the tail outwards.
            let length = (form.front + form.back).max(0.1);
            let sway = genomes[slot].sway * (0.12 + 0.88 * cr.swim) * length * 0.13;
            let curl = cr.turn * length * 0.16;
            let mut bend = [0.0f32; MAX_CELLS];
            let (mut shift, mut lever, mut twist) = (0.0, 0.0, 1e-6);
            for k in span.clone() {
                let rx = cells.rx[k];
                let u = clamp01((form.front - rx) / length);
                let b = u * u * (sway * sin(TAU * (cr.phase - 0.55 * u)) - curl);
                let m = cells.r[k] * cells.r[k];
                bend[k - base] = b;
                shift += m * b;
                lever += m * rx * b;
                twist += m * rx * rx;
            }
            // Bending must neither push nor spin the body as a whole. Without this,
            // wriggling is a free engine, and evolution finds it within minutes.
            let (shift, lever) = (shift / mass, lever / twist);
            let near_shore = arena.shore_at(mx, my) > -(form.reach + 0.6);
            for k in span {
                let rx = cells.rx[k];
                let ry = cells.ry[k] + bend[k - base] - shift - lever * rx;
                let (gx, gy) = (mx + c * rx - s * ry, my + s * rx + c * ry);
                let mut x = cells.x[k] + (gx - cells.x[k]) * STIFFNESS;
                let mut y = cells.y[k] + (gy - cells.y[k]) * STIFFNESS;
                if near_shore {
                    let (d, nx, ny) = arena.shore_normal(x, y);
                    let out = d + cells.r[k] * 0.85;
                    if out > 0.0 {
                        x -= nx * out;
                        y -= ny * out;
                    }
                }
                let (mut vx, mut vy) = ((x - cells.px[k]) * inv_dt, (y - cells.py[k]) * inv_dt);
                let speed2 = vx * vx + vy * vy;
                if speed2 > MAX_SPEED * MAX_SPEED {
                    let brake = MAX_SPEED / speed2.sqrt();
                    (vx, vy) = (vx * brake, vy * brake);
                    (x, y) = (cells.px[k] + vx * DT, cells.py[k] + vy * DT);
                }
                cells.x[k] = x;
                cells.y[k] = y;
                cells.vx[k] = vx;
                cells.vy[k] = vy;
            }
            (cr.x, cr.y) = (mx, my);
        }
    }

    /// Grips drag their owner along with whatever they hold.
    fn pull_grips(&mut self) {
        for i in 0..self.alive.len() {
            let slot = self.alive[i] as usize;
            let hold = self.creatures[slot].hold;
            if hold.id == 0 {
                continue;
            }
            let host = &self.creatures[hold.target as usize];
            let mine = slot * MAX_CELLS + hold.cell as usize;
            let theirs = hold.target as usize * MAX_CELLS + hold.target_cell as usize;
            let willing = self.creatures[slot].acts[Action::Hold as usize] > -0.3;
            let holds = willing
                && host.alive
                && host.id == hold.id
                && self.cells.r[mine] > 0.0
                && self.cells.r[theirs] > 0.0;
            if !holds {
                self.creatures[slot].hold = Hold::default();
                continue;
            }
            let (dx, dy) = (
                self.cells.x[theirs] - self.cells.x[mine],
                self.cells.y[theirs] - self.cells.y[mine],
            );
            let d = (dx * dx + dy * dy).sqrt().max(1e-3);
            let rest = self.cells.r[mine] + self.cells.r[theirs] * 0.9;
            if d > rest * 4.0 {
                self.creatures[slot].hold = Hold::default();
                continue;
            }
            let pull = (d - rest) / d * 0.5;
            let (ma, mb) = (self.creatures[slot].form.mass, host.form.mass);
            let share = mb / (ma + mb);
            self.cells.x[mine] += dx * pull * share;
            self.cells.y[mine] += dy * pull * share;
            self.cells.x[theirs] -= dx * pull * (1.0 - share);
            self.cells.y[theirs] -= dy * pull * (1.0 - share);
        }
    }
}
