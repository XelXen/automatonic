//! A thin C ABI around the simulation core.
//!
//! The browser calls these functions directly, without generated glue. Data crosses
//! the boundary through two buffers: JavaScript writes into `input`, and functions
//! that return data leave it in `output` or in the snapshot and return its size.
//! `src/sim/core.ts` is the only caller and mirrors this file function by function.

use std::cell::UnsafeCell;

use automatonic_sim::World;
use automatonic_sim::founders::FOUNDERS;
use automatonic_sim::genome::Genome;
use automatonic_sim::inks::{DEFAULT_LEVELS, INK_COUNT, Rules};
use automatonic_sim::math::Rng;
use automatonic_sim::publish::{Snapshot, develop, portrait};

#[derive(Default)]
struct App {
    world: Option<World>,
    snapshot: Snapshot,
    /// Kept as `f32`s so that both views of it are aligned.
    input: Vec<f32>,
    output: Vec<f32>,
    bytes: Vec<u8>,
    sections: Vec<u32>,
}

struct Global(UnsafeCell<Option<App>>);
// SAFETY: a WebAssembly instance without shared memory only ever has one thread.
unsafe impl Sync for Global {}
static APP: Global = Global(UnsafeCell::new(None));

fn app() -> &'static mut App {
    // SAFETY: single-threaded, and no export calls another export, so there is never
    // more than one live reference.
    unsafe { (*APP.0.get()).get_or_insert_with(App::default) }
}

/// Run `f` on the world, if there is one.
fn with<T: Default>(f: impl FnOnce(&mut World) -> T) -> T {
    app().world.as_mut().map(f).unwrap_or_default()
}

/// Make room for `floats` numbers of input and return where to write them.
#[unsafe(no_mangle)]
pub extern "C" fn input(floats: usize) -> *mut f32 {
    let app = app();
    app.input.clear();
    app.input.resize(floats, 0.0);
    app.input.as_mut_ptr()
}

#[unsafe(no_mangle)]
pub extern "C" fn output() -> *const f32 {
    app().output.as_ptr()
}

#[unsafe(no_mangle)]
pub extern "C" fn bytes() -> *const u8 {
    app().bytes.as_ptr()
}

/// Begin a new drop. `input` holds one level per ink. An `empty` drop has plankton, but
/// nobody to eat it.
#[unsafe(no_mangle)]
pub extern "C" fn create(seed: u32, empty: bool) {
    let app = app();
    let mut levels = DEFAULT_LEVELS;
    for (level, given) in levels.iter_mut().zip(&app.input) {
        *level = given.clamp(0.0, 1.0);
    }
    let mut world = World::new(seed as u64, levels);
    if empty {
        world.stock();
    } else {
        world.genesis();
    }
    app.world = Some(world);
}

#[unsafe(no_mangle)]
pub extern "C" fn set_level(ink: usize, level: f32) {
    with(|w| w.set_level(ink, level));
}

/// Copy the current levels to `output`.
#[unsafe(no_mangle)]
pub extern "C" fn levels() -> usize {
    let app = app();
    app.output.clear();
    if let Some(world) = &app.world {
        app.output.extend_from_slice(&world.levels);
    }
    app.output.len()
}

/// One tick per call. Browsers start with quickly compiled code and only move on to the
/// fast version when a function is called again, never in the middle of a loop.
#[unsafe(no_mangle)]
pub extern "C" fn tick() {
    with(World::tick);
}

/// Pack the world. Returns pairs of address and length, in 32-bit words, for:
/// header, creatures, cells, draw list, motes, events, fields.
#[unsafe(no_mangle)]
pub extern "C" fn publish() -> *const u32 {
    let app = app();
    if let Some(world) = &mut app.world {
        world.publish(&mut app.snapshot);
    }
    list_sections(app)
}

fn list_sections(app: &mut App) -> *const u32 {
    let s = &app.snapshot;
    app.sections.clear();
    for v in [&s.header, &s.creatures, &s.cells] {
        app.sections.extend([v.as_ptr() as usize as u32, v.len() as u32]);
    }
    app.sections.extend([s.draw.as_ptr() as usize as u32, s.draw.len() as u32]);
    for v in [&s.motes, &s.events, &s.fields] {
        app.sections.extend([v.as_ptr() as usize as u32, v.len() as u32]);
    }
    app.sections.as_ptr()
}

