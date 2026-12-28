//! The world: all state, and the order in which things happen each tick.

use crate::arena::{Arena, Climate};
use crate::brain::{ACTIONS, Action, HIDDEN, SENSES};
use crate::events::{EventKind, Events};
use crate::founders::{FOUNDERS, Founder};
use crate::genome::{Body, Genome, MAX_CELLS};
use crate::grid::Grid;
use crate::inks::{Levels, Rules};
use crate::math::{Rng, clamp01};
use crate::parts::Part;
use crate::species::{DIETS, Diet, Registry};
use crate::tuning::*;

/// What a body can do right now, worked out from its cells whenever they change.
#[derive(Clone, Copy, Debug, Default)]
pub struct Form {
    /// Sum of squared radii.
    pub mass: f32,
    /// Distance from the centre to the outermost skin.
    pub reach: f32,
    /// How far the body stretches ahead of and behind its centre.
    pub front: f32,
    pub back: f32,
    /// Drag relative to a round body of the same size.
    pub slip: f32,

    pub thrust: f32,
    pub torque: f32,
    /// Turning caused by tails that push off-centre.
    pub skew: f32,
    /// Energy per second at full speed.
    pub effort: f32,
    /// Energy per second at rest.
    pub upkeep: f32,
    pub capacity: f32,

    pub leaf: f32,
    /// 0 is a shade leaf, 1 a sun leaf.
    pub leaf_tune: f32,
    /// Share of the foliage that a mouth can still get at.
    pub ripe: f32,
    /// Share of the body that is leaves, whether bitten or whole.
    pub wood: f32,
    /// How tempting the body looks to a hunter, 0 to 1.
    pub appeal: f32,
    pub mouth: f32,
    /// 0 lives on plankton, 1 on leaves.
    pub taste: f32,
    pub jaw: f32,
    /// 0 slices the living, 1 cracks shells and the bones of the dead.
    pub crush: f32,
    /// How well the body digests what its mouths and its jaws bring in. A gut that
    /// has to handle both does neither well.
    pub herbivore: f32,
    pub carnivore: f32,
    pub eyes: f32,
    pub smell: f32,
    /// Share of a bite that never reaches the flesh.
    pub armour: f32,
    pub thorns: f32,
    pub venom: f32,
    pub lamp: f32,
    pub volt: f32,
    pub grip: f32,
    pub root: f32,
    /// 0 drifts with the water, 1 stands still in it.
    pub anchor: f32,
    /// Neither moves by itself nor does anything to what it touches.
    pub calm: bool,
}

/// A grip holding on to someone else's cell.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Hold {
    pub cell: u8,
    pub target: u32,
    /// Id of the victim; zero means nothing is held.
    pub id: u32,
    pub target_cell: u8,
}

/// Where a creature was when the renderer last looked.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Pose {
    pub x: f32,
    pub y: f32,
    pub c: f32,
    pub s: f32,
    pub phase: f32,
}

#[derive(Clone, Copy, Debug)]
pub struct Creature {
    pub alive: bool,
    pub id: u32,
    pub parent: u32,
    /// Slot in the species registry.
    pub species: u32,
    pub generation: u32,
    pub kids: u32,
    pub kills: u32,

    /// Size of the body relative to what the genome says.
    pub bulk: f32,
    pub age: f32,
    pub lifespan: f32,
    pub energy: f32,

    /// Centre of mass, and heading as cosine and sine.
    pub x: f32,
    pub y: f32,
    pub c: f32,
    pub s: f32,
    /// Tail beats since birth.
    pub phase: f32,
    pub swim: f32,
    pub turn: f32,

    /// Fading marks of recent events, each in `[0, 1]`.
    pub pain: f32,
    pub touch: f32,
    pub chew: f32,
    pub crowd: f32,
    pub poison: f32,
    /// Seconds until it can move, breed or discharge again.
    pub stun: f32,
    pub cooldown: f32,
    pub charge: f32,
    pub whim: f32,
    /// Direction of whatever it is looking at; length is how close that is.
    pub gaze: (f32, f32),

