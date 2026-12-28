//! Saving and restoring a whole drop, bit for bit.
//!
//! A restored world continues exactly as the original would have; a test holds us to
//! it. The compiler checks completeness: `persist!` rebuilds each struct from the
//! listed fields, so forgetting a new one does not compile. Bump [`VERSION`] whenever
//! the layout changes. Old saves are then refused instead of misread, and the game
//! falls back to their recipe and seed.

use crate::arena::{Arena, Climate, Outline};
use crate::brain::{ACTIONS, Brain, HIDDEN, SENSES};
use crate::genome::{Gene, Genome, MAX_GENES};
use crate::inks::{INK_COUNT, Rules};
use crate::math::Rng;
use crate::parts::{PART_COUNT, Part};
use crate::species::{DIETS, Registry, Signature, Species};
use crate::world::{Cells, Creature, Form, Hold, Ledger, Motes, Pose, Totals, World};

pub const VERSION: u32 = 2;
const MAGIC: u32 = u32::from_le_bytes(*b"DROP");

pub struct Reader<'a> {
    data: &'a [u8],
}

impl Reader<'_> {
    fn take(&mut self, n: usize) -> Option<&[u8]> {
        if n > self.data.len() {
            return None;
        }
        let (head, tail) = self.data.split_at(n);
        self.data = tail;
        Some(head)
    }
}

/// Something that can be written to bytes and read back unchanged.
pub trait Persist: Sized {
    fn save(&self, out: &mut Vec<u8>);
    fn load(from: &mut Reader) -> Option<Self>;
}

macro_rules! numbers {
    ($($t:ty),*) => {$(
        impl Persist for $t {
            #[inline]
            fn save(&self, out: &mut Vec<u8>) {
                out.extend_from_slice(&self.to_le_bytes());
            }
            #[inline]
            fn load(from: &mut Reader) -> Option<Self> {
                Some(<$t>::from_le_bytes(from.take(size_of::<$t>())?.try_into().ok()?))
            }
        }
    )*};
}
numbers!(u8, u32, u64, f32, f64);

impl Persist for bool {
    fn save(&self, out: &mut Vec<u8>) {
        out.push(*self as u8);
    }
    fn load(from: &mut Reader) -> Option<Self> {
        Some(u8::load(from)? != 0)
    }
}

impl Persist for Part {
    fn save(&self, out: &mut Vec<u8>) {
        out.push(*self as u8);
    }
    fn load(from: &mut Reader) -> Option<Self> {
        Some(Part::from_u8(u8::load(from)?))
    }
}

impl Persist for (f32, f32) {
    fn save(&self, out: &mut Vec<u8>) {
        self.0.save(out);
        self.1.save(out);
    }
    fn load(from: &mut Reader) -> Option<Self> {
        Some((f32::load(from)?, f32::load(from)?))
    }
}

impl<T: Persist + Copy, const N: usize> Persist for [T; N] {
    fn save(&self, out: &mut Vec<u8>) {
        self.iter().for_each(|v| v.save(out));
    }
    fn load(from: &mut Reader) -> Option<Self> {
        let first = T::load(from)?;
        let mut all = [first; N];
        for v in &mut all[1..] {
            *v = T::load(from)?;
        }
        Some(all)
    }
}

impl<T: Persist> Persist for Vec<T> {
    fn save(&self, out: &mut Vec<u8>) {
        (self.len() as u32).save(out);
        self.iter().for_each(|v| v.save(out));
    }
    fn load(from: &mut Reader) -> Option<Self> {
        let n = u32::load(from)? as usize;
        // Every element takes at least a byte, so a silly length is caught here
        // instead of by the allocator.
        if n > from.data.len() {
            return None;
        }
        (0..n).map(|_| T::load(from)).collect()
    }
}

macro_rules! persist {
    ($($type:ty { $($field:ident),* $(,)? })*) => {$(
        impl Persist for $type {
            fn save(&self, out: &mut Vec<u8>) {
                $(self.$field.save(out);)*
            }
            fn load(from: &mut Reader) -> Option<Self> {
                Some(Self { $($field: Persist::load(from)?),* })
            }
        }
    )*};
}

