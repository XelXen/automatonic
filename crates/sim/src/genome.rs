//! Genomes, and how a genome grows into a body.
//!
//! A genome is a short list of genes. Gene 0 is always the heart; every other gene
//! hangs a part on an earlier one. A *paired* gene grows a mirrored twin, and
//! everything attached to it is mirrored too, which is why bodies look like animals.

use crate::brain::{Brain, WEIGHTS};
use crate::math::{PI, Rng, TAU, normalize_or, sin_cos};
use crate::parts::{PART_COUNT, Part};

pub const MAX_GENES: usize = 12;
pub const MAX_CELLS: usize = 16;

/// Linked cells sit at this fraction of the sum of their radii.
pub const LINK: f32 = 0.86;

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Gene {
    pub part: Part,
    /// Index of the gene this one is attached to; always smaller than its own.
    pub parent: u8,
    pub paired: bool,
    /// Direction from the parent, relative to the way the parent points.
    pub angle: f32,
    /// Adult radius.
    pub radius: f32,
    /// One free knob in `[0, 1]` whose meaning depends on the part.
    pub tune: f32,
}

const HEART: Gene =
    Gene { part: Part::Heart, parent: 0, paired: false, angle: 0.0, radius: 0.55, tune: 0.5 };

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Genome {
    pub genes: [Gene; MAX_GENES],
    pub len: u8,
    /// Lopsided bodies ignore the rule that unpaired parts sit on the midline.
    pub lopsided: bool,
    /// Main pigment, a position on the renderer's colour wheel.
    pub hue: f32,
    /// How far the second pigment is from the first.
    pub accent: f32,
    /// Which pattern the skin wears.
    pub pattern: f32,
    /// Tail beats per second.
    pub gait: f32,
    /// How much the body bends while swimming.
    pub sway: f32,
    /// Share of its energy a parent spends on breeding.
    pub invest: f32,
    /// Children per brood.
    pub brood: f32,
    /// Multiplies the natural lifespan.
    pub life: f32,
    /// How full a body must be before it breeds.
    pub thrift: f32,
    pub brain: Brain,
}

/// Length of an encoded genome, in `f32`s.
pub const GENOME_FLOATS: usize = HEADER + MAX_GENES * GENE_FLOATS + WEIGHTS;
pub const HEADER: usize = 12;
pub const GENE_FLOATS: usize = 6;

/// What evolution is currently allowed to do. Derived from the inks.
#[derive(Clone, Copy, Debug)]
pub struct MutationRules {
    pub rate: f32,
    pub symmetry: f32,
    pub max_cells: usize,
    /// How often each part turns up in new genes; zero means never.
    pub parts: [f32; PART_COUNT],
}

/// The grown form of a genome: cells in the body's own frame, heart first.
/// `x` points forwards and `y` to the left.
#[derive(Clone, Copy, Debug)]
pub struct Body {
    pub len: usize,
    pub part: [Part; MAX_CELLS],
    pub parent: [u8; MAX_CELLS],
    pub gene: [u8; MAX_CELLS],
    /// The mirrored cell, or the cell itself when it sits on the midline.
    pub twin: [u8; MAX_CELLS],
    pub radius: [f32; MAX_CELLS],
    pub tune: [f32; MAX_CELLS],
    /// Unit vector from the parent cell to this one.
    pub dir: [(f32, f32); MAX_CELLS],
}

impl Body {
    pub const EMPTY: Body = Body {
        len: 0,
        part: [Part::Heart; MAX_CELLS],
        parent: [0; MAX_CELLS],
        gene: [0; MAX_CELLS],
        twin: [0; MAX_CELLS],
        radius: [0.0; MAX_CELLS],
        tune: [0.0; MAX_CELLS],
        dir: [(1.0, 0.0); MAX_CELLS],
    };

    fn push(&mut self, gene: usize, g: &Gene, parent: usize, dir: (f32, f32)) -> usize {
        let i = self.len;
        self.part[i] = g.part;
        self.parent[i] = parent as u8;
        self.gene[i] = gene as u8;
        self.twin[i] = i as u8;
        self.radius[i] = g.radius;
        self.tune[i] = g.tune;
        self.dir[i] = dir;
        self.len += 1;
        i
    }

    /// The same body, larger or smaller.
    pub fn scaled(mut self, by: f32) -> Body {
        self.radius.iter_mut().for_each(|r| *r *= by);
        self
    }