    pub senses: [f32; SENSES],
    pub memory: [f32; HIDDEN],
    pub acts: [f32; ACTIONS],
    pub form: Form,
    pub hold: Hold,
    /// Energy eaten over its life, by source.
    pub diet: [f32; DIETS],
    /// Set when a blow was fatal; the body is cleared away at the end of the tick.
    pub doomed: bool,
    pub seen: Pose,
}

/// Cells of all creatures, `MAX_CELLS` slots each, as parallel arrays.
#[derive(Default)]
pub struct Cells {
    pub x: Vec<f32>,
    pub y: Vec<f32>,
    /// Position at the start of the tick.
    pub px: Vec<f32>,
    pub py: Vec<f32>,
    pub vx: Vec<f32>,
    pub vy: Vec<f32>,
    /// Rest position relative to the centre of mass, in the body's frame.
    pub rx: Vec<f32>,
    pub ry: Vec<f32>,
    /// Current radius.
    pub r: Vec<f32>,
    /// Growth towards the adult radius; zero for a part that was bitten off.
    pub size: Vec<f32>,
    pub hp: Vec<f32>,
    pub part: Vec<Part>,
    pub tune: Vec<f32>,
    /// Position when the renderer last looked.
    pub seen_x: Vec<f32>,
    pub seen_y: Vec<f32>,
}

impl Cells {
    pub fn resize(&mut self, creatures: usize) {
        let n = creatures * MAX_CELLS;
        for v in [
            &mut self.x,
            &mut self.y,
            &mut self.px,
            &mut self.py,
            &mut self.vx,
            &mut self.vy,
            &mut self.rx,
            &mut self.ry,
            &mut self.r,
            &mut self.size,
            &mut self.hp,
            &mut self.tune,
            &mut self.seen_x,
            &mut self.seen_y,
        ] {
            v.resize(n, 0.0);
        }
        self.part.resize(n, Part::Heart);
    }
}

/// Plankton and scraps of meat floating in the water.
#[derive(Default)]
pub struct Motes {
    pub x: Vec<f32>,
    pub y: Vec<f32>,
    pub seen_x: Vec<f32>,
    pub seen_y: Vec<f32>,
    /// Zero marks a mote that was eaten and will be swept up.
    pub energy: Vec<f32>,
    pub meat: Vec<bool>,
    /// Pigment of the body the meat came from. For plankton, just a number of its own.
    pub hue: Vec<f32>,
}

impl Motes {
    pub fn len(&self) -> usize {
        self.x.len()
    }

    pub fn is_empty(&self) -> bool {
        self.x.is_empty()
    }

    pub fn push(&mut self, x: f32, y: f32, energy: f32, meat: bool, hue: f32) -> bool {
        if self.len() >= MAX_MOTES {
            return false;
        }
        self.x.push(x);
        self.y.push(y);
        self.seen_x.push(x);
        self.seen_y.push(y);
        self.energy.push(energy);
        self.meat.push(meat);
        self.hue.push(hue);
        true
    }

    pub fn swap_remove(&mut self, i: usize) {
        self.x.swap_remove(i);
        self.y.swap_remove(i);
        self.seen_x.swap_remove(i);
        self.seen_y.swap_remove(i);
        self.energy.swap_remove(i);
        self.meat.swap_remove(i);
        self.hue.swap_remove(i);
    }
}

/// Where energy entered and left. Together with the energy stored in the world this
/// always adds up; `tests/world.rs` holds the simulation to it.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Ledger {
    pub sunlight: f64,
    pub plankton: f64,
    /// Energy brought in by founders, strangers and the player.
    pub arrivals: f64,
    /// Nutrients that well up from below, minus those that sink.
    pub seepage: f64,
    /// Energy spent on being alive.
    pub heat: f64,
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Totals {
    pub births: u64,
    pub starved: u64,
    pub killed: u64,
    pub aged: u64,
    pub struck: u64,
    pub arrivals: u64,
}

