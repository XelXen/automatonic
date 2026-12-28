//! Packs the world into flat arrays that the renderer can hand to the GPU as they
//! are. Every position comes twice, as it was at the last snapshot and as it is now,
//! so the picture can glide between snapshots without asking the simulation.
//!
//! Integers travel as the bits of a float; read them through a `Uint32Array`.
//! `cargo lab schema` turns the constants below into TypeScript.

use crate::arena::GRID;
use crate::brain::Action;
use crate::genome::{Body, Genome, MAX_CELLS};
use crate::math::clamp01;
use crate::parts::{Layer, PART_COUNT, Part};
use crate::species::{DIETS, Species};
use crate::world::{Pose, World};

pub const CREATURE_FLOATS: usize = 32;
pub const CELL_FLOATS: usize = 8;
pub const MOTE_FLOATS: usize = 8;
pub const EVENT_FLOATS: usize = 6;
pub const FIELD_FLOATS: usize = 8;
pub const HEADER_FLOATS: usize = 32;
pub const SPECIES_FLOATS: usize = 16 + PART_COUNT;

/// Row of a creature times this, plus a cell, is one entry of the draw list.
pub const DRAW_STRIDE: u32 = 32;
/// Cell number that stands for the whole body.
pub const DRAW_BODY: u32 = 16;
/// A cell tells in one number what it is and what it grows on: its part in this many bits,
/// and its parent above them.
pub const PART_BITS: u32 = 6;
const _: () = assert!(PART_COUNT <= 1 << PART_BITS);

fn kinship(body: &Body, i: usize) -> f32 {
    (body.part[i] as u32 | (body.parent[i] as u32) << PART_BITS) as f32
}

/// What the painter needs to know about a body as a whole, as a sum of flags:
/// 1 bites, 2 is a plant, 4 swims.
fn mood(bites: bool, wood: f32, swims: bool) -> f32 {
    bites as u8 as f32 + (wood > 0.45) as u8 as f32 * 2.0 + swims as u8 as f32 * 4.0
}

#[derive(Default)]
pub struct Snapshot {
    pub header: Vec<f32>,
    /// One row per living creature, plants first so that swimmers pass above them.
    pub creatures: Vec<f32>,
    /// `MAX_CELLS` cells for each row of `creatures`.
    pub cells: Vec<f32>,
    /// What to paint, back to front.
    pub draw: Vec<u32>,
    pub motes: Vec<f32>,
    pub events: Vec<f32>,
    /// The lattice: shore, light, glow, nutrient, flow x, flow y, shade, plankton scent.
    pub fields: Vec<f32>,
    rows: Vec<u32>,
}

impl World {
    /// Describe the world as it is now and take the events since last time.
    pub fn publish(&mut self, out: &mut Snapshot) {
        self.publish_header(&mut out.header);
        self.publish_creatures(out);
        self.publish_motes(&mut out.motes);
        self.publish_fields(&mut out.fields);
        out.events.clear();
        for e in &self.events.list {
            out.events.extend_from_slice(&[
                e.kind as u8 as f32,
                e.x,
                e.y,
                f32::from_bits(e.a),
                f32::from_bits(e.b),
                e.v,
            ]);
        }
        self.events.clear();
    }

    fn publish_header(&self, out: &mut Vec<f32>) {
        let (climate, arena, t) = (&self.climate, &self.arena, &self.totals);
        out.clear();
        out.extend_from_slice(&[
            f32::from_bits(self.tick as u32),
            climate.time,
            climate.day,
            climate.year,
            climate.cold,
            climate.sky,
            climate.fade,
            self.rules.sun,
            arena.sun_at.0,
            arena.sun_at.1,
            self.rules.sun_radius * arena.outline.radius,
            arena.extent,
            arena.outline.radius,
            arena.area,
            self.rules.night,
            self.rules.warmth,
            f32::from_bits(t.births as u32),
            f32::from_bits(t.starved as u32),
            f32::from_bits(t.killed as u32),
            f32::from_bits(t.aged as u32),
            f32::from_bits(t.struck as u32),
            f32::from_bits(t.arrivals as u32),
            climate.darkness(&self.rules),
        ]);
        out.resize(HEADER_FLOATS, 0.0);
    }