    /// Cell centres for the given radii, relative to the heart.
    pub fn pose(&self, radius: &[f32]) -> [(f32, f32); MAX_CELLS] {
        let mut at = [(0.0, 0.0); MAX_CELLS];
        for i in 1..self.len {
            let p = self.parent[i] as usize;
            let reach = (radius[p] + radius[i]) * LINK;
            at[i] = (at[p].0 + self.dir[i].0 * reach, at[p].1 + self.dir[i].1 * reach);
        }
        at
    }

    /// Nudge overlapping neighbours apart so that every part can be seen.
    fn settle(&mut self, lopsided: bool) {
        let mut at = self.pose(&self.radius);
        for _ in 0..14 {
            for i in 1..self.len {
                for j in 0..i {
                    if self.parent[i] as usize == j {
                        continue;
                    }
                    let (dx, dy) = (at[i].0 - at[j].0, at[i].1 - at[j].1);
                    let gap = (self.radius[i] + self.radius[j]) * 0.92;
                    let d2 = dx * dx + dy * dy;
                    if d2 < gap * gap {
                        let (nx, ny) = normalize_or(dx, dy, (0.0, 1.0));
                        let push = (gap - d2.sqrt()) * 0.5;
                        at[i] = (at[i].0 + nx * push, at[i].1 + ny * push);
                        if j > 0 {
                            at[j] = (at[j].0 - nx * push, at[j].1 - ny * push);
                        }
                    }
                }
            }
            // Pairwise pushes are order dependent; averaging twins restores symmetry.
            for i in 1..self.len {
                let t = self.twin[i] as usize;
                if t == i && !lopsided {
                    at[i].1 = 0.0;
                } else if t > i {
                    let (x, y) = ((at[i].0 + at[t].0) * 0.5, (at[i].1 - at[t].1) * 0.5);
                    at[i] = (x, y);
                    at[t] = (x, -y);
                }
            }
            for i in 1..self.len {
                let p = self.parent[i] as usize;
                let dir = normalize_or(at[i].0 - at[p].0, at[i].1 - at[p].1, self.dir[i]);
                let reach = (self.radius[p] + self.radius[i]) * LINK;
                self.dir[i] = dir;
                at[i] = (at[p].0 + dir.0 * reach, at[p].1 + dir.1 * reach);
            }
        }
    }
}

#[inline]
fn rotate(v: (f32, f32), angle: f32) -> (f32, f32) {
    let (s, c) = sin_cos(angle);
    (v.0 * c - v.1 * s, v.0 * s + v.1 * c)
}

impl Genome {
    pub fn bare(rng: &mut Rng, instinct: f32) -> Genome {
        Genome {
            genes: [HEART; MAX_GENES],
            len: 1,
            lopsided: false,
            hue: rng.f32(),
            accent: rng.range(0.08, 0.5),
            pattern: rng.f32(),
            gait: rng.range(0.8, 1.6),
            sway: rng.range(0.3, 0.8),
            invest: rng.range(0.4, 0.55),
            brood: rng.range(1.0, 2.0),
            life: rng.range(0.85, 1.15),
            thrift: rng.range(0.6, 0.8),
            brain: Brain::founder(rng, instinct),
        }
    }

    #[inline]
    pub fn genes(&self) -> &[Gene] {
        &self.genes[..self.len as usize]
    }

    /// Append a gene. Returns its index, or the last gene's when the genome is full.
    pub fn attach(&mut self, gene: Gene) -> usize {
        let n = self.len as usize;
        if n < MAX_GENES {
            self.genes[n] = Gene { angle: wrap(gene.angle), ..gene };
            self.len += 1;
            n
        } else {
            n - 1
        }
    }

    pub fn has(&self, part: Part) -> bool {
        self.genes().iter().any(|g| g.part == part)
    }

    /// Number of cells each gene grows: one on the midline, two when mirrored.
    fn copies(&self) -> [usize; MAX_GENES] {
        let mut copies = [1; MAX_GENES];
        for i in 1..self.len as usize {
            let g = &self.genes[i];
            copies[i] = if copies[g.parent as usize] == 2 || g.paired { 2 } else { 1 };
        }
        copies
    }

    pub fn cell_count(&self) -> usize {
        self.copies()[..self.len as usize].iter().sum()
    }