pub struct World {
    pub seed: u64,
    pub tick: u64,
    pub rng: Rng,
    pub levels: Levels,
    pub rules: Rules,
    pub arena: Arena,
    pub climate: Climate,

    pub creatures: Vec<Creature>,
    pub genomes: Vec<Genome>,
    pub bodies: Vec<Body>,
    pub cells: Cells,
    /// Slots of living creatures, in ascending order.
    pub alive: Vec<u32>,
    pub free: Vec<u32>,
    pub next_id: u32,

    pub motes: Motes,
    pub species: Registry,
    pub events: Events,
    pub ledger: Ledger,
    pub totals: Totals,
    /// Fraction of a plankton speck still owed to the water.
    pub plankton_due: f32,

    pub(crate) creature_grid: Grid,
    pub(crate) mote_grid: Grid,
    /// Scratch list of bodies near the one being looked at.
    pub(crate) near: Vec<u32>,
}

impl World {
    /// An empty drop. Call [`World::genesis`] to put the first life in it.
    pub fn new(seed: u64, levels: Levels) -> World {
        let rules = Rules::new(&levels);
        let mut world = World {
            seed,
            tick: 0,
            rng: Rng::new(seed),
            levels,
            rules,
            arena: Arena::new(&rules, seed),
            climate: Climate::new(),
            creatures: Vec::new(),
            genomes: Vec::new(),
            bodies: Vec::new(),
            cells: Cells::default(),
            alive: Vec::new(),
            free: Vec::new(),
            next_id: 1,
            motes: Motes::default(),
            species: Registry::new(),
            events: Events::default(),
            ledger: Ledger::default(),
            totals: Totals::default(),
            plankton_due: 0.0,
            creature_grid: Grid::new(5.0),
            mote_grid: Grid::new(4.0),
            near: Vec::new(),
        };
        world.arena.reshape(&rules);
        world.arena.update_light(&rules, 1.0, 0.0);
        world.arena.update_flow(&rules, 0.0);
        world.ledger.seepage = world.stored_in_water();
        world
    }

    /// Scatter families of founders and a first helping of plankton. Hunters are left
    /// out: they arrive once there is something to hunt.
    pub fn genesis(&mut self) {
        for sort in &FOUNDERS {
            // Water that each family has to itself.
            let room = match sort.founder {
                Founder::Hunter | Founder::Eel => continue,
                Founder::Flower => 900.0,
                Founder::Sipper => 1100.0,
                Founder::Grazer => 5000.0,
                _ => 11_000.0,
            };
            self.arrive_in_force(sort.founder, room);
        }
        self.stock();
    }

    /// A first helping of plankton. Without `genesis`, that makes a drop that waits for
    /// somebody to be put into it.
    pub fn stock(&mut self) {
        for _ in 0..(self.arena.area / 14.0).ceil() as usize {
            let at = self.arena.plankton_point(&self.rules, 0.0, &mut self.rng);
            self.add_plankton(at);
        }
    }

    /// Change one ink. Takes effect gradually where a jump would be violent.
    pub fn set_level(&mut self, ink: usize, level: f32) {
        if let Some(slot) = self.levels.get_mut(ink) {
            *slot = level.clamp(0.0, 1.0);
            self.rules = Rules::new(&self.levels);
        }
    }

    pub fn tick(&mut self) {
        self.tick_timed(|_| {});
    }

