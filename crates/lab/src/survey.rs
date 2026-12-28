//! Many worlds at once: how they turn out on average, and what a recipe changes.

use std::time::Instant;

use automatonic_sim::inks::Levels;
use automatonic_sim::parts::{PART_COUNT, SPECS};
use automatonic_sim::species::{DIET_NAMES, DIETS};
use automatonic_sim::world::Totals;

use crate::census::{Census, census};
use crate::{begin, minutes, parse_levels};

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
pub fn in_parallel<T: Send>(n: u64, f: impl Fn(u64) -> T + Sync) -> Vec<T> {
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

pub fn survey(worlds: u64, total: u64, levels: Levels) {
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
pub fn taste(worlds: u64, total: u64) {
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