    /// Grow the genome into a body.
    pub fn develop(&self) -> Body {
        let mut body = Body::EMPTY;
        // For each gene, the cells it grew: `(left or centre, right)`.
        let mut grown = [(0usize, None::<usize>); MAX_GENES];
        body.push(0, &self.genes[0], 0, (1.0, 0.0));
        for (i, g) in self.genes().iter().enumerate().skip(1) {
            let (left, right) = grown[g.parent as usize];
            let cells = if right.is_some() || g.paired { 2 } else { 1 };
            if body.len + cells > MAX_CELLS {
                grown[i] = grown[g.parent as usize];
                continue;
            }
            let base = body.dir[left];
            let a = if cells == 1 && !self.lopsided {
                // On the midline there are only two ways to go: on, or back.
                let back = g.angle.abs() > PI * 0.5 && left == 0;
                body.push(i, g, left, if back { (-base.0, -base.1) } else { base })
            } else {
                body.push(i, g, left, rotate(base, g.angle))
            };
            let b = (cells == 2).then(|| {
                let parent = right.unwrap_or(left);
                let (dx, dy) = body.dir[a];
                let twin = body.push(i, g, parent, (dx, -dy));
                body.twin[a] = twin as u8;
                body.twin[twin] = a as u8;
                twin
            });
            grown[i] = (a, b);
        }
        body.settle(self.lopsided);
        body
    }

    /// A child's genome: this one, copied with mistakes.
    pub fn mutated(&self, rng: &mut Rng, rules: &MutationRules) -> Genome {
        let mut g = *self;
        let m = rules.rate;
        if m <= 0.0 {
            return g;
        }

        for i in 0..g.len as usize {
            let gene = &mut g.genes[i];
            let (lo, hi) = gene.part.spec().radius;
            if rng.chance(0.30 * m) {
                gene.radius = (gene.radius * (1.0 + rng.normal() * 0.09)).clamp(lo, hi);
            }
            if i > 0 && rng.chance(0.15 * m) {
                gene.angle = wrap(gene.angle + rng.normal() * 0.18);
            }
            if rng.chance(0.15 * m) {
                gene.tune = (gene.tune + rng.normal() * 0.12).clamp(0.0, 1.0);
            }
        }
        if rng.chance(0.06 * m) {
            // Grow or shrink the whole body at once.
            let k = 1.0 + rng.normal() * 0.08;
            for gene in &mut g.genes[..g.len as usize] {
                let (lo, hi) = gene.part.spec().radius;
                gene.radius = (gene.radius * k).clamp(lo, hi);
            }
        }

        let drift = |v: &mut f32, step: f32, lo: f32, hi: f32, rng: &mut Rng| {
            if rng.chance(0.25 * m) {
                *v = (*v + rng.normal() * step * (hi - lo)).clamp(lo, hi);
            }
        };
        g.hue = (g.hue + rng.normal() * 0.006 * m).rem_euclid(1.0);
        drift(&mut g.accent, 0.03, 0.05, 0.5, rng);
        drift(&mut g.pattern, 0.03, 0.0, 1.0, rng);
        drift(&mut g.gait, 0.06, 0.4, 2.6, rng);
        drift(&mut g.sway, 0.06, 0.0, 1.0, rng);
        drift(&mut g.invest, 0.06, 0.2, 0.8, rng);
        drift(&mut g.brood, 0.06, 1.0, 5.0, rng);
        drift(&mut g.life, 0.05, 0.4, 2.5, rng);
        drift(&mut g.thrift, 0.05, 0.35, 0.95, rng);
        if rng.chance(0.02 * m) {
            g.lopsided = !rng.chance(rules.symmetry);
        }

        if rng.chance(0.055 * m) {
            g.bud(rng, rules);
        }
        if rng.chance(0.020 * m) {
            g.double(rng);
        }
        if rng.chance(0.028 * m) {
            g.lose(rng);
        }
        if rng.chance(0.016 * m) {
            g.retype(rng, rules);
        }
        if rng.chance(0.012 * m) && g.len > 1 {
            let i = 1 + rng.below(g.len as usize - 1);
            g.genes[i].paired = rng.chance(0.7 * rules.symmetry);
        }
        while g.cell_count() > rules.max_cells && g.len > 1 {
            g.lose(rng);
        }
        g.brain.mutate(rng, m);
        g
    }

    /// Grow a small new part somewhere.
    pub fn bud(&mut self, rng: &mut Rng, rules: &MutationRules) {
        let n = self.len as usize;
        let mut weights = rules.parts;
        weights[Part::Heart as usize] = 0.0;
        let Some(part) = rng.weighted(&weights) else { return };
        if n >= MAX_GENES {
            return;
        }
        let part = Part::from_u8(part as u8);
        let parent = if rng.chance(0.45) { 0 } else { rng.below(n) };
        let paired = rng.chance(0.65 * rules.symmetry);
        let angle = match (paired || self.lopsided, rng.chance(0.5)) {
            (true, _) => rng.range(0.4, 2.7),
            (false, true) => 0.0,
            (false, false) => PI,
        };
        let (lo, hi) = part.spec().radius;
        self.attach(Gene {
            part,
            parent: parent as u8,
            paired,
            angle,
            radius: (part.spec().typical * rng.range(0.55, 0.95)).clamp(lo, hi),
            tune: rng.f32(),
        });
    }