    /// One tick, calling `lap` with a name after each phase, for profiling.
    #[inline]
    pub fn tick_timed(&mut self, mut lap: impl FnMut(&'static str)) {
        self.tick += 1;
        self.climate.advance(&self.rules, DT);
        match self.tick % 8 {
            0 => {
                self.arena.reshape(&self.rules);
                self.arena.update_flow(&self.rules, self.climate.time);
            }
            4 => self.repaint_light(),
            _ => {}
        }
        if self.tick.is_multiple_of(TURNS) {
            let before = self.stored_in_water();
            self.arena.update_fields(&self.rules, DT * TURNS as f32);
            self.ledger.seepage += self.stored_in_water() - before;
        }

        lap("water");
        self.drift_motes();
        lap("motes");
        self.index_creatures();
        lap("index");
        for i in 0..self.alive.len() {
            let slot = self.alive[i] as usize;
            if (slot as u64 + self.tick).is_multiple_of(TURNS) {
                self.sense_and_think(slot);
                self.live(slot, DT * TURNS as f32);
            }
        }
        lap("think and live");
        self.swim();
        lap("swim");
        self.touch();
        lap("touch");
        self.hold_shape();
        lap("hold shape");
        self.eat();
        lap("eat");
        self.clear_doomed();
        self.fate();
        lap("rest");
    }

    fn repaint_light(&mut self) {
        self.arena.update_light(&self.rules, self.climate.sky, self.climate.time);
        for &slot in &self.alive {
            let cr = &self.creatures[slot as usize];
            if cr.form.lamp > 0.0 {
                let glow = clamp01(cr.acts[Action::Glow as usize]) * cr.form.lamp.min(1.0);
                self.arena.shine(cr.x, cr.y, 7.0, glow * 1.1);
            }
        }
    }

    /// List the living and file them by position.
    pub(crate) fn index_creatures(&mut self) {
        self.alive.clear();
        self.alive.extend(
            self.creatures.iter().enumerate().filter(|(_, c)| c.alive).map(|(i, _)| i as u32),
        );
        let creatures = &self.creatures;
        self.creature_grid.rebuild(
            self.arena.extent,
            self.alive.iter().map(|&i| (i, creatures[i as usize].x, creatures[i as usize].y)),
        );
    }

    /// Book energy eaten by a creature under the right heading.
    #[inline]
    pub(crate) fn nourish(&mut self, slot: usize, diet: Diet, energy: f32) {
        let cr = &mut self.creatures[slot];
        // Whatever does not fit is lost, so gluttony does not pay.
        let room = (cr.form.capacity - cr.energy).max(0.0);
        let kept = energy.min(room);
        cr.energy += kept;
        cr.diet[diet as usize] += kept;
        self.species.slots[cr.species as usize].diet[diet as usize] += kept;
        self.ledger.heat += (energy - kept) as f64;
    }

    /// As many families as fit when each needs this much room; more of those that
    /// are known for a part whose ink is strong.
    pub(crate) fn arrive_in_force(&mut self, founder: Founder, room: f32) {
        let favour = self.rules.favour(FOUNDERS[founder as usize].badge);
        for _ in 0..(self.arena.area / room * favour).ceil() as usize {
            self.arrive(founder, None);
        }
    }

    /// Grow a genome into a body of the size that is usual in this drop.
    pub(crate) fn embody(&self, genome: &Genome) -> Body {
        genome.develop().scaled(self.rules.bulk)
    }

    /// A family of newcomers from outside the drop.
    pub fn arrive(&mut self, founder: Founder, at: Option<(f32, f32)>) {
        let genome = founder.genome(&mut self.rng, self.rules.instinct, &self.rules.mutation);
        let family = FOUNDERS[founder as usize].family;
        let at = at.unwrap_or_else(|| self.landing(founder));
        self.settle(&genome, at, family);
    }

    /// Where a founder of this sort stands a chance.
    fn landing(&mut self, founder: Founder) -> (f32, f32) {
        let diet = FOUNDERS[founder as usize].diet;
        for _ in 0..12 {
            let (x, y) = self.arena.random_point(&mut self.rng, 2.0);
            let sunny = self.arena.sunniness(&self.rules, x, y);
            let fit = match diet {
                Diet::Light | Diet::Leaves => sunny,
                Diet::Plankton | Diet::Soil => 1.0 - 0.9 * sunny,
                _ => 1.0,
            };
            if self.rng.chance(fit) {
                return (x, y);
            }
        }
        self.arena.random_point(&mut self.rng, 2.0)
    }

    /// Found a species with `count` grown members around a point. Returns the slot of
    /// the first one, or nothing when the drop is full.
    pub fn settle(&mut self, genome: &Genome, at: (f32, f32), count: usize) -> Option<usize> {
        if self.is_full() {
            return None;
        }
        let body = self.embody(genome);
        let full: f32 = body.radius[..body.len].iter().map(|r| r * r).sum();
        let size = 0.8;
        let energy = full * STORE * 0.5;
        let species = match self.species.recognise(genome, &body) {
            Some(known) => known,
            None => self.species.found(genome, &body, 0, self.tick),
        };
        let id = self.species.get(species).id;
        let mut first = None;
        for i in 0..count {
            let mut spot = at;
            for _ in 0..8 {
                let (dx, dy) = self.rng.unit();
                let r = self.rng.f32().sqrt() * 2.6 * (count as f32).sqrt() * (i > 0) as u8 as f32;
                spot = (at.0 + dx * r, at.1 + dy * r);
                if self.arena.shore_at(spot.0, spot.1) < -1.0 {
                    break;
                }
            }
            let heading = self.rng.unit();
            let slot = self.place(genome, body, species, size, energy, spot, heading);
            if slot.is_none() {
                break;
            }
            first = first.or(slot);
            self.ledger.arrivals += (energy + full * FLESH * size * size) as f64;
            self.totals.arrivals += 1;
        }
        if self.tick > 0 {
            self.events.push(EventKind::Arrival, at, id, count as u32, 0.0);
        }
        first
    }

    /// Whether there is no room for another creature.
    pub(crate) fn is_full(&self) -> bool {
        self.free.is_empty() && self.creatures.len() >= MAX_CREATURES
    }

    /// Bring a body into the world. The caller pays for it.
    pub(crate) fn place(
        &mut self,
        genome: &Genome,
        body: Body,
        species: u32,
        size: f32,
        energy: f32,
        (x, y): (f32, f32),
        (c, s): (f32, f32),
    ) -> Option<usize> {
        let slot = match self.free.pop() {
            Some(slot) => slot as usize,
            None if self.creatures.len() < MAX_CREATURES => {
                self.creatures.push(Creature::unborn());
                self.genomes.push(*genome);
                self.bodies.push(body);
                self.cells.resize(self.creatures.len());
                self.creatures.len() - 1
            }
            None => return None,
        };
        let mass: f32 = body.radius[..body.len].iter().map(|r| r * r).sum();
        let phase = self.rng.f32();
        self.creatures[slot] = Creature {
            alive: true,
            id: self.next_id,
            species,
            bulk: self.rules.bulk,
            energy,
            // Bigger bodies live longer, as they do everywhere.
            lifespan: LIFESPAN * genome.life * mass.sqrt().sqrt() * self.rng.range(0.85, 1.15),
            x,
            y,
            c,
            s,
            phase,
            seen: Pose { x, y, c, s, phase },
            cooldown: 2.0,
            ..Creature::unborn()
        };
        self.next_id += 1;
        self.genomes[slot] = *genome;
        self.bodies[slot] = body;
        let base = slot * MAX_CELLS;
        for i in 0..MAX_CELLS {
            let k = base + i;
            let real = i < body.len;
            self.cells.size[k] = if real { size } else { 0.0 };
            self.cells.hp[k] = if real { 1.0 } else { 0.0 };
            self.cells.part[k] = body.part[i];
            self.cells.tune[k] = body.tune[i];
            self.cells.vx[k] = 0.0;
            self.cells.vy[k] = 0.0;
        }
        self.reform(slot);
        for k in base..base + body.len {
            let (rx, ry) = (self.cells.rx[k], self.cells.ry[k]);
            self.cells.x[k] = x + c * rx - s * ry;
            self.cells.y[k] = y + s * rx + c * ry;
            self.cells.px[k] = self.cells.x[k];
            self.cells.py[k] = self.cells.y[k];
            self.cells.seen_x[k] = self.cells.x[k];
            self.cells.seen_y[k] = self.cells.y[k];
        }
        self.species.join(species, 0);
        Some(slot)
    }

    /// How fast a creature moves relative to the water around it.
    pub fn speed_through_water(&self, slot: usize) -> f32 {
        let cr = &self.creatures[slot];
        let heart = slot * MAX_CELLS;
        let (wx, wy) = self.arena.flow_at(cr.x, cr.y);
        let (vx, vy) = (self.cells.vx[heart] - wx, self.cells.vy[heart] - wy);
        (vx * vx + vy * vy).sqrt()
    }

    /// Energy held by nutrients in the water.
    pub fn stored_in_water(&self) -> f64 {
        let h = self.arena.spacing() as f64;
        self.arena.nutrient.iter().map(|n| *n as f64).sum::<f64>() * h * h * SOIL_ENERGY as f64
    }

    /// All energy in the world: bodies, bellies, food and soil.
    pub fn stored(&self) -> f64 {
        let mut total = self.stored_in_water();
        total += self.motes.energy.iter().map(|e| *e as f64).sum::<f64>();
        for (slot, cr) in self.creatures.iter().enumerate().filter(|(_, c)| c.alive) {
            total += cr.energy as f64;
            for i in 0..self.bodies[slot].len {
                let k = slot * MAX_CELLS + i;
                let r = self.cells.r[k] as f64;
                total += FLESH as f64 * r * r * self.cells.hp[k] as f64;
            }
        }
        total
    }

    /// A fingerprint of the whole state, to compare runs.
    pub fn hash(&self) -> u64 {
        let mut h = 0xcbf2_9ce4_8422_2325u64;
        let mut eat = |v: u64| h = (h ^ v).wrapping_mul(0x0000_0100_0000_01b3);
        eat(self.tick);
        eat(self.rng.state);
        for (slot, cr) in self.creatures.iter().enumerate().filter(|(_, c)| c.alive) {
            eat(cr.id as u64);
            eat(cr.energy.to_bits() as u64);
            for i in 0..self.bodies[slot].len {
                let k = slot * MAX_CELLS + i;
                eat(self.cells.x[k].to_bits() as u64);
                eat(self.cells.y[k].to_bits() as u64);
            }
        }
        for i in 0..self.motes.len() {
            eat(self.motes.x[i].to_bits() as u64);
        }
        h
    }
}

/// Energy in one unit of nutrients.
pub const SOIL_ENERGY: f32 = 1.0;

impl Creature {
    pub(crate) fn unborn() -> Creature {
        Creature {
            alive: false,
            id: 0,
            parent: 0,
            species: 0,
            generation: 0,
            kids: 0,
            kills: 0,
            bulk: 1.0,
            age: 0.0,
            lifespan: 0.0,
            energy: 0.0,
            x: 0.0,
            y: 0.0,
            c: 1.0,
            s: 0.0,
            phase: 0.0,
            swim: 0.0,
            turn: 0.0,
            pain: 0.0,
            touch: 0.0,
            chew: 0.0,
            crowd: 0.0,
            poison: 0.0,
            stun: 0.0,
            cooldown: 0.0,
            charge: 0.0,
            whim: 0.0,
            gaze: (0.0, 0.0),
            senses: [0.0; SENSES],
            memory: [0.0; HIDDEN],
            acts: [0.0; ACTIONS],
            form: Form::default(),
            hold: Hold::default(),
            diet: [0.0; DIETS],
            doomed: false,
            seen: Pose::default(),
        }
    }
}
