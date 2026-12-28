//! The body plans life starts from, and that strangers arrive with.
//!
//! These are sketches, not species: every family gets its own proportions, pigments
//! and temperament, and evolution takes over from there. To add one, write its
//! sketch and list it in `FOUNDERS`.

use crate::brain::{Action, Sense};
use crate::genome::{Gene, Genome, MutationRules};
use crate::math::{PI, Rng};
use crate::parts::Part;
use crate::species::Diet;

#[repr(u8)]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Founder {
    /// A rosette of leaves that sits in the light.
    Flower = 0,
    /// Rooted in the dark, lives on what sinks to the floor.
    Mushroom,
    /// A small swimmer that sips plankton.
    Sipper,
    /// Sits still and lures plankton with a lamp.
    Lantern,
    /// A sturdy swimmer that crops leaves.
    Grazer,
    /// Slow, armoured, and fond of leaves.
    Snail,
    /// A grazer nobody wants to bite.
    Urchin,
    /// Holds on to others and sips from them.
    Leech,
    /// Eyes, jaws and a strong tail.
    Hunter,
    /// Long, dark and electric.
    Eel,
    /// Follows its nose to the dead.
    Picker,
    /// A few parts at random.
    Drifter,
}

pub struct Sort {
    pub founder: Founder,
    pub name: &'static str,
    /// The part it is known for. The ink of that part decides how often it comes.
    pub badge: Part,
    /// What it is meant to live on, which decides when the drop could use one.
    pub diet: Diet,
    /// Usual size of a family.
    pub family: usize,
}

const fn sort(
    founder: Founder,
    name: &'static str,
    badge: Part,
    diet: Diet,
    family: usize,
) -> Sort {
    Sort { founder, name, badge, diet, family }
}

/// Every founder, in the order of the enum.
pub const FOUNDERS: [Sort; 12] = [
    sort(Founder::Flower, "flower", Part::Leaf, Diet::Light, 7),
    sort(Founder::Mushroom, "mushroom", Part::Root, Diet::Soil, 4),
    sort(Founder::Sipper, "sipper", Part::Mouth, Diet::Plankton, 6),
    sort(Founder::Lantern, "lantern", Part::Lamp, Diet::Plankton, 4),
    sort(Founder::Grazer, "grazer", Part::Mouth, Diet::Leaves, 5),
    sort(Founder::Snail, "snail", Part::Shell, Diet::Leaves, 4),
    sort(Founder::Urchin, "urchin", Part::Thorn, Diet::Leaves, 4),
    sort(Founder::Leech, "leech", Part::Grip, Diet::Siphon, 4),
    sort(Founder::Hunter, "hunter", Part::Jaw, Diet::Flesh, 3),
    sort(Founder::Eel, "eel", Part::Volt, Diet::Flesh, 3),
    sort(Founder::Picker, "picker", Part::Feeler, Diet::Carrion, 4),
    sort(Founder::Drifter, "drifter", Part::Heart, Diet::Plankton, 3),
];

/// Builds a genome while respecting which parts the inks allow.
struct Sketch<'a> {
    genome: Genome,
    rng: &'a mut Rng,
    rules: &'a MutationRules,
}

impl Sketch<'_> {
    /// Attach a part to `parent`; returns the new gene, or `parent` when the part
    /// is not allowed, so that whatever comes next still has something to hold on to.
    fn add(&mut self, parent: usize, part: Part, paired: bool, angle: f32, size: f32) -> usize {
        let tune = self.rng.range(0.2, 0.8);
        self.add_tuned(parent, part, paired, angle, size, tune)
    }

    fn add_tuned(
        &mut self,
        parent: usize,
        part: Part,
        paired: bool,
        angle: f32,
        size: f32,
        tune: f32,
    ) -> usize {
        if self.rules.parts[part as usize] <= 0.0 {
            return parent;
        }
        let paired = paired && self.rng.chance(self.rules.symmetry);
        let (lo, hi) = part.spec().radius;
        let radius = (part.spec().typical * size * self.rng.range(0.85, 1.15)).clamp(lo, hi);
        let before = self.genome;
        let i = self.genome.attach(Gene {
            part,
            parent: parent as u8,
            paired,
            angle: angle + self.rng.normal() * 0.10,
            radius,
            tune: (tune + self.rng.normal() * 0.06).clamp(0.0, 1.0),
        });
        if self.genome.cell_count() > self.rules.max_cells {
            self.genome = before;
            return parent;
        }
        i
    }

    /// Pick a main pigment near `at` on the colour wheel.
    fn hue(&mut self, at: f32, spread: f32) {
        self.genome.hue = (at + self.rng.signed() * spread).rem_euclid(1.0);
    }
}