    fn publish_creatures(&mut self, out: &mut Snapshot) {
        out.creatures.clear();
        out.cells.clear();
        out.draw.clear();
        let is_sitter = |i: usize| {
            let form = &self.creatures[i].form;
            form.thrust <= 0.0 && (form.wood > 0.4 || form.anchor > 0.3)
        };
        out.rows.clear();
        let living = |i: &usize| self.creatures[*i].alive;
        let all = 0..self.creatures.len();
        out.rows.extend(all.clone().filter(living).filter(|i| is_sitter(*i)).map(|i| i as u32));
        out.rows.extend(all.filter(living).filter(|i| !is_sitter(*i)).map(|i| i as u32));

        for (row, &slot) in out.rows.iter().enumerate() {
            let slot = slot as usize;
            let (genome, body) = (&self.genomes[slot], &self.bodies[slot]);
            let base = slot * MAX_CELLS;
            let species = self.species.get(self.creatures[slot].species).id;
            let cr = &mut self.creatures[slot];
            let (form, seen) = (&cr.form, cr.seen);
            out.creatures.extend_from_slice(&[
                seen.x,
                seen.y,
                cr.x,
                cr.y,
                seen.c,
                seen.s,
                cr.c,
                cr.s,
                genome.hue,
                genome.accent,
                genome.pattern,
                // A number of its own for each creature, to vary what evolution does not.
                (cr.id as f32 * 0.618_034).fract(),
                clamp01(cr.energy / form.capacity.max(0.1)),
                cr.swim,
                seen.phase,
                cr.phase,
                cr.pain,
                cr.chew,
                clamp01(cr.poison * 0.5),
                clamp01(cr.stun),
                cr.gaze.0,
                cr.gaze.1,
                clamp01(cr.acts[Action::Glow as usize]) * form.lamp.sqrt(),
                // Bright for a moment after a discharge, then dark until the next.
                clamp01(cr.charge - 2.6) * 1.6,
                form.reach,
                form.front,
                form.back,
                self.cells.size[base],
                f32::from_bits(cr.id),
                f32::from_bits(species),
                mood(form.jaw > 0.0, form.wood, form.thrust > 0.0),
                cr.age / (cr.lifespan * self.rules.lifespan).max(1.0),
            ]);
            cr.seen = Pose { x: cr.x, y: cr.y, c: cr.c, s: cr.s, phase: cr.phase };

            let row = row as u32 * DRAW_STRIDE;
            let whole = |i: &usize| self.cells.r[base + i] > 0.0;
            let on = |layer: Layer| {
                (0..body.len).filter(whole).filter(move |i| body.part[*i].spec().layer == layer)
            };
            for layer in [Layer::Floor, Layer::Under] {
                out.draw.extend(on(layer).map(|i| row + i as u32));
            }
            out.draw.push(row + DRAW_BODY);
            out.draw.extend(on(Layer::Over).map(|i| row + i as u32));

            for i in 0..MAX_CELLS {
                let k = base + i;
                let real = i < body.len;
                out.cells.extend_from_slice(&[
                    self.cells.seen_x[k],
                    self.cells.seen_y[k],
                    self.cells.x[k],
                    self.cells.y[k],
                    if real { self.cells.r[k] } else { 0.0 },
                    kinship(body, i),
                    self.cells.hp[k],
                    body.tune[i],
                ]);
                self.cells.seen_x[k] = self.cells.x[k];
                self.cells.seen_y[k] = self.cells.y[k];
            }
        }
    }

    fn publish_motes(&mut self, out: &mut Vec<f32>) {
        out.clear();
        let m = &mut self.motes;
        for i in 0..m.len() {
            if m.energy[i] <= 0.0 {
                continue;
            }
            out.extend_from_slice(&[
                m.seen_x[i],
                m.seen_y[i],
                m.x[i],
                m.y[i],
                m.energy[i],
                m.meat[i] as u8 as f32,
                m.hue[i],
                0.0,
            ]);
            m.seen_x[i] = m.x[i];
            m.seen_y[i] = m.y[i];
        }
    }

    fn publish_fields(&self, out: &mut Vec<f32>) {
        let a = &self.arena;
        out.clear();
        out.reserve(GRID * GRID * FIELD_FLOATS);
        for i in 0..GRID * GRID {
            out.extend_from_slice(&[
                a.shore[i],
                a.light[i],
                a.glow[i],
                a.nutrient[i],
                a.flow[i].0,
                a.flow[i].1,
                a.shade[i],
                a.scent[crate::arena::SCENT_PLANKTON][i],
            ]);
        }
    }

