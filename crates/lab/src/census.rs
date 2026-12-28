//! Counting heads: what lives in a world right now.

use automatonic_sim::parts::PART_COUNT;
use automatonic_sim::species::DIETS;
use automatonic_sim::{World, main_diet};

pub struct Census {
    pub alive: usize,
    /// Creatures by what their species mostly eats.
    pub by_diet: [u32; DIETS],
    pub species: usize,
    /// Species with at least five members.
    pub settled: usize,
    pub parts: [f32; PART_COUNT],
    pub cells: f32,
    pub speed: f32,
    pub generation: u32,
    pub motes: usize,
}

pub fn census(world: &World) -> Census {
    let mut by_diet = [0; DIETS];
    for s in world.species.living() {
        by_diet[main_diet(s) as usize] += s.count;
    }
    let living: Vec<usize> =
        (0..world.creatures.len()).filter(|i| world.creatures[*i].alive).collect();
    let n = living.len().max(1) as f32;
    let mut parts = [0.0; PART_COUNT];
    let (mut cells, mut speed) = (0.0, 0.0);
    for &i in &living {
        let body = &world.bodies[i];
        for (p, share) in parts.iter_mut().enumerate() {
            *share += body.part[..body.len].iter().any(|q| *q as usize == p) as u8 as f32 / n;
        }
        cells += body.len as f32 / n;
        speed += world.speed_through_water(i) / n;
    }
    Census {
        alive: living.len(),
        by_diet,
        species: world.species.living().count(),
        settled: world.species.living().filter(|s| s.count >= 5).count(),
        parts,
        cells,
        speed,
        generation: living.iter().map(|i| world.creatures[*i].generation).max().unwrap_or(0),
        motes: world.motes.len(),
    }
}
