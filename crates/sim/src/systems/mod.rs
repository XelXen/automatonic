//! What happens in a tick, one concern per file. `World::tick` sets the order.

pub(crate) mod feed;
pub(crate) mod live;
pub(crate) mod sense;
pub(crate) mod swim;
