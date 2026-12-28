//! Promises the whole simulation keeps, whatever evolves inside it.

use automatonic_sim::World;
use automatonic_sim::inks::{DEFAULT_LEVELS, INK_COUNT, Ink, Levels};
use automatonic_sim::math::Rng;

fn levels(changes: &[(Ink, f32)]) -> Levels {
    let mut levels = DEFAULT_LEVELS;
    for &(ink, level) in changes {
        levels[ink as usize] = level;
    }
    levels
}

fn run(seed: u64, levels: Levels, seconds: usize) -> World {
    let mut world = World::new(seed, levels);
    world.genesis();
    for _ in 0..seconds * 30 {
        world.tick();
        world.events.clear();
    }
    world
}

#[test]
fn the_same_seed_replays_the_same_history() {
    let a = run(42, DEFAULT_LEVELS, 120);
    let b = run(42, DEFAULT_LEVELS, 120);
    assert_eq!(a.hash(), b.hash());
    assert_ne!(a.hash(), run(43, DEFAULT_LEVELS, 120).hash());
}

/// First law of thermodynamics: energy only enters and leaves through the ledger.
#[test]
fn energy_is_conserved() {
    let spicy = [
        (Ink::Chaos, 1.0),
        (Ink::Romance, 0.5),
        (Ink::Vents, 0.6),
        (Ink::Grip, 1.0),
        (Ink::Volt, 1.0),
        (Ink::Venom, 1.0),
        (Ink::Thorn, 1.0),
        (Ink::Root, 1.0),
        (Ink::Lamp, 1.0),
        (Ink::Mutation, 0.9),
        (Ink::Strangers, 1.0),
        (Ink::Winter, 0.6),
    ];
    for (seed, levels) in [(1, DEFAULT_LEVELS), (2, levels(&spicy))] {
        let w = run(seed, levels, 240);
        let l = w.ledger;
        let into = l.sunlight + l.plankton + l.arrivals + l.seepage;
        let error = (w.stored() - (into - l.heat)).abs() / into;
        assert!(error < 2e-3, "seed {seed}: books are off by {:.3} %, {l:?}", error * 100.0);
    }
}

/// A saved drop carries on exactly where it stopped.
#[test]
fn saves_restore_the_world_bit_for_bit() {
    let recipe =
        levels(&[(Ink::Lamp, 1.0), (Ink::Vents, 0.5), (Ink::Chaos, 1.0), (Ink::Romance, 0.5)]);
    for (seed, levels) in [(7, DEFAULT_LEVELS), (8, recipe)] {
        let mut original = run(seed, levels, 70);
        // Bodies keep the size they were born with, so let there be two sizes.
        original.set_level(Ink::Bulk as usize, 0.9);
        for _ in 0..20 * 30 {
            original.tick();
        }
        // Save in the middle of a resize, when the outline is still gliding.
        original.set_level(Ink::Size as usize, 0.45);
        for _ in 0..13 {
            original.tick();
        }
        original.events.clear();
        let data = original.save();
        let mut copy = World::load(&data).expect("a fresh save loads");
        assert_eq!(copy.hash(), original.hash());
        for _ in 0..60 * 30 {
            original.tick();
            copy.tick();
        }
        assert_eq!(copy.hash(), original.hash(), "seed {seed} drifted apart after loading");

        let mut damaged = data.clone();
        damaged[data.len() / 2] ^= 1;
        assert!(World::load(&damaged).is_none());
        assert!(World::load(&data[..data.len() - 1]).is_none());
        assert!(World::load(&[]).is_none());
    }
}