    /// One row for every living species, most common first.
    pub fn publish_species(&self, out: &mut Vec<f32>) {
        out.clear();
        let mut living: Vec<&Species> = self.species.living().collect();
        living.sort_by(|a, b| b.count.cmp(&a.count).then(a.id.cmp(&b.id)));
        for s in living {
            out.extend_from_slice(&[
                f32::from_bits(s.id),
                f32::from_bits(s.parent),
                s.count as f32,
                s.peak as f32,
                s.generation as f32,
                f32::from_bits(s.born as u32),
                s.kills as f32,
                s.livelihood() as usize as f32,
                s.specimen.hue,
                s.specimen.accent,
                s.specimen.pattern,
                s.diet.iter().sum(),
                0.0,
                0.0,
                0.0,
                0.0,
            ]);
            out.extend_from_slice(&s.signature.extent);
        }
    }

    /// Everything about one creature: vitals, diet, senses, decisions, then its
    /// genome. Returns false when it is gone.
    pub fn inspect(&self, id: u32, out: &mut Vec<f32>) -> bool {
        out.clear();
        let Some(slot) = self.slot_of(id) else { return false };
        let (cr, form) = (&self.creatures[slot], &self.creatures[slot].form);
        out.extend_from_slice(&[
            f32::from_bits(cr.id),
            f32::from_bits(self.species.get(cr.species).id),
            f32::from_bits(cr.parent),
            cr.generation as f32,
            cr.kids as f32,
            cr.kills as f32,
            cr.age,
            cr.lifespan * self.rules.lifespan,
            cr.energy,
            form.capacity,
            form.mass,
            form.upkeep * self.rules.warmth,
            cr.poison,
            form.armour,
            self.speed_through_water(slot),
            self.species.get(cr.species).livelihood() as usize as f32,
        ]);
        out.extend_from_slice(&cr.diet);
        out.extend_from_slice(&cr.senses);
        out.extend_from_slice(&cr.acts);
        self.genomes[slot].write(out);
        true
    }

    /// The genome a species is measured against.
    pub fn specimen(&self, species: u32) -> Option<&Genome> {
        self.species.living().find(|s| s.id == species).map(|s| &s.specimen)
    }
}

/// Numbers per cell in what [`develop`] writes.
pub const GROWN_FLOATS: usize = 8;

/// Grow a genome and list its cells, for the creature builder: x, y, radius, part,
/// parent cell, gene, mirrored twin, tune.
pub fn develop(genome: &Genome, out: &mut Vec<f32>) {
    let body = genome.develop();
    let at = body.pose(&body.radius);
    out.clear();
    for i in 0..body.len {
        out.extend_from_slice(&[
            at[i].0,
            at[i].1,
            body.radius[i],
            body.part[i] as u8 as f32,
            body.parent[i] as f32,
            body.gene[i] as f32,
            body.twin[i] as f32,
            body.tune[i],
        ]);
    }
}

