//! Headless experiments. Run `cargo lab` for the list of commands.

mod schema;

use std::time::Instant;

use automatonic_sim::events::EventKind;
use automatonic_sim::inks::{DEFAULT_LEVELS, INK_KEYS, Levels};
use automatonic_sim::parts::{PART_COUNT, SPECS};
use automatonic_sim::species::{DIET_NAMES, DIETS};
use automatonic_sim::world::Totals;
use automatonic_sim::{World, main_diet};

const HELP: &str = "\
cargo lab watch  [seed] [minutes] [ink=level ...]   one world, minute by minute
cargo lab survey [worlds] [minutes] [ink=level ...] many worlds in parallel
cargo lab taste  [worlds] [minutes]                 recipes from stdin, see `npm run taste`
cargo lab fates  [seed] [minutes] [ink=level ...]   who dies of what
cargo lab bench  [seconds]                          ticks per second
cargo lab hash   [seed] [minutes]                   fingerprint of a run
cargo lab schema                                    write src/sim/schema.ts
";

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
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

struct Census {
    alive: usize,
    /// Creatures by what their species mostly eats.
    by_diet: [u32; DIETS],
    species: usize,
    /// Species with at least five members.
    settled: usize,
    parts: [f32; PART_COUNT],
    cells: f32,
    speed: f32,
    generation: u32,
    motes: usize,
}

fn census(world: &World) -> Census {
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
            DIET_NAMES[main_diet(s) as usize],
            s.generation,
            s.kills,
            parts[1..].join(" ")
        );
    }
    let speed = total as f64 * 60.0 / start.elapsed().as_secs_f64();
    println!("{speed:.0}x real time");
}

/// What one world was like, averaged over the second half of its run.
struct Report {
    seed: u64,
    mean: Census,
    /// Creatures of each diet, averaged.
    diets: [f32; DIETS],
    /// Fewest creatures of each diet at any sampled minute.
    lows: [u32; DIETS],
    alive: f32,
    settled: f32,
    /// Share of all creatures that belong to the commonest species.
    top: f32,
    totals: Totals,
}

fn study(seed: u64, total: u64, levels: Levels) -> Report {
    let mut world = begin(seed, levels);
    let warm_up = total / 2;
    minutes(&mut world, warm_up);
    let before = world.totals;
    let (mut diets, mut lows) = ([0.0; DIETS], [u32::MAX; DIETS]);
    let (mut alive, mut settled, mut top) = (0.0, 0.0, 0.0);
    let n = (total - warm_up).max(1) as f32;
    for _ in 0..total - warm_up {
        minutes(&mut world, 1);
        let c = census(&world);
        for d in 0..DIETS {
            diets[d] += c.by_diet[d] as f32 / n;
            lows[d] = lows[d].min(c.by_diet[d]);
        }
        alive += c.alive as f32 / n;
        settled += c.settled as f32 / n;
        let most = world.species.living().map(|s| s.count).max().unwrap_or(0);
        top += most as f32 / c.alive.max(1) as f32 / n;
    }
    let t = world.totals;
    let totals = Totals {
        births: t.births - before.births,
        starved: t.starved - before.starved,
        killed: t.killed - before.killed,
        aged: t.aged - before.aged,
        struck: t.struck - before.struck,
        arrivals: t.arrivals - before.arrivals,
    };
    Report { seed, mean: census(&world), diets, lows, alive, settled, top, totals }
}

/// Run `f` for every number below `n`, spread over half of the machine's threads.
fn in_parallel<T: Send>(n: u64, f: impl Fn(u64) -> T + Sync) -> Vec<T> {
    let threads = (std::thread::available_parallelism().map_or(4, |n| n.get()) / 2).max(1);
    let next = std::sync::atomic::AtomicU64::new(0);
    let results = std::sync::Mutex::new(Vec::new());
    std::thread::scope(|scope| {
        for _ in 0..threads {
            scope.spawn(|| {
                loop {
                    let i = next.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                    if i >= n {
                        break;
                    }
                    let result = f(i);
                    results.lock().unwrap().push((i, result));
                }
            });
        }
    });
    let mut results = results.into_inner().unwrap();
    results.sort_by_key(|r| r.0);
    results.into_iter().map(|r| r.1).collect()
}

