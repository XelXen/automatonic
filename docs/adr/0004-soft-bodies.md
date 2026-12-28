# 0004: Bodies are soft, and pulled back into shape

## Context

Creatures should bend when they swim, squash when they collide and wobble when they are
bitten. Spring networks do that, but they explode when they are stiff, and thousands of
them are expensive.

## Decision

Cells move on their own (position-based), and each tick the body is matched against the
pose it wants to hold: find the rotation and translation that fit best, and pull every
cell part of the way there. Swimming is a wave that bends the pose.

Two rules were learned the hard way:

- **Bending must not move the body.** The pose is shifted so that its centre of mass and
  its momentum stay where they were. Without that, creatures row through empty water by
  wriggling, and evolution finds out within minutes.
- **Thrust comes only from tails and fins**, and drag depends on the shape that faces the
  current. So bodies have to be built for swimming.

## Consequences

- It is stable for every body evolution comes up with, at one step per tick.
- Bodies have no joints or bones. A long chain is about as stiff as a short one.
- Contacts are resolved between creatures first and between cells afterwards, which is
  where most of the speed comes from.
