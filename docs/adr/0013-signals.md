# 0013: The interface reads signals and calls the game

## Context

The picture changes sixty times a second, the numbers in the interface a few times a
second, and most panels only when somebody clicks. A component tree that is redrawn with
every frame would cost more than the simulation.

## Decision

`src/game/state.ts` holds everything the interface shows, as signals. The game writes to
them, at most five times a second for things that change all the time. Components read
them and call methods of `Game`; they never reach into the painter, the camera or the
worker. The few things that have to follow the picture exactly (rings around the model,
the eyes of the logo, brain activity) write to their element directly, outside of the
component tree.

Preact is used because it is small and works with signals natively. There is no router,
no store and no component library.

## Consequences

- To find out what a panel depends on, read its imports from `state.ts`.
- The soundtrack listens to the same signals, without the game knowing about it.
- Module-level state means one game per page. That is all we need.
