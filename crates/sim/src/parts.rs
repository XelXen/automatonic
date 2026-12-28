//! The body parts a creature can be assembled from.
//!
//! Every part is one round cell with one job. What a part *is* lives in the table
//! below; what it *does* lives in the system that needs it (`systems/`). To add a
//! part, see "Adding a body part" in `AGENTS.md`.

pub const PART_COUNT: usize = 16;

#[repr(u8)]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Part {
    /// The root of every body. Holds the brain and a little energy.
    Heart = 0,
    /// Turns light into energy.
    Leaf,
    /// Eats plants. `tune` runs from a sieve for plankton to a beak for leaves.
    Mouth,
    /// Eats animals, dead or alive. `tune` runs from a slicer to a shell-crusher.
    Jaw,
    /// Pushes the body forwards.
    Tail,
    /// Steers, and makes swimming cheaper.
    Fin,
    /// Sees. `tune` trades a wide view for a long one.
    Eye,
    /// Smells food, blood and danger from far away.
    Feeler,
    /// Stores energy for bad times.
    Pouch,
    /// Makes the whole body harder to bite.
    Shell,
    /// Hurts whatever touches it.
    Thorn,
    /// Poisons whatever bites the body.
    Venom,
    /// Shines. Lures plankton, and anything else that likes light.
    Lamp,
    /// Stuns everything nearby.
    Volt,
    /// Latches on to other bodies and sips their energy.
    Grip,
    /// Anchors the body and feeds on what sinks to the floor.
    Root,
}

use Part::*;

pub const ALL: [Part; PART_COUNT] = [
    Heart, Leaf, Mouth, Jaw, Tail, Fin, Eye, Feeler, Pouch, Shell, Thorn, Venom, Lamp, Volt, Grip,
    Root,
];

/// The order in which a body is painted: roots on the floor, limbs under the skin,
/// the skin itself, and everything else on top.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Layer {
    Floor,
    Under,
    Over,
}
use Layer::*;

pub struct Spec {
    pub name: &'static str,
    pub layer: Layer,
    /// Energy per second to keep a cell of radius 1 alive.
    pub upkeep: f32,
    /// How much biting a unit of area survives.
    pub toughness: f32,
    /// Smallest and largest adult radius evolution may choose.
    pub radius: (f32, f32),
    /// Radius a designed or founding body usually starts with.
    pub typical: f32,
}

const fn spec(
    name: &'static str,
    layer: Layer,
    upkeep: f32,
    toughness: f32,
    radius: (f32, f32),
    typical: f32,
) -> Spec {
    Spec { name, layer, upkeep, toughness, radius, typical }
}

pub const SPECS: [Spec; PART_COUNT] = [
    spec("heart", Over, 0.040, 1.8, (0.35, 1.20), 0.55),
    spec("leaf", Under, 0.030, 0.8, (0.30, 1.40), 0.75),
    spec("mouth", Over, 0.045, 1.0, (0.28, 1.20), 0.50),
    spec("jaw", Under, 0.075, 1.4, (0.28, 1.40), 0.60),
    spec("tail", Under, 0.045, 0.9, (0.25, 1.10), 0.50),
    spec("fin", Under, 0.025, 0.8, (0.25, 1.00), 0.42),
    spec("eye", Over, 0.060, 0.8, (0.22, 0.90), 0.34),
    spec("feeler", Under, 0.035, 0.6, (0.20, 0.70), 0.30),
    spec("pouch", Over, 0.012, 0.9, (0.30, 1.40), 0.55),
    spec("shell", Over, 0.014, 6.0, (0.30, 1.30), 0.60),
    spec("thorn", Under, 0.025, 2.5, (0.22, 0.90), 0.38),
    spec("venom", Over, 0.050, 0.9, (0.25, 0.90), 0.40),
    spec("lamp", Over, 0.045, 0.6, (0.22, 0.90), 0.36),
    spec("volt", Over, 0.080, 0.9, (0.28, 1.00), 0.48),
    spec("grip", Under, 0.045, 1.0, (0.25, 0.90), 0.42),
    spec("root", Floor, 0.018, 1.4, (0.28, 1.20), 0.52),
];

/// How good a part tuned to `x` is at a job. Halves are worth less than half, so it
/// pays to be one thing properly.
#[inline]
pub fn knack(x: f32) -> f32 {
    x * x.sqrt()
}

impl Part {
    #[inline]
    pub fn from_u8(v: u8) -> Part {
        ALL[(v as usize).min(PART_COUNT - 1)]
    }

    #[inline]
    pub fn spec(self) -> &'static Spec {
        &SPECS[self as usize]
    }

    /// Leaves rot into the water; everything else leaves meat behind.
    #[inline]
    pub fn is_flesh(self) -> bool {
        self != Leaf
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn table_and_enum_agree() {
        for (i, part) in ALL.iter().enumerate() {
            assert_eq!(*part as usize, i);
            let s = part.spec();
            assert!(s.radius.0 < s.typical && s.typical < s.radius.1, "{}", s.name);
        }
    }
}
