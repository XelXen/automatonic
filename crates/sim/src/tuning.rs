//! Balance numbers, all in one place.
//!
//! Energy is measured in *sips*: one speck of plankton is worth a few. Lengths are
//! in units of roughly one cell, times in seconds. After changing anything here,
//! run `cargo lab survey` and compare the result with the table in
//! `docs/BALANCE.md`.

/// Length of one tick.
pub const DT: f32 = 1.0 / 30.0;
/// Creatures think, digest and grow every so many ticks, in turns.
pub const TURNS: u64 = 4;

pub const MAX_CREATURES: usize = 4096;
pub const MAX_MOTES: usize = 8192;

// --- bodies ---------------------------------------------------------------------

/// Energy locked up in one unit of body (radius squared).
pub const FLESH: f32 = 6.0;
/// Energy one unit of body can carry.
pub const STORE: f32 = 8.0;
/// What a pouch adds on top.
pub const POUCH_STORE: f32 = 42.0;
/// Growth in body size per second.
pub const GROWTH: f32 = 0.045;
/// Healing per second.
pub const HEALING: f32 = 0.07;
/// Lifespan in seconds of a body with a mass of one.
pub const LIFESPAN: f32 = 170.0;

// --- swimming -------------------------------------------------------------------

/// Acceleration per share of the body that is tail.
pub const THRUST: f32 = 36.0;
/// Energy per second a tail of unit size burns at full power.
pub const EFFORT: f32 = 0.42;
/// Turning every body can manage, and what fins and tails add.
pub const TORQUE: f32 = 4.5;
pub const FIN_TORQUE: f32 = 70.0;
pub const TAIL_TORQUE: f32 = 26.0;
/// Bodies slide sideways this many times harder than they glide forwards.
pub const KEEL: f32 = 3.0;

// --- eating ---------------------------------------------------------------------

/// Energy in a speck of plankton.
pub const PLANKTON: f32 = 2.6;
/// Body area per second a unit jaw tears off.
pub const BITE: f32 = 2.4;
/// Leaf area per second a unit mouth crops.
pub const GRAZE: f32 = 1.3;
/// Share of a leaf that mouths cannot get at.
pub const STUBBLE: f32 = 0.45;
/// Share of the energy in a leaf that a grazer can use.
pub const GRAZE_YIELD: f32 = 0.70;
/// Share of new plankton that buds off plankton already there.
pub const PLANKTON_BUDS: f32 = 0.85;
/// Specks per mote grid cell at which budding stops.
pub const PLANKTON_CROWD: f32 = 9.0;
/// Energy per second and leaf area under a full sun.
pub const PHOTOSYNTHESIS: f32 = 0.42;
/// How strongly leaves over the same spot compete.
pub const SHADING: f32 = 6.0;
/// Nutrients leaves draw from the water per unit of energy they make.
pub const DRAW: f32 = 0.05;
/// Energy per second and root area on rich ground.
pub const UPTAKE: f32 = 0.62;
/// Share of what roots draw that is any use. The rest of the mud is only used up,
/// which is what keeps mushrooms from carpeting the floor.
pub const MUD_YIELD: f32 = 0.35;
/// The dead fall apart into chunks of at least this much energy.
pub const CHUNK: f32 = 3.5;
/// Smaller pieces than this dissolve. They would only distract the hungry.
pub const CRUMB: f32 = 0.9;
/// Speed at which a lamp of unit size draws plankton closer in the dark.
pub const LURE: f32 = 2.0;
/// What a slicer and a crusher get out of a carcass, relative to fresh meat.
pub const MARROW: (f32, f32) = (0.6, 2.4);

// --- diversity --------------------------------------------------------------------

/// Share of all creatures a species may have before sickness spreads in it.
pub const COMMON: f32 = 0.12;

// --- weapons and defences ---------------------------------------------------------

pub const THORN_DAMAGE: f32 = 1.1;
pub const VENOM_DOSE: f32 = 10.0;
/// Energy per second one unit of poison burns.
pub const POISON_BURN: f32 = 0.55;
pub const SHOCK_REACH: f32 = 3.6;
pub const SHOCK_STUN: f32 = 1.6;
pub const SHOCK_COST: f32 = 0.25;
/// Energy per second a grip of unit size draws, and the share that is any use.
pub const SIPHON: f32 = 1.9;
pub const SAP_YIELD: f32 = 0.85;
