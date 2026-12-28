//! Inks: every rule of the world, each with a single level from 0 to 1.
//!
//! This file is the only place where a level turns into physics. The interface
//! never sees anything but levels, which is what keeps it simple. To add an ink,
//! see "Adding an ink" in `AGENTS.md`.

use crate::genome::{MAX_CELLS, MutationRules};
use crate::math::lerp;
use crate::parts::{PART_COUNT, Part};

macro_rules! inks {
    ($($name:ident $key:literal $default:literal $doc:literal;)*) => {
        #[repr(u8)]
        #[derive(Clone, Copy, PartialEq, Eq, Debug)]
        pub enum Ink { $(#[doc = $doc] $name,)* }

        /// Stable names. Recipes are stored by key, so never rename one.
        pub const INK_KEYS: &[&str] = &[$($key,)*];
        pub const INK_COUNT: usize = INK_KEYS.len();
        /// One line for each ink, as the interface shows it.
        pub const INK_DOCS: [&str; INK_COUNT] = [$($doc,)*];
        pub const DEFAULT_LEVELS: [f32; INK_COUNT] = [$($default,)*];
    };
}

inks! {
    // Sky
    Sun        "sun"        0.55 "How bright the light is.";
    SunSize    "sunSize"    0.45 "How much of the water is lit.";
    SunDrift   "sunDrift"   0.00 "The light wanders around the water.";
    Night      "night"      0.40 "How dark the nights get.";
    Winter     "winter"     0.00 "How hard the winters are.";
    Canopy     "canopy"     0.00 "Breaks the light into patches.";
    Dusk       "dusk"       0.00 "The sun slowly dies.";
    // Water
    Size       "size"       0.30 "How big the drop is.";
    Pools      "pools"      0.00 "Pinches the drop into two pools.";
    Island     "island"     0.00 "Raises an island in the middle.";
    Shore      "shore"      0.30 "How ragged the shoreline is.";
    Swirl      "swirl"      0.10 "The whole drop turns.";
    Tide       "tide"       0.00 "The water rocks back and forth.";
    Eddies     "eddies"     0.25 "Small wandering whirls.";
    Thickness  "thickness"  0.35 "How syrupy the water is.";
    Warmth     "warmth"     0.50 "Life runs faster and hungrier.";
    Richness   "richness"   0.50 "Nutrients in the water.";
    // Food
    Plankton   "plankton"   0.50 "How much plankton drifts in.";
    Blooms     "blooms"     0.45 "Gathers the plankton into clouds.";
    Vents      "vents"      0.00 "Warm springs that breathe food.";
    Carrion    "carrion"    0.65 "How long the dead stay edible.";
    Flesh      "flesh"      0.50 "How nourishing meat is.";
    // Bodies, in the order of `Part` without the heart
    Leaf       "leaf"       0.50 "How often leaves turn up.";
    Mouth      "mouth"      0.50 "How often mouths turn up.";
    Jaw        "jaw"        0.45 "How often jaws turn up.";
    Tail       "tail"       0.50 "How often tails turn up.";
    Fin        "fin"        0.50 "How often fins turn up.";
    Eye        "eye"        0.50 "How often eyes turn up.";
    Feeler     "feeler"     0.35 "How often feelers turn up.";
    Pouch      "pouch"      0.35 "How often pouches turn up.";
    Shell      "shell"      0.35 "How often shells turn up.";
    Thorn      "thorn"      0.35 "How often thorns turn up.";
    Venom      "venom"      0.25 "How often venom turns up.";
    Lamp       "lamp"       0.25 "How often lamps turn up.";
    Volt       "volt"       0.20 "How often volts turn up.";
    Grip       "grip"       0.20 "How often grips turn up.";
    Root       "root"       0.25 "How often roots turn up.";
    // Fate
    Mutation   "mutation"   0.45 "How many mistakes children inherit.";
    Complexity "complexity" 0.70 "How many cells a body may have.";
    Bulk       "bulk"       0.50 "How big bodies grow.";
    Symmetry   "symmetry"   1.00 "How often parts come in mirrored pairs.";
    Lifespan   "lifespan"   0.50 "How long life lasts.";
    Instinct   "instinct"   0.80 "How much newcomers already know.";
    Strangers  "strangers"  0.35 "How often newcomers arrive.";
    Plague     "plague"     0.50 "Sickness finds whatever there is most of.";
    Romance    "romance"    0.00 "Children with two parents.";
    Chaos      "chaos"      0.00 "Disasters, now and then.";
}

pub type Levels = [f32; INK_COUNT];

/// The physical meaning of a set of levels.
#[derive(Clone, Copy, Debug)]
pub struct Rules {
    /// Light at the brightest spot at noon in summer.
    pub sun: f32,
    /// Radius of the lit area as a fraction of the drop.
    pub sun_radius: f32,
    /// Radians per second the light travels around the drop.
    pub sun_drift: f32,
    pub night: f32,
    pub winter: f32,
    pub canopy: f32,
    /// Share of the sun lost per second.
    pub dusk: f32,

    pub radius: f32,
    pub pools: f32,
    pub island: f32,
    pub shore: f32,
    /// Peak speeds of the three kinds of current.
    pub swirl: f32,
    pub tide: f32,
    pub eddies: f32,
    /// Drag per second on a body of ordinary shape.
    pub drag: f32,
    /// Speed of metabolism, growth and ageing.
    pub warmth: f32,
    pub richness: f32,

    /// Plankton per second per unit of open water.
    pub plankton: f32,
    pub blooms: f32,
    pub vents: usize,
    /// Share of its energy carrion loses per second.
    pub rot: f32,
    pub flesh: f32,

    pub mutation: MutationRules,
    /// Size of newborn bodies relative to what their genome says.
    pub bulk: f32,
    pub lifespan: f32,
    pub instinct: f32,
    /// Newcomers per second.
    pub strangers: f32,
    /// Extra upkeep for the members of overcrowded species.
    pub plague: f32,
    pub romance: f32,
    /// Disasters per second.
    pub chaos: f32,
}

impl Rules {
    pub fn new(levels: &Levels) -> Rules {
        let l = |ink: Ink| levels[ink as usize].clamp(0.0, 1.0);
        let mut parts = [0.0; PART_COUNT];
        for (i, weight) in parts.iter_mut().enumerate().skip(1) {
            let v = levels[Ink::Leaf as usize + i - 1].clamp(0.0, 1.0);
            *weight = v * v;
        }
        parts[Part::Heart as usize] = 0.0;
        let size = l(Ink::Size);
        Rules {
            sun: l(Ink::Sun) * 1.8,
            sun_radius: 0.12 + 1.3 * l(Ink::SunSize),
            sun_drift: l(Ink::SunDrift) * 0.06,
            night: l(Ink::Night),
            winter: l(Ink::Winter),
            canopy: l(Ink::Canopy),
            dusk: l(Ink::Dusk) / 900.0,

            radius: 34.0 + 70.0 * size + 66.0 * size * size,
            pools: l(Ink::Pools),
            island: l(Ink::Island),
            shore: l(Ink::Shore),
            swirl: l(Ink::Swirl) * 5.0,
            tide: l(Ink::Tide) * 5.0,
            eddies: l(Ink::Eddies) * 3.0,
            drag: 0.6 + 2.4 * l(Ink::Thickness),
            warmth: lerp(0.5, 1.5, l(Ink::Warmth)),
            richness: l(Ink::Richness) * 2.0,

            plankton: l(Ink::Plankton) * l(Ink::Plankton) * 0.0105,
            blooms: l(Ink::Blooms),
            vents: (l(Ink::Vents) * 7.0) as usize,
            rot: lerp(0.10, 0.004, l(Ink::Carrion).sqrt()),
            flesh: lerp(0.10, 0.70, l(Ink::Flesh)),

            mutation: MutationRules {
                rate: l(Ink::Mutation) * l(Ink::Mutation) * 5.0,
                symmetry: l(Ink::Symmetry),
                max_cells: 2 + (l(Ink::Complexity) * (MAX_CELLS - 2) as f32 + 0.5) as usize,
                parts,
            },
            // Half, usual, double.
            bulk: 0.5 + 0.5 * l(Ink::Bulk) + l(Ink::Bulk) * l(Ink::Bulk),
            lifespan: lerp(0.3, 1.7, l(Ink::Lifespan)),
            instinct: l(Ink::Instinct) * 1.25,
            strangers: l(Ink::Strangers) * l(Ink::Strangers) * 0.16,
            plague: l(Ink::Plague) * 12.0,
            romance: l(Ink::Romance),
            chaos: l(Ink::Chaos) / 40.0,
        }
    }

    /// How much more often than usual a part turns up, going by its ink.
    pub fn favour(&self, part: Part) -> f32 {
        if part == Part::Heart {
            return 1.0;
        }
        let usual = DEFAULT_LEVELS[Ink::Leaf as usize + part as usize - 1];
        self.mutation.parts[part as usize].sqrt() / usual
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::parts::SPECS;

    #[test]
    fn body_inks_line_up_with_parts() {
        for (i, spec) in SPECS.iter().enumerate().skip(1) {
            assert_eq!(INK_KEYS[Ink::Leaf as usize + i - 1], spec.name);
        }
    }

    #[test]
    fn keys_are_unique() {
        for (i, a) in INK_KEYS.iter().enumerate() {
            assert!(!INK_KEYS[..i].contains(a), "{a} is used twice");
        }
    }

    #[test]
    fn empty_body_inks_forbid_every_part() {
        let rules = Rules::new(&[0.0; INK_COUNT]);
        assert!(rules.mutation.parts.iter().all(|w| *w == 0.0));
        assert_eq!(rules.mutation.max_cells, 2);
    }
}
