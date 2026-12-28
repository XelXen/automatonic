# 0014: The sketchbook grows creatures in the real core

## Context

Players should be able to build creatures from parts as easily as from toy bricks. An
editor with its own idea of what a body is would sooner or later disagree with the
simulation.

## Decision

The sketchbook edits the genome itself, as the flat array that the core uses. After every
change, a second instance of the core on the page grows it, poses it, and the ordinary
renderer paints it. Dragging a part tries every place it could go (`spotNear`) and takes
the nearest one that the core accepts. "This could work" and "will live on light" are
answers from the core as well.

The brain gets the instincts that fit the parts, unless the creature came from the drop or
from a jar; then it keeps the brain it was born with.

## Consequences

- What you see is what will swim. There is nothing that can be drawn but not born.
- Everything in the sketchbook is cheap to undo: a genome is a small array.
- Rules of growth, such as twelve genes and sixteen cells, are felt in the editor as
  "that is as big as a body gets".
