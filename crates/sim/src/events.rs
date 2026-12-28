//! Things that happened, for the renderer, the soundtrack and the chronicle.
//! Events are output only: nothing in the simulation ever reads them back.

#[repr(u8)]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum EventKind {
    /// `a` child id, `b` species id.
    Birth = 0,
    /// `a` species id, `b` 1 when it belonged to the last of its kind.
    Starved,
    Killed,
    Aged,
    Struck,
    /// `v` energy gained.
    Sip,
    Graze,
    Bite,
    Scavenge,
    /// `v` radius.
    Shock,
    /// `a` new species id, `b` the species it split from.
    Split,
    /// `a` species id.
    Extinct,
    /// `a` species id, `b` how many. A family from outside.
    Arrival,
    /// `v` radius. Something fell into the water.
    Splash,
    /// `v` radius. A burst of plankton.
    Bloom,
}

pub const EVENT_NAMES: [&str; 15] = [
    "birth", "starved", "killed", "aged", "struck", "sip", "graze", "bite", "scavenge", "shock",
    "split", "extinct", "arrival", "splash", "bloom",
];

#[derive(Clone, Copy, Debug)]
pub struct Event {
    pub kind: EventKind,
    pub x: f32,
    pub y: f32,
    pub a: u32,
    pub b: u32,
    pub v: f32,
}

/// Bounded list of events since the last time someone looked. At high speeds small
/// talk is dropped first; history never is.
#[derive(Default)]
pub struct Events {
    pub list: Vec<Event>,
    small_talk: usize,
}

const MAX_SMALL_TALK: usize = 384;

impl Events {
    pub fn push(&mut self, kind: EventKind, at: (f32, f32), a: u32, b: u32, v: f32) {
        use EventKind::*;
        if !matches!(kind, Split | Extinct | Arrival | Splash | Bloom) {
            if self.small_talk >= MAX_SMALL_TALK {
                return;
            }
            self.small_talk += 1;
        }
        self.list.push(Event { kind, x: at.0, y: at.1, a, b, v });
    }

    pub fn clear(&mut self) {
        self.list.clear();
        self.small_talk = 0;
    }
}