    /// Copy an existing part next to itself: the raw material for specialising.
    fn double(&mut self, rng: &mut Rng) {
        let n = self.len as usize;
        if !(2..MAX_GENES).contains(&n) {
            return;
        }
        let mut copy = self.genes[1 + rng.below(n - 1)];
        copy.angle = wrap(copy.angle + if rng.chance(0.5) { 0.8 } else { -0.8 });
        self.attach(copy);
    }

    /// Drop a part that nothing else hangs on.
    pub fn lose(&mut self, rng: &mut Rng) {
        let n = self.len as usize;
        if n < 2 {
            return;
        }
        let start = rng.below(n - 1);
        for k in 0..n - 1 {
            let i = 1 + (start + k) % (n - 1);
            if self.genes().iter().skip(1).any(|g| g.parent as usize == i) {
                continue;
            }
            self.genes.copy_within(i + 1..n, i);
            self.genes[n - 1] = HEART;
            self.len -= 1;
            for g in &mut self.genes[i..n - 1] {
                if g.parent as usize > i {
                    g.parent -= 1;
                }
            }
            return;
        }
    }

    fn retype(&mut self, rng: &mut Rng, rules: &MutationRules) {
        let n = self.len as usize;
        let mut weights = rules.parts;
        weights[Part::Heart as usize] = 0.0;
        if n < 2 {
            return;
        }
        if let Some(part) = rng.weighted(&weights) {
            let gene = &mut self.genes[1 + rng.below(n - 1)];
            gene.part = Part::from_u8(part as u8);
            let (lo, hi) = gene.part.spec().radius;
            gene.radius = gene.radius.clamp(lo, hi);
        }
    }

    /// Mix in a second parent. Bodies stay viable because genes only trade places
    /// when both parents grew the same part in the same spot.
    pub fn crossed(&self, other: &Genome, rng: &mut Rng) -> Genome {
        let mut child = *self;
        let shared = self.len.min(other.len) as usize;
        for i in 0..shared {
            let (a, b) = (&mut child.genes[i], &other.genes[i]);
            if a.part == b.part && a.parent == b.parent && rng.chance(0.5) {
                *a = *b;
            }
        }
        for (mine, theirs) in [
            (&mut child.accent, other.accent),
            (&mut child.pattern, other.pattern),
            (&mut child.gait, other.gait),
            (&mut child.sway, other.sway),
            (&mut child.invest, other.invest),
            (&mut child.brood, other.brood),
            (&mut child.life, other.life),
            (&mut child.thrift, other.thrift),
        ] {
            if rng.chance(0.5) {
                *mine = theirs;
            }
        }
        // Pigments blend the short way round the colour wheel.
        let gap = (other.hue - self.hue + 0.5).rem_euclid(1.0) - 0.5;
        child.hue = (self.hue + gap * rng.f32()).rem_euclid(1.0);
        child.brain.cross(&other.brain, rng);
        child
    }

    pub fn write(&self, out: &mut Vec<f32>) {
        out.extend_from_slice(&[
            self.len as f32,
            self.lopsided as u8 as f32,
            self.hue,
            self.accent,
            self.pattern,
            self.gait,
            self.sway,
            self.invest,
            self.brood,
            self.life,
            self.thrift,
            0.0,
        ]);
        for g in &self.genes {
            out.extend_from_slice(&[
                g.part as u8 as f32,
                g.parent as f32,
                g.paired as u8 as f32,
                g.angle,
                g.radius,
                g.tune,
            ]);
        }
        self.brain.write(out);
    }