/// Write the species table to `output`.
#[unsafe(no_mangle)]
pub extern "C" fn species() -> usize {
    let app = app();
    app.output.clear();
    if let Some(world) = &app.world {
        world.publish_species(&mut app.output);
    }
    app.output.len()
}

/// Write everything about one creature to `output`; zero when it is gone.
#[unsafe(no_mangle)]
pub extern "C" fn inspect(id: u32) -> usize {
    let app = app();
    match &app.world {
        Some(world) if world.inspect(id, &mut app.output) => app.output.len(),
        _ => 0,
    }
}

/// Write the genome of a species' type specimen to `output`; zero when it is gone.
#[unsafe(no_mangle)]
pub extern "C" fn specimen(species: u32) -> usize {
    let app = app();
    app.output.clear();
    if let Some(genome) = app.world.as_ref().and_then(|w| w.specimen(species)) {
        genome.write(&mut app.output);
    }
    app.output.len()
}

/// Release a family with the genome in `input`. Returns the id of the first member.
#[unsafe(no_mangle)]
pub extern "C" fn release(x: f32, y: f32, count: usize) -> u32 {
    let app = app();
    let genome = Genome::read(&app.input);
    let Some(world) = &mut app.world else { return 0 };
    world.settle(&genome, (x, y), count).map_or(0, |slot| world.creatures[slot].id)
}

#[unsafe(no_mangle)]
pub extern "C" fn strike(x: f32, y: f32, radius: f32) {
    with(|w| w.strike((x, y), radius));
}

#[unsafe(no_mangle)]
pub extern "C" fn bloom(x: f32, y: f32, radius: f32, count: usize) {
    with(|w| w.bloom((x, y), radius, count));
}

#[unsafe(no_mangle)]
pub extern "C" fn stir(x: f32, y: f32, dx: f32, dy: f32, radius: f32) {
    with(|w| w.arena.stir_at(x, y, dx, dy, radius));
}

/// Save the drop to `bytes`; returns the size.
#[unsafe(no_mangle)]
pub extern "C" fn save() -> usize {
    let app = app();
    app.bytes = app.world.as_ref().map(World::save).unwrap_or_default();
    app.bytes.len()
}

/// Restore a drop from the first `length` bytes of `input`.
#[unsafe(no_mangle)]
pub extern "C" fn load(length: usize) -> bool {
    let app = app();
    let length = length.min(app.input.len() * 4);
    // SAFETY: `input` owns at least `length` initialised bytes.
    let data = unsafe { std::slice::from_raw_parts(app.input.as_ptr() as *const u8, length) };
    match World::load(data) {
        Some(world) => {
            app.world = Some(world);
            true
        }
        None => false,
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn hash() -> u64 {
    with(|w| w.hash())
}

// --- genomes, for the builder and for portraits. None of these need a world. -------

fn rules(app: &App) -> Rules {
    Rules::new(app.world.as_ref().map_or(&DEFAULT_LEVELS, |w| &w.levels))
}

/// A fresh genome of the given sort in `output`.
#[unsafe(no_mangle)]
pub extern "C" fn sketch(founder: usize, seed: u32) -> usize {
    let app = app();
    let rules = rules(app);
    let founder = FOUNDERS[founder.min(FOUNDERS.len() - 1)].founder;
    let genome = founder.genome(&mut Rng::new(seed as u64), rules.instinct, &rules.mutation);
    app.output.clear();
    genome.write(&mut app.output);
    app.output.len()
}

/// A mutated copy of the genome in `input`, in `output`.
#[unsafe(no_mangle)]
pub extern "C" fn mutate(seed: u32, rate: f32) -> usize {
    let app = app();
    let mut mutation = rules(app).mutation;
    mutation.rate = rate;
    let genome = Genome::read(&app.input).mutated(&mut Rng::new(seed as u64), &mutation);
    app.output.clear();
    genome.write(&mut app.output);
    app.output.len()
}

/// Grow the genome in `input`: one row per cell in `output`.
#[unsafe(no_mangle)]
pub extern "C" fn grow() -> usize {
    let app = app();
    develop(&Genome::read(&app.input), &mut app.output);
    app.output.len()
}

/// A snapshot with nothing in it but the genome in `input`, posing. Returns the same
/// list as [`publish`].
#[unsafe(no_mangle)]
pub extern "C" fn pose(beats: f32) -> *const u32 {
    let app = app();
    portrait(&Genome::read(&app.input), beats, &mut app.snapshot);
    list_sections(app)
}

const _: () = assert!(INK_COUNT <= 256, "share codes store an ink in one byte");