fn survey(worlds: u64, total: u64, levels: Levels) {
    let start = Instant::now();
    let reports = in_parallel(worlds, |i| study(i + 1, total, levels));
    let n = reports.len().max(1) as f32;
    let names: String = DIET_NAMES.iter().map(|d| format!("{:>9}", &d[..d.len().min(8)])).collect();
    println!("means over the last {} of {total} min, lowest minute in brackets", total - total / 2);
    println!(" seed alive{names}  >=5  top% cells speed gen");
    for r in &reports {
        let diets: String = (0..DIETS)
            .map(|d| format!("{:>9}", format!("{:.0}({})", r.diets[d], r.lows[d])))
            .collect();
        println!(
            "{:>5} {:>5.0}{diets} {:>4.1} {:>5.0} {:>5.1} {:>4.2} {:>4}",
            r.seed,
            r.alive,
            r.settled,
            r.top * 100.0,
            r.mean.cells,
            r.mean.speed,
            r.mean.generation
        );
    }
    let mean = |f: &dyn Fn(&Report) -> f32| reports.iter().map(f).sum::<f32>() / n;
    println!(
        "\nalive {:.0}  settled species {:.1}  top species {:.0}%  cells {:.1}  speed {:.2}",
        mean(&|r| r.alive),
        mean(&|r| r.settled),
        mean(&|r| r.top) * 100.0,
        mean(&|r| r.mean.cells),
        mean(&|r| r.mean.speed),
    );
    let shares: Vec<String> = (0..DIETS)
        .map(|d| {
            let kept = reports.iter().filter(|r| r.lows[d] >= 3).count();
            let share = mean(&|r| r.diets[d] / r.alive.max(1.0)) * 100.0;
            format!("{} {share:.0}% (kept in {kept}/{})", DIET_NAMES[d], reports.len())
        })
        .collect();
    println!("{}", shares.join("  "));
    let parts: Vec<String> = (1..PART_COUNT)
        .map(|p| format!("{} {:.0}%", SPECS[p].name, mean(&|r| r.mean.parts[p]) * 100.0))
        .collect();
    println!("parts: {}", parts.join("  "));
    let sum = |f: &dyn Fn(&Totals) -> u64| reports.iter().map(|r| f(&r.totals)).sum::<u64>() as f32;
    let deaths = [sum(&|t| t.starved), sum(&|t| t.killed), sum(&|t| t.aged)];
    let all = deaths.iter().sum::<f32>().max(1.0) / 100.0;
    println!(
        "deaths: starved {:.0}%  killed {:.0}%  aged {:.0}%   ({:.1} s)",
        deaths[0] / all,
        deaths[1] / all,
        deaths[2] / all,
        start.elapsed().as_secs_f32()
    );
}

/// Try recipes, one per line, as in `42 First Drop: sun=0.7 jaw=0.2`. The first world has
/// the seed of the recipe, because that is the one that everybody will see.
fn taste(worlds: u64, total: u64) {
    let recipes: Vec<(u64, String, Levels)> = std::io::stdin()
        .lines()
        .map(|line| {
            let line = line.expect("recipes are text");
            let (head, inks) = line.split_once(':').expect("expected `seed name: ink=level ...`");
            let (seed, name) = head.split_once(' ').expect("expected a seed and a name");
            let inks: Vec<&str> = inks.split_whitespace().collect();
            (seed.parse().expect("expected a seed"), name.to_string(), parse_levels(&inks))
        })
        .collect();
    let reports = in_parallel(recipes.len() as u64 * worlds, |i| {
        let (seed, _, levels) = &recipes[(i / worlds) as usize];
        study(seed + 1000 * (i % worlds), total, *levels)
    });
    let names: String = DIET_NAMES.iter().map(|d| format!("{:>9}", &d[..d.len().min(8)])).collect();
    println!("means over the last {} of {total} min, lowest minute in brackets", total - total / 2);
    println!("{:<14} {:>5}{names}  >=5 top% cells speed", "", "alive");
    let share = |group: &[Report], p: usize| {
        group.iter().map(|r| r.mean.parts[p]).sum::<f32>() / group.len() as f32
    };
    let groups: Vec<&[Report]> = reports.chunks(worlds as usize).collect();
    for ((_, name, _), group) in recipes.iter().zip(&groups) {
        for (i, r) in group.iter().enumerate() {
            let diets: String = (0..DIETS)
                .map(|d| format!("{:>9}", format!("{:.0}({})", r.diets[d], r.lows[d])))
                .collect();
            println!(
                "{:<14} {:>5.0}{diets} {:>4.1} {:>4.0} {:>5.1} {:>5.2}",
                if i == 0 { name } else { "" },
                r.alive,
                r.settled,
                r.top * 100.0,
                r.mean.cells,
                r.mean.speed
            );
        }
        // What sets these creatures apart from those of the first recipe.
        let mut changes: Vec<(f32, usize)> =
            (1..PART_COUNT).map(|p| (share(group, p) - share(groups[0], p), p)).collect();
        changes.sort_by(|a, b| b.0.abs().total_cmp(&a.0.abs()));
        let words: Vec<String> = changes
            .iter()
            .take(6)
            .filter(|c| c.0.abs() > 0.05)
            .map(|(change, p)| format!("{} {:+.0}", SPECS[*p].name, change * 100.0))
            .collect();
        println!("{:<14}   {}", "", words.join("  "));
    }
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
            world.species.living().map(|s| (s.id, main_diet(s) as usize)).collect();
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
            .filter(|&i| main_diet(world.species.get(world.creatures[i].species)) as usize == d)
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