persist! {
    Rng { state, stream }
    Outline { radius, pools, island, shore }
    Climate { time, day, year, fade, sky, growth, cold }
    Gene { part, parent, paired, angle, radius, tune }
    Brain { reflex, into, out, leak }
    Genome {
        genes, len, lopsided, hue, accent, pattern, gait, sway, invest, brood, life, thrift,
        brain,
    }
    Signature { extent, hue }
    Species {
        id, parent, born, count, peak, generation, signature, specimen, diet, kills,
    }
    Registry { slots, free, next_id }
    Hold { cell, target, id, target_cell }
    Pose { x, y, c, s, phase }
    Form {
        mass, reach, front, back, slip, thrust, torque, skew, effort, upkeep, capacity, leaf,
        leaf_tune, ripe, wood, appeal, mouth, taste, jaw, crush, herbivore, carnivore, eyes, smell,
        armour, thorns, venom, lamp, volt, grip, root, anchor, calm,
    }
    Creature {
        alive, id, parent, species, generation, kids, kills, bulk, age, lifespan, energy, x, y, c,
        s, phase, swim, turn, pain, touch, chew, crowd, poison, stun, cooldown, charge, whim, gaze,
        senses, memory, acts, form, hold, diet, doomed, seen,
    }
    Cells {
        x, y, px, py, vx, vy, rx, ry, r, size, hp, part, tune, seen_x, seen_y,
    }
    Motes { x, y, seen_x, seen_y, energy, meat, hue }
    Ledger { sunlight, plankton, arrivals, seepage, heat }
    Totals { births, starved, killed, aged, struck, arrivals }
}

fn checksum(data: &[u8]) -> u32 {
    data.iter().fold(0x811c_9dc5, |h, b| (h ^ *b as u32).wrapping_mul(0x0100_0193))
}

impl World {
    pub fn save(&self) -> Vec<u8> {
        let mut out = Vec::new();
        MAGIC.save(&mut out);
        VERSION.save(&mut out);
        0u32.save(&mut out);
        let start = out.len();

        self.seed.save(&mut out);
        self.tick.save(&mut out);
        self.rng.save(&mut out);
        self.levels.save(&mut out);
        self.climate.save(&mut out);
        self.arena.outline.save(&mut out);
        self.arena.sun_at.save(&mut out);
        self.arena.vents.save(&mut out);
        for field in self.arena.fields() {
            field.save(&mut out);
        }
        self.arena.flow.save(&mut out);
        self.arena.stir.save(&mut out);
        self.creatures.save(&mut out);
        self.genomes.save(&mut out);
        self.cells.save(&mut out);
        self.alive.save(&mut out);
        self.free.save(&mut out);
        self.next_id.save(&mut out);
        self.motes.save(&mut out);
        self.species.save(&mut out);
        self.ledger.save(&mut out);
        self.totals.save(&mut out);
        self.plankton_due.save(&mut out);

        let sum = checksum(&out[start..]);
        out[start - 4..start].copy_from_slice(&sum.to_le_bytes());
        out
    }

    /// Restore a saved drop, or nothing if the data is damaged or from another
    /// version.
    pub fn load(data: &[u8]) -> Option<World> {
        let mut from = Reader { data };
        if u32::load(&mut from)? != MAGIC || u32::load(&mut from)? != VERSION {
            return None;
        }
        if u32::load(&mut from)? != checksum(from.data) {
            return None;
        }
        let from = &mut from;

        let seed = u64::load(from)?;
        let tick = u64::load(from)?;
        let rng = Rng::load(from)?;
        let levels = <[f32; INK_COUNT]>::load(from)?;
        let climate = Climate::load(from)?;
        let rules = Rules::new(&levels);
        let mut world = World::new(seed, levels);
        world.tick = tick;
        world.rng = rng;
        world.climate = climate;

        // The shoreline follows from the outline, so redraw it before filling in
        // the fields: a change of scale would resample them.
        world.arena = Arena::with_outline(&rules, seed, Outline::load(from)?);
        world.arena.sun_at = Persist::load(from)?;
        world.arena.vents = Persist::load(from)?;
        for field in world.arena.fields_mut() {
            let loaded = Vec::<f32>::load(from)?;
            if loaded.len() != field.len() {
                return None;
            }
            *field = loaded;
        }
        world.arena.flow = Persist::load(from)?;
        world.arena.stir = Persist::load(from)?;

        world.creatures = Persist::load(from)?;
        world.genomes = Persist::load(from)?;
        let grown = world.genomes.iter().zip(&world.creatures);
        world.bodies = grown.map(|(g, cr)| g.develop().scaled(cr.bulk)).collect();
        world.cells = Persist::load(from)?;
        world.alive = Persist::load(from)?;
        world.free = Persist::load(from)?;
        world.next_id = Persist::load(from)?;
        world.motes = Persist::load(from)?;
        world.species = Persist::load(from)?;
        world.ledger = Persist::load(from)?;
        world.totals = Persist::load(from)?;
        world.plankton_due = Persist::load(from)?;
        from.data.is_empty().then_some(world)
    }
}

// Sizes that end up in the format. A change here has to come with a new VERSION.
const _: () = assert!(
    VERSION == 2
        && INK_COUNT == 47
        && MAX_GENES == 12
        && PART_COUNT == 16
        && DIETS == 7
        && SENSES == 28
        && ACTIONS == 8
        && HIDDEN == 8
);
