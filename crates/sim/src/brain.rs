//! Brains: a direct reflex layer plus a few hidden units with memory.
//!
//! The reflex layer connects every sense to every action, so a single weight can
//! mean something a player can read ("turns towards food: strong"). The hidden
//! units add what reflexes cannot do: combinations, and remembering.

use crate::math::{Rng, squash};

pub const SENSES: usize = 28;
pub const HIDDEN: usize = 8;
pub const ACTIONS: usize = 8;

/// What a creature feels. `*Ahead` is positive when the thing is in front,
/// `*Side` when it is to the left; both grow as it gets closer.
#[repr(u8)]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Sense {
    Always = 0,
    Energy,
    Maturity,
    Light,
    LightAhead,
    LightSide,
    Touch,
    Pain,
    Crowd,
    WallAhead,
    WallSide,
    ClockSin,
    ClockCos,
    Whim,
    FoodAhead,
    FoodSide,
    PreyAhead,
    PreySide,
    DangerAhead,
    DangerSide,
    KinAhead,
    KinSide,
    SmellFoodAhead,
    SmellFoodSide,
    SmellMeatAhead,
    SmellMeatSide,
    SmellDangerAhead,
    SmellDangerSide,
}

pub const SENSE_NAMES: [&str; SENSES] = [
    "always",
    "energy",
    "maturity",
    "light",
    "lightAhead",
    "lightSide",
    "touch",
    "pain",
    "crowd",
    "wallAhead",
    "wallSide",
    "clockSin",
    "clockCos",
    "whim",
    "foodAhead",
    "foodSide",
    "preyAhead",
    "preySide",
    "dangerAhead",
    "dangerSide",
    "kinAhead",
    "kinSide",
    "smellFoodAhead",
    "smellFoodSide",
    "smellMeatAhead",
    "smellMeatSide",
    "smellDangerAhead",
    "smellDangerSide",
];

/// What a creature can decide to do, each in `[-1, 1]`.
#[repr(u8)]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Action {
    Swim = 0,
    Turn,
    Bite,
    Breed,
    Glow,
    Shock,
    Hold,
    /// Not wired to a muscle. Evolution uses it as scratch space.
    Spare,
}

pub const ACTION_NAMES: [&str; ACTIONS] =
    ["swim", "turn", "bite", "breed", "glow", "shock", "hold", "spare"];

#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Brain {
    pub reflex: [[f32; ACTIONS]; SENSES],
    pub into: [[f32; HIDDEN]; SENSES],
    pub out: [[f32; ACTIONS]; HIDDEN],
    /// How quickly each hidden unit forgets, per thought.
    pub leak: [f32; HIDDEN],
}

/// Number of `f32`s in a brain; the genome codec depends on it.
pub const WEIGHTS: usize = SENSES * ACTIONS + SENSES * HIDDEN + HIDDEN * ACTIONS + HIDDEN;

/// The reflexes founders are born with, before individual variation.
const INSTINCTS: &[(Sense, Action, f32)] = &[
    (Sense::Always, Action::Swim, 0.35),
    (Sense::FoodAhead, Action::Swim, 0.7),
    (Sense::PreyAhead, Action::Swim, 1.2),
    (Sense::DangerAhead, Action::Swim, -0.8),
    (Sense::SmellMeatAhead, Action::Swim, 0.4),
    (Sense::Pain, Action::Swim, 1.2),
    (Sense::WallAhead, Action::Swim, -0.3),
    (Sense::Whim, Action::Turn, 0.55),
    (Sense::WallSide, Action::Turn, -1.4),
    (Sense::FoodSide, Action::Turn, 1.8),
    (Sense::PreySide, Action::Turn, 2.0),
    (Sense::DangerSide, Action::Turn, -1.8),
    (Sense::SmellFoodSide, Action::Turn, 1.2),
    (Sense::SmellMeatSide, Action::Turn, 1.2),
    (Sense::SmellDangerSide, Action::Turn, -1.2),
    (Sense::Always, Action::Bite, 0.4),
    (Sense::PreyAhead, Action::Bite, 1.0),
    (Sense::Energy, Action::Bite, -0.3),
    (Sense::Always, Action::Breed, 0.8),
    (Sense::Always, Action::Glow, 1.4),
    (Sense::Light, Action::Glow, -1.6),
    (Sense::Always, Action::Shock, -0.6),
    (Sense::Touch, Action::Shock, 0.4),
    (Sense::Pain, Action::Shock, 1.6),
    (Sense::DangerAhead, Action::Shock, 1.0),
    (Sense::PreyAhead, Action::Shock, 1.1),
    (Sense::Always, Action::Hold, 0.5),
    (Sense::Pain, Action::Hold, -1.0),
];