impl Founder {
    pub fn genome(self, rng: &mut Rng, instinct: f32, rules: &MutationRules) -> Genome {
        use Part::*;
        let mut genome = Genome::bare(rng, instinct);
        genome.lopsided = !rng.chance(rules.symmetry);
        let mut s = Sketch { genome, rng, rules };
        match self {
            Founder::Flower => {
                let petals = 2 + s.rng.below(3);
                let size = s.rng.range(0.8, 1.15);
                for i in 0..petals {
                    let angle = PI * (i as f32 + 0.5) / petals as f32;
                    s.add(0, Leaf, true, angle, size);
                }
                if s.rng.chance(0.4) {
                    s.add(0, Root, false, PI, 0.9);
                }
                if s.rng.chance(0.2) {
                    s.add(0, Thorn, true, PI * 0.5, 0.9);
                }
                // Mostly greens, but nobody told these plants that they have to be.
                if s.rng.chance(0.6) {
                    s.hue(0.42, 0.12);
                }
                s.genome.brood = s.rng.range(1.5, 3.0);
                s.genome.invest = s.rng.range(0.45, 0.65);
            }
            Founder::Mushroom => {
                s.add(0, Root, true, 2.2, 1.15);
                s.add(0, Root, false, PI, 1.2);
                let cap = s.add(0, Pouch, false, 0.0, 1.15);
                s.add(cap, Venom, true, 1.2, 0.9);
                s.hue(0.06, 0.16);
                s.genome.brood = s.rng.range(2.0, 3.5);
            }
            Founder::Sipper => {
                s.add_tuned(0, Mouth, false, 0.0, 0.95, 0.08);
                s.add(0, Tail, false, PI, 0.85);
                s.add(0, Eye, true, 0.9, 0.9);
                if s.rng.chance(0.5) {
                    s.add(0, Fin, true, 1.9, 0.8);
                }
                s.hue(0.64, 0.16);
            }
            Founder::Lantern => {
                s.add(0, Lamp, false, 0.0, 1.35);
                s.add_tuned(0, Mouth, true, 0.85, 0.95, 0.05);
                s.add(0, Fin, true, 1.9, 0.9);
                s.add(0, Venom, false, PI, 1.0);
                s.hue(0.75, 0.12);
            }
            Founder::Grazer => {
                let mouth = s.add_tuned(0, Mouth, false, 0.0, 1.2, 0.94);
                s.add(mouth, Eye, true, 1.3, 0.95);
                let pouch = s.add(0, Pouch, false, PI, 0.9);
                s.add(pouch, Tail, false, 0.0, 1.05);
                s.add(pouch, Fin, true, 1.2, 1.0);
                s.hue(0.10, 0.12);
                s.genome.thrift = 0.7;
            }
            Founder::Snail => {
                let mouth = s.add_tuned(0, Mouth, false, 0.0, 1.05, 0.95);
                s.add_tuned(mouth, Feeler, true, 0.7, 1.0, 0.2);
                let shell = s.add(0, Shell, false, PI, 1.30);
                s.add(shell, Shell, false, 0.0, 0.8);
                s.add(0, Fin, true, 1.5, 1.25);
                s.hue(0.18, 0.10);
                s.genome.life = s.rng.range(1.2, 1.6);
            }
            Founder::Urchin => {
                s.add_tuned(0, Mouth, false, 0.0, 1.0, 0.95);
                s.add(0, Thorn, true, 0.95, 1.15);
                s.add(0, Thorn, true, 1.75, 1.25);
                s.add(0, Thorn, true, 2.6, 1.15);
                s.add_tuned(0, Feeler, true, 0.5, 1.1, 0.4);
                s.add(0, Tail, false, PI, 1.2);
                s.hue(0.84, 0.08);
            }
            Founder::Leech => {
                let grip = s.add(0, Grip, false, 0.0, 1.15);
                s.add(grip, Eye, true, 1.4, 0.8);
                let tail = s.add(0, Tail, false, PI, 0.95);
                s.add(tail, Tail, false, 0.0, 0.7);
                s.hue(0.92, 0.08);
            }
            Founder::Hunter => {
                let jaw = s.add_tuned(0, Jaw, false, 0.0, 1.15, 0.15);
                s.add_tuned(jaw, Eye, true, 1.7, 1.0, 0.45);
                let tail = s.add(0, Tail, false, PI, 1.2);
                s.add(tail, Fin, true, 1.3, 1.05);
                if s.rng.chance(0.35) {
                    s.add(0, Feeler, true, 0.6, 1.0);
                }
                s.hue(0.98, 0.08);
                s.genome.life = s.rng.range(1.2, 1.6);
                s.genome.brood = 1.0;
            }
            Founder::Eel => {
                let jaw = s.add_tuned(0, Jaw, false, 0.0, 1.05, 0.15);
                s.add_tuned(jaw, Eye, true, 1.5, 0.85, 0.6);
                let volt = s.add(0, Volt, false, PI, 1.0);
                let tail = s.add(volt, Tail, false, 0.0, 0.95);
                let tail = s.add(tail, Tail, false, 0.0, 0.75);
                s.add(tail, Fin, true, 0.9, 1.0);
                s.hue(0.56, 0.08);
                s.genome.sway = 0.95;
                s.genome.life = s.rng.range(1.2, 1.6);
                s.genome.brood = 1.0;
            }
            Founder::Picker => {
                let jaw = s.add_tuned(0, Jaw, false, 0.0, 0.8, 0.9);
                s.add_tuned(jaw, Feeler, true, 0.7, 1.1, 0.8);
                s.add_tuned(0, Eye, true, 0.9, 0.8, 0.35);
                s.add(0, Tail, true, 2.4, 0.75);
                s.add(0, Fin, true, 1.7, 0.8);
                s.hue(0.22, 0.08);
                // Where there is a carcass there is somebody with teeth. So what.
                for sense in [Sense::SmellDangerSide, Sense::DangerSide, Sense::DangerAhead] {
                    s.genome.brain.reflex[sense as usize] = [0.0; crate::brain::ACTIONS];
                }
            }
            Founder::Drifter => {
                for _ in 0..1 + s.rng.below(3) {
                    s.genome.bud(s.rng, s.rules);
                }
                while s.genome.cell_count() > s.rules.max_cells {
                    s.genome.lose(s.rng);
                }
            }
        }
        if s.genome.has(Part::Tail) {
            // A little curiosity about the light, one way or the other, is what lets
            // newcomers find a niche.
            s.genome.brain.reflex[Sense::LightSide as usize][Action::Turn as usize] +=
                s.rng.normal() * 0.4;
        }
        s.genome
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parts::PART_COUNT;

    #[test]
    fn table_and_enum_agree() {
        for (i, sort) in FOUNDERS.iter().enumerate() {
            assert_eq!(sort.founder as usize, i);
        }
    }

    #[test]
    fn founders_respect_forbidden_parts_and_the_cell_limit() {
        let mut rng = Rng::new(21);
        for forbidden in 1..PART_COUNT {
            let mut parts = [1.0; PART_COUNT];
            parts[forbidden] = 0.0;
            let rules = MutationRules { rate: 1.0, symmetry: 1.0, max_cells: 6, parts };
            for sort in &FOUNDERS {
                let g = sort.founder.genome(&mut rng, 1.0, &rules);
                assert!(g.cell_count() <= 6, "{}", sort.name);
                assert!(!g.genes().iter().any(|g| g.part as usize == forbidden), "{}", sort.name);
            }
        }
    }
}
