//! What is an evolved brain worth? After a while everybody in the drop draws a lot. A third
//! keep their brains, a third get the one that their first ancestor arrived with, and a third
//! get a head full of noise. Bodies, water and neighbours stay the same, so whatever happens
//! to them from then on is the work of their brains.

use automatonic_sim::World;
use automatonic_sim::brain::Brain;
use automatonic_sim::inks::Levels;
use automatonic_sim::math::Rng;

use crate::begin;
use crate::survey::in_parallel;

const MINUTE: u64 = 60 * 30;
/// For how many minutes they are watched.
const WATCH: u64 = 5;
const LOTS: [&str; 3] = ["their own", "their ancestor's", "noise"];

/// Remembers which founder everybody descends from, and the brain that one had.
struct Pedigree {
    /// By id.
    founder: Vec<usize>,
    brains: Vec<Brain>,
}

impl Pedigree {
    fn tick(&mut self, world: &mut World) {
        world.tick();
        world.events.clear();
        self.register(world);
    }

    fn register(&mut self, world: &World) {
        let known = self.founder.len();
        if world.next_id as usize == known {
            return;
        }
        self.founder.resize(world.next_id as usize, usize::MAX);
        for (cr, genome) in world.creatures.iter().zip(&world.genomes) {
            if !cr.alive || (cr.id as usize) < known {
                continue;
            }
            self.founder[cr.id as usize] = match cr.parent {
                0 => {
                    self.brains.push(genome.brain);
                    self.brains.len() - 1
                }
                parent => self.founder[parent as usize],
            };
        }
    }
}

/// What became of those who drew the same lot, all of them together.
#[derive(Default, Clone, Copy)]
struct Fate {
    heads: f32,
    generations: f32,
    children: f32,
    food: f32,
    seconds: f32,
}

impl Fate {
    fn add(&mut self, other: &Fate) {
        self.heads += other.heads;
        self.generations += other.generations;
        self.children += other.children;
        self.food += other.food;
        self.seconds += other.seconds;
    }
}

/// Swimmers and plants, by lot.
type Fates = [[Fate; 3]; 2];

fn experiment(seed: u64, after: u64, levels: Levels) -> Fates {
    let mut world = begin(seed, levels);
    let mut pedigree = Pedigree { founder: vec![usize::MAX], brains: Vec::new() };
    pedigree.register(&world);
    for _ in 0..after * MINUTE {
        pedigree.tick(&mut world);
    }

    // Not the one of the world, or drawing lots would change the weather.
    let mut dice = Rng::new(!seed);
    let mut fates = Fates::default();
    let mut watched = Vec::new();
    for (slot, cr) in world.creatures.iter().enumerate().filter(|(_, cr)| cr.alive) {
        let lot = dice.below(3);
        match lot {
            0 => {}
            1 => world.genomes[slot].brain = pedigree.brains[pedigree.founder[cr.id as usize]],
            _ => world.genomes[slot].brain = Brain::founder(&mut dice, 0.0),
        }
        let fate = &mut fates[usize::from(cr.form.thrust < 1.0)][lot];
        fate.heads += 1.0;
        fate.generations += cr.generation as f32;
        watched.push((slot, *cr, lot));
    }
    for _ in 0..WATCH * MINUTE {
        pedigree.tick(&mut world);
        watched.retain_mut(|(slot, before, lot)| {
            let now = &world.creatures[*slot];
            if !now.alive || now.id != before.id {
                return false;
            }
            let fate = &mut fates[usize::from(before.form.thrust < 1.0)][*lot];
            fate.children += (now.kids - before.kids) as f32;
            fate.food += now.diet.iter().sum::<f32>() - before.diet.iter().sum::<f32>();
            fate.seconds += 1.0 / 30.0;
            (before.kids, before.diet) = (now.kids, now.diet);
            true
        });
    }
    fates
}

/// How many times as many children the first lot has as `other`.
fn times<'a>(worlds: impl Iterator<Item = &'a Fates>, kind: usize, other: usize) -> f32 {
    let mut sums = [Fate::default(); 2];
    for world in worlds {
        sums[0].add(&world[kind][0]);
        sums[1].add(&world[kind][other]);
    }
    let [own, others] = sums.map(|s| s.children / s.heads.max(1.0));
    own / others.max(1e-6)
}

/// The same, and between which numbers it would lie nineteen times out of twenty if we had
/// looked at other worlds like these.
fn advantage(worlds: &[Fates], kind: usize, other: usize, dice: &mut Rng) -> [f32; 3] {
    let mut draws: Vec<f32> = (0..1000)
        .map(|_| {
            let like_these = worlds.iter().map(|_| &worlds[dice.below(worlds.len())]);
            times(like_these, kind, other)
        })
        .collect();
    draws.sort_by(f32::total_cmp);
    [times(worlds.iter(), kind, other), draws[25], draws[974]]
}

pub fn brains(worlds: u64, after: u64, levels: Levels) {
    let fates = in_parallel(worlds, |i| experiment(i + 1, after, levels));
    println!("{worlds} worlds after {after} min. In the next {WATCH} min, per head:\n");
    println!("{:<27} heads children  food seconds   children, compared to them", "with a brain");
    let mut dice = Rng::new(1);
    for (kind, name) in ["swimmers", "plants"].iter().enumerate() {
        for (lot, brain) in LOTS.iter().enumerate() {
            let mut sum = Fate::default();
            fates.iter().for_each(|world| sum.add(&world[kind][lot]));
            let n = sum.heads.max(1.0);
            let compared = if lot == 0 {
                format!("generation {:.0}", sum.generations / n)
            } else {
                let [times, low, high] = advantage(&fates, kind, lot, &mut dice);
                format!("{times:.2} times as many ({low:.2} to {high:.2})")
            };
            println!(
                "{name:<9} {brain:<17} {:>5} {:>8.2} {:>5.1} {:>7.0}   {compared}",
                sum.heads,
                sum.children / n,
                sum.food / n,
                sum.seconds / n,
            );
        }
    }
}
