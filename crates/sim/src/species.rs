//! Species: lineages whose bodies are still recognisably alike.
//!
//! Every species keeps the genome of its first member as a type specimen. A child
//! that has drifted too far from it founds a new species, or joins a close relative
//! that already looks like it.

use crate::genome::{Body, Genome};
use crate::parts::{PART_COUNT, Part};

/// Difference at which two bodies count as different species.
const THRESHOLD: f32 = 0.62;

pub const DIETS: usize = 7;
pub const DIET_NAMES: [&str; DIETS] =
    ["light", "plankton", "leaves", "flesh", "carrion", "soil", "siphon"];

#[repr(usize)]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Diet {
    Light = 0,
    Plankton,
    Leaves,
    Flesh,
    Carrion,
    Soil,
    Siphon,
}

/// What a body looks like from across the room.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Signature {
    /// Extent of each part, as the side of a square of the same area.
    pub extent: [f32; PART_COUNT],
    pub hue: f32,
}

impl Signature {
    pub fn of(genome: &Genome, body: &Body) -> Signature {
        let mut extent = [0.0f32; PART_COUNT];
        for i in 0..body.len {
            // Sizes as the genome has them: well-fed water makes nobody a new species.
            let radius = genome.genes[body.gene[i] as usize].radius;
            extent[body.part[i] as usize] += radius * radius;
        }
        extent.iter_mut().for_each(|e| *e = e.sqrt());
        Signature { extent, hue: genome.hue }
    }

    pub fn distance(&self, other: &Signature) -> f32 {
        let mut d = 0.0;
        for (a, b) in self.extent.iter().zip(&other.extent) {
            d += (a - b).abs() * 0.7;
            // Gaining or losing an organ matters more than its size.
            if (*a > 0.0) != (*b > 0.0) {
                d += 0.28;
            }
        }
        let gap = ((self.hue - other.hue + 0.5).rem_euclid(1.0) - 0.5).abs();
        d + gap * 2.2
    }
}

#[derive(Clone, Debug)]
pub struct Species {
    /// Never reused. Zero marks a free slot.
    pub id: u32,
    /// Id of the species it split from; zero for founders and strangers.
    pub parent: u32,
    pub born: u64,
    pub count: u32,
    pub peak: u32,
    pub generation: u32,
    pub signature: Signature,
    pub specimen: Genome,
    /// Energy its members have eaten, by source. Fades, so it follows the times.
    pub diet: [f32; DIETS],
    pub kills: u32,
}

impl Species {
    /// What its members mostly live on. Light, if nobody has eaten anything yet.
    pub fn main_diet(&self) -> Diet {
        use Diet::*;
        let all = [Light, Plankton, Leaves, Flesh, Carrion, Soil, Siphon];
        let mut best = Light;
        let mut most = -1.0;
        for d in all {
            if self.diet[d as usize] > most {
                most = self.diet[d as usize];
                best = d;
            }
        }
        best
    }

    /// The same for telling people about it: before the first meal, this is what the
    /// body looks as if it was going to live on.
    pub fn livelihood(&self) -> Diet {
        if self.diet.iter().any(|&eaten| eaten > 0.0) {
            return self.main_diet();
        }
        let body = self.specimen.develop();
        let sum = |part: Part, worth: fn(f32) -> f32| -> f32 {
            let cells = (0..body.len).filter(|&i| body.part[i] == part);
            cells.map(|i| body.radius[i] * body.radius[i] * worth(body.tune[i])).sum()
        };
        let leaf = sum(Part::Leaf, |_| 1.0);
        // The last one wins a tie, so a body without any of these counts as a plant.
        let promises = [
            (Diet::Plankton, sum(Part::Mouth, |tune| 1.0 - tune)),
            (Diet::Leaves, sum(Part::Mouth, |tune| tune)),
            (Diet::Flesh, sum(Part::Jaw, |tune| 1.0 - tune)),
            (Diet::Carrion, sum(Part::Jaw, |tune| tune)),
            (Diet::Soil, if leaf > 0.0 { 0.0 } else { sum(Part::Root, |_| 1.0) }),
            (Diet::Siphon, sum(Part::Grip, |_| 1.0)),
            (Diet::Light, leaf),
        ];
        let best = promises.into_iter().max_by(|a, b| a.1.total_cmp(&b.1));
        best.map_or(Diet::Light, |(diet, _)| diet)
    }
}

#[derive(Default)]
pub struct Registry {
    pub slots: Vec<Species>,
    pub(crate) free: Vec<u32>,
    pub next_id: u32,
}

impl Registry {
    pub fn new() -> Registry {
        Registry { next_id: 1, ..Default::default() }
    }

    pub fn living(&self) -> impl Iterator<Item = &Species> {
        self.slots.iter().filter(|s| s.count > 0)
    }

    #[inline]
    pub fn get(&self, slot: u32) -> &Species {
        &self.slots[slot as usize]
    }

