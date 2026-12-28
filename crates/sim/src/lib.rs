//! The Automatonic simulation core.
//!
//! No dependencies, no clock, no I/O, no floating point that differs between
//! machines: the same seed and the same inks always replay the same history.
//! Start reading at [`world::World::tick`].

pub mod arena;
pub mod brain;
pub mod events;
pub mod founders;
pub mod genome;
pub mod grid;
pub mod inks;
pub mod math;
pub mod parts;
pub mod publish;
pub mod save;
pub mod species;
mod systems;
pub mod tuning;
pub mod world;

pub use systems::live::main_diet;
pub use systems::sense::eye_shape;
pub use world::World;
