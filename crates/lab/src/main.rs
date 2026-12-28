//! Headless experiments. Run `cargo lab` for the list of commands.

mod brains;
mod census;
mod schema;
mod survey;
mod trial;

use std::time::Instant;

use automatonic_sim::World;
use automatonic_sim::events::EventKind;
use automatonic_sim::inks::{DEFAULT_LEVELS, INK_KEYS, Levels};
use automatonic_sim::parts::{PART_COUNT, SPECS};
use automatonic_sim::species::{DIET_NAMES, DIETS};
use brains::brains;
use census::{Census, census};
use survey::{survey, taste};
use trial::trial;

const HELP: &str = "\
cargo lab watch  [seed] [minutes] [ink=level ...]   one world, minute by minute
cargo lab survey [worlds] [minutes] [ink=level ...] many worlds in parallel
cargo lab taste  [worlds] [minutes]                 recipes from stdin, see `npm run taste`
cargo lab fates  [seed] [minutes] [ink=level ...]   who dies of what
cargo lab trial  [worlds] [minutes] [founder ...] [after=minutes]
                                                    release founders into settled worlds
cargo lab brains [worlds] [minutes] [ink=level ...] what evolved brains are worth
cargo lab bench  [seconds]                          ticks per second
cargo lab hash   [seed] [minutes]                   fingerprint of a run
cargo lab schema                                    write src/sim/schema.ts
";

fn main() {
    let mut args: Vec<String> = std::env::args().skip(1).collect();
    // How long a world settles before a trial begins, in minutes.
    let after = args.iter().position(|a| a.starts_with("after=")).map(|i| args.remove(i));
    let after = after.map_or(8, |a| a[6..].parse().expect("expected after=minutes"));
    let (inks, plain): (Vec<&str>, Vec<&str>) =
        args.iter().map(String::as_str).partition(|a| a.contains('='));
    let number = |i: usize, default: u64| {
        plain.get(i).map_or(default, |v| v.parse().expect("expected a whole number"))
    };
    let levels = parse_levels(&inks);
    match plain.first().copied() {
        Some("watch") => watch(number(1, 1), number(2, 20), levels),
        Some("survey") => survey(number(1, 16), number(2, 20), levels),
        Some("taste") => taste(number(1, 3), number(2, 14)),
        Some("fates") => fates(number(1, 1), number(2, 12), levels),
        Some("trial") => {
            let names = plain.get(3..).unwrap_or(&[]);
            trial(number(1, 4), number(2, 4), after, names, levels)
        }
        Some("brains") => brains(number(1, 24), number(2, 40), levels),
        Some("bench") => bench(number(1, 5)),
        Some("hash") => {
            let mut world = begin(number(1, 1), levels);
            minutes(&mut world, number(2, 1));
            println!("{:016x}", world.hash());
        }
        Some("schema") => std::fs::write(schema::PATH, schema::generate()).expect("write schema"),
        _ => print!("{HELP}"),
    }
}

fn parse_levels(inks: &[&str]) -> Levels {
    let mut levels = DEFAULT_LEVELS;
    for ink in inks {
        let (key, value) = ink.split_once('=').unwrap();
        let i = INK_KEYS.iter().position(|k| *k == key).unwrap_or_else(|| {
            panic!("no ink called `{key}`; the inks are {}", INK_KEYS.join(", "))
        });
        levels[i] = value.parse().expect("expected a level between 0 and 1");
    }
    levels
}

fn begin(seed: u64, levels: Levels) -> World {
    let mut world = World::new(seed, levels);
    world.genesis();
    world
}

fn minutes(world: &mut World, n: u64) {
    for _ in 0..n * 60 * 30 {
        world.tick();
        world.events.clear();
    }
}

fn header() -> String {
    let diets: String = DIET_NAMES.iter().map(|d| format!("{:>6}", &d[..d.len().min(5)])).collect();
    format!("  min alive{diets}   spp  >=5 cells speed gen motes")
}

fn line(minute: u64, c: &Census) -> String {
    let diets: String = c.by_diet.iter().map(|n| format!("{n:>6}")).collect();
    format!(
        "{minute:>5} {:>5}{diets} {:>5} {:>4} {:>5.1} {:>4.2} {:>4} {:>5}",
        c.alive, c.species, c.settled, c.cells, c.speed, c.generation, c.motes
    )
}

fn parts_line(c: &Census) -> String {
    (1..PART_COUNT)
        .filter(|p| c.parts[*p] > 0.005)
        .map(|p| format!("{} {:.0}%", SPECS[p].name, c.parts[p] * 100.0))
        .collect::<Vec<_>>()
        .join("  ")
}