    /// Found a species; returns its slot.
    pub fn found(&mut self, genome: &Genome, body: &Body, parent: u32, tick: u64) -> u32 {
        let species = Species {
            id: self.next_id,
            parent,
            born: tick,
            count: 0,
            peak: 0,
            generation: 0,
            signature: Signature::of(genome, body),
            specimen: *genome,
            diet: [0.0; DIETS],
            kills: 0,
        };
        self.next_id += 1;
        match self.free.pop() {
            Some(slot) => {
                self.slots[slot as usize] = species;
                slot
            }
            None => {
                self.slots.push(species);
                self.slots.len() as u32 - 1
            }
        }
    }

    /// The living species that a newcomer obviously belongs to, if there is one.
    pub fn recognise(&self, genome: &Genome, body: &Body) -> Option<u32> {
        let looks = Signature::of(genome, body);
        self.slots
            .iter()
            .enumerate()
            .filter(|(_, s)| s.count > 0)
            .map(|(i, s)| (i as u32, looks.distance(&s.signature)))
            .filter(|(_, d)| *d < THRESHOLD * 0.2)
            .min_by(|a, b| a.1.total_cmp(&b.1))
            .map(|(i, _)| i)
    }

    /// Which species a child of `parent` belongs to, or `None` if it is a new one.
    pub fn classify(&self, genome: &Genome, body: &Body, parent: u32) -> Option<u32> {
        let mine = Signature::of(genome, body);
        let origin = self.get(parent);
        if mine.distance(&origin.signature) < THRESHOLD {
            return Some(parent);
        }
        let related = |s: &Species| {
            s.parent == origin.id
                || s.id == origin.parent
                || (s.parent == origin.parent && s.parent != 0)
        };
        self.slots
            .iter()
            .enumerate()
            .filter(|(_, s)| s.count > 0 && related(s))
            .map(|(i, s)| (i as u32, mine.distance(&s.signature)))
            .filter(|(_, d)| *d < THRESHOLD * 0.85)
            .min_by(|a, b| a.1.total_cmp(&b.1))
            .map(|(i, _)| i)
    }

    pub fn join(&mut self, slot: u32, generation: u32) {
        let s = &mut self.slots[slot as usize];
        s.count += 1;
        s.peak = s.peak.max(s.count);
        s.generation = s.generation.max(generation);
    }

    /// Returns true when the last member left.
    pub fn leave(&mut self, slot: u32) -> bool {
        let s = &mut self.slots[slot as usize];
        s.count -= 1;
        if s.count == 0 {
            self.free.push(slot);
        }
        s.count == 0
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::founders::{FOUNDERS, Founder};
    use crate::genome::MutationRules;
    use crate::math::Rng;

    const RULES: MutationRules =
        MutationRules { rate: 1.0, symmetry: 1.0, max_cells: 16, parts: [1.0; PART_COUNT] };

    #[test]
    fn a_new_organ_makes_a_new_species_but_a_nudge_does_not() {
        let mut rng = Rng::new(3);
        let g = Founder::Sipper.genome(&mut rng, 1.0, &RULES);
        let mut registry = Registry::new();
        let slot = registry.found(&g, &g.develop(), 0, 0);
        registry.join(slot, 0);

        let mut nudged = g;
        nudged.genes[1].radius *= 1.05;
        assert_eq!(registry.classify(&nudged, &nudged.develop(), slot), Some(slot));

        let mut armed = g;
        armed.genes[1].part = Part::Jaw;
        assert_eq!(registry.classify(&armed, &armed.develop(), slot), None);
    }

    #[test]
    fn a_second_family_of_the_same_kind_is_recognised() {
        let mut rng = Rng::new(3);
        let mut registry = Registry::new();
        let sipper = Founder::Sipper.genome(&mut rng, 1.0, &RULES);
        assert_eq!(registry.recognise(&sipper, &sipper.develop()), None);
        let slot = registry.found(&sipper, &sipper.develop(), 0, 0);
        registry.join(slot, 0);
        assert_eq!(registry.recognise(&sipper, &sipper.develop()), Some(slot));
        let snail = Founder::Snail.genome(&mut rng, 1.0, &RULES);
        assert_eq!(registry.recognise(&snail, &snail.develop()), None);
    }

    /// The game names species the moment they appear, often before their first meal.
    #[test]
    fn bodies_give_away_what_they_will_live_on() {
        // Drifters are thrown together at random, so nobody can tell.
        for sort in FOUNDERS.iter().filter(|sort| sort.founder != Founder::Drifter) {
            for seed in 0..40 {
                let g = sort.founder.genome(&mut Rng::new(seed), 1.0, &RULES);
                let mut registry = Registry::new();
                let slot = registry.found(&g, &g.develop(), 0, 0);
                let guess = registry.get(slot).livelihood();
                assert_eq!(guess, sort.diet, "{} of seed {seed}", sort.name);
            }
        }
    }

    #[test]
    fn slots_are_recycled_and_ids_are_not() {
        let mut rng = Rng::new(3);
        let g = Founder::Sipper.genome(&mut rng, 1.0, &RULES);
        let body = g.develop();
        let mut registry = Registry::new();
        let a = registry.found(&g, &body, 0, 0);
        registry.join(a, 0);
        let first = registry.get(a).id;
        assert!(registry.leave(a));
        let b = registry.found(&g, &body, 0, 5);
        assert_eq!(a, b);
        assert_ne!(registry.get(b).id, first);
    }
}