impl Brain {
    pub const BLANK: Brain = Brain {
        reflex: [[0.0; ACTIONS]; SENSES],
        into: [[0.0; HIDDEN]; SENSES],
        out: [[0.0; ACTIONS]; HIDDEN],
        leak: [0.5; HIDDEN],
    };

    /// A founder's brain. `instinct` scales how much of the inherited wisdom it
    /// has: 1 is a competent newborn, 0 knows nothing at all.
    pub fn founder(rng: &mut Rng, instinct: f32) -> Brain {
        let mut brain = Brain::BLANK;
        for &(sense, action, w) in INSTINCTS {
            brain.reflex[sense as usize][action as usize] = w * instinct * rng.range(0.5, 1.3);
        }
        for s in 0..SENSES {
            for a in 0..ACTIONS {
                brain.reflex[s][a] += rng.normal() * 0.07;
            }
            for h in 0..HIDDEN {
                brain.into[s][h] = rng.normal() * 0.35;
            }
        }
        for h in 0..HIDDEN {
            for a in 0..ACTIONS {
                brain.out[h][a] = rng.normal() * 0.12;
            }
            brain.leak[h] = rng.range(0.1, 1.0);
        }
        brain
    }

    #[inline]
    pub fn think(&self, senses: &[f32; SENSES], memory: &mut [f32; HIDDEN]) -> [f32; ACTIONS] {
        let mut hidden = [0.0f32; HIDDEN];
        let mut acts = [0.0f32; ACTIONS];
        for s in 0..SENSES {
            let x = senses[s];
            let (into, reflex) = (&self.into[s], &self.reflex[s]);
            for k in 0..HIDDEN {
                hidden[k] += x * into[k];
            }
            for k in 0..ACTIONS {
                acts[k] += x * reflex[k];
            }
        }
        for k in 0..HIDDEN {
            memory[k] += (squash(hidden[k]) - memory[k]) * self.leak[k];
        }
        for h in 0..HIDDEN {
            let m = memory[h];
            let out = &self.out[h];
            for k in 0..ACTIONS {
                acts[k] += m * out[k];
            }
        }
        for a in &mut acts {
            *a = squash(*a);
        }
        acts
    }

    /// Small random changes. `rate` 1 is the everyday amount.
    pub fn mutate(&mut self, rng: &mut Rng, rate: f32) {
        let nudge = 0.035 * rate;
        let reroll = 0.0015 * rate;
        self.for_each_weight(|w, scale| {
            let roll = rng.f32();
            if roll < reroll {
                *w = rng.normal() * scale;
            } else if roll < reroll + nudge {
                *w = (*w + rng.normal() * 0.35 * scale).clamp(-4.0, 4.0);
            }
        });
        for leak in &mut self.leak {
            if rng.chance(nudge) {
                *leak = (*leak + rng.normal() * 0.12).clamp(0.02, 1.0);
            }
        }
    }