fn watch(seed: u64, total: u64, levels: Levels) {
    let mut world = begin(seed, levels);
    println!("{}", header());
    println!("{}", line(0, &census(&world)));
    let step = (total / 24).max(1);
    let start = Instant::now();
    let mut minute = 0;
    while minute < total {
        minutes(&mut world, step);
        minute += step;
        println!("{}", line(minute, &census(&world)));
    }
    let c = census(&world);
    println!("\nparts: {}", parts_line(&c));
    println!("{:?}", world.totals);
    let mut top: Vec<_> = world.species.living().collect();
    top.sort_by_key(|s| std::cmp::Reverse(s.count));
    for s in top.iter().take(10) {
        let body = s.specimen.develop();
        let parts: Vec<_> = body.part[..body.len].iter().map(|p| p.spec().name).collect();
        println!(
            "#{:<5} x{:<4} {:<8} gen {:<4} kills {:<5} {}",
            s.id,
            s.count,
            DIET_NAMES[s.main_diet() as usize],
            s.generation,
            s.kills,
            parts[1..].join(" ")
        );
    }
    let speed = total as f64 * 60.0 / start.elapsed().as_secs_f64();
    println!("{speed:.0}x real time");
}

/// Deaths by diet and cause, and what the average member of each guild is like.
fn fates(seed: u64, total: u64, levels: Levels) {
    let mut world = begin(seed, levels);
    minutes(&mut world, total / 3);
    let mut deaths = [[0u32; 4]; DIETS];
    let mut births = [0u32; DIETS];
    for _ in 0..(total - total / 3) * 60 * 30 {
        // Species of the dead may be gone after the tick, so note diets beforehand.
        let diets: Vec<(u32, usize)> =
            world.species.living().map(|s| (s.id, s.main_diet() as usize)).collect();
        world.tick();
        for e in &world.events.list {
            let of = |id: u32| diets.iter().find(|d| d.0 == id).map(|d| d.1);
            match e.kind {
                EventKind::Birth => births[of(e.b).unwrap_or(0)] += 1,
                EventKind::Starved | EventKind::Killed | EventKind::Aged | EventKind::Struck => {
                    let cause = e.kind as usize - EventKind::Starved as usize;
                    deaths[of(e.a).unwrap_or(0)][cause] += 1;
                }
                _ => {}
            }
        }
        world.events.clear();
    }
    println!(
        "diet      alive births starved killed  aged | mass energy upkeep taste armour  leaf speed"
    );
    for d in 0..DIETS {
        let members: Vec<usize> = (0..world.creatures.len())
            .filter(|&i| world.creatures[i].alive)
            .filter(|&i| world.species.get(world.creatures[i].species).main_diet() as usize == d)
            .collect();
        let n = members.len().max(1) as f32;
        let mean = |f: &dyn Fn(usize) -> f32| members.iter().map(|i| f(*i)).sum::<f32>() / n;
        let form = |i: usize| world.creatures[i].form;
        println!(
            "{:<9} {:>5} {:>6} {:>7} {:>6} {:>5} | {:>4.1} {:>6.2} {:>6.2} {:>5.2} {:>6.2} {:>5.2} {:>5.1}",
            DIET_NAMES[d],
            members.len(),
            births[d],
            deaths[d][0],
            deaths[d][1],
            deaths[d][2],
            mean(&|i| form(i).mass),
            mean(&|i| world.creatures[i].energy / form(i).capacity),
            mean(&|i| form(i).upkeep),
            mean(&|i| form(i).taste),
            mean(&|i| form(i).armour),
            mean(&|i| form(i).leaf),
            mean(&|i| world.speed_through_water(i)),
        );
    }
    let h = world.arena.spacing();
    println!("nutrient {:.2} per node", world.stored_in_water() as f32 / (h * h) / 9216.0);
    let meat: Vec<f32> = (0..world.motes.len())
        .filter(|i| world.motes.meat[*i])
        .map(|i| world.motes.energy[i])
        .collect();
    let total: f32 = meat.iter().sum();
    println!(
        "meat: {} pieces with {:.0} energy, {:.0} per second rot away",
        meat.len(),
        total,
        total * world.rules.rot
    );
}

fn bench(seconds: u64) {
    let mut world = begin(1, DEFAULT_LEVELS);
    minutes(&mut world, 5);
    let start = Instant::now();
    let mut ticks = 0u64;
    let mut creatures = 0u64;
    while start.elapsed().as_secs() < seconds {
        for _ in 0..200 {
            world.tick();
            world.events.clear();
        }
        ticks += 200;
        creatures += 200 * world.alive.len() as u64;
    }
    let elapsed = start.elapsed().as_secs_f64();
    println!(
        "{:.0} ticks/s with {} creatures: {:.0}x real time, {:.0} ns per creature and tick",
        ticks as f64 / elapsed,
        creatures / ticks,
        ticks as f64 / elapsed / 30.0,
        elapsed * 1e9 / creatures as f64
    );

    let mut phases: Vec<(&str, f64)> = Vec::new();
    let laps = 2000;
    for _ in 0..laps {
        let mut last = Instant::now();
        world.tick_timed(|name| {
            let now = Instant::now();
            let spent = (now - last).as_secs_f64();
            match phases.iter_mut().find(|p| p.0 == name) {
                Some(p) => p.1 += spent,
                None => phases.push((name, spent)),
            }
            last = now;
        });
        world.events.clear();
    }
    for (name, spent) in phases {
        println!("{name:<16}{:>7.1} us per tick", spent * 1e6 / laps as f64);
    }
}