/// Stage a single creature as if it swam past, `beats` tail beats into its life.
pub fn portrait(genome: &Genome, beats: f32, out: &mut Snapshot) {
    let body = genome.develop();
    let at = body.pose(&body.radius);
    // Portraits are framed by the bounding box, not by the centre of mass.
    let mut low = (f32::MAX, f32::MAX);
    let mut high = (f32::MIN, f32::MIN);
    for (i, p) in at.iter().enumerate().take(body.len) {
        let r = body.radius[i];
        low = (low.0.min(p.0 - r), low.1.min(p.1 - r));
        high = (high.0.max(p.0 + r), high.1.max(p.1 + r));
    }
    let (cx, cy) = ((low.0 + high.0) * 0.5, (low.1 + high.1) * 0.5);
    let reach = ((high.0 - low.0).powi(2) + (high.1 - low.1).powi(2)).sqrt() * 0.5;
    let (front, length) = (high.0 - cx, (high.0 - low.0).max(0.1));

    out.header.clear();
    out.header.resize(HEADER_FLOATS, 0.0);
    out.motes.clear();
    out.events.clear();
    out.fields.clear();
    out.creatures.clear();
    let area = |part: Part| {
        let own = (0..body.len).filter(|i| body.part[*i] == part);
        own.map(|i| body.radius[i] * body.radius[i]).sum::<f32>()
    };
    let mass: f32 = body.radius[..body.len].iter().map(|r| r * r).sum();
    let swims = area(Part::Tail) + area(Part::Fin) > 0.0;
    let mood = mood(area(Part::Jaw) > 0.0, area(Part::Leaf) / mass, swims);
    let glow = area(Part::Lamp).sqrt();
    let id = f32::from_bits(1);
    for texel in [
        [0.0, 0.0, 0.0, 0.0],
        [1.0, 0.0, 1.0, 0.0],
        [genome.hue, genome.accent, genome.pattern, 0.37],
        [0.85, 0.5, beats, beats],
        [0.0, 0.0, 0.0, 0.0],
        [0.35, 0.0, glow, 0.0],
        [reach, front, cx - low.0, 1.0],
        [id, id, mood, 0.2],
    ] {
        out.creatures.extend_from_slice(&texel);
    }
    out.cells.clear();
    for i in 0..MAX_CELLS {
        let real = i < body.len;
        let u = clamp01((front - (at[i].0 - cx)) / length);
        let sway = genome.sway * 0.05 * length * u * u;
        let y = at[i].1 - cy + sway * crate::math::sin(crate::math::TAU * (beats - 0.55 * u));
        let x = at[i].0 - cx;
        out.cells.extend_from_slice(&[
            x,
            y,
            x,
            y,
            if real { body.radius[i] } else { 0.0 },
            kinship(&body, i),
            1.0,
            body.tune[i],
        ]);
    }
    out.draw.clear();
    let on = |layer: Layer| {
        (0..body.len).filter(move |i| body.part[*i].spec().layer == layer).map(|i| i as u32)
    };
    out.draw.extend(on(Layer::Floor).chain(on(Layer::Under)));
    out.draw.push(DRAW_BODY);
    out.draw.extend(on(Layer::Over));
}

/// Floats before the diet in what [`World::inspect`] writes.
pub const VITALS: usize = 16;
pub const INSPECT_FLOATS: usize =
    VITALS + DIETS + crate::brain::SENSES + crate::brain::ACTIONS + crate::genome::GENOME_FLOATS;

#[cfg(test)]
mod tests {
    use super::*;
    use crate::inks::DEFAULT_LEVELS;

    #[test]
    fn strides_match_what_is_written() {
        let mut world = World::new(3, DEFAULT_LEVELS);
        world.genesis();
        let mut snap = Snapshot::default();
        for _ in 0..300 {
            world.tick();
        }
        world.publish(&mut snap);
        let alive = world.creatures.iter().filter(|c| c.alive).count();
        assert_eq!(snap.creatures.len(), alive * CREATURE_FLOATS);
        assert_eq!(snap.cells.len(), alive * MAX_CELLS * CELL_FLOATS);
        assert_eq!(snap.motes.len() % MOTE_FLOATS, 0);
        assert_eq!(snap.events.len() % EVENT_FLOATS, 0);
        assert_eq!(snap.fields.len(), GRID * GRID * FIELD_FLOATS);
        assert_eq!(snap.header.len(), HEADER_FLOATS);
        let bodies = snap.draw.iter().filter(|d| **d % DRAW_STRIDE == DRAW_BODY).count();
        assert_eq!(bodies, alive);

        let mut out = Vec::new();
        world.publish_species(&mut out);
        assert_eq!(out.len(), world.species.living().count() * SPECIES_FLOATS);
        let id = world.creatures.iter().find(|c| c.alive).unwrap().id;
        assert!(world.inspect(id, &mut out));
        assert_eq!(out.len(), INSPECT_FLOATS);
        assert!(!world.inspect(u32::MAX, &mut out));
    }

    /// Looking must not change anything.
    #[test]
    fn publishing_does_not_disturb_the_world() {
        let run = |look: bool| {
            let mut world = World::new(9, DEFAULT_LEVELS);
            world.genesis();
            let mut snap = Snapshot::default();
            for i in 0..600 {
                world.tick();
                if look && i % 3 == 0 {
                    world.publish(&mut snap);
                }
            }
            world.hash()
        };
        assert_eq!(run(true), run(false));
    }
}
