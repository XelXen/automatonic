# 0005: Bodies grow from paired genes

## Context

The experiments that inspired this game grow bodies cell by cell in any direction. The
results are lumps that swim in circles, and their author names that as the thing to fix.

## Decision

A genome is a list of up to twelve genes. Gene 0 is the heart; every other gene hangs one
part on an earlier one, at an angle and with a size. A gene can be _paired_: then it grows
a mirrored twin, and whatever hangs on it is mirrored too. Unpaired genes lie on the axis,
unless the genome is lopsided, which is a gene of its own and rare by default.

Bodies have at most sixteen cells.

## Consequences

- Almost everything looks like an animal or a flower from the first minute, and swims
  straight.
- A mutation changes both sides at once, so there are no half-finished wings.
- The number of body plans is smaller than with free growth. The ink _Symmetry_ brings
  the lopsided ones back for those who miss them.
- The sketchbook gets its mirror for free.