/// Throw random inks at the world while it runs. It may die out; it may not break.
#[test]
fn no_recipe_breaks_the_world() {
    let mut rng = Rng::new(99);
    for seed in 0..12 {
        let mut levels = DEFAULT_LEVELS;
        levels.iter_mut().for_each(|l| *l = rng.f32());
        // Keep these worlds small so that the test stays quick.
        levels[Ink::Size as usize] *= 0.3;
        let mut world = World::new(seed, levels);
        world.genesis();
        for tick in 0..60 * 30 {
            if tick % 50 == 0 {
                let ink = rng.below(INK_COUNT);
                let extreme = [0.0, 1.0, rng.f32()][rng.below(3)];
                let extreme = if ink == Ink::Size as usize { extreme * 0.3 } else { extreme };
                world.set_level(ink, extreme);
            }
            world.tick();
            world.events.clear();
        }
        for (slot, cr) in world.creatures.iter().enumerate().filter(|(_, c)| c.alive) {
            assert!(cr.x.is_finite() && cr.y.is_finite() && cr.energy.is_finite());
            assert!((cr.c * cr.c + cr.s * cr.s - 1.0).abs() < 1e-3);
            assert!(cr.energy >= 0.0, "energy debt");
            assert!(world.arena.shore_at(cr.x, cr.y) < 3.0, "creature {slot} left the water");
        }
        let counted: u32 = world.species.living().map(|s| s.count).sum();
        let alive = world.creatures.iter().filter(|c| c.alive).count();
        assert_eq!(counted as usize, alive, "species registry lost count");
    }
}

/// Evolution exploits any free engine within minutes, so there must be none:
/// a body without tails or fins can wriggle and turn all it likes and stays put.
#[test]
fn nothing_swims_without_tails_or_fins() {
    use automatonic_sim::brain::{Action, Sense};
    use automatonic_sim::genome::{Gene, Genome};
    use automatonic_sim::parts::Part;

    let still = levels(&[
        (Ink::Eddies, 0.0),
        (Ink::Swirl, 0.0),
        (Ink::Plankton, 0.0),
        (Ink::Strangers, 0.0),
        (Ink::Mutation, 0.0),
    ]);
    let mut world = World::new(5, still);
    let mut genome = Genome::bare(&mut Rng::new(5), 0.0);
    genome.sway = 1.0;
    genome.thrift = 2.0;
    for (angle, radius) in [(0.0, 0.5), (3.1, 0.7), (1.6, 0.4)] {
        genome.attach(Gene { part: Part::Jaw, parent: 0, paired: false, angle, radius, tune: 0.5 });
    }
    genome.brain.reflex[Sense::Always as usize][Action::Swim as usize] = 3.0;
    genome.brain.reflex[Sense::Always as usize][Action::Turn as usize] = 2.0;
    let slot = world.settle(&genome, (0.0, 0.0), 1).unwrap();
    for _ in 0..30 * 20 {
        world.tick();
    }
    let cr = &world.creatures[slot];
    let moved = (cr.x * cr.x + cr.y * cr.y).sqrt();
    assert!(moved < 0.5, "it swam {moved} units without a tail");
}

/// The default recipe has to be worth watching on any seed: plants, plankton eaters
/// and more than a handful of species, still there after eight minutes.
#[test]
fn the_default_drop_stays_alive() {
    use automatonic_sim::main_diet;
    use automatonic_sim::species::Diet;

    let worlds: Vec<World> = std::thread::scope(|scope| {
        let runs: Vec<_> =
            (1..=4).map(|seed| scope.spawn(move || run(seed, DEFAULT_LEVELS, 480))).collect();
        runs.into_iter().map(|run| run.join().unwrap()).collect()
    });
    let mut hunted = 0;
    for w in &worlds {
        let of = |diet: Diet| {
            w.species.living().filter(|s| main_diet(s) == diet).map(|s| s.count).sum::<u32>()
        };
        assert!(of(Diet::Light) >= 40, "seed {}: {} plants", w.seed, of(Diet::Light));
        assert!(of(Diet::Plankton) >= 30, "seed {}: {} sippers", w.seed, of(Diet::Plankton));
        assert!(w.species.living().filter(|s| s.count >= 5).count() >= 6, "seed {}", w.seed);
        hunted += (of(Diet::Flesh) >= 3) as usize;
    }
    assert!(hunted >= 2, "only {hunted} of 4 drops still have hunters");
}
