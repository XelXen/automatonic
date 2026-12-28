//! Can a body plan make a living? Releases families of every founder into settled worlds
//! and follows them and their offspring.

use std::collections::HashMap;

use automatonic_sim::World;
use automatonic_sim::events::EventKind;
use automatonic_sim::founders::FOUNDERS;
use automatonic_sim::inks::Levels;
use automatonic_sim::species::{DIET_NAMES, DIETS};

use crate::survey::in_parallel;
use crate::{begin, minutes};

/// Minutes a world gets to settle before anybody is released into it.
const SETTLE: u64 = 8;
const FAMILIES: usize = 4;

#[derive(Default, Clone)]
struct Outcome {
    released: f32,
    /// Alive at the end of each minute, founders and offspring together.
    alive: Vec<f32>,
    births: f32,
    deaths: [f32; 4],
    /// Seconds lived by everybody taken together.
    seconds: f32,
    eaten: [f32; DIETS],
    upkeep: f32,
}

/// What was last seen of one creature.
struct Life {
    slot: usize,
    eaten: [f32; DIETS],
}

fn release(save: &[u8], founder: usize, total: u64) -> Outcome {
    let mut world = World::load(save).expect("the lab can read what it wrote");
    let mut out = Outcome::default();
    let known = world.next_id;
    for _ in 0..FAMILIES {
        world.arrive(FOUNDERS[founder].founder, None);
    }
    let mut lives: HashMap<u32, Life> = HashMap::new();
    for (slot, cr) in world.creatures.iter().enumerate().filter(|(_, c)| c.alive && c.id >= known) {
        lives.insert(cr.id, Life { slot, eaten: [0.0; DIETS] });
    }
    out.released = lives.len() as f32;
    for second in 0..total * 60 {
        for _ in 0..30 {
            let before = world.totals;
            world.tick();
            // Deaths are announced by species, so look who is missing and why.
            let after = world.totals;
            lives.retain(|id, life| {
                let cr = &world.creatures[life.slot];
                if cr.alive && cr.id == *id {
                    life.eaten = cr.diet;
                    return true;
                }
                (0..DIETS).for_each(|d| out.eaten[d] += life.eaten[d]);
                let causes = [
                    after.starved - before.starved,
                    after.killed - before.killed,
                    after.aged - before.aged,
                    after.struck - before.struck,
                ];
                let all = causes.iter().sum::<u64>().max(1) as f32;
                (0..4).for_each(|i| out.deaths[i] += causes[i] as f32 / all);
                false
            });
            for e in world.events.list.iter().filter(|e| e.kind == EventKind::Birth) {
                let child = world.slot_of(e.a);
                if let Some(slot) = child
                    && lives.contains_key(&world.creatures[slot].parent)
                {
                    out.births += 1.0;
                    lives.insert(e.a, Life { slot, eaten: [0.0; DIETS] });
                }
            }
            world.events.clear();
        }
        out.seconds += lives.len() as f32;
        out.upkeep += lives.values().map(|l| world.creatures[l.slot].form.upkeep).sum::<f32>();
        if second % 60 == 59 {
            out.alive.push(lives.len() as f32);
        }
    }
    for life in lives.values() {
        (0..DIETS).for_each(|d| out.eaten[d] += life.eaten[d]);
    }
    out
}

/// `names` picks some of the founders; without any, all of them have a go.
pub fn trial(worlds: u64, total: u64, names: &[&str], levels: Levels) {
    let sorts: Vec<usize> = (0..FOUNDERS.len())
        .filter(|i| names.is_empty() || names.contains(&FOUNDERS[*i].name))
        .collect();
    assert!(!sorts.is_empty(), "the founders are {}", FOUNDERS.map(|s| s.name).join(", "));
    let settled = in_parallel(worlds, |i| {
        let mut world = begin(i + 1, levels);
        minutes(&mut world, SETTLE);
        world.save()
    });
    let n = sorts.len();
    let outcomes = in_parallel(worlds * n as u64, |i| {
        release(&settled[i as usize / n], sorts[i as usize % n], total)
    });
    println!("{FAMILIES} families each, released into {worlds} worlds after {SETTLE} min");
    println!("alive in per cent of those released; energy per head and second");
    let minutes: String = (1..=total).map(|m| format!("{:>6}", format!("{m} min"))).collect();
    println!("{:<9}{minutes}  births starved killed aged | upkeep income  mostly from", "founder");
    for (i, sort) in sorts.iter().map(|f| &FOUNDERS[*f]).enumerate() {
        let runs: Vec<&Outcome> = outcomes.iter().skip(i).step_by(n).collect();
        let sum = |g: &dyn Fn(&Outcome) -> f32| runs.iter().map(|o| g(o)).sum::<f32>();
        let released = sum(&|o| o.released).max(1.0);
        let curve: String = (0..total as usize)
            .map(|m| format!("{:>6.0}", sum(&|o| o.alive[m]) / released * 100.0))
            .collect();
        let deaths: Vec<f32> = (0..4).map(|d| sum(&|o| o.deaths[d])).collect();
        let all = deaths.iter().sum::<f32>().max(1.0) / 100.0;
        let seconds = sum(&|o| o.seconds).max(1.0);
        let mut meals: Vec<(f32, usize)> =
            (0..DIETS).map(|d| (sum(&|o| o.eaten[d]) / seconds, d)).collect();
        meals.sort_by(|a, b| b.0.total_cmp(&a.0));
        let income = meals.iter().map(|m| m.0).sum::<f32>();
        let menu: Vec<String> = meals
            .iter()
            .filter(|m| m.0 > income * 0.08)
            .map(|(e, d)| format!("{} {:.0}%", DIET_NAMES[*d], e / income * 100.0))
            .collect();
        println!(
            "{:<9}{curve} {:>7.1} {:>7.0} {:>6.0} {:>4.0} | {:>6.3} {:>6.3}  {}",
            sort.name,
            sum(&|o| o.births) / released,
            deaths[0] / all,
            deaths[1] / all,
            deaths[2] / all,
            sum(&|o| o.upkeep) / seconds,
            income,
            menu.join(", ")
        );
    }
}