    /// Mix two parents weight by weight.
    pub fn cross(&mut self, other: &Brain, rng: &mut Rng) {
        // Whole senses and whole hidden units travel together, so that a working
        // reflex is inherited intact instead of being averaged away.
        for s in 0..SENSES {
            if rng.chance(0.5) {
                self.reflex[s] = other.reflex[s];
            }
        }
        for h in 0..HIDDEN {
            if rng.chance(0.5) {
                self.out[h] = other.out[h];
                self.leak[h] = other.leak[h];
                for s in 0..SENSES {
                    self.into[s][h] = other.into[s][h];
                }
            }
        }
    }

    fn for_each_weight(&mut self, mut f: impl FnMut(&mut f32, f32)) {
        for row in &mut self.reflex {
            row.iter_mut().for_each(|w| f(w, 0.7));
        }
        for row in &mut self.into {
            row.iter_mut().for_each(|w| f(w, 0.7));
        }
        for row in &mut self.out {
            row.iter_mut().for_each(|w| f(w, 0.5));
        }
    }

    pub fn write(&self, out: &mut Vec<f32>) {
        self.reflex.iter().for_each(|r| out.extend_from_slice(r));
        self.into.iter().for_each(|r| out.extend_from_slice(r));
        self.out.iter().for_each(|r| out.extend_from_slice(r));
        out.extend_from_slice(&self.leak);
    }

    pub fn read(data: &[f32]) -> Brain {
        let mut brain = Brain::BLANK;
        let mut it = data.iter().map(|w| if w.is_finite() { w.clamp(-8.0, 8.0) } else { 0.0 });
        let mut next = || it.next().unwrap_or(0.0);
        brain.reflex.iter_mut().flatten().for_each(|w| *w = next());
        brain.into.iter_mut().flatten().for_each(|w| *w = next());
        brain.out.iter_mut().flatten().for_each(|w| *w = next());
        brain.leak.iter_mut().for_each(|w| *w = next().clamp(0.02, 1.0));
        brain
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn act(brain: &Brain, set: &[(Sense, f32)]) -> [f32; ACTIONS] {
        let mut senses = [0.0; SENSES];
        senses[0] = 1.0;
        for &(s, v) in set {
            senses[s as usize] = v;
        }
        brain.think(&senses, &mut [0.0; HIDDEN])
    }

    #[test]
    fn founders_turn_towards_food_and_away_from_danger() {
        let mut rng = Rng::new(1);
        let (mut towards, mut away) = (0, 0);
        for _ in 0..200 {
            let brain = Brain::founder(&mut rng, 1.0);
            let calm = act(&brain, &[])[Action::Turn as usize];
            towards +=
                (act(&brain, &[(Sense::FoodSide, 0.8)])[Action::Turn as usize] > calm) as u32;
            away += (act(&brain, &[(Sense::DangerSide, 0.8)])[Action::Turn as usize] < calm) as u32;
        }
        assert!(towards > 180, "only {towards} of 200 founders turn to food");
        assert!(away > 180, "only {away} of 200 founders flee");
    }

    #[test]
    fn codec_round_trips() {
        let brain = Brain::founder(&mut Rng::new(5), 1.0);
        let mut data = Vec::new();
        brain.write(&mut data);
        assert_eq!(data.len(), WEIGHTS);
        assert!(Brain::read(&data) == brain);
    }

    #[test]
    fn hidden_units_remember() {
        let mut brain = Brain::BLANK;
        brain.into[Sense::Pain as usize][0] = 3.0;
        brain.out[0][Action::Swim as usize] = 2.0;
        brain.leak[0] = 0.1;
        let mut memory = [0.0; HIDDEN];
        let mut senses = [0.0; SENSES];
        senses[Sense::Pain as usize] = 1.0;
        for _ in 0..20 {
            brain.think(&senses, &mut memory);
        }
        let after = brain.think(&[0.0; SENSES], &mut memory);
        assert!(after[Action::Swim as usize] > 0.5, "the scare should outlast the pain");
    }
}
