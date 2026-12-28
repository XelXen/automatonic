//! The body plans life starts from, and that strangers arrive with.
//!
//! These are sketches, not species: every founder gets its own proportions,
//! pigments and temperament, and evolution takes over from there.

use crate::brain::{Action, Sense};
use crate::genome::{Gene, Genome, MutationRules};
use crate::math::{PI, Rng};
use crate::parts::Part;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Founder {
    /// A rosette of leaves that sits in the light.
    Flower,
    /// A small swimmer that sips plankton.
    Sipper,
    /// A sturdier swimmer that crops leaves.
    Grazer,
    /// Eyes, jaws and a strong tail.
    Hunter,
    /// Follows its nose to the dead.
    Picker,
    /// A few parts at random.
    Drifter,
}

pub const FOUNDERS: [Founder; 6] = [
    Founder::Flower,
    Founder::Sipper,
    Founder::Grazer,
    Founder::Hunter,
    Founder::Picker,
    Founder::Drifter,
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
        if self.rules.parts[part as usize] <= 0.0 {
            return parent;
        }
        let paired = paired && self.rng.chance(self.rules.symmetry);
        let (lo, hi) = part.spec().radius;
        let radius = (part.spec().typical * size * self.rng.range(0.82, 1.18)).clamp(lo, hi);
        let before = self.genome;
        let i = self.genome.attach(Gene {
            part,
            parent: parent as u8,
            paired,
            angle: angle + self.rng.normal() * 0.12,
            radius,
            tune: self.rng.range(0.2, 0.8),
        });
        if self.genome.cell_count() > self.rules.max_cells {
            self.genome = before;
            return parent;
        }
        i
    }

    fn tune(&mut self, gene: usize, tune: f32) {
        // A part that is not allowed hands back its parent, and hearts have no knob.
        self.genome.genes[gene].tune = (tune + self.rng.normal() * 0.1).clamp(0.0, 1.0);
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
                if s.rng.chance(0.3) {
                    s.add(0, Root, false, PI, 0.9);
                }
                s.genome.hue = (0.42 + s.rng.normal() * 0.09).rem_euclid(1.0);
                s.genome.brood = s.rng.range(1.5, 3.0);
                s.genome.invest = s.rng.range(0.45, 0.65);
            }
            Founder::Sipper => {
                let mouth = s.add(0, Mouth, false, 0.0, 0.95);
                s.tune(mouth, 0.08);
                s.add(0, Tail, false, PI, 0.85);
                s.add(0, Eye, true, 0.9, 0.9);
                if s.rng.chance(0.5) {
                    s.add(0, Fin, true, 1.9, 0.8);
                }
                s.genome.hue = s.rng.range(0.50, 0.78);
            }
            Founder::Grazer => {
                let mouth = s.add(0, Mouth, false, 0.0, 1.2);
                s.tune(mouth, 0.92);
                s.add(mouth, Eye, true, 1.3, 0.95);
                let pouch = s.add(0, Pouch, false, PI, 1.0);
                s.add(pouch, Tail, false, 0.0, 1.05);
                s.add(pouch, Fin, true, 1.2, 1.0);
                s.genome.hue = (s.rng.range(0.98, 1.22)).rem_euclid(1.0);
                s.genome.thrift = 0.7;
            }
            Founder::Hunter => {
                let jaw = s.add(0, Jaw, false, 0.0, 1.15);
                s.tune(jaw, 0.15);
                let eye = s.add(jaw, Eye, true, 1.7, 1.0);
                s.tune(eye, 0.45);
                let tail = s.add(0, Tail, false, PI, 1.2);
                s.add(tail, Fin, true, 1.3, 1.05);
                if s.rng.chance(0.35) {
                    s.add(0, Feeler, true, 0.6, 1.0);
                }
                s.genome.hue = (s.rng.range(0.86, 1.04)).rem_euclid(1.0);
                s.genome.life = s.rng.range(1.2, 1.6);
                s.genome.brood = 1.0;
            }
            Founder::Picker => {
                let jaw = s.add(0, Jaw, false, 0.0, 0.7);
                let nose = s.add(jaw, Feeler, true, 0.7, 1.1);
                s.tune(nose, 0.8);
                s.add(0, Shell, false, PI, 0.9);
                s.add(0, Tail, true, 2.3, 0.75);
                s.genome.hue = s.rng.range(0.08, 0.20);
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
        if self != Founder::Flower && self != Founder::Drifter {
            // Only leaves have a reason to seek the light, but a little curiosity
            // either way is what lets newcomers find a niche.
            s.genome.brain.reflex[Sense::LightSide as usize][Action::Turn as usize] +=
                s.rng.normal() * 0.4;
        }
        s.genome
    }
}