    /// Decode a genome. Any input is accepted: values are clamped into range, so a
    /// damaged share code yields an odd creature instead of a crash.
    pub fn read(data: &[f32]) -> Genome {
        let at = |i: usize| data.get(i).copied().filter(|v| v.is_finite()).unwrap_or(0.0);
        let len = at(0).clamp(1.0, MAX_GENES as f32) as u8;
        let mut genes = [HEART; MAX_GENES];
        for (i, gene) in genes.iter_mut().enumerate().take(len as usize) {
            let o = HEADER + i * GENE_FLOATS;
            let part = if i == 0 { Part::Heart } else { Part::from_u8(at(o) as u8) };
            // A second heart would confuse everything that looks for the first.
            let part = if i > 0 && part == Part::Heart { Part::Pouch } else { part };
            let (lo, hi) = part.spec().radius;
            *gene = Gene {
                part,
                parent: (at(o + 1).max(0.0) as usize).min(i.saturating_sub(1)) as u8,
                paired: i > 0 && at(o + 2) > 0.5,
                angle: wrap(at(o + 3).clamp(-100.0, 100.0)),
                radius: at(o + 4).clamp(lo, hi),
                tune: at(o + 5).clamp(0.0, 1.0),
            };
        }
        Genome {
            genes,
            len,
            lopsided: at(1) > 0.5,
            hue: at(2).rem_euclid(1.0),
            accent: at(3).clamp(0.05, 0.5),
            pattern: at(4).clamp(0.0, 1.0),
            gait: at(5).clamp(0.4, 2.6),
            sway: at(6).clamp(0.0, 1.0),
            invest: at(7).clamp(0.2, 0.8),
            brood: at(8).clamp(1.0, 5.0),
            life: at(9).clamp(0.4, 2.5),
            thrift: at(10).clamp(0.35, 0.95),
            brain: Brain::read(data.get(HEADER + MAX_GENES * GENE_FLOATS..).unwrap_or(&[])),
        }
    }
}

#[inline]
fn wrap(a: f32) -> f32 {
    a - TAU * (a * (1.0 / TAU) + 0.5).floor()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::founders::Founder;

    const RULES: MutationRules =
        MutationRules { rate: 3.0, symmetry: 1.0, max_cells: MAX_CELLS, parts: [1.0; PART_COUNT] };

    #[test]
    fn ten_thousand_mutations_never_break_a_genome() {
        let mut rng = Rng::new(11);
        let mut g = Founder::Drifter.genome(&mut rng, 1.0, &RULES);
        for step in 0..10_000 {
            g = g.mutated(&mut rng, &RULES);
            assert!(g.len >= 1 && g.genes[0].part == Part::Heart, "step {step}");
            for (i, gene) in g.genes().iter().enumerate().skip(1) {
                assert!((gene.parent as usize) < i, "step {step}: gene {i} hangs on nothing");
                assert!(gene.part != Part::Heart, "step {step}: two hearts");
            }
            let body = g.develop();
            assert_eq!(body.len, g.cell_count());
            assert!(body.len <= MAX_CELLS);
            assert!(body.pose(&body.radius).iter().all(|p| p.0.is_finite() && p.1.is_finite()));
        }
    }

    #[test]
    fn bodies_are_mirror_images_of_themselves() {
        let mut rng = Rng::new(4);
        let mut g = Founder::Hunter.genome(&mut rng, 1.0, &RULES);
        for _ in 0..2000 {
            g = g.mutated(&mut rng, &RULES);
            g.lopsided = false;
            let body = g.develop();
            let at = body.pose(&body.radius);
            for i in 0..body.len {
                let t = body.twin[i] as usize;
                assert!((at[i].0 - at[t].0).abs() < 1e-3, "{at:?}");
                assert!((at[i].1 + at[t].1).abs() < 1e-3, "{at:?}");
            }
        }
    }

    #[test]
    fn cell_limit_is_respected() {
        let mut rng = Rng::new(8);
        let rules = MutationRules { max_cells: 5, ..RULES };
        let mut g = Genome::bare(&mut rng, 1.0);
        for _ in 0..3000 {
            g = g.mutated(&mut rng, &rules);
            assert!(g.cell_count() <= 5);
        }
    }

    #[test]
    fn forbidden_parts_never_appear() {
        let mut rng = Rng::new(9);
        let mut rules = RULES;
        rules.parts[Part::Jaw as usize] = 0.0;
        let mut g = Genome::bare(&mut rng, 1.0);
        for _ in 0..3000 {
            g = g.mutated(&mut rng, &rules);
            assert!(!g.has(Part::Jaw));
        }
    }

    #[test]
    fn codec_round_trips_and_survives_garbage() {
        let mut rng = Rng::new(2);
        let g = Founder::Hunter.genome(&mut rng, 1.0, &RULES);
        let mut data = Vec::new();
        g.write(&mut data);
        assert_eq!(data.len(), GENOME_FLOATS);
        assert!(Genome::read(&data) == g);

        Genome::read(&[]).develop();
        let noise: Vec<f32> = (0..GENOME_FLOATS).map(|_| f32::from_bits(rng.u32())).collect();
        Genome::read(&noise).develop();
    }
}
